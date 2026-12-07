import {reviewLegacyMigrationScope} from './legacy-migration-scope.mjs';
import {fingerprint} from './plan-operations.mjs';
import {resolveStyle} from '../modules/training-domain/prescriptions.js';
import {selectProgressionStyle} from '../modules/next-engine/progression-style.js';
import {createExerciseMap} from '../modules/next-engine/exercise-db.js';
import {shellDayForWeek} from '../modules/next-engine/shell-projection.js';
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const roles=new Set(['primary_strength','secondary_strength','hypertrophy_compound','hypertrophy_isolation']);
const methods=new Set(['double','dynamic','linear','ladder']);
const fail=(reason,detail=null)=>({status:'legacy_prescription_review_unresolved',reason,detail,proposal:null});
const range=(v,min,max)=>Array.isArray(v)&&v.length===2&&int(v[0],min,max)&&int(v[1],v[0],max);
const parse=(s,min,max)=>{
    if(typeof s!=='string'||!/^\s*\d+\s*(?:[-–—]\s*\d+\s*)?$/.test(s))return null;
    const ns=s.match(/\d+/g).map(Number),r=[ns[0],ns[1]??ns[0]];
    return range(r,min,max)?r:null;
};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// A lossless intermediate description, not an issued prescription.
// The scalar rewrite RIR, load inventory, timing and advanced method
// contexts must be explicitly resolved before construction or issuance.
export function normalizeLegacyPrescription(row,program){
    const c=row?.resolvedCell,p=row?.projectedPrescription;
    if(!c||!p||!int(row.sets,1,20)||row.sets!==c.sets||row.sets!==p.sets||
        row.exerciseId!==p.exerciseId||row.slotId!==p.shellKey||
        row.legacyExerciseId!==p.shellId)return fail('LEGACY_ROW_IDENTITY_OR_SET_MISMATCH',row?.slotId);
    const reps=parse(c.reps,1,100),rir=parse(c.rir,0,10);
    if(!reps||!rir||!same(reps,p.prescription?.reps)||!same(rir,p.prescription?.rir))
        return fail('LEGACY_RANGE_UNRESOLVED',row.slotId);
    // A missing rest value may have been projected using a display default.
    // Do not promote that fallback to an athlete-owned prescription.
    const rest=c.rest==null||c.rest===''?null:Number(c.rest);
    const blockers=[];
    if(!int(rest,0,900)||rest!==p.prescription?.restSeconds)blockers.push('REST_REVIEW_REQUIRED');
    if(!roles.has(c.role)||c.role!==p.role)blockers.push('ROLE_REVIEW_REQUIRED');
    if(rir[0]!==rir[1])blockers.push('RIR_RANGE_REVIEW_REQUIRED');
    if(c.effortProfile||p.prescription?.effortProfile)blockers.push('SET_EFFORT_PROFILE_REVIEW_REQUIRED');
    if(c.tech||p.advancedTechnique)blockers.push('ADVANCED_TECHNIQUE_REVIEW_REQUIRED');
    if(p.supersetGroup)blockers.push('PAIR_CONTEXT_REVIEW_REQUIRED');
    if(program.config?.percentScheme)blockers.push('PERCENTAGE_CONTEXT_REVIEW_REQUIRED');
    if(!methods.has(c.progressionStyle))blockers.push('PROGRESSION_CONTEXT_REVIEW_REQUIRED');
    const displayed=program.nextEngine?.request?.equipment?.loading?.exerciseOverrides?.[row.exerciseId]?.mode??
        program.nextEngine?.displayLoadingModes?.[row.exerciseId]??null;
    // Identity-specific overrides remain in the original source packet;
    // no conversion to external-load units or implied dumbbell total.
    const result={slotId:row.slotId,exerciseId:row.exerciseId,legacyExerciseId:row.legacyExerciseId,
        sets:row.sets,reps,rirRange:rir,restSeconds:rest,role:c.role,
        progressionStyle:c.progressionStyle,effortProfile:c.effortProfile??null,
        technique:structuredClone(c.tech??null),sourceTechnique:structuredClone(p.advancedTechnique??null),supersetGroup:p.supersetGroup??null,
        displayLoadingMode:displayed,ownership:structuredClone(c.ownership??{}),
        protected:row.protected===true,blockers,
        sourceFingerprintRequired:true};
    // Only the ordinary scalar prescription fields are convertible here.
    // All rows still require a reviewed inventory/timing and history bridge.
    return {status:'legacy_prescription_normalized',row:result,
        ordinaryFieldsReady:blockers.length===0,mayIssue:false};
}
export async function reviewLegacyPrescriptions(capture,current,request={}){
    try{
        const scope=await reviewLegacyMigrationScope(capture,current,request);
        if(scope.status!=='legacy_migration_scope_review')return fail('LEGACY_SCOPE_NOT_READY',scope);
        const p=capture.packet,cycle=capture.status==='legacy_cycle_capture_ready',eligible=new Set(scope.proposal.eligible.map(w=>w.absoluteWeek));
        const weeks=[],blocked=[];
        for(const [i,w] of p.weeks.entries()){
            if(!eligible.has(i+1))continue;
            const program=cycle?p.source.programs.find(x=>x.id===w.blockId):p.source.program;
            const sessions=[];
            for(const s of w.sessions){
                const rows=[];
                for(const e of s.exercises){
                    const n=normalizeLegacyPrescription(e,program);
                    if(n.status!=='legacy_prescription_normalized')return fail('LEGACY_ROW_UNRESOLVED',{absoluteWeek:i+1,dayId:s.dayId,reason:n.reason,slotId:e.slotId});
                    // Older executable snapshots retained the literal Auto marker.
                    // Resolve it only for an explicitly reviewed proposal, using the
                    // incumbent's exact read-only workout method resolver and captured
                    // source catalog/history. Do not infer an actual or change ownership.
                    if(n.row.progressionStyle==='auto'&&request.advancedProgressionMode==='reviewed_preservation'&&
                        n.row.ownership.progressionStyle!=='user'){
                        const authored=program.days.find(d=>d.id===s.dayId);
                        const day=authored&&shellDayForWeek(program,authored,w.weekIndex);
                        const ex=p.source.legacyExercises.find(x=>x.id===n.row.legacyExerciseId);
                        const slot=e.projectedPrescription.shellSlot;
                        if(day&&ex&&day.exercises[slot]===ex.id){
                            const incumbentMethod=resolveStyle(program,ex,slot===day.primaryIndex,w.weekIndex,null,p.source.history,s.dayId);
                            let method=incumbentMethod;
                            // Literal Auto is a policy request, not an authored wave/e1RM
                            // prescription. Where the old resolver selects an advanced
                            // method for an incompatible hypertrophy role, review the
                            // canonical role/phase-based ordinary method instead. Explicit
                            // saved methods and user ownership remain strictly fenced.
                            if(['wave','e1rm'].includes(method)&&['hypertrophy_compound','hypertrophy_isolation'].includes(n.row.role)){
                                const def=createExerciseMap(program.nextEngine.request.customExercises).get(n.row.exerciseId);
                                const alternative=def&&selectProgressionStyle(def,n.row.role,{phase:w.phase,
                                    experience:program.nextEngine.request.athlete?.experience,blockWeeks:program.config.weeks,
                                    prescription:{reps:n.row.reps}}).style;
                                if(methods.has(alternative))method=alternative;
                            }
                            if([...methods,'wave','e1rm'].includes(method)){
                                n.row.sourceAutoProgression='auto';
                                if(method!==incumbentMethod)n.row.incumbentAutoMethod=incumbentMethod;
                                n.row.progressionStyle=method;
                                if(methods.has(method))n.row.blockers=n.row.blockers.filter(b=>b!=='PROGRESSION_CONTEXT_REVIEW_REQUIRED');
                            }
                        }
                    }
                    rows.push(n.row);
                    if(n.row.blockers.length)blocked.push({absoluteWeek:i+1,dayId:s.dayId,slotId:e.slotId,blockers:n.row.blockers});
                }
                sessions.push({dayId:s.dayId,intent:s.intent,estimatedMinutes:s.estimatedMinutes,rows});
            }
            const total=sessions.flatMap(s=>s.rows).reduce((n,e)=>n+e.sets,0);
            if(total!==w.workingSets)return fail('LEGACY_NORMALIZED_DOSE_MISMATCH',i+1);
            weeks.push({absoluteWeek:i+1,programId:program.id,weekIndex:w.weekIndex,phase:w.phase,workingSets:total,sessions});
        }
        const proposal={schemaVersion:1,sourceFingerprint:p.sourceFingerprint,scopeFingerprint:scope.scopeFingerprint,
            protectedThrough:scope.proposal.protectedThrough,weeks,blocked,
            requiredReviews:['LOADING_INVENTORY_IDENTITY','TIMING_CONTRACT','HISTORY_CONTINUITY'],
            mayApply:false};
        return {status:'legacy_prescription_review_ready',proposal,reviewFingerprint:await fingerprint(proposal),mayApply:false};
    }catch(error){return fail('LEGACY_PRESCRIPTION_REVIEW_FAILED',String(error?.message??error));}
}

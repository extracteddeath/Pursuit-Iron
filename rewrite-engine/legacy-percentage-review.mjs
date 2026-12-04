import {verifyLegacyCapture,verifyLegacyCycleCapture} from './legacy-capture.mjs';
import {reviewLegacyMigrationScope} from './legacy-migration-scope.mjs';
import {compilePercentagePrescription} from './percentage-prescription.mjs';
import {percentagePlanFor,tierOf,parseRIRNum} from '../modules/training-domain/prescriptions.js';
import {shellDayForWeek} from '../modules/next-engine/shell-projection.js';
import {PCT_SCHEMES,percentageProtocolFor} from '../modules/next-engine/percentage-protocols.js';
import {fingerprint} from './plan-operations.mjs';

const fail=(reason,detail=null)=>({status:'legacy_percentage_review_unresolved',reason,detail});
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const rep=r=>Number.parseInt(r,10);

// Inspect the actual legacy workout resolver, not just its generic shell
// cells. An adapted percentage budget, future basis creep, incomplete block,
// equipment rounding or missing historical stage cannot authorize a rewrite
// prescription. This is evidence for review, never a migration or issuance.
export async function reviewLegacyPercentageMigration(capture,current,request={}){
    try{
        const cycle=capture?.status==='legacy_cycle_capture_ready';
        const verified=await (cycle?verifyLegacyCycleCapture:verifyLegacyCapture)(capture,current);
        if(verified.status!=='legacy_capture_verified')return fail('LEGACY_CAPTURE_NOT_CURRENT',verified);
        const scope=await reviewLegacyMigrationScope(capture,current,request);
        if(scope.status!=='legacy_migration_scope_review')return fail('LEGACY_SCOPE_NOT_READY',scope);
        const p=capture.packet,programs=cycle?p.source.programs:[p.source.program],
            catalog=new Map(p.source.legacyExercises.map(e=>[e.id,e])),weeks=[],blockers=[];
        const eligible=scope.proposal.eligible,eligibleIds=new Set(eligible.map(w=>w.absoluteWeek));
        for(const w of eligible){
            const program=programs.find(x=>x.id===w.programId),scheme=program?.config?.percentScheme;
            if(!scheme)continue;
            if(!Object.hasOwn(PCT_SCHEMES,scheme))return fail('UNKNOWN_LEGACY_PERCENTAGE_SCHEME',scheme);
            const original=p.weeks[w.absoluteWeek-1],unit=program.trainingMaxUnit??program.config.unit;
            if(!['lb','kg'].includes(unit))return fail('LEGACY_PERCENTAGE_UNIT_REQUIRED',program.id);
            const completeBlock=p.weeks.every((x,i)=>(cycle?x.blockId!==program.id:false)||eligibleIds.has(i+1));
            const sessions=[];
            for(const s of original.sessions){
                const authored=program.days.find(d=>d.id===s.dayId),day=authored&&shellDayForWeek(program,authored,w.weekIndex);
                if(!day||!Array.isArray(day.exercises)||day.exercises.length!==s.exercises.length)
                    return fail('LEGACY_PERCENTAGE_ROSTER_UNRESOLVED',s.dayId);
                const rows=[];
                for(const [slot,e] of s.exercises.entries()){
                    const tier=tierOf(day,slot);
                    if(!tier)continue;
                    const ex=catalog.get(e.legacyExerciseId);
                    if(!ex||day.exercises[slot]!==ex.id)return fail('LEGACY_PERCENTAGE_IDENTITY_UNRESOLVED',e.slotId);
                    const savedBasis=program.trainingMax?.[ex.id]??null,issues=[];
                    const cell=e.resolvedCell;
                    // User-owned reps/RIR intentionally disable the legacy
                    // percentage resolver. Never reconstruct it over an edit.
                    if(cell.ownership?.reps==='user'||cell.ownership?.rir==='user'){
                        rows.push({slotId:e.slotId,exerciseId:e.exerciseId,legacyExerciseId:ex.id,tier,
                            status:'manual_override',issues:['MANUAL_PERCENTAGE_OVERRIDE_REQUIRES_REVIEW']});
                        blockers.push({absoluteWeek:w.absoluteWeek,slotId:e.slotId,issues:['MANUAL_PERCENTAGE_OVERRIDE_REQUIRES_REVIEW']});
                        continue;
                    }
                    const projected=percentagePlanFor(program,day,ex,slot,w.weekIndex,unit,p.source.history??[]);
                    const raw=scheme==='gzclp'?null:percentageProtocolFor({scheme,tm:1000,weekIndex:w.weekIndex,
                        weeksTotal:program.config.weeks,dayType:day.type,tier});
                    const target=compilePercentagePrescription({scheme,tier,blockId:program.id,
                        week:w.weekIndex,weeks:program.config.weeks,phase:w.phase,
                        ...(scheme==='texas'?{dayType:day.type}:{})});
                    if(!completeBlock)issues.push('PARTIAL_PERCENTAGE_BLOCK');
                    if(!Number.isFinite(savedBasis)||savedBasis<=0)issues.push('EXPLICIT_LEGACY_BASIS_REQUIRED');
                    if(!projected?.sets?.length)issues.push('LEGACY_PERCENTAGE_TARGETS_UNAVAILABLE');
                    if(scheme==='gzclp')issues.push('LEGACY_STAGE_HISTORY_REVIEW_REQUIRED');
                    if(projected?.adapted)issues.push('LEGACY_PERCENTAGE_SET_BUDGET_ADAPTED');
                    if(raw&&raw.sets.some(t=>Math.abs(t.weight-t.pct*1000)>1e-7))
                        issues.push('LEGACY_WEEKLY_BASIS_OR_DELOAD_SCALING');
                    if(!target)issues.push('REWRITE_PROTOCOL_CONTEXT_UNAVAILABLE');
                    const actual=(projected?.sets??[]).map((t,i)=>({position:i+1,pct:t.pct,reps:rep(t.reps),
                        amrap:t.amrap===true,weight:t.weight,rir:t.amrap?0:parseRIRNum(cell.rir)}));
                    if(actual.some(t=>!int(t.reps,1,100)||!Number.isFinite(t.weight)||t.weight<=0))
                        issues.push('LEGACY_PERCENTAGE_INVALID_TARGET');
                    if(target&&projected){
                        const oldShape=actual.map(t=>[Math.round(t.pct*1000),t.reps,t.amrap]);
                        const newShape=target.rows.map(t=>[t.permille,t.reps,t.amrap]);
                        if(!same(oldShape,newShape))issues.push('PERCENTAGE_POSITIONAL_SHAPE_CHANGED');
                        if(!same(actual.map(t=>t.rir),target.rows.map(t=>t.rir)))issues.push('PERCENTAGE_EFFORT_CHANGED');
                    }
                    // The actual legacy resolver uses its own active gym
                    // loading boundary. These weights are preview evidence,
                    // not equipment authorization for the new plan.
                    issues.push('EXACT_EQUIPMENT_BASIS_APPROVAL_REQUIRED');
                    const row={slotId:e.slotId,exerciseId:e.exerciseId,legacyExerciseId:ex.id,tier,
                        status:'review_required',savedBasis,unit,legacySetBudget:e.sets,
                        legacyLabel:projected?.label??null,legacyProtocolSets:projected?.protocolSets??null,
                        legacyTargets:actual,rewriteProtocol:target,issues};
                    rows.push(row);blockers.push({absoluteWeek:w.absoluteWeek,slotId:e.slotId,issues});
                }
                sessions.push({dayId:s.dayId,rows});
            }
            weeks.push({absoluteWeek:w.absoluteWeek,programId:program.id,weekIndex:w.weekIndex,scheme,
                phase:w.phase,completeBlock,sessions});
        }
        const proposal={schemaVersion:1,sourceFingerprint:p.sourceFingerprint,scopeFingerprint:scope.scopeFingerprint,
            weeks,blockers,activationBlocked:true};
        return {status:'legacy_percentage_review_ready',proposal,reviewFingerprint:await fingerprint(proposal),mayApply:false};
    }catch(error){return fail('LEGACY_PERCENTAGE_REVIEW_FAILED',String(error?.message??error));}
}

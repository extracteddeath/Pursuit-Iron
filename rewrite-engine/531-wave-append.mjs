import {clockInterruptedExposure} from './workout-clock.mjs';
import {planWeekHistory,validatePlanHistory,ACTIVE_WEEK_LIMIT} from './continuous-history.mjs';
import {extendCalendar,validateCalendar} from './training-calendar.mjs';
import {compilePercentagePrescription,reviewProtocolLoads,validPercentagePrescription} from './percentage-prescription.mjs';
import {reviewTrainingMax,validTrainingMaxRegistry} from './training-max.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {validAccessoryRecoveryWeek} from './accessory-recovery.mjs';
import {catalogWeekContract,executablePredecessor} from './catalog-contract.mjs';
import {auditConstructedWeek} from './construct-week.mjs';
import {reviewWarmups,warmupSetupSeconds} from './warmup-policy.mjs';

const fail=(reason,detail=null)=>({status:'wave_append_unresolved',reason,detail});
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const key=s=>typeof s==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(s);
const rows=w=>w.sessions.flatMap(s=>s.exercises);

// Fixed-roster continuation of a completed native 5/3/1 wave. The
// operation cannot activate a legacy shadow, alter history, silently
// remove exercises or append an unbound percentage block. Other
// protocols and rolling archive policy remain separate authorities.
export function review531WaveAppend(workspace,plan,request={}){
    try{
        const {blockId,revision,asOf,choices,constraints}=request;
        if(!workspace||workspace.activeWorkout||workspace.legacyPercentageShadow||
            !plan||plan.legacyPercentageMigration||plan.continuous||plan.peakEvent||
            !validatePlanHistory(plan)||!validateCalendar(plan)||!plan.calendar||!validTrainingMaxRegistry(plan)||
            !key(blockId)||!key(revision)||!Number.isSafeInteger(asOf)||asOf<1||
            !Array.isArray(choices)||!Array.isArray(constraints?.catalog)||!Array.isArray(constraints.equipment)||
            !Array.isArray(constraints.excludedExerciseIds)||typeof constraints.allowBodyweight!=='boolean'||
            !Array.isArray(constraints.weekDays)||constraints.weekDays.length!==4)
            return fail('REVIEWED_NATIVE_WAVE_APPEND_REQUIRED');
        const history=planWeekHistory(plan),prior=history.slice(-4);
        if(plan.weeks.length+4>ACTIVE_WEEK_LIMIT||history.some(w=>w.blockId===blockId)||
            prior.length!==4||history.some(w=>w.status!=='completed')||
            prior.some((w,i)=>w.blockId!==prior[0].blockId||w.weekInBlock!==i+1||
                w.phase!=='strength_accumulation'||!validAccessoryRecoveryWeek(w)||
                w.sessions.some(s=>s.executionGroups?.length)))
            return fail('COMPLETE_UNPAIRED_531_PREDECESSOR_REQUIRED');
        const previousBlock=prior[0].blockId;
        const mains=rows(prior[0]).filter(e=>e.prescription.percentageProtocol);
        if(!mains.length||prior.some(w=>{
            const main=rows(w).filter(e=>e.prescription.percentageProtocol);
            return main.length!==mains.length||main.some(e=>{
                const p=e.prescription.percentageProtocol;
                return !mains.some(m=>m.slotId===e.slotId&&m.exerciseId===e.exerciseId)||
                    !validPercentagePrescription(p)||p.scheme!=='531'||p.tier!=='t1'||p.blockId!==previousBlock||
                    p.week!==w.weekInBlock||e.sets!==p.rows.length;
            });
        })||choices.length!==mains.length||new Set(choices.map(c=>c?.slotId)).size!==mains.length||
            choices.some(c=>!mains.some(m=>m.slotId===c?.slotId)))
            return fail('EXACT_WAVE_LIFT_CHOICES_REQUIRED');
        const bindings=new Map(),finished=new Map((workspace.finishedWorkouts??[]).map(w=>[w.workoutId,w]));
        if(finished.size!==(workspace.finishedWorkouts??[]).length)return fail('AMBIGUOUS_WORKOUT_HISTORY');
        for(const w of prior)for(const s of w.sessions){
            const entry=plan.calendar.entries.find(e=>e.weekId===w.id&&e.dayId===s.dayId);
            const snapshot=finished.get(entry?.workoutId),replayed=restoreWorkout(snapshot);
            if(entry?.status!=='completed'||replayed.status!=='session_ready'||!eq(replayed.state,snapshot)||
                snapshot.status!=='finished'||snapshot.issuance.planId!==plan.id||snapshot.issuance.weekId!==w.id||
                snapshot.issuance.dayId!==s.dayId||snapshot.issuance.shortSession||snapshot.issuance.temporarySession||
                snapshot.issuance.interruptionReturn||snapshot.issuance.exercises.length!==s.exercises.length||
                snapshot.finishedAt>asOf||asOf-snapshot.finishedAt>42*86400000)
                return fail('EXACT_WAVE_WORKOUT_REPLAY_REQUIRED',entry?.id);
            const receipts=workoutReceipts(replayed.state).receipts;
            const stored=(workspace.coachingReceipts??[]).filter(r=>r.workoutId===snapshot.workoutId);
            if(!receipts||stored.length!==receipts.length||receipts.some(r=>!stored.some(x=>eq(x,r)))||
                receipts.some(r=>r.sets.some(t=>t.status!=='performed'||t.pain||t.interrupted||t.techniqueBreakdown)))
                return fail('WAVE_RECEIPT_REASSESSMENT_REQUIRED',entry.id);
            for(const e of s.exercises){
                const issued=snapshot.issuance.exercises.find(x=>x.identity.slotId===e.slotId&&x.identity.exerciseId===e.exerciseId);
                if(!issued||issued.targets.filter(t=>t.kind==='working').length!==e.sets)
                    return fail('WAVE_WORKOUT_ROSTER_CHANGED',e.slotId);
                if(clockInterruptedExposure(replayed.state,e.slotId))return fail('CLOCK_INTERRUPTED_WAVE_REASSESSMENT_REQUIRED',e.slotId);
                if(e.prescription.percentageProtocol){
                    const binding={identity:issued.identity,inventory:issued.percentageInventory};
                    if(bindings.has(e.slotId)&&!eq(bindings.get(e.slotId),binding))
                        return fail('WAVE_EQUIPMENT_CHANGED',e.slotId);
                    bindings.set(e.slotId,binding);
                }else if(issued.targets.some(t=>t.kind==='working'&&t.owner!=='prescription')||
                    snapshot.rows.some(r=>r.kind==='working'&&r.identity.slotId===e.slotId&&
                        (r.actual.nonComparable||r.actual.load!==r.issuedTarget.load||
                            r.actual.reps<r.issuedTarget.reps||!Number.isInteger(r.actual.rir)||r.actual.rir<r.issuedTarget.rir)))
                    return fail('ACCESSORY_WAVE_REASSESSMENT_REQUIRED',e.slotId);
            }
        }
        const next=structuredClone(plan);
        next.revision++;
        const appended=prior.map((old,i)=>{
            const w=structuredClone(old);w.id=plan.id+':week:'+(history.length+i+1);
            w.absoluteWeek=history.length+i+1;w.blockId=blockId;w.status='planned';
            for(const e of rows(w))if(e.prescription.percentageProtocol)
                e.prescription.percentageProtocol=compilePercentagePrescription({...e.prescription.percentageProtocol,blockId});
            return w;
        });
        next.weeks.push(...appended);
        const calendar=extendCalendar(plan,next);
        if(calendar.status!=='calendar_ready')return fail('WAVE_CALENDAR_UNRESOLVED',calendar);
        next.calendar=calendar.calendar;
        const reviews=[];
        for(const m of mains){
            const binding=bindings.get(m.slotId),choice=choices.find(c=>c.slotId===m.slotId);
            if(!binding||!choice)return fail('WAVE_BINDING_REQUIRED',m.slotId);
            const reviewed=reviewTrainingMax({workspace,plan:next,request:{action:'advance',blockId,
                predecessorBlockId:previousBlock,identity:binding.identity,revision,asOf,
                unit:next.trainingMaxBases.find(b=>b.blockId===previousBlock&&b.identity.slotId===m.slotId)?.unit,
                increment:choice.increment}});
            if(reviewed.status!=='training_max_review')return fail('WAVE_BASIS_REVIEW_UNRESOLVED',{slotId:m.slotId,reviewed});
            reviews.push(reviewed);next.trainingMaxBases.push(reviewed.basis);
        }
        const targetIds=[...new Set(constraints.catalog.flatMap(e=>Object.keys(e.muscles??{})))].sort()
            .flatMap(m=>['direct.'+m,'fractional.'+m]);
        if(!targetIds.length||targetIds.length>100)return fail('WAVE_VOLUME_LEDGER_REQUIRED');
        for(const [i,w] of appended.entries()){
            const days=constraints.weekDays[i],old=prior[i];
            if(!Array.isArray(days)||!eq(days.map(d=>[d.id,d.intent??null]),w.sessions.map(d=>[d.dayId,d.intent??null])))
                return fail('WAVE_DAY_LIMITS_MISMATCH',w.id);
            const visits=[];
            for(const s of w.sessions)for(const e of s.exercises){
                if(e.prescription.percentageProtocol){
                    const binding=bindings.get(e.slotId),basis=reviews.find(r=>r.basis.identity.slotId===e.slotId).basis;
                    const load=reviewProtocolLoads({protocol:e.prescription.percentageProtocol,basis,identity:binding.identity,
                        inventory:binding.inventory,planId:plan.id,asOf});
                    if(load.status!=='progression_review')return fail('WAVE_LOAD_PREVIEW_UNRESOLVED',e.slotId);
                    const warm=reviewWarmups({role:e.prescription.role,workingTargets:load.targets,inventory:binding.inventory,
                        enabled:plan.preferences.includeWarmups!==false,loadingMode:e.prescription.loadingMode,paired:false});
                    if(warm.status!=='warmup_ready')return fail('WAVE_WARMUP_UNRESOLVED',e.slotId);
                    e.setupSeconds=warmupSetupSeconds(e,warm.targets);
                }else if(e.prescription.advancedTechnique||e.prescription.legacyEffortProfile||
                    e.prescription.legacyPercentageReference||e.prescription.role?.endsWith('_strength'))
                    return fail('ADVANCED_ACCESSORY_WAVE_REVIEW_REQUIRED',e.slotId);
                visits.push({id:e.slotId,exerciseId:e.exerciseId,dayId:s.dayId,role:e.prescription.role,
                    requiredSets:e.sets,minimumVisitSets:e.sets,maximumSets:e.sets,setupSeconds:e.setupSeconds,
                    activeSeconds:e.activeSeconds,restSeconds:e.prescription.restSeconds});
            }
            const before=executablePredecessor(old,constraints.catalog,targetIds),
                after=executablePredecessor(w,constraints.catalog,targetIds);
            if(before.status!=='predecessor_ready'||after.status!=='predecessor_ready'||!eq(before.predecessor,after.predecessor))
                return fail('WAVE_VOLUME_OR_ROSTER_CHANGED',w.id);
            const built=catalogWeekContract({catalog:constraints.catalog,equipment:constraints.equipment,
                excludedExerciseIds:constraints.excludedExerciseIds,allowBodyweight:constraints.allowBodyweight,
                days,visits,targets:after.predecessor.ledger.map(t=>({id:t.id,min:t.actual,preferred:t.actual,max:t.actual,weight:1})),
                allowSupersets:false,recoveryBudgets:constraints.recoveryBudgets,muscleWindowBudgets:constraints.muscleWindowBudgets});
            if(built.status!=='ready_for_construction')return fail('WAVE_CONTRACT_UNRESOLVED',{week:w.id,built});
            const audit=auditConstructedWeek(built.contract,visits.map(v=>({optionId:v.id,sets:v.requiredSets})));
            if(audit.status!=='pass'||audit.workingSets!==before.predecessor.workingSets)return fail('WAVE_AUDIT_UNRESOLVED',{week:w.id,audit});
            w.audit=audit;
        }
        if(!validatePlanHistory(next)||!validateCalendar(next)||!validTrainingMaxRegistry(next))
            return fail('INVALID_WAVE_APPEND_RESULT');
        return {status:'wave_append_review',plan:next,reviews,previousBlockId:previousBlock,
            appendedWeekIds:appended.map(w=>w.id),mayAutoApply:false};
    }catch(error){return fail('WAVE_APPEND_REVIEW_FAILED',String(error?.message??error));}
}

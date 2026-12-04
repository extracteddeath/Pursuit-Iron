import {planWeekHistory} from './continuous-history.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {exerciseFeedbackIndex,summarizeExerciseFeedback} from './exercise-feedback.mjs';
import {reviewPerformanceReceipts} from './performance-records.mjs';

const fail=reason=>({status:'effectiveness_unresolved',reason,mayAutoApply:false});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const identity=r=>JSON.stringify([r.dayId,r.identity.slotId,r.identity.exerciseId,
    r.identity.gymId,r.identity.equipmentInstanceId,r.identity.attachmentId,r.unit]);
const adverse=r=>r.sets.some(s=>s.pain===true);
// Local advisory evidence only. Never infer measured growth or alter a
// program from subjective reports. Keep machine, attachment, day and slot
// identities separate; do not combine across phases or interrupted weeks.
export function reviewExerciseEffectiveness({workspace,planId,asOf}={}){
    const plan=workspace?.plans?.find(p=>p.id===planId);
    if(!plan||!Number.isSafeInteger(asOf)||asOf<1)return fail('INVALID_EFFECTIVENESS_REQUEST');
    const history=planWeekHistory(plan),exit=history.findLast(w=>w.status==='completed');
    if(!exit||['recovery','peak'].includes(exit.phase))return fail('PRODUCTIVE_EVIDENCE_REQUIRED');
    const weeks=[];
    for(let i=history.indexOf(exit);i>=0&&weeks.length<4;i--){
        const w=history[i];
        if(w.status!=='completed'||w.phase!==exit.phase)break;
        weeks.unshift(w);
    }
    const snapshots=workspace.finishedWorkouts??[],stored=workspace.coachingReceipts??[],
        events=workspace.exerciseFeedbackEvents??[];
    if(!Array.isArray(snapshots)||snapshots.length>20000||!Array.isArray(stored)||stored.length>20000||
        new Set(snapshots.map(s=>s.workoutId)).size!==snapshots.length||
        new Set(stored.map(r=>r.receiptId)).size!==stored.length||
        exerciseFeedbackIndex(events).status!=='feedback_index_ready')return fail('INVALID_LOCAL_EVIDENCE');
    const feedback=exerciseFeedbackIndex(events.filter(e=>e.at<=asOf));
    const byId=new Map(snapshots.map(s=>[s.workoutId,s])),receiptMap=new Map(stored.map(r=>[r.receiptId,r]));
    const streams=new Map(),weekOrder=new Map(weeks.map((w,i)=>[w.id,i]));
    for(const week of weeks){
        for(const session of week.sessions){
            const entry=plan.calendar?.entries?.find(e=>e.weekId===week.id&&e.dayId===session.dayId);
            const snapshot=byId.get(entry?.workoutId);
            if(entry?.status!=='completed'||!snapshot)return fail('EXACT_COMPLETED_WORKOUT_REQUIRED');
            const replay=restoreWorkout(snapshot);
            if(replay.status!=='session_ready'||replay.state.status!=='finished'||
                replay.state.issuance.planId!==plan.id||replay.state.issuance.weekId!==week.id||
                replay.state.issuance.dayId!==session.dayId||replay.state.finishedAt>asOf||
                asOf-replay.state.finishedAt>42*86400000)return fail('FRESH_WORKOUT_REPLAY_REQUIRED');
            const result=workoutReceipts(replay.state);
            if(result.status!=='receipts_ready'||result.receipts.length!==session.exercises.length||
                result.receipts.some(r=>!same(r,receiptMap.get(r.receiptId))||
                    !session.exercises.some(e=>e.slotId===r.identity.slotId&&e.exerciseId===r.identity.exerciseId&&e.sets===r.plannedWorkingSets)))
                return fail('EXACT_RECEIPT_REPLAY_REQUIRED');
            for(const r of result.receipts){
                const k=identity(r),series=streams.get(k)??[];
                const previous=series.at(-1);
                if(previous&&previous.completedAt>=r.completedAt)return fail('AMBIGUOUS_EXPOSURE_CHRONOLOGY');
                // Never bridge a missed exposure or equipment change.
                if(previous&&weekOrder.get(r.weekId)!==weekOrder.get(previous.weekId)+1)
                    streams.set(k,[r]);
                else{series.push(r);streams.set(k,series);}
            }
        }
    }
    const exercises=[];
    for(const series of streams.values()){
        const latest=series.at(-1);
        if(latest.weekId!==exit.id)continue;
        const summary=summarizeExerciseFeedback(feedback,series,asOf);
        const performance=reviewPerformanceReceipts(series);
        if(performance.status!=='performance_review')return fail('PERFORMANCE_EVIDENCE_UNRESOLVED');
        const plateau=Object.values(performance.plateaus).find(p=>p.receiptId===latest.receiptId);
        const lastTwo=series.slice(-2);
        const repeated=lastTwo.length===2&&lastTwo.every(r=>{
            const report=summarizeExerciseFeedback(feedback,[r],asOf);
            return report.stimulus.low===1&&report.fatigue.high===1;
        });
        const flag=series.some(adverse)||summary.discomfort.limiting>0?'review_discomfort':
            summary.preference.avoid>=2?'review_preference':
            repeated&&plateau?.status==='plateau_candidate'?'review_stalled_high_fatigue':
            repeated?'review_reported_fatigue':
            plateau?.status==='plateau_candidate'?'review_plateau':'no_specific_review_signal';
        exercises.push({identity:structuredClone(latest.identity),dayId:latest.dayId,unit:latest.unit,
            exposures:series.length,receiptIds:series.map(r=>r.receiptId),feedback:summary,
            performance:plateau??{status:'insufficient_comparable_history'},flag,mayAutoApply:false});
    }
    return {status:'effectiveness_review',policyVersion:'exercise-effectiveness-v1',planId,phase:exit.phase,
        weekIds:weeks.map(w=>w.id),exercises,measuredMuscleGrowth:false,mayAutoApply:false};
}

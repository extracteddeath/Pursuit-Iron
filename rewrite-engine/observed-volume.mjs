import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {reviewPerformanceReceipts} from './performance-records.mjs';
import {planWeekHistory} from './continuous-history.mjs';
import {executablePredecessor} from './catalog-contract.mjs';
import {validProgressionContext} from './phase-load-continuity.mjs';

// Observations, not estimates of individual MEV/MRV. Completed working
// sets and a catalog credit model can be measured/recomputed offline.
// Comparable performance is a separate signal, never proof of causality.
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const fail=(reason,detail=null)=>({status:'volume_observation_unresolved',reason,detail,mayAutoApply:false});
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const phases=new Set(['hypertrophy_accumulation','mixed_accumulation','strength_accumulation','intensification','foundation','maintenance']);
const identity=r=>JSON.stringify([r.dayId,r.identity.slotId,r.identity.exerciseId,r.identity.gymId,
    r.identity.equipmentInstanceId,r.identity.attachmentId,r.unit,r.progressionContext?.method,
    r.progressionContext?.phase,r.progressionContext?.reps,r.progressionContext?.rir,r.progressionContext?.repFlex??null]);
const eligible=r=>validProgressionContext(r.progressionContext)&&r.progressionContext.sets===r.plannedWorkingSets&&!r.shortened&&!r.timeLimitedSession&&!r.temporarySession&&!r.temporaryLoad&&!r.interruptionReturn&&
    !r.strengthScheme&&!r.percentageProtocol&&!r.legacyPercentage&&!r.manualEffort&&!r.progressionContext?.straightCurve&&
    r.sets.every(s=>s.status==='performed'&&!s.pain&&!s.interrupted&&!s.nonComparable&&!s.techniqueBreakdown&&s.rir!==null);

export function reviewObservedVolume({workspace,planId,catalog,asOf,maximumWeeks=6}={}){
    const plan=workspace?.plans?.find(p=>p.id===planId);
    if(!plan||!int(asOf,1,Number.MAX_SAFE_INTEGER)||!int(maximumWeeks,4,12)||
        !Array.isArray(catalog)||!catalog.length||new Set(catalog.map(e=>e.id)).size!==catalog.length||
        !Array.isArray(workspace.finishedWorkouts)||!Array.isArray(workspace.coachingReceipts))
        return fail('LOCAL_VOLUME_EVIDENCE_REQUIRED');
    const history=planWeekHistory(plan),exit=history.findLast(w=>w.status==='completed');
    if(!exit||!phases.has(exit.phase))return fail('PRODUCTIVE_BOUNDARY_REQUIRED');
    const selected=[];
    for(let i=history.indexOf(exit);i>=0&&selected.length<maximumWeeks;i--){
        const w=history[i];
        if(w.status!=='completed'||w.phase!==exit.phase)break;
        selected.unshift(w);
    }
    const snapshots=new Map(workspace.finishedWorkouts.map(w=>[w.workoutId,w]));
    if(snapshots.size!==workspace.finishedWorkouts.length)return fail('AMBIGUOUS_LOCAL_HISTORY');
    const wanted=new Set(selected.map(w=>w.id)),storedByWeek=new Map();
    for(const r of workspace.coachingReceipts)if(r.planId===planId&&wanted.has(r.weekId)){
        const group=storedByWeek.get(r.weekId)??[];group.push(r);storedByWeek.set(r.weekId,group);
    }
    const muscles=[...new Set(catalog.flatMap(e=>Object.keys(e.muscles??{})))].sort();
    const targets=[...new Set([...muscles,'lats','upper_back'].map(m=>'direct.'+m)),
        ...muscles.map(m=>'fractional.'+m)];
    const weeks=[],all=[],seen=new Set();let priorEnd=0;
    for(const w of selected){
        const receipts=[],rows=[],workoutIds=[];let firstCompletion=null;
        for(const session of w.sessions){
            const entry=plan.calendar?.entries?.find(e=>e.weekId===w.id&&e.dayId===session.dayId);
            const snap=snapshots.get(entry?.workoutId),replay=restoreWorkout(snap);
            if(entry?.status!=='completed'||replay.status!=='session_ready'||replay.state.status!=='finished'||
                replay.state.finishedAt!==snap.finishedAt||!int(snap.finishedAt,priorEnd+1,asOf)||
                replay.state.issuance.planId!==planId||replay.state.issuance.weekId!==w.id||
                replay.state.issuance.dayId!==session.dayId||seen.has(snap.workoutId))
                return fail('COMPLETE_CHRONOLOGICAL_REPLAY_REQUIRED',w.id);
            seen.add(snap.workoutId);priorEnd=snap.finishedAt;workoutIds.push(snap.workoutId);
            if(firstCompletion===null)firstCompletion=snap.finishedAt;
            const actual=workoutReceipts(replay.state).receipts;
            if(actual.length!==session.exercises.length||session.exercises.some(e=>!actual.some(r=>
                r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId&&r.plannedWorkingSets===e.sets)))
                return fail('ACTUAL_ROSTER_MISMATCH',w.id);
            receipts.push(...actual);
            rows.push({dayId:session.dayId,exercises:actual.map(r=>({slotId:r.identity.slotId,
                exerciseId:r.identity.exerciseId,sets:r.sets.filter(s=>s.status==='performed').length}))
                .filter(e=>e.sets>0)});
        }
        const stored=storedByWeek.get(w.id)??[];
        if(stored.length!==receipts.length||receipts.some(r=>!stored.some(s=>eq(r,s))))
            return fail('LOCAL_RECEIPT_RECONCILIATION_REQUIRED',w.id);
        const dose=executablePredecessor({sessions:rows},catalog,targets);
        if(dose.status!=='predecessor_ready')return fail('ACTUAL_DOSE_RECOMPUTATION_REQUIRED',w.id);
        const full=receipts.every(eligible);
        weeks.push({weekId:w.id,blockId:w.blockId,workoutIds,firstCompletion,lastCompletion:priorEnd,
            workingSets:dose.predecessor.workingSets,
            directAndFractional:Object.fromEntries(dose.predecessor.ledger.map(x=>[x.id,x.actual])),
            comparable:full});
        all.push(receipts);
    }
    const last=all.at(-1),baseline=last?.map(identity).sort()??[];
    let start=all.length;
    while(start>0&&weeks[start-1].comparable&&eq(all[start-1].map(identity).sort(),baseline))start--;
    const comparable=all.slice(start);
    const performance=reviewPerformanceReceipts(comparable.flat());
    if(performance.status!=='performance_review')return fail('PERFORMANCE_OBSERVATION_UNRESOLVED',performance.reason);
    const byReceipt=new Map(Object.values(performance.plateaus).filter(p=>p.receiptId).map(p=>[p.receiptId,p]));
    const latest=comparable.at(-1)??[];
    const slots=latest.map(r=>({slotId:r.identity.slotId,dayId:r.dayId,exerciseId:r.identity.exerciseId,
        status:byReceipt.get(r.receiptId)?.status??'insufficient_comparable_history',
        gains:byReceipt.get(r.receiptId)?.gains??[],declines:byReceipt.get(r.receiptId)?.declines??[]}));
    const directTargets=targets.filter(x=>x.startsWith('direct.'));
    // One credit calculation per slot rather than per muscle × slot.
    const creditBySlot=new Map();
    for(const slot of slots){
        const dose=executablePredecessor({sessions:[{dayId:slot.dayId,exercises:[{
            slotId:slot.slotId,exerciseId:slot.exerciseId,sets:1}]}]},catalog,directTargets);
        if(dose.status!=='predecessor_ready')return fail('SLOT_CREDIT_RECOMPUTATION_REQUIRED',slot.slotId);
        creditBySlot.set(JSON.stringify([slot.dayId,slot.slotId]),new Set(dose.predecessor.ledger.filter(x=>x.actual===1000).map(x=>x.id)));
    }
    const observations=directTargets.map(target=>{
        const observed=weeks.map(w=>w.directAndFractional[target]??0);
        const doses=weeks.slice(start).map(w=>w.directAndFractional[target]??0);
        const related=slots.filter(s=>creditBySlot.get(JSON.stringify([s.dayId,s.slotId])).has(target));
        const progressing=related.filter(s=>['progressing','recent_progress'].includes(s.status)).length;
        const plateau=related.filter(s=>s.status==='plateau_candidate').length;
        const regressions=related.filter(s=>s.status==='review_regression'||s.declines.length>0).length;
        const status=comparable.length<4||!related.length?'collecting_evidence':
            regressions?'review_performance_change':progressing?'observed_progress':
            plateau===related.length?'review_stalled_performance':'insufficient_comparable_history';
        return {target,observedDirectMilliSets:observed,comparableDirectMilliSets:doses,
            minimumObservedMilliSets:observed.length?Math.min(...observed):null,
            maximumObservedMilliSets:observed.length?Math.max(...observed):null,relatedSlots:related.map(s=>s.slotId),
            status,progressing,plateau,regressions,
            recommendation:status==='observed_progress'?'MAINTAIN_PRODUCTIVE_DOSE':
                status==='review_stalled_performance'?'REVIEW_DOSE_RECOVERY_AND_EXERCISE_OPTIONS':
                status==='review_performance_change'?'REVIEW_MIXED_OR_DECLINING_PERFORMANCE':'COLLECT_COMPARABLE_EVIDENCE'};
    }).filter(x=>x.observedDirectMilliSets.some(d=>d>0));
    return {status:'volume_observation_ready',policyVersion:'observed-dose-v1',planId,planRevision:plan.revision,
        weeks,comparableWeeks:comparable.length,slots,observations,dosePeriod:'completed_training_week_not_calendar_week',
        individualRecoveryLimitMeasured:false,
        automaticDoseChange:false,mayAutoApply:false};
}


// A narrow, explicitly requested one-set experiment, not an inferred
// optimal dose. Full construction and exact approval are still required.
export function reviewVolumeExperiment({workspace,planId,catalog,asOf,target,feedback}={}){
    const refused=(reason,detail=null)=>({status:'volume_experiment_unresolved',reason,detail,mayAutoApply:false});
    const p=workspace?.plans?.find(x=>x.id===planId);
    if(!p?.continuous?.permissions?.volume||workspace.activeWorkout||
        !p.weeks?.length||p.weeks.some(w=>w.status!=='completed')||
        !['hypertrophy_accumulation','mixed_accumulation'].includes(p.weeks.at(-1).phase))
        return refused('COMPLETED_PRODUCTIVE_BOUNDARY_AND_PERMISSION_REQUIRED');
    if(!feedback||feedback.target!==target||feedback.weekId!==p.weeks.at(-1).id||
        feedback.recovery!=='adequate'||feedback.discomfort!=='none'||feedback.availableTime!==true||
        feedback.wantsDoseExperiment!==true)return refused('EXPLICIT_CURRENT_ATHLETE_FEEDBACK_REQUIRED');
    const evidence=reviewObservedVolume({workspace,planId,catalog,asOf});
    if(evidence.status!=='volume_observation_ready'||evidence.comparableWeeks<4)
        return refused('FOUR_COMPARABLE_TRAINING_WEEKS_REQUIRED',evidence.reason);
    const observation=evidence.observations.find(o=>o.target===target);
    if(!observation||observation.status!=='review_stalled_performance'||
        new Set(observation.comparableDirectMilliSets.slice(-4)).size!==1)
        return refused('STABLE_STALLED_DOSE_REQUIRED');
    const exit=p.weeks.at(-1),slots=new Set(observation.relatedSlots),candidates=[];
    for(const session of exit.sessions)for(const e of session.exercises){
        const prescription=e.prescription;
        if(!slots.has(e.slotId)||prescription.role!=='hypertrophy_isolation'||e.sets<2||e.sets>=6||
            e.protected||e.userOwned||exit.protectedSlotIds?.includes(e.slotId)||
            prescription.owner==='manual'||prescription.progressionSelection?.source==='manual'||
            Object.values(prescription.ownership??{}).includes('user')||prescription.advancedTechnique||
            (session.executionGroups??[]).some(g=>g.optionIds.includes(e.slotId)))continue;
        candidates.push({slotId:e.slotId,dayId:session.dayId,exerciseId:e.exerciseId,
            before:e.sets,after:e.sets+1});
    }
    if(!candidates.length)return refused('NO_UNPROTECTED_ISOLATION_EXPERIMENT_SLOT');
    candidates.sort((a,b)=>a.before-b.before||(a.slotId<b.slotId?-1:a.slotId>b.slotId?1:0));
    return {status:'volume_experiment_review',policyVersion:'volume-experiment-v1',target,
        planId,planRevision:p.revision,workspaceRevision:workspace.revision,
        baselineWeekId:exit.id,observation,feedback:structuredClone(feedback),candidates,
        maximumAdditionalWorkingSets:1,requiresConstructionAudit:true,mayAutoApply:false};
}

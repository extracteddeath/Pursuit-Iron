import {frequencyHistory,frequencyDecision,blocksTrainingIncrease} from './frequency-review.mjs';
import {acceptedBelowRange} from './rep-flex.mjs';
import {regions} from './regional-allocation.mjs';
import {muscleDose} from './muscle-parts.mjs';
import {validEquipmentReceiptPartition} from './mixed-equipment-receipts.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {reviewPerformanceReceipts,performanceComparisonContext} from './performance-records.mjs';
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
    r.progressionContext?.phase,r.progressionContext?.reps,r.progressionContext?.rir,r.progressionContext?.repFlex??null,
    r.observedTechnique??null,r.observedRest?{...r.observedRest,
        // An experiment deliberately adds one set at the same rest policy.
        // Preserve changes in rest, but not repeated identical positions.
        working:r.observedRest.working.filter((v,i,a)=>i===0||!eq(v,a[i-1]))}:null]);
const eligible=r=>validProgressionContext(r.progressionContext)&&r.progressionContext.sets===r.plannedWorkingSets&&!r.mixedEquipment&&!r.shortened&&!r.timeLimitedSession&&!r.temporarySession&&!r.temporaryLoad&&!r.interruptionReturn&&
    !r.supplementalSets?.length&&!r.clockInterruptedExposure&&!r.observedTechniqueAdverse&&!r.strengthScheme&&!r.percentageProtocol&&!r.legacyPercentage&&!r.manualEffort&&!r.progressionContext?.straightCurve&&
    r.sets.every(s=>s.status==='performed'&&!s.pain&&!s.interrupted&&!s.nonComparable&&!s.techniqueBreakdown&&s.recordIneligible!==true&&s.rir!==null);

// Explain why a fully logged week may not be valid comparative evidence.
// These codes are diagnostic only and do not loosen the eligibility gate.
function comparabilityReasons(r){
    const reasons=[];
    if(!validProgressionContext(r.progressionContext)||r.progressionContext?.sets!==r.plannedWorkingSets)reasons.push('PRESCRIPTION_CONTEXT_UNAVAILABLE');
    if(r.mixedEquipment)reasons.push('MIXED_EQUIPMENT');
    if(r.shortened||r.timeLimitedSession)reasons.push('TIME_LIMITED');
    if(r.temporarySession||r.temporaryLoad||r.interruptionReturn)reasons.push('TEMPORARY_OR_RETURN_EXPOSURE');
    if(r.supplementalSets?.length)reasons.push('SUPPLEMENTAL_WORK');
    if(r.clockInterruptedExposure)reasons.push('CLOCK_INTERRUPTED');
    if(r.observedTechniqueAdverse)reasons.push('TECHNIQUE_ADVERSE');
    if(r.strengthScheme||r.percentageProtocol||r.legacyPercentage||r.manualEffort||r.progressionContext?.straightCurve)reasons.push('SPECIALIZED_PRESCRIPTION');
    if(r.sets.some(s=>s.status!=='performed'))reasons.push('INCOMPLETE_WORK');
    if(r.sets.some(s=>s.status==='performed'&&s.rir===null))reasons.push('EFFORT_UNKNOWN');
    if(r.sets.some(s=>s.pain||s.interrupted||s.nonComparable||s.techniqueBreakdown))reasons.push('ADVERSE_OR_NONCOMPARABLE_ACTUAL');
    if(r.sets.some(s=>s.recordIneligible===true))reasons.push('UNVERIFIED_COMPARABLE_LOAD');
    return reasons;
}

function observeVolume({workspace,planId,catalog,asOf,maximumWeeks=6,includeComparabilityDiagnostics=false,includeMuscles=false}={},internal=false){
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
    // Back is shown as lats, upper back and lower back: keep the regional
    // credited ledgers beside the direct ones, as the plan's audit does.
    const targets=[...new Set([...muscles,'lats','upper_back'].map(m=>'direct.'+m)),
        ...muscles.map(m=>'fractional.'+m),'region.lats','region.upper_back'];
    const weeks=[],all=[],seen=new Set();let priorEnd=0;
    for(const w of selected){
        const receipts=[],rows=[],workoutIds=[],techniques=new Map();let firstCompletion=null;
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
            for(const r of actual){
                techniques.set(r.receiptId,performanceComparisonContext(replay.state,r));
            }
            const bySlot=new Map();
            for(const r of actual){const group=bySlot.get(r.identity.slotId)??[];group.push(r);bySlot.set(r.identity.slotId,group);}
            if(bySlot.size!==session.exercises.length||session.exercises.some(e=>{
                const group=bySlot.get(e.slotId);
                return !group||group.some(r=>r.identity.exerciseId!==e.exerciseId||r.plannedWorkingSets!==e.sets)||
                    (group.length>1?!validEquipmentReceiptPartition(group):group[0].mixedEquipment===true);
            }))return fail('ACTUAL_ROSTER_MISMATCH',w.id);
            receipts.push(...actual);
            rows.push({dayId:session.dayId,exercises:session.exercises.map(e=>({slotId:e.slotId,
                exerciseId:e.exerciseId,sets:bySlot.get(e.slotId).flatMap(r=>[...r.sets,...(r.supplementalSets??[])]).filter(s=>s.status==='performed').length}))
                .filter(e=>e.sets>0)});
        }
        const stored=storedByWeek.get(w.id)??[];
        if(stored.length!==receipts.length||receipts.some(r=>!stored.some(s=>eq(r,s))))
            return fail('LOCAL_RECEIPT_RECONCILIATION_REQUIRED',w.id);
        const dose=executablePredecessor({sessions:rows},catalog,targets);
        if(dose.status!=='predecessor_ready')return fail('ACTUAL_DOSE_RECOMPUTATION_REQUIRED',w.id);
        const compared=receipts.map(r=>({...r,...techniques.get(r.receiptId)}));
        const full=compared.every(eligible);
        weeks.push({weekId:w.id,blockId:w.blockId,workoutIds,firstCompletion,lastCompletion:priorEnd,
            workingSets:dose.predecessor.workingSets,
            directAndFractional:Object.fromEntries(dose.predecessor.ledger.map(x=>[x.id,x.actual])),
            ...(includeMuscles===true?{muscles:muscleDose({sessions:rows},catalog)}:{}),
            comparable:full});
        all.push(compared);
    }
    const last=all.at(-1),baseline=last?.map(identity).sort()??[];
    let start=all.length;
    while(start>0&&weeks[start-1].comparable&&eq(all[start-1].map(identity).sort(),baseline))start--;
    const comparable=all.slice(start);
    const comparability=includeComparabilityDiagnostics===true?{
        policyVersion:'volume-comparability-diagnostics-v1',requiredComparableWeeks:4,
        eligibleWeeks:weeks.filter(w=>w.comparable).length,contiguousComparableWeeks:comparable.length,
        weeks:weeks.map((w,i)=>{
            const excluded=all[i].filter(r=>!eligible(r)).map(r=>({dayId:r.dayId,slotId:r.identity.slotId,
                reasons:comparabilityReasons(r)}));
            const matchesLatestContext=eq(all[i].map(identity).sort(),baseline);
            return {weekId:w.weekId,eligible:w.comparable,matchesLatestContext,inComparableWindow:i>=start,
                reasons:[...(excluded.length?['INELIGIBLE_EXPOSURES']:[]),
                    ...(!matchesLatestContext?['PRESCRIPTION_OR_EQUIPMENT_CONTEXT_CHANGED']:[]),
                    ...(w.comparable&&matchesLatestContext&&i<start?['COMPARABLE_WINDOW_INTERRUPTED']:[])],excluded};
        }),mayAutoApply:false}:null;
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
        automaticDoseChange:false,mayAutoApply:false,...(comparability?{comparability}:{}),...(internal?{comparableReceipts:comparable,replayedWeeks:all}: {})};
}


export function reviewObservedVolume(input){return observeVolume(input);}
 
// An isolated dose trial requires every slot's planned and performed
// working-set count to stay fixed except the explicitly selected slot.
// A change elsewhere may alter fatigue even when the target's direct
// ledger is unchanged. Receipt eligibility and replay are checked first.
export function stableExperimentBaseline(groups){
    if(!Array.isArray(groups)||groups.length!==4||groups.some(g=>!Array.isArray(g)||!g.length))return false;
    const reference=groups[3],keys=reference.map(identity);
    if(new Set(keys).size!==keys.length)return false;
    return groups.every(g=>{
        const index=new Map(g.map(r=>[identity(r),r]));
        return g.length===keys.length&&index.size===keys.length&&reference.every(r=>{
            const x=index.get(identity(r));
            return x?.plannedWorkingSets===r.plannedWorkingSets&&x.sets.length===r.plannedWorkingSets&&
                x.sets.every(set=>set.status==='performed');
        });
    });
}

export function experimentRosterUnchanged(groups,metadata){
    if(!Array.isArray(groups)||groups.length!==8||groups.some(g=>!Array.isArray(g)))return false;
    const original=groups[3],keys=original.map(identity);
    if(new Set(keys).size!==keys.length||groups.some(g=>g.length!==keys.length||
        new Set(g.map(identity)).size!==keys.length))return false;
    const selected=original.filter(r=>r.identity.slotId===metadata.slotId&&r.dayId===metadata.dayId);
    if(selected.length!==1||selected[0].identity.exerciseId!==metadata.exerciseId||
        selected[0].plannedWorkingSets!==metadata.beforeSets)return false;
    const indexes=groups.map(g=>new Map(g.map(r=>[identity(r),r])));
    return original.every(r=>{
        const chosen=r===selected[0],key=identity(r);
        return indexes.every((g,j)=>{
            const x=g.get(key),expected=r.plannedWorkingSets+(chosen&&j>=4?1:0);
            return x?.plannedWorkingSets===expected&&x.sets.length===expected&&
                x.sets.every(set=>set.status==='performed');
        });
    });
}

// Compare equal numbers of actual working sets at the same exercise,
// equipment, prescription and effort context. The extra set's own work
// is recorded in the ordinary dose/PR ledger, but cannot alone certify
// improved performance from this experiment.
export function reviewVolumeExperimentOutcome({workspace,planId,catalog,asOf}={}){
    const p=workspace?.plans?.find(x=>x.id===planId);
    const unresolved=(reason,detail=null)=>({status:'volume_experiment_outcome_unresolved',reason,detail,mayAutoApply:false});
    if(!p||!int(asOf,1,Number.MAX_SAFE_INTEGER)||!Array.isArray(catalog))return unresolved('PLAN_AND_EVIDENCE_CONTEXT_REQUIRED');
    const history=planWeekHistory(p),first=history.findLast(w=>w.volumeExperiment);
    if(!first)return {status:'no_volume_experiment',mayAutoApply:false};
    const m=first.volumeExperiment,i=history.indexOf(first),baseline=history.slice(i-4,i),followup=history.slice(i,i+4);
    if(m.policyVersion!=='volume-experiment-v1'||!Array.isArray(m.baselineWeekIds)||baseline.length!==4||
        !eq(m.baselineWeekIds,baseline.map(w=>w.id))||m.baselineWeekId!==baseline.at(-1).id||
        typeof m.target!=='string'||!m.target.startsWith('direct.')||
        !int(m.baselineMilliSets,1000,600000)||m.proposedMilliSets!==m.baselineMilliSets+1000||
        !int(m.beforeSets,2,5)||m.afterSets!==m.beforeSets+1)
        return unresolved('INVALID_EXPERIMENT_PROVENANCE');
    const completed=followup.filter(w=>w.status==='completed').length;
    const base={experimentWeekId:first.id,target:m.target,selectedSlotId:m.slotId,
        baselineWeekIds:m.baselineWeekIds,completedFollowupWeeks:completed,requiredFollowupWeeks:4,
        baselineMilliSets:m.baselineMilliSets,proposedMilliSets:m.proposedMilliSets,
        measuredCausality:false,mayAutoApply:false};
    if(followup.some(w=>w.phase!==first.phase))return {...base,status:'volume_experiment_review',outcome:'phase_changed'};
    if(completed<4)return {...base,status:'volume_experiment_review',outcome:'collecting_followup'};
    // Evaluate the fixed four-week follow-up, even if training continued.
    // Use a read-only plan prefix so unrelated later phases never rewrite
    // the evidence window. Retain the original completed receipts.
    const endIndex=i+4,window=history.slice(i-4,endIndex),prefix=history.slice(0,endIndex);
    const bounded={...workspace,plans:workspace.plans.map(plan=>plan.id===planId?
        {...plan,archivedBlocks:[],weeks:prefix}:plan)};
    const evidence=observeVolume({workspace:bounded,planId,catalog,asOf,maximumWeeks:8},true);
    if(evidence.status!=='volume_observation_ready'||evidence.comparableWeeks!==8||
        !eq(evidence.weeks.map(w=>w.weekId),window.map(w=>w.id)))
        return {...base,status:'volume_experiment_review',outcome:'insufficient_comparable_followup',reason:evidence.reason??'COMPARABILITY_CHANGED'};
    const doses=evidence.weeks.map(w=>w.directAndFractional[m.target]??0);
    if(doses.slice(0,4).some(n=>n!==m.baselineMilliSets)||doses.slice(4).some(n=>n!==m.proposedMilliSets))
        return {...base,status:'volume_experiment_review',outcome:'dose_changed',observedMilliSets:doses};
    const groups=evidence.comparableReceipts,original=groups[3],slots=[];
    if(!experimentRosterUnchanged(groups,m))
        return {...base,status:'volume_experiment_review',outcome:'programming_changed',
            reason:'UNRELATED_OR_SELECTED_WORKING_DOSE_CHANGED'};
    for(const r of original){
        const key=identity(r),count=r.plannedWorkingSets;
        const direct=executablePredecessor({sessions:[{dayId:r.dayId,exercises:[{
            slotId:r.identity.slotId,exerciseId:r.identity.exerciseId,sets:1}]}]},catalog,[m.target]);
        if(direct.status!=='predecessor_ready')return unresolved('EXPERIMENT_CREDIT_UNRESOLVED');
        if(direct.predecessor.ledger[0].actual!==1000)continue;
        const selected=r.identity.slotId===m.slotId&&r.dayId===m.dayId;
        const matches=groups.map(g=>g.find(x=>identity(x)===key));
        if(matches.some((x,j)=>!x||x.plannedWorkingSets!==count+(selected&&j>=4?1:0))||
            (selected&&(count!==m.beforeSets||r.identity.exerciseId!==m.exerciseId)))
            return {...base,status:'volume_experiment_review',outcome:'programming_changed'};
        const matched=matches.map(x=>({...x,plannedWorkingSets:count,
            progressionContext:{...x.progressionContext,sets:count},sets:x.sets.filter(s=>s.position<=count),
             ...(x.observedRest?{observedRest:{...x.observedRest,working:x.observedRest.working.slice(0,count)}}:{})}));
        // Compare each follow-up exposure with the last pre-experiment
        // exposure; use the existing independent-metric comparator.
        const outcomes=matched.slice(4).map(x=>{
            const review=reviewPerformanceReceipts([matched[3],x]);
            return review.status==='performance_review'?Object.values(review.plateaus).find(v=>v.receiptId===x.receiptId):null;
        });
        if(outcomes.some(x=>!x||x.exposures!==2||!Array.isArray(x.gains)||!Array.isArray(x.declines)))
            return unresolved('EXPERIMENT_PERFORMANCE_UNRESOLVED');
        slots.push({slotId:r.identity.slotId,dayId:r.dayId,exerciseId:r.identity.exerciseId,
            matchedWorkingSets:count,selected,gains:outcomes.map(x=>x.gains??[]),
            declines:outcomes.map(x=>x.declines??[])});
    }
    if(!slots.some(x=>x.selected))return unresolved('EXPERIMENT_SLOT_NOT_FOUND');
    // A protected lift (a strength anchor) that met its target before the
    // trial and then missed it during the trial is a tradeoff the athlete
    // weighs; the extra set is never credited as a win over it (register
    // I19, case A051). A skipped working position counts as a miss.
    const protectedSlots=new Set(window.flatMap(w=>w.sessions.flatMap(s=>s.exercises
        .filter(e=>['primary_strength','secondary_strength'].includes(e.prescription?.role))
        .map(e=>JSON.stringify([s.dayId,e.slotId])))));
    const metTarget=r=>!!r&&Array.from({length:r.plannedWorkingSets},(_,k)=>r.sets.find(t=>t.position===k+1)).every(t=>{
        if(!t||t.status!=='performed')return false;
        const low=Number.isInteger(t.issuedReps)?t.issuedReps:r.progressionContext?.reps?.[0];
        return !Number.isInteger(low)||t.reps>=low;
    });
    const protectedMisses=[];
    for(const r of original){
        if(!protectedSlots.has(JSON.stringify([r.dayId,r.identity.slotId]))||!metTarget(r))continue;
        groups.slice(4).forEach((g,j)=>{
            const x=g.find(y=>identity(y)===identity(r));
            if(!metTarget(x))protectedMisses.push({slotId:r.identity.slotId,dayId:r.dayId,exerciseId:r.identity.exerciseId,followupWeek:j+1});
        });
    }
    if(protectedMisses.length)return {...base,status:'volume_experiment_review',observedMilliSets:doses,slots,protectedMisses,
        outcome:'protected_lift_tradeoff',recommendation:'REVIEW_WITH_ATHLETE_BEFORE_FURTHER_DOSE_CHANGE'};
    // Require the same improvement metric in both final exposures;
    // alternating isolated metrics are not sustained matched improvement.
    const sustained=slots.some(x=>x.gains.at(-2).some(metric=>x.gains.at(-1).includes(metric)));
    const declines=slots.some(x=>x.declines.some(d=>d.length>0));
    return {...base,status:'volume_experiment_review',observedMilliSets:doses,slots,
        outcome:declines?'mixed_or_declining_performance':sustained?'matched_performance_improved':'no_sustained_matched_improvement',
        recommendation:'REVIEW_WITH_ATHLETE_BEFORE_FURTHER_DOSE_CHANGE'};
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
    const existing=planWeekHistory(p).findLast(w=>w.volumeExperiment);
    if(existing){
        const outcome=reviewVolumeExperimentOutcome({workspace,planId,catalog,asOf});
        const measured=['matched_performance_improved','no_sustained_matched_improvement','mixed_or_declining_performance','protected_lift_tradeoff'];
        const inconclusive=['phase_changed','insufficient_comparable_followup','dose_changed','programming_changed'];
        // Acknowledge an interrupted experiment without claiming a result.
        // Pending evidence and corrupt provenance are never closable here.
        // The fresh experiment still requires its own four-week baseline,
        // explicit athlete feedback, construction audit and exact approval.
        const reviewed=outcome.status==='volume_experiment_review'&&
            feedback?.reviewedExperimentWeekId===existing.id&&
            (measured.includes(outcome.outcome)||
                (inconclusive.includes(outcome.outcome)&&feedback.priorExperimentDisposition==='close_without_conclusion'));
        const recorded=outcome.status==='volume_experiment_review'&&
            (p.volumeExperimentDecisions??[]).some(d=>d.policyVersion==='volume-decision-v1'&&
                d.experimentWeekId===existing.id&&eq(d.outcome,outcome)&&
                (d.disposition==='retain_current_dose'&&measured.includes(outcome.outcome)||
                    d.disposition==='close_without_conclusion'&&inconclusive.includes(outcome.outcome)));
        const reversed=planWeekHistory(p).some(w=>w.status==='completed'&&
            w.volumeExperimentResolution?.experimentWeekId===existing.id&&
            w.volumeExperimentResolution.disposition==='reverse'&&
            w.volumeExperimentResolution.outcome===outcome.outcome);
        if(!reviewed&&!recorded&&!reversed)return refused('PRIOR_VOLUME_EXPERIMENT_REVIEW_REQUIRED',outcome);
    }
    if(!feedback||feedback.target!==target||feedback.weekId!==p.weeks.at(-1).id||
        feedback.recovery!=='adequate'||feedback.discomfort!=='none'||feedback.availableTime!==true||
        feedback.wantsDoseExperiment!==true)return refused('EXPLICIT_CURRENT_ATHLETE_FEEDBACK_REQUIRED');
    const evidence=observeVolume({workspace,planId,catalog,asOf},true);
    if(evidence.status!=='volume_observation_ready'||evidence.comparableWeeks<4)
        return refused('FOUR_COMPARABLE_TRAINING_WEEKS_REQUIRED',evidence.reason);
    if(!stableExperimentBaseline(evidence.comparableReceipts.slice(-4)))
        return refused('STABLE_WHOLE_ROSTER_BASELINE_REQUIRED');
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
        baselineWeekId:exit.id,baselineWeekIds:evidence.weeks.slice(-4).map(w=>w.weekId),observation,feedback:structuredClone(feedback),candidates,
        maximumAdditionalWorkingSets:1,requiresConstructionAudit:true,mayAutoApply:false};
}

// A reversal is a separate, explicit review of the most recent completed
// experiment. Only the exact added set is eligible; a stale follow-up,
// phase change or protected prescription requires a different review.
export function reviewVolumeExperimentReversal({workspace,planId,catalog,asOf,target,feedback}={}){
    const refused=(reason,detail=null)=>({status:'volume_experiment_unresolved',reason,detail,mayAutoApply:false});
    const p=workspace?.plans?.find(x=>x.id===planId);
    if(!p?.continuous?.permissions?.volume||workspace.activeWorkout||
        !p.weeks?.length||p.weeks.some(w=>w.status!=='completed'))
        return refused('COMPLETED_PRODUCTIVE_BOUNDARY_AND_PERMISSION_REQUIRED');
    const history=planWeekHistory(p),first=history.findLast(w=>w.volumeExperiment),exit=history.at(-1);
    if(!first||history.indexOf(first)+3!==history.length-1||exit.phase!==first.phase)
        return refused('CURRENT_COMPLETED_EXPERIMENT_REQUIRED');
    const outcome=reviewVolumeExperimentOutcome({workspace,planId,catalog,asOf});
    if(outcome.status!=='volume_experiment_review'||
        !['no_sustained_matched_improvement','mixed_or_declining_performance','protected_lift_tradeoff'].includes(outcome.outcome))
        return refused('REVERSAL_OUTCOME_REVIEW_REQUIRED',outcome);
    if((p.volumeExperimentDecisions??[]).some(d=>d.experimentWeekId===first.id&&eq(d.outcome,outcome)))
        return refused('EXPERIMENT_ALREADY_RESOLVED');
    const m=first.volumeExperiment;
    if(target!==m.target||feedback?.target!==target||feedback?.weekId!==exit.id||
        feedback?.reviewedExperimentWeekId!==first.id||feedback?.wantsDoseReversal!==true)
        return refused('EXPLICIT_CURRENT_REVERSAL_CONSENT_REQUIRED');
    const day=exit.sessions.find(s=>s.dayId===m.dayId),e=day?.exercises.find(x=>x.slotId===m.slotId);
    const prescription=e?.prescription;
    if(!e||e.exerciseId!==m.exerciseId||e.sets!==m.afterSets||!prescription||
        prescription.role!=='hypertrophy_isolation'||e.protected||e.userOwned||
        exit.protectedSlotIds?.includes(e.slotId)||prescription.owner==='manual'||
        prescription.progressionSelection?.source==='manual'||Object.values(prescription.ownership??{}).includes('user')||
        prescription.advancedTechnique||(day.executionGroups??[]).some(g=>g.optionIds.includes(e.slotId)))
        return refused('REVERSAL_SLOT_CHANGED_OR_PROTECTED');
    return {status:'volume_experiment_review',policyVersion:'volume-experiment-reversal-v1',disposition:'reverse',
        target,planId,planRevision:p.revision,workspaceRevision:workspace.revision,baselineWeekId:exit.id,
        experimentWeekId:first.id,outcome,feedback:structuredClone(feedback),
        candidates:[{slotId:e.slotId,dayId:day.dayId,exerciseId:e.exerciseId,before:e.sets,after:m.beforeSets}],
        maximumRemovedWorkingSets:1,requiresConstructionAudit:true,mayAutoApply:false};
}


const measuredOutcomes=['matched_performance_improved','no_sustained_matched_improvement','mixed_or_declining_performance','protected_lift_tradeoff'];
const inconclusiveOutcomes=['phase_changed','insufficient_comparable_followup','dose_changed','programming_changed'];

// Acknowledgement only: does not issue work, change dose, or promise
// that a measured improvement was caused by the extra set.
export function reviewVolumeExperimentDecision({workspace,planId,catalog,asOf,decision}={}){
    const refused=(reason,detail=null)=>({status:'volume_decision_unresolved',reason,detail,mayAutoApply:false});
    const p=workspace?.plans?.find(x=>x.id===planId);
    if(!p?.continuous||workspace.activeWorkout&&workspace.activeWorkout.status!=='finished')
        return refused('CONTINUOUS_PLAN_AND_NO_ACTIVE_WORKOUT_REQUIRED');
    const history=planWeekHistory(p),first=history.findLast(w=>w.volumeExperiment);
    if(!first||decision?.experimentWeekId!==first.id||decision.confirmed!==true)
        return refused('EXPLICIT_CURRENT_EXPERIMENT_DECISION_REQUIRED');
    const outcome=reviewVolumeExperimentOutcome({workspace,planId,catalog,asOf});
    if(outcome.status!=='volume_experiment_review')return refused('EXPERIMENT_OUTCOME_REQUIRED',outcome);
    if((p.volumeExperimentDecisions??[]).some(d=>d.experimentWeekId===first.id&&eq(d.outcome,outcome))||
        history.some(w=>w.volumeExperimentResolution?.experimentWeekId===first.id))
        return refused('EXPERIMENT_ALREADY_RESOLVED');
    if(decision.disposition==='close_without_conclusion'){
        if(!inconclusiveOutcomes.includes(outcome.outcome))return refused('INCONCLUSIVE_OUTCOME_REQUIRED');
    }else if(decision.disposition==='retain_current_dose'){
        const exit=history.at(-1),m=first.volumeExperiment;
        const e=exit.sessions?.find(s=>s.dayId===m.dayId)?.exercises.find(x=>x.slotId===m.slotId);
        if(!measuredOutcomes.includes(outcome.outcome)||exit.status!=='completed'||exit.phase!==first.phase||
            decision.weekId!==exit.id||decision.recovery!=='adequate'||decision.discomfort!=='none'||
            !e||e.exerciseId!==m.exerciseId||e.sets!==m.afterSets)
            return refused('CURRENT_TOLERATED_EXPERIMENT_DOSE_REQUIRED');
    }else return refused('INVALID_EXPERIMENT_DISPOSITION');
    return {status:'volume_decision_review',record:{policyVersion:'volume-decision-v1',
        experimentWeekId:first.id,disposition:decision.disposition,reviewedAt:asOf,
        outcome:structuredClone(outcome),feedback:structuredClone(decision)},mayAutoApply:false};
}

// A recommendation is never a prescription edit. Only the existing audited
// experiment path can promote a plateau to a one-set construction trial.
// Evaluate missed lower bounds against the target in force on that day.
// A scheduled RIR change resets plateau comparisons but cannot erase misses.
const missKey=r=>identity({...r,progressionContext:{...r.progressionContext,rir:null}});
function missedSlots(group){
    return group.filter(r=>eligible(r)&&r.sets.some(s=>s.reps<r.progressionContext.reps[0]&&
        s.rir<=r.progressionContext.rir&&!acceptedBelowRange(s,r.progressionContext)))
        .map(missKey);
}
export function muscleDecision({trend,repeatedMiss=false,weeks,stable,feedback,lowReadiness,pain,stale,floor,sets}){
    const hold=reason=>({action:'hold',reason,delta:0});
    if(pain||feedback?.discomfort==='pain')return {...hold('DISCOMFORT_REVIEW'),action:'review'};
    if(stale)return hold('STALE_HISTORY');
    if(repeatedMiss||trend==='repeated_regression'){
        if(feedback?.recovery!=='poor'||feedback.discomfort!=='none')return hold('REVIEW_REPEATED_DECLINE');
        if(floor==null||sets-1<Math.max(1,floor))return {...hold('PROTECTED_FLOOR'),action:'recovery_review'};
        return {action:'reduce_review',delta:-1,reason:repeatedMiss?'REPEATED_MISSES_AND_POOR_RECOVERY':'REPEATED_DECLINE_AND_POOR_RECOVERY'};
    }
    if(lowReadiness||feedback?.recovery==='poor')return hold('RECOVERY_LIMITED');
    if(weeks<2)return hold('COLLECT_MATCHED_EXPOSURES');
    if(trend==='progress')return hold('KEEP_PRODUCTIVE_DOSE');
    if(trend!=='plateau'||weeks<4||!stable)return hold('NO_STABLE_PLATEAU');
    if(feedback?.recovery!=='adequate'||feedback.discomfort!=='none')return hold('CURRENT_RECOVERY_REQUIRED');
    if(feedback.availableTime!==true)return hold('NO_CONFIRMED_CAPACITY');
    return hold('REVIEW_STABLE_PLATEAU');
}

export function adaptiveWeek({workspace,planId,catalog,asOf,feedback=[],lowReadiness=false}={}){
    const plan=workspace?.plans?.find(p=>p.id===planId);
    if(!plan||workspace.activeWorkout||!Array.isArray(feedback))return fail('INACTIVE_OR_MISSING_CONTEXT');
    const exit=plan.weeks.findLast(w=>w.status==='completed');
    if(!exit||!['hypertrophy_accumulation','mixed_accumulation'].includes(exit.phase)||
       plan.weeks.slice(plan.weeks.indexOf(exit)+1).some(w=>w.sessions.some(s=>
           ['completed','skipped'].includes(plan.calendar?.entries?.find(x=>x.weekId===w.id&&x.dayId===s.dayId)?.status))))
        return fail('CLEAN_PRODUCTIVE_WEEK_BOUNDARY_REQUIRED');
    const input={workspace,planId,catalog,asOf};
    const evidence=observeVolume({...input,maximumWeeks:12},true);
    if(evidence.status!=='volume_observation_ready')return evidence;
    const reports=new Map();
    for(const f of feedback){
        if(!f||f.weekId!==exit.id||f.planId!==planId||f.planRevision!==plan.revision||reports.has(f.target)||
           !['poor','adequate','unknown'].includes(f.recovery)||!['none','pain','unknown'].includes(f.discomfort)||
           !evidence.observations.some(x=>x.target===f.target))return fail('CURRENT_UNIQUE_MUSCLE_FEEDBACK_REQUIRED');
        reports.set(f.target,f);
    }
    const stale=asOf-evidence.weeks.at(-1).lastCompletion>10*86400000;
    const blockComplete=plan.weeks.every(w=>w.status==='completed');
    const defs=new Map(catalog.map(e=>[e.id,e])),rows=[];
    const targets=evidence.observations.map(x=>x.target);
    const credits=new Map();
    for(const r of evidence.replayedWeeks.flat()){
        const id=r.identity.exerciseId;
        if(credits.has(id))continue;
        if(!defs.has(id))return fail('UNKNOWN_EXERCISE');
        const d=executablePredecessor({sessions:[{dayId:r.dayId,exercises:[{slotId:r.identity.slotId,exerciseId:id,sets:1}]}]},catalog,targets);
        if(d.status!=='predecessor_ready')return fail('SLOT_CREDIT_RECOMPUTATION_REQUIRED');
        credits.set(id,new Set(d.predecessor.ledger.filter(x=>x.actual===1000).map(x=>x.id)));
    }
    for(const {target,observedDirectMilliSets} of evidence.observations){
        const groups=evidence.replayedWeeks.map(g=>g.filter(r=>credits.get(r.identity.exerciseId).has(target)));
        const latest=groups.at(-1),key=latest.map(identity).sort();
        let start=groups.length;
        while(start&&key.length&&groups[start-1].every(eligible)&&eq(groups[start-1].map(identity).sort(),key))start--;
        const comparable=groups.slice(start),weeks=comparable.length;
        const performance=reviewPerformanceReceipts(comparable.flat());
        if(performance.status!=='performance_review')return fail('PERFORMANCE_OBSERVATION_UNRESOLVED');
        const map=new Map(Object.values(performance.plateaus).map(p=>[p.receiptId,p]));
        const slots=latest.map(r=>({dayId:r.dayId,exerciseId:r.identity.exerciseId,slotId:r.identity.slotId,
            trend:map.get(r.receiptId)?.trend??'insufficient',status:map.get(r.receiptId)?.status}));
        const trend=!weeks?'insufficient':slots.every(s=>s.trend==='repeated_regression')?'repeated_regression':
            slots.some(s=>['mixed_performance','single_regression','repeated_regression'].includes(s.trend))?'mixed':
            slots.some(s=>['progressing','recent_progress'].includes(s.status))?'progress':
            slots.every(s=>s.trend==='stable_plateau'&&s.status==='plateau_candidate')?'plateau':'insufficient';
        const history=observedDirectMilliSets.map(n=>n/1000),sets=history.at(-1);
        const min=exit.audit?.ledgers?.find(x=>x.id===target)?.min;
        const floor=Number.isSafeInteger(min)?Math.ceil(min/1000):null;
        const f=reports.get(target),stable=weeks>=4&&new Set(history.slice(-4)).size===1&&
            stableExperimentBaseline(comparable.slice(-4));
        // A flat final comparison can follow a decline. An extra set needs
        // four matched weeks at the prescribed rep range and reserve.
        const trialReady=stable&&trend==='plateau'&&latest.every(r=>
            map.get(r.receiptId)?.directions?.every(d=>d==='flat'))&&
            comparable.slice(-4).every(g=>g.every(r=>r.sets.every(s=>
                s.reps>=r.progressionContext.reps[0]&&s.reps<=r.progressionContext.reps[1]&&
                s.rir===r.progressionContext.rir)));
        const pain=latest.some(r=>[...r.sets,...(r.supplementalSets??[])].some(s=>s.pain));
        const previousMisses=missedSlots(groups.at(-2)??[]);
        const misses=missedSlots(latest);
        const repeated=new Set(misses.filter(k=>previousMisses.includes(k)));
        const repeatedMiss=repeated.size>0;
        for(const [i,r] of latest.entries())slots[i].repeatedMiss=repeated.has(missKey(r));
        const decision=muscleDecision({trend,repeatedMiss,weeks,stable,feedback:f,lowReadiness,pain,stale,floor,sets});
        rows.push({target,history,floor,repeatedMiss,latestMiss:misses.length>0,trialReady,weeks,trend,slots,stable,...decision});
    }
    const constrained=lowReadiness||stale||rows.some(blocksTrainingIncrease);
    const requested=feedback.filter(f=>f.wantsDoseExperiment===true);
    let experiment=null;
    if(!constrained&&requested.length===1){
        const f=requested[0],row=rows.find(x=>x.target===f.target);
        if(row.reason==='REVIEW_STABLE_PLATEAU'){
            experiment=reviewVolumeExperiment({...input,target:f.target,feedback:f});
            if(experiment.status==='volume_experiment_review')
                Object.assign(row,{action:'add_review',delta:1,reason:'AUDIT_ONE_SET_TRIAL'});
        }
    }
    const frequency=frequencyHistory(evidence,plan,workspace);
    for(const row of rows){
        const history=frequency.map(w=>w[row.target.slice(7)]??{directDays:0,secondaryOnlyDays:0,setsByDay:[],shortestGapHours:null});
        // Keep spacing reviews available for the affected muscle itself.
        const deferTrial=constrained&&!blocksTrainingIncrease(row);
        row.frequency=frequencyDecision(row,history,reports.get(row.target),lowReadiness||stale||requested.length>0||deferTrial);
    }
    const focus=new Set(plan.preferences?.focus??[]);
    const rotation=rotationDecision({rows,feedback,focus,blockComplete,constrained:constrained||requested.length>0});
    return {status:'adaptive_week_ready',split:plan.preferences?.split,planId,planRevision:plan.revision,workspaceRevision:workspace.revision,
        weekId:exit.id,weekIds:evidence.weeks.map(w=>w.weekId),blockComplete,lowReadiness,stale,rows,rotation,
        experiment,mayAutoApply:false};
}

export function rotationDecision({rows,feedback,focus,blockComplete,constrained}){
    const keep=reason=>({action:'keep',reason});
    if(!blockComplete)return keep('FINISH_BLOCK_FIRST');
    if(constrained)return keep('RESOLVE_RECOVERY_OR_VOLUME_FIRST');
    const candidates=feedback.filter(f=>Object.hasOwn(regions,f.target.slice(7))&&f.recovery==='adequate'&&f.discomfort==='none'&&
        rows.some(x=>x.target===f.target&&x.weeks>=4&&x.action==='hold'));
    const out=candidates.filter(f=>f.goalMet===true&&f.allowRotation===true&&focus.has(f.target.slice(7))&&
        rows.some(x=>x.target===f.target&&x.trend==='progress'));
    const incoming=candidates.filter(f=>f.requestPriority===true&&!focus.has(f.target.slice(7))&&
        rows.some(x=>x.target===f.target&&x.reason==='REVIEW_STABLE_PLATEAU'));
    if(out.length!==1||incoming.length!==1)return keep('MATCHED_GOAL_AND_PRIORITY_REQUIRED');
    return {action:'review_rotation',rotate:[out[0].target.slice(7)],add:[incoming[0].target.slice(7)],
        requiresPriorityOptions:true,mayAutoApply:false};
}

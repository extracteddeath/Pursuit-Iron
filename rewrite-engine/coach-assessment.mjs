import {validEquipmentReceiptPartition,outsideEquipmentPosition} from './mixed-equipment-receipts.mjs';
import {acceptedBelowRange} from './rep-flex.mjs';
import {planWeekHistory} from './continuous-history.mjs';
import {loadHundredths} from './load-inventory.mjs';
import {clockInterruptedExposure} from './workout-clock.mjs';
// Evidence-backed coaching assessment, separate from earned load/rep
// progression. Only completed, identity-linked planned work is evaluated.
// These versioned conservative thresholds are policy defaults, not measured
// individual recovery limits or medical diagnoses.
import {validContinuous} from './continuous-policy.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';

const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const fail=reason=>({status:'coach_assessment_unresolved',reason,recommendations:[]});
const result=(plan,state,reason,evidence,recommendations=[])=>({status:'coach_assessment_ready',
    policyVersion:'coach-response-v1',planId:plan.id,planRevision:plan.revision,
    configuration:structuredClone(plan.continuous),state,reason,evidence,recommendations,mayAutoApply:false});
const identity=(weekId,dayId,slotId)=>JSON.stringify([weekId,dayId,slotId]);
function inspectWeek(plan,week,receipts,clockInterrupted=new Set()){
    const expected=new Map(),seen=new Set(),signals=[];
    for(const session of week.sessions??[])for(const e of session.exercises??[]){
        const id=identity(week.id,session.dayId,e.slotId),p=e.prescription;
        if(expected.has(id)||!key(e.exerciseId)||!int(e.sets,1,20)||
            !Array.isArray(p?.reps)||p.reps.length!==2||!int(p.reps[0],1,100)||
            !int(p.reps[1],p.reps[0],100)||!int(p.rir,0,10))return null;
        expected.set(id,e);
    }
    if(!expected.size)return null;
    let performed=0,planned=0,comparable=0,hardMisses=0,pain=0,interrupted=0,timeLimited=false,temporarySession=false,mixedEquipment=false;
    const groups=new Map();
    for(const r of receipts){const id=identity(r.weekId,r.dayId,r.identity?.slotId),g=groups.get(id)??[];g.push(r);groups.set(id,g);}
    for(const group of groups.values()){
        let r=group[0];
        if(group.length>1){
            if(!validEquipmentReceiptPartition(group)||group.some(x=>x.verified!==true||x.completed!==true))return null;
            mixedEquipment=true;
            // Aggregate positions for weekly performed-dose and discomfort
            // observations only. Never treat this as a progression receipt.
            r={...r,sets:group.flatMap(x=>x.sets.filter(s=>!outsideEquipmentPosition(s))).sort((a,b)=>a.position-b.position)};
        }else if(r.mixedEquipment)return null;
        const id=identity(r.weekId,r.dayId,r.identity?.slotId),ex=expected.get(id);
        // A one-session swap is performed work in the planned slot, never
        // comparable evidence for the planned exercise.
        const swapped=r.sessionSubstitution?.policyVersion==='session-substitution-v1'&&ex&&
            r.sessionSubstitution.sourceExerciseId===ex.exerciseId&&r.sessionSubstitution.replacementExerciseId===r.identity.exerciseId;
        if(!ex||seen.has(id)||r.planId!==plan.id||(r.identity.exerciseId!==ex.exerciseId&&!swapped)||
            !key(r.receiptId)||r.verified!==true||r.completed!==true||
            !int(r.completedAt,1,Number.MAX_SAFE_INTEGER)||r.plannedWorkingSets!==ex.sets||
            !Array.isArray(r.sets)||r.sets.length!==ex.sets)return null;
        seen.add(id);planned+=ex.sets;
        if(r.timeLimitedSession===true||r.shortened===true)timeLimited=true;
        if(r.temporarySession===true||r.temporaryLoad!==undefined||r.percentageProtocol!==undefined)temporarySession=true;
        const positions=new Set();let slotMisses=0;
        const interruptedClock=group.some(x=>clockInterrupted.has(x.receiptId));
        for(const s of r.sets){
            if(!int(s?.position,1,ex.sets)||positions.has(s.position)||
                !['performed','skipped'].includes(s.status))return null;
            positions.add(s.position);
            if(s.status==='skipped')continue;
            if(loadHundredths(s.load)===null||!int(s.reps,1,100)||!(s.rir===null||int(s.rir,0,10)))return null;
            performed++;
            if(s.pain===true)pain++;
            if(interruptedClock||s.interrupted===true||s.nonComparable===true||s.techniqueBreakdown===true){
                interrupted++;continue;
            }
            if(swapped||r.mixedEquipment||s.pain===true||s.rir===null||ex.prescription.owner==='manual'||
                ex.prescription.percentageProtocol||ex.prescription.progressionMethod==='wave')continue;
            const scheme=ex.prescription.strengthScheme;
            if(scheme&&JSON.stringify(scheme)!==JSON.stringify(r.strengthScheme))continue;
            const prescribed=scheme?scheme.rows[s.position-1]:ex.prescription;
            if(!prescribed)continue;
            comparable++;
            if(s.reps<prescribed.reps[0]&&s.rir<=prescribed.rir&&
                !acceptedBelowRange(s,{...ex.prescription,method:ex.prescription.progressionMethod,phase:week.phase})){
                hardMisses++;slotMisses++;
            }
        }
        if(slotMisses)signals.push({slotId:r.identity.slotId,exerciseId:ex.exerciseId,
            hardMisses:slotMisses,receiptId:r.receiptId});
    }
    if(seen.size!==expected.size)return null;
    return {weekId:week.id,planned,performed,comparable,hardMisses,pain,interrupted,timeLimited,temporarySession,...(mixedEquipment?{mixedEquipment:true}:{}),signals};
}
// Validate known event-stream sources in the exact evidence window. Legacy
// receipt-only histories retain their existing structural review path;
// never substitute a stale projection for an available replay.
function verifyKnownCoachEvidence(plan,weeks,receipts,finishedWorkouts,clockInterrupted){
    if(finishedWorkouts===undefined)return null;
    if(!Array.isArray(finishedWorkouts))return 'INVALID_COACH_REPLAY_HISTORY';
    const weekIds=new Set(weeks.map(w=>w.id)),byWorkout=new Map(),known=new Set();
    for(const r of receipts){
        if(!r?.workoutId)continue;
        const rows=byWorkout.get(r.workoutId)??[];rows.push(r);byWorkout.set(r.workoutId,rows);
        if(r.planId===plan.id&&weekIds.has(r.weekId))known.add(r.workoutId);
    }
    const matched=new Set();
    for(const snapshot of finishedWorkouts){
        const issuance=snapshot?.issuance;
        if(!known.has(snapshot?.workoutId)&&
            !(issuance?.planId===plan.id&&weekIds.has(issuance.weekId)))continue;
        if(matched.has(snapshot.workoutId))return 'AMBIGUOUS_COACH_REPLAY_HISTORY';
        matched.add(snapshot.workoutId);
        const replay=restoreWorkout(snapshot);
        if(replay.status!=='session_ready'||replay.state.status!=='finished'||
            replay.state.finishedAt!==snapshot.finishedAt||replay.state.issuance.planId!==plan.id||
            !weekIds.has(replay.state.issuance.weekId))return 'COACH_WORKOUT_REPLAY_REQUIRED';
        const projected=workoutReceipts(replay.state),stored=byWorkout.get(snapshot.workoutId)??[];
        if(projected.status!=='receipts_ready'||projected.receipts.length!==stored.length||
            new Set(stored.map(r=>r.receiptId)).size!==stored.length||
            projected.receipts.some(r=>!stored.some(s=>JSON.stringify(s)===JSON.stringify(r))))
            return 'COACH_WORKOUT_RECEIPT_REPAIR_REQUIRED';
        // Actual work remains counted, but rest continuity is unknown for
        // precisely the slots straddling a replayed recovery event.
        for(const r of projected.receipts)if(clockInterruptedExposure(replay.state,r.identity.slotId))
            clockInterrupted.add(r.receiptId);
    }
    return null;
}
export function assessContinuousCoaching({plan,receipts,asOf,finishedWorkouts}={}){
    if(!validContinuous(plan?.continuous)||!key(plan.id)||!int(plan.revision,1,Number.MAX_SAFE_INTEGER)||!Array.isArray(plan.weeks)||
        !Array.isArray(receipts)||receipts.length>20000||!int(asOf,1,Number.MAX_SAFE_INTEGER))
        return fail('INVALID_COACH_ASSESSMENT_INPUT');
    const history=planWeekHistory(plan);
    const recent=history.filter(w=>w.status==='completed'&&w.phase!=='recovery').slice(-2);
    if(recent.length<2)return result(plan,'collecting_evidence','TWO_PRODUCTIVE_WEEKS_REQUIRED',[]);
    const [a,b]=recent;
    if(history.indexOf(b)!==history.indexOf(a)+1||a.phase!==b.phase||
        history.slice(history.indexOf(b)+1).some(w=>w.status==='completed'))
        return result(plan,'collecting_evidence','FRESH_COMPARABLE_PRODUCTIVE_WEEKS_REQUIRED',[]);
    const clockInterrupted=new Set();
    const replayProblem=verifyKnownCoachEvidence(plan,recent,receipts,finishedWorkouts,clockInterrupted);
    if(replayProblem)return fail(replayProblem);
    const evidence=[],ids=new Set();let previousEnd=0;
    for(const w of recent){
        const rows=receipts.filter(r=>r?.planId===plan.id&&r.weekId===w.id);
        if(rows.some(r=>!int(r.completedAt,1,asOf)||ids.has(r.receiptId)))return fail('AMBIGUOUS_OR_FUTURE_RECEIPT');
        for(const r of rows){if(ids.has(r.receiptId))return fail('DUPLICATE_RECEIPT');ids.add(r.receiptId);}
        const inspected=inspectWeek(plan,w,rows,clockInterrupted);
        if(!inspected)return result(plan,'collecting_evidence','COMPLETE_VERIFIED_WEEK_RECEIPTS_REQUIRED',evidence);
        // Compare actual completion timestamps across productive weeks.
        // Flexible scheduling may stretch the calendar, but a later week
        // cannot provide sequential recovery evidence before its predecessor
        // has finished. Multiple exercise receipts in one workout may tie.
        const start=Math.min(...rows.map(r=>r.completedAt));
        if(start<=previousEnd)return fail('PRODUCTIVE_RECEIPT_CHRONOLOGY_CONFLICT');
        previousEnd=Math.max(...rows.map(r=>r.completedAt));
        evidence.push(inspected);
    }
    if(evidence.some(e=>e.pain>0))return result(plan,'athlete_review','PAIN_REPORTED',evidence,
        [{kind:'review_discomfort',authority:'athlete',reason:'PAIN_REPORTED'}]);
    if(evidence.some(e=>e.mixedEquipment))return result(plan,'collecting_evidence','MIXED_EQUIPMENT_NOT_COMPARABLE_PHASE_EVIDENCE',evidence);
    if(evidence.some(e=>e.temporarySession))return result(plan,'collecting_evidence','TEMPORARY_TRAINING_NOT_PHASE_EVIDENCE',evidence);
    if(evidence.some(e=>e.timeLimited))return result(plan,'collecting_evidence','TIME_LIMITED_TRAINING_NOT_RECOVERY_EVIDENCE',evidence);
    if(evidence.some(e=>e.interrupted>0||e.performed*100<e.planned*80||
        e.comparable*100<e.performed*80))
        return result(plan,'collecting_evidence','INTERRUPTED_OR_INCOMPLETE_EVIDENCE',evidence);
    // Broad repeated below-range effort is a review trigger, not a diagnosis.
    // A single difficult exercise is insufficient for a whole-block deload.
    const repeated=evidence.every(e=>e.hardMisses*100>=e.comparable*25&&
        new Set(e.signals.map(s=>s.slotId)).size>=2);
    if(repeated){
        const recommendations=[];
        if(plan.continuous.permissions.deload&&plan.continuous.permissions.phase&&plan.continuous.permissions.volume)
            recommendations.push({kind:'review_recovery_week',authority:'coach',reason:'REPEATED_BROAD_HARD_MISSES'});
        if(plan.continuous.permissions.volume)
            recommendations.push({kind:'review_volume_reduction',authority:'coach',reason:'REPEATED_BROAD_HARD_MISSES'});
        if(!recommendations.length)recommendations.push({kind:'review_training',authority:'athlete',reason:'COACH_PERMISSION_DISABLED'});
        return result(plan,'recovery_review','REPEATED_BROAD_HARD_MISSES',evidence,recommendations);
    }
    return result(plan,'maintain','NO_BROAD_RECOVERY_SIGNAL',evidence,
        [{kind:'continue_current_structure',authority:'coach',reason:'NO_BROAD_RECOVERY_SIGNAL'}]);
}

// A successful recovery exposure supports REVIEW of return to the last
// productive prescription. It is not proof of physiological recovery.
// Never recycle pre-deload misses as a new recovery recommendation.
export function reviewRecoveryExit({plan,receipts,asOf,finishedWorkouts}={}){
    if(!validContinuous(plan?.continuous)||!key(plan.id)||!int(plan.revision,1,Number.MAX_SAFE_INTEGER)||
        !Array.isArray(plan.weeks)||!Array.isArray(receipts)||receipts.length>20000||
        !int(asOf,1,Number.MAX_SAFE_INTEGER))return fail('INVALID_RECOVERY_EXIT_INPUT');
    const history=planWeekHistory(plan),exit=history.at(-1),baseline=history.at(-2);
    if(exit?.phase!=='recovery'||exit.status!=='completed'||!baseline||
        baseline.phase==='recovery'||baseline.status!=='completed')
        return result(plan,'collecting_evidence','COMPLETED_SINGLE_RECOVERY_BOUNDARY_REQUIRED',[]);
    const clockInterrupted=new Set();
    const replayProblem=verifyKnownCoachEvidence(plan,[baseline,exit],receipts,finishedWorkouts,clockInterrupted);
    if(replayProblem)return fail(replayProblem);
    const prior=receipts.filter(r=>r?.planId===plan.id&&r.weekId===baseline.id);
    const recovery=receipts.filter(r=>r?.planId===plan.id&&r.weekId===exit.id);
    const all=[...prior,...recovery];
    if(all.some(r=>!int(r.completedAt,1,asOf))||new Set(all.map(r=>r.receiptId)).size!==all.length)
        return fail('AMBIGUOUS_OR_FUTURE_RECEIPT');
    const before=inspectWeek(plan,baseline,prior,clockInterrupted),after=inspectWeek(plan,exit,recovery,clockInterrupted);
    if(!before||!after)return result(plan,'collecting_evidence','COMPLETE_RECOVERY_AND_BASELINE_RECEIPTS_REQUIRED',[]);
    if(Math.max(...prior.map(r=>r.completedAt))>=Math.min(...recovery.map(r=>r.completedAt)))
        return fail('RECOVERY_RECEIPT_CHRONOLOGY_CONFLICT');
    if(after.pain>0)return result(plan,'athlete_review','PAIN_REPORTED',[after],
        [{kind:'review_discomfort',authority:'athlete',reason:'PAIN_REPORTED'}]);
    if(before.mixedEquipment||after.mixedEquipment||after.temporarySession||after.timeLimited||after.interrupted>0||after.performed*100<after.planned*80||
        after.comparable*100<after.performed*80||after.hardMisses>0)
        return result(plan,'athlete_review','RECOVERY_EXIT_EVIDENCE_INSUFFICIENT',[after],
            [{kind:'review_training',authority:'athlete',reason:'RECOVERY_EXIT_EVIDENCE_INSUFFICIENT'}]);
    const permitted=plan.continuous.permissions.volume&&plan.continuous.permissions.phase;
    return result(plan,'return_review','COMPLETED_RECOVERY_WITHOUT_HARD_MISSES',[after],
        [{kind:'review_productive_restoration',authority:permitted?'coach':'athlete',
            reason:'RESTORE_LAST_PRODUCTIVE_BASELINE',baselineWeekId:baseline.id}]);
}


// One explicitly reviewed unchanged productive week may collect the second
// exposure after a completed recovery/restoration. This is NOT a two-week
// adaptive assessment, a recovery certification, or authority to add load.
export function reviewPostRecoveryEvidenceWeek({plan,receipts,asOf,finishedWorkouts}={}){
    if(!validContinuous(plan?.continuous)||!Array.isArray(receipts)||receipts.length>20000||
        !Array.isArray(finishedWorkouts)||!int(asOf,1,Number.MAX_SAFE_INTEGER))
        return fail('INVALID_POST_RECOVERY_EVIDENCE_INPUT');
    const history=planWeekHistory(plan),exit=history.at(-1),recovery=history.at(-2),baseline=history.at(-3);
    if(!exit||exit.status!=='completed'||recovery?.status!=='completed'||recovery.phase!=='recovery'||
        baseline?.status!=='completed'||baseline.phase!==exit.phase||exit.phase==='recovery'||
        exit.coachRecoveryDecision?.action!=='review_productive_restoration'||
        exit.coachRecoveryDecision.sourceWeekId!==recovery.id||
        JSON.stringify(exit.coachRecoveryDecision.evidenceWeekIds)!==JSON.stringify([baseline.id,recovery.id])||
        plan.weeks.some(w=>w.status!=='completed'))
        return fail('EXACT_POST_RECOVERY_BOUNDARY_REQUIRED');
    const ordinary=assessContinuousCoaching({plan,receipts,asOf,finishedWorkouts});
    if(ordinary.status!=='coach_assessment_ready'||ordinary.state!=='collecting_evidence'||
        ordinary.reason!=='FRESH_COMPARABLE_PRODUCTIVE_WEEKS_REQUIRED')
        return fail('POST_RECOVERY_EVIDENCE_BRIDGE_NOT_REQUIRED');
    const rows=receipts.filter(r=>r?.planId===plan.id&&r.weekId===exit.id);
    if(!rows.length||rows.some(r=>!int(r.completedAt,1,asOf))||
        new Set(rows.map(r=>r.receiptId)).size!==rows.length)
        return fail('POST_RECOVERY_RECEIPTS_REQUIRED');
    const snapshots=finishedWorkouts.filter(w=>w.issuance?.planId===plan.id&&w.issuance?.weekId===exit.id);
    const ids=new Set(snapshots.map(w=>w.workoutId));
    if(ids.size!==exit.sessions.length||snapshots.length!==ids.size||
        rows.some(r=>!ids.has(r.workoutId))||
        snapshots.some(w=>!rows.some(r=>r.workoutId===w.workoutId)))
        return fail('POST_RECOVERY_EXACT_WORKOUT_COVERAGE_REQUIRED');
    const clockInterrupted=new Set();
    const replayProblem=verifyKnownCoachEvidence(plan,[exit],receipts,finishedWorkouts,clockInterrupted);
    if(replayProblem)return fail(replayProblem);
    const evidence=inspectWeek(plan,exit,rows,clockInterrupted);
    if(!evidence||evidence.pain||evidence.hardMisses||evidence.interrupted||evidence.mixedEquipment||
        evidence.temporarySession||evidence.timeLimited||evidence.planned!==evidence.performed||
        evidence.comparable!==evidence.performed)
        return fail('POST_RECOVERY_ATHLETE_REVIEW_REQUIRED');
    return result(plan,'evidence_week_review','SECOND_PRODUCTIVE_EXPOSURE_REQUIRED',[evidence],
        [{kind:'review_evidence_maintenance',authority:'athlete',reason:'UNCHANGED_PRODUCTIVE_WEEK_FOR_EVIDENCE'}]);
}

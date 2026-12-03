import {planWeekHistory} from './continuous-history.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {assessContinuousCoaching} from './coach-assessment.mjs';
import {compileCoachAdaptation} from './coach-adaptation.mjs';
const fail=(reason,detail=null)=>({status:'recovery_construction_unresolved',reason,detail});
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(s);
// Derive the recovery roster and visit bounds from the executable exit,
// not an adapter-supplied list of desired exercises or set counts.
// Only explicitly reviewed equipment, dose bounds, day limits and a new
// block identity are inputs. Existing constructor independently audits it.
export function deriveRecoveryConstruction({workspace,plan,asOf,constraints}={}){
    if(!workspace||!plan||workspace.activeWorkout||!int(asOf,1,Number.MAX_SAFE_INTEGER)||
        !constraints||!key(constraints.blockId)||!Array.isArray(constraints.catalog)||
        !Array.isArray(constraints.equipment)||typeof constraints.allowBodyweight!=='boolean'||
        !Array.isArray(constraints.excludedExerciseIds)||!Array.isArray(constraints.days)||
        !Array.isArray(constraints.athleteDoseBounds)||!plan.weeks?.length||
        plan.weeks.some(w=>w.status!=='completed'))return fail('COMPLETED_RECOVERY_BOUNDARY_REQUIRED');
    const assessment=assessContinuousCoaching({plan,receipts:workspace.coachingReceipts,asOf});
    if(assessment.status!=='coach_assessment_ready'||!assessment.recommendations.some(r=>
        r.kind==='review_recovery_week'&&r.authority==='coach'))return fail('RECOVERY_EVIDENCE_OR_PERMISSION_REQUIRED',assessment);
    const history=planWeekHistory(plan),exit=history.at(-1),weeks=history.slice(-2);
    if(history.some(w=>w.blockId===constraints.blockId)||!plan.calendar||
        !eq(constraints.days.map(d=>[d.id,d.intent??null]),exit.sessions.map(s=>[s.dayId,s.intent??null])))
        return fail('RECOVERY_DAY_LIMITS_OR_ID_MISMATCH');
    const snapshots=workspace.finishedWorkouts??[],receipts=workspace.coachingReceipts??[];
    if(!Array.isArray(snapshots)||snapshots.length>20000||!Array.isArray(receipts)||receipts.length>20000||
        new Set(snapshots.map(x=>x.workoutId)).size!==snapshots.length||
        new Set(receipts.map(x=>x.receiptId)).size!==receipts.length)return fail('AMBIGUOUS_RECOVERY_HISTORY');
    const byId=new Map(snapshots.map(x=>[x.workoutId,x]));
    let last=0;
    for(const week of weeks)for(const session of week.sessions){
        const entry=plan.calendar.entries.find(e=>e.weekId===week.id&&e.dayId===session.dayId);
        const snap=byId.get(entry?.workoutId),r=restoreWorkout(snap);
        if(entry?.status!=='completed'||r.status!=='session_ready'||r.state.status!=='finished'||
            r.state.finishedAt!==snap.finishedAt||!int(snap.finishedAt,last+1,asOf)||
            asOf-snap.finishedAt>42*86400000||r.state.issuance.planId!==plan.id||
            r.state.issuance.weekId!==week.id||r.state.issuance.dayId!==session.dayId||
            r.state.issuance.shortSession||r.state.issuance.temporarySession||r.state.issuance.interruptionReturn)
            return fail('RECOVERY_EXACT_REPLAY_REQUIRED',entry?.id??null);
        last=snap.finishedAt;
        const actual=workoutReceipts(r.state).receipts;
        const stored=receipts.filter(x=>x.workoutId===snap.workoutId);
        if(!Array.isArray(actual)||actual.length!==session.exercises.length||stored.length!==actual.length||
            actual.some(a=>!stored.some(b=>eq(a,b))||a.sets.some(z=>z.status!=='performed'||z.pain||
                z.interrupted||z.nonComparable||z.techniqueBreakdown)||a.interruptionReturn))
            return fail('RECOVERY_EXACT_COMPLETE_RECEIPTS_REQUIRED',snap.workoutId);
    }
    const visits=exit.sessions.flatMap(s=>s.exercises.map(e=>({
        id:e.slotId,dayId:s.dayId,exerciseId:e.exerciseId,role:e.prescription.role,
        setupSeconds:e.setupSeconds,activeSeconds:e.activeSeconds,restSeconds:e.prescription.restSeconds,
        requiredSets:e.sets,minimumVisitSets:Math.min(2,e.sets),maximumSets:e.sets
    })));
    if(exit.sessions.some(s=>s.executionGroups?.length||s.exercises.some(e=>e.prescription.percentageProtocol||
        e.prescription.strengthScheme||e.prescription.straightCurve||e.prescription.advancedTechnique||
        e.prescription.loadingMode==='bodyweight'||e.prescription.progressionSelection?.source==='manual')))
        return fail('RECOVERY_ADVANCED_ROSTER_REVIEW_REQUIRED');
    const template={policyVersion:'explicit-phase-curves-v1',catalog:structuredClone(constraints.catalog),
        equipment:structuredClone(constraints.equipment),allowBodyweight:constraints.allowBodyweight,
        excludedExerciseIds:structuredClone(constraints.excludedExerciseIds),
        athleteDoseBounds:structuredClone(constraints.athleteDoseBounds),
        phases:[{id:constraints.blockId,phase:'recovery',weeks:1,days:structuredClone(constraints.days),visits,
            doseCurve:{entryPermille:1000,exitPermille:1000},
            recoveryBudgets:structuredClone(constraints.recoveryBudgets),
            minimumWorkingSets:0,maximumWorkingSets:3600,minimumPreviousSetRatioPermille:500,
            maximumPreviousSetRatioPermille:750}]};
    const compiled=compileCoachAdaptation({plan,receipts,asOf,action:'review_recovery_week',template});
    if(compiled.status!=='adaptation_compiled')return fail('RECOVERY_CONSTRUCTION_REFUSED',compiled);
    return {status:'recovery_construction_ready',construction:{kind:'explicit',preferences:structuredClone(plan.preferences),input:template},
        evidence:{policyVersion:'recovery-construction-v1',priorWeekIds:weeks.map(w=>w.id),
            originalSets:compiled.evidence.originalSets,proposedSets:compiled.evidence.proposedSets},mayAutoApply:false};
}

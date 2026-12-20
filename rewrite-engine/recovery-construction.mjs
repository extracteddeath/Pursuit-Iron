import {planWeekHistory} from './continuous-history.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {assessContinuousCoaching,reviewRecoveryExit} from './coach-assessment.mjs';
import {compileCoachAdaptation} from './coach-adaptation.mjs';
import {planCycle} from './phase-policy.mjs';
import {reviewRecoveryAmplifierSuspensions} from './exercise-effectiveness.mjs';
const fail=(reason,detail=null)=>({status:'recovery_construction_unresolved',reason,detail});
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(s);
// Derive the recovery roster and visit bounds from the executable exit,
// not an adapter-supplied list of desired exercises or set counts.
// Only explicitly reviewed equipment, dose bounds, day limits and a new
// block identity are inputs. Existing constructor independently audits it.
export function deriveRecoveryConstruction({workspace,plan,asOf,constraints,action='review_recovery_week',previewTemporaryAccessoryOmission=false}={}){
    const restoring=action==='review_productive_restoration';
    if(typeof previewTemporaryAccessoryOmission!=='boolean'||previewTemporaryAccessoryOmission&&restoring)
        return fail('INVALID_RECOVERY_OMISSION_PREVIEW');
    if(!restoring&&action!=='review_recovery_week')return fail('INVALID_DERIVED_RECOVERY_ACTION');
    if(!workspace||!plan||workspace.activeWorkout||!int(asOf,1,Number.MAX_SAFE_INTEGER)||
        !constraints||!key(constraints.blockId)||!Array.isArray(constraints.catalog)||
        !Array.isArray(constraints.equipment)||typeof constraints.allowBodyweight!=='boolean'||
        !Array.isArray(constraints.excludedExerciseIds)||!Array.isArray(constraints.days)||
        !Array.isArray(constraints.athleteDoseBounds)||!plan.weeks?.length||
        plan.weeks.some(w=>w.status!=='completed'))return fail('COMPLETED_RECOVERY_BOUNDARY_REQUIRED');
    const assessment=(restoring?reviewRecoveryExit:assessContinuousCoaching)({plan,receipts:workspace.coachingReceipts,asOf,finishedWorkouts:workspace.finishedWorkouts});
    if(assessment.status!=='coach_assessment_ready'||!assessment.recommendations.some(r=>
        r.kind===action&&r.authority==='coach'))return fail('RECOVERY_EVIDENCE_OR_PERMISSION_REQUIRED',assessment);
    const history=planWeekHistory(plan),exit=restoring?history.at(-2):history.at(-1),weeks=history.slice(-2);
    if(!exit||exit.phase==='recovery'||(restoring&&history.at(-1).phase!=='recovery'))return fail('PRODUCTIVE_BASELINE_REQUIRED');
    if(restoring&&!int(constraints.weeks??1,1,6))return fail('RESTORATION_DURATION_REQUIRED');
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
        requiredSets:e.sets,minimumVisitSets:Math.min(!restoring&&exit.phase==='strength_accumulation'&&
            ['primary_strength','secondary_strength'].includes(e.prescription.role)?1:2,e.sets),maximumSets:e.sets
    })));
    if(exit.sessions.some(s=>s.exercises.some(e=>e.prescription.percentageProtocol||
        e.prescription.strengthScheme||e.prescription.straightCurve||
        e.prescription.loadingMode==='bodyweight'||e.prescription.progressionSelection?.source==='manual')))
        return fail('RECOVERY_ADVANCED_ROSTER_REVIEW_REQUIRED');
    const template={policyVersion:'explicit-phase-curves-v1',catalog:structuredClone(constraints.catalog),
        ...(plan.customCatalogSnapshots?.some(x=>x.schemaVersion===3)?{independentPlanningChoices:structuredClone(plan.constructionRecipe?.input?.independentPlanningChoices)}:{}),
        equipment:structuredClone(constraints.equipment),allowBodyweight:constraints.allowBodyweight,
        ...(constraints.allowSupersets===true?{allowSupersets:true}:{}),excludedExerciseIds:structuredClone(constraints.excludedExerciseIds),
        athleteDoseBounds:structuredClone(constraints.athleteDoseBounds),
        phases:[{id:constraints.blockId,phase:restoring?exit.phase:'recovery',weeks:restoring?(constraints.weeks??1):1,days:structuredClone(constraints.days),visits,
            doseCurve:{entryPermille:1000,exitPermille:1000},
            recoveryBudgets:structuredClone(constraints.recoveryBudgets),
            muscleWindowBudgets:structuredClone(constraints.muscleWindowBudgets),
            minimumWorkingSets:0,maximumWorkingSets:3600,minimumPreviousSetRatioPermille:restoring?1000:500,
            maximumPreviousSetRatioPermille:restoring?1000:750}]};
    const amplifierReview=restoring?reviewRecoveryAmplifierSuspensions({workspace,plan,asOf}):{status:'recovery_amplifier_review',suspensions:[]};
    if(amplifierReview.status!=='recovery_amplifier_review')return fail('RECOVERY_AMPLIFIER_REVIEW_REQUIRED',amplifierReview);
    const compiled=compileCoachAdaptation({plan,receipts,asOf,action,template,recoveryAmplifierSuspensions:amplifierReview.suspensions,previewTemporaryAccessoryOmission});
    if(compiled.status!=='adaptation_compiled')return fail('RECOVERY_CONSTRUCTION_REFUSED',compiled);
    if(previewTemporaryAccessoryOmission){
        const omissions=compiled.evidence.temporaryAccessoryOmissions;
        if(!omissions?.length)return fail('TEMPORARY_RECOVERY_OMISSION_NOT_REQUIRED');
        // Run the ordinary independent constructor, including exact day,
        // equipment, muscle/window, and predecessor bounds. This preview
        // is not an executable plan operation or an acceptance token.
        const result=planCycle({...compiled.input,predecessorWeek:exit});
        const candidate=result.proposal?.weeks?.[0];
        const omitted=new Set(omissions.map(x=>x.slotId));
        const source=exit.sessions.map(d=>[d.dayId,d.intent??null,d.exercises.filter(e=>!omitted.has(e.slotId)).map(e=>[e.slotId,e.exerciseId])]);
        const next=candidate?.sessions.map(d=>[d.dayId,d.intent??null,d.exercises.map(e=>[e.slotId,e.exerciseId])]);
        if(result.status!=='cycle_constructed_for_review'||result.proposal.weeks.length!==1||candidate.audit?.status!=='pass'||
            candidate.phase!=='recovery'||candidate.audit.workingSets!==compiled.evidence.proposedSets||!eq(source,next)||
            candidate.sessions.some(d=>d.exercises.some(e=>e.sets<2)))
            return fail('TEMPORARY_RECOVERY_OMISSION_AUDIT_REQUIRED',result.status==='cycle_constructed_for_review'?{source,next,audit:candidate?.audit}:result);
        return {status:'temporary_recovery_omission_review',policyVersion:'temporary-recovery-omission-v1',
            workspaceRevision:workspace.revision,planId:plan.id,planRevision:plan.revision,productiveWeekId:exit.id,
            priorWeekIds:weeks.map(w=>w.id),originalSets:compiled.evidence.originalSets,proposedSets:compiled.evidence.proposedSets,
            omissions:structuredClone(omissions),candidate:structuredClone(candidate),
            restorationBaseline:exit.sessions.map(d=>({dayId:d.dayId,intent:d.intent??null,
                visits:d.exercises.map(e=>({slotId:e.slotId,exerciseId:e.exerciseId,sets:e.sets}))})),
            // The raw template is only input to canonical plan review.
            // The independently derived candidate and omissions must be
            // reproduced there; the preview itself is never accepted.
            construction:{kind:'explicit',preferences:structuredClone(plan.preferences),input:template},
            evidence:{policyVersion:'recovery-construction-v1',priorWeekIds:weeks.map(w=>w.id),
                originalSets:compiled.evidence.originalSets,proposedSets:compiled.evidence.proposedSets,
                techniqueChanges:structuredClone(compiled.evidence.techniqueChanges),
                temporaryAccessoryOmissions:structuredClone(omissions)},
            mayAutoApply:false,mayAccept:false};
    }
    return {status:'recovery_construction_ready',construction:{kind:'explicit',preferences:structuredClone(plan.preferences),input:template},
        evidence:{policyVersion:restoring?'restoration-construction-v1':'recovery-construction-v1',priorWeekIds:weeks.map(w=>w.id),
            originalSets:compiled.evidence.originalSets,proposedSets:compiled.evidence.proposedSets,
            techniqueChanges:structuredClone(compiled.evidence.techniqueChanges),...(restoring?{productiveBaselineWeekId:exit.id,recoveryWeekId:history.at(-1).id}: {})},mayAutoApply:false};
}

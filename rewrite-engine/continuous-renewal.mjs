import {validContinuous} from './continuous-policy.mjs';
import {assessContinuousCoaching,reviewRecoveryExit,reviewPostRecoveryEvidenceWeek} from './coach-assessment.mjs';
import {selectCoachPhase} from './coach-phase.mjs';
import {reviewExerciseEffectiveness} from './exercise-effectiveness.mjs';
import {reviewPlanOperation} from './plan-operations.mjs';
import {reviewObservedVolume,reviewVolumeExperiment,reviewVolumeExperimentOutcome,reviewVolumeExperimentReversal} from './observed-volume.mjs';

const hold=(reason,detail=null)=>({status:'renewal_waiting',reason,detail,review:null,mayAutoApply:false});
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const actions=['review_recovery_week','review_volume_reduction','review_productive_restoration',
    'review_next_phase','review_maintain_structure','review_evidence_maintenance'];

// Deterministic boundary orchestration, invoked by the application when
// it evaluates a completed training boundary. Never schedules timers,
// issues sessions, writes state or assumes acceptance.
export async function reviewContinuousRenewal(workspace,request){
    if(!workspace||!request||request.expectedWorkspaceRevision!==workspace.revision||
        !Array.isArray(workspace.plans)||!int(request.asOf,1,Number.MAX_SAFE_INTEGER)||
        typeof request.targetPolicyVersion!=='string'||!request.targetPolicyVersion)
        return hold('STALE_OR_INVALID_RENEWAL_REQUEST');
    const plan=workspace.plans.find(p=>p.id===request.planId);
    if(plan?.libraryDisposition!==undefined)return hold('PROGRAM_NOT_IN_ACTIVE_LIBRARY');
    if(!plan||plan.revision!==request.expectedPlanRevision||!validContinuous(plan.continuous))
        return hold('CONTINUOUS_PLAN_REQUIRED');
    if(!plan.weeks.length||plan.weeks.some(w=>w.status!=='completed'))
        return hold('TRAINING_BOUNDARY_NOT_COMPLETED');
    const active=workspace.activeWorkout;
    if(active&&active.status!=='finished'&&(!active.planId||active.planId===plan.id))
        return hold('ACTIVE_WORKOUT_LOCK');
    const exit=plan.weeks.at(-1),context={plan,receipts:workspace.coachingReceipts,asOf:request.asOf,finishedWorkouts:workspace.finishedWorkouts};
    let assessment=exit.phase==='recovery'?reviewRecoveryExit(context):assessContinuousCoaching(context);
    if(assessment.state==='collecting_evidence'&&assessment.reason==='FRESH_COMPARABLE_PRODUCTIVE_WEEKS_REQUIRED'&&
        request.templates?.review_evidence_maintenance){
        const bridge=reviewPostRecoveryEvidenceWeek(context);
        if(bridge.status==='coach_assessment_ready')assessment=bridge;
    }
    const exerciseEffectiveness=reviewExerciseEffectiveness({workspace,planId:plan.id,asOf:request.asOf,
        productiveBeforeRecovery:exit.phase==='recovery'});
    if(assessment.status!=='coach_assessment_ready')return hold('COACH_ASSESSMENT_UNRESOLVED',assessment);
    let action=null,phaseSelection=null;
    if(assessment.state==='return_review'){
        if(assessment.recommendations.some(r=>r.kind==='review_productive_restoration'&&r.authority==='coach'))
            action='review_productive_restoration';
    }else if(assessment.state==='recovery_review'){
        // Recovery takes precedence over phase advancement. Never fall
        // back silently from a blocked recovery proposal to harder work.
        action=assessment.recommendations.find(r=>r.authority==='coach'&&
            r.kind==='review_recovery_week')?.kind??
            assessment.recommendations.find(r=>r.authority==='coach'&&r.kind==='review_volume_reduction')?.kind??null;
    }else if(assessment.state==='evidence_week_review'){
        action='review_evidence_maintenance';
    }else if(assessment.state==='maintain'){
        phaseSelection=selectCoachPhase(context);
        if(phaseSelection.status==='phase_selection_ready')action='review_next_phase';
        else if(['COACH_PHASE_PERMISSION_REQUIRED','REVIEWED_PHASE_STRATEGY_REQUIRED','MINIMUM_PHASE_DURATION_NOT_MET',
            // A skipped set or a changed roster at the boundary is not a
            // reason to stop the program: offer the same structure again and
            // say why the next phase isn't available yet.
            'PHASE_TRANSITION_EVIDENCE_REQUIRED','PHASE_TRANSITION_ROSTER_NOT_COMPARABLE'].includes(phaseSelection.reason))
            action='review_maintain_structure';
        else return hold('PHASE_REVIEW_REQUIRED',phaseSelection);
    }
    if(!action)return hold('ATHLETE_OR_EVIDENCE_REVIEW_REQUIRED',assessment);
    const automaticRecovery=action==='review_recovery_week'&&request.recoveryConstraints!==undefined;
    const automaticRestoration=action==='review_productive_restoration'&&request.restorationConstraints!==undefined;
    if(request.reviewTemporaryAccessoryOmission!==undefined&&(request.reviewTemporaryAccessoryOmission!==true||!automaticRecovery))
        return hold('TEMPORARY_RECOVERY_OMISSION_SCOPE_REQUIRED');
    const template=request.templates?.[action];
    if(!template&&!automaticRecovery&&!automaticRestoration)return hold('RENEWAL_TEMPLATE_REQUIRED',{action,assessment});
    if(!actions.includes(action))return hold('INVALID_RENEWAL_ACTION');
    // Explicit amplifier choices must travel through the same exact
    // revision-bound construction authority as direct plan operations.
    // Never substitute an amplifier action for a recovery/phase decision.
    const suspension=request.amplifierSuspension,restoration=request.amplifierRestoration;
    if((suspension!==undefined||restoration!==undefined)&&
        (action!=='review_maintain_structure'||suspension!==undefined&&restoration!==undefined||
            request.volumeExperiment!==undefined))
        return hold('AMPLIFIER_SELECTION_CONFLICTS_WITH_RENEWAL_ACTION',{action,exerciseEffectiveness});

    const catalog=(automaticRecovery?request.recoveryConstraints?.catalog:automaticRestoration?request.restorationConstraints?.catalog:template?.input?.catalog);
    const volumeEvidence=action!=='review_evidence_maintenance'&&Array.isArray(catalog)?reviewObservedVolume({workspace,planId:plan.id,catalog,asOf:request.asOf,includeComparabilityDiagnostics:true}):null;
    const experimentOutcome=action!=='review_evidence_maintenance'&&Array.isArray(catalog)?reviewVolumeExperimentOutcome({workspace,planId:plan.id,catalog,asOf:request.asOf}):null;
    const volumeExperiment=request.volumeExperiment!==undefined&&Array.isArray(catalog)?
        (assessment.state==='maintain'&&action==='review_maintain_structure'?
            (request.volumeExperiment.disposition==='reverse'?reviewVolumeExperimentReversal:reviewVolumeExperiment)({workspace,planId:plan.id,catalog,asOf:request.asOf,
                target:request.volumeExperiment.target,feedback:request.volumeExperiment.feedback}):
            {status:'volume_experiment_unresolved',reason:'RECOVERY_OR_PHASE_REVIEW_TAKES_PRECEDENCE',mayAutoApply:false}):null;
    const review=await reviewPlanOperation(workspace,{operation:'advance_continuous',
        expectedWorkspaceRevision:workspace.revision,sourcePlanId:plan.id,expectedPlanRevision:plan.revision,
        targetPolicyVersion:request.targetPolicyVersion,predecessorWeekId:exit.id,
        coachAction:action,asOf:request.asOf,
        ...(suspension!==undefined?{amplifierSuspension:structuredClone(suspension)}:{}),
        ...(restoration!==undefined?{amplifierRestoration:structuredClone(restoration)}:{}),
        ...(request.reviewTemporaryAccessoryOmission===true?{reviewTemporaryAccessoryOmission:true}:{}),
        ...(automaticRecovery?{recoveryConstraints:request.recoveryConstraints}:automaticRestoration?{restorationConstraints:request.restorationConstraints}:{construction:template})});
    if(review.status!=='operation_review')return hold('RENEWAL_CONSTRUCTION_UNRESOLVED',{action,review,assessment,exerciseEffectiveness});
    // Offer the experiment as a separate executable alternative, never
    // replacing the ordinary continuation or accepting on the athlete's behalf.
    const experimentTemplate=request.templates?.review_volume_experiment;
    const selected=request.volumeExperiment?.selectedSlotId;
    const experimentReview=volumeExperiment?.status==='volume_experiment_review'&&selected&&experimentTemplate?
        await reviewPlanOperation(workspace,{operation:'advance_continuous',
            expectedWorkspaceRevision:workspace.revision,sourcePlanId:plan.id,expectedPlanRevision:plan.revision,
            targetPolicyVersion:request.targetPolicyVersion,predecessorWeekId:exit.id,
            coachAction:'review_maintain_structure',asOf:request.asOf,
            construction:experimentTemplate,volumeExperiment:structuredClone(request.volumeExperiment)}):null;
    return {status:'renewal_review_ready',action,assessment,review,exerciseEffectiveness,
        decisionContext:{policyVersion:'renewal-decision-context-v1',planId:plan.id,planRevision:plan.revision,workspaceRevision:workspace.revision,
            sourceWeekId:exit.id,sourcePhase:exit.phase,action,phaseSelection:phaseSelection?{status:phaseSelection.status,
                ...(phaseSelection.reason?{reason:phaseSelection.reason}:{}),...(phaseSelection.reason==='MINIMUM_PHASE_DURATION_NOT_MET'?{duration:structuredClone(phaseSelection.detail)}:{}),...(phaseSelection.nextPhase?{nextPhase:phaseSelection.nextPhase,weeks:phaseSelection.weeks}:{})}:null,mayAutoApply:false},...(volumeEvidence?{volumeEvidence}:{}),
        ...(volumeExperiment?{volumeExperiment}:{}),...(experimentReview?{experimentReview}:{}),
        ...(experimentOutcome&&experimentOutcome.status!=='no_volume_experiment'?{experimentOutcome}:{}),mayAutoApply:false};
}

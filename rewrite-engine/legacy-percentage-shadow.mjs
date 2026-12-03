import {reviewLegacyMigrationCandidate} from './legacy-migration-candidate.mjs';
import {compileReviewedLegacyPercentage} from './legacy-percentage-issuance-contract.mjs';
import {startLegacyPercentageShadowWorkout} from './scheduled-workout.mjs';
import {calendarToday} from './training-calendar.mjs';
import {fingerprint} from './plan-operations.mjs';
const fail=(reason,detail=null)=>({status:'legacy_percentage_shadow_unresolved',reason,detail});
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// The consent fingerprint itself cannot be part of the preview hash
// (that would be circular). Everything else in the issued prescription
// remains bound, including ordinary exercises and warmup rows.
function previewIssuance(result){
    const issuance=structuredClone(result.workspace.activeWorkout.issuance);
    for(const e of issuance.exercises)if(e.legacyPercentage)delete e.legacyPercentage.approvalFingerprint;
    return issuance;
}
function approvedRequest(request,approvalFingerprint){
    const start=structuredClone(request);
    for(const b of start.equipment)if(b.legacyPercentageApproval)
        Object.assign(b.legacyPercentageApproval,{accepted:true,approvalFingerprint});
    return start;
}
// Review from original source each time; only an isolated shadow workspace
// is accepted. No production store write, no historical import.
export async function reviewPercentageShadowStart(capture,current,contract,candidate,workspace,request){
    try{
        if(candidate?.status!=='legacy_candidate_review'||candidate.proposal?.activationBlocked!==true||
            await fingerprint(candidate.proposal)!==candidate.approvalFingerprint||
            workspace?.legacyPercentageShadow!==true||workspace.plans?.length!==1||workspace.activeWorkout||
            request?.expectedWorkspaceRevision!==workspace.revision)
            return fail('EXACT_INACTIVE_CANDIDATE_REQUIRED');
        const rebuilt=await reviewLegacyMigrationCandidate(capture,current,contract);
        if(rebuilt.status!=='legacy_candidate_review'||rebuilt.approvalFingerprint!==candidate.approvalFingerprint)
            return fail('LEGACY_PERCENTAGE_SHADOW_SOURCE_STALE',rebuilt);
        const plan=workspace.plans[0],base=rebuilt.proposal.plan;
        const immutable=p=>({id:p.id,policyVersion:p.policyVersion,kind:p.kind,preferences:p.preferences,
            legacyPercentageMigration:p.legacyPercentageMigration,weeks:p.weeks.map(({status,...w})=>w)});
        if(!eq(immutable(plan),immutable(base))||plan.id!==request.planId||
            plan.revision!==request.expectedPlanRevision||typeof plan.preferences.includeWarmups!=='boolean')
            return fail('LEGACY_PERCENTAGE_SHADOW_PLAN_CHANGED');
        const today=calendarToday(plan,request.today),week=plan.weeks.find(w=>w.id===today.next?.weekId),
            session=week?.sessions.find(s=>s.dayId===today.next?.dayId);
        if(!today.issueEligible||today.next?.id!==request.sessionId||!session)
            return fail('LEGACY_PERCENTAGE_SHADOW_SESSION_NOT_ELIGIBLE');
        const equipment=structuredClone(request.equipment);
        if(!Array.isArray(equipment)||equipment.length!==session.exercises.length||
            equipment.some(b=>!b||!session.exercises.some(e=>e.slotId===b.slotId))||
            new Set(equipment.map(b=>b.slotId)).size!==equipment.length)
            return fail('SHADOW_EQUIPMENT_REQUIRED');
        for(const e of session.exercises){
            const o=e.prescription.legacyPercentageReference;
            if(!o)continue;
            const b=equipment.find(b=>b.slotId===e.slotId);
            if(!b||!Array.isArray(b.rirByPosition))return fail('SHADOW_EFFORT_CHOICES_REQUIRED',e.slotId);
            const r=o.reference;
            if(b.gymId!==r.equipment.gymId||b.equipmentInstanceId!==r.equipment.machineInstanceId||
                b.attachmentId!==r.equipment.attachmentId||!eq(b.inventory,r.inventory)||
                b.manualPrescription!==undefined||b.percentageBasis!==undefined||b.legacyPercentageApproval!==undefined)
                return fail('LEGACY_PERCENTAGE_SHADOW_BINDING_MISMATCH',e.slotId);
            const compiled=compileReviewedLegacyPercentage({reference:o.reference,referenceFingerprint:o.referenceFingerprint,
                role:e.prescription.role,rirByPosition:b.rirByPosition,occurrence:{workoutId:request.workoutId,
                    planRevision:String(plan.revision),issuedAt:request.issuedAt,shadowDestination:{
                        planId:plan.id,weekId:week.id,dayId:session.dayId,slotId:e.slotId,
                        manifestFingerprint:plan.legacyPercentageMigration.manifestFingerprint,includeWarmups:plan.preferences.includeWarmups}}});
            if(compiled.status!=='legacy_percentage_issuance_compiled')return fail('SHADOW_EFFORT_REVIEW_UNRESOLVED',compiled);
            b.legacyPercentageApproval={rirByPosition:[...b.rirByPosition],review:compiled.exercise};
            delete b.rirByPosition;
        }
        const reviewedRequest={...structuredClone(request),equipment};
        // Run the real scheduler purely against a detached clone before
        // presenting consent. No write, no active workout publication.
        const trial=startLegacyPercentageShadowWorkout(structuredClone(workspace),
            approvedRequest(reviewedRequest,candidate.approvalFingerprint));
        if(trial.status!=='training_ready')return fail('SHADOW_ISSUANCE_PREVIEW_UNRESOLVED',trial);
        const issuance=previewIssuance(trial);
        const proposal={schemaVersion:1,candidateFingerprint:candidate.approvalFingerprint,
            workspaceFingerprint:await fingerprint(workspace),request:reviewedRequest,
            issuance,issuanceFingerprint:await fingerprint(issuance),shadowOnly:true};
        return {status:'legacy_percentage_shadow_review',proposal,approvalFingerprint:await fingerprint(proposal)};
    }catch(error){return fail('LEGACY_PERCENTAGE_SHADOW_REVIEW_FAILED',String(error?.message??error));}
}
export async function acceptPercentageShadowStart(capture,current,contract,candidate,workspace,request,review,approval){
    if(review?.status!=='legacy_percentage_shadow_review'||approval?.accepted!==true||
        approval.fingerprint!==review.approvalFingerprint||await fingerprint(review.proposal)!==review.approvalFingerprint)
        return fail('EXACT_SHADOW_APPROVAL_REQUIRED');
    return replayApprovedPercentageShadowStart(capture,current,contract,candidate,workspace,request,review.approvalFingerprint);
}

// Replay already recorded consent by rebuilding the complete current
// preview once. A matching fingerprint is required, not a cached or
// caller-supplied preview. Shadow-only scheduler remains mandatory.
export async function replayApprovedPercentageShadowStart(capture,current,contract,candidate,workspace,request,approvalFingerprint){
    const rebuilt=await reviewPercentageShadowStart(capture,current,contract,candidate,workspace,request);
    if(rebuilt.status!=='legacy_percentage_shadow_review'||rebuilt.approvalFingerprint!==approvalFingerprint)
        return fail('SHADOW_APPROVAL_STALE',rebuilt);
    const start=approvedRequest(rebuilt.proposal.request,approvalFingerprint);
    const result=startLegacyPercentageShadowWorkout(workspace,start);
    if(result.status!=='training_ready')return result;
    if(await fingerprint(previewIssuance(result))!==rebuilt.proposal.issuanceFingerprint)
        return fail('SHADOW_ISSUANCE_PREVIEW_CHANGED');
    return result;
}

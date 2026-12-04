import {reviewLegacyPercentageInventory} from './legacy-percentage-inventory.mjs';
import {compileReviewedLegacyPercentage} from './legacy-percentage-issuance-contract.mjs';
import {fingerprint} from './plan-operations.mjs';
const fail=(reason,detail=null)=>({status:'legacy_percentage_issuance_unresolved',reason,detail});

// Explicit single-occurrence approval, not a training-max registration,
// plan activation, or permission to automatically advance a basis.
export async function reviewLegacyPercentageIssuance(capture,current,request,choices){
    const reviewed=await reviewLegacyPercentageInventory(capture,current,request);
    if(reviewed.status!=='legacy_percentage_inventory_review')return fail('LEGACY_PERCENTAGE_REFERENCE_NOT_READY',reviewed);
    const p=reviewed.proposal,row=capture.packet.weeks[p.source.absoluteWeek-1].sessions
        .find(s=>s.dayId===p.source.dayId)?.exercises.find(e=>e.slotId===p.source.slotId);
    const compiled=compileReviewedLegacyPercentage({reference:p,referenceFingerprint:reviewed.reviewFingerprint,
        role:row?.resolvedCell?.role,rirByPosition:choices?.rirByPosition,occurrence:choices?.occurrence});
    if(compiled.status!=='legacy_percentage_issuance_compiled')return compiled;
    const proposal={schemaVersion:1,exercise:compiled.exercise,referenceFingerprint:reviewed.reviewFingerprint,
        changes:p.targets.map((t,i)=>({position:i+1,originalRir:t.rir,selectedRir:compiled.exercise.targets[i].rir,
            originalRange:[...t.rirRange],amrap:t.amrap})),detachedOnly:true,mayAutoApply:false};
    return {status:'legacy_percentage_issuance_review',proposal,approvalFingerprint:await fingerprint(proposal),mayAutoApply:false};
}
export async function acceptLegacyPercentageIssuance(capture,current,request,choices,review,approval){
    try{
        if(review?.status!=='legacy_percentage_issuance_review'||approval?.accepted!==true||
            approval.fingerprint!==review.approvalFingerprint||
            await fingerprint(review.proposal)!==review.approvalFingerprint)return fail('EXACT_LEGACY_PERCENTAGE_APPROVAL_REQUIRED');
        const rebuilt=await reviewLegacyPercentageIssuance(capture,current,request,choices);
        if(rebuilt.status!=='legacy_percentage_issuance_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
            return fail('LEGACY_PERCENTAGE_APPROVAL_STALE',rebuilt);
        const exercise=structuredClone(rebuilt.proposal.exercise);
        exercise.legacyPercentage.approvalFingerprint=rebuilt.approvalFingerprint;
        return {status:'legacy_percentage_issuance_ready',exercise,detachedOnly:true,mayAutoApply:false};
    }catch(error){return fail('LEGACY_PERCENTAGE_APPROVAL_FAILED',String(error?.message??error));}
}

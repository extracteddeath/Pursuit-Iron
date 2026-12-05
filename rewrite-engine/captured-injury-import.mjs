import {fingerprint} from './plan-operations.mjs';
import {verifyLegacySettings} from './legacy-settings.mjs';
import {reviewLegacyInjuryImport,applyLegacyInjuryImport} from './legacy-injury-import.mjs';
const fail=(reason,detail=null)=>({status:'captured_injury_import_unresolved',reason,detail});
const owned=o=>typeof o?.require==='function'&&typeof o?.writable==='function'&&o.writable();
// The caller holds the same origin ownership used by the incumbent
// app, with queued writes flushed. No writes to the incumbent store.
export async function reviewCapturedLegacyInjuries(workspace,storage,ownership,capture,operationId){
    try{
        if(!owned(ownership))return fail('LEGACY_SOURCE_OWNERSHIP_REQUIRED');
        ownership.require();
        const verified=await verifyLegacySettings(storage,capture);
        if(verified.status!=='legacy_settings_verified')return verified;
        const request={operationId,expectedWorkspaceRevision:workspace.revision,rows:verified.packet.injuryLog};
        const inner=await reviewLegacyInjuryImport(workspace,request);
        if(inner.status!=='legacy_injury_import_review')return inner;
        const proposal={policyVersion:'captured-legacy-injury-v1',captureFingerprint:capture.approvalFingerprint,
            sourceFingerprint:verified.packet.sourceFingerprint,request,inner,mayAutoApply:false};
        return {status:'captured_injury_import_review',proposal,approvalFingerprint:await fingerprint(proposal)};
    }catch{return fail('CAPTURED_INJURY_REVIEW_FAILED');}
}
export async function commitCapturedLegacyInjuries(store,storage,ownership,{capture,operationId,review,approval}={}){
    try{
        if(!owned(ownership)||typeof store?.read!=='function'||typeof store?.compareAndSwap!=='function')
            return fail('CAPTURED_INJURY_STORE_OWNERSHIP_REQUIRED');
        ownership.require();
        const w=await store.read();
        if(review?.status!=='captured_injury_import_review'||review.proposal.captureFingerprint!==capture?.approvalFingerprint||
            review.proposal.request.operationId!==operationId||approval?.accepted!==true||
            approval.fingerprint!==review.approvalFingerprint||await fingerprint(review.proposal)!==review.approvalFingerprint)
            return fail('EXACT_CAPTURED_INJURY_APPROVAL_REQUIRED');
        const verified=await verifyLegacySettings(storage,capture);
        if(verified.status!=='legacy_settings_verified')return verified;
        if(review.proposal.sourceFingerprint!==verified.packet.sourceFingerprint||
            await fingerprint(review.proposal.request.rows)!==await fingerprint(verified.packet.injuryLog))
            return fail('CAPTURED_INJURY_SOURCE_MISMATCH');
        const prior=await applyLegacyInjuryImport(w,{request:review.proposal.request,review:review.proposal.inner,
            approval:{accepted:true,fingerprint:review.proposal.inner.approvalFingerprint}});
        if(prior.status==='legacy_injury_import_already_applied')return prior;
        if(prior.status!=='legacy_injury_import_ready')return prior;
        const fresh=await reviewCapturedLegacyInjuries(w,storage,ownership,capture,operationId);
        if(fresh.status!=='captured_injury_import_review'||fresh.approvalFingerprint!==review.approvalFingerprint)
            return fail('CAPTURED_INJURY_REVIEW_CHANGED');
        const again=await verifyLegacySettings(storage,capture);
        if(again.status!=='legacy_settings_verified')return again;
        ownership.require();
        if(!owned(ownership))return fail('LEGACY_SOURCE_OWNERSHIP_REQUIRED');
        if(await store.compareAndSwap({revision:w.revision,fingerprint:await fingerprint(w)},prior.workspace))
            return prior;
        return fail('CONCURRENT_WORKSPACE_CHANGE');
    }catch{return fail('CAPTURED_INJURY_PERSISTENCE_RESULT_UNKNOWN');}
}

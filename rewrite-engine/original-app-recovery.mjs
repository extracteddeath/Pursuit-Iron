import {resolveBrowserEngineAuthority} from './browser-engine-authority.mjs';
import {fingerprint} from './plan-operations.mjs';

// Read-only, origin-bound recovery. Never remove an authority fence,
// initialize a DB, or mount the incumbent writer on the activated origin.
// Revision equality is deliberately conservative: any committed change
// after activation needs a separate reverse migration review.
export async function reviewOriginalAppRecovery({store,storage,ownership,expectedWorkspaceRevision}={}){
    const fail=reason=>({status:'original_recovery_unresolved',reason});
    try{
        const w=await store.read();
        if(w.revision!==expectedWorkspaceRevision)return fail('ORIGINAL_RECOVERY_VIEW_STALE');
        const a=w.engineAuthority;
        if(!a||a.kind==='fresh')return fail('ORIGINAL_MIGRATED_SOURCE_REQUIRED');
        const resolved=await resolveBrowserEngineAuthority(w,storage,ownership);
        if(resolved.status!=='rewrite_authority_ready')return fail(resolved.reason);
        const raw={store:storage.getItem('wpb:v1'),live:storage.getItem('wpb:live')};
        if(typeof raw.store!=='string'||(raw.live!==null&&JSON.parse(raw.live)!==null)||
            await fingerprint(raw)!==a.sourceFingerprint)return fail('ORIGINAL_SOURCE_NOT_VERIFIED');
        const original=JSON.parse(raw.store);
        if(!Array.isArray(original.saved)||!Array.isArray(original.history))return fail('ORIGINAL_SOURCE_FORMAT_UNRESOLVED');
        const summary={revision:w.revision,activationRevision:a.activatedAtRevision,
            originalPrograms:original.saved.length,originalCycles:(original.cycles??[]).length,
            originalHistory:original.history.length,originalGyms:(original.gyms??[]).length,
            currentPlans:w.plans.length,newFinishedWorkouts:(w.finishedWorkouts??[]).length,
            newReceipts:(w.coachingReceipts??[]).length,activeWorkout:!!w.activeWorkout};
        const unchanged=w.revision===a.activatedAtRevision&&!w.activeWorkout&&
            summary.newFinishedWorkouts===0&&summary.newReceipts===0;
        const again=await store.read();
        if(again.revision!==w.revision||!ownership.writable()||storage.getItem('wpb:v1')!==raw.store||
            storage.getItem('wpb:live')!==raw.live||
            (await resolveBrowserEngineAuthority(again,storage,ownership)).status!=='rewrite_authority_ready')
            return fail('ORIGINAL_RECOVERY_VIEW_STALE');
        return {status:'original_recovery_review',summary,eligibleForIsolatedRestore:unchanged,
            reason:unchanged?'ORIGINAL_ARCHIVE_VERIFIED_NO_POST_ACTIVATION_WRITES':'POST_ACTIVATION_CHANGE_REQUIRES_REVERSE_REVIEW',
            ...(unchanged?{originalBackup:raw.store}:{}),mayAutoApply:false};
    }catch{return fail('ORIGINAL_RECOVERY_REVIEW_FAILED');}
}

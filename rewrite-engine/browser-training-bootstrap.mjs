import {ENGINE_AUTHORITY_FENCE_KEY,inspectExistingEngineWorkspace,createAppStorageOwnership,incumbentAuthorityAvailable,reviewIncumbentStartup} from '../modules/app-storage-ownership.js';
import {resolveBrowserEngineAuthority,reviewPendingBrowserEngineHandoff,commitBrowserEngineHandoff} from './browser-engine-authority.mjs';
import {openBrowserWorkspaceStore} from './browser-workspace-store.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';

const refused=(reason)=>({status:'rewrite_bootstrap_unresolved',reason,allowLegacy:false,allowRewrite:false});
// A separate production entry point can open this controller only after
// owning the origin lease. No new database, initialization, legacy fallback,
// migration command or caller-supplied calculation engine on this route.
export async function openAuthorizedRewriteTraining({storage,indexedDB,ownership}={}){
    let store;
    try{
        if(typeof ownership?.require!=='function'||typeof ownership?.writable!=='function')
            return refused('ENGINE_AUTHORITY_LEASE_REQUIRED');
        ownership.require();
        if(!ownership.writable())return refused('ENGINE_AUTHORITY_LEASE_REQUIRED');
        const marker=storage.getItem(ENGINE_AUTHORITY_FENCE_KEY);
        if(marker===null)return refused('ENGINE_AUTHORITY_FENCE_MISSING');
        const source=storage.getItem('wpb:v1'),live=storage.getItem('wpb:live');
        // Compare exact already-validated bytes at transaction boundaries.
        // No legacy parsing, hashing or prescription calculation per set.
        const guard=()=>{try{return storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===marker&&
            storage.getItem('wpb:v1')===source&&storage.getItem('wpb:live')===live;}
            catch{return false;}};
        const existing=await inspectExistingEngineWorkspace(indexedDB);
        if(!existing||!guard())return refused('ENGINE_AUTHORITY_WORKSPACE_MISSING_OR_CHANGED');
        store=await openBrowserWorkspaceStore({indexedDB,ownership,authorityGuard:guard});
        const workspace=await store.read(),authority=await resolveBrowserEngineAuthority(workspace,storage,ownership);
        if(authority.status!=='rewrite_authority_ready'||!guard()){
            store.close();return refused(authority.reason??'ENGINE_AUTHORITY_CHANGED_DURING_STARTUP');
        }
        const controller=createBrowserTrainingController(store);
        return {status:'rewrite_bootstrap_ready',allowLegacy:false,allowRewrite:true,
            selectedPlanId:workspace.legacyLibraryMaterialization.selectedPlanId,
            controller,close:()=>store.close()};
    }catch(error){store?.close();return refused(error?.code??error?.message??'REWRITE_BOOTSTRAP_FAILED');}
}

// Candidate replacement route. The incumbent singleton cannot acquire
// a lease when the fence exists; use the SAME origin lock with a guard
// bound to the exact fence bytes. This route never writes a fence,
// initializes a workspace or falls back to incumbent execution.
export async function openFencedRewriteRoute({storage,indexedDB,locks}={}){
    let owner,opened;
    try{
        const marker=storage.getItem(ENGINE_AUTHORITY_FENCE_KEY);
        if(marker===null)return refused('ENGINE_AUTHORITY_FENCE_MISSING');
        const unchanged=()=>{try{return storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===marker;}
            catch{return false;}};
        owner=createAppStorageOwnership(locks,{authorityAvailable:unchanged});
        await owner.acquire();
        if(!owner.writable())throw Error('ENGINE_AUTHORITY_CHANGED_DURING_STARTUP');
        opened=await openAuthorizedRewriteTraining({storage,indexedDB,ownership:owner});
        if(opened.status!=='rewrite_bootstrap_ready'){
            await owner.release();return opened;
        }
        if(!owner.writable()){
            opened.close();await owner.release();return refused('ENGINE_AUTHORITY_CHANGED_DURING_STARTUP');
        }
        let closing;
        return {...opened,close:()=>{
            if(!closing)closing=(async()=>{
                try{opened.close();}finally{await owner.release();}
            })();
            return closing;
        }};
    }catch(error){
        try{opened?.close?.();}finally{await owner?.release();}
        return refused(error?.code??error?.message??'REWRITE_ROUTE_FAILED');
    }
}

// Recovery can only finish a previously fenced transfer. Each action
// acquires the same exclusive origin lease and reopens existing storage.
// No missing database is initialized, no fence is created or removed,
// and neither training controller is returned by this route.
async function withPendingHandoff({storage,indexedDB,locks},action){
    let owner,store;
    try{
        const marker=storage.getItem(ENGINE_AUTHORITY_FENCE_KEY);
        if(marker===null)return refused('ENGINE_AUTHORITY_FENCE_MISSING');
        const source=storage.getItem('wpb:v1'),live=storage.getItem('wpb:live');
        const guard=()=>{try{return storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===marker&&
            storage.getItem('wpb:v1')===source&&storage.getItem('wpb:live')===live;}
            catch{return false;}};
        owner=createAppStorageOwnership(locks,{authorityAvailable:guard});
        await owner.acquire();
        const existing=await inspectExistingEngineWorkspace(indexedDB);
        if(!existing||!guard())return refused('ENGINE_AUTHORITY_WORKSPACE_MISSING_OR_CHANGED');
        store=await openBrowserWorkspaceStore({indexedDB,ownership:owner,authorityGuard:guard});
        const workspace=await store.read();
        const review=await reviewPendingBrowserEngineHandoff(workspace,storage,owner);
        if(review.status!=='engine_handoff_review'||!guard())
            return refused(review.reason??'ENGINE_HANDOFF_REVIEW_STALE');
        return await action({store,owner,workspace,review});
    }catch(error){return refused(error?.code??error?.message??'ENGINE_HANDOFF_RECOVERY_FAILED');}
    finally{try{store?.close();}finally{await owner?.release();}}
}
export async function reviewFencedRewriteRecovery(platform={}){
    return withPendingHandoff(platform,async({workspace,review})=>({
        status:'rewrite_recovery_review',allowLegacy:false,allowRewrite:false,
        approvalFingerprint:review.approvalFingerprint,operationId:review.proposal.operationId,
        planCount:workspace.plans.length,archivedHistoryCount:workspace.legacyLibraryStage.inventory.history.total
    }));
}
export async function finishFencedRewriteRecovery(platform={},approval){
    if(approval?.accepted!==true||typeof approval.fingerprint!=='string')
        return refused('EXACT_ENGINE_HANDOFF_APPROVAL_REQUIRED');
    return withPendingHandoff(platform,async({store,owner,review})=>{
        if(approval.fingerprint!==review.approvalFingerprint||approval.operationId!==review.proposal.operationId)
            return refused('ENGINE_HANDOFF_REVIEW_STALE');
        const result=await commitBrowserEngineHandoff(store,platform.storage,owner,{
            operationId:review.proposal.operationId,review,approval});
        return ['engine_handoff_committed','engine_handoff_already_applied'].includes(result.status)?
            {status:'rewrite_recovery_completed',allowLegacy:false,allowRewrite:false}:
            refused(result.reason??'ENGINE_HANDOFF_RECOVERY_FAILED');
    });
}

// Exclusive preflight capability. The incumbent singleton never owns this
// lock. Keep the owner private and expose only review commands, so no
// incumbent storage writer or training controller can share this route.
export async function openExclusiveTransferReview({storage,indexedDB,locks,baseCatalog}={}){
    let owner;
    try{
        if(!Array.isArray(baseCatalog))return refused('LEGACY_CATALOG_REQUIRED');
        owner=createAppStorageOwnership(locks,{authorityAvailable:()=>incumbentAuthorityAvailable(storage)});
        await owner.acquire();
        const decision=await reviewIncumbentStartup({storage,indexedDB,ownership:owner});
        if(!['incumbent_startup_ready','initial_transfer_pending'].includes(decision.status)){
            await owner.release();return refused(decision.reason);
        }
        if(decision.status==='initial_transfer_pending'){
            const withSaved=async(action)=>{
                let store;
                try{
                    if(!owner.writable())return refused('TRANSFER_REVIEW_LEASE_REQUIRED');
                    const existing=await inspectExistingEngineWorkspace(indexedDB);
                    if(!existing?.initialTransferAssembly||!owner.writable())
                        return refused('EXACT_INACTIVE_INITIAL_TRANSFER_REQUIRED');
                    store=await openBrowserWorkspaceStore({indexedDB,ownership:owner});
                    return await action(store);
                }catch(error){return refused(error?.code??'INACTIVE_TRANSFER_REVIEW_FAILED');}
                finally{store?.close();}
            };
            const reviewSavedTransfer=()=>withSaved(store=>store.reviewSavedTransfer(storage));
            const savedTransfer=await reviewSavedTransfer();
            if(!owner.writable()){await owner.release();return refused('TRANSFER_REVIEW_LEASE_REQUIRED');}
            return {status:'exclusive_transfer_review_ready',allowLegacy:false,allowRewrite:false,savedTransfer,
                reviewSavedTransfer,
                discardSavedTransfer:({review,approval}={})=>withSaved(store=>store.discardReviewedTransfer({storage,review,approval})),
                close:()=>owner.release()};
        }
        const {reviewInitialLegacyTransfer,reviewInitialTransferProgramming}=await import('./legacy-app-source.mjs');
        const {reviewInitialTransferContinuity,reviewInitialTransferAssembly}=await import('./legacy-library-stage.mjs');
        const {reviewInitialTransferSettings}=await import('./legacy-settings.mjs');
        if(!owner.writable()){await owner.release();return refused('ENGINE_AUTHORITY_CHANGED_DURING_STARTUP');}
        const run=async(fn,request={})=>{
            if(!owner.writable())return refused('TRANSFER_REVIEW_LEASE_REQUIRED');
            const result=await fn(storage,{...request,ownership:owner,baseCatalog});
            return owner.writable()?result:refused('TRANSFER_REVIEW_LEASE_REQUIRED');
        };
        const checkedAssembly=async request=>{
            const settings=await run(reviewInitialTransferSettings,request);
            if(settings.status!=='initial_transfer_settings_review'||settings.reviewFingerprint!==request?.settingsFingerprint)
                return refused(settings.reason??'TRANSFER_SETTINGS_REVIEW_STALE');
            if(settings.proposal.blockers.length)return refused('TRANSFER_SETTINGS_SOURCE_REPAIR_REQUIRED');
            const result=await run(reviewInitialTransferAssembly,request);
            if(result.status!=='initial_transfer_assembly_review')return result;
            const registry=result.workspace.gymRegistry;
            if(settings.proposal.gym.gyms.length){
                const gym=registry?.gyms.find(g=>g.id===registry.defaultGymId&&g.active);
                if(!gym||settings.proposal.requiredMovements.some(m=>!gym.movements.some(x=>x.exerciseId===m.id&&x.variants.some(v=>v.id===x.defaultId&&v.active))))
                    return refused('REMAINING_WORKOUT_EQUIPMENT_BINDINGS_REQUIRED');
            }
            return result;
        };
        return {status:'exclusive_transfer_review_ready',allowLegacy:false,allowRewrite:false,
            readInventory:()=>run(reviewInitialLegacyTransfer),
            readProgramming:request=>run(reviewInitialTransferProgramming,request),
            readContinuity:request=>run(reviewInitialTransferContinuity,request),
            readSettings:request=>run(reviewInitialTransferSettings,request),
            reviewAssembly:async request=>{
                const result=await checkedAssembly(request);
                if(result.status!=='initial_transfer_assembly_review')return result;
                // Do not expose the complete archive or workspace to the
                // presentation layer; the commit must reconstruct it.
                return {status:result.status,proposal:result.proposal,approvalFingerprint:result.approvalFingerprint,mayWrite:false,activationBlocked:true};
            },
            saveAssembly:async({request,review,approval}={})=>{
                let store;
                try{
                    if(!owner.writable()||review?.status!=='initial_transfer_assembly_review'||approval?.accepted!==true||approval.fingerprint!==review.approvalFingerprint)
                        return refused('EXACT_INITIAL_TRANSFER_APPROVAL_REQUIRED');
                    // Check before opening IndexedDB; an invalid request
                    // must not even create the replacement database.
                    const fresh=await checkedAssembly(request);
                    if(fresh.status!=='initial_transfer_assembly_review'||fresh.approvalFingerprint!==review.approvalFingerprint)
                        return refused(fresh.reason??'INITIAL_TRANSFER_ASSEMBLY_STALE');
                    if(!owner.writable())return refused('TRANSFER_REVIEW_LEASE_REQUIRED');
                    store=await openBrowserWorkspaceStore({indexedDB,ownership:owner});
                    const result=await store.initializeReviewedTransfer({storage,request:{...request,baseCatalog},review,approval});
                    if(!['initial_transfer_saved','initial_transfer_already_saved'].includes(result.status))return result;
                    return {status:result.status,mayActivate:false};
                }catch(error){return refused(error?.code??'INITIAL_TRANSFER_PERSISTENCE_RESULT_UNKNOWN');}
                finally{store?.close();}
            },
            close:()=>owner.release()};
    }catch(error){
        await owner?.release();
        return refused(error?.code??error?.message??'TRANSFER_REVIEW_STARTUP_FAILED');
    }
}

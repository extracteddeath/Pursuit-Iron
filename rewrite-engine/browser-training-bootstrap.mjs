import {ENGINE_AUTHORITY_FENCE_KEY,inspectExistingEngineWorkspace,createAppStorageOwnership,reviewIncumbentStartup} from '../modules/app-storage-ownership.js';
import {resolveBrowserEngineAuthority,reviewBrowserEngineHandoff,reviewPendingBrowserEngineHandoff,commitBrowserEngineHandoff,createFreshAuthorityGenesis,verifyFreshAuthorityGenesis,freshAuthorityFence} from './browser-engine-authority.mjs';
import {openBrowserWorkspaceStore} from './browser-workspace-store.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {calendarToday} from './training-calendar.mjs';
import {fingerprint} from './plan-operations.mjs';
import {reviewOriginalAppRecovery} from './original-app-recovery.mjs';
import {legacyStockCompatible,deferredStockCompatible} from './load-inventory.mjs';

const refused=(reason)=>({status:'rewrite_bootstrap_unresolved',reason,allowLegacy:false,allowRewrite:false});
function activationSummary(w,selectedPlanId,today){
    const plan=w.plans.find(p=>p.id===selectedPlanId);
    const calendar=plan?calendarToday(plan,today):null;
    if(plan&&calendar?.status!=='calendar_ready')return null;
    const next=calendar?.next;
    const week=plan?.weeks.find(w=>w.id===next?.weekId),session=week?.sessions.find(s=>s.dayId===next?.dayId);
    return {selectedPlan:plan?{id:plan.id,name:plan.preferences?.name??plan.id}:null,
        nextWorkout:session?{weekId:next.weekId,dayId:next.dayId,status:next.status,intent:session.intent,
            workingSets:session.exercises.reduce((n,e)=>n+e.sets,0),issueEligible:calendar.issueEligible===true}:null,
        hasGymRegistry:!!w.gymRegistry};
}
const localReviewDate=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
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
        const controller=createBrowserTrainingController(store,{originalRecovery:expectedWorkspaceRevision=>reviewOriginalAppRecovery({store,storage,ownership,expectedWorkspaceRevision})});
        return {status:'rewrite_bootstrap_ready',allowLegacy:false,allowRewrite:true,
            builderDraftScope:authority.receipt.approvalFingerprint,
            selectedPlanId:workspace.legacyLibraryMaterialization?.selectedPlanId??null,
            controller,close:()=>store.close()};
    }catch(error){store?.close();return refused(error?.code??error?.message??'REWRITE_BOOTSTRAP_FAILED');}
}

// On a genuinely empty origin, persist the empty authority receipt first.
 // If the document dies before fencing, only the exact revision-zero genesis
 // may resume. A present fence with a missing DB is never recreated.
export async function initializeFreshRewriteAuthority({storage,indexedDB,locks,newId}={}){
    let owner,store,marker=null;
    const emptySource=()=>storage.getItem('wpb:v1')===null&&storage.getItem('wpb:live')===null;
    const guard=()=>{try{
        const actual=storage.getItem(ENGINE_AUTHORITY_FENCE_KEY);
        return emptySource()&&(actual===null||marker!==null&&actual===marker);
    }catch{return false;}};
    try{
        if(typeof newId!=='function'||!emptySource()||storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)!==null)
            return refused('FRESH_AUTHORITY_SOURCE_NOT_EMPTY');
        owner=createAppStorageOwnership(locks,{authorityAvailable:guard});
        await owner.acquire();
        if(!guard()||storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)!==null)return refused('FRESH_AUTHORITY_SOURCE_CHANGED');
        const prior=await inspectExistingEngineWorkspace(indexedDB);
        if(prior&&!await verifyFreshAuthorityGenesis(prior))return refused('EXISTING_WORKSPACE_REQUIRES_REVIEW');
        store=await openBrowserWorkspaceStore({indexedDB,ownership:owner,authorityGuard:guard});
        if(!prior){
            const genesis=await createFreshAuthorityGenesis(newId());
            if(!await store.initializeFreshAuthority({storage,workspace:genesis}))return refused('FRESH_AUTHORITY_INITIALIZATION_CONFLICT');
        }
        const workspace=await store.read();
        if(!await verifyFreshAuthorityGenesis(workspace)||!owner.writable()||!guard())
            return refused('FRESH_AUTHORITY_GENESIS_INVALID');
        marker=JSON.stringify(await freshAuthorityFence(workspace));
        if(!owner.writable()||!guard()||storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)!==null)
            return refused('FRESH_AUTHORITY_SOURCE_CHANGED');
        storage.setItem(ENGINE_AUTHORITY_FENCE_KEY,marker);
        if(storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)!==marker)return refused('ENGINE_AUTHORITY_FENCE_NOT_DURABLE');
        const resolved=await resolveBrowserEngineAuthority(workspace,storage,owner);
        return resolved.status==='rewrite_authority_ready'?{status:'fresh_authority_ready',allowLegacy:false,allowRewrite:true}:
            refused(resolved.reason);
    }catch(error){return refused(error?.code??error?.message??'FRESH_AUTHORITY_INITIALIZATION_FAILED');}
    finally{try{store?.close();}finally{await owner?.release();}}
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
        // Only the private review owner may traverse the exact fence it
        // is about to write. The incumbent singleton remains fenced.
        let permittedHandoff=null;
        const guard=()=>{
            const marker=storage.getItem(ENGINE_AUTHORITY_FENCE_KEY);
            if(!permittedHandoff)return marker===null;
            if(marker===permittedHandoff.marker)permittedHandoff.observed=true;
            return (marker===permittedHandoff.marker||marker===null&&!permittedHandoff.observed)&&
                storage.getItem('wpb:v1')===permittedHandoff.store&&storage.getItem('wpb:live')===permittedHandoff.live;
        };
        owner=createAppStorageOwnership(locks,{authorityAvailable:guard});
        await owner.acquire();
        const decision=await reviewIncumbentStartup({storage,indexedDB,ownership:owner});
        if(!['incumbent_startup_ready','initial_transfer_pending'].includes(decision.status)){
            await owner.release();return refused(decision.reason);
        }
        if(decision.status==='initial_transfer_pending'){
            let working=false;
            const withSaved=async(action)=>{
                if(working||permittedHandoff)return refused('TRANSFER_DISPOSITION_ALREADY_IN_PROGRESS');
                working=true;
                let store;
                try{
                    if(!owner.writable())return refused('TRANSFER_REVIEW_LEASE_REQUIRED');
                    const existing=await inspectExistingEngineWorkspace(indexedDB);
                    if(!existing?.initialTransferAssembly||!owner.writable())
                        return refused('EXACT_INACTIVE_INITIAL_TRANSFER_REQUIRED');
                    store=await openBrowserWorkspaceStore({indexedDB,ownership:owner});
                    return await action(store);
                }catch(error){return refused(error?.code??'INACTIVE_TRANSFER_REVIEW_FAILED');}
                finally{store?.close();working=false;}
            };
            const reviewSavedTransfer=()=>withSaved(store=>store.reviewSavedTransfer(storage));
            // A saved candidate does not authorize activation. Bind the
            // separate review to the exact inactive receipt, current
            // source, operation identity and a named next-workout preview.
            const buildActivationReview=async(store,{savedReviewFingerprint,today}={})=>{
                const saved=await store.reviewSavedTransfer(storage);
                if(saved.status!=='saved_initial_transfer_review'||saved.reviewFingerprint!==savedReviewFingerprint)
                    return refused('INACTIVE_TRANSFER_REVIEW_STALE');
                if(!saved.proposal.sourceMatches)return refused('ARCHIVED_INCUMBENT_SOURCE_CHANGED');
                if(typeof today!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(today))
                    return refused('EXPLICIT_REVIEW_DATE_REQUIRED');
                const w=await store.read();
                const op='activate:'+saved.proposal.operationId;
                const handoff=await reviewBrowserEngineHandoff(w,storage,owner,{operationId:op});
                if(handoff.status!=='engine_handoff_review')return handoff;
                if(saved.proposal.workspaceFingerprint!==handoff.proposal.workspaceFingerprint)
                    return refused('INACTIVE_TRANSFER_REVIEW_STALE');
                const summary=activationSummary(w,saved.proposal.selectedPlanId,today);
                if(!summary)return refused('TRANSFER_NEXT_WORKOUT_UNRESOLVED');
                const proposal={schemaVersion:1,savedReviewFingerprint,today,
                    handoffFingerprint:handoff.approvalFingerprint,operationId:op,
                    planCount:saved.proposal.planCount,archivedHistoryCount:saved.proposal.archivedHistoryCount,
                    ...summary,mayAutoApply:false};
                const approvalFingerprint=await fingerprint(proposal);
                if(!owner.writable()||storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)!==null)return refused('TRANSFER_REVIEW_LEASE_REQUIRED');
                return {status:'initial_transfer_activation_review',proposal,approvalFingerprint,handoff,mayAutoApply:false};
            };
            const reviewActivation=request=>withSaved(async store=>{
                const r=await buildActivationReview(store,request);
                if(r.status!=='initial_transfer_activation_review')return r;
                const {handoff,...publicReview}=r;return publicReview;
            });
            const activateReviewed=({request,review,approval}={})=>withSaved(async store=>{
                if(review?.status!=='initial_transfer_activation_review'||approval?.accepted!==true||
                    approval.fingerprint!==review.approvalFingerprint||await fingerprint(review.proposal)!==review.approvalFingerprint)
                    return refused('EXACT_INITIAL_ACTIVATION_APPROVAL_REQUIRED');
                const fresh=await buildActivationReview(store,request);
                if(fresh.status!=='initial_transfer_activation_review'||fresh.approvalFingerprint!==review.approvalFingerprint)
                    return refused(fresh.reason??'INITIAL_ACTIVATION_REVIEW_STALE');
                const h=fresh.handoff,p=h.proposal;
                const original={store:storage.getItem('wpb:v1'),live:storage.getItem('wpb:live')};
                const marker=JSON.stringify({schemaVersion:1,owner:'rewrite',operationId:p.operationId,
                    materializationFingerprint:p.materializationFingerprint,sourceFingerprint:p.sourceFingerprint,
                    approvalFingerprint:h.approvalFingerprint});
                if(await fingerprint(original)!==p.sourceFingerprint||!owner.writable()||
                    storage.getItem('wpb:v1')!==original.store||storage.getItem('wpb:live')!==original.live||
                    storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)!==null)
                    return refused('INITIAL_ACTIVATION_REVIEW_STALE');
                permittedHandoff={...original,marker,observed:false};
                try{
                    const result=await commitBrowserEngineHandoff(store,storage,owner,{operationId:p.operationId,review:h,
                        approval:{accepted:true,fingerprint:h.approvalFingerprint}});
                    if(['engine_handoff_committed','engine_handoff_already_applied'].includes(result.status))
                        return {status:'initial_transfer_activated',mayActivate:false,reloadRequired:true};
                    return {...refused(result.reason??'ENGINE_HANDOFF_RESULT_UNKNOWN'),
                        reloadRequired:permittedHandoff.observed||storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)!==null};
                }catch{return {...refused('ENGINE_HANDOFF_RESULT_UNKNOWN'),reloadRequired:true};}
                finally{
                    // If a fence exists, never permit more review or
                    // discard commands in this document. Cold startup
                    // will independently verify/recover the new owner.
                    if(!permittedHandoff.observed&&storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===null)permittedHandoff=null;
                }
            });
            const savedTransfer=await reviewSavedTransfer();
            if(!owner.writable()){await owner.release();return refused('TRANSFER_REVIEW_LEASE_REQUIRED');}
            return {status:'exclusive_transfer_review_ready',allowLegacy:false,allowRewrite:false,savedTransfer,
                reviewSavedTransfer,reviewActivation,activateReviewed,
                discardSavedTransfer:({review,approval}={})=>withSaved(store=>store.discardReviewedTransfer({storage,review,approval})),
                close:()=>owner.release()};
        }
        const {reviewInitialLegacyTransfer,reviewInitialTransferProgramming}=await import('./legacy-app-source.mjs');
        const {reviewInitialTransferContinuity,reviewInitialTransferAssembly}=await import('./legacy-library-stage.mjs');
        const {reviewInitialTransferSettings}=await import('./legacy-settings.mjs');
        const {reviewInitialContinuousSource}=await import('./legacy-continuous-transfer.mjs');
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
                for(const g of registry.gyms.filter(g=>g.active))for(const m of settings.proposal.requiredMovements){
                    const movement=g.movements.find(x=>x.exerciseId===m.id);
                    for(const v of movement?.variants.filter(v=>v.active)??[]){
                        const stock=g.stocks.find(s=>s.id===v.stockId);
                        if(!legacyStockCompatible(stock,m.loadingConventions)&&!deferredStockCompatible(stock,m.loadingConventions))
                            return {...refused('LEGACY_LOAD_CONVENTION_STOCK_MISMATCH'),detail:{gym:g.id,exerciseId:m.id,
                                equipmentInstanceId:v.id,stockId:v.stockId,conventions:m.loadingConventions}};
                    }
                }
            }
            return result;
        };
        return {status:'exclusive_transfer_review_ready',allowLegacy:false,allowRewrite:false,
            readInventory:()=>run(reviewInitialLegacyTransfer),
            readContinuousSource:request=>run(reviewInitialContinuousSource,request),
            readProgramming:request=>run(reviewInitialTransferProgramming,request),
            readContinuity:request=>run(reviewInitialTransferContinuity,request),
            readSettings:request=>run(reviewInitialTransferSettings,request),
            reviewAssembly:async request=>{
                const result=await checkedAssembly(request);
                if(result.status!=='initial_transfer_assembly_review')return result;
                // Do not expose the complete archive or workspace to the
                // presentation layer; the commit must reconstruct it.
                const summary=activationSummary(result.workspace,result.proposal.selectedPlanId,request.today);
                if(!summary)return refused('TRANSFER_NEXT_WORKOUT_UNRESOLVED');
                return {status:result.status,proposal:result.proposal,approvalFingerprint:result.approvalFingerprint,
                    activationSummary:summary,mayWrite:false,activationBlocked:true};
            },
            saveAssembly:async({request,review,approval,activate}={})=>{
                let store;
                try{
                    if(!owner.writable()||review?.status!=='initial_transfer_assembly_review'||approval?.accepted!==true||approval.fingerprint!==review.approvalFingerprint)
                        return refused('EXACT_INITIAL_TRANSFER_APPROVAL_REQUIRED');
                    // Check before opening IndexedDB; an invalid request
                    // must not even create the replacement database.
                    const fresh=await checkedAssembly(request);
                    if(fresh.status!=='initial_transfer_assembly_review'||fresh.approvalFingerprint!==review.approvalFingerprint)
                        return refused(fresh.reason??'INITIAL_TRANSFER_ASSEMBLY_STALE');
                    const summary=activationSummary(fresh.workspace,fresh.proposal.selectedPlanId,request.today);
                    if(activate!==undefined&&(activate?.accepted!==true||!summary||
                        request.today!==localReviewDate()||
                        await fingerprint(activate.summary)!==await fingerprint(summary)||
                        await fingerprint(review.activationSummary)!==await fingerprint(summary)))
                        return refused('EXACT_COMBINED_UPGRADE_APPROVAL_REQUIRED');
                    if(!owner.writable())return refused('TRANSFER_REVIEW_LEASE_REQUIRED');
                    store=await openBrowserWorkspaceStore({indexedDB,ownership:owner});
                    const result=await store.initializeReviewedTransfer({storage,request:{...request,baseCatalog},review,approval});
                    if(!['initial_transfer_saved','initial_transfer_already_saved'].includes(result.status))return result;
                    if(activate===undefined)return {status:result.status,mayActivate:false};
                    // One explicit approval covers the displayed candidate
                    // and activation summary. The durable saved receipt and
                    // separate fence review still own the writes.
                    store.close();store=undefined;
                    await owner.release();
                    let saved;
                    try{
                        saved=await openExclusiveTransferReview({storage,indexedDB,locks,baseCatalog});
                        if(saved.status!=='exclusive_transfer_review_ready'||saved.savedTransfer?.status!=='saved_initial_transfer_review'||
                            saved.savedTransfer.proposal.assemblyApprovalFingerprint!==fresh.approvalFingerprint||
                            !saved.savedTransfer.proposal.sourceMatches||request.today!==localReviewDate())
                            return {status:result.status,mayActivate:false,activationDeferredReason:'SAVED_UPGRADE_REVIEW_CHANGED'};
                        const intent={savedReviewFingerprint:saved.savedTransfer.reviewFingerprint,today:request.today};
                        const activation=await saved.reviewActivation(intent);
                        if(activation.status!=='initial_transfer_activation_review')return {status:result.status,mayActivate:false,activationDeferredReason:activation.reason};
                        const a=activation.proposal;
                        if(a.planCount!==fresh.proposal.planCount||a.archivedHistoryCount!==fresh.proposal.archivedHistoryCount||
                            await fingerprint({selectedPlan:a.selectedPlan,nextWorkout:a.nextWorkout,hasGymRegistry:a.hasGymRegistry})!==await fingerprint(summary)||
                            request.today!==localReviewDate())
                            return {status:result.status,mayActivate:false,activationDeferredReason:'ACTIVATION_SUMMARY_CHANGED'};
                        const done=await saved.activateReviewed({request:intent,review:activation,
                            approval:{accepted:true,fingerprint:activation.approvalFingerprint}});
                        return done.status==='initial_transfer_activated'||done.reloadRequired?done:
                            {status:result.status,mayActivate:false,activationDeferredReason:done.reason};
                    }catch{return {status:result.status,mayActivate:false,activationDeferredReason:'ACTIVATION_REQUIRES_RECOVERY'};}
                    finally{await saved?.close?.();}
                }catch(error){return refused(error?.code??'INITIAL_TRANSFER_PERSISTENCE_RESULT_UNKNOWN');}
                finally{store?.close();}
            },
            close:()=>owner.release()};
    }catch(error){
        await owner?.release();
        return refused(error?.code??error?.message??'TRANSFER_REVIEW_STARTUP_FAILED');
    }
}

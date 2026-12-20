import {ENGINE_AUTHORITY_FENCE_KEY} from '../modules/app-storage-ownership.js';
import {fingerprint,validateWorkspace} from './plan-operations.mjs';
import {verifyLibraryMaterialization,verifyInitialTransferAssemblyReceipt} from './legacy-library-stage.mjs';
import {legacyAdvancedContext} from './legacy-advanced-progression.mjs';
import {validContinuous} from './continuous-policy.mjs';
import {planWeekHistory} from './continuous-history.mjs';
import {resolveExactCatalogRevision} from './catalog-revision.mjs';

const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const hex=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const fail=(reason,detail=null)=>({status:'engine_authority_unresolved',reason,detail,allowLegacy:false,allowRewrite:false});
const owned=o=>typeof o?.require==='function'&&typeof o?.writable==='function'&&o.writable();
const rawSource=s=>({store:s.getItem('wpb:v1'),live:s.getItem('wpb:live')});
function readFence(storage){
    const raw=storage.getItem(ENGINE_AUTHORITY_FENCE_KEY);
    if(raw===null)return null;
    const f=JSON.parse(raw);
    if(f?.schemaVersion!==1||f.owner!=='rewrite'||!key(f.operationId)||
        !hex(f.materializationFingerprint)||!hex(f.sourceFingerprint)||!hex(f.approvalFingerprint))
        throw Error('ENGINE_AUTHORITY_FENCE_INVALID');
    return f;
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const emptySource={store:null,live:null};
// A new installation has no migration provenance. Its receipt is bound to
// an exact empty genesis and never authorizes replacing an existing workspace.
export async function createFreshAuthorityGenesis(operationId){
    if(!key(operationId))throw Error('FRESH_OPERATION_ID_REQUIRED');
    const sourceFingerprint=await fingerprint(emptySource);
    const materializationFingerprint=await fingerprint({kind:'fresh',schemaVersion:1,operationId});
    const approvalFingerprint=await fingerprint({kind:'fresh',operationId,sourceFingerprint,materializationFingerprint});
    const payload={schemaVersion:1,owner:'rewrite',kind:'fresh',operationId,approvalFingerprint,
        sourceFingerprint,materializationFingerprint,activatedAtRevision:0};
    return {revision:0,plans:[],history:[],activeWorkout:null,
        engineAuthority:{...payload,integrityFingerprint:await fingerprint(payload)}};
}
export async function verifyFreshAuthorityGenesis(workspace){
    if(workspace?.engineAuthority?.kind!=='fresh')return false;
    try{return await fingerprint(workspace)===await fingerprint(await createFreshAuthorityGenesis(workspace.engineAuthority.operationId));}
    catch{return false;}
}
export async function freshAuthorityFence(workspace){
    if(!await verifyFreshAuthorityGenesis(workspace))throw Error('FRESH_GENESIS_INVALID');
    return markerFor(workspace.engineAuthority);
}

// A rehearsal can retain an advanced prescription before the dedicated
// issuer exists. Inspect the immutable staged candidate as well as live
// plans: deletion or Optimize cannot manufacture authority for it.
const hasPendingAdvanced=w=>[...(w?.plans??[]),...(w?.legacyLibraryStage?.batch?.results??[]).map(r=>r.candidate?.plan).filter(Boolean)]
    .some(p=>p.weeks.some(week=>week.sessions.some(s=>s.exercises.some(e=>e.prescription?.legacyAdvancedProgression!==undefined||e.prescription?.legacyRepRangeException!==undefined))));

// The capability is derived from immutable source prescriptions, not
// rehearsed actuals, a caller's boolean or a fabricated training max.
// Every advanced occurrence must be handled by the dedicated issuer.
// Keep the source-bound serial membership in the advanced capability proof.
// Alternating groups still have a separate issuance policy and cannot pass.
function advancedPairContext(session,slotId){
    const groups=(session.executionGroups??[]).filter(g=>g.optionIds.includes(slotId));
    if(!groups.length)return {valid:true};
    const g=groups[0],i=session.exercises.findIndex(e=>e.slotId===g.optionIds[0]);
    if(groups.length!==1||g.kind!=='ordered_sequence'||g.optionIds.length!==2||
        g.schedule!==null||i<0||session.exercises[i+1]?.slotId!==g.optionIds[1])return {valid:false};
    return {valid:true,pair:{id:g.id,kind:g.kind,optionIds:[...g.optionIds]}};
}
async function advancedSourceCapability(workspace,{checkInitial=false}={}){
    const stage=workspace?.legacyLibraryStage,materialization=workspace?.legacyLibraryMaterialization;
    if(!stage||!materialization||!Array.isArray(stage.batch?.results))return null;
    const occurrences=[];
    for(const record of stage.batch.results){
        const plan=record.candidate?.plan;
        if(!plan)continue;
        for(const week of plan.weeks)for(const session of week.sessions)for(const exercise of session.exercises){
            if(exercise.prescription?.legacyAdvancedProgression===undefined&&exercise.prescription?.legacyRepRangeException===undefined)continue;
            const context=legacyAdvancedContext(week,exercise),group=advancedPairContext(session,exercise.slotId);
            if(record.status!=='suffix_reviewed'||record.continuousRehearsal||!context||context.phase==='recovery'||!group.valid)return null;
            occurrences.push({planId:record.newPlanId,weekId:week.id,dayId:session.dayId,slotId:exercise.slotId,
                exerciseId:exercise.exerciseId,context,...(group.pair?{pair:group.pair}:{}),candidateFingerprint:record.candidateFingerprint});
        }
    }
    if(!occurrences.length)return null;
    const identity=r=>JSON.stringify([r.planId,r.weekId,r.dayId,r.slotId]);
    if(new Set(occurrences.map(identity)).size!==occurrences.length)return null;
    {
        const live=[];
        for(const plan of workspace.plans)for(const week of plan.weeks)for(const session of week.sessions)for(const exercise of session.exercises){
            if(exercise.prescription?.legacyAdvancedProgression===undefined&&exercise.prescription?.legacyRepRangeException===undefined)continue;
            const context=legacyAdvancedContext(week,exercise),group=advancedPairContext(session,exercise.slotId);
            if(!context||!group.valid)return null;
            live.push({planId:plan.id,weekId:week.id,dayId:session.dayId,slotId:exercise.slotId,exerciseId:exercise.exerciseId,context,...(group.pair?{pair:group.pair}:{})});
        }
        if((checkInitial&&live.length!==occurrences.length)||new Set(live.map(identity)).size!==live.length||live.some(row=>{
            const archived=occurrences.find(x=>identity(x)===identity(row));
            if(!archived)return true;
            const {candidateFingerprint:unused,...expected}=archived;
            return !same(expected,row);
        }))return null;
    }
    return {schemaVersion:1,issuer:'legacy-advanced-issuance-v1',stageFingerprint:stage.integrityFingerprint,
        materializationFingerprint:materialization.integrityFingerprint,occurrences:occurrences.length,
        occurrenceFingerprint:await fingerprint(occurrences),requiresExplicitWorkoutStartReview:true,
        archivedActualsAuthorizeLoad:false};
}
export async function reviewAdvancedSourceAuthorityCapability(workspace){
    try{
        if(!workspace?.initialTransferAssembly||workspace.engineAuthority!==undefined||workspace.activeWorkout||
            (workspace.finishedWorkouts??[]).length||(workspace.coachingReceipts??[]).length||
            workspace.revision!==workspace.legacyLibraryMaterialization?.materializedAtRevision||
            !await verifyInitialTransferAssemblyReceipt(workspace))return fail('EXACT_UNTRAINED_INITIAL_ASSEMBLY_REQUIRED');
        const capability=await advancedSourceCapability(workspace,{checkInitial:true});
        if(!capability)return fail('LEGACY_ADVANCED_PROGRESSION_ISSUER_REQUIRED');
        return {status:'advanced_source_authority_capability_review',capability,
            capabilityFingerprint:await fingerprint(capability),mayAutoApply:false};
    }catch{return fail('LEGACY_ADVANCED_PROGRESSION_ISSUER_REQUIRED');}
}
const hasPendingContinuous=w=>(w?.legacyLibraryStage?.batch?.results??[]).some(r=>r.continuousRehearsal===true)||
    (w?.plans??[]).some(p=>p.legacyContinuousRehearsal!==undefined);

// Exact Guided recovery and reviewed queued Auto Coach sources qualify
// independently. Unsupported sources and load owners remain fenced.
// Immutable activationBlocked flags describe archive provenance, not authority.
async function continuousSourceCapability(workspace,{checkInitial=false}={}){
    const stage=workspace?.legacyLibraryStage,m=workspace?.legacyLibraryMaterialization;
    if(!stage||!m||!workspace.initialTransferAssembly)return null;
    const records=stage.batch.results.filter(r=>r.continuousRehearsal===true),sources=[];
    if(!records.length)return null;
    const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
    let catalogFingerprint=null;
    for(const r of records){
        const q=r.candidate,p=q?.plan,b=q?.renewalConstraintReview,weeks=p?.weeks;
        const queued=q?.mode==='auto_coach',queue=q?.queuedRenewalReview;
        const productive=weeks?.findLast(w=>!['recovery','peak'].includes(w.phase));
        // Migrated source review and renewal retain the exact original full
        // catalog. A known append-only revision is compatible only when the
        // complete archived fingerprint resolves; never accept an arbitrary
        // subset or a changed definition. All sources share one catalog.
        if(!await resolveExactCatalogRevision(catalog,b?.catalogFingerprint,fingerprint)||
            (catalogFingerprint!==null&&catalogFingerprint!==b.catalogFingerprint))return null;
        catalogFingerprint=b.catalogFingerprint;
        if(r.status!=='suffix_reviewed'||r.continuousRequest?.acceptInactiveSourceArchive!==true||
            !validContinuous(p?.continuous)||!['endless','auto_coach'].includes(q?.mode)||
            p.continuous.preset!==(queued?'auto_coach':'guided')||
            (!queued&&(!p.continuous.permissions.volume||!p.continuous.permissions.phase||
                q.queuedPreferences!==null||q.queuedPreferenceReview?.status!=='no_queued_preferences'))||
            !Array.isArray(weeks)||weeks.length<2||weeks.some(w=>w.status!=='planned'||w.audit?.status!=='pass'||
                w.sessions.some(s=>s.exercises.some(e=>e.prescription?.legacyAdvancedProgression||
                    e.prescription?.legacyRepRangeException||e.prescription?.percentageProtocol||e.prescription?.legacyPercentageReference)))||
            (!queued&&(weeks.at(-1).phase!=='recovery'||weeks.at(-2).phase==='recovery'||productive?.id!==weeks.at(-2).id))||
            !productive||b?.status!=='renewal_baseline_review'||b.productiveWeekId!==productive.id||
            b.catalogFingerprint!==catalogFingerprint||b.sourceWeekFingerprint!==await fingerprint(productive))
            return null;
        if(queued&&(
            q.boundary?.kind!=='auto_coach_round'||!Number.isSafeInteger(q.boundary.round)||q.boundary.round<1||
            (!q.unchangedRenewal&&(q.queuedPreferenceReview?.status!=='source_queue_validated'||!q.queuedPreferences))||
            (q.unchangedRenewal&&(q.queuedPreferences!==null||q.queuedPreferenceReview?.status!=='no_queued_preferences'||
                q.unchangedRenewal.requestFingerprint!==queue?.sourceRequestFingerprint))||
            queue?.status!=='queued_renewal_review'||queue.effectiveBoundary!=='next_round_only'||
            queue.mayApply!==false||queue.completedBoundaryVerified!==false||
            queue.catalogFingerprint!==catalogFingerprint||!same(queue.configuration,p.continuous)||
            await fingerprint(q.unchangedRenewal?.settings??q.queuedPreferences)!==queue.sourceQueueFingerprint||
            (q.unchangedRenewal?.sourceFingerprint??q.queuedPreferenceReview.sourceQueueFingerprint)!==queue.sourceQueueFingerprint||
            !same(queue.choices,r.continuousRequest.queuedRenewalChoices)||
            !Array.isArray(queue.preview?.weeks)||!queue.preview.weeks.length||
            queue.preview.weeks.some(w=>w.audit?.status!=='pass')))return null;
        const marker={schemaVersion:1,sourceId:r.sourceId,sourceFingerprint:r.sourceFingerprint,
            candidateFingerprint:r.candidateFingerprint,rawFingerprint:stage.inventory.rawFingerprint,activationBlocked:true};
        const live=workspace.plans.find(x=>x.id===r.newPlanId);
        if(!live&&checkInitial)return null;
        if(live){
            if(!same(live.legacyContinuousRehearsal,marker)||!validContinuous(live.continuous)||live.continuous.preset!==p.continuous.preset)return null;
            const history=planWeekHistory(live);
            if(history.length<weeks.length||weeks.some((w,i)=>history[i]?.id!==w.id))return null;
            if(checkInitial&&(!same(live.continuous,p.continuous)||!same(live.preferences,p.preferences)||
                !same(history,weeks)||live.calendar?.mode!=='flexible'||live.legacyQueuedRenewal!==undefined))return null;
            if(queued&&live.legacyQueuedRenewal!==undefined){
                const consumed=live.legacyQueuedRenewal;
                if(consumed.schemaVersion!==1||consumed.sourceRound!==q.boundary.round||
                    consumed.sourceQueueFingerprint!==queue.sourceQueueFingerprint||consumed.candidateFingerprint!==r.candidateFingerprint||
                    consumed.activationBlocked!==true||![consumed.boundaryFingerprint,consumed.executableFingerprint,consumed.preferenceFingerprint,consumed.doseLossFingerprint].every(hex)||
                    !Array.isArray(consumed.appendedWeekIds)||consumed.appendedWeekIds.length!==queue.preview.weeks.length||
                    consumed.appendedWeekIds.some((id,i)=>history[weeks.length+i]?.id!==id))return null;
            }
        }
        sources.push({planId:r.newPlanId,sourceId:r.sourceId,candidateFingerprint:r.candidateFingerprint,
            productiveWeekId:b.productiveWeekId,sourceWeekFingerprint:b.sourceWeekFingerprint,
            ...(queued?{sourceRound:q.boundary.round,sourceQueueFingerprint:queue.sourceQueueFingerprint,
                sourceRequestFingerprint:queue.sourceRequestFingerprint,queuedPreviewFingerprint:await fingerprint(queue.preview),
                queuedTranslationFingerprint:await fingerprint(queue.choices)}:{recoveryWeekId:weeks.at(-1).id}),
            configurationFingerprint:await fingerprint(p.continuous)});
    }
    if(workspace.plans.some(p=>p.legacyContinuousRehearsal&&!sources.some(s=>s.planId===p.id)))return null;
    return {schemaVersion:1,renewalPolicy:sources.some(s=>s.sourceQueueFingerprint)?'reviewed-continuous-source-renewal-v2':'guided-endless-source-renewal-v1',stageFingerprint:stage.integrityFingerprint,
        materializationFingerprint:m.integrityFingerprint,catalogFingerprint,sources,
        requiresExplicitRenewalAndWorkoutReview:true,archivedActualsAuthorizeLoad:false};
}
export async function reviewContinuousSourceAuthorityCapability(workspace){
    try{
        if(!workspace?.initialTransferAssembly||workspace.engineAuthority!==undefined||workspace.activeWorkout||
            (workspace.finishedWorkouts??[]).length||(workspace.coachingReceipts??[]).length||
            workspace.revision!==workspace.legacyLibraryMaterialization?.materializedAtRevision||
            !await verifyInitialTransferAssemblyReceipt(workspace))return fail('EXACT_UNTRAINED_INITIAL_ASSEMBLY_REQUIRED');
        const capability=await continuousSourceCapability(workspace,{checkInitial:true});
        if(!capability)return fail('LEGACY_CONTINUOUS_RENEWAL_AUTHORITY_REQUIRED');
        return {status:'continuous_source_authority_capability_review',capability,
            capabilityFingerprint:await fingerprint(capability),mayAutoApply:false};
    }catch{return fail('LEGACY_CONTINUOUS_RENEWAL_AUTHORITY_REQUIRED');}
}

// Verify original migration provenance independently of the local origin
// fence. A portable archive keeps its original migration receipt, but
// never imports the other device's localStorage or authority marker.
async function verifyMigratedAuthority(workspace,a){
        if(!a||a.kind!==undefined)return false;
        if(hasPendingContinuous(workspace)){
            if(!a.continuousCapability||!same(a.continuousCapability,await continuousSourceCapability(workspace)))return false;
        }else if(a.continuousCapability!==undefined)return false;
        if(hasPendingAdvanced(workspace)){
            if(!workspace.initialTransferAssembly||!a.advancedCapability||!same(a.advancedCapability,await advancedSourceCapability(workspace)))return false;
        }else if(a.advancedCapability!==undefined)return false;
        if(!validateWorkspace(workspace)||!await verifyLibraryMaterialization(workspace)||!await verifyInitialTransferAssemblyReceipt(workspace)||
            a.schemaVersion!==1||a.owner!=='rewrite'||!key(a.operationId)||
            !hex(a.approvalFingerprint)||a.materializationFingerprint!==workspace.legacyLibraryMaterialization?.integrityFingerprint||
            a.sourceFingerprint!==workspace.legacyLibraryStage?.inventory.rawFingerprint||
            !Number.isSafeInteger(a.activatedAtRevision)||a.activatedAtRevision<=workspace.legacyLibraryMaterialization.materializedAtRevision||
            a.activatedAtRevision>workspace.revision)return false;
        const {integrityFingerprint,...payload}=a;
        return await fingerprint(payload)===integrityFingerprint;

}

// Authority handoff protocol (not connected to production routing yet).
// Write a durable incumbent fence BEFORE committing rewrite authority.
// Crash between the two steps leaves both engines blocked. An exact
// retry can finish the same transaction; there is no implicit rollback.
export async function verifyBrowserEngineAuthority(workspace){
    try{
        const a=workspace?.engineAuthority;
        if(a===undefined)return true;
        if(a.kind==='fresh'){
            if(!validateWorkspace(workspace))return false;
            const hasArchive=workspace.legacyLibraryMaterialization!==undefined||
                workspace.legacyLibraryStage!==undefined||workspace.initialTransferAssembly!==undefined;
            const genesis=await createFreshAuthorityGenesis(a.operationId);
            if(!same(a,genesis.engineAuthority)||workspace.revision===0&&!await verifyFreshAuthorityGenesis(workspace))return false;
            const adoption=workspace.freshBackupAdoption;
            if(adoption!==undefined){
                const {integrityFingerprint,...evidence}=adoption;
                if(evidence.schemaVersion!==1||!hex(evidence.sourceFingerprint)||!hex(evidence.approvalFingerprint)||
                    !key(evidence.sourceAuthority?.operationId)||evidence.sourceAuthority.operationId===a.operationId||
                    await fingerprint(evidence)!==integrityFingerprint)return false;
                if(evidence.sourceAuthority.kind==='fresh'){
                    if(!same(evidence.sourceAuthority,(await createFreshAuthorityGenesis(evidence.sourceAuthority.operationId)).engineAuthority))return false;
                }else if(!hasArchive||!same(evidence.sourceAuthority,evidence.legacyAuthority))return false;
                if(hasArchive){
                    if(!await verifyMigratedAuthority(workspace,evidence.legacyAuthority))return false;
                }else if(evidence.legacyAuthority!==undefined)return false;
            }else if(hasArchive)return false;
            return true;
        }
        return await verifyMigratedAuthority(workspace,a);
    }catch{return false;}
}
const markerFor=a=>({schemaVersion:1,owner:'rewrite',...(a.kind==='fresh'?{kind:'fresh'}:{}),operationId:a.operationId,
    materializationFingerprint:a.materializationFingerprint,sourceFingerprint:a.sourceFingerprint,
    approvalFingerprint:a.approvalFingerprint});

// Boot must resolve this under the origin lease, before mounting an
// executable training screen. A missing/corrupt receipt, a changed old
// store or an interrupted fence are recovery states, never legacy fallback.
export async function resolveBrowserEngineAuthority(workspace,storage,ownership){
    try{
        if(!owned(ownership))return fail('ENGINE_AUTHORITY_LEASE_REQUIRED');
        ownership.require();
        if(!ownership.writable())return fail('ENGINE_AUTHORITY_LEASE_REQUIRED');
        const fence=readFence(storage),a=workspace?.engineAuthority;
        if(!fence)return a===undefined?{status:'incumbent_authority_ready',allowLegacy:true,allowRewrite:false}:
            fail('ENGINE_AUTHORITY_FENCE_MISSING');
        if(!a)return fail('ENGINE_AUTHORITY_HANDOFF_INCOMPLETE',{operationId:fence.operationId});
        if(!await verifyBrowserEngineAuthority(workspace)||!same(fence,markerFor(a)))
            return fail('ENGINE_AUTHORITY_RECEIPT_MISMATCH');
        if(await fingerprint(rawSource(storage))!==a.sourceFingerprint)
            return fail('ARCHIVED_INCUMBENT_SOURCE_CHANGED');
        if(!owned(ownership))return fail('ENGINE_AUTHORITY_LEASE_REQUIRED');
        return {status:'rewrite_authority_ready',allowLegacy:false,allowRewrite:true,receipt:structuredClone(a)};
    }catch(error){return fail('ENGINE_AUTHORITY_STATE_UNREADABLE',String(error?.message??error));}
}
export async function reviewBrowserEngineHandoff(workspace,storage,ownership,{operationId}={}){
    try{
        if(!owned(ownership)||!key(operationId))return fail('ENGINE_AUTHORITY_LEASE_REQUIRED');
        ownership.require();
        if(!ownership.writable()||workspace?.activeWorkout||workspace?.engineAuthority!==undefined||
            !workspace?.legacyLibraryMaterialization||!await verifyLibraryMaterialization(workspace)||!await verifyInitialTransferAssemblyReceipt(workspace))
            return fail('INACTIVE_MATERIALIZED_LIBRARY_REQUIRED');
        // A rehearsal that already trained on a separate branch of history
        // is not a valid initial production handoff.
        if((workspace.finishedWorkouts??[]).length||(workspace.coachingReceipts??[]).length)
            return fail('REWRITE_HISTORY_ALREADY_STARTED');
        let advancedCapability;
        if(hasPendingAdvanced(workspace)){
            const capability=await reviewAdvancedSourceAuthorityCapability(workspace);
            if(capability.status!=='advanced_source_authority_capability_review')return fail('LEGACY_ADVANCED_PROGRESSION_ISSUER_REQUIRED',capability.reason);
            advancedCapability=capability.capability;
        }
        let continuousCapability;
        if(hasPendingContinuous(workspace)){
            const capability=await reviewContinuousSourceAuthorityCapability(workspace);
            if(capability.status!=='continuous_source_authority_capability_review')return fail('LEGACY_CONTINUOUS_RENEWAL_AUTHORITY_REQUIRED',capability.reason);
            continuousCapability=capability.capability;
        }
        const m=workspace.legacyLibraryMaterialization;
        // Initial handoff must authorize the exact materialized library,
        // not a subsequently edited or restored rehearsal.
        if(workspace.revision!==m.materializedAtRevision)
            return fail('MATERIALIZED_LIBRARY_CHANGED_BEFORE_HANDOFF');
        if(await fingerprint(rawSource(storage))!==m.sourceFingerprint)return fail('ARCHIVED_INCUMBENT_SOURCE_CHANGED');
        const proposal={schemaVersion:1,operationId,workspaceRevision:workspace.revision,
            workspaceFingerprint:await fingerprint(workspace),materializationFingerprint:m.integrityFingerprint,
            sourceFingerprint:m.sourceFingerprint,selectedPlanId:m.selectedPlanId,...(advancedCapability?{advancedCapability}:{}),
            ...(continuousCapability?{continuousCapability}:{})};
        const approvalFingerprint=await fingerprint(proposal),fence=readFence(storage);
        if(fence&&!same(fence,markerFor({...proposal,approvalFingerprint})))return fail('DIFFERENT_ENGINE_HANDOFF_PENDING');
        return {status:'engine_handoff_review',proposal,approvalFingerprint,mayAutoApply:false};
    }catch(error){return fail('ENGINE_HANDOFF_REVIEW_FAILED',String(error?.message??error));}
}
// Reconstruct the original exact approval after a crash. The existing
// marker supplies the operation identity; the normal review verifies the
// current workspace and source against its approval fingerprint.
// This is read-only and cannot initiate a new transfer.
export async function reviewPendingBrowserEngineHandoff(workspace,storage,ownership){
    try{
        if(!owned(ownership))return fail('ENGINE_AUTHORITY_LEASE_REQUIRED');
        ownership.require();
        if(!ownership.writable())return fail('ENGINE_AUTHORITY_LEASE_REQUIRED');
        const fence=readFence(storage);
        if(!fence)return fail('ENGINE_AUTHORITY_FENCE_MISSING');
        if(workspace?.engineAuthority!==undefined)return fail('ENGINE_AUTHORITY_ALREADY_ASSIGNED');
        const review=await reviewBrowserEngineHandoff(workspace,storage,ownership,{operationId:fence.operationId});
        if(review.status!=='engine_handoff_review')return review;
        if(!same(fence,markerFor({...review.proposal,approvalFingerprint:review.approvalFingerprint}))||
            !same(fence,readFence(storage))||!owned(ownership))
            return fail('ENGINE_HANDOFF_REVIEW_STALE');
        return review;
    }catch(error){return fail('ENGINE_HANDOFF_REVIEW_FAILED',String(error?.message??error));}
}
export async function commitBrowserEngineHandoff(store,storage,ownership,{operationId,review,approval}={}){
    try{
        if(!owned(ownership)||typeof storage?.setItem!=='function'||typeof store?.compareAndSwap!=='function'||
            review?.status!=='engine_handoff_review'||operationId!==review.proposal?.operationId||
            approval?.accepted!==true||approval.fingerprint!==review.approvalFingerprint||
            await fingerprint(review.proposal)!==review.approvalFingerprint)
            return fail('EXACT_ENGINE_HANDOFF_APPROVAL_REQUIRED');
        ownership.require();
        const current=await store.read();
        if(current.engineAuthority){
            const resolved=await resolveBrowserEngineAuthority(current,storage,ownership);
            return resolved.status==='rewrite_authority_ready'&&current.engineAuthority.operationId===operationId&&
                current.engineAuthority.approvalFingerprint===review.approvalFingerprint?
                {...resolved,status:'engine_handoff_already_applied'}:fail('ENGINE_AUTHORITY_ALREADY_ASSIGNED');
        }
        const fresh=await reviewBrowserEngineHandoff(current,storage,ownership,{operationId});
        if(fresh.status!=='engine_handoff_review'||fresh.approvalFingerprint!==review.approvalFingerprint)
            return fail('ENGINE_HANDOFF_REVIEW_STALE',fresh.reason??null);
        const p=fresh.proposal,payload={schemaVersion:1,owner:'rewrite',operationId,
            approvalFingerprint:fresh.approvalFingerprint,sourceFingerprint:p.sourceFingerprint,
            materializationFingerprint:p.materializationFingerprint,activatedAtRevision:current.revision+1,
            ...(p.advancedCapability?{advancedCapability:structuredClone(p.advancedCapability)}:{}),
            ...(p.continuousCapability?{continuousCapability:structuredClone(p.continuousCapability)}:{})};
        const next={...structuredClone(current),revision:current.revision+1,
            engineAuthority:{...payload,integrityFingerprint:await fingerprint(payload)}};
        if(!await verifyBrowserEngineAuthority(next))return fail('ENGINE_HANDOFF_SOURCE_CHANGED');
        const sourceAtCommit=rawSource(storage);
        if(await fingerprint(sourceAtCommit)!==p.sourceFingerprint||!same(rawSource(storage),sourceAtCommit))
            return fail('ENGINE_HANDOFF_SOURCE_CHANGED');
        const marker=markerFor(payload),existing=readFence(storage);
        if(existing&&!same(existing,marker))return fail('DIFFERENT_ENGINE_HANDOFF_PENDING');
        // Hashing is asynchronous; the exclusive lease may have been lost
        // during it. Recheck immediately before the first irreversible write.
        if(!owned(ownership))return fail('ENGINE_AUTHORITY_LEASE_REQUIRED');
        if(!existing)storage.setItem(ENGINE_AUTHORITY_FENCE_KEY,JSON.stringify(marker));
        if(!same(readFence(storage),marker)||!owned(ownership))return fail('ENGINE_AUTHORITY_FENCE_NOT_DURABLE');
        const swapped=await store.compareAndSwap({revision:current.revision,fingerprint:p.workspaceFingerprint},next);
        const resolved=await resolveBrowserEngineAuthority(await store.read(),storage,ownership);
        if(resolved.status==='rewrite_authority_ready'&&resolved.receipt.operationId===operationId&&
            resolved.receipt.approvalFingerprint===review.approvalFingerprint)
            return {...resolved,status:swapped===true?'engine_handoff_committed':'engine_handoff_already_applied'};
        return fail('ENGINE_AUTHORITY_HANDOFF_INCOMPLETE',resolved.reason??null);
    }catch(error){return fail('ENGINE_HANDOFF_RESULT_UNKNOWN',String(error?.message??error));}
}

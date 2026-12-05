import {fingerprint,validateWorkspace} from './plan-operations.mjs';
import {reviewCompletedLegacyCycleArchive,reviewLegacyLibraryCandidates,reviewLegacyLibraryInventory,verifyLegacyLibraryInventory} from './legacy-app-source.mjs';
const fail=(reason,detail=null)=>({status:'library_stage_unresolved',reason,detail});
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const rawOf=storage=>({store:storage.getItem('wpb:v1'),live:storage.getItem('wpb:live')});
const ownerReady=o=>typeof o?.require==='function'&&typeof o?.writable==='function'&&o.writable();
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const validBase=w=>validateWorkspace(w)&&!w.activeWorkout&&w.plans.length===0;

// A durable migration checkpoint is only a read-only archive plus reviewed
// candidates. It does not activate a plan, populate performance receipts,
// replace history, or give the legacy engine continuing write authority.
// Keep original bytes once, and bind every reviewed suffix to the inventory.
export async function verifyLibraryStageArchive(w){
    try{
        const a=w?.legacyLibraryStage;
        if(a===undefined)return true;
        if(!a||!key(a.operationId)||!a.archive||typeof a.archive.store!=='string'||
            !(a.archive.live===null||typeof a.archive.live==='string')||
            !a.inventory||!a.batch||a.activationBlocked!==true||
            a.schemaVersion!==1||!Number.isSafeInteger(a.stagedAtRevision)||a.stagedAtRevision<1||
            a.stagedAtRevision>w.revision)return false;
        const {integrityFingerprint,...payload}=a;
        if(await fingerprint(payload)!==integrityFingerprint||
            await fingerprint(a.archive)!==a.inventory.rawFingerprint||
            await fingerprint(a.inventory)!==a.batch.inventoryFingerprint||
            a.batch.rawFingerprint!==a.inventory.rawFingerprint||
            a.batch.activationBlocked!==true||a.inventory.activationBlocked!==true||
            a.batch.mayWrite!==false||a.inventory.mayWrite!==false||
            a.batch.unresolvedSources!==0||a.inventory.blockers.length||
            !Array.isArray(a.batch.results)||!Array.isArray(a.inventory.sources)||
            a.batch.results.length!==a.inventory.sources.length||
            a.batch.reviewedSources!==a.inventory.sources.length||
            !equal(a.batch.inventoryBlockers,a.inventory.blockers))return false;
        // Rebuild the inventory from the archived original bytes. Hashes
        // alone only prove internal consistency: a self-consistent edited
        // archive manifest could otherwise omit a saved program or history.
        // This adapter is read-only and never touches the live legacy store.
        const archiveStorage={getItem:key=>key==='wpb:v1'?a.archive.store:
            key==='wpb:live'?a.archive.live:null};
        const archiveInventory=await reviewLegacyLibraryInventory(archiveStorage,
            {ownership:{require(){},writable:()=>true}});
        if(archiveInventory.status!=='legacy_library_inventory_ready'||
            archiveInventory.inventoryFingerprint!==a.batch.inventoryFingerprint||
            !equal(archiveInventory.packet,a.inventory))return false;
        const seen=new Set(),ids=new Set();
        for(const r of a.batch.results){
            const identity=JSON.stringify([r.kind,r.sourceId]);
            if(seen.has(identity)||!a.inventory.sources.some(s=>s.kind===r.kind&&s.id===r.sourceId&&!s.issues.length))return false;
            if(r.status==='completed_cycle_archived'){
                if(r.kind!=='cycle'||r.newPlanId!==undefined||r.candidate!==undefined)return false;
                const reviewed=await reviewCompletedLegacyCycleArchive(archiveStorage,a.inventory,r.sourceId);
                if(reviewed.status!=='completed_cycle_archive_review'||
                    reviewed.evidenceFingerprint!==r.evidenceFingerprint||!equal(reviewed.evidence,r.evidence))return false;
                seen.add(identity);continue;
            }
            if(ids.has(r.newPlanId)||!key(r.newPlanId)||r.status!=='suffix_reviewed'||r.candidate?.activationBlocked!==true||
                r.candidate?.plan?.id!==r.newPlanId||r.candidate?.sourceId!==r.sourceId||
                await fingerprint(r.candidate)!==r.candidateFingerprint||
                !validateWorkspace({revision:0,plans:[r.candidate.plan]}))return false;
            seen.add(identity);ids.add(r.newPlanId);
        }
        return true;
    }catch{return false;}
}
export async function reviewLibraryStage(workspace,storage,{ownership,inventory,baseCatalog,requests}={}){
    try{
        if(!validBase(workspace)||workspace.legacyLibraryStage!==undefined)return fail('EMPTY_INACTIVE_UNSTAGED_PLAN_LIBRARY_REQUIRED');
        if(!ownerReady(ownership))return fail('LEGACY_LIBRARY_OWNERSHIP_REQUIRED');
        ownership.require();
        const batch=await reviewLegacyLibraryCandidates(storage,{ownership,inventory,baseCatalog,requests});
        if(batch.status!=='legacy_library_candidates_reviewed')return batch;
        if(batch.packet.unresolvedSources||batch.packet.inventoryBlockers.length)
            return fail('COMPLETE_RESOLVED_LIBRARY_REQUIRED',{unresolvedSources:batch.packet.unresolvedSources,blockers:batch.packet.inventoryBlockers});
        const archive=rawOf(storage);
        if(await fingerprint(archive)!==inventory.packet.rawFingerprint||!ownerReady(ownership))
            return fail('LEGACY_LIBRARY_INVENTORY_STALE');
        const proposal={schemaVersion:1,workspaceRevision:workspace.revision,workspaceFingerprint:await fingerprint(workspace),
            inventory:structuredClone(inventory.packet),batch:structuredClone(batch.packet),activationBlocked:true};
        return {status:'library_stage_review',proposal,approvalFingerprint:await fingerprint(proposal),mayAutoApply:false};
    }catch(error){return fail('LIBRARY_STAGE_REVIEW_FAILED',String(error?.message??error));}
}
export async function commitLibraryStage(store,storage,{ownership,inventory,baseCatalog,requests,review,approval,operationId}={}){
    try{
        if(typeof store?.read!=='function'||typeof store?.compareAndSwap!=='function'||!key(operationId)||
            !ownerReady(ownership)||review?.status!=='library_stage_review'||approval?.accepted!==true||
            approval.fingerprint!==review.approvalFingerprint||await fingerprint(review.proposal)!==review.approvalFingerprint)
            return fail('EXACT_LIBRARY_STAGE_APPROVAL_REQUIRED');
        ownership.require();
        const current=await store.read(),prior=current.legacyLibraryStage;
        if(prior!==undefined){
            if(prior.operationId===operationId&&prior.approvalFingerprint===review.approvalFingerprint&&
                await verifyLibraryStageArchive(current))return {status:'library_stage_already_applied',workspace:current};
            return fail('LIBRARY_STAGE_ALREADY_EXISTS');
        }
        const fresh=await reviewLibraryStage(current,storage,{ownership,inventory,baseCatalog,requests});
        if(fresh.status!=='library_stage_review'||fresh.approvalFingerprint!==review.approvalFingerprint)
            return fail('LIBRARY_STAGE_REVIEW_STALE',fresh);
        const archive=rawOf(storage),payload={schemaVersion:1,operationId,approvalFingerprint:review.approvalFingerprint,
            archive,inventory:fresh.proposal.inventory,batch:fresh.proposal.batch,
            stagedAtRevision:current.revision+1,activationBlocked:true};
        const next={...structuredClone(current),revision:current.revision+1,
            legacyLibraryStage:{...payload,integrityFingerprint:await fingerprint(payload)}};
        if(!await verifyLibraryStageArchive(next))return fail('LIBRARY_STAGE_ARCHIVE_INVALID');
        const source=await verifyLegacyLibraryInventory(storage,inventory,{ownership});
        if(source.status!=='legacy_library_inventory_verified'||!ownerReady(ownership)||!equal(archive,rawOf(storage)))
            return fail('LEGACY_LIBRARY_INVENTORY_STALE');
        const swapped=await store.compareAndSwap({revision:current.revision,fingerprint:fresh.proposal.workspaceFingerprint},next);
        if(swapped!==true){
            const latest=await store.read(),a=latest.legacyLibraryStage;
            if(a?.operationId===operationId&&a.approvalFingerprint===review.approvalFingerprint&&await verifyLibraryStageArchive(latest))
                return {status:'library_stage_already_applied',workspace:latest};
            return fail('CONCURRENT_LIBRARY_STAGE_CHANGE');
        }
        return {status:'library_stage_committed',workspace:next};
    }catch(error){return fail('LIBRARY_STAGE_PERSISTENCE_RESULT_UNKNOWN',String(error?.message??error));}
}

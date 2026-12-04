import {fingerprint} from './plan-operations.mjs';
import {verifyLegacySettings,reviewLegacyGymStock} from './legacy-settings.mjs';
import {reviewGymRegistryUpdate,applyGymRegistryUpdate} from './gym-registry.mjs';
import {resolveLoadInventory} from './load-inventory.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
const canonicalIds=new Set(EXERCISES.map(e=>e.id));

const fail=(reason,detail=null)=>({status:'captured_gym_import_unresolved',reason,detail});
const owned=o=>typeof o?.require==='function'&&typeof o?.writable==='function'&&o.writable();
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const eq=async(a,b)=>await fingerprint(a)===await fingerprint(b);
const unique=a=>new Set(a).size===a.length;
const clone=v=>structuredClone(v);
const scope=(...parts)=>JSON.stringify(parts);
// The source review converts only known physical stock. All unconfigured
// movement mappings and missing loading parameters must be provided and
// explicitly reviewed; no inference from similarly named exercises.
async function checkCandidate(source,target,mappings,resolutions){
    if(!Array.isArray(target)||target.length!==source.gyms.length||
        !Array.isArray(mappings)||!Array.isArray(resolutions))
        return fail('EXACT_LEGACY_GYM_MAPPING_REQUIRED');
    if(!unique(mappings.map(m=>scope(m.gymId,m.legacyExerciseId)))||
        !unique(mappings.map(m=>scope(m.gymId,m.exerciseId)))||
        !unique(resolutions.map(r=>scope(r.gymId,r.kind,r.id))))
        return fail('AMBIGUOUS_GYM_MIGRATION_MAPPING');
    const consumedMappings=new Set(),consumedResolutions=new Set();
    for(const old of source.gyms){
        const gym=target.find(g=>g.id===old.gymId);
        if(!gym||gym.label!==old.label||gym.active!==true||
            !await eq([...gym.equipment].sort(),[...old.equipment].sort()))
            return fail('LEGACY_GYM_IDENTITY_OR_EQUIPMENT_CHANGED',old.gymId);
        for(const s of old.stocks){
            const found=gym.stocks.find(x=>x.id===s.id);
            if(!found||!await eq(found.inventory,s.inventory))
                return fail('EXPLICIT_LEGACY_STOCK_CHANGED',{gymId:old.gymId,stockId:s.id});
        }
        for(const m of old.machineVariants){
            const id=scope(old.gymId,m.exerciseId);
            const binding=mappings.find(x=>x.gymId===old.gymId&&x.legacyExerciseId===m.exerciseId);
            if(!binding||!key(binding.exerciseId)||!canonicalIds.has(binding.exerciseId))return fail('LEGACY_CANONICAL_MOVEMENT_MAPPING_REQUIRED',id);
            consumedMappings.add(id);
            const next=gym.movements.find(x=>x.exerciseId===binding.exerciseId);
            if(!next||next.defaultId!==m.defaultId||
                (next.legacyHistoryMachineId??null)!==m.legacyHistoryMachineId||
                next.variants.length!==m.instances.length)
                return fail('LEGACY_MACHINE_DEFAULT_OR_SCOPE_CHANGED',id);
            for(const oldVariant of m.instances){
                const v=next.variants.find(x=>x.id===oldVariant.id);
                if(!v||v.label!==oldVariant.label||v.active!==(oldVariant.active!==false))
                    return fail('LEGACY_MACHINE_IDENTITY_CHANGED',scope(id,oldVariant.id));
                const inventory=gym.stocks.find(s=>s.id===v.stockId)?.inventory,l=oldVariant.loading;
                if(l&&((l.unit!==undefined&&inventory?.unit!==l.unit)||
                    ['minimum','maximum','increment'].some(k=>l[k]!==undefined&&inventory?.[k]!==l[k])))
                    return fail('LEGACY_MACHINE_LOADING_OVERRIDE_CHANGED',scope(id,oldVariant.id));
            }
        }
        for(const issue of old.issues){
            const id=scope(old.gymId,issue.kind,issue.id);
            const decision=resolutions.find(x=>x.gymId===old.gymId&&x.kind===issue.kind&&x.id===issue.id);
            const s=gym.stocks.find(x=>x.id===decision?.stockId);
            if(!decision||!s||typeof decision.note!=='string'||!decision.note.trim()||decision.note.length>1000)
                return fail('UNRESOLVED_LEGACY_STOCK_REVIEW',id);
            const inv=s.inventory;
            if(issue.kind==='limit'){
                const resolved=resolveLoadInventory(inv);
                if(typeof issue.value!=='number'||!Number.isFinite(issue.value)||issue.value<0||
                    resolved.status!=='inventory_ready'||resolved.unit!==issue.unit||
                    resolved.loads.at(-1)>issue.value*100+1e-7)
                    return fail('LEGACY_LOAD_LIMIT_NOT_PRESERVED',id);
            }else if(issue.kind==='bar'){
                const saved=old.source.barWeights?.[issue.id],unit=old.source.barWeights?.unit;
                if(inv.kind!==issue.id||(saved!==undefined&&(inv.barWeight!==saved||inv.unit!==unit)))
                    return fail('LEGACY_BAR_WEIGHT_NOT_PRESERVED',id);
                const pairs=old.source.platePairs?.[inv.unit];
                if(pairs&&Object.entries(pairs).some(([weight,count])=>
                    !inv.platePairs.some(p=>p.weight===Number(weight)&&p.pairs===count)))
                    return fail('LEGACY_PLATE_COUNTS_NOT_PRESERVED',id);
            }else return fail('INVALID_LEGACY_RACK_REQUIRES_SOURCE_REPAIR',id);
            consumedResolutions.add(id);
        }
    }
    if(consumedMappings.size!==mappings.length||consumedResolutions.size!==resolutions.length)
        return fail('UNMATCHED_LEGACY_GYM_DECISION');
    return {status:'legacy_gym_candidate_ready'};
}
export async function reviewCapturedLegacyGyms(workspace,storage,ownership,capture,request){
    try{
        if(!owned(ownership))return fail('LEGACY_SOURCE_OWNERSHIP_REQUIRED');
        ownership.require();
        if(workspace?.gymRegistry!==undefined||workspace?.legacyGymImport!==undefined)
            return fail('INITIAL_GYM_REGISTRY_REQUIRED');
        const verified=await verifyLegacySettings(storage,capture);
        if(verified.status!=='legacy_settings_verified')return verified;
        const source=await reviewLegacyGymStock(capture);
        if(source.status!=='legacy_gym_stock_review')return source;
        if(!source.gyms.length)return fail('NO_LEGACY_GYMS');
        if(source.defaultGymId!==null&&request?.defaultGymId!==source.defaultGymId)
            return fail('LEGACY_ACTIVE_GYM_CHANGED');
        const candidate=await checkCandidate(source,request.gyms,request.mappings,request.resolutions);
        if(candidate.status!=='legacy_gym_candidate_ready')return candidate;
        const innerRequest={operationId:request.operationId,expectedWorkspaceRevision:request.expectedWorkspaceRevision,
            expectedRegistryRevision:0,gyms:clone(request.gyms),defaultGymId:request.defaultGymId};
        const inner=await reviewGymRegistryUpdate(workspace,innerRequest);
        if(inner.status!=='gym_registry_review')return inner;
        const proposal={policyVersion:'captured-legacy-gym-v1',captureFingerprint:capture.approvalFingerprint,
            sourceFingerprint:verified.packet.sourceFingerprint,sourceGyms:clone(verified.packet.gyms),
            sourceActiveGymId:verified.packet.activeGymId,request:clone(request),innerRequest,inner,mayAutoApply:false};
        return {status:'captured_gym_import_review',proposal,approvalFingerprint:await fingerprint(proposal)};
    }catch{return fail('CAPTURED_GYM_REVIEW_FAILED');}
}
export async function commitCapturedLegacyGyms(store,storage,ownership,{capture,request,review,approval}={}){
    try{
        if(!owned(ownership)||typeof store?.read!=='function'||typeof store?.compareAndSwap!=='function')
            return fail('CAPTURED_GYM_STORE_OWNERSHIP_REQUIRED');
        ownership.require();
        const w=await store.read();
        if(review?.status!=='captured_gym_import_review'||review.proposal.captureFingerprint!==capture?.approvalFingerprint||
            !await eq(request,review.proposal.request)||approval?.accepted!==true||
            approval.fingerprint!==review.approvalFingerprint||await fingerprint(review.proposal)!==review.approvalFingerprint)
            return fail('EXACT_CAPTURED_GYM_APPROVAL_REQUIRED');
        const verified=await verifyLegacySettings(storage,capture);
        if(verified.status!=='legacy_settings_verified')return verified;
        if(w.legacyGymImport){
            return w.legacyGymImport.approvalFingerprint===review.approvalFingerprint?
                {status:'legacy_gym_import_already_applied',workspace:w}:fail('LEGACY_GYM_ALREADY_IMPORTED');
        }
        const fresh=await reviewCapturedLegacyGyms(w,storage,ownership,capture,request);
        if(fresh.status!=='captured_gym_import_review'||fresh.approvalFingerprint!==review.approvalFingerprint)
            return fail('CAPTURED_GYM_REVIEW_CHANGED',fresh.reason);
        const p=fresh.proposal,r=await applyGymRegistryUpdate(w,{request:p.innerRequest,review:p.inner,
            approval:{accepted:true,fingerprint:p.inner.approvalFingerprint}});
        if(r.status!=='gym_registry_update_ready')return r;
        const archive={schemaVersion:1,operationId:p.innerRequest.operationId,approvalFingerprint:fresh.approvalFingerprint,
            sourceFingerprint:p.sourceFingerprint,sourceGyms:clone(p.sourceGyms),sourceActiveGymId:p.sourceActiveGymId,
            mappings:clone(request.mappings),resolutions:clone(request.resolutions),registryReceipt:clone(r.receipt)};
        const next={...r.workspace,legacyGymImport:{...archive,archiveFingerprint:await fingerprint(archive)}};
        const again=await verifyLegacySettings(storage,capture);
        if(again.status!=='legacy_settings_verified')return again;
        ownership.require();
        if(!owned(ownership))return fail('LEGACY_SOURCE_OWNERSHIP_REQUIRED');
        if(await store.compareAndSwap({revision:w.revision,fingerprint:await fingerprint(w)},next))
            return {status:'legacy_gym_import_ready',workspace:next};
        return fail('CONCURRENT_WORKSPACE_CHANGE');
    }catch{return fail('CAPTURED_GYM_PERSISTENCE_RESULT_UNKNOWN');}
}
export async function verifyLegacyGymArchive(workspace){
    try{
        const a=workspace?.legacyGymImport;
        if(a===undefined)return true;
        const {archiveFingerprint,...rest}=a;
        const receipt=(workspace.gymRegistryJournal??[]).find(x=>x.operationId===a.operationId);
        return a.schemaVersion===1&&Array.isArray(a.sourceGyms)&&Array.isArray(a.mappings)&&Array.isArray(a.resolutions)&&
            receipt?.registryRevision===1&&await eq(receipt,a.registryReceipt)&&
            await fingerprint(rest)===archiveFingerprint;
    }catch{return false;}
}

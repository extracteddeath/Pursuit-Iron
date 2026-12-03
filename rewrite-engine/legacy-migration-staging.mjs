import {captureLegacyProgram,captureLegacyCycle} from './legacy-capture.mjs';
import {reviewLegacyMigrationCandidate} from './legacy-migration-candidate.mjs';
import {deriveLegacyMigrationContract} from './legacy-migration-contract.mjs';
import {nextSessionCursor} from '../modules/engine-api.js';
import {fingerprint} from './plan-operations.mjs';
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const fail=(reason,detail=null)=>({status:'legacy_stage_unresolved',reason,detail});
const items=w=>w.legacyMigrationStaging??[];
const journal=w=>w.legacyMigrationJournal??[];
const storeReady=s=>s&&typeof s.read==='function'&&typeof s.compareAndSwap==='function';
const valid=w=>w&&Number.isSafeInteger(w.revision)&&w.revision>=0&&w.revision<Number.MAX_SAFE_INTEGER&&
    Array.isArray(w.plans)&&Array.isArray(w.legacyMigrationSources)&&
    w.legacyMigrationSources.every(x=>key(x?.id)&&['program','cycle'].includes(x.kind)&&x.input&&
        (x.kind==='cycle'?x.input.cycle?.id:x.input.program?.id)===x.id)&&
    new Set(w.legacyMigrationSources.map(x=>x.id)).size===w.legacyMigrationSources.length&&
    Array.isArray(items(w))&&items(w).every(x=>key(x?.id)&&key(x.sourceId)&&key(x.approvalFingerprint)&&x.activationBlocked===true)&&
    new Set(items(w).map(x=>x.id)).size===items(w).length&&
    Array.isArray(journal(w))&&journal(w).every(x=>key(x?.id)&&['stage','discard'].includes(x.kind)&&key(x.approvalFingerprint))&&
    new Set(journal(w).map(x=>x.id)).size===journal(w).length;
const replay=(workspace,receipt)=>({status:'legacy_stage_already_applied',workspace,receipt:structuredClone(receipt)});
const findSource=(w,id)=>w.legacyMigrationSources.find(x=>x.id===id);

// Explicit durable staging boundary. The source remains active in its
// original runtime. The audited candidate is NOT inserted into plans or
// selected as the active program. Cutover has a separate acceptance gate.
export async function reviewLegacyStage(workspace,request={}){
    try{
        if(!valid(workspace)||!key(request.sourceId)||!key(request.stageId)||
            request.expectedWorkspaceRevision!==workspace.revision||workspace.activeWorkout)
            return fail('INVALID_OR_STALE_MIGRATION_STAGE_REQUEST');
        const source=findSource(workspace,request.sourceId);
        if(!source)return fail('LEGACY_STAGE_SOURCE_MISSING');
        if(items(workspace).some(s=>s.id===request.stageId||s.sourceId===source.id||
            s.candidate?.plan?.id===request.candidate?.newPlanId)||
            workspace.plans.some(p=>p.id===request.candidate?.newPlanId))
            return fail('LEGACY_STAGE_ID_OR_SOURCE_CONFLICT');
        const capture=await (source.kind==='cycle'?captureLegacyCycle:captureLegacyProgram)(source.input);
        if(!['legacy_capture_ready','legacy_cycle_capture_ready'].includes(capture.status))
            return fail('LEGACY_STAGE_CAPTURE_UNRESOLVED',capture);
        // Caller-supplied numeric contracts are useful for isolated review,
        // but cannot be the authority for a durable migration. Rebuild from
        // the actual saved constraints and incumbent current-week cursor.
        const active=source.kind==='cycle'?source.input.programs.find(p=>p.id===source.input.cycle.blockIds[source.input.cycle.activeBlock]):
            source.input.program;
        const cursor=active&&nextSessionCursor(active,source.input.history??[]);
        if(!cursor||!Number.isSafeInteger(cursor.weekIndex)||
            request.candidate?.currentWeekIndex!==cursor.weekIndex)
            return fail('LEGACY_STAGE_CURRENT_WEEK_MISMATCH',{expected:cursor?.weekIndex??null});
        const rebuiltContract=await deriveLegacyMigrationContract(capture,source.input,request.candidate);
        if(rebuiltContract.status!=='legacy_contract_ready')
            return fail('LEGACY_STAGE_CONTRACT_UNRESOLVED',rebuiltContract);
        if(await fingerprint(rebuiltContract.contract)!==await fingerprint(request.candidate))
            return fail('LEGACY_STAGE_CONTRACT_MISMATCH');
        const candidate=await reviewLegacyMigrationCandidate(capture,source.input,rebuiltContract.contract);
        if(candidate.status!=='legacy_candidate_review')return fail('LEGACY_STAGE_CANDIDATE_UNRESOLVED',candidate);
        const proposal={schemaVersion:1,workspaceRevision:workspace.revision,
            workspaceFingerprint:await fingerprint(workspace),id:request.stageId,sourceId:source.id,
            sourceFingerprint:capture.packet.sourceFingerprint,contractFingerprint:rebuiltContract.contractFingerprint,
            candidateFingerprint:candidate.approvalFingerprint,
            candidate:structuredClone(candidate.proposal),activationBlocked:true};
        return {status:'legacy_stage_review',proposal,approvalFingerprint:await fingerprint(proposal),mayAutoApply:false};
    }catch(error){return fail('LEGACY_STAGE_REVIEW_FAILED',String(error?.message??error));}
}

export async function commitLegacyStage(store,request,review,approval,operationId){
    try{
        if(!storeReady(store)||!key(operationId)||review?.status!=='legacy_stage_review'||
            approval?.accepted!==true||approval.fingerprint!==review.approvalFingerprint||
            await fingerprint(review.proposal)!==review.approvalFingerprint)
            return fail('EXACT_LEGACY_STAGE_APPROVAL_REQUIRED');
        const current=await store.read();
        if(!valid(current))return fail('INVALID_LEGACY_STAGE_WORKSPACE');
        const existing=journal(current).find(r=>r.id===operationId);
        if(existing)return existing.kind==='stage'&&existing.approvalFingerprint===review.approvalFingerprint?
            replay(current,existing):fail('LEGACY_STAGE_OPERATION_ID_CONFLICT');
        const rebuilt=await reviewLegacyStage(current,request);
        if(rebuilt.status!=='legacy_stage_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
            return fail('LEGACY_STAGE_REVIEW_STALE',rebuilt);
        const next=structuredClone(current);next.revision++;
        const stage={...structuredClone(review.proposal),approvalFingerprint:review.approvalFingerprint,
            stagedAtRevision:next.revision,operationId};
        next.legacyMigrationStaging=[...items(next),stage];
        const receipt={id:operationId,kind:'stage',stageId:stage.id,sourceId:stage.sourceId,
            approvalFingerprint:review.approvalFingerprint,workspaceRevision:next.revision};
        next.legacyMigrationJournal=[...journal(next),receipt];
        const swapped=await store.compareAndSwap({revision:current.revision,fingerprint:await fingerprint(current)},next);
        if(swapped!==true){
            const latest=await store.read(),r=journal(latest).find(x=>x.id===operationId);
            if(r?.kind==='stage'&&r.approvalFingerprint===review.approvalFingerprint)return replay(latest,r);
            return fail('CONCURRENT_LEGACY_STAGE_CHANGE');
        }
        return {status:'legacy_stage_committed',workspace:next,receipt};
    }catch(error){return fail('LEGACY_STAGE_PERSISTENCE_RESULT_UNKNOWN',String(error?.message??error));}
}

// A staged candidate has no runtime authority, so discard removes only
// that exact inactive candidate. No original data or receipts are restored
// from a stale snapshot. The current revision and stage fingerprint bind
// the discard to the athlete's selected staging record.
export async function discardLegacyStage(store,request={}){
    try{
        if(!storeReady(store)||request.accepted!==true||!key(request.stageId)||!key(request.operationId)||
            !key(request.stageFingerprint))return fail('EXACT_LEGACY_STAGE_DISCARD_REQUIRED');
        const current=await store.read();
        if(!valid(current))return fail('INVALID_LEGACY_STAGE_WORKSPACE');
        const existing=journal(current).find(r=>r.id===request.operationId);
        if(existing)return existing.kind==='discard'&&existing.stageId===request.stageId&&
            existing.stageFingerprint===request.stageFingerprint?replay(current,existing):fail('LEGACY_STAGE_OPERATION_ID_CONFLICT');
        const stage=items(current).find(s=>s.id===request.stageId);
        if(!stage||stage.activationBlocked!==true||current.revision!==request.expectedWorkspaceRevision||
            await fingerprint(stage)!==request.stageFingerprint||
            current.plans.some(p=>p.id===stage.candidate.plan.id))
            return fail('LEGACY_STAGE_DISCARD_STALE_OR_ACTIVE');
        const next=structuredClone(current);next.revision++;
        next.legacyMigrationStaging=items(next).filter(x=>x.id!==stage.id);
        const receipt={id:request.operationId,kind:'discard',stageId:stage.id,sourceId:stage.sourceId,
            stageFingerprint:request.stageFingerprint,approvalFingerprint:stage.approvalFingerprint,workspaceRevision:next.revision};
        next.legacyMigrationJournal=[...journal(next),receipt];
        const swapped=await store.compareAndSwap({revision:current.revision,fingerprint:await fingerprint(current)},next);
        if(swapped!==true){
            const latest=await store.read(),r=journal(latest).find(x=>x.id===request.operationId);
            if(r?.kind==='discard'&&r.stageId===stage.id&&r.stageFingerprint===request.stageFingerprint)return replay(latest,r);
            return fail('CONCURRENT_LEGACY_STAGE_CHANGE');
        }
        return {status:'legacy_stage_discarded',workspace:next,receipt};
    }catch(error){return fail('LEGACY_STAGE_PERSISTENCE_RESULT_UNKNOWN',String(error?.message??error));}
}

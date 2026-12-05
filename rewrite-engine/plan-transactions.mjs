import {applyPlanOperation,fingerprint} from './plan-operations.mjs';

const key=v=>typeof v==='string'&&v.length>0&&v.length<=160;
const fail=(reason,detail=null)=>({status:'transaction_unresolved',reason,detail});
const hasStore=s=>s&&typeof s.read==='function'&&typeof s.compareAndSwap==='function';
const payload=w=>{const {operationJournal,operationUndo,...rest}=w;return rest;};
const journal=w=>w.operationJournal??[];
const validJournal=w=>Array.isArray(journal(w))&&journal(w).every(e=>key(e?.id)&&
    ['commit','undo'].includes(e.kind)&&key(e.approvalFingerprint))&&
    new Set(journal(w).map(e=>e.id)).size===journal(w).length;
const replay=(w,r)=>({status:'transaction_already_applied',receipt:structuredClone(r),workspace:w});

// Persistence adapter contract: read returns a detached snapshot; CAS
// atomically compares BOTH revision and full canonical fingerprint before
// writing the supplied replacement, including the transaction journal.
// A false result means nothing was written. A thrown/unknown result is
// recoverable by re-reading the durable operation ID, never by regenerating.
export async function commitPlanReview(store,review,approval,operationId,{selectPlan=false}={}){
    if(!hasStore(store)||!key(operationId)||approval?.accepted!==true||
        !key(review?.approvalFingerprint)||approval.fingerprint!==review.approvalFingerprint)
        return fail('INVALID_COMMIT_REQUEST');
    try{
        const current=await store.read();
        if(!validJournal(current))return fail('INVALID_OPERATION_JOURNAL');
        const existing=journal(current).find(r=>r.id===operationId);
        if(existing)return existing.kind==='commit'&&existing.approvalFingerprint===review.approvalFingerprint?
            replay(current,existing):fail('OPERATION_ID_CONFLICT');
        const applied=await applyPlanOperation(current,review,approval);
        if(applied.status!=='operation_applied_for_persistence')return fail(applied.reason,applied.detail);
        const next=applied.workspace,planId=review.proposal.plan.id;
        const before=current.plans.find(p=>p.id===planId)??null;
        const receipt={id:operationId,kind:'commit',operation:review.proposal.operation,planId,
            approvalFingerprint:review.approvalFingerprint,workspaceRevision:next.revision};
        next.operationJournal=[...structuredClone(journal(current)),receipt];
        // Browser creation and plan acceptance select their resulting plan
        // in the same CAS, not a second write after the review is saved.
        if(selectPlan)next.selectedTrainingPlanId=planId;
        // Only the latest inverse is retained. It is scoped to one plan,
        // never a replacement of history, active workout or preferences
        // outside that plan.
        next.operationUndo={commitId:operationId,planId,before:structuredClone(before),
            ...(selectPlan?{selectionBefore:{present:Object.hasOwn(current,'selectedTrainingPlanId'),
                id:current.selectedTrainingPlanId??null}}:{}),
            afterRevision:next.revision,afterPayloadFingerprint:await fingerprint(payload(next))};
        const swapped=await store.compareAndSwap({revision:current.revision,
            fingerprint:await fingerprint(current)},next);
        if(swapped!==true){
            const latest=await store.read(),r=journal(latest).find(e=>e.id===operationId);
            if(r?.kind==='commit'&&r.approvalFingerprint===review.approvalFingerprint)return replay(latest,r);
            return fail('CONCURRENT_WORKSPACE_CHANGE');
        }
        return {status:'transaction_committed',receipt,workspace:next};
    }catch(e){return fail('PERSISTENCE_RESULT_UNKNOWN',String(e?.message??e));}
}
export async function undoPlanCommit(store,request){
    if(!hasStore(store)||!key(request?.operationId)||!key(request.undoId)||
        request.accepted!==true)return fail('INVALID_UNDO_REQUEST');
    try{
        const current=await store.read();
        if(!validJournal(current))return fail('INVALID_OPERATION_JOURNAL');
        const existing=journal(current).find(r=>r.id===request.undoId);
        if(existing)return existing.kind==='undo'&&existing.commitId===request.operationId?
            replay(current,existing):fail('OPERATION_ID_CONFLICT');
        const inverse=current.operationUndo,commit=journal(current).find(r=>r.id===request.operationId);
        if(!inverse||commit?.kind!=='commit'||inverse.commitId!==request.operationId||
            inverse.planId!==commit.planId||current.revision!==request.expectedWorkspaceRevision||
            current.revision!==inverse.afterRevision||
            await fingerprint(payload(current))!==inverse.afterPayloadFingerprint)
            return fail('UNDO_SOURCE_CHANGED_OR_EXPIRED');
        const actual=current.plans.find(p=>p.id===inverse.planId);
        if(!actual)return fail('UNDO_PLAN_MISSING');
        const next=structuredClone(current);
        if(inverse.before){
            const restored={...structuredClone(inverse.before),revision:actual.revision+1};
            next.plans=next.plans.map(p=>p.id===inverse.planId?restored:p);
        }else next.plans=next.plans.filter(p=>p.id!==inverse.planId);
        if(inverse.selectionBefore){
            if(inverse.selectionBefore.present)next.selectedTrainingPlanId=inverse.selectionBefore.id;
            else delete next.selectedTrainingPlanId;
        }else if(!next.plans.some(p=>p.id===next.selectedTrainingPlanId))delete next.selectedTrainingPlanId;
        next.revision++;
        delete next.operationUndo;
        const receipt={id:request.undoId,kind:'undo',commitId:request.operationId,
            planId:inverse.planId,approvalFingerprint:commit.approvalFingerprint,workspaceRevision:next.revision};
        next.operationJournal.push(receipt);
        const swapped=await store.compareAndSwap({revision:current.revision,
            fingerprint:await fingerprint(current)},next);
        if(swapped!==true){
            const latest=await store.read(),r=journal(latest).find(e=>e.id===request.undoId);
            if(r?.kind==='undo'&&r.commitId===request.operationId)return replay(latest,r);
            return fail('CONCURRENT_WORKSPACE_CHANGE');
        }
        return {status:'transaction_undone',receipt,workspace:next};
    }catch(e){return fail('PERSISTENCE_RESULT_UNKNOWN',String(e?.message??e));}
}

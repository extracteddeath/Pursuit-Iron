import {applyPlanOperation,fingerprint,reviewAutomaticMinorCoachAdjustment} from './plan-operations.mjs';

const key=v=>typeof v==='string'&&v.length>0&&v.length<=160;
const fail=(reason,detail=null)=>({status:'transaction_unresolved',reason,detail});
const hasStore=s=>s&&typeof s.read==='function'&&typeof s.compareAndSwap==='function';
const payload=w=>{const {operationJournal,operationUndo,...rest}=w;return rest;};
const journal=w=>w.operationJournal??[];
const validJournal=w=>Array.isArray(journal(w))&&journal(w).every(e=>key(e?.id)&&
    ['commit','undo','decline'].includes(e.kind)&&key(e.approvalFingerprint))&&
    new Set(journal(w).map(e=>e.id)).size===journal(w).length;
const coachingOperations=new Set(['configure_coach_proposal_size','configure_coach_minor_auto','configure_continuous','migrate_continuous','configure_phase_strategy','advance_continuous',
    'advance_legacy_queued_round','advance_future_intent','advance_future_topology','resolve_volume_experiment']);
const validTime=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
// A new exact approval may explicitly reconsider an earlier declined
// candidate only when the proposed plan bytes and source revision match.
// This is a link between two actual dispositions, not inferred supersession.
export async function candidateFingerprint(review){
    const p=review.proposal;
    return fingerprint({operation:p.operation,sourcePlanId:p.sourcePlanId,sourcePlanRevision:p.sourcePlanRevision,plan:p.plan});
}
const renewalActions=new Set(['review_next_phase','review_maintain_structure','review_recovery_week','review_productive_restoration','review_evidence_maintenance','review_volume_reduction']);
function validRenewalSeed(seed){
    return !!seed&&Object.keys(seed).sort().join(',')==='action,asOf,blockId,temporaryOmission'&&
        key(seed.blockId)&&seed.blockId.startsWith('renewal-')&&seed.blockId.length<=80&&
        validTime(seed.asOf)&&seed.asOf>0&&renewalActions.has(seed.action)&&
        typeof seed.temporaryOmission==='boolean'&&(!seed.temporaryOmission||seed.action==='review_recovery_week');
}
function renewalSeed(review){
    const p=review.proposal,t=p.transition??{};
    if(p.operation!=='advance_continuous'||p.plan.legacyContinuousRehearsal||p.plan.legacyPercentageMigration||
        p.plan.legacyQueuedRenewal||p.plan.peakEvent||t.volumeExperiment||t.amplifierSuspension||t.amplifierRestoration)return null;
    const last=p.plan.weeks.at(-1),first=p.plan.weeks.find(w=>w.blockId===last?.blockId);
    const decision=first?.coachRecoveryDecision??first?.coachMaintenanceDecision??first?.coachPhaseDecision;
    if(!decision)return null;
    const seed={blockId:first.blockId,asOf:decision.asOf,action:decision.nextPhase!==undefined&&first.coachPhaseDecision?
        'review_next_phase':decision.action,temporaryOmission:!!decision.temporaryAccessoryOmissions};
    return validRenewalSeed(seed)?seed:null;
}
export function readCoachingReconsiderationSeed(workspace,{workspaceRevision,planId,declineId}={}){
    if(!workspace||workspace.revision!==workspaceRevision||workspace.activeWorkout||!validJournal(workspace))
        return fail('COACHING_RECONSIDERATION_STALE');
    const p=workspace.plans?.find(x=>x.id===planId),d=journal(workspace).find(x=>x.id===declineId);
    if(!p||d?.kind!=='decline'||d.operation!=='advance_continuous'||d.planId!==p.id||
        d.decision?.sourcePlanRevision!==p.revision||!hash(d.decision?.candidateFingerprint)||
        !validRenewalSeed(d.decision.renewalSeed)||journal(workspace).some(x=>x.decision?.reconsiders===declineId))
        return fail('EXACT_COACHING_RECONSIDERATION_SEED_REQUIRED');
    return {status:'coaching_reconsideration_seed_ready',seed:structuredClone(d.decision.renewalSeed),
        candidateFingerprint:d.decision.candidateFingerprint,declineId};
}
function validReconsideration(c,d){
    return d?.kind==='decline'&&c.planId===d.planId&&c.operation===d.operation&&
        c.workspaceRevision>d.workspaceRevision&&c.decision?.sourcePlanRevision===d.decision?.sourcePlanRevision&&
        hash(c.decision?.candidateFingerprint)&&c.decision.candidateFingerprint===d.decision?.candidateFingerprint;
}
function decisionMetadata(review,recordedAt){
    const p=review.proposal,t=p.transition??{};
    const firstNew=p.plan.weeks.find(w=>w.id===t.phaseSelection?.nextWeekId)??p.plan.weeks.at(-1);
    const action=t.coachPhaseRequest?.coachAction??t.coachRecoveryRequest?.coachAction??
        t.automaticRecoveryRequest?.coachAction??t.coachMaintenanceRequest?.coachAction??
        (p.operation==='advance_continuous'?(t.phaseSelection?'review_next_phase':firstNew?.coachRecoveryDecision?.action??firstNew?.coachMaintenanceDecision?.action):undefined);
    const sizeChange=p.operation==='configure_coach_proposal_size'?p.diff.find(x=>x.kind==='coach_proposal_size'):null;
    const sized=t.relativeCoachReview;
    const minor=p.operation==='configure_coach_minor_auto'?p.diff.find(x=>x.kind==='coach_minor_auto'):null;
    return {sourcePlanRevision:p.sourcePlanRevision,resultPlanRevision:p.plan.revision,
        reason:action??p.operation,recordedAt:recordedAt??null,
        ...(sizeChange?{proposalSizeChange:{from:sizeChange.from,to:sizeChange.to}}:{}),
        ...(minor?{minorAutoChange:{from:minor.from,to:minor.to}}:{}),
        ...(sized?{relativeSizeApplied:{size:sized.size,sourceWeekId:sized.sourceWeekId,
            scope:sized.status==='coach_sized_append_ready'?'same_phase':'separate_phase_review'}}:{})};
}
const proposalSize=s=>['small','medium','large'].includes(s);
function validSizeDecision(r){
    const d=r.decision,c=d?.proposalSizeChange,a=d?.relativeSizeApplied;
    if(r.operation==='configure_coach_proposal_size'&&r.kind==='commit'){
        // Earlier exact source commits used the same operation with no
        // detailed metadata, so absence remains backwards compatible.
        if(c!==undefined&&(!c||Object.keys(c).sort().join(',')!=='from,to'||
            !(c.from===null||proposalSize(c.from))||!(c.to===null||proposalSize(c.to))||c.from===c.to))return false;
    }else if(c!==undefined)return false;
    return a===undefined||r.operation==='advance_continuous'&&['commit','decline'].includes(r.kind)&&
        a&&Object.keys(a).sort().join(',')==='scope,size,sourceWeekId'&&proposalSize(a.size)&&
        key(a.sourceWeekId)&&['same_phase','separate_phase_review'].includes(a.scope);
}
// Only a real reviewed consent transaction can confer standing authority.
// An undone setting is ignored as of the specified historical boundary.
function activeMinorConsent(rows,planId,beforeRevision=Infinity){
    const settings=rows.filter(r=>r.kind==='commit'&&r.operation==='configure_coach_minor_auto'&&
        r.planId===planId&&r.workspaceRevision<beforeRevision&&!rows.some(u=>u.kind==='undo'&&
            u.commitId===r.id&&u.workspaceRevision<beforeRevision));
    const last=settings.at(-1);
    return last?.decision?.minorAutoChange?.to===true?last:null;
}
function validMinorDecision(r,rows){
    const d=r.decision,c=d?.minorAutoChange,a=d?.automaticMinorAdjustment;
    if(r.kind==='commit'&&r.operation==='configure_coach_minor_auto'){
        if(!c||Object.keys(c).sort().join(',')!=='from,to'||typeof c.from!=='boolean'||
            typeof c.to!=='boolean'||c.from===c.to||!validDecision(d))return false;
    }else if(c!==undefined)return false;
    if(a===undefined)return true;
    if(r.kind!=='commit'||r.operation!=='advance_continuous'||!a||
        Object.keys(a).sort().join(',')!=='asOf,blockId,consentOperationId,scope,sourceWeekId'||
        !key(a.blockId)||!key(a.sourceWeekId)||!key(a.consentOperationId)||!validTime(a.asOf)||a.asOf===0||
        a.scope!=='bounded_accessory_reduction_only'||d.relativeSizeApplied?.scope!=='same_phase'||
        d.relativeSizeApplied.sourceWeekId!==a.sourceWeekId||d.recordedAt!==a.asOf||!validDecision(d))return false;
    return activeMinorConsent(rows,r.planId,r.workspaceRevision)?.id===a.consentOperationId;
}
const sameAutomaticRequest=(a,q)=>a&&q&&a.asOf===q.asOf&&a.blockId===q.blockId&&a.scope==='bounded_accessory_reduction_only';
function validDecision(d){
    return d&&Number.isSafeInteger(d.sourcePlanRevision)&&d.sourcePlanRevision>=0&&
        Number.isSafeInteger(d.resultPlanRevision)&&d.resultPlanRevision===d.sourcePlanRevision+1&&
        key(d.reason)&&(d.recordedAt===null||validTime(d.recordedAt));
}
// The encrypted-backup boundary checks actual lineage, including receipts
// belonging to plans no longer selected. Old unlinked receipts remain valid.
export function verifyCoachingDecisionLineage(w){
    if(!validJournal(w))return false;
    const rows=journal(w),used=new Set();
    for(const r of rows){
        if(!validSizeDecision(r)||!validMinorDecision(r,rows))return false;
        if(r.decision?.candidateFingerprint!==undefined&&!hash(r.decision.candidateFingerprint))return false;
        if(r.decision?.renewalSeed!==undefined&&(r.kind!=='decline'||r.operation!=='advance_continuous'||!validRenewalSeed(r.decision.renewalSeed)||!hash(r.decision.candidateFingerprint)))return false;
        if(r.decision?.reconsiders===undefined)continue;
        if(r.kind!=='commit'||!coachingOperations.has(r.operation)||!validDecision(r.decision)||
            !validReconsideration(r,rows.find(x=>x.id===r.decision.reconsiders))||used.has(r.decision.reconsiders))return false;
        used.add(r.decision.reconsiders);
    }
    return true;
}
// This is a projection of real committed transactions only. A transient
// preview or a dismissed screen is not a durable decision.
export async function readCoachingDecisionHistory(workspace,{workspaceRevision,planId,offset=0,limit=20}={}){
    if(!workspace||workspace.revision!==workspaceRevision)return fail('COACHING_HISTORY_STALE');
    if(!key(planId)||!workspace.plans?.some(p=>p.id===planId))return fail('COACHING_HISTORY_PLAN_REQUIRED');
    if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>50)
        return fail('INVALID_COACHING_HISTORY_PAGE');
    if(!validJournal(workspace)||!journal(workspace).every(r=>validSizeDecision(r)&&validMinorDecision(r,journal(workspace))))return fail('INVALID_OPERATION_JOURNAL');
    const receipts=journal(workspace),commits=receipts.filter(r=>r.kind==='commit'&&r.planId===planId&&coachingOperations.has(r.operation));
    const entries=[];
    for(const c of commits){
        if(!Number.isSafeInteger(c.workspaceRevision)||c.workspaceRevision<1||c.workspaceRevision>workspace.revision||
            (c.decision!==undefined&&!validDecision(c.decision)))return fail('INVALID_COACHING_DECISION_RECEIPT');
        if(c.decision?.reconsiders!==undefined&&(!validReconsideration(c,receipts.find(r=>r.id===c.decision.reconsiders))||
            commits.filter(r=>r.decision?.reconsiders===c.decision.reconsiders).length!==1))
            return fail('INVALID_COACHING_RECONSIDERATION_LINK');
        const undos=receipts.filter(r=>r.kind==='undo'&&r.commitId===c.id);
        if(undos.length>1||undos.some(u=>u.planId!==c.planId||u.approvalFingerprint!==c.approvalFingerprint||
            !Number.isSafeInteger(u.workspaceRevision)||u.workspaceRevision<=c.workspaceRevision||u.workspaceRevision>workspace.revision||
            (u.decision!==undefined&&(!validTime(u.decision.recordedAt)&&u.decision.recordedAt!==null||
                !Number.isSafeInteger(u.decision.resultPlanRevision)||u.decision.resultPlanRevision<1||
                c.decision&&u.decision.resultPlanRevision!==c.decision.resultPlanRevision+1))))
            return fail('INVALID_COACHING_DECISION_UNDO_RECEIPT');
        const u=undos[0],inverse=workspace.operationUndo;
        const mayUndo=!u&&!workspace.activeWorkout&&inverse?.commitId===c.id&&inverse.planId===planId&&
            inverse.afterRevision===workspace.revision&&c.workspaceRevision===workspace.revision&&
            await fingerprint(payload(workspace))===inverse.afterPayloadFingerprint;
        entries.push({operationId:c.id,operation:c.operation,outcome:u?'undone':'approved',reason:c.decision?.reason??c.operation,
            recordedAt:c.decision?.recordedAt??null,sourcePlanRevision:c.decision?.sourcePlanRevision??null,
            ...(c.decision?.proposalSizeChange?{proposalSizeChange:structuredClone(c.decision.proposalSizeChange)}:{}),
            ...(c.decision?.minorAutoChange?{minorAutoChange:structuredClone(c.decision.minorAutoChange)}:{}),
            ...(c.decision?.automaticMinorAdjustment?{authority:'standing_consent',automaticMinorAdjustment:structuredClone(c.decision.automaticMinorAdjustment)}:{}),
            ...(c.decision?.relativeSizeApplied?{relativeSizeApplied:structuredClone(c.decision.relativeSizeApplied)}:{}),
            ...(c.decision?.reconsiders?{reconsiders:c.decision.reconsiders}:{}),
            resultPlanRevision:c.decision?.resultPlanRevision??null,workspaceRevision:c.workspaceRevision,
            undo:u?{operationId:u.id,recordedAt:u.decision?.recordedAt??null,resultPlanRevision:u.decision?.resultPlanRevision??null,
                workspaceRevision:u.workspaceRevision}:null,mayUndo:!!mayUndo});
    }
    const declines=receipts.filter(r=>r.kind==='decline'&&r.planId===planId);
    for(const d of declines){
        if(!declinableOperations.has(d.operation)||!validDecision({...d.decision,resultPlanRevision:d.decision?.proposedPlanRevision})||
            d.decision?.resultPlanRevision!==undefined||
            (d.decision?.candidateFingerprint!==undefined&&!hash(d.decision.candidateFingerprint))||
            (d.decision?.renewalSeed!==undefined&&(d.operation!=='advance_continuous'||!validRenewalSeed(d.decision.renewalSeed)||!hash(d.decision.candidateFingerprint)))||
            !Number.isSafeInteger(d.workspaceRevision)||d.workspaceRevision<1||d.workspaceRevision>workspace.revision||
            receipts.some(r=>r.kind==='undo'&&r.commitId===d.id))
            return fail('INVALID_COACHING_DECLINE_RECEIPT');
        entries.push({operationId:d.id,operation:d.operation,outcome:'declined',reason:d.decision.reason,
            recordedAt:d.decision.recordedAt,sourcePlanRevision:d.decision.sourcePlanRevision,resultPlanRevision:null,
            workspaceRevision:d.workspaceRevision,undo:null,mayUndo:false,
            ...(d.decision?.renewalSeed?{canReviewExactRenewal:true}:{}),
            ...(commits.find(c=>c.decision?.reconsiders===d.id)?{reconsideredBy:commits.find(c=>c.decision?.reconsiders===d.id).id}:{})});
    }
    const positions=new Map(receipts.map((r,i)=>[r.id,i]));
    entries.sort((a,b)=>positions.get(b.operationId)-positions.get(a.operationId));
    return {status:'coaching_decision_history_ready',workspaceRevision,planId,total:entries.length,offset,limit,
        entries:entries.slice(offset,offset+limit),hasMore:offset+limit<entries.length,coverage:declines.length?'recorded_dispositions_only':'committed_transactions_only',
        mayAutoApply:false};
}
const replay=(w,r)=>({status:'transaction_already_applied',receipt:structuredClone(r),workspace:w});

// Persistence adapter contract: read returns a detached snapshot; CAS
// atomically compares BOTH revision and full canonical fingerprint before
// writing the supplied replacement, including the transaction journal.
// A false result means nothing was written. A thrown/unknown result is
// recoverable by re-reading the durable operation ID, never by regenerating.
export async function commitPlanReview(store,review,approval,operationId,{selectPlan=false,recordedAt,automaticMinorRequest}={}){
    if(!hasStore(store)||!key(operationId)||approval?.accepted!==true||
        !key(review?.approvalFingerprint)||approval.fingerprint!==review.approvalFingerprint||
        (recordedAt!==undefined&&!validTime(recordedAt)))
        return fail('INVALID_COMMIT_REQUEST');
    try{
        const current=await store.read();
        if(!validJournal(current))return fail('INVALID_OPERATION_JOURNAL');
        const existing=journal(current).find(r=>r.id===operationId);
        if(existing)return existing.kind==='commit'&&existing.approvalFingerprint===review.approvalFingerprint&&
            existing.decision?.reconsiders===approval.reconsideredDeclineId&&
            (automaticMinorRequest===undefined?!existing.decision?.automaticMinorAdjustment:
                sameAutomaticRequest(existing.decision?.automaticMinorAdjustment,automaticMinorRequest))?
            replay(current,existing):fail('OPERATION_ID_CONFLICT');
        let automaticMinorAdjustment;
        if(automaticMinorRequest!==undefined){
            if(selectPlan||approval.reconsideredDeclineId!==undefined||
                automaticMinorRequest.planId!==review.proposal?.sourcePlanId||recordedAt!==automaticMinorRequest.asOf||
                !verifyCoachingDecisionLineage(current))return fail('AUTOMATIC_MINOR_COACH_EXACT_TRANSACTION_REQUIRED');
            const consent=activeMinorConsent(journal(current),automaticMinorRequest.planId);
            if(!consent)return fail('AUTOMATIC_MINOR_COACH_REVIEWED_CONSENT_REQUIRED');
            const rebuilt=await reviewAutomaticMinorCoachAdjustment(current,automaticMinorRequest);
            if(rebuilt.status!=='automatic_minor_coach_ready'||rebuilt.review.approvalFingerprint!==review.approvalFingerprint)
                return fail('AUTOMATIC_MINOR_COACH_REVIEW_CHANGED',rebuilt.reason??null);
            automaticMinorAdjustment={consentOperationId:consent.id,scope:rebuilt.consentScope,
                sourceWeekId:rebuilt.sourceWeekId,asOf:automaticMinorRequest.asOf,blockId:automaticMinorRequest.blockId};
        }
        const reconsider=approval.reconsideredDeclineId;
        let candidate;
        if(reconsider!==undefined){
            if(!key(reconsider)||!coachingOperations.has(review.proposal?.operation))return fail('EXACT_COACHING_RECONSIDERATION_REQUIRED');
            const earlier=journal(current).find(r=>r.id===reconsider);
            candidate=await candidateFingerprint(review);
            const synthetic={planId:review.proposal.plan.id,operation:review.proposal.operation,workspaceRevision:current.revision+1,
                decision:{sourcePlanRevision:review.proposal.sourcePlanRevision,candidateFingerprint:candidate}};
            if(!validReconsideration(synthetic,earlier)||journal(current).some(r=>r.decision?.reconsiders===reconsider))
                return fail('EXACT_COACHING_RECONSIDERATION_REQUIRED');
            if(earlier.decision.renewalSeed){
                const {reviewReconsideredRenewal}=await import('./reconsidered-renewal.mjs');
                const fresh=await reviewReconsideredRenewal(current,{workspaceRevision:current.revision,planId:earlier.planId,declineId:reconsider,asOf:recordedAt});
                if(fresh.status!=='renewal_review_ready'||fresh.review.approvalFingerprint!==review.approvalFingerprint)
                    return fail('EXACT_COACHING_RECONSIDERATION_REQUIRED',fresh.reason??null);
            }
        }
        const applied=await applyPlanOperation(current,review,approval);
        if(applied.status!=='operation_applied_for_persistence')return fail(applied.reason,applied.detail);
        const next=applied.workspace,planId=review.proposal.plan.id;
        const before=current.plans.find(p=>p.id===planId)??null;
        const receipt={id:operationId,kind:'commit',operation:review.proposal.operation,planId,
            approvalFingerprint:review.approvalFingerprint,workspaceRevision:next.revision,
            ...(coachingOperations.has(review.proposal.operation)?{decision:{...decisionMetadata(review,recordedAt),
                ...(reconsider!==undefined?{candidateFingerprint:candidate,reconsiders:reconsider}:{}),
                ...(automaticMinorAdjustment?{automaticMinorAdjustment}:{})}}:{})};
        next.operationJournal=[...structuredClone(journal(current)),receipt];
        // Browser creation and plan acceptance select their resulting plan
        // in the same CAS, not a second write after the review is saved.
        if(selectPlan&&review.proposal.operation==='manage_library_disposition')return fail('LIBRARY_DISPOSITION_MUST_NOT_CHANGE_SELECTION');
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
            if(r?.kind==='commit'&&r.approvalFingerprint===review.approvalFingerprint&&
                r.decision?.reconsiders===approval.reconsideredDeclineId&&
                (automaticMinorRequest===undefined?!r.decision?.automaticMinorAdjustment:
                    sameAutomaticRequest(r.decision?.automaticMinorAdjustment,automaticMinorRequest)))return replay(latest,r);
            return fail('CONCURRENT_WORKSPACE_CHANGE');
        }
        return {status:'transaction_committed',receipt,workspace:next};
    }catch(e){return fail('PERSISTENCE_RESULT_UNKNOWN',String(e?.message??e));}
}
// Invoked by a scheduling/controller owner at a completed boundary. It
// derives the entire candidate internally and the commit re-derives it
// under the real CAS. No per-candidate consent is invented by a view.
export async function commitAutomaticMinorCoachAdjustment(store,request){
    if(!hasStore(store)||!key(request?.operationId)||!key(request.planId)||
        !key(request.blockId)||!validTime(request.asOf)||request.asOf===0)
        return fail('INVALID_AUTOMATIC_MINOR_COACH_REQUEST');
    try{
        const current=await store.read();
        if(!verifyCoachingDecisionLineage(current))return fail('INVALID_OPERATION_JOURNAL');
        const existing=journal(current).find(r=>r.id===request.operationId);
        if(existing)return existing.kind==='commit'&&existing.planId===request.planId&&
            sameAutomaticRequest(existing.decision?.automaticMinorAdjustment,request)?
            replay(current,existing):fail('OPERATION_ID_CONFLICT');
        if(current.revision!==request.expectedWorkspaceRevision)return fail('AUTOMATIC_MINOR_COACH_STALE_OR_ACTIVE');
        if(!activeMinorConsent(journal(current),request.planId))return fail('AUTOMATIC_MINOR_COACH_REVIEWED_CONSENT_REQUIRED');
        const reviewed=await reviewAutomaticMinorCoachAdjustment(current,request);
        if(reviewed.status!=='automatic_minor_coach_ready')return fail(reviewed.reason,reviewed.detail);
        const {review}=reviewed;
        return commitPlanReview(store,review,{accepted:true,fingerprint:review.approvalFingerprint},
            request.operationId,{recordedAt:request.asOf,automaticMinorRequest:request});
    }catch(e){return fail('PERSISTENCE_RESULT_UNKNOWN',String(e?.message??e));}
}
// Read-only discovery of an exact surviving inverse after process restart.
// Expose a receipt, not the prior plan payload or a grant of approval.
export async function readExactPlanUndo(workspace,{workspaceRevision,planId}={}){
    if(!workspace||workspace.revision!==workspaceRevision||workspace.activeWorkout||!key(planId)||!validJournal(workspace))
        return fail('UNDO_SOURCE_CHANGED_OR_EXPIRED');
    const inverse=workspace.operationUndo,commit=journal(workspace).find(r=>r.id===inverse?.commitId);
    if(!inverse||commit?.kind!=='commit'||commit.planId!==planId||inverse.planId!==planId||
        inverse.afterRevision!==workspace.revision||!workspace.plans.some(p=>p.id===planId)||
        await fingerprint(payload(workspace))!==inverse.afterPayloadFingerprint)
        return fail('UNDO_SOURCE_CHANGED_OR_EXPIRED');
    return {status:'plan_undo_available',workspaceRevision,planId,operationId:commit.id,operation:commit.operation,
        approvalFingerprint:commit.approvalFingerprint,mayAutoApply:false};
}
export async function undoPlanCommit(store,request){
    if(!hasStore(store)||!key(request?.operationId)||!key(request.undoId)||
        request.accepted!==true||(request.recordedAt!==undefined&&!validTime(request.recordedAt)))return fail('INVALID_UNDO_REQUEST');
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
            planId:inverse.planId,approvalFingerprint:commit.approvalFingerprint,workspaceRevision:next.revision,
            ...(coachingOperations.has(commit.operation)?{decision:{recordedAt:request.recordedAt??null,resultPlanRevision:actual.revision+1}}:{})};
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

// The journal provides the durable operation ID. Existing exact inverse,
// revision and payload checks remain the only authority to undo it.
export async function undoCoachingDecision(store,request){
    if(!hasStore(store)||!key(request?.planId)||!key(request?.operationId)||request.accepted!==true)
        return fail('EXACT_COACHING_DECISION_UNDO_REQUIRED');
    const w=await store.read();
    if(!validJournal(w))return fail('INVALID_OPERATION_JOURNAL');
    const c=journal(w).find(r=>r.id===request.operationId);
    if(c?.kind!=='commit'||c.planId!==request.planId||!coachingOperations.has(c.operation))
        return fail('EXACT_COACHING_DECISION_UNDO_REQUIRED');
    return undoPlanCommit(store,request);
}

// Explicit decline is a separately consented transaction, not a dismissed
// dialog. Revalidate the full reviewed candidate without persisting it.
const declinableOperations=new Set(['configure_continuous','configure_phase_strategy','advance_continuous']);
export async function declineCoachingReview(store,review,request){
    if(!hasStore(store)||request?.declined!==true||!key(request.operationId)||
        !validTime(request.recordedAt)||request.fingerprint!==review?.approvalFingerprint||
        !declinableOperations.has(review?.proposal?.operation))
        return fail('EXACT_COACHING_DECLINE_REQUIRED');
    try{
        const w=await store.read();
        if(!validJournal(w))return fail('INVALID_OPERATION_JOURNAL');
        const existing=journal(w).find(r=>r.id===request.operationId);
        if(existing)return existing.kind==='decline'&&existing.approvalFingerprint===request.fingerprint?
            {status:'coaching_decline_already_recorded',receipt:structuredClone(existing),workspaceRevision:w.revision}:
            fail('OPERATION_ID_CONFLICT');
        if(w.activeWorkout)return fail('ACTIVE_WORKOUT_LOCK');
        const checked=await applyPlanOperation(w,review,{accepted:true,fingerprint:request.fingerprint});
        if(checked.status!=='operation_applied_for_persistence')return fail(checked.reason,checked.detail);
        const next=structuredClone(w);next.revision++;
        const {resultPlanRevision:proposedPlanRevision,...metadata}=decisionMetadata(review,request.recordedAt);
        const seed=renewalSeed(review);
        const receipt={id:request.operationId,kind:'decline',operation:review.proposal.operation,
            planId:review.proposal.sourcePlanId,approvalFingerprint:request.fingerprint,
            workspaceRevision:next.revision,decision:{...metadata,proposedPlanRevision,candidateFingerprint:await candidateFingerprint(review),
                ...(seed?{renewalSeed:seed}:{})}};
        next.operationJournal=[...structuredClone(journal(w)),receipt];
        const swapped=await store.compareAndSwap({revision:w.revision,fingerprint:await fingerprint(w)},next);
        if(swapped!==true){
            const latest=await store.read(),r=journal(latest).find(e=>e.id===request.operationId);
            if(r?.kind==='decline'&&r.approvalFingerprint===request.fingerprint)
                return {status:'coaching_decline_already_recorded',receipt:structuredClone(r),workspaceRevision:latest.revision};
            return fail('CONCURRENT_WORKSPACE_CHANGE');
        }
        return {status:'coaching_decline_recorded',receipt,workspaceRevision:next.revision};
    }catch(e){return fail('PERSISTENCE_RESULT_UNKNOWN',String(e?.message??e));}
}

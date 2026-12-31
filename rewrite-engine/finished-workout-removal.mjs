import {sourceOf,same} from './plan-document.mjs';
import {validateWorkspace,fingerprint,restoreSavedConstruction} from './plan-operations.mjs';
import {verifyBrowserEngineAuthority} from './browser-engine-authority.mjs';
import {reviewFinishedReceiptRepair,reviewScheduledPerformance,readFreestyleRoutines} from './scheduled-workout.mjs';
import {validGymWorkspace} from './gym-registry.mjs';
import {reviewProgramIntegrity} from './program-integrity.mjs';
import {verifyFinishedWorkoutRemovalJournal} from './finished-workout-removal-journal.mjs';

// Deliberately narrow proof of eligibility, not a removal authorization.
// Unknown metadata, program dependencies and specialized runtime scopes
// are NOT treated as absent merely because no direct ID matches.
const refuse=(reason,detail=null)=>({status:'finished_workout_removal_preflight_unresolved',reason,detail,mayRemove:false,mayAutoApply:false});
const recordFamilies=['coachingReceipts','extensionReceipts','warmupReceipts'];
const allowed=new Set(['revision','plans','activeWorkout','finishedWorkouts',...recordFamilies,
    'gymRegistry','gymRegistryJournal','history','trainingNotes','exerciseFeedbackEvents','profileEvents','injuryEvents',
    'freestyleRoutineEvents','operationJournal','operationUndo','selectedTrainingPlanId','engineAuthority','csvHistoryImports','finishedWorkoutRemovalJournal','finishedWorkoutRemovalUndo']);
const emptyOnly=['history','trainingNotes','exerciseFeedbackEvents','profileEvents','injuryEvents','freestyleRoutineEvents','csvHistoryImports'];
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
// Fixed native programs may coexist only when creation and every scheduled
// issuance/completion are independently accounted for. The source must be
// strictly newer than all scheduled work; no active, edited, migrated,
// specialized or Coach program history is accepted.
async function independentPlannedPrograms(w,catalog,source){
    const scheduled=w.finishedWorkouts.filter(x=>!x.issuance?.freestyle);
    const accounted=new Set();
    let unissued=0,priorCompleted=0;
    const receipts=w.operationJournal??[];
    if(!Array.isArray(receipts)||receipts.length!==w.plans.length||
        new Set(receipts.map(r=>r.id)).size!==receipts.length)return false;
    if(w.selectedTrainingPlanId!==undefined&&!w.plans.some(p=>p.id===w.selectedTrainingPlanId))return false;
    for(const p of w.plans){
        const permitted=['id','revision','policyVersion','preferences','weeks','kind','calendar','constructionRecipe'];
        // A newly generated program now carries its original source and
        // an empty edit list. Keep rejecting edited, foreign or partial
        // documents even when the visible program looks unchanged.
        if(Object.hasOwn(p,'source')||Object.hasOwn(p,'edits')){
            if(!Array.isArray(p.edits)||p.edits.length||!same(p.source,sourceOf(p,'create_program')))return false;
            permitted.push('source','edits');
        }
        if(Object.keys(p).some(k=>!permitted.includes(k))||p.kind!=='program'||
            p.weeks.some(week=>!['planned','issued','completed'].includes(week.status)||week.audit?.status!=='pass')||
            !p.calendar||p.calendar.entries.some(e=>!['planned','completed'].includes(e.status)||
                (e.status==='planned'&&e.workoutId!==undefined)))return false;
        const completed=p.calendar.entries.filter(e=>e.status==='completed');
        if(p.revision!==1+2*completed.length)return false;
        if(!completed.length)unissued++;
        const snapshots=completed.map(e=>({e,x:scheduled.find(x=>x.workoutId===e.workoutId)}));
        if(snapshots.some(({x})=>!x)||new Set(snapshots.map(({x})=>x.workoutId)).size!==snapshots.length)return false;
        snapshots.sort((a,b)=>a.x.issuance.issuedAt-b.x.issuance.issuedAt);
        for(const [index,{e,x}] of snapshots.entries()){
            const session=p.weeks.find(v=>v.id===e.weekId)?.sessions.find(v=>v.dayId===e.dayId);
            if(accounted.has(x.workoutId)||!session||!ordinaryScheduled(x)||
                x.issuance.planId!==p.id||x.issuance.weekId!==e.weekId||x.issuance.dayId!==e.dayId||
                x.issuance.planRevision!==String(1+2*index)||
                !Number.isSafeInteger(x.finishedAt)||!Number.isSafeInteger(source.issuance.issuedAt)||
                x.finishedAt>=source.issuance.issuedAt||
                (index>0&&snapshots[index-1].x.finishedAt>=x.issuance.issuedAt)||
                session.exercises.length!==x.issuance.exercises.length||
                session.exercises.some((v,i)=>{
                    const a=x.issuance.exercises[i];
                    return a.identity.slotId!==v.slotId||a.identity.exerciseId!==v.exerciseId||
                        a.targets.filter(t=>t.kind==='working').length!==v.sets;
                }))return false;
            accounted.add(x.workoutId);
            priorCompleted++;
        }
        const r=receipts.find(x=>x.planId===p.id);
        if(!r||r.kind!=='commit'||r.operation!=='create_program'||!hash(r.approvalFingerprint)||
            !Number.isSafeInteger(r.workspaceRevision)||r.workspaceRevision<1||r.workspaceRevision>=w.revision||
            Object.keys(r).some(k=>!['id','kind','operation','planId','approvalFingerprint','workspaceRevision'].includes(k)))return false;
        const saved=await restoreSavedConstruction(p,catalog);
        if(saved.status!=='saved_construction_ready'||saved.construction.kind!=='automatic')return false;
    }
    const u=w.operationUndo;
    if(u!==undefined&&(!receipts.some(r=>r.id===u.commitId&&r.planId===u.planId&&r.workspaceRevision===u.afterRevision)||
        u.before!==null||u.afterRevision>=w.revision||!hash(u.afterPayloadFingerprint)))return false;
    return accounted.size===scheduled.length?{unissued,priorCompleted}:false;
}
const ordinary=w=>w.issuance?.freestyle?.kind==='authored_unscheduled'&&
    Object.keys(w.issuance.freestyle).every(k=>['schemaVersion','kind','inventory'].includes(k))&&
    !w.executionGroups?.length&&!w.liveAddedExercises?.length&&
    w.rows.length>0&&w.rows.every(r=>r.kind==='working'&&r.status==='performed'&&!!r.actual)&&
    w.events.every(e=>['complete','finish'].includes(e.type))&&
    w.issuance.exercises.every(e=>!e.customCatalog&&!e.technique&&!e.strengthScheme&&!e.percentageProtocol&&!e.deferredPercentage);
// Scheduled snapshots are allowed only as immutable earlier evidence.
// Specialized issuance or event paths need their own dependency proof.
const ordinaryScheduled=w=>!w.issuance?.freestyle&&
    Object.keys(w.issuance).every(k=>['workoutId','planRevision','planId','weekId','dayId','issuedAt','exercises',
        'executionGroups','allowSupersets','effortEvidencePolicy','restTimerPolicy'].includes(k))&&
    !w.executionGroups?.length&&!w.liveAddedExercises?.length&&
    w.rows.length>0&&w.rows.every(r=>r.kind==='working'&&r.status==='performed'&&!!r.actual)&&
    w.events.every(e=>['complete','finish'].includes(e.type))&&
    w.issuance.exercises.every(e=>!e.customCatalog&&!e.technique&&!e.strengthScheme&&!e.percentageProtocol&&
        !e.deferredPercentage&&!e.legacyAdvancedIssuance&&!e.legacyPercentage&&!e.temporaryLoad&&
        !e.interruptionReturn&&!e.amplifierHold&&!e.amplifierReentry&&!e.manualEffort);
export async function reviewFinishedWorkoutRemovalPreflight(workspace,catalog,{workspaceRevision,workoutId,workoutRevision,asOf}={}){
    try{
        if(workspace?.revision!==workspaceRevision)return refuse('REMOVAL_VIEW_STALE');
        if(!validateWorkspace(workspace)||!Array.isArray(workspace.finishedWorkouts)||!Number.isSafeInteger(asOf)||asOf<1||
            typeof workoutId!=='string'||!workoutId||!Number.isSafeInteger(workoutRevision))
            return refuse('REMOVAL_INPUT_INVALID');
        if(workspace.activeWorkout)return refuse('ACTIVE_WORKOUT_LOCK');
        const matches=workspace.finishedWorkouts.filter(w=>w?.workoutId===workoutId);
        if(matches.length!==1||matches[0].revision!==workoutRevision)return refuse('EXACT_REMOVAL_WORKOUT_REQUIRED');
        const source=matches[0];
        const independent=source.issuance?.freestyle&&await independentPlannedPrograms(workspace,catalog,source);
        if(!independent)return refuse('REMOVAL_PROGRAM_DEPENDENCY_REVIEW_REQUIRED');
        if(workspace.finishedWorkouts.some(w=>w.workoutId!==workoutId&&w.finishedAt>=source.finishedAt))
            return refuse('REMOVAL_LATER_WORKOUT_DEPENDENCY');
        if(Object.keys(workspace).some(k=>!allowed.has(k))||emptyOnly.some(k=>workspace[k]!==undefined&&
            (!Array.isArray(workspace[k])||workspace[k].length)))
            return refuse('REMOVAL_OTHER_EVIDENCE_REVIEW_REQUIRED');
        if(workspace.engineAuthority!==undefined&&(workspace.engineAuthority.kind!=='fresh'||!await verifyBrowserEngineAuthority(workspace)))
            return refuse('REMOVAL_ENGINE_AUTHORITY_REVIEW_REQUIRED');
        if(!await verifyFinishedWorkoutRemovalJournal(workspace))return refuse('REMOVAL_JOURNAL_INTEGRITY_REQUIRED');
        if(!validGymWorkspace(workspace)||readFreestyleRoutines(workspace).status!=='freestyle_routines_ready')
            return refuse('REMOVAL_REGISTRY_REVIEW_REQUIRED');
        const ids=new Set(workspace.finishedWorkouts.map(w=>w.workoutId));
        if(ids.size!==workspace.finishedWorkouts.length||recordFamilies.some(k=>!Array.isArray(workspace[k]??[])||
            (workspace[k]??[]).some(r=>!ids.has(r?.workoutId))))
            return refuse('REMOVAL_RECEIPT_COVERAGE_REQUIRED');
        for(const w of workspace.finishedWorkouts){
            if(reviewFinishedReceiptRepair(workspace,w.workoutId).status!=='receipt_repair_not_needed')
                return refuse('REMOVAL_REPLAY_AND_RECEIPTS_REQUIRED',{workoutId:w.workoutId});
            if(!(w.issuance?.freestyle?ordinary(w):ordinaryScheduled(w)))return refuse('REMOVAL_SPECIALIZED_WORKOUT_REVIEW_REQUIRED',{workoutId:w.workoutId});
        }
        const before=reviewScheduledPerformance(workspace);
        const hypothetical=structuredClone(workspace);
        hypothetical.finishedWorkouts=hypothetical.finishedWorkouts.filter(w=>w.workoutId!==workoutId);
        const counts={};
        for(const k of recordFamilies){
            const old=hypothetical[k]??[];
            if(Object.hasOwn(hypothetical,k))hypothetical[k]=old.filter(r=>r.workoutId!==workoutId);
            counts[k]=old.length-(hypothetical[k]??[]).length;
        }
        for(const w of hypothetical.finishedWorkouts){
            if(reviewFinishedReceiptRepair(hypothetical,w.workoutId).status!=='receipt_repair_not_needed')
                return refuse('REMOVAL_REMAINING_EVIDENCE_UNRESOLVED');
        }
        const after=reviewScheduledPerformance(hypothetical);
        const originalIntegrity=await reviewProgramIntegrity(workspace,catalog,{workspaceRevision,asOf});
        const integrity=await reviewProgramIntegrity(hypothetical,catalog,{workspaceRevision,asOf});
        if(before.status!=='performance_review'||after.status!=='performance_review'||
            before.historyCoverage?.scope!=='available_replay_history'||after.historyCoverage?.scope!=='available_replay_history'||
            integrity.status!=='program_integrity_ready'||integrity.summary?.needsReview!==0||integrity.summary?.unavailable!==0||
            JSON.stringify(originalIntegrity)!==JSON.stringify(integrity))
            return refuse('REMOVAL_RECORD_COMPARISON_UNRESOLVED');
        const comparison={before:{workouts:workspace.finishedWorkouts.length,recordScopes:Object.keys(before.records).length,recordEvents:before.events.length},
            after:{workouts:hypothetical.finishedWorkouts.length,recordScopes:Object.keys(after.records).length,recordEvents:after.events.length}};
        const proof={policyVersion:'standalone-removal-preflight-v1',workspaceRevision,workoutId,workoutRevision,
            independentPlannedPrograms:independent.unissued,independentEarlierScheduledWorkouts:independent.priorCompleted,freshAuthorityVerified:workspace.engineAuthority?.kind==='fresh',
            snapshotFingerprint:await fingerprint(source),workspaceFingerprint:await fingerprint(workspace),
            receiptsRemoved:counts,comparison};
        return {status:'finished_workout_removal_preflight_ready',proof,preflightFingerprint:await fingerprint(proof),
            scope:independent.priorCompleted?'latest_ordinary_standalone_independent_earlier_scheduled_workouts':workspace.plans.length?'latest_ordinary_standalone_independent_unissued_programs':'latest_ordinary_standalone_no_program_or_other_evidence',mayRemove:false,mayAutoApply:false,
            priorIssuancePreserved:true,notifyNewPR:false};
    }catch{return refuse('REMOVAL_PREFLIGHT_UNRESOLVED');}
}

// Only this exact reviewed transaction may change active history. The
// retained inverse is bounded to one workout and its original positions.
const journal=w=>w.finishedWorkoutRemovalJournal??[];
const withoutUndo=w=>{const {finishedWorkoutRemovalUndo,...rest}=w;return rest;};
const key=v=>typeof v==='string'&&v.length>0&&v.length<=160;
const fail=reason=>({status:'finished_workout_removal_unresolved',reason,mayAutoApply:false});
const seal=async body=>({...body,integrityFingerprint:await fingerprint(body)});
export async function reviewFinishedWorkoutRemoval(w,catalog,request){
    const preflight=await reviewFinishedWorkoutRemovalPreflight(w,catalog,request);
    if(preflight.status!=='finished_workout_removal_preflight_ready')return preflight;
    if(journal(w).length>=999)return fail('REMOVAL_JOURNAL_LIMIT');
    const proposal={...preflight.proof,policyVersion:'standalone-workout-removal-v1',
        retainsLatestUndo:true,retainsIdentityReservation:true,notifyNewPR:false,mayAutoApply:false};
    return {status:'finished_workout_removal_review',proposal,approvalFingerprint:await fingerprint(proposal)};
}
function retainedRows(w,id){
    return {snapshot:{index:w.finishedWorkouts.findIndex(x=>x.workoutId===id),value:structuredClone(w.finishedWorkouts.find(x=>x.workoutId===id))},
        receipts:Object.fromEntries(recordFamilies.map(k=>[k,(w[k]??[]).flatMap((r,index)=>r.workoutId===id?[{index,value:structuredClone(r)}]:[])]))};
}
export async function commitFinishedWorkoutRemoval(store,catalog,{request,review,approval,operationId}={}){
    if(!key(operationId)||approval?.accepted!==true||approval.fingerprint!==review?.approvalFingerprint)return fail('EXACT_REMOVAL_APPROVAL_REQUIRED');
    try{
        const w=await store.read();
        if(!await verifyFinishedWorkoutRemovalJournal(w))return fail('REMOVAL_JOURNAL_INTEGRITY_REQUIRED');
        const prior=journal(w).find(r=>r.operationId===operationId);
        if(prior)return prior.kind==='remove'&&prior.approvalFingerprint===approval.fingerprint?
            {status:'finished_workout_removal_already_applied',receipt:prior,workspaceRevision:w.revision,notifyNewPR:false}:fail('REMOVAL_OPERATION_ID_CONFLICT');
        const fresh=await reviewFinishedWorkoutRemoval(w,catalog,request);
        if(fresh.status!=='finished_workout_removal_review')return fresh;
        if(fresh.approvalFingerprint!==approval.fingerprint||await fingerprint(review.proposal)!==fresh.approvalFingerprint)
            return fail('EXACT_REMOVAL_APPROVAL_REQUIRED');
        const id=fresh.proposal.workoutId,retained=retainedRows(w,id),next=structuredClone(w);
        next.revision++;
        next.finishedWorkouts=next.finishedWorkouts.filter(r=>r.workoutId!==id);
        for(const k of recordFamilies)if(Object.hasOwn(next,k))next[k]=next[k].filter(r=>r.workoutId!==id);
        const receipt=await seal({kind:'remove',operationId,workoutId:id,workspaceRevision:next.revision,
            snapshotFingerprint:fresh.proposal.snapshotFingerprint,retainedFingerprint:await fingerprint(retained),
            approvalFingerprint:fresh.approvalFingerprint});
        next.finishedWorkoutRemovalJournal=[...journal(w),receipt];
        delete next.finishedWorkoutRemovalUndo;
        next.finishedWorkoutRemovalUndo={removalId:operationId,workoutId:id,retained,afterRevision:next.revision,
            afterFingerprint:await fingerprint(withoutUndo(next))};
        if(!await verifyFinishedWorkoutRemovalJournal(next))return fail('REMOVAL_RESULT_INTEGRITY_REQUIRED');
        if(!await store.compareAndSwap({revision:w.revision,fingerprint:fresh.proposal.workspaceFingerprint},next)){
            const latest=await store.read(),r=journal(latest).find(e=>e.operationId===operationId);
            if(await verifyFinishedWorkoutRemovalJournal(latest)&&r?.kind==='remove'&&r.approvalFingerprint===approval.fingerprint)
                return {status:'finished_workout_removal_already_applied',receipt:r,workspaceRevision:latest.revision,notifyNewPR:false};
            return fail('REMOVAL_WORKSPACE_CHANGED');
        }
        return {status:'finished_workout_removed',receipt,workspaceRevision:next.revision,notifyNewPR:false};
    }catch{return fail('PERSISTENCE_RESULT_UNKNOWN');}
}
export async function reviewFinishedWorkoutRemovalUndo(w,{workspaceRevision,removalId}={}){
    if(w?.revision!==workspaceRevision||w.activeWorkout||!await verifyFinishedWorkoutRemovalJournal(w))return fail('REMOVAL_UNDO_STALE_OR_INVALID');
    const inverse=w.finishedWorkoutRemovalUndo;
    if(!inverse||inverse.removalId!==removalId||inverse.afterRevision!==w.revision||
        inverse.afterFingerprint!==await fingerprint(withoutUndo(w)))return fail('REMOVAL_UNDO_EXPIRED');
    const proposal={policyVersion:'standalone-workout-removal-undo-v1',workspaceRevision,removalId,workoutId:inverse.workoutId,
        workspaceFingerprint:await fingerprint(w),retainedFingerprint:await fingerprint(inverse.retained),mayAutoApply:false,notifyNewPR:false};
    return {status:'finished_workout_removal_undo_review',proposal,approvalFingerprint:await fingerprint(proposal)};
}
export async function commitFinishedWorkoutRemovalUndo(store,{request,review,approval,operationId}={}){
    if(!key(operationId)||approval?.accepted!==true||approval.fingerprint!==review?.approvalFingerprint)return fail('EXACT_REMOVAL_UNDO_APPROVAL_REQUIRED');
    try{
        const w=await store.read();
        if(!await verifyFinishedWorkoutRemovalJournal(w))return fail('REMOVAL_JOURNAL_INTEGRITY_REQUIRED');
        const prior=journal(w).find(r=>r.operationId===operationId);
        if(prior)return prior.kind==='undo'&&prior.approvalFingerprint===approval.fingerprint?
            {status:'finished_workout_removal_undo_already_applied',receipt:prior,workspaceRevision:w.revision,notifyNewPR:false}:fail('REMOVAL_OPERATION_ID_CONFLICT');
        const fresh=await reviewFinishedWorkoutRemovalUndo(w,request);
        if(fresh.status!=='finished_workout_removal_undo_review')return fresh;
        if(fresh.approvalFingerprint!==approval.fingerprint||await fingerprint(review.proposal)!==fresh.approvalFingerprint)
            return fail('EXACT_REMOVAL_UNDO_APPROVAL_REQUIRED');
        const next=structuredClone(w),inverse=next.finishedWorkoutRemovalUndo,{snapshot,receipts}=inverse.retained;
        next.finishedWorkouts.splice(snapshot.index,0,snapshot.value);
        for(const k of recordFamilies)for(const {index,value} of receipts[k])next[k].splice(index,0,value);
        next.revision++;
        delete next.finishedWorkoutRemovalUndo;
        const receipt=await seal({kind:'undo',operationId,removalId:inverse.removalId,workoutId:inverse.workoutId,
            workspaceRevision:next.revision,approvalFingerprint:fresh.approvalFingerprint});
        next.finishedWorkoutRemovalJournal.push(receipt);
        if(!await verifyFinishedWorkoutRemovalJournal(next)||reviewFinishedReceiptRepair(next,inverse.workoutId).status!=='receipt_repair_not_needed'||
            reviewScheduledPerformance(next).status!=='performance_review')return fail('REMOVAL_UNDO_RESULT_INTEGRITY_REQUIRED');
        if(!await store.compareAndSwap({revision:w.revision,fingerprint:fresh.proposal.workspaceFingerprint},next)){
            const latest=await store.read(),r=journal(latest).find(e=>e.operationId===operationId);
            if(await verifyFinishedWorkoutRemovalJournal(latest)&&r?.kind==='undo'&&r.approvalFingerprint===approval.fingerprint)
                return {status:'finished_workout_removal_undo_already_applied',receipt:r,workspaceRevision:latest.revision,notifyNewPR:false};
            return fail('REMOVAL_WORKSPACE_CHANGED');
        }
        return {status:'finished_workout_removal_undone',receipt,workspaceRevision:next.revision,notifyNewPR:false};
    }catch{return fail('PERSISTENCE_RESULT_UNKNOWN');}
}

// A durable cold-reopen projection, never a substitute for the exact
// reviewed inverse. Retained snapshots stay outside UI history.
export async function readFinishedWorkoutRemovals(w,{workspaceRevision,offset=0,limit=20}={}){
    if(w?.revision!==workspaceRevision||!Number.isSafeInteger(offset)||offset<0||
        !Number.isSafeInteger(limit)||limit<1||limit>50||!await verifyFinishedWorkoutRemovalJournal(w))
        return fail('REMOVAL_HISTORY_STALE_OR_INVALID');
    const rows=journal(w),entries=[];
    for(const r of rows.filter(e=>e.kind==='remove')){
        const undo=rows.find(e=>e.kind==='undo'&&e.removalId===r.operationId);
        const eligible=!undo&&(await reviewFinishedWorkoutRemovalUndo(w,{workspaceRevision,removalId:r.operationId})).status==='finished_workout_removal_undo_review';
        entries.push({removalId:r.operationId,workoutId:r.workoutId,outcome:undo?'undone':'removed',
            workspaceRevision:r.workspaceRevision,undoRevision:undo?.workspaceRevision??null,mayUndo:!!eligible});
    }
    entries.reverse();
    return {status:'finished_workout_removal_history_ready',workspaceRevision,total:entries.length,offset,limit,
        entries:entries.slice(offset,offset+limit),hasMore:offset+limit<entries.length};
}

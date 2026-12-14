import {fingerprint} from './plan-operations.mjs';
import {restoreWorkout} from './session-runtime.mjs';
import {reviewInjuryRestrictions} from './injury-journal.mjs';
import {applyScheduledWorkoutEvent,applyClockedScheduledTraining,reviewScheduledWorkoutClock} from './scheduled-workout.mjs';

const key=s=>typeof s==='string'&&s.length>0&&s.length<=80;
const fail=(reason,detail=null)=>({status:'injury_adjustment_unresolved',reason,detail});
const validJournal=j=>Array.isArray(j)&&j.length<=5000&&new Set(j.map(x=>x?.operationId)).size===j.length&&
    j.every(x=>key(x?.operationId)&&['apply','undo'].includes(x.action)&&
        typeof x.workoutId==='string'&&typeof x.approvalFingerprint==='string'&&
        Array.isArray(x.rowIds)&&x.rowIds.length>0&&new Set(x.rowIds).size===x.rowIds.length&&
        x.rowIds.every(r=>typeof r==='string'&&r.length>0)&&
        Array.isArray(x.eventIds)&&x.eventIds.length===x.rowIds.length&&
        x.eventIds.every((id,i)=>id==='injury:'+x.operationId+':'+i)&&
        Number.isSafeInteger(x.workoutRevision)&&x.workoutRevision>=x.rowIds.length&&
        (x.action==='apply'?x.sourceOperationId===null:key(x.sourceOperationId)));
export function validInjuryAdjustmentJournal(workspace){
    const journal=workspace?.injuryAdjustmentJournal??[];
    if(!validJournal(journal))return false;
    const applied=new Map(),undone=new Set();
    for(const x of journal){
        if(x.action==='apply')applied.set(x.operationId,x);
        else{
            const source=applied.get(x.sourceOperationId);
            if(!source||undone.has(x.sourceOperationId)||source.workoutId!==x.workoutId||
                JSON.stringify([...source.rowIds].reverse())!==JSON.stringify(x.rowIds))return false;
            undone.add(x.sourceOperationId);
        }
    }
    return true;
}
// Journal receipts must reference real replayable workout events, not
// just a structurally plausible list of row IDs.
export function verifyInjuryAdjustmentHistory(workspace){
    if(!validInjuryAdjustmentJournal(workspace))return false;
    if(!workspace||workspace.finishedWorkouts!==undefined&&!Array.isArray(workspace.finishedWorkouts))return false;
    const snapshots=[...(workspace.finishedWorkouts??[]),...(workspace.activeWorkout?[workspace.activeWorkout]:[])],cache=new Map();
    for(const receipt of workspace.injuryAdjustmentJournal??[]){
        if(!cache.has(receipt.workoutId)){
            const matches=snapshots.filter(w=>w?.workoutId===receipt.workoutId);
            if(matches.length!==1)return false;
            const replay=restoreWorkout(matches[0]);
            if(replay.status!=='session_ready')return false;
            cache.set(receipt.workoutId,replay.state.events);
        }
        const events=cache.get(receipt.workoutId),first=events.findIndex(e=>e.id===receipt.eventIds[0]);
        if(first<0||receipt.eventIds.some((id,i)=>{
            const e=events[first+i];return !e||e.id!==id||e.rowId!==receipt.rowIds[i]||
                e.type!==(receipt.action==='apply'?'skip':'undo')||e.expectedRevision!==receipt.workoutRevision-receipt.eventIds.length+i;
        }))return false;
    }
    return true;
}
// An explicit clock recovery changes timing authority, not the skipped work.
// Only a contiguous, replay-verified clock-only suffix may bridge the source
// revision. All other workout events still invalidate this narrow Undo.
function unchangedAdjustment(state,source,journal){
    if(!source||source.action!=='apply'||source.workoutId!==state.workoutId||
        journal.some(x=>x.sourceOperationId===source.operationId))return false;
    const first=state.events.findIndex(e=>e.id===source.eventIds[0]);
    if(first<0||source.eventIds.some((id,i)=>state.events[first+i]?.id!==id))return false;
    const suffix=state.events.slice(first+source.eventIds.length);
    return state.revision===source.workoutRevision+suffix.length&&
        suffix.every((e,i)=>e.type==='recover_clock'&&e.approved===true&&
            e.expectedRevision===source.workoutRevision+i)&&
        source.rowIds.every(id=>state.rows.some(r=>r.id===id&&r.status==='skipped'));
}
// Keep the dashboard capability and the operation's eligibility in agreement.
export function latestUndoableInjuryAdjustment(workspace){
    if(!verifyInjuryAdjustmentHistory(workspace))return null;
    const replay=restoreWorkout(workspace.activeWorkout);
    if(replay.status!=='session_ready'||replay.state.status!=='active')return null;
    const journal=workspace.injuryAdjustmentJournal??[],source=journal.at(-1);
    return unchangedAdjustment(replay.state,source,journal)?source.operationId:null;
}
export async function reviewInjuryAdjustment(workspace,request,exerciseParts){
    try{
        const journal=workspace?.injuryAdjustmentJournal??[];
        if(workspace?.legacyPercentageShadow===true||workspace?.activeWorkout?.issuance?.legacyPercentageShadow===true)
            return fail('LEGACY_PERCENTAGE_SHADOW_PERSISTENCE_FORBIDDEN');
        if(!verifyInjuryAdjustmentHistory(workspace)||journal.length>=5000||
            !key(request?.operationId)||!['apply','undo'].includes(request.action)||
            journal.some(x=>x.operationId===request.operationId))return fail('INVALID_ADJUSTMENT_REQUEST');
        if(request.expectedWorkspaceRevision!==workspace.revision)return fail('STALE_WORKSPACE');
        const replay=restoreWorkout(workspace.activeWorkout);
        if(replay.status!=='session_ready'||replay.state.status!=='active')return fail('ACTIVE_WORKOUT_REQUIRED');
        const state=replay.state;let rowIds=[],slots=[],sourceOperationId=null;
        if(request.action==='apply'){
            const selected=request.slotIds;
            if(!Array.isArray(selected)||!selected.length||new Set(selected).size!==selected.length)
                return fail('EXPLICIT_AFFECTED_SLOT_SELECTION_REQUIRED');
            const reviewed=reviewInjuryRestrictions(workspace,exerciseParts);
            if(reviewed.status!=='injury_restrictions_review')return reviewed;
            slots=selected.map(id=>reviewed.slots.find(x=>x.slotId===id));
            if(slots.some(s=>!s||s.impact==='monitor'||s.structuredProtocolReviewRequired))
                return fail('AFFECTED_SLOT_OR_STRUCTURED_PROTOCOL_REVIEW_REQUIRED');
            // Skip only reviewed pending work. If no work remains, pending
            // warmups are omitted too. Existing time-limit skips remain untouched.
            rowIds=slots.flatMap(s=>[...(s.impact==='skip'?s.pendingWarmupRowIds:[]),...s.proposedSkipRowIds]);
        }else{
            const source=journal.find(x=>x.operationId===request.sourceOperationId&&x.action==='apply');
            if(!unchangedAdjustment(state,source,journal))
                return fail('UNDO_REQUIRES_LATEST_UNCHANGED_ADJUSTMENT');
            sourceOperationId=source.operationId;rowIds=[...source.rowIds].reverse();
        }
        if(!rowIds.length||new Set(rowIds).size!==rowIds.length)return fail('NO_REMAINING_WORK_TO_CHANGE');
        const proposal={policyVersion:'injury-adjustment-v1',operationId:request.operationId,action:request.action,
            sourceOperationId,workspaceRevision:workspace.revision,workspaceFingerprint:await fingerprint(workspace),
            workoutId:state.workoutId,workoutRevision:state.revision,slots,rowIds,mayAutoApply:false};
        return {status:'injury_adjustment_review',proposal,approvalFingerprint:await fingerprint(proposal)};
    }catch{return fail('INVALID_ADJUSTMENT_REVIEW');}
}
export async function applyInjuryAdjustment(workspace,{request,review,approval,exerciseParts,clockSample,at}={}){
    try{
        if(workspace?.legacyPercentageShadow===true||workspace?.activeWorkout?.issuance?.legacyPercentageShadow===true)
            return fail('LEGACY_PERCENTAGE_SHADOW_PERSISTENCE_FORBIDDEN');
        if(!verifyInjuryAdjustmentHistory(workspace))return fail('INVALID_ADJUSTMENT_JOURNAL');
        const old=workspace.injuryAdjustmentJournal??[],prior=old.find(x=>x.operationId===request?.operationId);
        if(prior)return request.action===prior.action&&(request.action==='apply'?
            JSON.stringify(request.slotIds)===JSON.stringify(review?.proposal?.slots?.map(s=>s.slotId)):
            request.sourceOperationId===prior.sourceOperationId)&&
            review?.approvalFingerprint===prior.approvalFingerprint&&approval?.accepted===true&&
            approval.fingerprint===prior.approvalFingerprint&&
            await fingerprint(review.proposal)===prior.approvalFingerprint?
            {status:'injury_adjustment_already_applied',workspace,receipt:structuredClone(prior)}:fail('ADJUSTMENT_ID_CONFLICT');
        const fresh=await reviewInjuryAdjustment(workspace,request,exerciseParts);
        if(fresh.status!=='injury_adjustment_review')return fresh;
        if(approval?.accepted!==true||approval.fingerprint!==fresh.approvalFingerprint||
            review?.approvalFingerprint!==fresh.approvalFingerprint||
            await fingerprint(review.proposal)!==fresh.approvalFingerprint)return fail('EXACT_ADJUSTMENT_APPROVAL_REQUIRED');
        const p=fresh.proposal,clocked=workspace.workoutClockAnchor!==undefined||clockSample!==undefined;
        let now=at;
        if(clocked){
            const clock=reviewScheduledWorkoutClock(workspace,clockSample);
            if(clock.status!=='workout_clock_ready')return fail(clock.reason,clock);
            now=clock.logicalNow;
        }
        if(!Number.isSafeInteger(now)||now<workspace.activeWorkout.lastEventAt)return fail('EXACT_EVENT_TIME_REQUIRED');
        let next=workspace;const eventIds=[];
        for(const [i,rowId] of p.rowIds.entries()){
            const event={id:'injury:'+p.operationId+':'+i,workoutId:p.workoutId,
                expectedRevision:next.activeWorkout.revision,type:p.action==='undo'?'undo':'skip',rowId,at:now};
            const q={expectedWorkspaceRevision:next.revision,event};
            const r=clocked?applyClockedScheduledTraining(next,{...q,clockSample},'event'):applyScheduledWorkoutEvent(next,q);
            if(r.status!=='training_ready'||r.reason==='ALREADY_APPLIED')return fail('ADJUSTMENT_EVENT_REFUSED',r.reason);
            eventIds.push(event.id);next=r.workspace;
        }
        const receipt={operationId:p.operationId,action:p.action,sourceOperationId:p.sourceOperationId,
            workoutId:p.workoutId,approvalFingerprint:fresh.approvalFingerprint,rowIds:p.rowIds,eventIds,
            workoutRevision:next.activeWorkout.revision};
        // Internal event reductions advance the workout revision per row.
        // The durable workspace CAS owns one revision per atomic batch.
        next={...next,revision:workspace.revision+1,injuryAdjustmentJournal:[...structuredClone(old),receipt]};
        if(!verifyInjuryAdjustmentHistory(next))return fail('INVALID_ADJUSTMENT_RESULT');
        return {status:'injury_adjustment_ready',workspace:next,receipt};
    }catch{return fail('ADJUSTMENT_APPLICATION_UNRESOLVED');}
}
export async function commitInjuryAdjustment(store,args){
    if(typeof store?.read!=='function'||typeof store?.compareAndSwap!=='function')return fail('ADJUSTMENT_STORE_REQUIRED');
    try{
        args=structuredClone(args);const w=await store.read(),r=await applyInjuryAdjustment(w,args);
        if(r.status!=='injury_adjustment_ready')return r;
        if(await store.compareAndSwap({revision:w.revision,fingerprint:await fingerprint(w)},r.workspace))return r;
        const retry=await applyInjuryAdjustment(await store.read(),args);
        return retry.status==='injury_adjustment_already_applied'?retry:fail('CONCURRENT_WORKSPACE_CHANGE');
    }catch{return fail('PERSISTENCE_RESULT_UNKNOWN');}
}

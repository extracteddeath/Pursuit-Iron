import {fingerprint} from './plan-operations.mjs';
import {restoreWorkout} from './session-runtime.mjs';
import {reviewInjuryRestrictions,readInjuryJournal} from './injury-journal.mjs';
import {applyScheduledWorkoutEvent,applyClockedScheduledTraining,reviewScheduledWorkoutClock,reviewScheduledRemainingWorkingLoad} from './scheduled-workout.mjs';

const key=s=>typeof s==='string'&&s.length>0&&s.length<=80;
const fail=(reason,detail=null)=>({status:'injury_adjustment_unresolved',reason,detail});
const loadAction=a=>a==='reduce_load'||a==='undo_load';
const applyAction=a=>a==='apply'||a==='reduce_load';
const eventIdFor=(action,id,i)=>(loadAction(action)?'injury-load:':'injury:')+id+':'+i;
const validJournal=j=>Array.isArray(j)&&j.length<=5000&&new Set(j.map(x=>x?.operationId)).size===j.length&&
    j.every(x=>key(x?.operationId)&&['apply','undo','reduce_load','undo_load'].includes(x.action)&&
        typeof x.workoutId==='string'&&typeof x.approvalFingerprint==='string'&&
        Array.isArray(x.rowIds)&&x.rowIds.length>0&&new Set(x.rowIds).size===x.rowIds.length&&
        x.rowIds.every(r=>typeof r==='string'&&r.length>0)&&
        Array.isArray(x.eventIds)&&x.eventIds.length===(loadAction(x.action)?1:x.rowIds.length)&&
        x.eventIds.every((id,i)=>id===eventIdFor(x.action,x.operationId,i))&&
        Number.isSafeInteger(x.workoutRevision)&&x.workoutRevision>=x.eventIds.length&&
        (applyAction(x.action)?x.sourceOperationId===null:key(x.sourceOperationId)));
export function validInjuryAdjustmentJournal(workspace){
    const journal=workspace?.injuryAdjustmentJournal??[];
    if(!validJournal(journal))return false;
    const applied=new Map(),undone=new Set();
    for(const x of journal){
        if(applyAction(x.action))applied.set(x.operationId,x);
        else{
            const source=applied.get(x.sourceOperationId);
            if(!source||undone.has(x.sourceOperationId)||source.workoutId!==x.workoutId||
                (x.action==='undo_load'?source.action!=='reduce_load':source.action!=='apply')||
                JSON.stringify(x.action==='undo_load'?source.rowIds:[...source.rowIds].reverse())!==JSON.stringify(x.rowIds))return false;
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
        if(loadAction(receipt.action)){
            const e=events[first];
            if(!e||e.approved!==true||e.expectedRevision!==receipt.workoutRevision-1)return false;
            if(receipt.action==='reduce_load'){
                if(e.type!=='level_remaining'||e.review?.status!=='remaining_working_load_review'||
                    !e.review.changes.every(c=>c.changed&&c.target.load>0&&c.target.load<c.before.load)||
                    JSON.stringify(e.review.changes.map(c=>c.rowId))!==JSON.stringify(receipt.rowIds))return false;
            }else{
                const source=(workspace.injuryAdjustmentJournal??[]).find(x=>x.operationId===receipt.sourceOperationId);
                if(e.type!=='undo_level_remaining'||e.sourceEventId!==source?.eventIds[0])return false;
            }
            continue;
        }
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
// Athlete-chosen load only. This is not a medical safety or capacity estimate.
// Keep sharp pain/stop reports, unresolved stock, warmups and special
// protocols outside this first ordinary, registered, working-set slice.
function reviewLoadReduction(workspace,state,request,exerciseParts){
    if(workspace.gymRegistry===undefined||state.issuance.freestyle||state.issuance.peakEvent||
        state.issuance.shortSession||state.issuance.temporarySession||state.issuance.interruptionReturn)
        return fail('INJURY_LOAD_REQUIRES_REGISTERED_ORDINARY_WORKOUT');
    if(!Array.isArray(request.slotIds)||request.slotIds.length!==1||!Number.isFinite(request.load)||request.load<=0)
        return fail('EXPLICIT_SINGLE_SLOT_AND_LOWER_LOAD_REQUIRED');
    const slotId=request.slotIds[0],reviewed=reviewInjuryRestrictions(workspace,exerciseParts);
    if(reviewed.status!=='injury_restrictions_review')return reviewed;
    const slot=reviewed.slots.find(s=>s.slotId===slotId),journal=readInjuryJournal(workspace);
    if(!slot||slot.impact!=='reduce'||slot.structuredProtocolReviewRequired||
        journal.status!=='injury_journal_ready'||journal.active.some(e=>slot.injuryEventIds.includes(e.id)&&e.report.level==='sharp'))
        return fail('INJURY_LOAD_REQUIRES_REDUCE_REPORT_NOT_STOP_OR_STRUCTURED');
    const ex=state.issuance.exercises.find(e=>e.identity.slotId===slotId),rows=state.rows.filter(r=>r.identity.slotId===slotId);
    if(!ex||!['hypertrophy_compound','hypertrophy_isolation'].includes(ex.role)||ex.temporaryLoad||ex.amplifierHold||ex.amplifierReentry||
        rows.some(r=>r.kind==='warmup'&&r.status==='pending'||r.kind==='extension'||r.manualSupplementalSet)||
        rows.some(r=>r.kind==='working'&&r.status==='pending'&&(r.target.owner!=='prescription'||r.target.load!==r.issuedTarget.load||
            r.levelDraft||r.acceptedLiveAdvice||!Number.isFinite(r.target.load)||request.load>=r.target.load)))
        return fail('INJURY_LOAD_REQUIRES_UNCHANGED_LOWER_PENDING_WORK');
    const last=rows.filter(r=>r.kind==='working'&&r.status==='performed').sort((a,b)=>b.completedAt-a.completedAt)[0];
    if(last&&(last.actual?.unit!==ex.unit||!Number.isFinite(last.actual.load)||request.load>=last.actual.load))
        return fail('INJURY_LOAD_MUST_BE_BELOW_LAST_ACTUAL');
    const level=reviewScheduledRemainingWorkingLoad(workspace,{expectedWorkspaceRevision:workspace.revision,
        expectedRevision:state.revision,slotId,load:request.load});
    if(level.status!=='remaining_working_load_review')return level;
    if(level.changes.some(c=>!c.changed||c.target.load>=c.before.load))return fail('INJURY_LOAD_MUST_REDUCE_EVERY_PENDING_SET');
    return {status:'injury_load_review_ready',slot,level};
}
function unchangedLoadAdjustment(state,source,journal){
    if(!source||source.action!=='reduce_load'||source.workoutId!==state.workoutId||
        journal.some(x=>x.sourceOperationId===source.operationId))return false;
    const i=state.events.findIndex(e=>e.id===source.eventIds[0]),event=state.events[i];
    if(i<0||event?.type!=='level_remaining')return false;
    const suffix=state.events.slice(i+1);
    return state.revision===source.workoutRevision+suffix.length&&
        suffix.every((e,j)=>e.type==='recover_clock'&&e.approved===true&&e.expectedRevision===source.workoutRevision+j)&&
        event.review.changes.every(c=>{
            const row=state.rows.find(r=>r.id===c.rowId);
            return row?.status==='pending'&&!row.levelDraft&&
                JSON.stringify(row.target)===JSON.stringify({...c.before,...c.target,owner:'manual',kind:'working'});
        });
}
export function latestUndoableInjuryLoadAdjustment(workspace){
    if(!verifyInjuryAdjustmentHistory(workspace))return null;
    const replay=restoreWorkout(workspace.activeWorkout);
    if(replay.status!=='session_ready'||replay.state.status!=='active')return null;
    const journal=workspace.injuryAdjustmentJournal??[],source=journal.at(-1);
    return unchangedLoadAdjustment(replay.state,source,journal)?source.operationId:null;
}
export async function reviewInjuryAdjustment(workspace,request,exerciseParts){
    try{
        const journal=workspace?.injuryAdjustmentJournal??[];
        if(workspace?.legacyPercentageShadow===true||workspace?.activeWorkout?.issuance?.legacyPercentageShadow===true)
            return fail('LEGACY_PERCENTAGE_SHADOW_PERSISTENCE_FORBIDDEN');
        if(!verifyInjuryAdjustmentHistory(workspace)||journal.length>=5000||
            !key(request?.operationId)||!['apply','undo','reduce_load','undo_load'].includes(request.action)||
            journal.some(x=>x.operationId===request.operationId))return fail('INVALID_ADJUSTMENT_REQUEST');
        if(request.expectedWorkspaceRevision!==workspace.revision)return fail('STALE_WORKSPACE');
        const replay=restoreWorkout(workspace.activeWorkout);
        if(replay.status!=='session_ready'||replay.state.status!=='active')return fail('ACTIVE_WORKOUT_REQUIRED');
        const state=replay.state;let rowIds=[],slots=[],sourceOperationId=null,loadReview;
        if(request.action==='reduce_load'){
            const result=reviewLoadReduction(workspace,state,request,exerciseParts);
            if(result.status!=='injury_load_review_ready')return result;
            slots=[result.slot];loadReview=result.level;rowIds=loadReview.changes.map(c=>c.rowId);
        }else if(request.action==='undo_load'){
            const source=journal.find(x=>x.operationId===request.sourceOperationId);
            if(!unchangedLoadAdjustment(state,source,journal))return fail('UNDO_REQUIRES_LATEST_UNCHANGED_ADJUSTMENT');
            sourceOperationId=source.operationId;rowIds=[...source.rowIds];
            loadReview={sourceEventId:source.eventIds[0]};
        }else if(request.action==='apply'){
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
        const proposal={policyVersion:loadAction(request.action)?'injury-load-adjustment-v1':'injury-adjustment-v1',operationId:request.operationId,action:request.action,
            sourceOperationId,workspaceRevision:workspace.revision,workspaceFingerprint:await fingerprint(workspace),
            workoutId:state.workoutId,workoutRevision:state.revision,slots,rowIds,
            ...(loadReview?{loadReview,athleteSelectedLoad:true,medicalSafetyEstablished:false}:{}),mayAutoApply:false};
        return {status:'injury_adjustment_review',proposal,approvalFingerprint:await fingerprint(proposal)};
    }catch{return fail('INVALID_ADJUSTMENT_REVIEW');}
}
export async function applyInjuryAdjustment(workspace,{request,review,approval,exerciseParts,clockSample,at}={}){
    try{
        if(workspace?.legacyPercentageShadow===true||workspace?.activeWorkout?.issuance?.legacyPercentageShadow===true)
            return fail('LEGACY_PERCENTAGE_SHADOW_PERSISTENCE_FORBIDDEN');
        if(!verifyInjuryAdjustmentHistory(workspace))return fail('INVALID_ADJUSTMENT_JOURNAL');
        const old=workspace.injuryAdjustmentJournal??[],prior=old.find(x=>x.operationId===request?.operationId);
        if(prior)return request.action===prior.action&&(applyAction(request.action)?
            JSON.stringify(request.slotIds)===JSON.stringify(review?.proposal?.slots?.map(s=>s.slotId))&&
                (request.action!=='reduce_load'||request.load===review?.proposal?.loadReview?.load):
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
        for(const [i,rowId] of (loadAction(p.action)?[null]:p.rowIds).entries()){
            const event={id:eventIdFor(p.action,p.operationId,i),workoutId:p.workoutId,
                expectedRevision:next.activeWorkout.revision,at:now,
                ...(p.action==='reduce_load'?{type:'level_remaining',review:p.loadReview,approved:true}:
                    p.action==='undo_load'?{type:'undo_level_remaining',sourceEventId:p.loadReview.sourceEventId,approved:true}:
                    {type:p.action==='undo'?'undo':'skip',rowId})};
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

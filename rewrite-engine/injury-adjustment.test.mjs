import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {applyClockedScheduledTraining,applyScheduledWorkoutEvent,startScheduledWorkout,reviewScheduledWorkoutClock,reviewScheduledClockRecovery} from './scheduled-workout.mjs';
import {applyInjuryEvent} from './injury-journal.mjs';
import {reviewInjuryAdjustment,applyInjuryAdjustment,commitInjuryAdjustment,verifyInjuryAdjustmentHistory,latestUndoableInjuryAdjustment,latestUndoableInjuryLoadAdjustment} from './injury-adjustment.mjs';
import {fingerprint} from './plan-operations.mjs';
import {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding} from './gym-registry.mjs';
import {workoutReceipts,restoreWorkout} from './session-runtime.mjs';
const parts={db_curl:['biceps','forearms'],seated_leg_curl:['hamstrings']};
const makeExercise=(id,slotId)=>({slotId,exerciseId:id,sets:4,activeSeconds:35,setupSeconds:45,
    prescription:{role:'hypertrophy_isolation',reps:[8,12],rir:2,restSeconds:90,progressionMethod:'double'}});
const at=Date.parse('2026-12-01T15:00:00Z'),sample=n=>({timebaseId:'boot',wallMs:at+n,elapsedMs:n});
async function setup(clocked,{registered=false,impact='skip',level='sharp',repeat=false}={}){
    const p={id:'p',revision:1,policyVersion:'v1',preferences:{},weeks:[{id:'w1',absoluteWeek:1,weekInBlock:1,blockId:'h',
        phase:'hypertrophy_accumulation',status:'planned',protectedSlotIds:[],
        sessions:[{dayId:'day',exercises:[makeExercise('db_curl','curl'),makeExercise('seated_leg_curl','legs')]}]}]};
    if(repeat)for(const n of [2,3])p.weeks.push({...structuredClone(p.weeks[0]),id:'w'+n,absoluteWeek:n,weekInBlock:n});
    p.calendar=initializeCalendar(p,{}).calendar;
    let w={revision:0,plans:[p]};
    if(registered){
        const gym={id:'g',label:'Gym',active:true,equipment:['dumbbell','machine'],
            stocks:[{id:'rack',label:'Rack',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5}}],
            movements:['db_curl','seated_leg_curl'].map(exerciseId=>({exerciseId,defaultId:'A',
                variants:[{id:'A',label:'A',active:true,stockId:'rack',attachments:['none'],defaultAttachmentId:'none'}]}))};
        const request={operationId:'gym',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
        const review=await reviewGymRegistryUpdate(w,request);
        assert.equal(review.status,'gym_registry_review',JSON.stringify(review));
        const result=await applyGymRegistryUpdate(w,{request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
        assert.equal(result.status,'gym_registry_update_ready',JSON.stringify(result));
        w=result.workspace;
    }
    const next=calendarToday(p,'2026-12-01').next;
    const q={expectedWorkspaceRevision:w.revision,expectedPlanRevision:1,planId:'p',workoutId:'session',sessionId:next.id,
        today:'2026-12-01',issuedAt:at,equipment:['curl','legs'].map(slotId=>registered?
            {...reviewGymBinding(w,{slotId,exerciseId:slotId==='curl'?'db_curl':'seated_leg_curl'}).binding,calibrationLoad:40}:
            {slotId,gymId:'g',equipmentInstanceId:'machine',
            attachmentId:'none',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5},calibrationLoad:40})};
    let r=clocked?applyClockedScheduledTraining(w,{...q,clockSample:sample(0)},'start'):startScheduledWorkout(w,q);
    assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    const row=w.activeWorkout.rows.find(x=>x.identity.slotId==='curl'&&x.kind==='working');
    const e={expectedWorkspaceRevision:w.revision,event:{id:'first',workoutId:'session',type:'complete',
        expectedRevision:w.activeWorkout.revision,rowId:row.id,at:at+1000,actual:{load:40,reps:10,rir:2,unit:'lb'}}};
    r=clocked?applyClockedScheduledTraining(w,{...e,clockSample:sample(1000)},'event'):applyScheduledWorkoutEvent(w,e);
    assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    r=await applyInjuryEvent(w,{expectedWorkspaceRevision:w.revision,event:{id:'report',injuryId:'injury',previousEventId:null,at:at+2000,
        action:'report',report:{region:'elbow',side:'left',level,impact,note:'reported discomfort'}}});
    assert.equal(r.status,'injury_event_ready');return r.workspace;
}
async function proposal(w,request,clocked,n){
    const review=await reviewInjuryAdjustment(w,request,parts);
    assert.equal(review.status,'injury_adjustment_review',JSON.stringify(review));
    return {request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint},exerciseParts:parts,
        ...(clocked?{clockSample:sample(n)}:{at:at+n})};
}
test('approved injury adjustment atomically skips only selected pending work and supports immediate exact undo with clock authority',async()=>{
    for(const clocked of [false,true]){
        let w=await setup(clocked),before=structuredClone(w),stored=w;
        const store={async read(){return structuredClone(stored);},async compareAndSwap(expected,next){
            const old=stored,h=await fingerprint(old);
            if(old!==stored||h!==expected.fingerprint||old.revision!==expected.revision||next.revision!==old.revision+1)return false;
            stored=structuredClone(next);return true;}};
        const q={operationId:'adjust',action:'apply',slotIds:['curl'],expectedWorkspaceRevision:w.revision};
        const args=await proposal(w,q,clocked,3000);
        assert.equal((await applyInjuryAdjustment(w,{...args,approval:{accepted:false}})).reason,'EXACT_ADJUSTMENT_APPROVAL_REQUIRED');
        const r=await commitInjuryAdjustment(store,args);
        assert.equal(r.status,'injury_adjustment_ready',JSON.stringify(r));
        assert.equal(r.receipt.rowIds.length,3);
        assert.equal(stored.revision,before.revision+1);
        assert.equal(stored.activeWorkout.revision,before.activeWorkout.revision+3);
        assert.deepEqual(stored.activeWorkout.rows.filter(x=>x.status==='performed'),before.activeWorkout.rows.filter(x=>x.status==='performed'));
        assert.deepEqual(stored.activeWorkout.rows.filter(x=>x.identity.slotId==='legs'),before.activeWorkout.rows.filter(x=>x.identity.slotId==='legs'));
        assert.deepEqual(stored.plans,before.plans);
        assert.deepEqual(stored.activeWorkout.timer,before.activeWorkout.timer);
        assert.equal((await commitInjuryAdjustment(store,args)).status,'injury_adjustment_already_applied');
        assert.equal(verifyInjuryAdjustmentHistory(stored),true);
        const corrupted=structuredClone(stored);corrupted.injuryAdjustmentJournal[0].rowIds[0]='fake';
        assert.equal(verifyInjuryAdjustmentHistory(corrupted),false);
        assert.equal((await commitInjuryAdjustment(store,{...args,request:{...q,slotIds:['legs']}})).reason,'ADJUSTMENT_ID_CONFLICT');
        if(clocked)assert.equal(reviewScheduledWorkoutClock(stored,sample(3500)).status,'workout_clock_ready');
        const undo=await proposal(stored,{operationId:'undo',action:'undo',sourceOperationId:'adjust',expectedWorkspaceRevision:stored.revision},clocked,4000);
        assert.equal((await commitInjuryAdjustment(store,undo)).status,'injury_adjustment_ready');
        assert.deepEqual(stored.activeWorkout.rows,before.activeWorkout.rows);
        assert.deepEqual(stored.injuryEvents,before.injuryEvents);
        assert.equal(verifyInjuryAdjustmentHistory(stored),true);
        assert.equal((await reviewInjuryAdjustment(stored,{operationId:'undo2',action:'undo',sourceOperationId:'adjust',expectedWorkspaceRevision:stored.revision},parts)).reason,'UNDO_REQUIRES_LATEST_UNCHANGED_ADJUSTMENT');
    }
});
test('injury adjustment refuses unrelated selection, stale consent and changed workout before undo',async()=>{
    const w=await setup(false);
    const q={operationId:'adjust',action:'apply',slotIds:['curl'],expectedWorkspaceRevision:w.revision};
    assert.equal((await reviewInjuryAdjustment(w,{...q,slotIds:['legs']},parts)).reason,'AFFECTED_SLOT_OR_STRUCTURED_PROTOCOL_REVIEW_REQUIRED');
    const args=await proposal(w,q,false,3000);
    assert.equal((await applyInjuryAdjustment({...w,revision:w.revision+1},args)).reason,'STALE_WORKSPACE');
    const r=await applyInjuryAdjustment(w,args);assert.equal(r.status,'injury_adjustment_ready');
    const next=r.workspace,row=next.activeWorkout.rows.find(x=>x.identity.slotId==='legs'&&x.kind==='working');
    const completed=applyScheduledWorkoutEvent(next,{expectedWorkspaceRevision:next.revision,event:{id:'later',workoutId:'session',
        expectedRevision:next.activeWorkout.revision,type:'complete',rowId:row.id,at:at+5000,actual:{load:40,reps:10,rir:2,unit:'lb'}}});
    assert.equal(completed.status,'training_ready');
    const after=completed.workspace;
    assert.equal((await reviewInjuryAdjustment(after,{operationId:'undo',action:'undo',sourceOperationId:'adjust',expectedWorkspaceRevision:after.revision},parts)).reason,'UNDO_REQUIRES_LATEST_UNCHANGED_ADJUSTMENT');
});

test('F17 injury Undo survives only replayed clock recovery; fresh consent, exact rows and journal',async()=>{
    for(const choice of ['restart_remaining','dismiss_countdown']){
        const before=await setup(true);
        const apply=await proposal(before,{operationId:'adjust',action:'apply',slotIds:['curl'],expectedWorkspaceRevision:before.revision},true,3000);
        const applied=await applyInjuryAdjustment(before,apply);
        assert.equal(applied.status,'injury_adjustment_ready',JSON.stringify(applied));
        let w=JSON.parse(JSON.stringify(applied.workspace));
        const request={operationId:'undo',action:'undo',sourceOperationId:'adjust',expectedWorkspaceRevision:w.revision};
        const stale=await proposal(w,request,true,4000);
        const newClock={timebaseId:'new-boot',wallMs:at+120000,elapsedMs:20};
        assert.equal((await applyInjuryAdjustment(w,{...stale,clockSample:newClock})).reason,'CLOCK_TIMEBASE_CHANGED_REVIEW_REQUIRED');
        for(let i=0;i<2;i++){
            const clock={...newClock,timebaseId:'new-boot-'+i,wallMs:newClock.wallMs+i*1000};
            const recovery=reviewScheduledClockRecovery(w,clock,choice);
            assert.equal(recovery.status,'workout_clock_recovery_review',JSON.stringify(recovery));
            const r=applyClockedScheduledTraining(w,{expectedWorkspaceRevision:w.revision,clockSample:clock,
                event:{id:'recover-'+i,workoutId:'session',expectedRevision:w.activeWorkout.revision,
                    type:'recover_clock',at:recovery.at,recovery,approved:true}},'event');
            assert.equal(r.status,'training_ready',JSON.stringify(r));
            w=JSON.parse(JSON.stringify(r.workspace));
            assert.equal(latestUndoableInjuryAdjustment(w),'adjust');
            assert.equal(verifyInjuryAdjustmentHistory(w),true);
            assert.deepEqual(w.activeWorkout.rows,applied.workspace.activeWorkout.rows);
        }
        assert.equal((await applyInjuryAdjustment(w,stale)).reason,'STALE_WORKSPACE');
        const corrupt=structuredClone(w);corrupt.injuryAdjustmentJournal[0].eventIds[0]='fake';
        assert.equal(latestUndoableInjuryAdjustment(corrupt),null);
        const current={...request,expectedWorkspaceRevision:w.revision};
        const review=await reviewInjuryAdjustment(w,current,parts);
        assert.equal(review.status,'injury_adjustment_review',JSON.stringify(review));
        const clockSample={...newClock,timebaseId:'new-boot-1',wallMs:newClock.wallMs+2000,elapsedMs:1020};
        const args={request:current,review,approval:{accepted:true,fingerprint:review.approvalFingerprint},exerciseParts:parts,clockSample};
        const row=w.activeWorkout.rows.find(x=>x.identity.slotId==='legs'&&x.kind==='working');
        const changed=applyClockedScheduledTraining(w,{expectedWorkspaceRevision:w.revision,clockSample,
            event:{id:'later',workoutId:'session',expectedRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,
                at:w.activeWorkout.lastEventAt+1000,actual:{load:40,reps:10,rir:2,unit:'lb'}}},'event');
        assert.equal(changed.status,'training_ready',JSON.stringify(changed));
        assert.equal(latestUndoableInjuryAdjustment(changed.workspace),null);
        assert.equal((await reviewInjuryAdjustment(changed.workspace,{...current,expectedWorkspaceRevision:changed.workspace.revision},parts)).reason,
            'UNDO_REQUIRES_LATEST_UNCHANGED_ADJUSTMENT');
        const undone=await applyInjuryAdjustment(w,args);
        assert.equal(undone.status,'injury_adjustment_ready',JSON.stringify(undone));
        assert.deepEqual(undone.workspace.activeWorkout.rows,before.activeWorkout.rows);
        assert.deepEqual(undone.workspace.injuryEvents,before.injuryEvents);
        assert.deepEqual(undone.workspace.plans,before.plans);
        assert.equal(verifyInjuryAdjustmentHistory(JSON.parse(JSON.stringify(undone.workspace))),true);
        assert.equal(latestUndoableInjuryAdjustment(undone.workspace),null);
        console.log('M3E_F17_INJURY_UNDO_CLOCK_RECOVERY',JSON.stringify({choice,recoveries:2,restoredRows:undone.receipt.rowIds.length,
            staleRefused:true,changedRefused:true,corruptRefused:true,historyVerified:true}));
    }
});

test('reviewed injury load protection uses actual registered lower stock, exact consent, cold Undo and noncomparable receipts',async()=>{
    const before=await setup(true,{registered:true,impact:'reduce',level:'sore',repeat:true});
    const q={operationId:'lighter',action:'reduce_load',slotIds:['curl'],load:30,expectedWorkspaceRevision:before.revision};
    const preview=await reviewInjuryAdjustment(before,q,parts);
    assert.equal(preview.status,'injury_adjustment_review',JSON.stringify(preview));
    assert.equal(preview.proposal.medicalSafetyEstablished,false);
    assert.equal(preview.proposal.mayAutoApply,false);
    assert.equal(preview.proposal.rowIds.length,3);
    for(const bad of [{load:31},{load:40},{load:50},{load:0},{slotIds:['legs']},{slotIds:['curl','legs']}])
        assert.notEqual((await reviewInjuryAdjustment(before,{...q,...bad},parts)).status,'injury_adjustment_review');
    const sharp=await setup(true,{registered:true});
    assert.notEqual((await reviewInjuryAdjustment(sharp,{...q,expectedWorkspaceRevision:sharp.revision},parts)).status,'injury_adjustment_review');
    const unknown=await setup(true,{impact:'reduce',level:'sore'});
    assert.notEqual((await reviewInjuryAdjustment(unknown,{...q,expectedWorkspaceRevision:unknown.revision},parts)).status,'injury_adjustment_review');
    const args=await proposal(before,q,true,3000);
    const forged=structuredClone(args);forged.review.proposal.loadReview.changes[0].target.load=50;
    assert.equal((await applyInjuryAdjustment(before,forged)).reason,'EXACT_ADJUSTMENT_APPROVAL_REQUIRED');
    assert.equal((await applyInjuryAdjustment(before,{...args,approval:{accepted:false}})).reason,'EXACT_ADJUSTMENT_APPROVAL_REQUIRED');
    const applied=await applyInjuryAdjustment(before,args);
    assert.equal(applied.status,'injury_adjustment_ready',JSON.stringify(applied));
    let w=JSON.parse(JSON.stringify(applied.workspace));
    assert.equal(w.revision,before.revision+1);
    assert.equal(w.activeWorkout.revision,before.activeWorkout.revision+1);
    assert.equal(latestUndoableInjuryLoadAdjustment(w),'lighter');
    assert.equal(latestUndoableInjuryAdjustment(w),null);
    assert.equal(verifyInjuryAdjustmentHistory(w),true);
    assert.deepEqual(w.activeWorkout.rows.map(r=>r.issuedTarget),before.activeWorkout.rows.map(r=>r.issuedTarget));
    assert.deepEqual(w.activeWorkout.rows.filter(r=>r.status==='performed'),before.activeWorkout.rows.filter(r=>r.status==='performed'));
    assert.deepEqual(w.activeWorkout.rows.filter(r=>r.identity.slotId==='legs'),before.activeWorkout.rows.filter(r=>r.identity.slotId==='legs'));
    assert.ok(w.activeWorkout.rows.filter(r=>r.identity.slotId==='curl'&&r.status==='pending').every(r=>r.target.load===30&&r.target.owner==='manual'));
    assert.deepEqual(w.plans,before.plans);assert.deepEqual(w.gymRegistry,before.gymRegistry);
    assert.equal((await applyInjuryAdjustment(w,args)).status,'injury_adjustment_already_applied');
    assert.equal((await applyInjuryAdjustment(w,{...args,request:{...q,load:35}})).reason,'ADJUSTMENT_ID_CONFLICT');
    const clock={timebaseId:'reopen',wallMs:at+100000,elapsedMs:0};
    const recovery=reviewScheduledClockRecovery(w,clock,'restart_remaining');
    const recovered=applyClockedScheduledTraining(w,{expectedWorkspaceRevision:w.revision,clockSample:clock,event:{
        id:'recover-load',workoutId:'session',expectedRevision:w.activeWorkout.revision,type:'recover_clock',at:recovery.at,recovery,approved:true}},'event');
    assert.equal(recovered.status,'training_ready',JSON.stringify(recovered));
    w=JSON.parse(JSON.stringify(recovered.workspace));
    assert.equal(latestUndoableInjuryLoadAdjustment(w),'lighter');
    const undoRequest={operationId:'undo-lighter',action:'undo_load',sourceOperationId:'lighter',expectedWorkspaceRevision:w.revision};
    const undoReview=await reviewInjuryAdjustment(w,undoRequest,parts);
    assert.equal(undoReview.status,'injury_adjustment_review',JSON.stringify(undoReview));
    const undo=await applyInjuryAdjustment(w,{request:undoRequest,review:undoReview,approval:{accepted:true,fingerprint:undoReview.approvalFingerprint},
        exerciseParts:parts,clockSample:{...clock,wallMs:clock.wallMs+1000,elapsedMs:1000}});
    assert.equal(undo.status,'injury_adjustment_ready',JSON.stringify(undo));
    assert.deepEqual(undo.workspace.activeWorkout.rows,before.activeWorkout.rows);
    assert.equal(verifyInjuryAdjustmentHistory(undo.workspace),true);
    assert.equal(latestUndoableInjuryLoadAdjustment(undo.workspace),null);
    const corrupt=structuredClone(w);corrupt.injuryAdjustmentJournal[0].rowIds[0]='fake';
    assert.equal(verifyInjuryAdjustmentHistory(corrupt),false);
    // Independent branch: actually log the lower load, complete the session,
    // and verify the actual receipt stream does not become earned progression.
    let finished=w,n=0;
    for(const row of w.activeWorkout.rows.filter(r=>r.status==='pending')){
        n+=1000;
        const result=applyClockedScheduledTraining(finished,{expectedWorkspaceRevision:finished.revision,
            clockSample:{...clock,wallMs:clock.wallMs+n,elapsedMs:n},event:{id:'actual-'+n,workoutId:'session',
                expectedRevision:finished.activeWorkout.revision,type:'complete',rowId:row.id,at:w.activeWorkout.lastEventAt+n,
                actual:{load:row.target.load,reps:10,rir:2,unit:row.target.unit}}},'event');
        assert.equal(result.status,'training_ready',JSON.stringify(result));finished=result.workspace;
        assert.equal(latestUndoableInjuryLoadAdjustment(finished),null);
    }
    n+=1000;
    const done=applyClockedScheduledTraining(finished,{expectedWorkspaceRevision:finished.revision,today:'2026-12-01',
        clockSample:{...clock,wallMs:clock.wallMs+n,elapsedMs:n},event:{id:'finish-load',workoutId:'session',
            expectedRevision:finished.activeWorkout.revision,type:'finish',at:w.activeWorkout.lastEventAt+n}},'event');
    assert.equal(done.status,'training_ready',JSON.stringify(done));
    assert.equal(verifyInjuryAdjustmentHistory(done.workspace),true);
    const replay=restoreWorkout(JSON.parse(JSON.stringify(done.workspace.finishedWorkouts[0])));
    assert.equal(replay.status,'session_ready');
    const receipts=workoutReceipts(replay.state).receipts;
    const curl=receipts.find(r=>r.identity.slotId==='curl');
    assert.equal(curl.sets[0].load,40);
    assert.ok(curl.sets.slice(1).every(r=>r.load===30&&r.nonComparable===true&&r.recordIneligible===true));
    assert.deepEqual(receipts,done.workspace.coachingReceipts);
    const resolved=await applyInjuryEvent(done.workspace,{expectedWorkspaceRevision:done.workspace.revision,event:{
        id:'resolved',injuryId:'injury',previousEventId:'report',at:at+86400000,action:'resolve',report:null}});
    assert.equal(resolved.status,'injury_event_ready',JSON.stringify(resolved));
    const saved=resolved.workspace,p=saved.plans[0],today='2026-12-08';
    const next={expectedWorkspaceRevision:saved.revision,expectedPlanRevision:p.revision,planId:p.id,
        workoutId:'after-injury',sessionId:calendarToday(p,today).next.id,today,issuedAt:Date.parse(today+'T15:00Z'),
        equipment:['curl','legs'].map(slotId=>reviewGymBinding(saved,{slotId,exerciseId:slotId==='curl'?'db_curl':'seated_leg_curl'}).binding)};
    const attempt=startScheduledWorkout(saved,next);
    assert.equal(attempt.reason,'LOAD_REVIEW_REQUIRED',JSON.stringify(attempt));
    assert.equal(attempt.detail?.reviewed?.reason??attempt.detail?.reason,'NON_COMPARABLE_EXPOSURE_REVIEW_REQUIRED',JSON.stringify(attempt));
    assert.equal(saved.activeWorkout,null);
    assert.equal(saved.coachingReceipts.length,2);
    {
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {fingerprint}=await import('./plan-operations.mjs');
    let current=structuredClone(saved),serial=0,elapsedMs=0,day=today;
    const store={read:async()=>structuredClone(current),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==current.revision||expected.fingerprint!==await fingerprint(current))return false;
        current=structuredClone(next);return true;
    }};
    const returnClock=()=>({timebaseId:'injury-return-'+day,wallMs:Date.parse(day+'T15:00Z')+elapsedMs,elapsedMs});
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>day,clock:returnClock,newId:()=> 'return-'+(++serial)});
    let screen=reopen();await screen.read();
    const args=load=>({workspaceRevision:current.revision,injuryReturnLoads:[{slotId:'curl',load}]});
    const original=structuredClone(current);
    for(const bad of [35,31])assert.notEqual((await screen.reviewStart(args(bad))).status,'workout_start_review');
    current=structuredClone(done.workspace);screen=reopen();await screen.read();
    assert.equal((await screen.reviewStart(args(30))).reason,'RESOLVED_MATCHING_INJURY_REPORT_REQUIRED');
    current=structuredClone(original);screen=reopen();await screen.read();
    const preview=await screen.reviewStart(args(30));assert.equal(preview.status,'workout_start_review',JSON.stringify(preview));
    assert.equal(preview.injuryReturnReviews.length,1);assert.equal(preview.injuryReturnReviews[0].medicalSafetyEstablished,false);
    assert.equal((await screen.acceptStart()).reason,'EXACT_INJURY_RETURN_APPROVAL_REQUIRED');
    assert.equal((await screen.acceptStart({injuryReturnAccepted:true,injuryReturnReviews:[]})).reason,'EXACT_INJURY_RETURN_APPROVAL_REQUIRED');
    assert.deepEqual(current,original);
    assert.equal((await screen.acceptStart({injuryReturnAccepted:true,injuryReturnReviews:preview.injuryReturnReviews})).status,'training_ready');
    assert.deepEqual(current.activeWorkout.rows.filter(r=>r.identity.slotId==='curl'&&r.kind==='working').map(r=>r.target.load),[30,30,30,30]);
    assert.deepEqual(current.coachingReceipts,original.coachingReceipts);
    current=JSON.parse(JSON.stringify(current));assert.deepEqual(restoreWorkout(current.activeWorkout).state,current.activeWorkout);
    for(const row of current.activeWorkout.rows.filter(r=>r.status==='pending')){
        elapsedMs+=1000;
        const r=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,type:'complete',rowId:row.id,
            actual:{load:row.target.load,reps:10,rir:2,unit:row.target.unit}});
        assert.equal(r.status,'training_ready',JSON.stringify(r));
    }
    elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,type:'finish'})).status,'training_ready');
    const returned=current.coachingReceipts.find(r=>r.workoutId===current.finishedWorkouts.at(-1).workoutId&&r.identity.slotId==='curl');
    assert.equal(returned.injuryReturn.sourceAdjustmentId,'lighter');assert.ok(returned.sets.every(s=>s.load===30&&!s.nonComparable));
    day='2026-12-15';elapsedMs=0;screen=reopen();await screen.read();
    const ordinary=await screen.reviewStart({workspaceRevision:current.revision});
    assert.equal(ordinary.status,'workout_start_review',JSON.stringify(ordinary));
    assert.ok(ordinary.rows.filter(r=>r.identity.slotId==='curl'&&r.kind==='working').every(r=>r.target.load===30));
    assert.equal(ordinary.injuryReturnReviews,undefined);
    const intact=structuredClone(current);
    const originalReceipt=current.coachingReceipts.find(r=>r.receiptId===returned.injuryReturn.referenceId);
    assert.ok(originalReceipt);originalReceipt.sets[1].load=35;
    screen=reopen();await screen.read();
    assert.equal((await screen.reviewStart({workspaceRevision:current.revision})).reason,'INJURY_RETURN_SOURCE_RECONCILIATION_REQUIRED');
    current=structuredClone(intact);current.injuryEvents=current.injuryEvents.filter(e=>e.id!=='resolved');
    screen=reopen();await screen.read();
    assert.equal((await screen.reviewStart({workspaceRevision:current.revision})).reason,'INJURY_RETURN_SOURCE_RECONCILIATION_REQUIRED');
    current=structuredClone(intact);screen=reopen();await screen.read();
    assert.equal((await screen.reviewStart({workspaceRevision:current.revision})).status,'workout_start_review');
    console.log('M3E_INJURY_RETURN_SOURCE_RECONCILIATION',JSON.stringify({protectedReceiptTamperRefused:true,missingResolutionRefused:true,ordinaryReturnStillReady:true}));
    console.log('M3E_REVIEWED_INJURY_RETURN_PROGRESSION',JSON.stringify({selectedLoad:30,protectedHistoryUnchanged:true,activeReportRefused:true,higherUnavailableRefused:true,exactConsent:true,coldReplay:true,cleanActualBaseline:true,ordinaryNextWeek:true}));
    }
    console.log('M3E_INJURY_LOAD_PROTECTION',JSON.stringify({selectedLoad:30,prior:40,changedRows:3,exactStock:true,sharpRefused:true,
        forgedRefused:true,coldUndo:true,actualReceipts:true,nonComparable:true,recordIneligible:true,planUnchanged:true,subsequentProgressionRefused:true}));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createTrainingScreenSession} from './browser-training-screen.mjs';

test('Freestyle start and saved-routine consent is scoped to the visible review',async()=>{
    let hook=null,writeHook=null,writes=[],ids=0,elapsed=100;
    const controller={
        readTrainingScreen:async()=>({status:'training_screen_ready',workspaceRevision:7,selectedPlanId:'p',selectionLocked:false}),
        readFreestyleDashboard:async()=>({status:'freestyle_routines_ready',workspaceRevision:7}),
        reviewFreestyleStart:async request=>{if(hook)await hook();return {status:'freestyle_issuance_review',request};},
        reviewFreestyleRoutineChange:async request=>{if(hook)await hook();return {status:'freestyle_routine_change_review',request};},
        startFreestyle:async request=>{writes.push(structuredClone(request));return writeHook?await writeHook():{status:'training_ready'};},
        saveFreestyleRoutine:async request=>{writes.push(structuredClone(request));return writeHook?await writeHook():{status:'training_ready'};}
    };
    const session=createTrainingScreenSession(controller,{clock:()=>({wallMs:elapsed,elapsedMs:elapsed,timebaseId:'test'}),today:()=>'2026-12-11',newId:()=> 'id'+(++ids)});
    const start=()=>session.reviewFreestyleStart({workspaceRevision:7,choices:[],emptyGymId:'g'});
    const routine=()=>session.reviewFreestyleRoutineChange({workspaceRevision:7,action:'remove',routineId:'r',saveOperationId:'save'});
    const acceptStart=review=>session.acceptFreestyleStart({review,accepted:true});
    const acceptRoutine=review=>session.acceptFreestyleRoutineChange({review,accepted:true});
    const a=await start();
    session.invalidateFreestyleReviews();
    assert.equal((await acceptStart(a)).reason,'EXACT_FREESTYLE_APPROVAL_REQUIRED');
    const b=await routine();
    session.invalidateFreestyleReviews();
    assert.equal((await acceptRoutine(b)).reason,'EXACT_FREESTYLE_ROUTINE_APPROVAL_REQUIRED');
    hook=()=>session.cancelFreestyleStart();
    assert.equal((await start()).reason,'FREESTYLE_REVIEW_REVOKED');
    hook=()=>session.cancelFreestyleRoutineChange();
    assert.equal((await routine()).reason,'FREESTYLE_REVIEW_REVOKED');
    hook=null;
    const c=await start();const d=await routine();
    assert.equal((await acceptStart(c)).reason,'EXACT_FREESTYLE_APPROVAL_REQUIRED');
    await session.readFreestyleDashboard({workspaceRevision:7});
    assert.equal((await acceptRoutine(d)).reason,'EXACT_FREESTYLE_ROUTINE_APPROVAL_REQUIRED');
    const e=await start();elapsed+=30001;
    assert.equal((await acceptStart(e)).reason,'FREESTYLE_START_REVIEW_EXPIRED');
    assert.equal(writes.length,0);
    const f=await start();
    writeHook=async()=>({status:'training_screen_unresolved',reason:'PERSISTENCE_RESULT_UNKNOWN'});
    assert.equal((await acceptStart(f)).reason,'PERSISTENCE_RESULT_UNKNOWN');
    writeHook=null;
    assert.equal((await acceptStart(f)).status,'training_ready');
    assert.deepEqual(writes[0],writes[1]);
    assert.equal((await acceptStart(f)).reason,'EXACT_FREESTYLE_APPROVAL_REQUIRED');
    const g=await routine();
    writeHook=async()=>{session.invalidateFreestyleReviews();return {status:'training_screen_unresolved',reason:'PERSISTENCE_RESULT_UNKNOWN'};};
    assert.equal((await acceptRoutine(g)).reason,'PERSISTENCE_RESULT_UNKNOWN');
    assert.equal((await acceptRoutine(g)).reason,'EXACT_FREESTYLE_ROUTINE_APPROVAL_REQUIRED');
    assert.equal(writes.length,3);
    console.log('M3E_FREESTYLE_SESSION_CONSENT',JSON.stringify({closeRevokesStart:true,closeRevokesRoutine:true,inFlightStartRevokes:true,inFlightRoutineRevokes:true,mutualReviewRevocation:true,reopenRevokes:true,expiredRefused:true,exactRetry:true,consumedApproval:true,invalidatedUnknownRetryRefused:true}));
});


// A storage adapter can lose its response before OR after the durable write.
// Exercise the real session reducer behind the screen boundary, not a
// successful fake Level result. Keep the original event bytes in both cases.
test('Level persistence retry preserves exact command and never duplicates a committed event',async()=>{
    const {issueWorkout,reduceWorkout,reviewRemainingWorkingLoad,restoreWorkout}=await import('./session-runtime.mjs');
    for(const loseAfterCommit of [false,true]){
        const identity={slotId:'a',exerciseId:'db_curl',gymId:'g',equipmentInstanceId:'rack',attachmentId:'none'};
        const target={kind:'working',load:35,reps:8,rir:2,unit:'lb',restSeconds:90,owner:'prescription'};
        let state=issueWorkout({workoutId:'level-retry',planRevision:'plan-1',issuedAt:1000,
            exercises:[{identity,unit:'lb',targets:[target,target,target]}]}).state;
        assert.ok(state);
        const original=structuredClone(state),stock={unit:'lb',loads:[3500,4000,4500]};
        let revision=7,ids=0,now=2000,lose=true;
        const writes=[];
        const controller={
            readTrainingScreen:async()=>({status:'training_screen_ready',workspaceRevision:revision,selectedPlanId:'p',
                view:{activeWorkout:structuredClone(state),actualEntryStock:{bySlotId:{a:stock}}}}),
            reviewClock:async()=>({status:'workout_clock_ready',logicalNow:now}),
            event:async request=>{
                writes.push(structuredClone(request));
                const unknown=lose;lose=false;
                if(unknown&&!loseAfterCommit)return {status:'training_unresolved',reason:'PERSISTENCE_RESULT_UNKNOWN'};
                if(!state.events.some(e=>e.id===request.event.id)&&request.expectedWorkspaceRevision!==revision)
                    return {status:'training_unresolved',reason:'STALE_WORKSPACE'};
                const result=reduceWorkout(state,request.event);
                if(result.status!=='session_ready')return result;
                if(result.reason!=='ALREADY_APPLIED'){state=result.state;revision++;}
                return unknown?{status:'training_unresolved',reason:'PERSISTENCE_RESULT_UNKNOWN'}:
                    {status:'training_ready',reason:result.reason};
            }
        };
        const session=createTrainingScreenSession(controller,{clock:()=>({wallMs:now,elapsedMs:now,timebaseId:'test'}),
            today:()=>'2026-12-12',newId:()=> 'level-'+(++ids)});
        const review=reviewRemainingWorkingLoad(state,{slotId:'a',load:40,stock,expectedRevision:state.revision});
        assert.equal(review.status,'remaining_working_load_review');
        const args={workspaceRevision:revision,workoutRevision:state.revision,review,accepted:true};
        assert.equal((await session.applyLevel(args)).reason,'PERSISTENCE_RESULT_UNKNOWN');
        assert.equal(revision,loseAfterCommit?8:7);
        const other=reviewRemainingWorkingLoad(original,{slotId:'a',load:45,stock,expectedRevision:original.revision});
        assert.equal((await session.applyLevel({...args,review:other})).reason,'LEVEL_SAVE_UNCONFIRMED_RETRY_REQUIRED');
        assert.equal(writes.length,1);
        now+=5000;await session.read();
        assert.equal((await session.retryLevelSave()).status,'training_ready');
        assert.deepEqual(writes[0],writes[1]);assert.equal(ids,1);assert.equal(revision,8);
        assert.deepEqual(state.rows.map(r=>r.target.load),[40,40,40]);
        assert.equal(state.events.filter(e=>e.type==='level_remaining').length,1);
        assert.equal((await session.retryLevelSave()).reason,'NO_UNCONFIRMED_LEVEL_SAVE');
        assert.deepEqual(restoreWorkout(state).state,state);
        const sourceEventId=state.events.at(-1).id;
        assert.equal((await session.applyLevel({workspaceRevision:revision,workoutRevision:state.revision,sourceEventId,accepted:true})).status,'training_ready');
        assert.deepEqual(state.rows,original.rows);assert.equal(revision,9);
    }
    console.log('LEVEL_EXACT_RETRY',JSON.stringify({unknownBefore:true,unknownAfter:true,exactBytes:true,noDuplicate:true,changedReviewRefused:true,replay:true,undo:true}));
});

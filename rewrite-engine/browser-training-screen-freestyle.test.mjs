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

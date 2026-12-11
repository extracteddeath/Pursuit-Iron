import test from 'node:test';
import assert from 'node:assert/strict';
import {createTrainingScreenSession} from './browser-training-screen.mjs';

// Exercise the real session boundary with a deterministic controller seam.
// Actual registry, clock, persistence and mounted gestures remain covered by
// the separate browser pilot; this test isolates approval lifetime races.
test('equipment switch session consent is revoked before dispatch and exact retries remain scoped',async()=>{
    const active={workoutId:'w',revision:2};
    const q={workspaceRevision:7,workoutRevision:2,slotId:'s',equipmentInstanceId:'b',attachmentId:'rope',calibrationLoad:20};
    let reviewHook=null,clockHook=null,writeHook=null,writeRequests=[],ids=0;
    const controller={
        readTrainingScreen:async()=>({status:'training_screen_ready',workspaceRevision:7,selectedPlanId:'p',view:{activeWorkout:active}}),
        reviewEquipmentSwitch:async request=>{if(reviewHook)await reviewHook();return {status:'equipment_switch_review',revision:2,slotId:request.slotId,identity:request.equipmentInstanceId};},
        reviewClock:async()=>{if(clockHook)await clockHook();return {status:'workout_clock_ready',logicalNow:100};},
        event:async request=>{writeRequests.push(structuredClone(request));return writeHook?await writeHook():{status:'training_ready'};}
    };
    const session=createTrainingScreenSession(controller,{clock:()=>({wallMs:100,elapsedMs:100,timebaseId:'test'}),today:()=>'2026-12-11',newId:()=> 'e'+(++ids)});
    const accept=review=>session.acceptWorkoutEquipment({workspaceRevision:7,review,accepted:true});
    const initial=await session.reviewWorkoutEquipment(q);
    assert.equal(initial.status,'equipment_switch_review');
    session.invalidateWorkoutEquipmentReview();
    assert.equal((await accept(initial)).reason,'EXACT_EQUIPMENT_SWITCH_APPROVAL_REQUIRED');
    assert.equal(writeRequests.length,0);
    reviewHook=async()=>session.invalidateWorkoutEquipmentReview();
    assert.equal((await session.reviewWorkoutEquipment(q)).reason,'EQUIPMENT_SWITCH_REVIEW_REVOKED');
    reviewHook=null;
    const beforeDispatch=await session.reviewWorkoutEquipment(q);
    clockHook=async()=>session.invalidateWorkoutEquipmentReview();
    assert.equal((await accept(beforeDispatch)).reason,'EQUIPMENT_SWITCH_REVIEW_REVOKED');
    assert.equal(writeRequests.length,0);
    clockHook=null;
    const fresh=await session.reviewWorkoutEquipment(q);
    assert.equal((await accept({...fresh,identity:'wrong'})).reason,'EXACT_EQUIPMENT_SWITCH_APPROVAL_REQUIRED');
    assert.equal(writeRequests.length,0);
    writeHook=async()=>({status:'training_screen_unresolved',reason:'PERSISTENCE_RESULT_UNKNOWN'});
    assert.equal((await accept(fresh)).reason,'PERSISTENCE_RESULT_UNKNOWN');
    writeHook=null;
    assert.equal((await accept(fresh)).status,'training_ready');
    assert.deepEqual(writeRequests[0],writeRequests[1]);
    assert.equal((await accept(fresh)).reason,'EXACT_EQUIPMENT_SWITCH_APPROVAL_REQUIRED');
    const last=await session.reviewWorkoutEquipment(q);
    writeHook=async()=>{session.invalidateWorkoutEquipmentReview();return {status:'training_screen_unresolved',reason:'PERSISTENCE_RESULT_UNKNOWN'};};
    assert.equal((await accept(last)).reason,'PERSISTENCE_RESULT_UNKNOWN');
    assert.equal((await accept(last)).reason,'EXACT_EQUIPMENT_SWITCH_APPROVAL_REQUIRED');
    assert.equal(writeRequests.length,3);
    console.log('M3E_SWITCH_SESSION_CONSENT',JSON.stringify({cancelRevokes:true,inFlightReviewRevokes:true,preDispatchRevokes:true,tamperedApprovalRefused:true,exactRetry:true,completedApprovalConsumed:true,invalidatedUnknownRetryRefused:true}));
});

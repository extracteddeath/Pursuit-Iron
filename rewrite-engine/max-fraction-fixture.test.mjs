import test from 'node:test';
import assert from 'node:assert/strict';
import {buildAcceptanceFixture} from './test-fixtures/export-fixture.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {fingerprint} from './plan-operations.mjs';
import {validTrainingMaxRegistry} from './training-max.mjs';
import {restoreWorkout} from './session-runtime.mjs';

test('actual registered max fraction fixtures offer both choices and cold exact Undo',async()=>{
    for(const stage of ['individual_renewal','linked_renewal','shared_initialize']){
        const fixture=await buildAcceptanceFixture('max_fraction',stage),source=JSON.parse(JSON.stringify(fixture.workspace));
        for(const [i,trainingMaxPercent] of [85,90].entries()){
            let w=structuredClone(source),serial=0,writes=0;
            const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
                if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
                w=structuredClone(next);writes++;return true;
            }};
            const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
                today:()=>fixture.today,clock:()=>fixture.clock,newId:()=>fixture.nextIdPrefix+trainingMaxPercent+'-'+(++serial)});
            let screen=open();assert.equal((await screen.read()).status,'training_screen_ready');
            assert.equal(await fingerprint(w),fixture.workspaceFingerprint);
            const args={workspaceRevision:w.revision,scopeId:fixture.scopeId,gymId:fixture.gymId,
                equipmentInstanceId:fixture.equipmentInstanceId,attachmentId:fixture.attachmentId,mode:fixture.mode,trainingMaxPercent,
                ...(fixture.discoverySource?{discoverySource:fixture.discoverySource}:{})};
            const load=fixture.discoverySource?(await screen.readPercentageDiscovery({...args,planId:fixture.selectedPlanId})).proposedLoad:fixture.increment;
            const review=await screen.reviewInitialPercentageBasis({...args,load});
            assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,3000));
            assert.equal(review.initialPercentageForecast.basis.load,fixture.expectedLoads[i]);
            assert.equal(writes,0);assert.deepEqual(w,source);
            assert.equal((await screen.acceptPlanSettings({accepted:false,fingerprint:review.approvalFingerprint})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
            const committed=await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint});
            assert.equal(committed.status,'transaction_committed',JSON.stringify(committed).slice(0,3000));assert.equal(writes,1);
            assert.equal(validTrainingMaxRegistry(w.plans[0]),true);
            const expectedCount=stage==='individual_renewal'?1:2,approved=w.plans[0].trainingMaxBases.slice(-expectedCount);
            assert.ok(approved.every(b=>b.load===fixture.expectedLoads[i]));
            if(stage!=='shared_initialize')assert.ok(approved.every(b=>b.renewalCapacityPercent===trainingMaxPercent));
            assert.deepEqual(w.finishedWorkouts,source.finishedWorkouts);assert.deepEqual(w.coachingReceipts,source.coachingReceipts);
            assert.deepEqual(w.plans[0].weeks,source.plans[0].weeks);
            assert.deepEqual(w.plans[0].calendar,source.plans[0].calendar);
            w=JSON.parse(JSON.stringify(w));screen=open();await screen.read();
            const undo=await screen.readPlanUndo({workspaceRevision:w.revision});
            assert.equal(undo.status,'plan_undo_available',JSON.stringify(undo));
            assert.equal(undo.operationId,committed.receipt.id);
            const snapshot=structuredClone(w);
            assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,accepted:false,operationId:undo.operationId})).reason,'EXACT_PLAN_SETTINGS_UNDO_REQUIRED');
            assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,accepted:true,operationId:'wrong'})).reason,'EXACT_PLAN_SETTINGS_UNDO_REQUIRED');
            assert.deepEqual(w,snapshot);
            assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,accepted:true,operationId:undo.operationId})).status,'transaction_undone');
            assert.equal(writes,2);assert.deepEqual(w.plans[0].trainingMaxBases,source.plans[0].trainingMaxBases);
            assert.deepEqual(w.finishedWorkouts,source.finishedWorkouts);assert.deepEqual(w.coachingReceipts,source.coachingReceipts);
            for(const workout of w.finishedWorkouts)assert.deepEqual(restoreWorkout(workout).state,workout);
            assert.notEqual((await screen.readPlanUndo({workspaceRevision:w.revision})).status,'plan_undo_available');
        }
        console.log('M3E_MAX_FRACTION_FIXTURE_MOUNT',JSON.stringify({stage,sourceWorkouts:source.finishedWorkouts.length,loads:fixture.expectedLoads,
            bothChoices:true,explicitCommit:true,exactColdUndo:true,unchangedHistory:true}));
    }
});

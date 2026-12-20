import test from 'node:test';
import assert from 'node:assert/strict';
import {buildAcceptanceFixture} from './test-fixtures/export-fixture.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {fingerprint,reviewPlanOperation,restoreSavedConstruction} from './plan-operations.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

test('actual planned deload exports mount, review, remove, reconstruct and cold Undo',async()=>{
    for(const stage of ['terminal_planned','interior_planned']){
        const fixture=await buildAcceptanceFixture('planned_deload',stage);
        let w=JSON.parse(JSON.stringify(fixture.workspace)),serial=0,writes=0;
        const source=structuredClone(w),store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
            if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
            w=structuredClone(next);writes++;return true;
        }};
        const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
            today:()=>fixture.today,clock:()=>fixture.clock,newId:()=>fixture.nextIdPrefix+(++serial)});
        let screen=open();assert.equal((await screen.read()).status,'training_screen_ready');
        assert.equal(await fingerprint(w),fixture.workspaceFingerprint);
        const args={workspaceRevision:w.revision,kind:'remove_planned_deload',deload:fixture.deload};
        assert.notEqual((await screen.reviewPlanSettings({...args,deload:{...fixture.deload,reason:''}})).status,'operation_review');
        const review=await screen.reviewPlanSettings(args);
        assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,2000));assert.equal(writes,0);
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint})).status,'transaction_committed');
        assert.equal(writes,1);
        const p=w.plans[0],prior=source.plans[0],kept=prior.weeks.filter(x=>x.id!==fixture.removedWeekId);
        assert.deepEqual(p.weeks.map(x=>[x.id,x.sessions]),kept.map(x=>[x.id,x.sessions]));
        assert.deepEqual(p.weeks.map(x=>x.absoluteWeek),kept.map((x,i)=>i+1));
        assert.deepEqual(p.calendar.entries.map(x=>x.weekId),kept.map(x=>x.id));
        assert.deepEqual(w.finishedWorkouts,source.finishedWorkouts);assert.deepEqual(w.coachingReceipts,source.coachingReceipts);
        const restored=await restoreSavedConstruction(p,EXERCISES);
        assert.equal(restored.status,'saved_construction_ready',JSON.stringify(restored).slice(0,2000));
        for(const operation of ['optimize','refresh']){
            const r=await reviewPlanOperation(w,{operation,sourcePlanId:p.id,expectedPlanRevision:p.revision,
                expectedWorkspaceRevision:w.revision,targetPolicyVersion:p.policyVersion,scopeWeekIds:p.weeks.map(x=>x.id),
                construction:restored.construction,recordConstructionRecipe:true});
            assert.equal(r.status,'operation_unchanged',JSON.stringify(r).slice(0,2000));
        }
        w=JSON.parse(JSON.stringify(w));screen=open();await screen.read();
        const undo=await screen.readPlanUndo({workspaceRevision:w.revision});
        assert.equal(undo.status,'plan_undo_available',JSON.stringify(undo));
        assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,accepted:true})).reason,'EXACT_PLAN_SETTINGS_UNDO_REQUIRED');
        assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,accepted:true,operationId:'wrong'})).reason,'EXACT_PLAN_SETTINGS_UNDO_REQUIRED');
        assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,accepted:true,operationId:undo.operationId})).status,'transaction_undone');
        assert.equal(writes,2);
        assert.deepEqual(w.plans[0].weeks,prior.weeks);assert.deepEqual(w.plans[0].calendar,prior.calendar);
        assert.deepEqual(w.plans[0].constructionRecipe,prior.constructionRecipe);
    }
    console.log('M3E_PLANNED_DELOAD_FIXTURE_MOUNT',JSON.stringify({terminal:true,interior:true,exactReviewedRemoval:true,
        productivePrescriptionsUnchanged:true,optimizeRefresh:true,coldUndo:true,historyUnchanged:true}));
});

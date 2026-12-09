import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {continuousPreset} from './continuous-policy.mjs';
import {reviewPlanOperation,reviewRenewedOrdinaryReconstruction,restoreSavedConstruction} from './plan-operations.mjs';
import {planWeekHistory,validatePlanHistory,ACTIVE_WEEK_LIMIT} from './continuous-history.mjs';
import {deriveBrowserRenewalInputs} from './browser-renewal-inputs.mjs';
import {reviewContinuousRenewal} from './continuous-renewal.mjs';
import {construction,preferences,accept,completeVolumeFixtureWorkout} from './volume-experiment-pilot.mjs';
import {restoreWorkout} from './session-runtime.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';

test('actual scheduled maintenance survives the 104-week rolling archive and next renewal',async()=>{
    const raw=construction('long-productive',ACTIVE_WEEK_LIMIT),phase=raw.input.phases[0];
    for(const v of phase.visits){v.requiredSets=2;v.maximumSets=2;}
    phase.minimumWorkingSets=4;phase.maximumWorkingSets=4;
    for(const t of raw.input.athleteDoseBounds)t.preferred=2000;
    const initial={revision:0,plans:[]};
    const created=await reviewPlanOperation(initial,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:continuousPreset('auto_coach').configuration,
        construction:raw,calendar:{},recordConstructionRecipe:true});
    assert.equal(created.status,'operation_review',JSON.stringify(created).slice(0,5000));
    let w=(await accept(initial,created)).workspace;
    const date=i=>new Date(Date.UTC(2024,0,1+i*7)).toISOString().slice(0,10);
    for(let i=0;i<ACTIVE_WEEK_LIMIT;i++)w=await completeVolumeFixtureWorkout(w,date(i),'rolling-'+i);
    const original=structuredClone(w),originalPlan=original.plans[0];
    assert.equal(original.finishedWorkouts.length,104);
    assert.equal(original.coachingReceipts.length,208);
    assert.ok(originalPlan.weeks.every(x=>x.status==='completed'&&x.audit.workingSets===4));
    for(let i=104;i<=105;i++){
        const before=structuredClone(w),source=w.plans[0],history=planWeekHistory(source),
            inputs=await deriveBrowserRenewalInputs(source,EXERCISES,'rolling-renewal-'+(i+1));
        assert.equal(inputs.status,'renewal_inputs_ready',JSON.stringify(inputs).slice(0,3000));
        const request={planId:source.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:source.revision,
            targetPolicyVersion:source.policyVersion,asOf:Date.parse(date(i)+'T12:00Z'),templates:inputs.templates,
            recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints};
        const missing=structuredClone(w);missing.finishedWorkouts=missing.finishedWorkouts.filter(x=>x.workoutId!=='rolling-'+(i-2));
        assert.notEqual((await reviewContinuousRenewal(missing,request)).status,'renewal_review_ready','missing earlier archived or active actual refuses');
        const review=await reviewContinuousRenewal(w,request);
        assert.equal(review.status,'renewal_review_ready',JSON.stringify(review).slice(0,6000));
        assert.equal(review.action,'review_maintain_structure');assert.deepEqual(w,before);
        const applied=await accept(w,review.review);
        assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied).slice(0,4000));w=applied.workspace;
        const plan=w.plans[0],last=plan.weeks.at(-1);
        assert.equal(plan.weeks.length,i-103);assert.equal(plan.archivedBlocks.length,1);
        assert.deepEqual(plan.archivedBlocks[0].weeks,originalPlan.weeks);
        assert.deepEqual(planWeekHistory(plan).slice(0,-1),history);
        assert.deepEqual(plan.calendar.entries.slice(0,-1),source.calendar.entries);
        assert.deepEqual(plan.constructionRecipe,originalPlan.constructionRecipe);
        assert.ok(validatePlanHistory(plan));assert.equal(last.absoluteWeek,i+1);assert.equal(last.audit.workingSets,4);
        assert.deepEqual(last.coachMaintenanceDecision.evidenceWeekIds,history.slice(-2).map(x=>x.id));
        assert.equal(last.coachMaintenanceDecision.sourceActiveFirstWeekId,source.weeks[0].id);
        assert.equal((await restoreSavedConstruction(plan,EXERCISES)).reason,'SAVED_CONSTRUCTION_STALE');
        const snapshot=structuredClone(w);
        const controller=createBrowserTrainingController({read:async()=>structuredClone(w),compareAndSwap:async()=>{throw Error('review only');}});
        const ui=createTrainingScreenSession(controller,{today:()=>date(i),clock:()=>({wallMs:Date.parse(date(i)+'T12:00Z'),elapsedMs:0,timebaseId:'rolling'}),newId:()=> 'rolling-screen'});
        await ui.select(plan.id);
        for(const operation of ['optimize','refresh']){
            const q={operation,expectedWorkspaceRevision:w.revision,sourcePlanId:plan.id,expectedPlanRevision:plan.revision,
                targetPolicyVersion:plan.policyVersion,scopeWeekIds:[last.id]};
            const r=await reviewRenewedOrdinaryReconstruction(w,q,EXERCISES);
            assert.equal(r.status,'operation_unchanged',JSON.stringify(r));assert.equal(r.evidence.rollingHistoryReplayed,true);
            assert.equal(r.evidence.archivedWeeksVerified,104);assert.equal(r.evidence.sourceActiveWeeks,source.weeks.length);
            assert.deepEqual(r.evidence.evidenceWeeksVerified,history.slice(-2).map(x=>x.id));
            const screen=await ui.reviewReconstruction({workspaceRevision:w.revision,operation,fromWeekId:last.id});
            assert.equal(screen.status,'operation_unchanged',JSON.stringify(screen));assert.equal(screen.evidence.rollingHistoryReplayed,true);
            const wrong=structuredClone(w);wrong.plans[0].weeks.at(-1).coachMaintenanceDecision.sourceHistoryLayoutFingerprint='0'.repeat(64);
            assert.notEqual((await reviewRenewedOrdinaryReconstruction(wrong,q,EXERCISES)).status,'operation_unchanged');
            const absent=structuredClone(w);absent.finishedWorkouts=absent.finishedWorkouts.filter(x=>x.workoutId!=='rolling-'+(i-2));
            assert.notEqual((await reviewRenewedOrdinaryReconstruction(absent,q,EXERCISES)).status,'operation_unchanged');
            assert.notEqual((await reviewRenewedOrdinaryReconstruction(w,{...q,scopeWeekIds:[originalPlan.weeks[0].id,last.id]},EXERCISES)).status,'operation_unchanged');
        }
        assert.deepEqual(w,snapshot);
        w=await completeVolumeFixtureWorkout(w,date(i),'rolling-'+i);
        assert.deepEqual(restoreWorkout(w.finishedWorkouts.at(-1)).state,w.finishedWorkouts.at(-1));
        assert.deepEqual(w.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
        assert.deepEqual(w.plans[0].archivedBlocks[0].weeks,originalPlan.weeks);
    }
    assert.equal(w.finishedWorkouts.length,106);assert.equal(planWeekHistory(w.plans[0]).length,106);
    console.log('ROLLING_NATIVE_MAINTENANCE',JSON.stringify({actualWorkouts:106,archivedWeeks:104,activeWeeks:2,workingSets:[4,4,4],
        exactArchive:true,exactCalendarPrefix:true,exactRecipe:true,twoReviewedDecisions:true,archivedEvidence:true,layoutTamperRefused:true,
        missingEarlierActualRefused:true,lockedScopeRefused:true,optimize:true,refresh:true,screenCommands:true,historyUnchanged:true}));
});

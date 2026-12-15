import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {reviewPlanOperation,applyPlanOperation,fingerprint} from './plan-operations.mjs';
import {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding} from './gym-registry.mjs';
import {calendarToday} from './training-calendar.mjs';
import {commitScheduledTraining,reviewScheduledClockRecovery,reviewScheduledWorkoutClock} from './scheduled-workout.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';

test('manual amplifier requires a fresh final set after clock recovery and refuses a later recovery',async()=>{
    const preferences={focus:['triceps'],includeWarmups:false,experience:'advanced'};
    const slotId='upper:triceps',exerciseId='overhead_cable_triceps',today='2026-12-14';
    const construction={kind:'explicit',preferences,input:{
        policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,equipment:['cable'],excludedExerciseIds:[],allowBodyweight:false,
        athleteDoseBounds:[{id:'direct.triceps',min:3000,preferred:3000,max:4000,weight:3}],
        phases:[{id:'h',phase:'hypertrophy_accumulation',weeks:12,doseCurve:{entryPermille:1000,exitPermille:1000},
            days:[{id:'upper',maximumSeconds:1200,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],
            visits:[{id:slotId,exerciseId,dayId:'upper',requiredSets:3,minimumVisitSets:3,maximumSets:3,
                setupSeconds:45,activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'}],
            minimumWorkingSets:3,maximumWorkingSets:3,minimumPreviousSetRatioPermille:1000,maximumPreviousSetRatioPermille:1000}]}};
    let initial={revision:0,plans:[],history:[]};
    const made=await reviewPlanOperation(initial,{operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'amp-clock',preferences,construction,calendar:{},recordConstructionRecipe:true});
    assert.equal(made.status,'operation_review',JSON.stringify(made).slice(0,3000));
    initial=(await applyPlanOperation(initial,made,{accepted:true,fingerprint:made.approvalFingerprint})).workspace;
    const gym={id:'g',label:'Exact cable gym',active:true,equipment:['cable'],
        stocks:[{id:'stock',label:'Cable',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5}}],
        movements:[{exerciseId,defaultId:'A',variants:[{id:'A',label:'A',active:true,stockId:'stock',attachments:['rope'],defaultAttachmentId:'rope'}]}]};
    const req={operationId:'amp-clock-gym',expectedWorkspaceRevision:initial.revision,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(initial,req);assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr));
    initial=(await applyGymRegistryUpdate(initial,{request:req,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
    for(const choice of ['restart_remaining','dismiss_countdown']){
        let w=structuredClone(initial),serial=0,writes=0;
        let sample={timebaseId:'boot',wallMs:Date.parse(today+'T15:00Z'),elapsedMs:0};
        const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
            if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
            w=structuredClone(next);writes++;return true;
        }};
        const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
            today:()=>today,clock:()=>structuredClone(sample),newId:()=> 'amp-clock-'+(++serial)});
        const tick=(ms=1000)=>{sample={...sample,wallMs:sample.wallMs+ms,elapsedMs:sample.elapsedMs+ms};};
        const p=w.plans[0];assert.equal(p.weeks[0].sessions[0].exercises[0].slotId,slotId);
        const binding=reviewGymBinding(w,{slotId,exerciseId,equipmentInstanceId:'A'});
        assert.equal(binding.status,'gym_binding_ready');
        const started=await commitScheduledTraining(store,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:calendarToday(p,today).next.id,workoutId:'amp-clock-'+choice,today,issuedAt:sample.wallMs,
            clockSample:sample,equipment:[{...binding.binding,calibrationLoad:40}]},'start');
        assert.equal(started.status,'training_ready',JSON.stringify(started).slice(0,3000));
        const act=async(type,extra={})=>{
            tick();const clock=reviewScheduledWorkoutClock(w,sample);assert.equal(clock.status,'workout_clock_ready');
            const result=await commitScheduledTraining(store,{expectedWorkspaceRevision:w.revision,today,clockSample:sample,event:{
                id:'amp-clock-event-'+(++serial),workoutId:w.activeWorkout.workoutId,expectedRevision:w.activeWorkout.revision,
                at:clock.logicalNow,type,...extra}},'event');
            assert.equal(result.status,'training_ready',JSON.stringify(result).slice(0,3000));
        };
        const complete=async row=>act('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.kind==='extension'?0:2,rirSource:'reported',unit:'lb'}});
        const recover=async(tag,gap=60000)=>{
            sample={timebaseId:tag,wallMs:sample.wallMs+gap,elapsedMs:0};
            const q=reviewScheduledClockRecovery(w,sample,choice);
            assert.equal(q.status,'workout_clock_recovery_review',JSON.stringify(q));
            const result=await commitScheduledTraining(store,{expectedWorkspaceRevision:w.revision,today,clockSample:sample,event:{
                id:'amp-clock-event-'+(++serial),workoutId:w.activeWorkout.workoutId,expectedRevision:w.activeWorkout.revision,
                at:q.at,type:'recover_clock',recovery:q,approved:true}},'event');
            assert.equal(result.status,'training_ready',JSON.stringify(result).slice(0,3000));
        };
        await complete(w.activeWorkout.rows[0]);await recover('reopen');
        w=JSON.parse(JSON.stringify(w));let screen=open();await screen.read();
        for(const row of w.activeWorkout.rows.filter(r=>r.status==='pending'))await complete(row);
        const before=structuredClone(w),beforeSample=structuredClone(sample),beforeWrites=writes;
        const context=()=>({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,slotId,type:'drop_set'});
        const review=await screen.reviewManualAmplifier(context());
        assert.equal(review.status,'manual_amplifier_review',JSON.stringify(review).slice(0,3000));
        assert.deepEqual(w,before);assert.equal(writes,beforeWrites);
        assert.equal((await screen.acceptManualAmplifier({review,accepted:false})).reason,'EXACT_MANUAL_AMPLIFIER_APPROVAL_REQUIRED');
        // A second recovery after the final set cannot restore permission to extend.
        await recover('reopen-after-final',1000);
        screen=open();await screen.read();
        assert.equal((await screen.reviewManualAmplifier(context())).reason,'MANUAL_AMPLIFIER_REQUIRES_CURRENT_CLEAN_FINAL_SET');
        assert.ok(w.activeWorkout.rows.every(r=>r.kind!=='extension'));
        // Independent branch: the exact fresh final set still permits a reviewed extension.
        w=structuredClone(before);sample=structuredClone(beforeSample);screen=open();await screen.read();
        const fresh=await screen.reviewManualAmplifier(context());
        assert.equal(fresh.status,'manual_amplifier_review',JSON.stringify(fresh).slice(0,3000));
        tick(30001);
        assert.equal((await screen.acceptManualAmplifier({review:fresh,accepted:true})).reason,'MANUAL_AMPLIFIER_REST_WINDOW_EXPIRED');
        assert.deepEqual(w,before);
        sample=structuredClone(beforeSample);screen=open();await screen.read();
        const current=await screen.reviewManualAmplifier(context());
        assert.equal(current.status,'manual_amplifier_review',JSON.stringify(current).slice(0,3000));
        tick();
        const accepted=await screen.acceptManualAmplifier({review:current,accepted:true});
        assert.equal(accepted.status,'training_ready',JSON.stringify(accepted).slice(0,3000));
        assert.equal(w.activeWorkout.rows.filter(r=>r.kind==='extension').length,2);
        assert.deepEqual(w.activeWorkout.rows.filter(r=>r.kind==='working').map(r=>r.actual),before.activeWorkout.rows.map(r=>r.actual));
        assert.deepEqual(w.plans,before.plans);
        w=JSON.parse(JSON.stringify(w));assert.deepEqual(restoreWorkout(w.activeWorkout).state,w.activeWorkout);
        for(const row of w.activeWorkout.rows.filter(r=>r.kind==='extension'))await complete(row);
        await act('finish');
        const saved=w.finishedWorkouts[0],replay=restoreWorkout(JSON.parse(JSON.stringify(saved)));
        assert.deepEqual(replay.state,saved);assert.deepEqual(workoutReceipts(replay.state).receipts,w.coachingReceipts);
        assert.equal(w.extensionReceipts.length,2);
        assert.ok(w.extensionReceipts.every(r=>r.status==='performed'&&r.manualAmplifier===true));
        assert.deepEqual(workoutReceipts(replay.state).extensionReceipts,w.extensionReceipts);
        console.log('M3E_MANUAL_AMPLIFIER_PRE_FINAL_RECOVERY',JSON.stringify({choice,actualWorkingSets:3,exactFreshBase:true,
            readOnlyReview:true,lateRecoveryRefused:true,expiredApprovalRefused:true,explicitCommit:true,completedExtensions:2,coldReplay:true}));
    }
});

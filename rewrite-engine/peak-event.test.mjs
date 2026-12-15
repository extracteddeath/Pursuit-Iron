import test from 'node:test';
import assert from 'node:assert/strict';
import {configurePeakEvent,reviewPeakEvent,reviewEventStrengthTest} from './peak-event.mjs';
import {compileStrengthCurve} from './strength-intensity-curve.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {reviewPlanOperation,applyPlanOperation} from './plan-operations.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';

const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
function setup(strict=false){
    const p={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},
        weeks:[1,2,3].map(week=>{
            const c=compileStrengthCurve({phase:'peak',week,weeks:3,blockId:'peak'});
            return {id:'p:week:'+week,absoluteWeek:week,weekInBlock:week,blockId:'peak',phase:'peak',
                status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                    slotId:identity.slotId,exerciseId:identity.exerciseId,sets:2,activeSeconds:35,setupSeconds:405,
                    prescription:{role:'primary_strength',reps:[c.topReps,c.topReps],rir:c.topRir,restSeconds:240,
                        progressionMethod:'double',straightCurve:c}}]}]};
        })};
    p.calendar=initializeCalendar(p,strict?{anchorDate:'2026-12-01',patterns:[{dayId:'upper',offset:0}]}:{}).calendar;
    return {revision:0,plans:[p]};
}
const event={action:'set',today:'2026-12-01',date:'2026-12-19',blockId:'peak',kind:'strength_test',
    exerciseIds:['barbell_bench'],minimumRestDays:2};
const eventRequest=w=>({operation:'configure_peak_event',sourcePlanId:'p',expectedPlanRevision:w.plans[0].revision,
    expectedWorkspaceRevision:w.revision,targetPolicyVersion:'v1',event});
async function configure(w){
    const r=await reviewPlanOperation(w,eventRequest(w));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));
    return a.workspace;
}
test('event configuration and hypothetical flexible dates preserve exact plan and calendar',async()=>{
    const w=setup(),a=await configure(w),p=a.plans[0];
    assert.deepEqual(p.weeks,w.plans[0].weeks);assert.deepEqual(p.calendar,w.plans[0].calendar);
    assert.equal(reviewPeakEvent({plan:p,today:event.today}).state,'review_required');
    const forecast=p.calendar.entries.map((e,i)=>({sessionId:e.id,date:['2026-12-01','2026-12-08','2026-12-15'][i]}));
    const review=reviewPeakEvent({plan:p,today:event.today,forecast});
    assert.equal(review.state,'forecast_aligned',JSON.stringify(review));
    assert.equal(review.testAutomaticallyAuthorized,false);assert.equal(review.remainingPeakSessions,3);
    assert.ok(p.calendar.entries.every(e=>e.date===null));
    const late=structuredClone(forecast);late[2].date='2026-12-18';
    assert.ok(reviewPeakEvent({plan:p,today:event.today,forecast:late}).conflicts.some(c=>c.kind==='TRAINING_INSIDE_REST_WINDOW'));
    assert.equal(configurePeakEvent(p,{...event,exerciseIds:['unselected']}).status,'peak_event_unresolved');
    const cleared=await reviewPlanOperation(a,{...eventRequest(a),event:{action:'clear',today:event.today}});
    assert.equal(cleared.status,'operation_review');assert.equal(cleared.proposal.plan.peakEvent,undefined);
    const strict=await configure(setup(true));
    assert.equal(reviewPeakEvent({plan:strict.plans[0],today:event.today}).state,'forecast_aligned');
    assert.equal(reviewPeakEvent({plan:strict.plans[0],today:event.today,forecast}).reason,'STRICT_EVENT_USES_CALENDAR');
});
function startReq(w,date,id,calibrate=false){
    const p=w.plans[0],next=calendarToday(p,date).next;
    return {expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,sessionId:next.id,
        workoutId:id,today:date,issuedAt:Date.parse(date+'T15:00:00Z'),equipment:[{slotId:identity.slotId,
            gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory,...(calibrate?{calibrationLoad:225}:{})}]};
}
function finish(w,date,bad=false){
    const apply=(type,extra={})=>{
        const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:date,
            event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    };
    for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{
        load:row.target.load,reps:row.target.reps,rir:bad?0:row.target.rir,unit:'lb'}});
    apply('finish');return w;
}
test('actual event conflict requires exact acknowledgement and never skips or alters taper',async()=>{
    let w=await configure(setup());
    for(const [i,date] of ['2026-12-01','2026-12-08'].entries()){
        const s=startScheduledWorkout(w,startReq(w,date,'w'+i,i===0));
        assert.equal(s.status,'training_ready',JSON.stringify(s));w=finish(s.workspace,date);
    }
    const req=startReq(w,'2026-12-18','late'),r=startScheduledWorkout(w,req);
    assert.equal(r.reason,'PEAK_EVENT_TIMING_REVIEW_REQUIRED',JSON.stringify(r));
    const tampered=structuredClone(r.detail);tampered.conflicts=[];
    assert.equal(startScheduledWorkout(w,{...req,peakEvent:{accepted:true,review:tampered}}).reason,'PEAK_EVENT_TIMING_REVIEW_REQUIRED');
    const accepted=startScheduledWorkout(w,{...req,peakEvent:{accepted:true,review:r.detail}});
    assert.equal(accepted.status,'training_ready',JSON.stringify(accepted));
    assert.equal(accepted.workspace.activeWorkout.rows.length,2);
    assert.deepEqual(accepted.workspace.plans[0].weeks.map(w=>w.sessions),w.plans[0].weeks.map(w=>w.sessions));
});
test('completed aligned peak and taper allow only an optional submaximal test review from actual replay',async()=>{
    let w=await configure(setup()),beforeTaper;
    for(const [i,date] of ['2026-12-01','2026-12-08','2026-12-15'].entries()){
        const s=startScheduledWorkout(w,startReq(w,date,'w'+i,i===0));
        assert.equal(s.status,'training_ready',JSON.stringify(s));
        if(i===2)beforeTaper=s.workspace;
        w=finish(s.workspace,date);
    }
    const request={plan:w.plans[0],today:'2026-12-19',asOf:Date.parse('2026-12-19T15:00:00Z'),
        finishedWorkouts:w.finishedWorkouts,identity,inventory};
    const r=reviewEventStrengthTest(request);
    assert.equal(r.status,'event_strength_test_review',JSON.stringify(r));
    assert.equal(r.target.reps,1);assert.equal(r.target.rir,2);
    assert.ok(r.target.load<=r.referenceWorkouts[0].load);
    assert.equal(r.testAutomaticallyAuthorized,false);assert.equal(r.mayAutoApply,false);
    assert.equal(w.activeWorkout,null);assert.equal(w.coachingReceipts.length,3);
    const bad=finish(beforeTaper,'2026-12-15',true);
    assert.equal(reviewEventStrengthTest({...request,plan:bad.plans[0],finishedWorkouts:bad.finishedWorkouts}).reason,
        'SUCCESSFUL_COMPARABLE_PEAK_WORK_REQUIRED');
    assert.equal(reviewEventStrengthTest({...request,finishedWorkouts:w.finishedWorkouts.slice(0,2)}).reason,
        'EXACT_PEAK_WORKOUT_REPLAY_REQUIRED');
    assert.equal(reviewEventStrengthTest({...request,today:'2026-12-18'}).reason,'COMPLETED_ALIGNED_TEST_EVENT_REQUIRED');
    console.log('EVENT_TEST_PREVIEW',JSON.stringify({event:r.event,date:request.today,target:r.target,reference:r.referenceWorkouts}));
});


test('exported actual productive peak offers exact choices, reviewed date changes and explicit taper conflict acknowledgement',async()=>{
    const {buildAcceptanceFixture}=await import('./test-fixtures/export-fixture.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {fingerprint}=await import('./plan-operations.mjs');
    for(const stage of ['choices_available','date_conflict']){
        const fixture=await buildAcceptanceFixture('peak_event',stage);
        let w=JSON.parse(JSON.stringify(fixture.workspace)),serial=0,writes=0;
        const source=structuredClone(w),store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
            if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
            w=structuredClone(next);writes++;return true;
        }};
        const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
            today:()=>fixture.today,clock:()=>fixture.clock,newId:()=>fixture.nextIdPrefix+(++serial)});
        let screen=open(),mounted=await screen.read();
        assert.equal(mounted.status,'training_screen_ready');
        assert.equal(await fingerprint(w),fixture.workspaceFingerprint);
        assert.equal(w.finishedWorkouts.length,20);
        assert.ok(mounted.view.peakEventChoices.some(x=>x.blockId===fixture.peakEventRequest.blockId&&
            x.exerciseIds.includes('barbell_bench')));
        assert.equal(writes,0);
        const pending=w.plans[0].weeks.at(-1);
        assert.equal(pending.status,'planned');
        if(stage==='choices_available'){
            assert.equal(w.plans[0].peakEvent,undefined);
            const valid={...fixture.peakEventRequest,date:'2027-02-04'};
            const args={workspaceRevision:w.revision,kind:'peak_event',peakEvent:valid};
            assert.notEqual((await screen.reviewPlanSettings({...args,peakEvent:{...valid,exerciseIds:['unselected']}})).status,'operation_review');
            const review=await screen.reviewPlanSettings(args);
            assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,2000));
            assert.equal(writes,0);
            assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint})).status,'transaction_committed');
            assert.equal(writes,1);
            const forecast=await screen.readPeakForecast({workspaceRevision:w.revision,forecast:fixture.peakEventForecast});
            assert.equal(forecast.state,'forecast_aligned',JSON.stringify(forecast));
            assert.equal(forecast.testAutomaticallyAuthorized,false);
            assert.deepEqual(w.plans[0].weeks,source.plans[0].weeks);
            assert.deepEqual(w.plans[0].calendar,source.plans[0].calendar);
            w=JSON.parse(JSON.stringify(w));screen=open();await screen.read();
            const undo=await screen.readPlanUndo({workspaceRevision:w.revision});
            assert.equal(undo.status,'plan_undo_available',JSON.stringify(undo));
            assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,accepted:true})).reason,'EXACT_PLAN_SETTINGS_UNDO_REQUIRED');
            assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,accepted:true,operationId:'wrong'})).reason,'EXACT_PLAN_SETTINGS_UNDO_REQUIRED');
            assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,accepted:true,operationId:undo.operationId})).status,'transaction_undone');
            assert.equal(w.plans[0].peakEvent,undefined);
            assert.deepEqual(w.plans[0].weeks,source.plans[0].weeks);
            assert.deepEqual(w.finishedWorkouts,source.finishedWorkouts);
            assert.deepEqual(w.coachingReceipts,source.coachingReceipts);
        }else{
            assert.equal(mounted.view.peakEventAssessment.state,'review_required');
            assert.ok(mounted.view.peakEventAssessment.conflicts.some(x=>x.kind==='TRAINING_INSIDE_REST_WINDOW'&&x.undated===true&&x.count===5));
            const forecast=await screen.readPeakForecast({workspaceRevision:w.revision,forecast:fixture.peakEventForecast});
            assert.equal(forecast.state,'review_required');
            assert.ok(forecast.conflicts.some(x=>x.kind==='TRAINING_INSIDE_REST_WINDOW'));
            assert.equal(writes,0);
            const start=await screen.reviewStart({workspaceRevision:w.revision});
            assert.equal(start.status,'workout_start_review',JSON.stringify(start).slice(0,3000));
            const timing=start.request.peakEvent?.review;
            assert.ok(timing?.conflicts.some(x=>x.kind==='TRAINING_INSIDE_REST_WINDOW'),JSON.stringify(timing));
            assert.equal((await screen.acceptStart()).reason,'EXACT_PEAK_EVENT_TIMING_APPROVAL_REQUIRED');
            assert.equal((await screen.acceptStart({peakEventAccepted:true,peakEventReview:{...timing,conflicts:[]}})).reason,
                'EXACT_PEAK_EVENT_TIMING_APPROVAL_REQUIRED');
            assert.equal(writes,0);
            const issued=await screen.acceptStart({peakEventAccepted:true,peakEventReview:timing});
            assert.equal(issued.status,'training_ready',JSON.stringify(issued).slice(0,3000));
            assert.equal(writes,1);
            assert.equal(w.activeWorkout.issuance.weekId,pending.id);
            assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),source.plans[0].weeks.map(x=>x.sessions));
            assert.deepEqual(w.finishedWorkouts,source.finishedWorkouts);
            assert.deepEqual(w.coachingReceipts,source.coachingReceipts);
        }
    }
    console.log('M3E_PEAK_EVENT_FIXTURE_MOUNT',JSON.stringify({actualCompletedWorkouts:20,exactChoices:true,alignedForecast:true,
        coldDateUndo:true,taperConflict:true,forgedAcknowledgementRefused:true,explicitTaperIssuance:true,unchangedPrescriptions:true}));
});


test('undated flexible workouts cannot hide an already impossible event rest window',async()=>{
    const w=await configure(setup()),source=structuredClone(w);
    const boundary=reviewPeakEvent({plan:w.plans[0],today:'2026-12-17'});
    assert.ok(!boundary.conflicts.some(x=>x.kind==='TRAINING_INSIDE_REST_WINDOW'));
    const late=reviewPeakEvent({plan:w.plans[0],today:'2026-12-18'});
    assert.deepEqual(late.conflicts.find(x=>x.kind==='TRAINING_INSIDE_REST_WINDOW'),{
        kind:'TRAINING_INSIDE_REST_WINDOW',count:3,earliestPossibleDate:'2026-12-18',undated:true});
    assert.equal(late.mayAutoApply,false);assert.equal(late.testAutomaticallyAuthorized,false);
    assert.deepEqual(w,source);
    console.log('M3E_UNDATED_PEAK_REST_CONFLICT',JSON.stringify({cutoffBoundaryExact:true,impossibleRestDetected:true,noInventedDates:true,immutable:true}));
});


test('peak event choices reject a different productive and taper slot for the same lift',async()=>{
    const {peakEventChoices}=await import('./peak-event.mjs');
    const good=setup().plans[0],bad=structuredClone(good);
    assert.ok(peakEventChoices(good,event.today).some(x=>x.exerciseIds.includes(identity.exerciseId)));
    bad.weeks.at(-1).sessions[0].exercises[0].slotId='upper:unrelated-bench';
    const before=structuredClone(bad);
    assert.deepEqual(peakEventChoices(bad,event.today),[]);
    assert.equal(configurePeakEvent(bad,event).reason,'COMPATIBLE_UNFINISHED_PEAK_BLOCK_REQUIRED');
    assert.deepEqual(bad,before);
    // Existing legacy event metadata remains readable but cannot imply
    // an aligned or authorized strength test on a mismatched slot.
    const {validPeakEvent}=await import('./peak-event.mjs');
    const historical={...structuredClone(bad),peakEvent:configurePeakEvent(good,event).event};
    assert.equal(validPeakEvent(historical),true);
    const assessment=reviewPeakEvent({plan:historical,today:event.today});
    assert.equal(assessment.state,'review_required');
    assert.ok(assessment.conflicts.some(x=>x.kind==='REQUIRED_PEAK_EXPOSURE_SKIPPED'&&x.exerciseId===identity.exerciseId));
    assert.equal(assessment.testAutomaticallyAuthorized,false);
    assert.equal(configurePeakEvent(historical,{action:'clear',today:event.today}).status,'peak_event_ready');
    // A prior valid exposure in week one does not authorize a different
    // slot in the final productive week and taper.
    const mismatched=structuredClone(good);
    mismatched.weeks.at(-2).sessions[0].exercises[0].slotId='upper:different-bench';
    assert.equal(configurePeakEvent(mismatched,event).reason,'COMPATIBLE_UNFINISHED_PEAK_BLOCK_REQUIRED');
    console.log('M3E_PEAK_EVENT_EXACT_SLOT',JSON.stringify({sameLiftDifferentSlotRefused:true,penultimateExposureRequired:true,readOnly:true}));
});

test('a skipped penultimate productive exposure cannot borrow an earlier completed slot for peak alignment',async()=>{
    let w=await configure(setup(true));
    const initial=startScheduledWorkout(w,startReq(w,'2026-12-01','earlier-productive',true));
    assert.equal(initial.status,'training_ready',JSON.stringify(initial).slice(0,3000));
    w=finish(initial.workspace,'2026-12-01');
    const p=w.plans[0],before=structuredClone(p);
    assert.equal(reviewPeakEvent({plan:p,today:'2026-12-08'}).state,'forecast_aligned');
    const penultimate=p.calendar.entries[1];
    const skipped=await reviewPlanOperation(w,{operation:'reschedule_calendar',sourcePlanId:p.id,
        expectedPlanRevision:p.revision,expectedWorkspaceRevision:w.revision,targetPolicyVersion:p.policyVersion,
        calendar:{action:'skip',sessionId:penultimate.id,today:'2026-12-08',reason:'missed productive exposure'}});
    assert.equal(skipped.status,'operation_review',JSON.stringify(skipped).slice(0,3000));
    const applied=await applyPlanOperation(w,skipped,{accepted:true,fingerprint:skipped.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied).slice(0,3000));
    w=applied.workspace;
    const changed=w.plans[0];
    const snapshot=structuredClone(changed),assessment=reviewPeakEvent({plan:changed,today:'2026-12-08'});
    assert.equal(assessment.state,'review_required');
    assert.ok(assessment.conflicts.some(c=>c.kind==='REQUIRED_PEAK_EXPOSURE_SKIPPED'&&c.exerciseId===identity.exerciseId));
    assert.equal(assessment.lifts[0].productive,null);
    assert.equal(assessment.lifts[0].taper,null);
    assert.equal(assessment.testAutomaticallyAuthorized,false);
    assert.deepEqual(changed,snapshot);assert.deepEqual(p,before);
    const request=startReq(w,'2026-12-15','actual-taper');
    // A missed productive exposure prevents an aligned test, not the
    // ordinary planned taper workout. Existing timing and return review
    // authorities remain separate.
    let started=startScheduledWorkout(w,request);
    if(started.reason==='INTERRUPTION_RETURN_REVIEW_REQUIRED')
        started=startScheduledWorkout(w,{...request,interruptionReturn:{accepted:true,review:started.detail}});
    assert.equal(started.status,'training_ready',JSON.stringify(started).slice(0,3000));
    w=finish(started.workspace,'2026-12-15');
    assert.equal(w.finishedWorkouts.length,2);
    assert.ok(w.plans[0].weeks.every(x=>x.status==='completed'));
    assert.equal(reviewEventStrengthTest({plan:w.plans[0],today:event.date,asOf:Date.parse(event.date+'T15:00Z'),
        finishedWorkouts:w.finishedWorkouts,identity,inventory}).reason,'COMPLETED_ALIGNED_TEST_EVENT_REQUIRED');
    console.log('M3E_PEAK_EVENT_SKIPPED_PRODUCTIVE',JSON.stringify({actualEarlierWorkout:true,exactCalendarSkip:true,
        actualTaperWorkout:true,noEarlierFallback:true,testRefused:true,immutable:true}));
});


test('strength test day export is built from 25 actual workouts and an aligned event, not fabricated readiness',async()=>{
    const {buildAcceptanceFixture}=await import('./test-fixtures/export-fixture.mjs');
    const fixture=await buildAcceptanceFixture('peak_event','strength_test_day');
    assert.equal(fixture.synthetic,true);assert.equal(fixture.today,'2027-02-05');
    assert.equal(fixture.workspace.finishedWorkouts.length,25);
    assert.ok(fixture.workspace.plans[0].weeks.every(w=>w.status==='completed'));
    assert.equal(fixture.strengthTestPreview.status,'event_strength_test_review');
    assert.equal(fixture.strengthTestPreview.target.reps,1);assert.equal(fixture.strengthTestPreview.target.rir,2);
    assert.equal(fixture.strengthTestPreview.testAutomaticallyAuthorized,false);
    console.log('M3E_STRENGTH_TEST_DAY_FIXTURE',JSON.stringify({actualWorkouts:25,eventAligned:true,submaximalOnly:true,readOnly:true}));
});

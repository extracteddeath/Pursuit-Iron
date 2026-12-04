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

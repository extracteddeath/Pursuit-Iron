import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent,commitScheduledTraining} from './scheduled-workout.mjs';
import {reviewPlanOperation,applyPlanOperation,fingerprint} from './plan-operations.mjs';

const exercise=(slotId,exerciseId)=>({slotId,exerciseId,sets:3,activeSeconds:35,setupSeconds:45,
    prescription:{role:'hypertrophy_isolation',reps:[8,12],rir:2,restSeconds:90,progressionMethod:'double'}});
const week=n=>({id:'p:week:'+n,absoluteWeek:n,weekInBlock:n,blockId:'h',phase:'hypertrophy_accumulation',
    status:'planned',protectedSlotIds:[],sessions:[
        {dayId:'upper',exercises:[exercise('upper:curl','db_curl')]},
        {dayId:'lower',exercises:[exercise('lower:curl','seated_leg_curl')]}]});
function setup(strict=false){
    const p={id:'p',revision:1,policyVersion:'v1',preferences:{},weeks:[week(1),week(2)]};
    p.calendar=initializeCalendar(p,strict?{anchorDate:'2026-12-01',patterns:[{dayId:'upper',offset:0},{dayId:'lower',offset:2}]}:{}).calendar;
    return {revision:0,plans:[p],history:[{id:'old-actual'}]};
}
function startReq(w,today='2026-12-01',id='workout-1'){
    const p=w.plans[0],v=calendarToday(p,today),s=p.weeks.find(w=>w.id===v.next.weekId).sessions.find(s=>s.dayId===v.next.dayId);
    return {expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
        workoutId:id,sessionId:v.next.id,today,issuedAt:Date.parse(today+'T15:00:00Z'),
        equipment:s.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:'machine-a',
            attachmentId:'none',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5},calibrationLoad:40}))};
}
function event(w,type,more={}){
    const s=w.activeWorkout;
    return {expectedWorkspaceRevision:w.revision,today:s.issuance.issuedAt?new Date(s.issuance.issuedAt).toISOString().slice(0,10):'2026-12-01',
        event:{id:s.workoutId+':'+(s.revision+1),workoutId:s.workoutId,type,expectedRevision:s.revision,
            at:s.lastEventAt+1000,...more}};
}
function complete(w){
    for(const row of w.activeWorkout.rows){
        const r=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:row.id,
            actual:{load:row.issuedTarget.load,reps:12,rir:2,unit:'lb'}}));
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    }
    const finish=event(w,'finish'),r=applyScheduledWorkoutEvent(w,finish);
    assert.equal(r.status,'training_ready',JSON.stringify(r));
    return {result:r,finish};
}
test('flexible issuance and completion advance actual sessions only, not the calendar week',()=>{
    const w=setup(),before=structuredClone(w),r=startScheduledWorkout(w,startReq(w,'2026-12-01'));
    assert.equal(r.status,'training_ready',JSON.stringify(r));
    assert.equal(r.workspace.plans[0].weeks[0].status,'issued');
    assert.equal(r.workspace.activeWorkout.rows.length,3);
    assert.deepEqual(r.workspace.activeWorkout.rows.map(row=>row.issuedTarget.load),[40,40,40]);
    assert.equal(startScheduledWorkout(r.workspace,startReq(r.workspace)).reason,'ACTIVE_WORKOUT_REQUIRES_RESUME');
    const first=complete(r.workspace),a=first.result.workspace;
    assert.equal(a.plans[0].weeks[0].status,'issued');
    assert.equal(a.coachingReceipts.length,1);assert.equal(a.finishedWorkouts.length,1);
    assert.equal(applyScheduledWorkoutEvent(a,first.finish).reason,'ALREADY_APPLIED');
    assert.equal(a.activeWorkout,null);
    const next=calendarToday(a.plans[0],'2026-12-12');
    assert.equal(next.next.dayId,'lower');assert.equal(next.issueEligible,true);assert.deepEqual(next.missed,[]);
    const second=startScheduledWorkout(a,startReq(a,'2026-12-12','workout-2'));
    assert.equal(second.status,'training_ready');
    const b=complete(second.workspace).result.workspace;
    assert.equal(b.plans[0].weeks[0].status,'completed');assert.equal(b.plans[0].weeks[1].status,'planned');
    const third=startScheduledWorkout(b,startReq(b,'2026-12-15','workout-3'));
    assert.equal(third.status,'training_ready',JSON.stringify(third));
    assert.equal(third.reviews[0].reason,'ALL_SETS_EARNED_NEXT_INCREMENT');
    assert.equal(third.workspace.activeWorkout.rows[0].issuedTarget.load,42.5);
    assert.deepEqual(w,before);assert.deepEqual(b.history,w.history);
});
test('strict issuance requires exact next scheduled date and explicit calibration',()=>{
    const w=setup(true);
    assert.equal(startScheduledWorkout(w,startReq(w,'2026-12-02')).reason,'NEXT_SESSION_NOT_ELIGIBLE');
    const r=startReq(w);delete r.equipment[0].calibrationLoad;
    assert.equal(startScheduledWorkout(w,r).reason,'LOAD_REVIEW_REQUIRED');
    const valid=startReq(w);valid.sessionId='wrong';
    assert.equal(startScheduledWorkout(w,valid).reason,'NEXT_SESSION_NOT_ELIGIBLE');
    const issued=startScheduledWorkout(w,startReq(w));
    assert.equal(issued.status,'training_ready');
    assert.equal(issued.workspace.plans[0].calendar.entries[0].date,'2026-12-01');
});
test('replayed events, stale revisions and premature finish do not publish history',()=>{
    const w=startScheduledWorkout(setup(),startReq(setup())).workspace;
    assert.equal(applyScheduledWorkoutEvent(w,event(w,'finish')).reason,'PENDING_ROWS_REQUIRE_RESOLUTION');
    const e=event(w,'complete',{rowId:w.activeWorkout.rows[0].id,actual:{load:40,reps:10,rir:2,unit:'lb'}});
    const a=applyScheduledWorkoutEvent(w,e).workspace;
    assert.equal(applyScheduledWorkoutEvent(a,e).reason,'ALREADY_APPLIED');
    assert.equal(applyScheduledWorkoutEvent(a,{...e,event:{...e.event,actual:{...e.event.actual,reps:11}}}).reason,'EVENT_ID_CONFLICT');
    const stale=event(a,'skip',{rowId:a.activeWorkout.rows[1].id});stale.expectedWorkspaceRevision--;
    assert.equal(applyScheduledWorkoutEvent(a,stale).reason,'STALE_WORKSPACE');
    assert.equal(a.coachingReceipts,undefined);
});
test('explicit skip resolves the final session of a week without fabricating a receipt',async()=>{
    const w=setup(),a=complete(startScheduledWorkout(w,startReq(w)).workspace).result.workspace,p=a.plans[0];
    const r=await reviewPlanOperation(a,{operation:'reschedule_calendar',expectedWorkspaceRevision:a.revision,
        sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:'v1',
        calendar:{action:'skip',sessionId:p.calendar.entries[1].id,today:'2026-12-15',reason:'athlete_choice'}});
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    assert.equal(r.proposal.plan.weeks[0].status,'completed');
    const applied=await applyPlanOperation(a,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    assert.equal(applied.workspace.coachingReceipts.length,1);
    assert.equal(calendarToday(applied.workspace.plans[0],'2026-12-15').next.absoluteWeek,2);
});
test('concurrent starts cannot create two active sessions in an atomic adapter',async()=>{
    let current=setup();
    const store={read:async()=>structuredClone(current),compareAndSwap:async(expected,next)=>{
        const snapshot=current,hash=await fingerprint(snapshot);
        if(snapshot!==current||expected.revision!==snapshot.revision||expected.fingerprint!==hash)return false;
        current=structuredClone(next);return true;
    }};
    const a=startReq(current),b={...a,workoutId:'another'};
    const results=await Promise.all([commitScheduledTraining(store,a,'start'),commitScheduledTraining(store,b,'start')]);
    assert.equal(results.filter(r=>r.status==='training_ready').length,1);
    assert.equal(results.filter(r=>r.reason==='CONCURRENT_WORKSPACE_CHANGE').length,1);
    assert.equal(current.revision,1);assert.ok(current.activeWorkout);
});

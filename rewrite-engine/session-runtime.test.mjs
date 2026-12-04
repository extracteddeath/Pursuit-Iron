import test from 'node:test';
import assert from 'node:assert/strict';
import {issueWorkout,reduceWorkout,restRemainingSeconds,workoutReceipts,restoreWorkout} from './session-runtime.mjs';
import {reviewProgression} from './double-progression.mjs';
const identity=slotId=>({slotId,exerciseId:slotId==='a'?'db_curl':'cable_triceps',gymId:'gym-a',
    equipmentInstanceId:slotId==='a'?'db-a':'cable-a',attachmentId:'none'});
const target=(kind='working',load=35)=>({kind,load,reps:8,rir:2,unit:'lb',restSeconds:90,owner:'prescription'});
const start=()=>issueWorkout({workoutId:'workout-a',planRevision:'plan-1',issuedAt:1000,
    exercises:[{identity:identity('a'),unit:'lb',targets:[target('warmup',20),target(),target(),target()]},
        {identity:identity('b'),unit:'lb',targets:[target(),target()]}]}).state;
const event=(s,type,extra={})=>({id:'e'+(s.revision+1),workoutId:s.workoutId,type,
    expectedRevision:s.revision,at:s.lastEventAt+1000,...extra});
const actual=(load=35,reps=12,rir=2)=>({load,reps,rir,unit:'lb'});
const apply=(s,type,extra={})=>{const r=reduceWorkout(s,event(s,type,extra));
    assert.equal(r.status,'session_ready',JSON.stringify(r));return r.state;};
test('issued targets, actual values and manual pending edits have distinct ownership',()=>{
    const s=start(),before=structuredClone(s),id=s.rows[1].id;
    const edited=apply(s,'edit_pending',{rowId:id,target:{...actual(40,9),restSeconds:120}});
    assert.equal(edited.rows[1].target.owner,'manual');
    assert.equal(edited.rows[1].issuedTarget.load,35);
    const logged=apply(edited,'complete',{rowId:id,actual:actual(40,10)});
    assert.equal(logged.rows[1].actual.reps,10);
    assert.equal(logged.rows[1].target.reps,9);
    assert.equal(restRemainingSeconds(logged,logged.lastEventAt),120);
    assert.deepEqual(s,before);
});
test('undo and editing unrelated rows do not stop a newer rest timer',()=>{
    let s=start();
    const a=s.rows[1].id,b=s.rows[4].id;
    s=apply(s,'complete',{rowId:a,actual:actual()});
    s=apply(s,'complete',{rowId:b,actual:actual()});
    const timer=structuredClone(s.timer);
    s=apply(s,'undo',{rowId:a});
    assert.deepEqual(s.timer,timer);
    assert.equal(s.rows[1].status,'pending');
    assert.equal(restRemainingSeconds(s,timer.startedAt+4000),86);
    assert.equal(reduceWorkout(s,event(s,'dismiss_rest',{sourceRowId:a})).reason,'STALE_REST_SOURCE');
    s=apply(s,'edit_actual',{rowId:b,actual:actual(35,10,1)});
    assert.deepEqual(s.timer,timer);
    s=apply(s,'undo',{rowId:b});
    assert.equal(s.timer,null);
});
test('event identity is idempotent and stale revisions cannot edit actual work',()=>{
    const s=start(),e=event(s,'complete',{rowId:s.rows[1].id,actual:actual()});
    const logged=reduceWorkout(s,e).state;
    assert.equal(reduceWorkout(logged,e).reason,'ALREADY_APPLIED');
    assert.equal(reduceWorkout(logged,{...e,actual:actual(40)}).reason,'EVENT_ID_CONFLICT');
    assert.equal(reduceWorkout(logged,{...e,id:'other'}).reason,'STALE_SESSION_REVISION');
    const restored=JSON.parse(JSON.stringify(logged));
    assert.equal(restRemainingSeconds(restored,logged.lastEventAt+200000),0);
    assert.deepEqual(restored,logged);
});
test('finish publishes only actual working rows, preserves skipped positions and feeds progression',()=>{
    let s=start();
    assert.equal(workoutReceipts(s).reason,'FINISHED_WORKOUT_REQUIRED');
    assert.equal(reduceWorkout(s,event(s,'finish')).reason,'PENDING_ROWS_REQUIRE_RESOLUTION');
    s=apply(s,'complete',{rowId:s.rows[0].id,actual:actual(20,5,4)});
    for(const i of [1,3])s=apply(s,'complete',{rowId:s.rows[i].id,actual:actual()});
    for(const i of [2,4,5])s=apply(s,'skip',{rowId:s.rows[i].id});
    const finish=event(s,'finish');s=reduceWorkout(s,finish).state;
    const result=workoutReceipts(s);
    assert.equal(result.status,'receipts_ready');
    assert.equal(result.receipts.length,2);
    assert.ok(result.receipts[1].sets.every(x=>x.status==='skipped'));
    const r=result.receipts[0];
    assert.equal(r.plannedWorkingSets,3);
    assert.deepEqual(r.sets.map(x=>[x.position,x.status]),[[1,'performed'],[2,'skipped'],[3,'performed']]);
    assert.equal(r.sets[0].load,35);
    assert.equal(s.timer,null);
    assert.equal(reduceWorkout(s,finish).reason,'ALREADY_APPLIED');
    assert.equal(reduceWorkout(s,event(s,'undo',{rowId:s.rows[1].id})).reason,'WORKOUT_ALREADY_FINISHED');
    const review=reviewProgression({identity:identity('a'),prescription:{sets:3,reps:[8,12],rir:2,method:'double'},
        asOf:s.finishedAt,history:[r],loadingMode:'external_load',inventory:{kind:'exact',unit:'lb',loads:[30,35,40]}});
    assert.equal(review.reason,'HOLD_INCOMPLETE_EXPOSURE');
    assert.ok(review.targets.every(t=>t.load===35));
});

test('restoration replays authoritative events instead of trusting persisted derived state',()=>{
    let s=start();
    s=apply(s,'complete',{rowId:s.rows[1].id,actual:actual()});
    const corrupted=structuredClone(s);
    corrupted.rows[1].actual.load=500;
    corrupted.timer.deadline=99999999;
    assert.deepEqual(restoreWorkout(corrupted).state,s);
    corrupted.events[0].expectedRevision=5;
    assert.equal(restoreWorkout(corrupted).reason,'RESTORED_EVENT_REPLAY_FAILED');
});
test('fully skipped slot remains latest exposure rather than granting progression from old history',()=>{
    let s=start();
    s=apply(s,'complete',{rowId:s.rows[1].id,actual:actual()});
    for(const i of [0,2,3,4,5])s=apply(s,'skip',{rowId:s.rows[i].id});
    s=apply(s,'finish');
    const latest=workoutReceipts(s).receipts.find(r=>r.identity.slotId==='b');
    const old={...structuredClone(latest),completedAt:1000,receiptId:'old',
        sets:[1,2].map(position=>({position,status:'performed',load:35,reps:12,rir:2}))};
    const review=reviewProgression({identity:identity('b'),prescription:{sets:2,reps:[8,12],rir:2,method:'double'},
        asOf:s.finishedAt,history:[old,latest],loadingMode:'external_load',
        inventory:{kind:'exact',unit:'lb',loads:[30,35,40]}});
    assert.equal(review.reason,'NO_PERFORMED_WORK');
});

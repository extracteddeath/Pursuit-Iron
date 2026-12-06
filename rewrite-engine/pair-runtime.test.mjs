import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePairSchedule} from './pair-policy.mjs';
import {nextWorkoutFocusRow} from './pair-runtime.mjs';
import {issueWorkout,reduceWorkout,restRemainingSeconds,restoreWorkout,workoutReceipts} from './session-runtime.mjs';
const ex=(slotId,restSeconds=90,count=3)=>({identity:{slotId,exerciseId:slotId,gymId:'gym',
    equipmentInstanceId:slotId,attachmentId:'none'},unit:'lb',role:'hypertrophy_isolation',activeSeconds:35,
    targets:Array.from({length:count},()=>({kind:'working',load:50,reps:10,rir:2,
        unit:'lb',owner:'prescription',restSeconds}))});
const fixture=(kind='superset')=>({workoutId:'pair-session',planRevision:'p1',issuedAt:1000,
    allowSupersets:kind==='superset',exercises:[ex('curl'),ex('extension'),ex('calf')],
    executionGroups:[{id:'pair',kind,optionIds:['curl','extension'],
        schedule:kind==='superset'?compilePairSchedule({activeSeconds:35,restSeconds:90},
            {activeSeconds:35,restSeconds:90},3,10):null}]});
const start=(kind)=>{const r=issueWorkout(fixture(kind));assert.equal(r.status,'session_ready',JSON.stringify(r));return r.state;};
const event=(s,type,extra={})=>({id:'e'+(s.revision+1),workoutId:s.workoutId,type,
    expectedRevision:s.revision,at:s.lastEventAt+1000,...extra});
const apply=(s,type,extra={})=>{const r=reduceWorkout(s,event(s,type,extra));
    assert.equal(r.status,'session_ready',JSON.stringify(r));return r.state;};
const actual={load:50,reps:10,rir:2,unit:'lb'};
const complete=(s,i,at)=>apply(s,'complete',{rowId:s.rows[i].id,actual,...(at===undefined?{}:{at})});
test('superset alternates stable rows and computes recovery from actual completion timestamps',()=>{
    let s=start(),before=structuredClone(s);
    assert.deepEqual(s.executionGroups[0].rowIds,[0,3,1,4,2,5].map(i=>s.rows[i].id));
    assert.equal(nextWorkoutFocusRow(s).id,s.rows[0].id);
    s=complete(s,0,10000);
    assert.equal(nextWorkoutFocusRow(s).id,s.rows[3].id);
    assert.equal(nextWorkoutFocusRow(restoreWorkout(s).state).id,s.rows[3].id);
    assert.equal(restRemainingSeconds(s,10000),10);
    assert.equal(reduceWorkout(s,event(s,'complete',{rowId:s.rows[1].id,actual})).reason,'EXECUTION_GROUP_ORDER_REQUIRED');
    assert.equal(reduceWorkout(s,event(s,'complete',{rowId:s.rows[6].id,actual})).reason,'EXECUTION_GROUP_ORDER_REQUIRED');
    s=complete(s,3,55000);
    assert.equal(nextWorkoutFocusRow(s).id,s.rows[1].id);
    assert.equal(restRemainingSeconds(s,55000),45);
    assert.equal(s.timer.nextRowId,s.rows[1].id);
    s=complete(s,1,135000);
    assert.equal(restRemainingSeconds(s,135000),10);
    assert.deepEqual(restoreWorkout(s).state,s);
    assert.equal(before.rows[0].status,'pending');
});
test('skipping a paired row retains positions and recalculates the correct recovery deadline',()=>{
    let s=complete(start(),0,10000);
    s=apply(s,'skip',{rowId:s.rows[3].id,at:20000});
    assert.equal(s.timer.sourceRowId,s.rows[0].id);
    assert.equal(s.timer.nextRowId,s.rows[1].id);
    assert.equal(restRemainingSeconds(s,20000),80);
    s=complete(s,1,135000);
    s=complete(s,4,180000);
    s=complete(s,2,260000);
    s=complete(s,5,305000);
    for(const i of [6,7,8])s=apply(s,'skip',{rowId:s.rows[i].id});
    s=apply(s,'finish');
    const r=workoutReceipts(s);
    assert.equal(r.receipts[1].plannedWorkingSets,3);
    assert.deepEqual(r.receipts[1].sets.map(x=>[x.position,x.status]),[[1,'skipped'],[2,'performed'],[3,'performed']]);
});
test('paired undo is reverse ordered and cannot stop an unrelated timer',()=>{
    let s=complete(complete(start(),0,10000),3,55000);
    assert.equal(reduceWorkout(s,event(s,'undo',{rowId:s.rows[0].id})).reason,'EXECUTION_GROUP_UNDO_REQUIRES_REVERSE_ORDER');
    s=apply(s,'undo',{rowId:s.rows[3].id});
    assert.equal(s.rows[3].status,'pending');assert.equal(s.timer,null);
    s=apply(s,'undo',{rowId:s.rows[0].id});
    assert.equal(s.rows[0].status,'pending');
    s=complete(s,6);
    const timer=structuredClone(s.timer);
    s=apply(s,'skip',{rowId:s.rows[0].id});
    s=apply(s,'undo',{rowId:s.rows[0].id});
    assert.deepEqual(s.timer,timer);
});
test('authored ordered sequence performs all first exercise sets before second and keeps normal rest',()=>{
    let s=start('ordered_sequence');
    assert.deepEqual(s.executionGroups[0].rowIds,s.rows.slice(0,6).map(r=>r.id));
    s=complete(s,0);
    assert.equal(restRemainingSeconds(s,s.lastEventAt),90);
    assert.equal(reduceWorkout(s,event(s,'complete',{rowId:s.rows[3].id,actual})).reason,'EXECUTION_GROUP_ORDER_REQUIRED');
    s=complete(s,1);s=complete(s,2);s=complete(s,3);
    assert.deepEqual(restoreWorkout(s).state,s);
});
test('issuance rejects inconsistent schedule, unauthorized supersets, and altered group order',()=>{
    const r=fixture();r.executionGroups[0].schedule.waitSeconds=0;
    assert.equal(issueWorkout(r).reason,'SUPERSET_SCHEDULE_MISMATCH');
    const no=fixture();no.allowSupersets=false;
    assert.equal(issueWorkout(no).reason,'SUPERSET_NOT_AUTHORIZED_OR_INCOMPATIBLE');
    const out=fixture();[out.exercises[1],out.exercises[2]]=[out.exercises[2],out.exercises[1]];
    assert.equal(issueWorkout(out).reason,'GROUP_ORDER_NOT_CONTIGUOUS');
    const s=start();
    assert.equal(reduceWorkout(s,event(s,'edit_pending',{rowId:s.rows[0].id,target:{...actual,restSeconds:10}})).reason,
        'SUPERSET_REST_CHANGE_REQUIRES_REVIEW');
});

import {captureWorkoutClock,reviewWorkoutClockRecovery,projectWorkoutClock} from './workout-clock.mjs';

for(const kind of ['superset','ordered_sequence'])test('clock recovery preserves pending '+kind+' timer and execution order',()=>{
    let s=complete(start(kind),0,10000);
    const anchor=captureWorkoutClock(s,{wallMs:10000,elapsedMs:10000,timebaseId:'boot-a'}).anchor;
    const sample={wallMs:50000,elapsedMs:1000,timebaseId:'boot-b'};
    const seconds=restRemainingSeconds(s,10000);
    assert.equal(reviewWorkoutClockRecovery(s,anchor,sample,'dismiss_countdown').reason,'PENDING_GROUP_REST_REQUIRES_RESTART');
    const q=reviewWorkoutClockRecovery(s,anchor,sample,'restart_remaining');
    assert.equal(q.status,'workout_clock_recovery_review');
    const before=structuredClone(s);
    assert.equal(reduceWorkout(s,event(s,'recover_clock',{at:q.at,approved:true,recovery:{...q,choice:'dismiss_countdown'}})).reason,
        'PENDING_GROUP_REST_REQUIRES_RESTART');
    s=apply(s,'recover_clock',{at:q.at,approved:true,recovery:q});
    assert.deepEqual(s.rows,before.rows);
    assert.deepEqual(s.executionGroups,before.executionGroups);
    assert.equal(s.timer.nextRowId,before.timer.nextRowId);
    assert.equal(s.timer.executionGroupId,before.timer.executionGroupId);
    assert.equal(restRemainingSeconds(s,q.at),seconds);
    const nextAnchor=captureWorkoutClock(s,sample).anchor;
    assert.equal(projectWorkoutClock(s,nextAnchor,{...sample,elapsedMs:sample.elapsedMs+seconds*1000}).remainingSeconds,0);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(s))).state,s);
    const index=kind==='superset'?3:1;
    s=complete(s,index,q.at+seconds*1000+35000);
    assert.equal(s.rows[index].status,'performed');
});

test('skip after clock recovery does not count unknown time toward a different superset member',()=>{
    let s=complete(start(),0,10000);
    const before=structuredClone(s.rows[0]);
    const sample={wallMs:600000,elapsedMs:1000,timebaseId:'boot-b'};
    const anchor=captureWorkoutClock(s,{wallMs:10000,elapsedMs:10000,timebaseId:'boot-a'}).anchor;
    const q=reviewWorkoutClockRecovery(s,anchor,sample,'restart_remaining');
    s=apply(s,'recover_clock',{at:q.at,approved:true,recovery:q});
    s=apply(s,'skip',{rowId:s.rows[3].id,at:q.at+1000});
    assert.deepEqual(s.rows[0],before);
    assert.equal(s.timer.nextRowId,s.rows[1].id);
    assert.equal(restRemainingSeconds(s,q.at+1000),89);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(s))).state,s);
});

import {compileTechnique} from './technique-policy.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
for(const type of ['myo_reps','drop_set','lengthened_partials'])test('sequential pairing completes '+type+' before exercise B with exact clocks and independent receipts',()=>{
    const input=fixture('ordered_sequence'),a=input.exercises[0];
    a.identity.exerciseId='overhead_cable_triceps';
    a.technique={protocol:compileTechnique(EXERCISES.find(e=>e.id===a.identity.exerciseId),'hypertrophy_isolation','hypertrophy_accumulation','advanced',type).proposal,
        inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:5}};
    const issued=issueWorkout(input);assert.equal(issued.status,'session_ready',JSON.stringify(issued));
    let s=issued.state;
    const first=s.rows.slice(0,3).map(r=>r.id),second=s.rows.slice(3,6).map(r=>r.id);
    for(const id of first)s=apply(s,'complete',{rowId:id,actual:{...actual,load:id===first[2]?45:50,rir:1}});
    const derived=s.rows.filter(r=>r.kind==='extension');assert.equal(derived.length,a.technique.protocol.stages.length);
    assert.deepEqual(s.executionGroups[0].rowIds,[...first,...derived.map(r=>r.id),...second]);
    assert.equal(nextWorkoutFocusRow(s).id,derived[0].id);
    assert.equal(restRemainingSeconds(s,s.lastEventAt),derived[0].restBeforeSeconds||null);
    assert.equal(reduceWorkout(s,event(s,'complete',{rowId:second[0],actual})).reason,'EXECUTION_GROUP_ORDER_REQUIRED');
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(s))).state,s);
    const undone=apply(s,'undo',{rowId:first[2]});
    assert.deepEqual(undone.executionGroups[0].rowIds,[...first,...second]);
    assert.equal(undone.rows.filter(r=>r.kind==='extension').length,0);
    assert.deepEqual(restoreWorkout(undone).state,undone);
    const stopped=apply(s,'stop_extensions',{rowId:derived[0].id});
    assert.equal(nextWorkoutFocusRow(stopped).id,second[0]);
    assert.equal(restRemainingSeconds(stopped,stopped.lastEventAt),89);
    assert.deepEqual(restoreWorkout(stopped).state,stopped);
    for(const row of derived){
        s=apply(s,'complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:0,unit:'lb'}});
        assert.equal(restRemainingSeconds(s,s.lastEventAt),row.target.restSeconds);
        assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(s))).state,s);
    }
    assert.equal(nextWorkoutFocusRow(s).id,second[0]);
    for(const id of second)s=apply(s,'complete',{rowId:id,actual});
    for(const row of s.rows.filter(r=>r.status==='pending'))s=apply(s,'skip',{rowId:row.id});
    s=apply(s,'finish');const receipts=workoutReceipts(s);
    assert.deepEqual(receipts.receipts.slice(0,2).map(r=>r.plannedWorkingSets),[3,3]);
    assert.equal(receipts.extensionReceipts.length,derived.length);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(s))).state,s);
    console.log('SEQUENTIAL_AMPLIFIER_RUNTIME',JSON.stringify({type,workingSets:[3,3],extensions:derived.length,normalRest:true,undo:true,stop:true,replay:true}));
});

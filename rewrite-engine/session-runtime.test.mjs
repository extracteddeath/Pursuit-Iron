import test from 'node:test';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import assert from 'node:assert/strict';
import {issueWorkout,reduceWorkout,restRemainingSeconds,workoutReceipts,restoreWorkout,reviewOrdinaryPendingTarget,reviewRemainingWorkingLoad,remainingWorkingLoadPresets,reviewAverageWorkingDrafts,reviewManualWarmupChange,reviewLiveExerciseOrder,reviewLiveSequence,reviewLivePairOptions,reviewLiveRosterOmission} from './session-runtime.mjs';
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

test('rest adjustment is bound to the active source, deadline and completion generation',()=>{
    let s=start(),row=s.rows[1];
    s=apply(s,'complete',{rowId:row.id,actual:actual()});
    const original=structuredClone(s.timer);
    const change=event(s,'adjust_rest',{sourceRowId:original.sourceRowId,startedAt:original.startedAt,
        expectedDeadline:original.deadline,remainingSeconds:120});
    s=reduceWorkout(s,change).state;
    assert.equal(restRemainingSeconds(s,change.at),120);
    assert.equal(restRemainingSeconds(s,change.at+75000),45);
    assert.equal(restRemainingSeconds(s,change.at+125000),0);
    assert.equal(reduceWorkout(s,change).reason,'ALREADY_APPLIED');
    assert.equal(reduceWorkout(s,event(s,'adjust_rest',{...original,expectedDeadline:original.deadline,
        remainingSeconds:30})).reason,'STALE_REST_TIMER');
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(s))).state.timer,s.timer);
    const old=structuredClone(s.timer);
    s=apply(s,'undo',{rowId:row.id});
    s=apply(s,'complete',{rowId:row.id,actual:actual()});
    assert.equal(reduceWorkout(s,event(s,'dismiss_rest',{sourceRowId:row.id,startedAt:old.startedAt,
        expectedDeadline:old.deadline})).reason,'STALE_REST_SOURCE');
    assert.equal(reduceWorkout(s,event(s,'adjust_rest',{sourceRowId:row.id,startedAt:old.startedAt,
        expectedDeadline:old.deadline,remainingSeconds:0})).reason,'STALE_REST_TIMER');
    const timer=s.timer;
    s=apply(s,'adjust_rest',{sourceRowId:timer.sourceRowId,startedAt:timer.startedAt,
        expectedDeadline:timer.deadline,remainingSeconds:0});
    assert.equal(s.timer,null);
    assert.equal(restRemainingSeconds(s,s.lastEventAt),null);
});

test('new countdown dismissal requires exact generation even after a stale UI command is rebased',()=>{
    let s=start(),row=s.rows[1];
    assert.equal(s.issuance.restTimerPolicy,'exact-source-v2');
    s=apply(s,'complete',{rowId:row.id,actual:actual()});
    const old=structuredClone(s.timer);
    s=apply(s,'undo',{rowId:row.id});
    s=apply(s,'complete',{rowId:row.id,actual:actual()});
    assert.equal(reduceWorkout(s,event(s,'dismiss_rest',{sourceRowId:row.id})).reason,'STALE_REST_SOURCE');
    assert.equal(reduceWorkout(s,event(s,'dismiss_rest',{sourceRowId:row.id,startedAt:old.startedAt,
        expectedDeadline:old.deadline})).reason,'STALE_REST_SOURCE');
    const current=s.timer;
    s=apply(s,'dismiss_rest',{sourceRowId:current.sourceRowId,startedAt:current.startedAt,
        expectedDeadline:current.deadline});
    assert.equal(s.timer,null);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(s))).state,s);
    const legacy=structuredClone(s);
    delete legacy.issuance.restTimerPolicy;
    delete legacy.events.at(-1).startedAt;delete legacy.events.at(-1).expectedDeadline;
    const reopened=restoreWorkout(legacy);
    assert.equal(reopened.status,'session_ready');
    assert.equal(reopened.state.timer,null);
    const malformed=structuredClone(s);malformed.issuance.restTimerPolicy='unknown';
    assert.equal(restoreWorkout(malformed).reason,'INVALID_REST_TIMER_POLICY');
});


test('receipt publication partitions mixed physical scopes without inventing actual skipped work or duplicate volume',()=>{
    let s=start();for(const row of s.rows)s=apply(s,'complete',{rowId:row.id,actual:actual()});s=apply(s,'finish');
    // Construct the future mixed execution projection only for this receipt
    // unit test. The scheduled event authority is not enabled yet.
    const projected=structuredClone(s);
    for(const row of projected.rows.filter(r=>r.identity.slotId==='a'&&r.kind==='working'&&r.position>1)){
        row.identity.equipmentInstanceId='db-b';row.actual.load=25;
    }
    const result=workoutReceipts(projected);assert.equal(result.status,'receipts_ready',JSON.stringify(result));
    const curl=result.receipts.filter(r=>r.identity.slotId==='a');assert.equal(curl.length,2);
    assert.ok(curl.every(r=>r.mixedEquipment&&r.plannedWorkingSets===3));
    assert.equal(new Set(curl.map(r=>r.receiptId)).size,2);
    assert.deepEqual(curl.map(r=>r.sets.filter(x=>x.status==='performed').map(x=>[x.position,x.load])),[[[1,35]],[[2,25],[3,25]]]);
    assert.equal(curl.flatMap(r=>r.sets).filter(x=>x.omissionReason==='OTHER_EQUIPMENT').length,3);
    assert.equal(result.receipts.find(r=>r.identity.slotId==='b').mixedEquipment,undefined);
    assert.equal(result.warmupReceipts.length,1);
});


test('ordinary pending target editor validates exact stock, restricts specialized work, and retains original issuance',()=>{
    const s=start(),row=s.rows[1],stock={unit:'lb',loads:[3500,4000]};
    const q={...actual(40,9),restSeconds:120};
    assert.equal(reviewOrdinaryPendingTarget(s,row.id,q,stock).status,'pending_target_review');
    assert.equal(reviewOrdinaryPendingTarget(s,row.id,{...q,load:37.5},stock).reason,'PENDING_TARGET_REQUIRES_EXACT_STOCK');
    assert.equal(reviewOrdinaryPendingTarget(s,row.id,{...q,load:9999.99},stock).reason,'INVALID_PENDING_EDIT');
    assert.equal(reviewOrdinaryPendingTarget(s,row.id,{...q,owner:'prescription'},stock).reason,'INVALID_PENDING_EDIT');
    const edited=apply(s,'edit_pending',{rowId:row.id,target:q});
    assert.deepEqual(edited.issuance,s.issuance);assert.deepEqual(edited.rows[1].issuedTarget,row.issuedTarget);
    assert.deepEqual(edited.rows.filter(r=>r.id!==row.id),s.rows.filter(r=>r.id!==row.id));
    assert.deepEqual(restoreWorkout(edited).state,edited);
    assert.equal(reviewOrdinaryPendingTarget(edited,row.id,q,stock).reason,'PENDING_TARGET_UNCHANGED');
    const done=apply(edited,'complete',{rowId:row.id,actual:actual(40,9)});
    assert.equal(reviewOrdinaryPendingTarget(done,row.id,q,stock).reason,'PENDING_TARGET_REQUIRES_SPECIALIZED_REVIEW');
    const protectedState=structuredClone(s);protectedState.issuance.exercises[0].strengthScheme={};
    assert.equal(reviewOrdinaryPendingTarget(protectedState,row.id,q,stock).reason,'PENDING_TARGET_REQUIRES_SPECIALIZED_REVIEW');
});


test('ordinary warm-up target edits retain issued ramp and preserve separate working prescriptions',()=>{
    const s=start(),row=s.rows[0],stock={unit:'lb',loads:[2000,2500,3500]};
    assert.equal(row.kind,'warmup');
    const q={load:25,reps:6,rir:4,unit:'lb',restSeconds:45};
    assert.equal(reviewOrdinaryPendingTarget(s,row.id,q,stock).status,'pending_target_review');
    const edited=apply(s,'edit_pending',{rowId:row.id,target:q});
    assert.deepEqual(edited.issuance,s.issuance);assert.deepEqual(edited.rows[0].issuedTarget,row.issuedTarget);
    assert.equal(edited.rows[0].target.owner,'manual');assert.deepEqual(edited.rows.slice(1),s.rows.slice(1));
    assert.deepEqual(restoreWorkout(edited).state,edited);
    const performed=apply(edited,'complete',{rowId:row.id,actual:actual(25,6,4)});
    assert.deepEqual(performed.rows.slice(1),s.rows.slice(1));
    assert.equal(reviewOrdinaryPendingTarget(performed,row.id,q,stock).reason,'PENDING_TARGET_REQUIRES_SPECIALIZED_REVIEW');
});


test('manual warm-up additions and removal replay without changing issued working dose',()=>{
    const initial=start(),s=issueWorkout({...initial.issuance,exercises:initial.issuance.exercises.map(e=>({...e,role:'hypertrophy_isolation'}))}).state;
    const q={slotId:'a',action:'add',target:{load:25,reps:5,rir:null,unit:'lb',restSeconds:60}};
    assert.equal(reviewManualWarmupChange(s,q).status,'manual_warmup_review');
    assert.equal(reviewManualWarmupChange(s,{...q,target:{...q.target,load:35}}).reason,'INVALID_MANUAL_WARMUP_TARGET');
    const added=apply(s,'edit_manual_warmup',{warmupChange:q,approved:true}),row=added.rows.find(r=>r.manualWarmup);
    assert.ok(row);assert.deepEqual(added.rows.filter(r=>!r.manualWarmup),s.rows);assert.deepEqual(added.issuance,s.issuance);assert.deepEqual(restoreWorkout(added).state,added);
    const removal={slotId:'a',action:'remove',rowId:row.id};
    const removed=apply(added,'edit_manual_warmup',{warmupChange:removal,approved:true});assert.deepEqual(removed.rows,s.rows);assert.deepEqual(restoreWorkout(removed).state,removed);
    assert.equal(reviewManualWarmupChange(added,{...removal,rowId:s.rows[0].id}).reason,'ONLY_UNPERFORMED_ADDED_WARMUP_CAN_BE_REMOVED');
    const performed=apply(added,'complete',{rowId:row.id,actual:actual(25,5,null)});
    assert.equal(reviewManualWarmupChange(performed,removal).reason,'ONLY_UNPERFORMED_ADDED_WARMUP_CAN_BE_REMOVED');
    let done=performed;for(const r of performed.rows.filter(r=>r.status==='pending'))done=apply(done,'complete',{rowId:r.id,actual:actual(r.target.load,r.target.reps,r.target.rir)});
    done=apply(done,'finish');const receipts=workoutReceipts(done);assert.equal(receipts.status,'receipts_ready');assert.equal(receipts.warmupReceipts.length,2);assert.equal(receipts.receipts.reduce((n,r)=>n+r.plannedWorkingSets,0),5);
});


test('live exercise order swaps only whole unstarted ordinary slots and replays exact rows',()=>{
    const initial=start(),s=issueWorkout({...initial.issuance,exercises:initial.issuance.exercises.map(e=>({...e,role:'hypertrophy_isolation'}))}).state;
    const q={slotId:'a',direction:1},review=reviewLiveExerciseOrder(s,q);assert.equal(review.status,'live_exercise_order_review');
    assert.deepEqual(review.before,['a','b']);assert.deepEqual(review.after,['b','a']);
    assert.equal(reduceWorkout(s,event(s,'reorder_live_exercises',{exerciseOrder:q})).reason,'EXPLICIT_LIVE_ORDER_APPROVAL_REQUIRED');
    const reordered=apply(s,'reorder_live_exercises',{exerciseOrder:q,approved:true});
    assert.deepEqual(reordered.rows,[...s.rows.filter(r=>r.identity.slotId==='b'),...s.rows.filter(r=>r.identity.slotId==='a')]);
    assert.deepEqual(reordered.issuance,s.issuance);assert.deepEqual(reordered.timer,s.timer);assert.deepEqual(restoreWorkout(reordered).state,reordered);
    const back=apply(reordered,'reorder_live_exercises',{exerciseOrder:{slotId:'a',direction:-1},approved:true});assert.deepEqual(back.rows,s.rows);
    const performed=apply(reordered,'complete',{rowId:reordered.rows[0].id,actual:actual()});
    assert.equal(reviewLiveExerciseOrder(performed,{slotId:'a',direction:-1}).reason,'LIVE_ORDER_PROTECTED_SLOT');
    assert.equal(reviewLiveExerciseOrder(s,{slotId:'a',direction:-1}).reason,'LIVE_ORDER_ADJACENT_SLOT_REQUIRED');
    assert.equal(reviewLiveExerciseOrder({...s,executionGroups:[{optionIds:['a','b']}]},q).reason,'LIVE_ORDER_PROTECTED_SLOT');
    let done=reordered;for(const r of reordered.rows)done=apply(done,'complete',{rowId:r.id,actual:actual(r.target.load,r.target.reps,r.target.rir)});
    done=apply(done,'finish');const receipts=workoutReceipts(done);assert.equal(receipts.status,'receipts_ready');assert.equal(receipts.receipts.reduce((n,r)=>n+r.plannedWorkingSets,0),5);assert.equal(receipts.warmupReceipts.length,1);
});


test('live sequential pairing keeps unequal issued doses, enforces execution, protects started groups and replays',()=>{
    const initial=start(),s=issueWorkout({...initial.issuance,exercises:initial.issuance.exercises.map(e=>({...e,role:'hypertrophy_isolation'}))}).state;
    const q={action:'add',slotId:'a'},review=reviewLiveSequence(s,q);assert.equal(review.status,'live_sequence_review');
    assert.equal(reduceWorkout(s,event(s,'edit_live_sequence',{sequenceChange:q})).reason,'EXPLICIT_LIVE_SEQUENCE_APPROVAL_REQUIRED');
    const paired=apply(s,'edit_live_sequence',{sequenceChange:q,approved:true}),group=paired.executionGroups[0];
    assert.deepEqual(group.optionIds,['a','b']);assert.deepEqual(group.rowIds,s.rows.map(r=>r.id));assert.equal(group.schedule,null);
    assert.deepEqual(paired.rows,s.rows);assert.deepEqual(paired.issuance,s.issuance);assert.deepEqual(paired.timer,s.timer);
    assert.deepEqual(restoreWorkout(paired).state,paired);
    const removed=apply(paired,'edit_live_sequence',{sequenceChange:{action:'remove',slotId:'b'},approved:true});assert.deepEqual(removed.executionGroups,s.executionGroups);assert.deepEqual(removed.rows,s.rows);
    assert.equal(reduceWorkout(paired,event(paired,'complete',{rowId:s.rows.find(r=>r.identity.slotId==='b').id,actual:actual()})).reason,'EXECUTION_GROUP_ORDER_REQUIRED');
    const first=apply(paired,'complete',{rowId:group.rowIds[0],actual:actual(20,8,2)});
    assert.equal(reviewLiveSequence(first,{action:'remove',slotId:'a'}).reason,'LIVE_SEQUENCE_UNSTARTED_AUTHORED_GROUP_REQUIRED');
    assert.equal(first.timer.executionGroupId,group.id);assert.equal(first.timer.nextRowId,group.rowIds[1]);
    assert.deepEqual(restoreWorkout(first).state,first);
    let done=first;for(const id of group.rowIds.slice(1)){const r=done.rows.find(x=>x.id===id);done=apply(done,'complete',{rowId:id,actual:actual(r.target.load,r.target.reps,r.target.rir)});}
    done=apply(done,'finish');const receipts=workoutReceipts(done);assert.equal(receipts.status,'receipts_ready');assert.equal(receipts.receipts.reduce((n,r)=>n+r.plannedWorkingSets,0),5);assert.equal(receipts.warmupReceipts.length,1);assert.deepEqual(restoreWorkout(done).state,done);
});


test('live supersets require permission, exact compatible working rows and alternating recovery',()=>{
    const initial=start(),s=issueWorkout({...initial.issuance,allowSupersets:true,exercises:initial.issuance.exercises.map(e=>({...e,role:'hypertrophy_isolation',activeSeconds:35,targets:e.targets.filter(t=>t.kind==='working').slice(0,2)}))}).state;
    const q={slotId:'a',action:'add_superset'},r=reviewLiveSequence(s,q,EXERCISES);assert.equal(r.status,'live_sequence_review',JSON.stringify(r));
    assert.equal(reviewLiveSequence({...s,issuance:{...s.issuance,allowSupersets:false}},q,EXERCISES).reason,'LIVE_SUPERSETS_NOT_AUTHORIZED');
    assert.equal(reviewLiveSequence(s,q,[]).reason,'SUPERSET_INELIGIBLE_EXERCISE');
    assert.equal(reviewLiveSequence({...s,rows:s.rows.slice(0,-1)},q,EXERCISES).reason,'LIVE_SUPERSET_REQUIRES_EQUAL_ORDINARY_WORKING_ROWS');
    const paired=apply(s,'edit_live_sequence',{approved:true,sequenceChange:q}),g=paired.executionGroups[0];
    assert.equal(g.kind,'superset');assert.deepEqual(g.rowIds,[s.rows[0].id,s.rows[2].id,s.rows[1].id,s.rows[3].id]);assert.ok(g.schedule.recoverySecondsA>=90&&g.schedule.recoverySecondsB>=90);assert.deepEqual(paired.rows,s.rows);
    assert.equal(reduceWorkout(paired,event(paired,'complete',{rowId:g.rowIds[1],actual:actual()})).reason,'EXECUTION_GROUP_ORDER_REQUIRED');
    let done=paired;for(const id of g.rowIds){const row=done.rows.find(x=>x.id===id);done=apply(done,'complete',{rowId:id,actual:actual(row.target.load,row.target.reps,row.target.rir)});}
    assert.equal(reviewLiveSequence(done,{action:'remove',slotId:'a'}).reason,'LIVE_SEQUENCE_UNSTARTED_AUTHORED_GROUP_REQUIRED');
    done=apply(done,'finish');assert.deepEqual(restoreWorkout(done).state,done);assert.equal(workoutReceipts(done).receipts.reduce((n,r)=>n+r.plannedWorkingSets,0),4);
});


test('live whole exercise omission and restoration retain original rows, replay and skipped receipt dose',()=>{
    const initial=start(),s=issueWorkout({...initial.issuance,exercises:initial.issuance.exercises.map(e=>({...e,role:'hypertrophy_isolation'}))}).state;
    const q={slotId:'a',action:'omit'},review=reviewLiveRosterOmission(s,q);assert.equal(review.status,'live_roster_review');assert.equal(review.workingSets,3);
    assert.equal(reduceWorkout(s,event(s,'edit_live_roster',{rosterChange:q})).reason,'EXPLICIT_LIVE_ROSTER_APPROVAL_REQUIRED');
    const omitted=apply(s,'edit_live_roster',{approved:true,rosterChange:q});assert.deepEqual(omitted.issuance,s.issuance);assert.deepEqual(omitted.timer,s.timer);
    assert.deepEqual(omitted.rows.filter(r=>r.identity.slotId==='b'),s.rows.filter(r=>r.identity.slotId==='b'));
    assert.ok(omitted.rows.filter(r=>r.identity.slotId==='a').every(r=>r.status==='skipped'&&r.actual===null&&r.manualRosterOmission));
    assert.equal(reduceWorkout(omitted,event(omitted,'undo',{rowId:s.rows[0].id})).reason,'LIVE_ROSTER_RESTORE_REQUIRES_WHOLE_SLOT');
    assert.equal(reviewLiveRosterOmission(omitted,{slotId:'b',action:'omit'}).reason,'LIVE_ROSTER_REQUIRES_UNSTARTED_SLOT_AND_RETAINED_WORK');
    assert.deepEqual(restoreWorkout(omitted).state,omitted);
    const restored=apply(omitted,'edit_live_roster',{approved:true,rosterChange:{slotId:'a',action:'restore'}});assert.deepEqual(restored.rows,s.rows);assert.deepEqual(restoreWorkout(restored).state,restored);
    const started=apply(s,'complete',{rowId:s.rows[0].id,actual:actual(20,8,2)});assert.equal(reviewLiveRosterOmission(started,q).reason,'LIVE_ROSTER_REQUIRES_UNSTARTED_SLOT_AND_RETAINED_WORK');
    const paired=apply(s,'edit_live_sequence',{approved:true,sequenceChange:{slotId:'a',action:'add'}});assert.equal(reviewLiveRosterOmission(paired,q).reason,'LIVE_ROSTER_PROTECTED_SLOT');
    let done=omitted;for(const r of omitted.rows.filter(r=>r.status==='pending'))done=apply(done,'complete',{rowId:r.id,actual:actual(r.target.load,r.target.reps,r.target.rir)});
    done=apply(done,'finish');const receipts=workoutReceipts(done);assert.equal(receipts.status,'receipts_ready');assert.equal(receipts.receipts.reduce((n,r)=>n+r.plannedWorkingSets,0),5);assert.equal(receipts.receipts.flatMap(r=>r.sets).filter(r=>r.status==='skipped').length,3);assert.equal(receipts.warmupReceipts[0].status,'skipped');assert.deepEqual(restoreWorkout(done).state,done);
});


test('live added exercise replays separately, preserves issuance and publishes manual actual receipts',()=>{
    let s=start(),before=structuredClone(s);
    const i={exerciseId:'cable_fly',slotId:'live-add:fixture',gymId:'gym-a',equipmentInstanceId:'fly-a',attachmentId:'handles'};
    const review={status:'live_exercise_addition_review',policyVersion:'live-exercise-addition-v1',workoutId:s.workoutId,revision:s.revision,
        choice:{...i,load:25,unit:'lb',sets:2,reps:12,rir:2,restSeconds:90},identity:i,inventory:{kind:'exact',unit:'lb',loads:[20,25,30]},
        role:'hypertrophy_isolation',activeSeconds:48,setupSeconds:45,audit:{beforeSets:5,afterSets:7,beforeSeconds:500,afterSeconds:731,maximumSeconds:900}};
    assert.equal(reduceWorkout(s,event(s,'add_live_exercise',{review,approved:false})).reason,'EXPLICIT_LIVE_ADDITION_APPROVAL_REQUIRED');
    assert.equal(reduceWorkout(s,event(s,'add_live_exercise',{review:{...review,choice:{...review.choice,load:26}},approved:true})).reason,'LIVE_ADDITION_EXACT_STOCK_REQUIRED');
    s=apply(s,'add_live_exercise',{review,approved:true});
    assert.deepEqual(s.issuance,before.issuance);assert.deepEqual(s.rows.slice(0,before.rows.length),before.rows);assert.deepEqual(s.timer,before.timer);
    assert.equal(s.liveAddedExercises.length,1);assert.deepEqual(restoreWorkout(s).state,s);
    const add=s.rows.filter(r=>r.liveAddition);
    for(const r of add)s=apply(s,'complete',{rowId:r.id,actual:actual(25,12,2)});
    for(const r of s.rows.filter(r=>r.status==='pending'))s=apply(s,'skip',{rowId:r.id});
    s=apply(s,'finish');
    assert.deepEqual(restoreWorkout(s).state,s);
    const result=workoutReceipts(s),receipt=result.receipts.find(r=>r.liveAddition);
    assert.equal(result.status,'receipts_ready');assert.equal(receipt.plannedWorkingSets,2);assert.deepEqual(receipt.identity,i);
    assert.equal(receipt.progressionContext,undefined);assert.ok(receipt.sets.every(r=>r.status==='performed'&&r.load===25&&r.nonComparable===true));
});


test('reviewed supplemental set executes, removes pending work, cold replays and preserves original progression receipt',()=>{
    let s=issueWorkout({workoutId:'supplemental-fixture',planRevision:'plan-1',issuedAt:1000,
        exercises:[{identity:identity('a'),unit:'lb',role:'hypertrophy_isolation',targets:[target(),target()]}]}).state;
    for(const row of s.rows)s=apply(s,'complete',{rowId:row.id,actual:actual(35,12,2)});
    const original=structuredClone(s),proposal=()=>({status:'live_set_addition_review',policyVersion:'manual-supplemental-set-v1',
        workoutId:s.workoutId,workoutRevision:s.revision,slotId:'a',baseRowId:s.rows[1].id,identity:identity('a'),
        target:{load:35,reps:8,rir:2,unit:'lb',restSeconds:90},inventory:{kind:'exact',unit:'lb',loads:[30,35,40]},
        audit:{beforeSets:2,afterSets:3,activeSeconds:35,beforeSeconds:205,afterSeconds:330,maximumSeconds:600}});
    assert.equal(reduceWorkout(s,event(s,'add_live_set',{review:proposal()})).reason,'EXPLICIT_SUPPLEMENTAL_SET_APPROVAL_REQUIRED');
    const forged=proposal();forged.target.load=40;
    assert.equal(reduceWorkout(s,event(s,'add_live_set',{review:forged,approved:true})).reason,'SUPPLEMENTAL_SET_EXACT_STOCK_REQUIRED');
    s=apply(s,'add_live_set',{review:proposal(),approved:true});
    assert.deepEqual(s.rows.slice(0,2),original.rows);assert.equal(s.rows[2].manualSupplementalSet,true);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(s))).state,s);
    assert.equal(reduceWorkout(s,event(s,'undo',{rowId:s.rows[1].id})).reason,'SUPPLEMENTAL_SET_PROTECTS_BASE');
    s=apply(s,'remove_live_set',{rowId:s.rows[2].id,approved:true});assert.deepEqual(s.rows,original.rows);
    s=apply(s,'add_live_set',{review:proposal(),approved:true});
    assert.equal(reduceWorkout(s,event(s,'complete',{rowId:s.rows[2].id,actual:actual(36,8,1)})).reason,'SUPPLEMENTAL_ACTUAL_STOCK_REQUIRED');
    s=apply(s,'complete',{rowId:s.rows[2].id,actual:actual(35,8,1)});
    assert.equal(reduceWorkout(s,event(s,'edit_actual',{rowId:s.rows[2].id,actual:actual(36,8,1)})).reason,'SUPPLEMENTAL_ACTUAL_STOCK_REQUIRED');
    assert.equal(reduceWorkout(s,event(s,'remove_live_set',{rowId:s.rows[2].id,approved:true})).reason,'ONLY_PENDING_SUPPLEMENTAL_SET_CAN_BE_REMOVED');
    s=apply(s,'finish');assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(s))).state,s);
    const receipt=workoutReceipts(s).receipts[0];assert.equal(receipt.plannedWorkingSets,2);assert.equal(receipt.sets.length,2);
    assert.equal(receipt.supplementalSets[0].actual.reps,8);assert.equal(receipt.supplementalSets[0].position,3);
});


test('Level reviews only eligible pending working rows with exact stock, no mutation or partial review',()=>{
    let s=start();
    s=apply(s,'complete',{rowId:s.rows[1].id,actual:actual(35,8,2)});
    s=apply(s,'edit_pending',{rowId:s.rows[2].id,target:{load:40,reps:9,rir:3,restSeconds:120,unit:'lb'}});
    const before=structuredClone(s),stock={unit:'lb',loads:[3500,4000,4500]};
    const request={slotId:'a',load:40,stock,expectedRevision:s.revision};
    const review=reviewRemainingWorkingLoad(s,request);
    assert.equal(review.status,'remaining_working_load_review');
    assert.equal(review.workoutId,s.workoutId);assert.equal(review.workoutRevision,s.revision);
    assert.deepEqual(review.changes.map(c=>c.rowId),[s.rows[2].id,s.rows[3].id]);
    assert.deepEqual(review.changes.map(c=>c.changed),[false,true]);
    assert.deepEqual(review.changes.map(c=>c.target),[
        {load:40,reps:9,rir:3,restSeconds:120,unit:'lb'},
        {load:40,reps:8,rir:2,restSeconds:90,unit:'lb'}]);
    assert.deepEqual(review.changes.map(c=>c.before),s.rows.slice(2,4).map(r=>r.target));
    assert.deepEqual(s,before);
    assert.equal(reviewRemainingWorkingLoad(s,{...request,load:42}).reason,'LEVEL_REQUIRES_EXACT_STOCK');
    assert.equal(reviewRemainingWorkingLoad(s,{...request,stock:{unit:'kg',loads:[4000]}}).reason,'LEVEL_REQUIRES_EXACT_STOCK');
    assert.equal(reviewRemainingWorkingLoad(s,{...request,expectedRevision:s.revision-1}).reason,'STALE_LEVEL_REVIEW');
    const protectedState=structuredClone(s);protectedState.rows[3].manualSupplementalSet=true;
    assert.equal(reviewRemainingWorkingLoad(protectedState,request).reason,'LEVEL_REQUIRES_SPECIALIZED_REVIEW');
    const mixed=structuredClone(s);mixed.rows[3].identity.equipmentInstanceId='other-stock';
    assert.equal(reviewRemainingWorkingLoad(mixed,request).reason,'LEVEL_MIXED_EQUIPMENT_SCOPE');
    const equal=structuredClone(s);equal.rows[3].target.load=40;
    assert.equal(reviewRemainingWorkingLoad(equal,request).reason,'LEVEL_UNCHANGED');
    let done=s;for(const row of s.rows.slice(2,4))done=apply(done,'complete',{rowId:row.id,actual:actual(40)});
    assert.equal(reviewRemainingWorkingLoad(done,{...request,expectedRevision:done.revision}).reason,'NO_REMAINING_WORKING_SETS');
    assert.deepEqual(s,before);
});


test('Level applies atomically, rejects changed reviews and restores exact target ownership on immediate Undo',()=>{
    let s=start();s=apply(s,'complete',{rowId:s.rows[1].id,actual:actual(35,8,2)});
    const snapshot=structuredClone(s),review=reviewRemainingWorkingLoad(s,{slotId:'a',load:40,
        stock:{unit:'lb',loads:[3500,4000]},expectedRevision:s.revision});
    assert.equal(review.status,'remaining_working_load_review');
    const command=event(s,'level_remaining',{review,approved:true});
    assert.equal(reduceWorkout(s,{...command,approved:false}).reason,'EXACT_LEVEL_APPROVAL_REQUIRED');
    const tampered=structuredClone(command);tampered.review.changes.pop();
    assert.equal(reduceWorkout(s,tampered).reason,'LEVEL_REVIEW_CHANGED');
    const changed=reduceWorkout(s,command).state;
    assert.equal(changed.revision,s.revision+1);
    assert.deepEqual(changed.rows.slice(2,4).map(r=>r.target.load),[40,40]);
    assert.ok(changed.rows.slice(2,4).every(r=>r.target.owner==='manual'));
    assert.deepEqual(changed.rows.slice(0,2),s.rows.slice(0,2));
    assert.deepEqual(changed.rows.slice(4),s.rows.slice(4));
    assert.deepEqual(changed.rows.map(r=>r.issuedTarget),s.rows.map(r=>r.issuedTarget));
    assert.deepEqual(changed.timer,s.timer);assert.deepEqual(changed.issuance,s.issuance);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(changed))).state,changed);
    assert.equal(reduceWorkout(changed,command).reason,'ALREADY_APPLIED');
    const reverted=apply(changed,'undo_level_remaining',{sourceEventId:command.id,approved:true});
    assert.deepEqual(reverted.rows,s.rows);assert.deepEqual(reverted.timer,s.timer);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(reverted))).state,reverted);
    const logged=apply(changed,'complete',{rowId:changed.rows[2].id,actual:actual(40,8,2)});
    assert.equal(reduceWorkout(logged,event(logged,'undo_level_remaining',{sourceEventId:command.id,approved:true})).reason,'LEVEL_UNDO_REQUIRES_LATEST_CHANGE');
    assert.deepEqual(s,snapshot);
});


test('Level presets preserve original ascending ramp average using actuals and exact stock',()=>{
    let s=start();
    s=apply(s,'complete',{rowId:s.rows[1].id,actual:actual(25,8,2)});
    const stock={unit:'lb',loads:[2500,3000,3250,3500,4000]},before=structuredClone(s);
    assert.deepEqual(remainingWorkingLoadPresets(s,'a',stock),[
        {id:'next',label:'Next set',load:35,available:true},
        {id:'top',label:'Top set',load:35,available:true},
        {id:'last',label:'Last logged',load:25,available:true},
        {id:'average',label:'Average load',load:32.5,available:true}]);
    assert.deepEqual(s,before);
    const flat=start();
    assert.equal(remainingWorkingLoadPresets(flat,'a',stock).some(p=>p.id==='average'),false);
    assert.deepEqual(remainingWorkingLoadPresets(s,'a',{unit:'kg',loads:[3500]}),[]);
    assert.equal(remainingWorkingLoadPresets(s,'a',{unit:'lb',loads:[3000,3500]}).find(p=>p.id==='last').available,false);
    assert.equal(remainingWorkingLoadPresets(s,'a',{unit:'lb',loads:[3000,3500]}).find(p=>p.id==='average').load,30);
});


test('Original average Level rep drafts are separate from durable prescription and actual history',()=>{
    let s=start();s=apply(s,'complete',{rowId:s.rows[1].id,actual:actual(25,11,2)});
    const before=structuredClone(s),stock={unit:'lb',loads:[2500,3500,4000,4500]};
    const drafts=[{rowId:s.rows[2].id,load:45,reps:10,unit:'lb'},{rowId:s.rows[3].id,load:45,reps:12,unit:'lb'}];
    const q={slotId:'a',stock,expectedRevision:s.revision,drafts};
    const review=reviewAverageWorkingDrafts(s,q);
    assert.equal(review.status,'average_working_draft_review');
    assert.equal(review.load,40);assert.equal(review.reps,11);
    assert.equal(review.mayAutoApply,false);
    assert.deepEqual(review.drafts,drafts.map(d=>({...d,load:40,reps:11})));
    assert.deepEqual(review.sourceRows.map(r=>r.rowId),s.rows.slice(1,4).map(r=>r.id));
    assert.deepEqual(s,before);
    assert.equal(reviewAverageWorkingDrafts(s,{...q,drafts:[{...drafts[0],rowId:s.rows[1].id}]}).reason,'LEVEL_INVALID_DRAFT');
    assert.equal(reviewAverageWorkingDrafts(s,{...q,drafts:[{...drafts[0],load:42}]}).reason,'LEVEL_INVALID_DRAFT');
    assert.equal(reviewAverageWorkingDrafts(s,{...q,expectedRevision:s.revision-1}).reason,'STALE_LEVEL_REVIEW');
    const applied=apply(s,'level_remaining',{review:review.weightReview,approved:true});
    assert.deepEqual(applied.rows.slice(2,4).map(r=>r.target.reps),[8,8]);
    assert.deepEqual(applied.rows.slice(2,4).map(r=>r.actual),[null,null]);
    assert.deepEqual(applied.rows[1].actual,s.rows[1].actual);
    assert.deepEqual(restoreWorkout(applied).state,applied);
});

test('explicit actual effort provenance is optional, validated and replayable without changing legacy receipts',()=>{
    const s=start(),rowId=s.rows[1].id;
    const reported={...actual(35,8,2),rirSource:'reported'};
    const logged=apply(s,'complete',{rowId,actual:reported});
    assert.deepEqual(logged.rows[1].actual,reported);
    assert.deepEqual(restoreWorkout(logged).state,logged);
    assert.equal(reduceWorkout(s,event(s,'complete',{rowId,actual:{...reported,rir:null}})).reason,'INVALID_COMPLETION');
    assert.equal(reduceWorkout(s,event(s,'complete',{rowId,actual:{...reported,rirSource:'fake'}})).reason,'INVALID_COMPLETION');
    const edited=apply(logged,'edit_actual',{rowId,actual:{...reported,rir:1,rirSource:'prefilled'}});
    assert.deepEqual(restoreWorkout(edited).state,edited);
    assert.equal(edited.rows[1].actual.rirSource,'prefilled');
    assert.equal(s.rows[1].actual,null);
});


test('average Level accepts weight and separate rep-entry drafts atomically, with exact Undo and cold replay',()=>{
    let s=start();s=apply(s,'complete',{rowId:s.rows[1].id,actual:actual(25,11,2)});
    const stock={unit:'lb',loads:[2500,3500,4000,4500]};
    const drafts=[{rowId:s.rows[2].id,load:45,reps:10,unit:'lb'},{rowId:s.rows[3].id,load:45,reps:12,unit:'lb'}];
    const review=reviewAverageWorkingDrafts(s,{slotId:'a',stock,expectedRevision:s.revision,drafts});
    assert.equal(review.status,'average_working_draft_review');
    const before=structuredClone(s),applied=apply(s,'level_remaining',{review,approved:true});
    assert.equal(applied.revision,s.revision+1);
    assert.deepEqual(applied.rows.slice(2,4).map(r=>[r.target.load,r.target.reps,r.levelDraft.reps,r.actual]),[[40,8,11,null],[40,8,11,null]]);
    assert.deepEqual(applied.rows.map(r=>r.issuedTarget),s.rows.map(r=>r.issuedTarget));
    assert.deepEqual(applied.rows[1],s.rows[1]);assert.deepEqual(applied.timer,s.timer);
    assert.deepEqual(restoreWorkout(applied).state,applied);
    const bad=structuredClone(review);bad.drafts[0].reps++;
    assert.equal(reduceWorkout(s,event(s,'level_remaining',{review:bad,approved:true})).reason,'LEVEL_REVIEW_CHANGED');
    const undone=apply(applied,'undo_level_remaining',{approved:true,sourceEventId:applied.events.at(-1).id});
    assert.deepEqual(undone.rows,before.rows);assert.deepEqual(restoreWorkout(undone).state,undone);
    const logged=apply(applied,'complete',{rowId:s.rows[2].id,actual:actual(40,12,1)});
    assert.equal(logged.rows[2].levelDraft,undefined);assert.equal(logged.rows[2].actual.reps,12);
    assert.equal(logged.rows[3].levelDraft.reps,11);assert.deepEqual(restoreWorkout(logged).state,logged);
    assert.deepEqual(s,before);
    console.log('M3E_AVERAGE_DRAFT_ATOMIC',JSON.stringify({atomic:true,repsSeparate:true,actualUntouched:true,exactUndo:true,coldReplay:true,consumedOnLog:true}));
});


test('load-only Level replaces an average entry suggestion and Undo restores its exact ownership',()=>{
    let s=start();s=apply(s,'complete',{rowId:s.rows[1].id,actual:actual(25,11,2)});
    const stock={unit:'lb',loads:[2500,3500,4000,4500]};
    const drafts=[{rowId:s.rows[2].id,load:45,reps:10,unit:'lb'},{rowId:s.rows[3].id,load:45,reps:12,unit:'lb'}];
    const average=reviewAverageWorkingDrafts(s,{slotId:'a',stock,expectedRevision:s.revision,drafts});
    s=apply(s,'level_remaining',{review:average,approved:true});
    const before=structuredClone(s),replacement=reviewRemainingWorkingLoad(s,{slotId:'a',stock,load:45,expectedRevision:s.revision});
    assert.equal(replacement.status,'remaining_working_load_review');
    assert.deepEqual(replacement.changes[0].previousDraft,s.rows[2].levelDraft);
    const replaced=apply(s,'level_remaining',{review:replacement,approved:true});
    assert.ok(replaced.rows.slice(2,4).every(r=>r.target.load===45&&!r.levelDraft&&r.actual===null&&r.target.reps===8));
    const undone=apply(replaced,'undo_level_remaining',{sourceEventId:replaced.events.at(-1).id,approved:true});
    assert.deepEqual(undone.rows,before.rows);assert.deepEqual(restoreWorkout(undone).state,undone);
    assert.deepEqual(s,before);
});


test('live pair conversion is atomic, exact, reversible before execution and preserves issued sets',()=>{
    const initial=start(),s=issueWorkout({...initial.issuance,allowSupersets:true,exercises:initial.issuance.exercises.map(e=>({...e,role:'hypertrophy_isolation',activeSeconds:35,targets:e.targets.filter(t=>t.kind==='working').slice(0,2)}))}).state;
    const paired=apply(s,'edit_live_sequence',{approved:true,sequenceChange:{slotId:'a',action:'add'}}),g=paired.executionGroups[0];
    const choice={slotId:'b',action:'convert',groupId:g.id,kind:'superset'};
    const review=reviewLiveSequence(paired,choice,EXERCISES);assert.equal(review.status,'live_sequence_review',JSON.stringify(review));
    const options=reviewLivePairOptions(paired,{slotId:'b',expectedRevision:paired.revision},EXERCISES);
    assert.deepEqual(JSON.parse(JSON.stringify(options)),options);assert.equal(options.mayAutoApply,false);
    assert.deepEqual(options.options.find(o=>o.choice.action==='convert'),{choice,review});
    assert.equal(reviewLivePairOptions(paired,{slotId:'b',expectedRevision:paired.revision-1},EXERCISES).reason,'STALE_LIVE_PAIR_OPTIONS');
    assert.deepEqual(review.previousGroup,g);assert.equal(review.schedule.rounds,2);
    assert.equal(reviewLiveSequence(paired,{...choice,groupId:'stale'},EXERCISES).reason,'STALE_OR_UNCHANGED_LIVE_SEQUENCE_CONVERSION');
    assert.equal(reviewLiveSequence(paired,choice,[]).reason,'SUPERSET_INELIGIBLE_EXERCISE');
    assert.equal(reduceWorkout(paired,event(paired,'edit_live_sequence',{sequenceChange:choice})).reason,'EXPLICIT_LIVE_SEQUENCE_APPROVAL_REQUIRED');
    const converted=apply(paired,'edit_live_sequence',{approved:true,sequenceChange:choice});
    assert.equal(converted.revision,paired.revision+1);assert.equal(converted.executionGroups.length,1);assert.equal(converted.executionGroups[0].kind,'superset');
    assert.deepEqual(converted.rows,paired.rows);assert.deepEqual(converted.issuance,paired.issuance);assert.deepEqual(converted.timer,paired.timer);
    assert.deepEqual(restoreWorkout(converted).state,converted);
    const backChoice={...choice,groupId:converted.executionGroups[0].id,kind:'ordered_sequence'};
    const back=apply(converted,'edit_live_sequence',{approved:true,sequenceChange:backChoice});
    assert.deepEqual(back.executionGroups[0].rowIds,g.rowIds);assert.equal(back.executionGroups[0].schedule,null);
    assert.deepEqual(restoreWorkout(back).state,back);
    const first=apply(converted,'complete',{rowId:converted.executionGroups[0].rowIds[0],actual:actual()});
    assert.equal(reviewLiveSequence(first,backChoice,EXERCISES).reason,'LIVE_SEQUENCE_UNSTARTED_AUTHORED_GROUP_REQUIRED');
    const removed=apply(back,'edit_live_sequence',{approved:true,sequenceChange:{slotId:'a',action:'remove'}});
    assert.deepEqual(removed.executionGroups,[]);assert.deepEqual(removed.rows,s.rows);
    console.log('M3E_ATOMIC_PAIR_CONVERSION',JSON.stringify({atomic:true,exactGroup:true,permission:true,catalog:true,consent:true,reverse:true,startedProtected:true,immutable:true,coldReplay:true}));
});


test('explicit nonadjacent partner selection moves only eligible whole slots and exact Undo restores order',()=>{
    const initial=start(),exercises=initial.issuance.exercises.map(e=>({...e,role:'hypertrophy_isolation'}));
    exercises.push({...structuredClone(exercises[1]),identity:{...identity('c'),equipmentInstanceId:'cable-c'}});
    const s=issueWorkout({...initial.issuance,exercises}).state,before=structuredClone(s);
    const choices=reviewLivePairOptions(s,{slotId:'a',expectedRevision:s.revision},EXERCISES);
    const option=choices.partners.find(p=>p.partnerSlotId==='c').options.find(o=>o.choice.kind==='ordered_sequence');
    assert.equal(option.review.status,'live_sequence_review',JSON.stringify(option.review));
    assert.deepEqual(option.review.afterSlots,['a','c','b']);assert.deepEqual(option.review.optionIds,['a','c']);
    assert.equal(reviewLiveSequence(s,{...option.choice,beforeSlots:['c','a','b']}).reason,'STALE_LIVE_PAIR_SELECTION');
    const protectedState=apply(s,'complete',{rowId:s.rows.find(r=>r.identity.slotId==='b').id,actual:actual()});
    assert.equal(reviewLiveSequence(protectedState,option.choice).reason,'LIVE_ORDER_PROTECTED_SLOT');
    assert.equal(reduceWorkout(s,event(s,'edit_live_sequence',{sequenceChange:option.choice})).reason,'EXPLICIT_LIVE_SEQUENCE_APPROVAL_REQUIRED');
    const paired=apply(s,'edit_live_sequence',{approved:true,sequenceChange:option.choice});
    assert.equal(paired.revision,s.revision+1);assert.deepEqual(paired.rows.map(r=>r.id),option.review.orderedRowIds);
    assert.deepEqual(paired.rows.map(r=>r.id).sort(),s.rows.map(r=>r.id).sort());assert.deepEqual(paired.issuance,s.issuance);assert.deepEqual(paired.timer,s.timer);
    assert.deepEqual(restoreWorkout(paired).state,paired);
    const undoChoice=reviewLivePairOptions(paired,{slotId:'c',expectedRevision:paired.revision},EXERCISES).options.find(o=>o.choice.action==='undo_selection').choice;
    const undone=apply(paired,'edit_live_sequence',{approved:true,sequenceChange:undoChoice});
    assert.deepEqual(undone.rows,s.rows);assert.deepEqual(undone.executionGroups,s.executionGroups);assert.deepEqual(restoreWorkout(undone).state,undone);
    const first=apply(paired,'complete',{rowId:paired.executionGroups[0].rowIds[0],actual:actual()});
    assert.equal(reviewLiveSequence(first,undoChoice).reason,'LIVE_PAIR_UNDO_REQUIRES_LATEST_SELECTION');
    const backward=reviewLivePairOptions(s,{slotId:'c',expectedRevision:s.revision},EXERCISES).partners.find(p=>p.partnerSlotId==='a').options[0];
    assert.equal(backward.review.status,'live_sequence_review');assert.deepEqual(backward.review.afterSlots,['b','c','a']);
    assert.deepEqual(s,before);
    console.log('M3E_EXPLICIT_PARTNER_SELECTION',JSON.stringify({atomic:true,explicitPartner:true,nonadjacent:true,backward:true,protectedCrossing:true,exactUndo:true,staleRefused:true,consent:true,coldReplay:true,immutable:true}));
});


test('latest ordinary pair addition conversion and removal each have exact replay-backed Undo',()=>{
    const initial=start(),s=issueWorkout({...initial.issuance,allowSupersets:true,exercises:initial.issuance.exercises.map(e=>({...e,role:'hypertrophy_isolation',activeSeconds:35,targets:e.targets.filter(t=>t.kind==='working').slice(0,2)}))}).state;
    const add=apply(s,'edit_live_sequence',{approved:true,sequenceChange:{slotId:'a',action:'add'}});
    const undo=(state,slotId='a')=>apply(state,'edit_live_sequence',{approved:true,sequenceChange:{slotId,action:'undo_change',sourceEventId:state.events.at(-1).id}});
    assert.deepEqual(undo(add).executionGroups,s.executionGroups);
    const converted=apply(add,'edit_live_sequence',{approved:true,sequenceChange:{slotId:'a',action:'convert',groupId:add.executionGroups[0].id,kind:'superset'}});
    const restored=undo(converted,'b');assert.deepEqual(restored.executionGroups,add.executionGroups);assert.deepEqual(restoreWorkout(restored).state,restored);
    const removed=apply(restored,'edit_live_sequence',{approved:true,sequenceChange:{slotId:'a',action:'remove'}});
    const again=undo(removed);assert.deepEqual(again.executionGroups,restored.executionGroups);assert.deepEqual(again.rows,s.rows);assert.deepEqual(again.issuance,s.issuance);
    assert.deepEqual(restoreWorkout(again).state,again);
    assert.equal(reviewLiveSequence(again,{slotId:'a',action:'undo_change',sourceEventId:removed.events.at(-1).id}).reason,'LIVE_PAIR_UNDO_REQUIRES_LATEST_CHANGE');
    console.log('M3E_GENERAL_PAIR_UNDO',JSON.stringify({addition:true,conversion:true,removal:true,exactPriorGroup:true,staleRefused:true,immutable:true,coldReplay:true}));
});


test('repeated pair Undo reconstructs from a single forward replay without recursive prefix expansion',()=>{
    const initial=start(),s=issueWorkout({...initial.issuance,exercises:initial.issuance.exercises.map(e=>({...e,role:'hypertrophy_isolation'}))}).state;
    let current=s;
    for(let i=0;i<24;i++){
        current=apply(current,'edit_live_sequence',{approved:true,sequenceChange:{slotId:'a',action:'add'}});
        current=apply(current,'edit_live_sequence',{approved:true,sequenceChange:{slotId:'a',action:'undo_change',sourceEventId:current.events.at(-1).id}});
    }
    assert.deepEqual(current.executionGroups,s.executionGroups);assert.deepEqual(current.rows,s.rows);assert.equal(current.events.length,48);
    assert.deepEqual(restoreWorkout(current).state,current);
});


test('ordinary planned pair may be removed for this workout only and exact Undo retains original issued group',()=>{
    const initial=start(),s=issueWorkout({...initial.issuance,exercises:initial.issuance.exercises.map(e=>({...e,role:'hypertrophy_isolation'})),executionGroups:[{id:'planned-a-b',kind:'ordered_sequence',optionIds:['a','b'],schedule:null}]}).state;
    assert.ok(s);const g=s.executionGroups[0],choice={action:'unpair_issued',slotId:'a',groupId:g.id};
    assert.equal(reviewLiveSequence(s,choice).status,'live_sequence_review');assert.equal(reviewLiveSequence(s,choice).plannedPairRetained,true);
    assert.equal(reviewLiveSequence(s,{action:'remove',slotId:'a'}).reason,'LIVE_SEQUENCE_UNSTARTED_AUTHORED_GROUP_REQUIRED');
    const removed=apply(s,'edit_live_sequence',{approved:true,sequenceChange:choice});
    assert.deepEqual(removed.executionGroups,[]);assert.deepEqual(removed.rows,s.rows);assert.deepEqual(removed.issuance,s.issuance);
    assert.deepEqual(restoreWorkout(removed).state,removed);
    const undone=apply(removed,'edit_live_sequence',{approved:true,sequenceChange:{action:'undo_change',slotId:'a',sourceEventId:removed.events.at(-1).id}});
    assert.deepEqual(undone.executionGroups,s.executionGroups);assert.deepEqual(restoreWorkout(undone).state,undone);
    const first=apply(s,'complete',{rowId:g.rowIds[0],actual:actual()});assert.equal(reviewLiveSequence(first,choice).reason,'ISSUED_PAIR_NOT_UNSTARTED');
    console.log('M3E_ISSUED_PAIR_LOCAL_REMOVAL',JSON.stringify({localOnly:true,issuedRetained:true,setsRetained:true,startedProtected:true,exactUndo:true,coldReplay:true}));
});


test('unequal live scheduled alternating pairs preserve both doses, ordinary tail rest, undo and cold receipts',()=>{
    for(const [countA,countB] of [[4,2],[2,4]]){
        const initial=start(),s=issueWorkout({...initial.issuance,allowSupersets:true,
            exercises:initial.issuance.exercises.map((e,i)=>({...e,role:'hypertrophy_isolation',activeSeconds:35,
                targets:Array.from({length:i?countB:countA},()=>target())}))}).state;
        const q={slotId:'a',action:'add_superset'},review=reviewLiveSequence(s,q,EXERCISES);
        assert.equal(review.status,'live_sequence_review',JSON.stringify(review));
        assert.equal(review.schedule.kind,'unequal_live_v1');
        assert.deepEqual([review.schedule.setsA,review.schedule.setsB,review.schedule.rounds,review.schedule.tailSets],[countA,countB,2,2]);
        const paired=apply(s,'edit_live_sequence',{approved:true,sequenceChange:q}),g=paired.executionGroups[0];
        const [ar,br]=['a','b'].map(slot=>s.rows.filter(r=>r.identity.slotId===slot));
        const expected=[ar[0],br[0],ar[1],br[1],...(countA>countB?ar:br).slice(2)].map(r=>r.id);
        assert.deepEqual(g.rowIds,expected);assert.deepEqual(paired.rows,s.rows);assert.deepEqual(paired.issuance,s.issuance);
        assert.deepEqual(restoreWorkout(paired).state,paired);
        const undo=reviewLivePairOptions(paired,{slotId:'a',expectedRevision:paired.revision},EXERCISES).options.find(o=>o.choice.action==='undo_change');
        assert.equal(undo.review.status,'live_sequence_review');
        const undone=apply(paired,'edit_live_sequence',{approved:true,sequenceChange:undo.choice});
        assert.deepEqual(undone.executionGroups,[]);assert.deepEqual(undone.rows,s.rows);
        assert.equal(reduceWorkout(paired,event(paired,'complete',{rowId:expected[1],actual:actual()})).reason,'EXECUTION_GROUP_ORDER_REQUIRED');
        let done=paired;
        for(const [i,id] of expected.entries()){
            const row=done.rows.find(r=>r.id===id);
            done=apply(done,'complete',{rowId:id,actual:actual(row.target.load,row.target.reps,row.target.rir)});
            if(i===4){assert.equal(done.timer.nextRowId,expected[5]);assert.equal(done.timer.deadline-done.timer.startedAt,90000);}
            assert.deepEqual(restoreWorkout(done).state,done);
        }
        done=apply(done,'finish');const receipts=workoutReceipts(done);
        assert.equal(receipts.status,'receipts_ready');
        assert.deepEqual(receipts.receipts.map(r=>r.plannedWorkingSets).sort((a,b)=>a-b),[2,4]);
        assert.deepEqual(restoreWorkout(done).state,done);
    }
    console.log('M3E_UNEQUAL_LIVE_ALTERNATING',JSON.stringify({bothDirections:true,exactOrder:true,tailRest:true,unchangedIssuance:true,undo:true,orderEnforced:true,coldReplay:true,exactReceiptDose:true}));
});

test('a finished workout read twice is the same, independent, and still checked byte for byte',async()=>{
    const {randomUUID}=await import('node:crypto');const {createSharedEngine}=await import('./shared-host.mjs');
    let clock=Date.parse('2026-12-14T15:00:00Z'),raw;const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.saved)raw=r.saved;return r.result;};
    await call('createPlanFromDraft',{state:{kind:0,goal:0,exp:1,split:'full_body',days:3,len:40,mus:{}},adv:{equipment:'full'}});
    let w=await call('startWorkout',{});
    for(const x of w.exercises.flatMap(x=>x.sets)){clock+=60000;await call(x.kind==='working'?'logSet':'skipSet',{rowId:x.rowId,load:50,reps:8,rir:2});}
    assert.equal((await call('finishWorkout')).status,'workout_finished');
    const saved=JSON.parse(raw).workspace.finishedWorkouts[0],first=restoreWorkout(saved),second=restoreWorkout(saved);
    assert.equal(first.status,'session_ready');assert.deepEqual(second,first);assert.equal(JSON.stringify(second.state),JSON.stringify(saved));
    assert.notEqual(second.state,saved);second.state.rows[0].actual=null;second.state.issuance.exercises.pop();
    assert.equal(JSON.stringify(restoreWorkout(saved).state),JSON.stringify(saved),'a changed copy never reaches the next reader');
    // A changed result is not the known one: it is replayed, and doesn't match.
    const forged=structuredClone(saved);forged.rows.find(r=>r.actual).actual.load+=50;
    assert.notEqual(JSON.stringify(restoreWorkout(forged).state),JSON.stringify(forged));
    const cut=structuredClone(saved);cut.events.splice(1,1);assert.equal(restoreWorkout(cut).status,'session_unresolved');
    // The records built from it: the same twice, never shared, and never those of a changed workout.
    const {reviewFinishedPerformance}=await import('./performance-records.mjs');
    const one=reviewFinishedPerformance([saved],{includeStrengthEvidence:true}),text=JSON.stringify(one);assert.equal(one.status,'performance_review');
    for(const k of Object.keys(one.records))one.records[k]=null;
    let seen=0;assert.equal(JSON.stringify(reviewFinishedPerformance([saved],{includeStrengthEvidence:true},(x,state)=>{seen++;assert.equal(state.workoutId,saved.workoutId);})),text);
    assert.equal(seen,1);assert.equal(JSON.stringify(reviewFinishedPerformance([saved],{includeStrengthEvidence:true})),text);
    assert.equal(reviewFinishedPerformance([cut]).reason,'WORKOUT_REPLAY_REQUIRED');assert.equal(reviewFinishedPerformance([saved,saved]).reason,'WORKOUT_REPLAY_REQUIRED');
});

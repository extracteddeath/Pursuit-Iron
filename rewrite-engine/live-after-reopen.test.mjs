import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

// Reopened mid-workout, the app's engine starts on a new clock timebase. Every
// change to the workout under way recovers the clock once, as a logged set
// does, so a lift added, swapped or given a set after reopening still counts.
test('the workout under way takes every change after the app reopens',{timeout:600000},async()=>{
    let clock=Date.parse('2026-12-29T15:00:00Z'),raw=null,e=null;
    const open=async()=>{e=await createSharedEngine({raw,today:'2026-12-29',newId:randomUUID,now:()=>clock+=200});};
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.saved)raw=r.saved;assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    const reopen=async()=>{clock+=45000;await open();};
    await open();
    await call('registerHostGym',{id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
        barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
        dumbbells:{minimum:5,maximum:100,increment:5},stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
            {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]});
    await call('createPlanFromDraft',{state:{kind:1,goal:0,exp:1,split:'ulppl',days:5,len:45,mus:{}},adv:{equipment:'full'}});
    assert.equal((await call('startWorkout',{})).status,'workout_ready');
    let w=await call('workout');
    clock+=90000;assert.equal((await call('logSet',{rowId:w.exercises[0].sets[0].rowId,load:45,reps:6,rir:3})).status,'workout_ready');
    const custom=await call('createCustomLift',{name:'My curl',baseExerciseId:'hammer'});
    assert.equal(custom.status,'custom_lift_created');
    const ok=(what,r)=>assert.equal(r.status,'workout_ready',what+' '+(r.reason??''));

    // A swap needs the day's own lifts, so it comes before a lift is added.
    await reopen();
    const third=(await call('workout')).exercises[2],opts=await call('workoutSwapOptions',{slotId:third.slotId});
    assert.equal(opts.status,'swap_options_ready',opts.reason);
    await reopen();
    const to=opts.options.find(o=>o.exerciseId!==third.exerciseId&&(o.loads?.length||o.anyWeight));
    assert.ok(to,'a swap offered');
    ok('swap a lift',await call('swapInWorkout',{slotId:third.slotId,exerciseId:to.exerciseId,load:to.loads?.[0]??20}));

    // A workout with a swap takes no added lift: the rest goes in a new one.
    await reopen();
    assert.equal((await call('discardWorkout')).status,'workout_discarded');
    assert.equal((await call('startWorkout',{})).status,'workout_ready');
    w=await call('workout');
    clock+=90000;ok('log a set',await call('logSet',{rowId:w.exercises[0].sets[0].rowId,load:45,reps:6,rir:3}));
    await reopen();
    const options=await call('workoutAddOptions');
    assert.equal(options.status,'add_options_ready',options.reason);
    await reopen();
    ok('add a lift',await call('addToWorkout',{exerciseId:custom.exerciseId,load:45,sets:3,reps:10,rir:2}));
    w=await call('workout');assert.ok(w.exercises.some(x=>x.exerciseId===custom.exerciseId),'the lift is in the workout');

    await reopen();
    const added=w.exercises.find(x=>x.exerciseId===custom.exerciseId);
    ok('log its set',await call('logSet',{rowId:added.sets[0].rowId,load:45,reps:10,rir:2}));

    // A set more after the lift's last one: its other sets done first.
    const main=(await call('workout')).exercises.find(x=>/cable/.test(x.exerciseId));
    assert.ok(main,'a cable lift today');
    for(const x of main.sets.filter(x=>x.status==='pending')){clock+=60000;ok('log a set',await call('logSet',{rowId:x.rowId,load:50,reps:12,rir:2}));}
    await reopen();
    ok('add a set',await call('addSet',{slotId:main.slotId}));
    w=await call('workout');assert.equal(w.exercises.find(x=>x.slotId===main.slotId).sets.length,main.sets.length+1);

    await reopen();
    // The set just added, still to do, taken out again.
    const extra=w.exercises.find(x=>x.slotId===main.slotId).sets.at(-1);
    ok('remove a set',await call('removeSet',{rowId:extra.rowId}));
    assert.equal((await call('workout')).exercises.find(x=>x.slotId===main.slotId).sets.length,main.sets.length);

    await reopen();
    const fin=await call('finishWorkout',{});
    assert.ok(/recorded|finished|ready/.test(fin.status),fin.status+' '+(fin.reason??''));
});

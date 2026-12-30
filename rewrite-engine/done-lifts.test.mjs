// Haiden, Dec 30: "Every screen should show the same exercises, even if they're
// swapped." A lift swapped in Today or during the workout is the lift Plan, the
// program page and the muscle map show for that day: before the workout, while
// it is open and once it is done (done-lifts.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

test('a swapped lift shows on every screen before, during and after its workout',{timeout:600000},async()=>{
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    assert.equal((await call('createPlanFromDraft',{state:{kind:0,goal:0,exp:1,split:'upper_lower',days:4,len:60,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    const day=async()=>(await call('planWeeks')).weeks[0].days[0].preview.map(x=>x.exerciseId);
    const onMap=async()=>{const m=await call('muscleMap');return new Set(m.muscles.flatMap(x=>(x.planned?.lifts??[]).map(l=>l.exerciseId)));};
    const direct=async()=>Object.fromEntries((await call('planWeeks')).weeks[0].muscles.map(m=>[m.id,m.direct]));
    const planned=await day(),ed=await call('programEditor'),lift=(await call('today')).model.outline.find(x=>x.swap&&!x.main);
    const to=(await call('swapOptions',{slotId:lift.slotId})).options[0].exerciseId;
    assert.equal((await call('swapTodayLift',{slotId:lift.slotId,exerciseId:to})).status,'today_lift_swapped');
    const want=planned.map(id=>id===lift.exerciseId?to:id);
    assert.deepEqual(await day(),want);assert.ok((await onMap()).has(to));
    // The editor edits the program, which keeps its lift, and says what the next workout has.
    const row=(await call('programEditor')).days[0].rows.find(r=>r.slotId===lift.slotId);
    assert.equal(row.exerciseId,lift.exerciseId);assert.ok(row.once&&row.once!==row.name);
    assert.ok(ed.days[0].rows.every(r=>r.once===null));
    const live=await call('startWorkout'),lifts=live.lifts??live.exercises;
    assert.deepEqual(await day(),want,'while the workout is open');
    // One set of another lift, then the rest of it as a third.
    let from,other;
    for(from of lifts.filter(x=>x.exerciseId!==to&&x.sets.length>1)){
        await call('logSet',{rowId:from.sets[0].rowId??from.sets[0].id,load:50,reps:8,rir:2});
        other=(await call('workoutSwapOptions',{slotId:from.slotId})).options[0];if(other)break;
    }
    assert.equal((await call('swapInWorkout',{slotId:from.slotId,exerciseId:other.exerciseId,load:40})).status,'workout_ready');
    const both=want.flatMap(id=>id===from.exerciseId?[id,other.exerciseId]:[id]);
    assert.deepEqual(await day(),both);
    assert.equal((await call('finishWorkout')).status,'workout_finished');
    assert.deepEqual(await day(),both,'and once it is done');
    const m=await onMap();assert.ok(m.has(to)&&m.has(other.exerciseId));
    // The week's sets still read the same from its lifts and on the map.
    const map=await call('muscleMap'),sets=await direct();
    for(const x of map.muscles)assert.equal(sets[x.key],x.planned.direct,x.key);
    assert.deepEqual((await call('planWeeks')).weeks[1].days[0].preview.map(x=>x.exerciseId),planned,'next week keeps the program\'s lifts');
});

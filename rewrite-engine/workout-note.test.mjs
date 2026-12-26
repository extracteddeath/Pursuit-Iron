import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

test('a finished workout\'s note is read, changed and taken off',{timeout:120000},async()=>{
    let t=Date.UTC(2026,11,14,15);
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>t+=200});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(r.error+' '+r.message);return r.result;};
    await call('registerHostGym',{id:'home',label:'Gym',unit:'lb',equipment:['dumbbell','bench'],dumbbells:{minimum:5,maximum:100,increment:5}});
    const w=await call('startQuickWorkout',{lifts:[{exerciseId:'db_curl',sets:1,reps:10,rir:2}]});
    await call('logSet',{rowId:w.exercises[0].sets[0].rowId,load:30,reps:10,rir:2});
    const {workoutId}=await call('finishWorkout',{note:' Slept badly '});
    assert.equal((await call('workoutNote',{workoutId})).text,'Slept badly');
    assert.equal((await call('saveWorkoutNote',{workoutId,text:'Slept badly, felt fine'})).text,'Slept badly, felt fine');
    assert.equal((await call('saveWorkoutNote',{workoutId,text:'  '})).text,'');
    assert.equal((await call('workoutNote',{workoutId})).text,'');
    assert.equal((await call('saveWorkoutNote',{workoutId,text:'Again'})).text,'Again');
    assert.equal((await call('saveWorkoutNote',{workoutId:'nope',text:'x'})).status,'workout_note_not_saved');
});

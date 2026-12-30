import test from 'node:test';
import assert from 'node:assert/strict';
import {createSharedEngine,createMemoryWorkspaceStore} from './shared-host.mjs';

test('ULPPL rest-day preview offers the same reviewed swaps as training today, without moving the workout',async()=>{
    let i=0,clock=Date.parse('2026-12-30T14:00Z'),raw=null;
    const reopen=()=>createSharedEngine({raw,today:new Date(clock).toISOString().slice(0,10),newId:()=>'swap-'+(++i),now:()=>clock+=100});
    let host=await reopen();
    const read=async()=> (await createMemoryWorkspaceStore(raw)).read();
    async function call(m,args={}){
        const r=JSON.parse(await host.call(m,JSON.stringify(args)));
        assert.equal(r.error,undefined,r.message);
        if(m==='swapOptions')assert.ok(!r.saved);
        if(r.saved)raw=r.saved;
        return r.result;
    }
    const draft={state:{kind:1,goal:2,exp:1,split:'ulppl',days:5,len:60,mus:{}},adv:{equipment:'full',barbellCap:2}};
    assert.equal((await call('createPlanFromDraft',draft)).status,'transaction_committed');
    assert.equal((await call('changeSchedule',{action:'weekdays',weekdays:[0,1,3,4,5]})).status,'schedule_changed');
    const before=await call('schedule'),plan=(await read()).plans[0],day=plan.weeks[0].sessions[0];
    assert.equal(before.canStart,false);
    assert.equal(before.upcoming[0].date,'2026-12-31');
    const bench=day.exercises.find(e=>e.prescription.role==='primary_strength');
    assert.equal((await call('swapOptions',{slotId:bench.slotId})).options.length,0);
    const {slotId}=day.exercises.find(e=>e.prescription.role==='hypertrophy_isolation');
    const offered=await call('swapOptions',{slotId});
    assert.ok(offered.options.length,offered.reason);
    assert.deepEqual(await call('schedule'),before);
    host=await reopen();
    assert.deepEqual(await call('schedule'),before);
    assert.equal((await call('trainToday')).status,'schedule_changed');
    assert.deepEqual(await call('swapOptions',{slotId}),offered);
    const swappedTo=offered.options[0].exerciseId;
    const done=await call('recordWorkout',{exercises:[{slotId,swappedTo,sets:[{load:10,reps:12,rir:2}]}]});
    assert.equal(done.status,'workout_recorded',done.reason);
    assert.equal(done.completed,1);
    host=await reopen();
    const saved=await read();
    assert.equal(saved.finishedWorkouts.length,1);
    assert.equal(saved.finishedWorkouts[0].issuance.exercises.find(e=>e.identity.slotId===slotId).identity.exerciseId,swappedTo);
    assert.deepEqual(saved.plans[0].weeks[0].sessions[0],day);
    const lower=plan.weeks[0].sessions[1];
    const next=await call('schedule');
    assert.equal(next.canStart,false);
    let found=false;
    for(const e of lower.exercises.filter(e=>e.prescription.role==='hypertrophy_isolation')){
        const preview=await call('swapOptions',{slotId:e.slotId});
        if(!preview.options.length)continue;
        assert.deepEqual(await call('schedule'),next);
        clock=Date.parse(next.upcoming[0].date+'T14:00Z');
        host=await reopen();
        assert.deepEqual(await call('swapOptions',{slotId:e.slotId}),preview);
        found=true;break;
    }
    assert.ok(found,'open lower day in the same issued week');
    assert.deepEqual((await read()).finishedWorkouts,saved.finishedWorkouts);
});

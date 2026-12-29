import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

// An ordinary bad day must never lock the next one: a lighter weight on one
// set, and missed reps on the lightest weights there are.
test('a program goes on after mixed weights and hard misses',async()=>{
    let clock=Date.parse('2027-01-04T15:00:00Z'),raw=null,e;
    const open=async()=>{e=await createSharedEngine({raw,today:new Date(clock).toISOString().slice(0,10),newId:randomUUID,now:()=>clock+=200});};
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.saved)raw=r.saved;assert.equal(r.error,undefined,m+' '+r.error+' '+r.message);return r.result;};
    await open();
    await call('registerHostGym',{id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
        barbell:{barWeight:45,platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2}]},dumbbells:{minimum:5,maximum:60,increment:5}});
    assert.equal((await call('createPlanFromDraft',{state:{step:5,kind:1,goal:1,exp:1,days:2,len:60,split:'full_body',splitPicked:true,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    for(let n=0;n<6;n++){
        const all=(await call('read')).view.nextSession.session.exercises,mixed=n<2,missed=n===2||n===3;
        const r=await call('recordWorkout',{exercises:all.map((l,k)=>({slotId:l.slotId,sets:Array.from({length:l.sets},(_,i)=>{
            const free=(l.prescription.loadingMode??'external_load')!=='external_load',base=k<2?65:20;
            return {position:i+1,load:free?0:mixed&&i===l.sets-1?base-10:base,reps:missed?2:8,rir:missed?0:2};})})),skipRefused:true});
        assert.equal(r.status,'workout_recorded',n+' '+r.reason+' '+(r.slotId??''));
        clock+=3*86400000;await open();await call('trainToday');
    }
});

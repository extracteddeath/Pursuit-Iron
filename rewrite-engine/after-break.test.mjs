import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

// Before Dec 29 2026 no program started again after three weeks without training.
const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','inclinebench','rack','dumbbell','machine','cable'],barbell:{barWeight:45,
    platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']}]};
for(const [split,days] of [['full_body',25],['full_body',100],['five_three_one',50]])test(split+' goes on after '+days+' days without training',async()=>{
    let clock=Date.parse('2027-01-04T15:00:00Z'),raw=null,e;
    const open=async()=>{e=await createSharedEngine({raw,today:new Date(clock).toISOString().slice(0,10),newId:randomUUID,now:()=>clock+=200});};
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.saved)raw=r.saved;assert.equal(r.error,undefined,m+' '+r.error+' '+r.message);return r.result;};
    await open();await call('registerHostGym',GYM);
    assert.equal((await call('createPlanFromDraft',{state:{step:5,kind:1,goal:1,exp:1,days:4,len:60,split,splitPicked:true,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    for(let n=0;n<4;n++){
        const all=(await call('read')).view.nextSession.session.exercises;
        const r=await call('recordWorkout',{exercises:all.map(l=>({slotId:l.slotId,sets:Array.from({length:l.sets},(_,i)=>({position:i+1,
            load:(l.prescription.loadingMode??'external_load')==='external_load'?80:0,reps:8,rir:2}))})),skipRefused:true});
        assert.equal(r.status,'workout_recorded',n+' '+r.reason+' '+r.slotId);
        clock+=(n===1?days:2)*86400000;await open();
        await call('trainToday');
    }
});

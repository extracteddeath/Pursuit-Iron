// Haiden, Dec 26: "ULPPL has triceps three days in a row". The builder's
// "triceps on lower days" option (on by default) could put triceps on the
// lower day between Upper and Push. With five or more days a week a lower day
// now takes triceps only where that doesn't make three triceps days running.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','leg_press','pullup_bar','inclinebench'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};

for(const [split,days] of [['ulppl',5],['pplul',5],['ppl',6]])for(const len of [45,60,90])
test(split+' '+len+' min: no three triceps days in a row',{timeout:600000},async()=>{
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>Date.parse('2026-12-14T15:00:00Z')});
    const call=async(m,a)=>JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a))).result;
    await call('registerHostGym',GYM);
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:1,exp:1,split,days,len,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    for(const week of (await call('read')).view.plan.weeks){
        const trains=week.sessions.map(d=>d.exercises.some(x=>EXERCISES.find(e=>e.id===x.exerciseId)?.muscles?.triceps));
        for(let i=0;i<trains.length;i++)
            assert.ok(!(trains[i]&&trains[(i+1)%trains.length]&&trains[(i+2)%trains.length]),
                'week '+week.id+' days '+(i+1)+'-'+((i+2)%trains.length+1)+': '+trains.join(' '));
    }
});

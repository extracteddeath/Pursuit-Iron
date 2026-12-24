// Every workout starts, whatever happened in the ones before. Whole programs
// are trained the way people train: sets left out, a lift skipped, reps missed,
// with and without weights saved for the gym. Before Dec 24, three of four such
// programs reached a day that refused to start (LOAD_REVIEW_REQUIRED and
// UNCONFIGURED_MANUAL_LOAD_NOT_SUPPORTED) and the apps had no way past it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};
const random=seed=>()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
// [seed, gym saved, builder draft, workouts]
const RUNS=[[2,true,{kind:1,goal:2,exp:1,split:'full_body',days:3,len:60,mus:{}},8],
    [4,true,{kind:1,goal:1,exp:1,split:'upper_lower',days:4,len:60,mus:{}},15],
    [1,false,{kind:1,goal:1,exp:1,split:'upper_lower',days:4,len:60,mus:{}},19]];
for(const [seed,gym,state,count] of RUNS)test('every workout starts after skipped sets, skipped lifts and missed reps: '+state.split+(gym?', weights saved':', no weights saved'),{timeout:900000},async()=>{
    const roll=random(seed);let clock=Date.parse('2026-12-14T15:00:00Z'),found=0;
    const engine=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock});
    const call=async(m,a)=>{const r=JSON.parse(await engine.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    if(gym)await call('registerHostGym',GYM);
    assert.equal((await call('createPlanFromDraft',{state,adv:{equipment:'full'}})).status,'transaction_committed');
    for(let n=1;n<=count;n++){
        let w=await call('startWorkout',{});
        assert.equal(w.status,'workout_ready','workout '+n+' '+JSON.stringify(w).slice(0,300));
        const left=new Set(w.exercises.filter(()=>roll()<.08).map(e=>e.slotId));
        for(const e of w.exercises){
            const work=e.sets.filter(x=>x.kind==='working'),cut=roll()<.2?1+Math.floor(roll()*2):0,miss=roll()<.15;
            for(const x of e.sets){
                const i=work.indexOf(x),now=w.exercises.find(q=>q.slotId===e.slotId).sets.find(q=>q.rowId===x.rowId);
                if(i<0||left.has(e.slotId)||cut&&i>0&&i>=work.length-cut){const r=await call('skipSet',{rowId:x.rowId});if(r.exercises)w=r;continue;}
                if(now.target.load===null&&now.start?.source==='last_time')found++;
                const reps=miss?Math.max(1,(now.target.reps??8)-3):(now.target.reps??8)+Math.floor(roll()*3);
                let r;for(const load of [now.target.load??now.start?.load??50,50,40,45,95,0]){r=await call('logSet',{rowId:x.rowId,load,reps,rir:miss?0:2});if(r.status==='workout_ready')break;}
                assert.equal(r.status,'workout_ready','workout '+n+' '+e.exerciseId+' '+JSON.stringify(r).slice(0,200));w=r;
            }
        }
        assert.equal((await call('finishWorkout')).status,'workout_finished');clock+=26*3600000;
    }
    assert.ok(found>0,'a lift with no set weight starts from the last one');
});

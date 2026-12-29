// The app closes and comes back between two sets of a lift (a phone drops a
// page, or the lifter answers a call). A short break changes nothing: the next
// weights are the same as without it. A long one holds that lift's weight, and
// never stops a later workout from starting.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

async function train(awayMs){
    let clock=Date.parse('2026-12-07T15:00:00Z'),raw=null,e=null;
    const open=async()=>{e=await createSharedEngine({raw,today:new Date(clock).toISOString().slice(0,10),newId:randomUUID,now:()=>clock+=200});};
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.saved)raw=r.saved;assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    await open();
    await call('registerHostGym',{id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell'],
        barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
        dumbbells:{minimum:5,maximum:100,increment:5},stations:[]});
    await call('createPlanFromDraft',{state:{kind:0,goal:0,exp:1,split:'full_body',days:3,len:45,mus:{}},adv:{equipment:'home'}});
    const weights=[];
    for(let n=0;n<6;n++){
        const start=await call('startWorkout',{});
        assert.equal(start.status,'workout_ready','workout '+(n+1)+' starts: '+start.reason+' '+(start.why??''));
        const w=await call('workout');
        weights.push(w.exercises.map(x=>[x.exerciseId,x.sets.map(s=>s.target?.load??s.load??null)]));
        for(const x of w.exercises)for(const [i,s] of x.sets.filter(s=>s.status==='pending').entries()){
            clock+=120000;
            if(awayMs&&i===1){clock+=awayMs;await open();}
            const r=await call('logSet',{rowId:s.rowId,load:s.target?.load??50,reps:12,rir:2});
            assert.equal(r.status,'workout_ready',x.exerciseId+' '+r.reason);
        }
        assert.equal((await call('finishWorkout',{})).status,'workout_finished');
        clock+=2*86400000;await open();
    }
    return weights;
}
test('closing the app between sets neither holds a lift back nor blocks a workout',{timeout:600000},async()=>{
    const [usual,brief,long]=await Promise.all([train(0),train(20000),train(45*60000)]);
    assert.deepEqual(brief,usual);
    assert.notDeepEqual(usual[3],usual[0],'the usual run earns heavier weights');
    const load=(run,n)=>Math.max(...run[n].find(([id])=>id==='barbell_bench')[1]);
    assert.ok(load(long,3)<load(usual,3),'a long break holds the weight');
});

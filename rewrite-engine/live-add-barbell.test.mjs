// A barbell lift can be added to a program workout as extra work. Before Dec 26
// the live addition options held no barbell lift, inside the plan or outside
// it, so Android's Add exercise kept a barbell lift's sets on the phone and a
// workout of only that lift never reached the engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};

test('a barbell lift added to a program workout is offered, logged and recorded',{timeout:900000},async()=>{
    const clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:75,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    let w=await call('startWorkout',{});
    assert.equal(w.status,'workout_ready');
    assert.ok(!w.exercises.some(x=>x.exerciseId==='barbell_row'));
    const o=await call('workoutAddOptions');
    assert.equal(o.status,'add_options_ready');
    const row=o.options.find(x=>x.exerciseId==='barbell_row');
    assert.ok(row?.outsidePlan,'offered as extra work outside the plan');
    assert.ok(row.loads.includes(95));
    assert.ok(o.options.some(x=>!x.outsidePlan),'the plan\'s own additions are still offered');
    w=await call('addToWorkout',{exerciseId:'barbell_row',load:95,sets:3,reps:8,rir:2});
    assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    const added=w.exercises.find(x=>x.exerciseId==='barbell_row');
    assert.equal(added.sets.filter(x=>x.kind==='working').length,3);
    for(const e of structuredClone(w).exercises)for(const x of e.sets){
        const now=w.exercises.find(q=>q.slotId===e.slotId).sets.find(q=>q.rowId===x.rowId);
        let r;for(const load of [now.target.load??now.start?.load??50,50,45,95,0]){r=await call('logSet',{rowId:x.rowId,load,reps:now.target.reps??8,rir:2});if(r.status==='workout_ready')break;}
        assert.equal(r.status,'workout_ready',e.exerciseId+' '+JSON.stringify(r).slice(0,200));w=r;
    }
    assert.equal((await call('finishWorkout')).status,'workout_finished');
    const s=await call('read');
    const h=await call('readHistory',{workspaceRevision:s.workspaceRevision,limit:1});
    assert.ok(JSON.stringify(h).includes('barbell_row'),'the finished workout has the barbell rows');
});

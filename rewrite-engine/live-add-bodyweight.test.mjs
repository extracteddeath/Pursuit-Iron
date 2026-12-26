// A bodyweight lift can be added to a program workout as extra work, even when
// the gym lists no movement for it. Before Dec 26 Add exercise offered only
// lifts with registered gym stock, so push-ups or pull-ups couldn't be added
// mid-workout. Gear the gym doesn't list is named rather than hiding the lift.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};

test('a bodyweight lift added to a program workout is offered, logged and recorded',{timeout:900000},async()=>{
    const clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:75,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    let w=await call('startWorkout',{});
    assert.equal(w.status,'workout_ready');
    const o=await call('workoutAddOptions');
    assert.equal(o.status,'add_options_ready');
    const push=o.options.find(x=>x.exerciseId==='pushup'),pull=o.options.find(x=>x.exerciseId==='pullup');
    assert.ok(push?.outsidePlan&&push.bodyweight,'push-up offered as extra work');
    assert.deepEqual(push.loads,[0]);
    assert.equal(push.gearMissing,undefined);
    assert.deepEqual(pull?.gearMissing,['pullup_bar'],'pull-up offered, naming the bar the gym lacks');
    assert.ok(!o.options.some(x=>x.exerciseId==='assisted-pullup'&&x.bodyweight),'loaded bodyweight lifts keep their stock');
    w=await call('addToWorkout',{exerciseId:'pushup',load:0,sets:3,reps:15,rir:2});
    assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    assert.equal(w.exercises.find(x=>x.exerciseId==='pushup').sets.filter(x=>x.kind==='working').length,3);
    for(const e of structuredClone(w).exercises)for(const x of e.sets){
        const now=w.exercises.find(q=>q.slotId===e.slotId).sets.find(q=>q.rowId===x.rowId);
        let r;for(const load of [now.target.load??now.start?.load??50,50,45,95,0]){r=await call('logSet',{rowId:x.rowId,load,reps:now.target.reps??8,rir:2});if(r.status==='workout_ready')break;}
        assert.equal(r.status,'workout_ready',e.exerciseId+' '+JSON.stringify(r).slice(0,200));w=r;
    }
    assert.equal((await call('finishWorkout')).status,'workout_finished');
    const s=await call('read');
    const h=await call('readHistory',{workspaceRevision:s.workspaceRevision,limit:1});
    assert.ok(JSON.stringify(h).includes('pushup'),'the finished workout has the push-ups');
    assert.equal((await call('startWorkout',{})).status,'workout_ready','the next workout still starts');
});

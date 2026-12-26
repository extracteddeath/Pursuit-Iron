import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {liftGoalView} from './lift-goal.mjs';

const caller=e=>async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(r.error+' '+r.message);return r.result;};

test('the goal in words',()=>{
    const scope={id:'s',unit:'lb'},at=(best,target)=>liftGoalView({scope,records:best?{estimated1RM:{value:best*100}}:{},goal:target?{targetLoad:target}:null});
    assert.equal(liftGoalView({scope:null}).can,false);
    assert.deepEqual([at(200).title,at(200).text,at(200).suggestion],['Set a goal','Best so far: about 200 lb for one rep.',210]);
    assert.deepEqual([at(200,225).title,at(200,225).text,at(200,225).percent],['Goal · 225 lb','About 200 lb now, 25 lb to go.',88]);
    assert.ok(at(230,225).reached);assert.equal(at(230,225).percent,100);assert.equal(at(224.9,225).percent,99,'not 100 before it is reached');
    assert.equal(at(null,225).percent,0);
});

test('a goal is set, moved, taken off and set again, also during a workout',{timeout:240000},async()=>{
    let t=Date.UTC(2026,11,14,15);
    const call=caller(await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>t+=200}));
    await call('registerHostGym',{id:'home',label:'Gym',unit:'lb',equipment:['dumbbell','bench'],dumbbells:{minimum:5,maximum:100,increment:5}});
    const q={exerciseId:'db_curl'};
    assert.equal((await call('liftGoal',q)).can,false);
    assert.equal((await call('saveLiftGoal',{...q,target:50})).reason,'LOGGED_SET_REQUIRED');
    let w=await call('startQuickWorkout',{lifts:[{exerciseId:'db_curl',sets:2,reps:10,rir:2}]});assert.equal(w.status,'workout_ready',JSON.stringify(w));
    await call('logSet',{rowId:w.exercises[0].sets[0].rowId,load:30,reps:10,rir:2});await call('finishWorkout');
    const v=await call('liftGoal',q);assert.ok(v.best>30&&v.target===null);
    assert.equal((await call('saveLiftGoal',{...q,target:0})).reason,'GOAL_WEIGHT_REQUIRED');
    const g=await call('saveLiftGoal',{...q,target:55});assert.equal(g.title,'Goal · 55 lb');assert.ok(g.percent>0&&!g.reached);
    assert.deepEqual((await call('liftGoals')).goals.map(x=>[x.name,x.target]),[['Dumbbell Curl',55]]);
    await call('startQuickWorkout',{lifts:[{exerciseId:'db_curl',sets:2,reps:10,rir:2}]});
    assert.equal((await call('saveLiftGoal',{...q,target:60})).target,60);
    await call('discardWorkout');
    assert.equal((await call('saveLiftGoal',{...q,target:null})).target,null);
    assert.deepEqual((await call('liftGoals')).goals,[]);
    assert.equal((await call('saveLiftGoal',{...q,target:65})).target,65);
});

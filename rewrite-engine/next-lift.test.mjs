import test from 'node:test';
import assert from 'node:assert/strict';
import {nextLiftBar,nextOpenLift,previousLift} from './next-lift.mjs';
import {createSharedEngine} from './shared-host.mjs';

const day=(open,groups=[])=>['Barbell Bench Press','Machine Triceps Extension','Incline Dumbbell Press','Cable Y-Raise'].map((name,i)=>({name,open:!!open[i],group:groups[i]??null}));

test('the next lift is the next one with sets left, going round to the start',()=>{
    assert.equal(nextOpenLift(day([1,1,1,1]),0),1);
    assert.equal(nextOpenLift(day([1,0,1,1]),0),2,'a finished lift is passed over');
    assert.equal(nextOpenLift(day([1,1,0,1]),3),0,'one skipped earlier comes up again');
    assert.equal(nextOpenLift(day([0,1,0,0]),3),1,'and so does a half-done one');
    assert.equal(nextOpenLift(day([0,0,0,1]),3),null,'the lift on screen is never its own next');
    assert.equal(nextOpenLift(day([0,0,0,0]),2),null);
    assert.equal(nextOpenLift([],0),null);
});
test('lifts done back to back alternate until both are finished',()=>{
    const g=[null,'A','A',null];
    assert.equal(nextOpenLift(day([1,1,1,1],g),1),2);
    assert.equal(nextOpenLift(day([1,1,1,1],g),2),1,'back to the first of the pair, not on to the next lift');
    assert.equal(nextOpenLift(day([1,0,1,1],g),2),3,'its partner is finished');
    assert.equal(nextOpenLift(day([1,0,0,1],g),2),3);
});
test('the button has the short name, a screen reader the full one, and the last lift finishes the workout',()=>{
    assert.deepEqual(nextLiftBar(day([1,1,1,1]),0),{next:1,done:false,text:'Next · Mach. Triceps Ext.',spoken:'Next exercise: Machine Triceps Extension',back:null,backSpoken:'No previous exercise'});
    assert.deepEqual(nextLiftBar(day([0,0,1,0]),2),{next:null,done:false,text:'Finish workout',spoken:'Finish workout',back:1,backSpoken:'Previous exercise: Machine Triceps Extension'});
    assert.deepEqual(nextLiftBar(day([0,0,0,0]),2),{next:null,done:true,text:'Finish workout',spoken:'Finish workout',back:1,backSpoken:'Previous exercise: Machine Triceps Extension'});
});
test('back goes one lift up the list, finished or not, and stops at the first',()=>{
    assert.deepEqual([3,2,1,0].map(i=>previousLift(day([0,1,0,1]),i)),[2,1,0,null]);
    const d=day([1,0,1,1]);d[1].gone=true;
    assert.equal(previousLift(d,2),0,'a lift swapped away whole is passed over');
    d[0].gone=true;assert.equal(previousLift(d,2),null);
});
test('Android asks the same rule',async()=>{
    const e=await createSharedEngine({raw:null,today:'2026-12-29',newId:()=>crypto.randomUUID(),now:()=>Date.now()});
    assert.deepEqual(JSON.parse(await e.call('nextLiftBar',JSON.stringify({lifts:day([1,1,0,1]),current:3}))).result,{status:'next_lift_ready',...nextLiftBar(day([1,1,0,1]),3)});
});

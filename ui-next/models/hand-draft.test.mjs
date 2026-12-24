import test from 'node:test';
import assert from 'node:assert/strict';
import {addDay,addLift,copyDay,emptyHandDraft,handDraftStarted,keepHandDraft,moveLift,readHandDraft,removeDay,removeLift,setLift} from './hand-draft.mjs';

const lift=(exerciseId,o={})=>({exerciseId,sets:3,reps:[8,12],rir:2,rest:90,method:'double',withNext:false,...o});
const made=(...lifts)=>lifts.reduce((d,l)=>addLift(d,0,l),emptyHandDraft());
const view=d=>d.days[0].lifts.map(l=>l.exerciseId+(l.withNext?'+':'')+l.sets).join(' ');
test('supersets keep the same sets and come apart cleanly',()=>{
    let d=setLift(made(lift('a',{sets:4}),lift('b'),lift('c')),0,0,{withNext:true});
    assert.equal(view(d),'a+4 b4 c3');
    assert.equal(view(setLift(d,0,1,{sets:2})),'a+2 b2 c3');
    assert.equal(view(removeLift(d,0,1)),'a4 c3','the lift after it is not pulled into the superset');
    assert.equal(view(moveLift(d,0,2,1)),'a4 c3 b4');
    assert.equal(view(moveLift(d,0,2,0)),'c3 a+4 b4');
    assert.equal(view(moveLift(d,0,0,2)),'b4 c3 a4');
});
test('days are added, copied and removed',()=>{
    const d=copyDay(made(lift('a')),0);
    assert.deepEqual(d.days.map(x=>[x.label,x.lifts.length]),[['Day 1',1],['Day 1 copy',1]]);
    d.days[1].lifts[0].reps[0]=1;assert.equal(d.days[0].lifts[0].reps[0],8);
    assert.equal(addDay(d).days.at(-1).label,'Day 3');
    assert.equal(removeDay(emptyHandDraft(),0).days.length,1);
});
test('an unfinished program survives leaving the screen; a damaged one is ignored',()=>{
    const saved=new Map(),was=globalThis.localStorage;
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)}});
    const d=made(lift('a'));keepHandDraft(d);assert.deepEqual(readHandDraft(),d);assert.ok(handDraftStarted(d));assert.ok(!handDraftStarted(emptyHandDraft()));
    for(const k of saved.keys())saved.set(k,'{"name":1}');assert.equal(readHandDraft(),null);
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:was});
});

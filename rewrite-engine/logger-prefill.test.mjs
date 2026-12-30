import test from 'node:test';
import assert from 'node:assert/strict';
import {loggerPrefill} from './logger-prefill.mjs';

const row=(id,slot,extra={})=>({id,kind:'working',status:'pending',identity:{slotId:slot},target:{load:null,unit:'lb',reps:[8,12],rir:2},...extra});
test('a set to do starts from the target, today\'s last weight, then last time\'s',()=>{
    assert.deepEqual(loggerPrefill(row('a','s',{target:{load:135,unit:'lb',reps:8}})),{load:135,reps:8,source:'target'});
    const done=[row('x','s',{status:'performed',actual:{load:95,unit:'lb',reps:10},completedAt:1}),
        row('y','s',{status:'performed',actual:{load:100,unit:'lb',reps:9},completedAt:2}),
        row('z','other',{status:'performed',actual:{load:300,unit:'lb',reps:5},completedAt:3})];
    assert.deepEqual(loggerPrefill(row('a','s'),done),{load:100,reps:8,source:'today'});
    const previous={byRowId:{a:{actual:{load:90,unit:'lb',reps:10}},b:{actual:{load:40,unit:'kg',reps:10}}}};
    assert.deepEqual(loggerPrefill(row('a','s'),[],previous),{load:90,reps:8,source:'last_time'});
    assert.deepEqual(loggerPrefill(row('b','s'),[],previous),{load:null,reps:8,source:null},'another unit is not carried over');
    assert.deepEqual(loggerPrefill(row('w','s',{kind:'warmup',target:{load:null,unit:'lb',reps:5}}),done),{load:null,reps:5,source:null});
});

test('more reps than last time start lighter; fewer keep the weight',()=>{
    const was=(load,reps,rir)=>({byRowId:{a:{actual:{load,unit:'lb',reps,rir}}}}),load=(p,stock)=>loggerPrefill(row('a','s'),[],p,stock).load;
    assert.equal(load(was(150,5,2)),135);
    assert.equal(load(was(150,5,2),[45,95,115,130,155]),130,'only a weight the gym has');
    assert.equal(load(was(150,5,2),[150]),150,'nothing lighter: the same weight');
    assert.equal(load(was(100,8,2)),100);
    assert.equal(load(was(100,15,2)),100);
    assert.equal(load(was(95,8,null)),95,'a set logged without an effort rating keeps its weight');
    assert.equal(load(was(95,8,1)),95,'the same reps keep the weight, harder or not');
    assert.equal(load(was(150,5,null)),135);
});

test('a speed double after heavy triples starts at about 70%; a back-off starts a tenth under today\'s top sets',()=>{
    const speed=row('a','speed',{target:{load:null,unit:'lb',reps:2,rir:10}});
    // 200 x 3 at RIR 2 is about 233 max; 2 reps with 10 in reserve is about 71% of it.
    assert.equal(loggerPrefill(speed,[],{byRowId:{a:{actual:{load:200,unit:'lb',reps:3,rir:2}}}}).load,165);
    const top=[1,2,3].map(i=>row('t'+i,'d1:barbell_bench',{status:'performed',actual:{load:i===3?195:200,unit:'lb',reps:4,rir:2},completedAt:i}));
    const back=row('b','d1:paused_bench',{target:{load:null,unit:'lb',reps:5,rir:3}});
    const links={backoffs:{'d1:paused_bench':{slotId:'d1:barbell_bench',permille:900}}};
    assert.deepEqual(loggerPrefill(back,top,links),{load:180,reps:5,source:'top_set'});
    assert.equal(loggerPrefill(back,top,links,[45,135,175,185]).load,175,'only a weight the gym has');
    assert.equal(loggerPrefill(back,top,{backoffs:{'d1:paused_bench':{slotId:'d1:barbell_bench',permille:875}}}).load,175);
    assert.deepEqual(loggerPrefill(back,[],links),{load:null,reps:5,source:null},'top sets not done yet: nothing to start from');
    const logged=[...top,row('b0','d1:paused_bench',{status:'performed',actual:{load:170,unit:'lb',reps:5,rir:3},completedAt:9})];
    assert.equal(loggerPrefill(back,logged,links).source,'today','its own set today comes first');
});
test('an un-logged set keeps the weight and reps it had',()=>{
    const row={id:'r1',kind:'working',status:'pending',identity:{slotId:'s'},target:{load:100,reps:8,rir:2,unit:'lb'}};
    const ev=(type,more={})=>({type,rowId:'r1',...more}),done=ev('complete',{actual:{load:95,reps:11,rir:1,unit:'lb'}});
    const of=(...events)=>loggerPrefill(row,[row],null,[],events);
    assert.deepEqual(of(done,ev('undo')),{load:95,reps:11,rir:1,source:'unlogged'});
    assert.deepEqual([of(done,ev('edit_actual',{actual:{load:90,reps:12,rir:null,unit:'lb'}}),ev('undo'))].map(x=>[x.load,x.reps,x.rir])[0],[90,12,null],'as last corrected');
    assert.equal(of(ev('skip'),ev('undo')).load,100,'a skipped set had none');
    assert.equal(of(done,ev('undo'),ev('edit_pending')).load,100,'a new target wins');
    assert.equal(of(done,ev('undo'),{type:'level_remaining',review:{slotId:'s'}}).load,100);
    assert.equal(of(done,ev('undo'),{type:'complete',rowId:'r2',actual:{load:1,reps:1,rir:1,unit:'lb'}}).load,95,'other sets change nothing');
});

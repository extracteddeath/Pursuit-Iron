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

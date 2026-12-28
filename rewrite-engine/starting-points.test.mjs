import test from 'node:test';
import assert from 'node:assert/strict';
import {startingPoints} from './starting-points.mjs';

const set=(id,load,reps,status='performed')=>({kind:'working',status,identity:{exerciseId:id},actual:status==='performed'?{load,reps,unit:'lb'}:null});
test('each lift\'s first workout gives its best set as a starting point, newest first, until it has a record',()=>{
    const w=[{finishedAt:1,rows:[set('bench',95,8),set('bench',100,5),set('row',50,10),set('curl',30,0,'skipped')]},
        {finishedAt:2,rows:[set('bench',135,5),set('squat',135,5),set('plank',0,1)]}];
    const p=startingPoints(w);
    assert.deepEqual(p.map(x=>x.exerciseId),['squat','plank','bench','row']);
    const bench=p.find(x=>x.exerciseId==='bench');
    assert.deepEqual([bench.head,bench.detail],['95 lb × 8','e1RM about 120 lb'],'the first workout only, its best estimate');
    assert.equal(p.find(x=>x.exerciseId==='plank').head,'1 rep');
    assert.deepEqual(startingPoints(w,{recorded:new Set(['bench','squat'])}).map(x=>x.exerciseId),['plank','row']);
    assert.equal(startingPoints(w,{limit:1}).length,1);
});

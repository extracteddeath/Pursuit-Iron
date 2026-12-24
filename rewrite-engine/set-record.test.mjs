import test from 'node:test';
import assert from 'node:assert/strict';
import {setRecords} from './set-record.mjs';
import {performanceMetrics} from './performance-records.mjs';

const past=sets=>Object.fromEntries(Object.entries(performanceMetrics(sets)).map(([k,value])=>[k,{value}]));
const metrics=(...a)=>setRecords(...a).map(r=>r.metric);

test('a set is a record only against an earlier workout and the sets before it today',()=>{
    const old=past([{load:100,reps:8},{load:95,reps:8}]);
    assert.deepEqual(metrics(null,[],{load:200,reps:5}),[],'a first workout only sets the mark');
    assert.deepEqual(metrics(old,[],{load:100,reps:8}),[],'equalling is not beating');
    assert.deepEqual(metrics(old,[],{load:105,reps:8}),['estimated1RM','heaviestLoad','highestSetVolume','loadAtReps']);
    assert.deepEqual(metrics(old,[{load:105,reps:8}],{load:105,reps:8}),[],'the same set again is no second record');
    assert.deepEqual(metrics(old,[],{load:102.5,reps:3}),['heaviestLoad'],'no earlier triple, so no best at three reps');
    assert.deepEqual(metrics(old,[],{load:70,reps:15}),['highestSetVolume'],'more than ten reps estimates no max');
    assert.deepEqual(setRecords(old,[],{load:105,reps:8}).at(-1),{metric:'loadAtReps',label:'Most load for 8 reps',value:'105 lb',up:'+5'});
    for(const bad of [{load:NaN,reps:5},{load:200,reps:0},{reps:5},null])assert.deepEqual(metrics(old,[],bad),[]);
});

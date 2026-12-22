import test from 'node:test';
import assert from 'node:assert/strict';
import {strengthSelections,strengthView} from './strength-view.mjs';
const row=(id,scope,cross)=>({scope,crossExerciseEstimate:cross,identity:{exerciseId:id}});
test('only a lift with a standard of its own is selected for the score',()=>{
    const d={standards:{choices:{'bb-bench':[row('barbell_bench','a',false)],'db-rdl':[row('db_rdl','b',true)],none:[]}}};
    assert.deepEqual(strengthSelections(d),{'bb-bench':'a'});
    assert.deepEqual(strengthSelections({standards:{status:'x'}}),{});
});
test('an unavailable dashboard gives its reason, never a score',()=>{
    assert.deepEqual(strengthView({status:'y',reason:'Z'}),{status:'strength_unavailable',reason:'Z'});
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {historyCorrectionDraft} from './history-edit.mjs';
test('blank and malformed historical edits never become zero or partial writes',()=>{
    const actual={load:20,unit:'lb',reps:12,rir:2,rirSource:'reported'};
    for(const edit of [{w:''},{w:' '},{w:'.'},{w:'1..2'},{w:'1e2'},{w:'-5'},{r:''},{r:'0'},{r:'1.5'},{w:0}])
        assert.equal(historyCorrectionDraft(actual,edit).reason,'ENTER_VALID_WEIGHT_AND_REPS');
    assert.deepEqual(historyCorrectionDraft(actual,{w:'0'}).actual,{...actual,load:0});
    assert.deepEqual(historyCorrectionDraft(actual,{w:'20.25',r:'11'}).actual,{...actual,load:20.25,reps:11});
    assert.deepEqual(historyCorrectionDraft(actual,{r:'10'}).actual,{...actual,reps:10});
    assert.deepEqual(historyCorrectionDraft(actual,{}).actual,actual);
    assert.equal(actual.load,20);
});

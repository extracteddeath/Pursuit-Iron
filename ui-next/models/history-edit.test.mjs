import test from 'node:test';
import assert from 'node:assert/strict';
import {historyCorrectionDraft,setPendingCorrections,matchesPendingCorrections,pendingCorrections,clearPendingCorrections} from './history-edit.mjs';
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

test('historical correction drafts refuse different source and workspace revisions',()=>{
    const edit={row:{w:'25'}},source={workoutId:'source',revision:4};
    assert.equal(setPendingCorrections('source',edit,{workoutRevision:4,workspaceRevision:9}),true);
    edit.row.w='0';
    assert.equal(pendingCorrections.edits.row.w,'25');
    assert.equal(matchesPendingCorrections(source,9),true);
    assert.equal(matchesPendingCorrections({...source,revision:5},9),false);
    assert.equal(matchesPendingCorrections(source,10),false);
    assert.equal(matchesPendingCorrections({...source,workoutId:'other'},9),false);
    assert.equal(setPendingCorrections('source',edit),false);
    assert.equal(matchesPendingCorrections(source,9),false);
    clearPendingCorrections();
});

test('identical replacement draft has a distinct owner and refuses obsolete cancellation',()=>{
    const edits={row:{w:'25'}},revision={workoutRevision:4,workspaceRevision:9};
    assert.equal(setPendingCorrections('source',edits,revision),true);
    const old=pendingCorrections.generation;
    assert.equal(setPendingCorrections('source',edits,revision),true);
    const current=pendingCorrections.generation;
    assert.notEqual(old,current);
    assert.equal(clearPendingCorrections(old),false);
    assert.equal(pendingCorrections.generation,current);
    assert.equal(matchesPendingCorrections({workoutId:'source',revision:4},9),true);
    assert.equal(clearPendingCorrections(current),true);
    assert.equal(matchesPendingCorrections({workoutId:'source',revision:4},9),false);
});

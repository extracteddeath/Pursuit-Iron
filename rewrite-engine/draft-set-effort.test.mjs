import assert from 'node:assert/strict';
import test from 'node:test';
import {reviewDraftSetEffort,reportedEffortEvidence} from './draft-set-effort.mjs';

test('draft entry projects verified effort only for the exact current row and inputs',()=>{
    const frame={workspaceRevision:43,workoutId:'synthetic',workoutRevision:2,rowId:'first'};
    const draft={...frame,load:100,reps:8};
    const evidence=Object.freeze({...draft,low:1,high:2,plannedRir:3,receiptIds:Object.freeze(['one','two','three'])});
    assert.equal(reviewDraftSetEffort(null,draft).reason,'COMPARABLE_HISTORY_REQUIRED');
    for(const key of Object.keys(frame))assert.equal(reviewDraftSetEffort(evidence,{...draft,[key]:null}).reason,'DRAFT_VIEW_STALE');
    for(const edit of [{load:105},{reps:9},{load:NaN}])assert.equal(reviewDraftSetEffort(evidence,{...draft,...edit}).reason,'MATCHING_DRAFT_REQUIRED');
    const report=reviewDraftSetEffort(evidence,draft);
    assert.deepEqual(report.differenceFromPlan,[-2,-1]);
    assert.deepEqual(reviewDraftSetEffort(JSON.parse(JSON.stringify(evidence)),draft),report);
    assert.deepEqual(draft,{...frame,load:100,reps:8});
});

test('effort provenance distinguishes explicitly confirmed plan values from defaults and legacy rows',()=>{
    const row={target:{rir:2},issuedTarget:{rir:2},actual:{rir:2}};
    assert.equal(reportedEffortEvidence(row),'unavailable');
    assert.equal(reportedEffortEvidence({...row,actual:{rir:2,rirSource:'reported'}}),'reported');
    assert.equal(reportedEffortEvidence({...row,actual:{rir:1,rirSource:'prefilled'}}),null);
    assert.equal(reportedEffortEvidence({...row,actual:{rir:1}}),'legacy_different');
    assert.equal(reportedEffortEvidence({...row,actual:{rir:null,rirSource:'reported'}}),null);
    assert.equal(reportedEffortEvidence({...row,actual:{rir:11,rirSource:'reported'}}),null);
    assert.equal(reportedEffortEvidence({...row,actual:{rir:1,rirSource:'unknown'}}),null);
});

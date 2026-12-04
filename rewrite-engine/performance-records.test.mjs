import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewPerformanceReceipts,reviewFinishedPerformance} from './performance-records.mjs';
const identity={exerciseId:'bench',slotId:'upper:bench',gymId:'gym',equipmentInstanceId:'rack',attachmentId:'none'};
function receipt(n,rows,extra={}){
    return {identity:{...identity},unit:'lb',receiptId:'r'+n,workoutId:'w'+n,completedAt:n*1000,
        verified:true,completed:true,plannedWorkingSets:rows.length,
        progressionContext:{phase:'hypertrophy_accumulation',method:'double',reps:[6,10],rir:2,sets:rows.length},
        sets:rows.map(([load,reps,rir],i)=>({position:i+1,status:'performed',load,reps,rir:rir??2})),...extra};
}
const review=(...r)=>reviewPerformanceReceipts(r);
const plateau=r=>Object.values(r.plateaus).at(-1);
const a=[[225,8],[205,8],[205,8]];
test('same top set, more working volume is progress and earns a volume PR',()=>{
    const r=review(receipt(1,a),receipt(2,[...a,[205,8]]));
    assert.equal(plateau(r).status,'progressing');
    assert.ok(plateau(r).gains.includes('totalLoadVolume'));
    assert.ok(r.events.some(e=>e.metric==='totalLoadVolume'&&e.value===676000));
    assert.ok(r.events.some(e=>e.metric==='totalReps'));
    assert.ok(!r.events.some(e=>e.metric==='heaviestLoad'));
});
test('heaviest actual weight and e1RM are independent records, ties do not notify',()=>{
    const r=review(receipt(1,[[225,8]]),receipt(2,[[245,2]]),receipt(3,[[235,9]]),receipt(4,[[235,9]]));
    assert.ok(r.events.some(e=>e.workoutId==='w2'&&e.metric==='heaviestLoad'));
    assert.ok(!r.events.some(e=>e.workoutId==='w2'&&e.metric==='estimated1RM'));
    assert.ok(r.events.some(e=>e.workoutId==='w3'&&e.metric==='estimated1RM'));
    assert.ok(!r.events.some(e=>e.workoutId==='w4'));
});
test('same load more reps and same work at lower effort both prevent a plateau',()=>{
    const rep=review(receipt(1,a),receipt(2,[[225,9],[205,8],[205,8]]));
    assert.ok(plateau(rep).gains.includes('repsAtLoad:22500'));
    const effort=review(receipt(1,a),receipt(2,[[225,8,3],[205,8],[205,8]]));
    assert.ok(plateau(effort).gains.includes('matchedEffort'));
    assert.equal(plateau(effort).status,'progressing');
});
test('four comparable flat exposures are only a plateau candidate; regression is separate',()=>{
    assert.equal(plateau(review(receipt(1,a),receipt(2,a),receipt(3,a))).status,'insufficient_comparable_history');
    assert.equal(plateau(review(...[1,2,3,4].map(n=>receipt(n,a)))).status,'plateau_candidate');
    assert.equal(plateau(review(receipt(1,a),receipt(2,[[225,7],[205,7],[205,7]]))).status,'review_regression');
});
test('shortened and recovery work reset the plateau window and PRs survive slot changes',()=>{
    const r=review(receipt(1,a),receipt(2,a),receipt(3,a,{shortened:true}),receipt(4,a));
    assert.equal(plateau(r).status,'insufficient_comparable_history');
    const p=review(receipt(1,a),receipt(2,[[245,8]],{identity:{...identity,slotId:'new'}}));
    assert.ok(p.events.some(e=>e.metric==='heaviestLoad'));
    const other=review(receipt(1,a),receipt(2,[[245,8]],{identity:{...identity,equipmentInstanceId:'different'}}));
    assert.equal(other.events.length,0);
    const rec=receipt(3,a);rec.progressionContext.phase='recovery';
    assert.equal(plateau(review(receipt(1,a),receipt(2,a),rec,receipt(4,a))).status,'insufficient_comparable_history');
});
test('duplicate receipts, malformed actuals and invalid snapshots refuse; skipped sets cannot manufacture records',()=>{
    const one=receipt(1,a);
    assert.equal(review(one,one).status,'performance_unresolved');
    const malformed=receipt(2,a);malformed.sets[0].reps=-1;
    assert.equal(review(one,malformed).status,'performance_unresolved');
    const skipped=receipt(2,a);skipped.sets[0]={position:1,status:'skipped',load:999,reps:99};
    assert.equal(review(one,skipped).events.length,0);
    assert.equal(reviewFinishedPerformance([{}]).status,'performance_unresolved');
});
test('multiple exercise slots aggregate session work; replaying the same history is idempotent',()=>{
    const first=receipt(1,a),second=receipt(2,a),third=receipt(2,[[205,8]],{receiptId:'other',
        identity:{...identity,slotId:'second:bench'}});
    const r=review(first,second,third);
    assert.ok(r.events.some(e=>e.metric==='totalLoadVolume'&&e.workoutId==='w2'));
    assert.deepEqual(review(third,first,second),r);
});

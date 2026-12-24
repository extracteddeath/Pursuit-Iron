import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewProgression} from './double-progression.mjs';

const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'gym-a',
    equipmentInstanceId:'rack-a',attachmentId:'none'};
const request=(method,reps=8,rir=2)=>({identity:{...identity},
    prescription:{sets:3,reps:[8,12],rir:2,method},asOf:200,loadingMode:'external_load',
    inventory:{kind:'grid',unit:'lb',minimum:45,maximum:225,increment:5},
    history:[{identity:{...identity},receiptId:'verified',completedAt:100,unit:'lb',
        verified:true,completed:true,plannedWorkingSets:3,
        sets:[1,2,3].map(position=>({position,status:'performed',load:155,reps,rir}))}]});
test('linear progression earns the next physical load on complete in-range work, unlike double',()=>{
    const r=request('linear',8,4),before=structuredClone(r);
    const result=reviewProgression(r);
    assert.equal(result.reason,'LINEAR_COMPLETE_EXPOSURE');
    assert.deepEqual(result.targets.map(t=>[t.load,t.reps]),[[160,8],[160,8],[160,8]]);
    assert.deepEqual(r,before);
    assert.equal(reviewProgression(request('double')).targets[0].load,155);
    const unknown=request('linear',8,null);
    assert.equal(reviewProgression(unknown).targets[0].load,155);
    r.history[0].sets[1]={position:2,status:'skipped'};
    assert.equal(reviewProgression(r).reason,'HOLD_INCOMPLETE_EXPOSURE');
    assert.equal(reviewProgression(r).targets[0].load,155);
});
test('linear does not increase on harder-than-prescribed or incomplete working sets',()=>{
    const r=request('linear',8,1);
    assert.equal(reviewProgression(r).targets[0].load,155);
    r.prescription.sets=4;
    r.history[0].sets.forEach(s=>s.rir=3);
    assert.equal(reviewProgression(r).targets[0].load,155);
    const missed=request('linear',6,0);
    assert.equal(reviewProgression(missed).reason,'REPEATED_VERIFIED_HARD_MISS');
    assert.deepEqual(reviewProgression(missed).targets.map(t=>[t.load,t.reps]),[[150,8],[150,8],[150,8]]);
});
test('ladder advances a shared rung only with complete sufficient effort, then adds load',()=>{
    const r=request('ladder',9,3);
    r.history[0].sets[1].reps=10;
    assert.equal(reviewProgression(r).reason,'LADDER_NEXT_RUNG');
    assert.deepEqual(reviewProgression(r).targets.map(t=>[t.load,t.reps]),[[155,10],[155,10],[155,10]]);
    r.history[0].sets[2].rir=2;
    assert.equal(reviewProgression(r).reason,'LADDER_REPEAT_RUNG');
    assert.deepEqual(reviewProgression(r).targets.map(t=>t.reps),[9,9,9]);
    const full=request('ladder',12,2);
    assert.equal(reviewProgression(full).reason,'ALL_SETS_EARNED_NEXT_INCREMENT');
    assert.deepEqual(reviewProgression(full).targets.map(t=>[t.load,t.reps]),[[160,8],[160,8],[160,8]]);
});
test('bodyweight-only ladder progresses reps without treating body mass as external load',()=>{
    const r=request('ladder',9,3);
    r.loadingMode='bodyweight';
    r.inventory={kind:'exact',unit:'lb',loads:[0]};
    r.history[0].sets.forEach(s=>s.load=0);
    assert.deepEqual(reviewProgression(r).targets.map(t=>[t.load,t.reps]),[[0,10],[0,10],[0,10]]);
    r.history[0].sets.forEach(s=>{s.reps=12;s.rir=2;});
    assert.equal(reviewProgression(r).reason,'BODYWEIGHT_LADDER_COMPLETE');
    // A hard miss has no lighter load to move to: repeat the lowest rung in range.
    r.history[0].sets.forEach(s=>{s.reps=5;s.rir=0;});
    assert.equal(reviewProgression(r).reason,'LADDER_REPEAT_RUNG');
    assert.deepEqual(reviewProgression(r).targets.map(t=>[t.load,t.reps]),[[0,8],[0,8],[0,8]]);
    r.history=[];
    assert.equal(reviewProgression(r).reason,'EXPLICIT_CALIBRATION');
    r.inventory.loads=[0,5];
    assert.equal(reviewProgression(r).reason,'BODYWEIGHT_ONLY_INVENTORY_REQUIRED');
});

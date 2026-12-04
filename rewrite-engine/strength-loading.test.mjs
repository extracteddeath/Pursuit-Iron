import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewProgression} from './double-progression.mjs';
import {estimateStrengthNumerator,reviewPercentageLoading} from './strength-loading.mjs';

const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'gym-a',
    equipmentInstanceId:'rack-a',attachmentId:'none'};
const request=(reps=5,rir=3)=>({identity:{...identity},prescription:{sets:3,reps:[3,5],rir:2,method:'e1rm'},
    asOf:200,loadingMode:'external_load',
    inventory:{kind:'grid',unit:'lb',minimum:45,maximum:500,increment:5},
    history:[{identity:{...identity},unit:'lb',receiptId:'verified',completedAt:100,
        verified:true,completed:true,plannedWorkingSets:3,
        sets:[1,2,3].map(position=>({position,status:'performed',load:200,reps,rir}))}]});
test('effort adjusted strength estimate is exact and refuses unreliable effort',()=>{
    assert.equal(estimateStrengthNumerator({load:200,reps:5,rir:3}),760000);
    assert.equal(estimateStrengthNumerator({load:200,reps:10,rir:4}),null);
    assert.equal(estimateStrengthNumerator({load:200,reps:5,rir:null}),null);
    assert.equal(estimateStrengthNumerator({load:0,reps:5,rir:3}),null);
});
test('estimated strength earns one increment at most and accounts for later working sets',()=>{
    const r=request(),before=structuredClone(r);
    const result=reviewProgression(r);
    assert.equal(result.reason,'E1RM_EARNED_AVAILABLE_INCREMENT');
    assert.deepEqual(result.targets.map(t=>[t.load,t.reps,t.rir]),[[205,3,2],[205,3,2],[205,3,2]]);
    assert.deepEqual(r,before);
    r.history[0].sets[2].reps=3;r.history[0].sets[2].rir=2;
    const held=reviewProgression(r);
    assert.equal(held.reason,'E1RM_HOLD_VERIFIED_LOAD');
    assert.equal(held.targets[0].load,200);
    const large=request(8,4);
    large.inventory={kind:'exact',unit:'lb',loads:[200,225]};
    assert.equal(reviewProgression(large).targets[0].load,200);
});
test('estimated strength refuses missing evidence, mixed loads and changed exposure sizes',()=>{
    const r=request();
    r.history[0].sets[2].rir=null;
    assert.equal(reviewProgression(r).reason,'E1RM_RELIABLE_EFFORT_REQUIRED');
    r.history[0].sets[2].rir=2;r.history[0].sets[2].load=195;
    assert.equal(reviewProgression(r).reason,'E1RM_MIXED_LOAD_REVIEW_REQUIRED');
    r.history[0].sets[2].load=200;r.prescription.sets=4;
    assert.equal(reviewProgression(r).reason,'E1RM_COMPLETE_EXPOSURE_REQUIRED');
    r.history=[];
    assert.equal(reviewProgression(r).reason,'E1RM_VERIFIED_EXPOSURE_REQUIRED');
});
test('estimated strength decreases only for widespread verified difficult misses',()=>{
    const r=request(2,0);
    const result=reviewProgression(r);
    assert.equal(result.reason,'E1RM_VERIFIED_HARD_MISS');
    assert.equal(result.targets[0].load,195);
    r.history[0].sets[1].reps=5;r.history[0].sets[1].rir=2;
    r.history[0].sets[2].reps=5;r.history[0].sets[2].rir=2;
    assert.equal(reviewProgression(r).targets[0].load,200);
});
const percentage=()=>({basis:{kind:'training_max',load:215,unit:'lb',revision:'tm-v1',approved:true},
    inventory:{kind:'grid',unit:'lb',minimum:45,maximum:500,increment:5},
    rows:[{position:1,permille:650,reps:5,rir:3,amrap:false},
        {position:2,permille:750,reps:5,rir:2,amrap:false},
        {position:3,permille:850,reps:5,rir:1,amrap:true}]});
test('percentage rows preserve approved basis, exact reps and AMRAP without rounding above target',()=>{
    const r=percentage(),before=structuredClone(r),result=reviewPercentageLoading(r);
    assert.equal(result.reason,'APPROVED_PERCENTAGE_ROWS');
    assert.deepEqual(result.targets.map(t=>[t.load,t.reps,t.amrap]),[[135,5,false],[160,5,false],[180,5,true]]);
    assert.equal(result.evidence.basis.revision,'tm-v1');
    assert.equal(result.mayAutoApply,false);
    assert.deepEqual(r,before);
});
test('percentage rows refuse unapproved basis, incompatible units and nonexistent stock',()=>{
    const r=percentage();r.basis.approved=false;
    assert.equal(reviewPercentageLoading(r).reason,'APPROVED_PERCENTAGE_BASIS_REQUIRED');
    r.basis.approved=true;r.basis.unit='kg';
    assert.equal(reviewPercentageLoading(r).reason,'APPROVED_PERCENTAGE_BASIS_REQUIRED');
    r.basis.unit='lb';r.inventory={kind:'exact',unit:'lb',loads:[150,200]};
    assert.equal(reviewPercentageLoading(r).reason,'PERCENTAGE_LOAD_UNAVAILABLE');
    r.inventory=percentage().inventory;r.rows[2].position=2;
    assert.equal(reviewPercentageLoading(r).reason,'INVALID_PERCENTAGE_ROW');
});

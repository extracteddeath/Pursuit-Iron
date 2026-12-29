import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewDynamicProgression,reviewProgression} from './double-progression.mjs';

const identity={exerciseId:'db_curl',slotId:'upper:curl',gymId:'gym-a',
    equipmentInstanceId:'db-stock-a',attachmentId:'none'};
const make=()=>({identity:{...identity},prescription:{sets:3,reps:[8,12],rir:2,method:'dynamic'},
    asOf:200,loadingMode:'external_load',inventory:{kind:'exact',unit:'lb',loads:[25,30,35,40,42.5,45]},
    history:[{identity:{...identity},unit:'lb',receiptId:'actual',completedAt:100,
        verified:true,completed:true,plannedWorkingSets:3,sets:[
            {position:1,status:'performed',load:40,reps:12,rir:2},
            {position:2,status:'performed',load:35,reps:10,rir:3},
            {position:3,status:'performed',load:35,reps:6,rir:0}
        ]}]});
test('dynamic progression uses each actual position independently and never assigns the heaviest set globally',()=>{
    const r=make(),before=structuredClone(r),result=reviewDynamicProgression(r);
    assert.equal(result.status,'progression_review');
    assert.deepEqual(result.targets.map(t=>[t.position,t.load,t.reps,t.rir]),
        [[1,42.5,8,2],[2,35,11,2],[3,30,8,2]]);
    assert.deepEqual(result.evidence.map(e=>e.reason),
        ['POSITION_EARNED_INCREMENT','POSITION_EARNED_REP','VERIFIED_POSITION_HARD_MISS']);
    assert.deepEqual(r,before);
    assert.deepEqual(reviewProgression(r),result);
});
test('skipped or newly added positions need their own explicit calibration; do not shift history',()=>{
    const r=make();
    r.history[0].sets[1]={position:2,status:'skipped'};
    const refused=reviewDynamicProgression(r);
    assert.equal(refused.reason,'POSITION_CALIBRATION_REQUIRED');
    assert.equal(refused.detail.position,2);
    assert.equal(refused.targets,null);
    r.positionBaselines=[{position:2,load:30,unit:'lb'}];
    assert.deepEqual(reviewDynamicProgression(r).targets.map(t=>[t.position,t.load,t.reps]),
        [[1,40,12],[2,30,8],[3,30,8]]);
    r.prescription.sets=4;
    assert.equal(reviewDynamicProgression(r).detail.position,4);
    r.positionBaselines.push({position:4,load:25,unit:'lb'});
    const result=reviewDynamicProgression(r);
    assert.equal(result.targets[0].load,40,'changed volume cannot award an increase');
    assert.equal(result.targets[3].load,25);
});
test('unknown effort holds verified load and incompatible equipment never supplies progression evidence',()=>{
    const r=make();
    r.history[0].sets[0].rir=null;
    r.history[0].sets[2].rir=null;
    const result=reviewDynamicProgression(r);
    assert.deepEqual(result.targets.map(t=>t.load),[40,35,35]);
    r.history[0].identity.gymId='gym-b';
    assert.equal(reviewDynamicProgression(r).reason,'CALIBRATION_REQUIRED');
});
test('no fictitious 38.5 lb dumbbell, lower-than-stock weight or maximum load increase',()=>{
    const r=make();
    r.history[0].sets[0].load=38.5;
    assert.equal(reviewDynamicProgression(r).reason,'VERIFIED_LOAD_NOT_AVAILABLE');
    r.history[0].sets[0].load=45;
    r.history[0].sets[2].load=25;
    assert.equal(reviewDynamicProgression(r).targets[2].load,25,'the lightest dumbbell stays');
    r.history[0].sets[2].rir=3;
    const result=reviewDynamicProgression(r);
    assert.equal(result.targets[0].load,45);
    assert.equal(result.evidence[0].reason,'EQUIPMENT_MAXIMUM_REACHED');
});
test('manual mixed-load targets are not changed by the dynamic authority',()=>{
    const r=make();
    r.manualTargets=[40,35,30].map((load,i)=>({position:i+1,load,unit:'lb',reps:9,rir:3}));
    assert.deepEqual(reviewDynamicProgression(r).targets,r.manualTargets);
    assert.equal(reviewDynamicProgression(r).mayAutoApply,false);
});

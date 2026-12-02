import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewWaveProgression} from './wave-progression.mjs';
const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'gym-a',
    equipmentInstanceId:'rack-a',attachmentId:'none'};
const row=(position,permille,reps,rir)=>({position,permille,reps,rir,amrap:false});
const input=()=>({identity:{...identity},asOf:1000,inventory:{kind:'grid',unit:'lb',
    minimum:45,maximum:500,increment:5},wave:{id:'reviewed-wave',revision:'w1',
    exposures:[[row(1,700,5,3),row(2,750,5,2)],[row(1,750,4,3),row(2,850,3,2)],
        [row(1,800,3,2),row(2,900,2,2)]]},state:{waveRevision:'w1',waveNumber:1,
    basis:{kind:'training_max',load:200,unit:'lb',revision:'basis-1',approved:true}},history:[]});
function complete(r,index){
    const current=reviewWaveProgression(r);
    assert.equal(current.reason,'NEXT_APPROVED_WAVE_EXPOSURE');
    r.history.push({identity:{...identity},unit:'lb',waveRevision:'w1',waveNumber:1,
        basisRevision:'basis-1',exposureIndex:index,completedAt:index*100,
        receiptId:'r'+index,verified:true,completed:true,
        sets:current.targets.map(t=>({position:t.position,status:'performed',load:t.load,reps:t.reps,rir:t.rir}))});
}
test('wave advances ordered verified exposures and never a calendar projection',()=>{
    const r=input(),before=structuredClone(r);
    const start=reviewWaveProgression(r);
    assert.equal(start.proposedState.nextExposureIndex,1);
    assert.deepEqual(start.targets.map(t=>t.load),[140,150]);
    assert.deepEqual(r,before);
    complete(r,1);
    assert.deepEqual(reviewWaveProgression(r).targets.map(t=>t.load),[150,170]);
    complete(r,2);
    assert.deepEqual(reviewWaveProgression(r).targets.map(t=>t.load),[160,180]);
    complete(r,3);
    const end=reviewWaveProgression(r);
    assert.equal(end.reason,'WAVE_COMPLETED_BASIS_INCREASE_REVIEW');
    assert.equal(end.targets,null);
    assert.equal(end.proposedState.basis.load,205);
    assert.equal(end.proposedState.basis.approved,false);
    assert.equal(end.proposedState.waveNumber,2);
    assert.equal(end.mayAutoApply,false);
    r.state=end.proposedState;
    assert.equal(reviewWaveProgression(r).reason,'APPROVED_PERCENTAGE_BASIS_REQUIRED');
});
test('wave refuses skipped work, missing effort, changed basis or mismatched load',()=>{
    const r=input();complete(r,1);
    const last=r.history[0];
    last.sets[1].status='skipped';
    assert.equal(reviewWaveProgression(r).reason,'WAVE_MISSED_EXPOSURE_REVIEW_REQUIRED');
    last.sets[1].status='performed';last.sets[1].rir=null;
    assert.equal(reviewWaveProgression(r).reason,'WAVE_MISSED_EXPOSURE_REVIEW_REQUIRED');
    last.sets[1].rir=2;last.sets[1].load=155;
    assert.equal(reviewWaveProgression(r).reason,'WAVE_SET_NOT_COMPARABLE');
    last.sets[1].load=150;last.basisRevision='other';
    assert.equal(reviewWaveProgression(r).reason,'WAVE_EXPOSURE_NOT_COMPARABLE');
});
test('wave ignores incompatible history and rejects duplicate or out-of-order exposures',()=>{
    const r=input();complete(r,1);
    r.history[0].identity.gymId='other-gym';
    assert.equal(reviewWaveProgression(r).proposedState.nextExposureIndex,1);
    r.history[0].identity.gymId='gym-a';
    r.history[0].exposureIndex=2;
    assert.equal(reviewWaveProgression(r).reason,'WAVE_EXPOSURE_NOT_COMPARABLE');
    r.history[0].exposureIndex=1;
    r.history.push(structuredClone(r.history[0]));
    assert.equal(reviewWaveProgression(r).reason,'WAVE_EXPOSURE_NOT_COMPARABLE');
});
test('a coarse equipment increment does not authorize a large basis jump',()=>{
    const r=input();r.inventory={kind:'exact',unit:'lb',loads:[100,140,150,160,170,180,200,225]};
    complete(r,1);complete(r,2);complete(r,3);
    const end=reviewWaveProgression(r);
    assert.equal(end.reason,'WAVE_COMPLETED_BASIS_HOLD_REVIEW');
    assert.equal(end.proposedState.basis.load,200);
});

test('wave cannot supersede manually owned rows',()=>{
    const r=input();r.manualTargets=[{position:1,load:145,reps:5,rir:3}];
    const review=reviewWaveProgression(r);
    assert.equal(review.reason,'MANUAL_WAVE_TARGET_REVIEW_REQUIRED');
    assert.equal(review.targets,null);
});

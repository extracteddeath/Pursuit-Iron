import test from 'node:test';
import assert from 'node:assert/strict';
import {compileLegacyCalibration} from './legacy-calibration.mjs';
const reference=()=>({status:'legacy_starting_load_review',proposal:{referenceOnly:true,
    destination:{exerciseId:'curl',slotId:'d:0'},
    equipment:{gymId:'g',machineInstanceId:'m',attachmentId:'none',loadingMode:'dumbbell_per_hand'},
    inventory:{kind:'exact',unit:'lb',loads:[25,30,35]},unit:'lb',
    previousPrescription:{sets:3,role:'hypertrophy_isolation',progressionStyle:'double'},
    destinationPrescription:{sets:3,reps:'8-12',rir:'1-3',role:'hypertrophy_isolation',progressionStyle:'double'},
    observedSets:[1,2,3].map(position=>({position,load:30,reps:10,rir:2}))}});
test('legacy calibration holds a compatible observed load with explicit RIR, never earns an increase',()=>{
    const r=reference(),before=structuredClone(r),options={phase:'hypertrophy_accumulation',rir:2};
    const v=compileLegacyCalibration(r,options);
    assert.equal(v.status,'legacy_calibration_compiled',JSON.stringify(v));
    assert.deepEqual(v.targets,[1,2,3].map(position=>({position,load:30,unit:'lb',reps:8,rir:2})));
    assert.equal(v.calibrationLoad,30);assert.equal(v.mayAutoApply,false);
    assert.equal(compileLegacyCalibration(r,{...options,rir:4}).reason,'EXPLICIT_RIR_WITHIN_SAVED_RANGE_REQUIRED');
    const mixed=reference();mixed.proposal.observedSets[1].load=25;
    assert.equal(compileLegacyCalibration(mixed,options).reason,'LEGACY_MIXED_LOAD_CALIBRATION_REVIEW_REQUIRED');
    const extra=reference();extra.proposal.destinationPrescription.sets=4;
    assert.equal(compileLegacyCalibration(extra,options).reason,'LEGACY_CALIBRATION_POSITIONAL_CONTEXT_REQUIRED');
    const weak=reference();weak.proposal.observedSets[2].reps=5;
    assert.equal(compileLegacyCalibration(weak,options).reason,'LEGACY_CALIBRATION_CAPACITY_REVIEW_REQUIRED');
    assert.equal(compileLegacyCalibration(r,{...options,phase:'recovery'}).reason,'LEGACY_CALIBRATION_CONTEXT_REVIEW_REQUIRED');
    assert.deepEqual(r,before);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewPerformanceReceipts} from './performance-records.mjs';
import {reviewProgression} from './double-progression.mjs';
import {scopedEquipmentReceiptId} from './mixed-equipment-receipts.mjs';
const c={phase:'hypertrophy_accumulation',method:'double',sets:3,reps:[8,12],rir:2};
const identity=id=>({exerciseId:'db_curl',slotId:'curl',gymId:'g',equipmentInstanceId:id,attachmentId:'none'});
const receipt=(id,owned)=>({identity:identity(id),unit:'lb',workoutId:'w',receiptId:scopedEquipmentReceiptId('w',identity(id)),
    verified:true,completed:true,mixedEquipment:true,progressionContext:c,plannedWorkingSets:3,completedAt:100,
    sets:[1,2,3].map(position=>owned.includes(position)?{position,status:'performed',load:id==='A'?40:25,reps:12,rir:2}:
    {position,status:'skipped',omissionReason:'OTHER_EQUIPMENT'})});
test('mixed equipment actual records are isolated and incomplete exposures cannot award progression or plateau credit',()=>{
    const a=receipt('A',[1]),b=receipt('B',[2,3]),review=reviewPerformanceReceipts([a,b]);
    assert.equal(review.status,'performance_review',JSON.stringify(review));
    assert.equal(Object.keys(review.records).length,2);
    const records=Object.values(review.records);
    assert.deepEqual(records.map(r=>r.workingSets.value).sort(),[1,2]);
    assert.deepEqual(records.map(r=>r.heaviestLoad.value).sort((a,b)=>a-b),[2500,4000]);
    assert.ok(Object.values(review.plateaus).every(r=>r.status==='insufficient_comparable_history'));
    assert.equal(reviewPerformanceReceipts([a]).reason,'INCOMPLETE_EQUIPMENT_PARTITION');
    assert.equal(reviewPerformanceReceipts([a,receipt('B',[1,2,3])]).reason,'DUPLICATE_WORKOUT_SLOT');
    const q={identity:a.identity,prescription:c,progressionContext:c,asOf:101,
        history:[a],loadingMode:'external_load',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5}};
    assert.equal(reviewProgression(q).reason,'MIXED_EQUIPMENT_EXPOSURE_REQUIRES_REVIEW');
    const hold=reviewProgression({...q,history:[a,b]});
    assert.equal(hold.reason,'HOLD_AFTER_MIXED_EQUIPMENT_EXPOSURE');assert.ok(hold.targets.every(t=>t.load===40&&t.reps===8));
    assert.deepEqual(hold.evidence.mixedEquipmentHold.calibrationPositions,[2,3]);
    const other=reviewProgression({...q,identity:b.identity,history:[a,b]});
    assert.equal(other.reason,'HOLD_AFTER_MIXED_EQUIPMENT_EXPOSURE');assert.ok(other.targets.every(t=>t.load===25));
    const adverse=structuredClone(a);adverse.sets[0].pain=true;
    assert.equal(reviewProgression({...q,history:[adverse,b]}).reason,'MIXED_EQUIPMENT_EXPOSURE_REQUIRES_REVIEW');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {partitionEquipmentRows,scopedEquipmentReceiptId,validEquipmentReceiptPartition,outsideEquipmentPosition} from './mixed-equipment-receipts.mjs';
const identity=id=>({exerciseId:'db_curl',slotId:'curl',gymId:'g',equipmentInstanceId:id,attachmentId:'none'});
const row=(position,id)=>({kind:'working',position,identity:identity(id),status:'performed',issuedTarget:{unit:'lb'}});
const receipt=(id,owned)=>({identity:identity(id),unit:'lb',workoutId:'w',receiptId:scopedEquipmentReceiptId('w',identity(id)),
    mixedEquipment:true,plannedWorkingSets:3,completedAt:100,sets:[1,2,3].map(position=>owned.includes(position)?
    {position,status:'performed',load:id==='A'?40:25,reps:10,rir:2}:{position,status:'skipped',omissionReason:'OTHER_EQUIPMENT'})});
test('mixed physical equipment partitions preserve each exact position without double-counting work',()=>{
    const p=partitionEquipmentRows([row(1,'A'),row(2,'B'),row(3,'B')]);
    assert.equal(p.status,'equipment_partitions_ready');assert.equal(p.mixed,true);
    assert.deepEqual(p.partitions.map(x=>x.positions),[[1],[2,3]]);
    assert.equal(partitionEquipmentRows([row(1,'A'),row(1,'B')]).reason,'INVALID_WORKING_POSITIONS');
    assert.equal(partitionEquipmentRows([row(1,'A'),{...row(2,'B'),identity:{...identity('B'),gymId:'other'}}]).reason,'MIXED_LOGICAL_MOVEMENT_OR_UNIT');
    const receipts=[receipt('A',[1]),receipt('B',[2,3])];
    assert.equal(validEquipmentReceiptPartition(receipts),true);
    assert.equal(receipts.flatMap(r=>r.sets).filter(s=>s.status==='performed').length,3);
    assert.equal(receipts.flatMap(r=>r.sets).filter(outsideEquipmentPosition).length,3);
    assert.equal(validEquipmentReceiptPartition([receipt('A',[1,2]),receipt('B',[2,3])]),false);
    assert.equal(validEquipmentReceiptPartition([receipt('A',[1]),receipt('B',[2])]),false);
    const altered=structuredClone(receipts);altered[0].sets[1].load=999;
    assert.equal(validEquipmentReceiptPartition(altered),false);
    const forged=structuredClone(receipts);forged[1].receiptId='ordinary';
    assert.equal(validEquipmentReceiptPartition(forged),false);
    const unit=structuredClone(receipts);unit[1].unit='kg';
    assert.equal(validEquipmentReceiptPartition(unit),false);
});

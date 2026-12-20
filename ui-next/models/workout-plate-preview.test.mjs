import test from 'node:test';
import assert from 'node:assert/strict';
import {workoutPlatePreview} from './workout-plate-preview.mjs';
test('definitive logger uses registered exact plate stock, not greedy or guessed stock',()=>{
    const inventory={kind:'barbell',unit:'kg',barWeight:20,platePairs:[{weight:10,pairs:1},{weight:6,pairs:2}]};
    const original=JSON.stringify(inventory);
    assert.deepEqual(workoutPlatePreview(inventory,'kg','44'),{status:'exact',plates:[6,6],text:'2×6 per side'});
    assert.deepEqual(workoutPlatePreview(inventory,'kg','43'),{status:'unloadable',plates:[],text:'Can’t make this load · nearby 40 / 44 kg'});
    assert.deepEqual(workoutPlatePreview(inventory,'kg',20),{status:'exact',plates:[],text:'Empty bar · 20 kg'});
    assert.deepEqual(workoutPlatePreview(inventory,'kg',10),{status:'unloadable',plates:[],text:'Can’t make this load · nearby 20 kg'});
    assert.equal(workoutPlatePreview(inventory,'kg','').status,'empty');
    assert.equal(workoutPlatePreview(inventory,'kg','1e2').status,'invalid');
    assert.equal(workoutPlatePreview(inventory,'kg',Infinity).status,'invalid');
    assert.equal(workoutPlatePreview(inventory,'lb',44).status,'unavailable');
    assert.equal(workoutPlatePreview(null,'lb',225).status,'unavailable');
    assert.deepEqual(workoutPlatePreview({kind:'smith',unit:'kg',barWeight:0,platePairs:[{weight:5,pairs:1}]},'kg',0),
        {status:'exact',plates:[],text:'Empty bar · 0 kg'});
    assert.equal(JSON.stringify(inventory),original);
    inventory.platePairs[1].pairs=1;
    assert.equal(workoutPlatePreview(inventory,'kg',44).status,'unloadable');
    console.log('M3E_DEFINITIVE_EXACT_PLATES',JSON.stringify({greedyCounterexample:true,unitExact:true,missingStockRefused:true,
        belowBar:true,smithZero:true,unloadable:true,inventoryChangeObserved:true,readOnly:true}));
});

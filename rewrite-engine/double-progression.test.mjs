import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveLoadInventory,loadAtOrBelow,nextLoadAbove} from './load-inventory.mjs';
import {reviewDoubleProgression,reviewProgression} from './double-progression.mjs';

const identity={exerciseId:'cable_triceps',slotId:'upper:triceps',gymId:'gym-a',
    equipmentInstanceId:'machine-a',attachmentId:'rope'};
const receipt=(load=155,reps=12,rir=2)=>({identity:{...identity},unit:'lb',
    completedAt:100,receiptId:'r1',verified:true,completed:true,plannedWorkingSets:3,
    sets:[1,2,3].map(position=>({position,status:'performed',load,reps,rir}))});
const request=(r=receipt())=>({identity:{...identity},prescription:{sets:3,reps:[8,12],rir:2,method:'double'},
    asOf:200,history:[r],loadingMode:'external_load',
    inventory:{kind:'grid',unit:'lb',minimum:5,maximum:500,increment:5}});
test('discrete machine grid and dumbbell stock cannot invent increments',()=>{
    const grid=resolveLoadInventory(request().inventory);
    assert.equal(nextLoadAbove(grid.loads,15500),16000);
    const exact=resolveLoadInventory({kind:'exact',unit:'lb',loads:[25,30,35,40]});
    assert.equal(loadAtOrBelow(exact.loads,3850),3500);
    assert.equal(loadAtOrBelow(exact.loads,2400),null);
    assert.equal(resolveLoadInventory({kind:'exact',unit:'lb',loads:[]}).status,'inventory_unresolved');
    assert.equal(resolveLoadInventory({kind:'grid',unit:'lb',minimum:5,maximum:500,increment:0}).status,'inventory_unresolved');
});
test('barbell inventory respects actual pair quantities and fractional kg plates',()=>{
    const r=resolveLoadInventory({kind:'barbell',unit:'kg',barWeight:20,
        platePairs:[{weight:1.25,pairs:1},{weight:10,pairs:1}]});
    assert.deepEqual(r.loads,[2000,2250,4000,4250]);
    assert.equal(nextLoadAbove(r.loads,2250),4000);
    assert.equal(resolveLoadInventory({kind:'barbell',unit:'lb',barWeight:45,
        platePairs:[{weight:5,pairs:1},{weight:5,pairs:2}]}).reason,'INVALID_PLATE_PAIRS');
});
test('all verified working sets at target reps and effort earn one available increment',()=>{
    const r=request(),before=structuredClone(r),result=reviewDoubleProgression(r);
    assert.equal(result.reason,'ALL_SETS_EARNED_NEXT_INCREMENT');
    assert.deepEqual(result.targets.map(s=>[s.load,s.reps,s.rir]),[[160,8,2],[160,8,2],[160,8,2]]);
    assert.equal(result.mayAutoApply,false);
    assert.deepEqual(r,before);
});
test('unknown RIR, skipped rows, changed set count and incomplete rep targets do not earn load',()=>{
    const unknown=request(receipt(155,12,null));
    assert.equal(reviewDoubleProgression(unknown).targets[0].load,155);
    const skipped=request();
    skipped.history[0].sets[1]={position:2,status:'skipped'};
    const result=reviewDoubleProgression(skipped);
    assert.equal(result.reason,'HOLD_INCOMPLETE_EXPOSURE');
    assert.deepEqual(result.targets.map(s=>[s.load,s.reps]),[[155,12],[155,8],[155,12]]);
    const changed=request();changed.prescription.sets=4;
    assert.equal(reviewDoubleProgression(changed).targets[3].load,155);
    const under=request(receipt(155,11,3));
    assert.equal(reviewDoubleProgression(under).targets[0].reps,12);
    assert.equal(reviewDoubleProgression(under).targets[0].load,155);
});
test('explicit difficult misses earn only one discrete decrease with minimum reps',()=>{
    const r=request(receipt(155,6,0));
    const result=reviewDoubleProgression(r);
    assert.equal(result.reason,'REPEATED_VERIFIED_HARD_MISS');
    assert.deepEqual(result.targets.map(s=>[s.load,s.reps]),[[150,8],[150,8],[150,8]]);
    assert.equal(reviewDoubleProgression(request(receipt(155,6,4))).targets[0].load,155);
    assert.equal(reviewDoubleProgression(request(receipt(155,6,null))).targets[0].load,155);
    const db=request(receipt(25,6,0));
    db.inventory={kind:'exact',unit:'lb',loads:[25,30,35]};
    const lightest=reviewDoubleProgression(db);
    assert.equal(lightest.reason,'HARD_MISS_AT_MINIMUM_LOAD');
    assert.deepEqual(lightest.targets.map(s=>[s.load,s.reps]),[[25,8],[25,8],[25,8]]);
});
test('different machine, attachment, unit and future receipt are not history references',()=>{
    for(const mutate of [
        r=>{r.identity.equipmentInstanceId='machine-b';},
        r=>{r.identity.attachmentId='bar';},
        r=>{r.unit='kg';},
        r=>{r.completedAt=201;}
    ]){
        const h=receipt();mutate(h);
        const r=request(h);
        assert.equal(reviewDoubleProgression(r).reason,'CALIBRATION_REQUIRED');
        r.calibrationLoad=150;
        assert.equal(reviewDoubleProgression(r).reason,'EXPLICIT_CALIBRATION');
    }
});
test('latest incompatible evidence, mixed loads and missing positions fail without invented targets',()=>{
    const latest=receipt();latest.completedAt=150;latest.verified=false;
    const r=request();r.history.push(latest);
    assert.equal(reviewDoubleProgression(r).reason,'LATEST_RECEIPT_NOT_VERIFIED');
    const mixed=request();mixed.history[0].sets[2].load=150;
    const held=reviewDoubleProgression(mixed);
    assert.equal(held.reason,'HOLD_AFTER_MIXED_LOADS');
    assert.ok(held.targets.every(t=>t.load===request().history[0].sets[0].load),'the weight most sets used');
    const partial=request();partial.history[0].sets.pop();
    assert.equal(reviewDoubleProgression(partial).reason,'INCOMPLETE_RECEIPT');
    const duplicate=request();duplicate.history.push(receipt());
    assert.equal(reviewDoubleProgression(duplicate).reason,'AMBIGUOUS_LATEST_RECEIPT');
});
test('manual targets are returned unchanged, unsupported methods and bodyweight refuse',()=>{
    const r=request();r.manualTargets=[1,2,3].map(position=>({position,load:150,unit:'lb',reps:9,rir:3}));
    assert.deepEqual(reviewDoubleProgression(r).targets,r.manualTargets);
    r.prescription.method='dynamic';
    assert.equal(reviewDoubleProgression(r).reason,'METHOD_NOT_IMPLEMENTED');
    const body=request();body.loadingMode='bodyweight';
    assert.equal(reviewDoubleProgression(body).reason,'BODYWEIGHT_POLICY_REQUIRED');
});

test('bodyweight-only progression refuses positive explicit calibration without losing valid zero-load progression',()=>{
    const q={...request(),identity:{...identity,exerciseId:'bodyweight-floor-glute-bridge'},prescription:{sets:3,reps:[8,12],rir:2,method:'ladder'},
        loadingMode:'bodyweight',inventory:{kind:'exact',unit:'lb',loads:[0]},history:[]};
    const before=structuredClone(q);
    for(const load of [10,-1,NaN,null,'0']){
        const r=reviewProgression({...q,calibrationLoad:load});
        assert.equal(r.reason,'BODYWEIGHT_ZERO_ADDED_LOAD_REQUIRED');assert.equal(r.targets,null);
    }
    for(const load of [undefined,0]){
        const r=reviewProgression({...q,calibrationLoad:load});
        assert.equal(r.status,'progression_review');assert.ok(r.targets.every(t=>t.load===0));
    }
    const past={...receipt(0,10,2),identity:{...q.identity}};
    assert.equal(reviewProgression({...q,history:[past],calibrationLoad:10}).reason,'BODYWEIGHT_ZERO_ADDED_LOAD_REQUIRED');
    // Weight the lifter added on their own reads as bodyweight: the ladder goes on at bodyweight.
    const added=reviewProgression({...q,history:[{...receipt(10,10,2),identity:{...q.identity}}]});
    assert.equal(added.status,'progression_review',JSON.stringify(added));
    assert.deepEqual(added.targets,reviewProgression({...q,history:[past]}).targets);
    const band={...request(),history:[],inventory:{kind:'exact',unit:'lb',loads:[10,20,30]}};
    for(const load of [0,25])assert.equal(reviewProgression({...band,calibrationLoad:load}).reason,'CALIBRATION_REQUIRED');
    assert.equal(reviewProgression({...band,calibrationLoad:20}).targets[0].load,20);
    assert.deepEqual(q,before);
    console.log('M3E_BODYWEIGHT_CALIBRATION_BOUNDARY',JSON.stringify({positiveRefused:true,invalidRefused:true,zeroAccepted:true,omittedAccepted:true,priorPositiveRefused:true,zeroBandRefused:true,unregisteredBandRefused:true,registeredBandAccepted:true,immutable:true}));
});

test('one difficult miss does not justify a reduction; majority evidence is required',()=>{
    const r=request();
    r.history[0].sets[0]={...r.history[0].sets[0],reps:6,rir:0};
    const q=reviewDoubleProgression(r);
    assert.equal(q.reason,'HOLD_VERIFIED_LOAD');
    assert.deepEqual(q.targets.map(t=>t.load),[155,155,155]);
    r.history[0].sets[1]={...r.history[0].sets[1],reps:6,rir:0};
    assert.equal(reviewDoubleProgression(r).reason,'REPEATED_VERIFIED_HARD_MISS');
});

test('discrete stock is not permission for excessive increases or decreases',()=>{
    const up=request();up.inventory={kind:'exact',unit:'lb',loads:[155,180]};
    const q=reviewDoubleProgression(up);
    assert.equal(q.reason,'AVAILABLE_INCREMENT_TOO_LARGE');
    assert(q.targets.every(t=>t.load===155));
    const down=request(receipt(155,6,0));down.inventory={kind:'exact',unit:'lb',loads:[100,155]};
    const d=reviewDoubleProgression(down);
    assert.equal(d.reason,'AVAILABLE_DECREASE_TOO_LARGE');
    assert(d.targets.every(t=>t.load===155));
});

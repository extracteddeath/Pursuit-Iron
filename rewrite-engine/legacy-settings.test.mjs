import test from 'node:test';
import assert from 'node:assert/strict';
import {captureLegacySettings,verifyLegacySettings,reviewLegacyGymStock,prepareAutomaticGymDraft} from './legacy-settings.mjs';
const fixture={v:13,unit:'lb',activeGymId:'home',gyms:[{id:'home',name:'Home',
    equipment:['barbell','smith','dumbbell','machine'],limitUnit:'lb',inventory:{dumbbell:[5,12.5,25]},
    limits:{machine:200},barWeights:{unit:'lb',barbell:35,smith:0},platePairs:{lb:{45:0,25:2,5:1}},
    machineVariants:{'machine-press':{defaultId:'A',legacyHistoryMachineId:'B',instances:[{id:'A',label:'A',active:true,loading:{increment:5}},
        {id:'B',label:'B',active:false}]}}},{id:'away',name:'Away',equipment:['barbell'],barWeights:{unit:'kg',barbell:20}}],
    injuryLog:[{id:'old',part:'quads',at:1,impact:'skip'}],history:[{id:'actual'}]};
test('actual legacy settings capture preserves raw settings and refuses stale source or active workouts',async()=>{
    let bytes=JSON.stringify(fixture),live=null;
    const storage={getItem:k=>k==='wpb:v1'?bytes:live};
    const captured=await captureLegacySettings(storage);
    assert.equal(captured.status,'legacy_settings_captured');assert.deepEqual(captured.packet.gyms,fixture.gyms);
    assert.deepEqual(captured.packet.injuryLog,fixture.injuryLog);
    assert.equal((await verifyLegacySettings(storage,captured)).status,'legacy_settings_verified');
    const bad=structuredClone(captured);bad.packet.gyms[0].barWeights.smith=35;
    assert.equal((await verifyLegacySettings(storage,bad)).reason,'LEGACY_SETTINGS_CAPTURE_TAMPERED');
    assert.equal(bytes,JSON.stringify(fixture));
    bytes=JSON.stringify({...fixture,history:[{id:'new'}]});
    assert.equal((await verifyLegacySettings(storage,captured)).reason,'LEGACY_SETTINGS_SOURCE_STALE');
    live='{}';assert.equal((await captureLegacySettings(storage)).reason,'LEGACY_ACTIVE_WORKOUT_REQUIRES_RESOLUTION');
});
test('legacy gym stock review preserves zero Smith, missing plates, racks and machine choices without guessing',async()=>{
    const storage={getItem:k=>k==='wpb:v1'?JSON.stringify(fixture):null};
    const capture=await captureLegacySettings(storage),r=await reviewLegacyGymStock(capture);
    assert.equal(r.status,'legacy_gym_stock_review',JSON.stringify(r));assert.equal(r.defaultGymId,'home');
    const home=r.gyms[0],away=r.gyms[1];
    assert.deepEqual(home.stocks.find(s=>s.id==='rack:dumbbell').inventory.loads,[5,12.5,25]);
    assert.equal(home.stocks.find(s=>s.id==='bar:smith').inventory.barWeight,0);
    assert.equal(home.stocks.find(s=>s.id==='bar:barbell').inventory.barWeight,35);
    assert.equal(home.stocks.find(s=>s.id==='bar:barbell').inventory.platePairs.find(p=>p.weight===45).pairs,0);
    assert.equal(home.machineVariants[0].legacyHistoryMachineId,'B');
    assert.deepEqual(home.machineVariants[0].instances,fixture.gyms[0].machineVariants['machine-press'].instances);
    assert.equal(home.issues[0].reason,'LIMIT_REQUIRES_EXACT_STOCK_REVIEW');
    assert.equal(away.stocks.length,0);assert.equal(away.issues[0].reason,'EXPLICIT_SAME_UNIT_BAR_AND_PLATE_STOCK_REQUIRED');
    assert.equal(r.requiresCanonicalMovementBindings,true);assert.equal(r.mayAutoApply,false);
});

test('explicit null legacy bar weights are absent evidence, not invented stock',async()=>{
    const data={gyms:[{id:'old-gym',name:'Old gym',equipment:['barbell'],barWeights:null}],activeGymId:'old-gym',unit:'lb'};
    const raw=JSON.stringify(data),storage={getItem:k=>k==='wpb:v1'?raw:null,setItem(){throw Error('Read only');}};
    const captured=await captureLegacySettings(storage);
    assert.equal(captured.status,'legacy_settings_captured');
    const result=await reviewLegacyGymStock(captured);
    assert.equal(result.status,'legacy_gym_stock_review');
    assert.equal(result.gyms[0].stocks.length,0);
    assert.equal(result.gyms[0].issues[0].reason,'EXPLICIT_SAME_UNIT_BAR_AND_PLATE_STOCK_REQUIRED');
    assert.equal(result.gyms[0].source.barWeights,null);
    assert.equal(storage.getItem('wpb:v1'),raw);
});

test('incomplete bar retains only known plate counts for explicit missing-mass review',async()=>{
    const data={gyms:[{id:'gym',name:'Gym',equipment:['barbell','smith'],barWeights:{unit:'lb',smith:15},
        platePairs:{lb:{'5':2,'25':1,'45':0}}}],activeGymId:'gym',unit:'lb'};
    const raw=JSON.stringify(data),storage={getItem:k=>k==='wpb:v1'?raw:null,setItem(){throw Error('Read only');}};
    const capture=await captureLegacySettings(storage),review=await reviewLegacyGymStock(capture);
    assert.equal(review.status,'legacy_gym_stock_review');
    const gym=review.gyms[0];
    assert.equal(gym.stocks.some(s=>s.id==='bar:barbell'),false);
    assert.deepEqual(gym.issues.find(i=>i.id==='barbell').partialBar,{unit:'lb',platePairs:[
        {weight:5,pairs:2},{weight:25,pairs:1},{weight:45,pairs:0}]});
    assert.equal(gym.stocks.find(s=>s.id==='bar:smith').inventory.barWeight,15);
    assert.equal(storage.getItem('wpb:v1'),raw);
});

test('automatic equipment draft preserves exact evidence and leaves only real unknowns',async()=>{
    const data=structuredClone(fixture);
    const g=data.gyms[0];
    g.limits.dumbbell=25;
    g.machineVariants['machine-press'].instances[0].loading={unit:'lb',minimum:5,maximum:200,increment:5};
    g.machineVariants['seated-curl']={defaultId:'curl-A',legacyHistoryMachineId:'curl-A',
        instances:[{id:'curl-A',label:'Seated Curl',active:true}]};
    const raw=JSON.stringify(data),storage={getItem:k=>k==='wpb:v1'?raw:null,setItem(){throw Error('read-only');}};
    const captured=await captureLegacySettings(storage),review=await reviewLegacyGymStock(captured);
    const source={...review.gyms[0],historyScopes:[
        {legacyExerciseId:'machine-press',instanceId:'A',attachmentId:'none',loadingConvention:'machine_stack'},
        {legacyExerciseId:'seated-curl',instanceId:'curl-A',attachmentId:'none',loadingConvention:'machine_stack'}
    ]},before=JSON.stringify(source);
    const ids={'machine-press':'machine_press','seated-curl':'seated_leg_curl'};
    const movementChoices=['machine_press','seated_leg_curl','barbell_bench','incline_smith','db_curl','pullup','cable_curl'].map(id=>({id,name:id}));
    const requiredMovements=movementChoices.map((m,i)=>({...m,loadingConventions:[['machine_stack','machine_stack','barbell_total','smith_total','dumbbell_per_hand','bodyweight','cable_stack'][i]]}));
    const draft=prepareAutomaticGymDraft(source,movementChoices,requiredMovements,id=>ids[id],captured.packet.unit);
    const press=draft.machineChoices['machine-press'];
    assert.equal(press.exerciseId,'machine_press');
    assert.equal(press.variants.A.stockId,'machine:machine-press:A');
    assert.deepEqual(draft.stocks.find(s=>s.id===press.variants.A.stockId).inventory,{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5});
    assert.equal(press.variants.A.attachment,'none','Exact recorded attachment remains comparable');
    assert.equal(press.variants.B.attachment,'legacy-unspecified');
    assert.equal(draft.stocks.find(s=>s.id===press.variants.B.stockId).inventory.kind,'deferred','Retain retired identity without inventing stock');
    assert.equal(draft.stocks.find(s=>s.id===draft.machineChoices['seated-curl'].variants['curl-A'].stockId).inventory.kind,'deferred','No fabricated seated curl inventory');
    assert.equal(draft.bindings.barbell_bench.stockId,'bar:barbell');
    assert.equal(draft.bindings.incline_smith.stockId,'bar:smith');
    assert.equal(draft.bindings.db_curl.stockId,'rack:dumbbell');
    assert.equal(draft.bindings.pullup.stockId,'legacy:bodyweight');
    assert.equal(draft.stocks.find(s=>s.id===draft.bindings.cable_curl.stockId).inventory.kind,'deferred','Do not substitute a different machine or dumbbell rack for a cable');
    assert.equal(draft.resolutions[JSON.stringify(['limit','dumbbell'])].stockId,'rack:dumbbell');
    assert.deepEqual(draft.stocks.find(s=>s.id===draft.resolutions[JSON.stringify(['limit','machine'])].stockId).inventory,{kind:'deferred',scope:'limit:machine',unit:'lb',maximum:200},'A gym-wide maximum is not a stack');
    assert.equal(JSON.stringify(source),before);
    assert.equal(storage.getItem('wpb:v1'),raw);
    assert.deepEqual(prepareAutomaticGymDraft(source,movementChoices,requiredMovements,id=>ids[id],captured.packet.unit),draft);
    const collision=prepareAutomaticGymDraft(source,movementChoices,requiredMovements,()=> 'machine_press','lb');
    assert.deepEqual(collision.machineChoices,{},'No alias collision merges physical histories');
});

// Reported on Build 1120: the upgrade stopped at settings with a blank line.
// The original app writes limitUnit only when load limits are edited, and
// reads a rack list with no unit as kg everywhere. The review reads it the
// same way; an explicit unknown unit still needs review.
test('a rack list saved without a gym unit is read as kg, as the original app reads it',async()=>{
    const gyms=[{id:'home',name:'Home',equipment:['barbell','dumbbell'],inventory:{dumbbell:[5,10,15]},barWeights:{unit:'lb',barbell:45},platePairs:{lb:{45:2}}}];
    const read=async g=>reviewLegacyGymStock(await captureLegacySettings({getItem:k=>k==='wpb:v1'?JSON.stringify({...fixture,gyms:g}):null}));
    const r=await read(gyms);
    assert.equal(r.status,'legacy_gym_stock_review',JSON.stringify(r));
    const rack=r.gyms[0].stocks.find(s=>s.id==='rack:dumbbell');
    assert.ok(rack,'rack kept');assert.equal(rack.inventory.unit,'kg');assert.deepEqual(rack.inventory.loads,[5,10,15]);
    assert.ok(!r.gyms[0].issues.some(i=>i.kind==='rack'),JSON.stringify(r.gyms[0].issues));
    const odd=await read([{...gyms[0],limitUnit:'stone'}]);
    assert.ok(odd.gyms[0].issues.some(i=>i.kind==='rack'),'explicit unknown unit still reviewed');
    const empty=await read([{...gyms[0],inventory:{dumbbell:[]}}]);
    assert.ok(empty.gyms[0].issues.some(i=>i.kind==='rack'),'empty list still reviewed');
});

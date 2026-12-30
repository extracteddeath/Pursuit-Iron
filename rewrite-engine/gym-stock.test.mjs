import test from 'node:test';import assert from 'node:assert/strict';
import {addGymStock,gymBars,gymPlates,refitGym,setGymPlate} from './gym-stock.mjs';
import {GEAR_PRESETS,storedEquipment} from './gym-gear.mjs';
import {validGymRegistry} from './gym-registry.mjs';
const empty=()=>({id:'gym-1',label:'Mine',active:true,equipment:storedEquipment(GEAR_PRESETS.standard),stocks:[],movements:[]});
const valid=gym=>assert.ok(validGymRegistry({schemaVersion:1,revision:1,defaultGymId:gym.id,gyms:[gym]}));
test('a gym made without weights gets its first bar, dumbbells and cables, and the lifts they load',()=>{
    const gym=empty(),has=id=>gym.movements.some(m=>m.exerciseId===id);
    assert.equal(addGymStock(gym,'barbell'),true);valid(gym);
    assert.ok(has('back_squat')&&has('barbell_bench'));assert.ok(!has('db_curl')&&!has('cable_curl')&&!has('incline_smith'));
    assert.equal(addGymStock(gym,'barbell'),false,'one barbell to start with');
    addGymStock(gym,'dumbbells');addGymStock(gym,'cable');addGymStock(gym,'smith');valid(gym);
    assert.ok(has('db_curl')&&has('cable_curl')&&has('incline_smith'));
    assert.equal(new Set(gym.movements.map(m=>m.exerciseId)).size,gym.movements.length);
    const before=JSON.stringify(gym);refitGym(gym);assert.equal(JSON.stringify(gym),before,'nothing left to set up');
});
test('a plate set to none is gone from every bar, the Smith machine\'s too',()=>{
    const gym=empty();addGymStock(gym,'barbell');addGymStock(gym,'smith');
    setGymPlate(gym,{weight:35,pairs:0});valid(gym);
    for(const s of gymBars(gym))assert.ok(!s.inventory.platePairs.some(p=>p.weight===35));
    setGymPlate(gym,{weight:15,pairs:1,from:10});
    assert.deepEqual(gymPlates(gym).map(p=>[p.weight,p.pairs]),[[45,4],[25,2],[15,1],[5,2],[2.5,2]]);
});
test('lifts already set up keep their setup, and new ones load from the gym\'s own stock',()=>{
    const gym=empty();gym.stocks=[{id:'mine',label:'My bar',inventory:{kind:'barbell',unit:'lb',barWeight:35,platePairs:[{weight:25,pairs:2}]}}];
    const mine={exerciseId:'barbell_bench',defaultId:'X',variants:[{id:'X',label:'My bench',stockId:'mine',active:true,attachments:['none'],defaultAttachmentId:'none'}]};
    gym.movements=[structuredClone(mine)];refitGym(gym);valid(gym);
    assert.deepEqual(gym.movements[0],mine);
    assert.equal(gym.movements.find(m=>m.exerciseId==='back_squat').variants[0].stockId,'mine');
});

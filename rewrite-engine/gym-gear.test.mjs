import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {catalogExerciseEligible} from './catalog-contract.mjs';
import {BUILDER_EQUIPMENT} from './browser-builder-choices.mjs';
import * as G from './gym-gear.mjs';

const byId=id=>EXERCISES.find(e=>e.id===id);
const coarseAll=new Set(BUILDER_EQUIPMENT);
const usable=EXERCISES.filter(e=>catalogExerciseEligible(e,coarseAll,true,new Set()));

test('every lift the engine can program has an exact setup',()=>{
    assert.deepEqual(usable.filter(e=>!G.gearSetups(e)).map(e=>e.id),[]);
    const unknown=usable.flatMap(e=>G.gearSetups(e).flat()).filter(k=>!G.GEAR_LABEL[k]);
    assert.deepEqual([...new Set(unknown)],[]);
});
test('every item in the list is something a lift uses',()=>{
    const used=new Set(usable.flatMap(e=>G.gearSetups(e).flat()));
    assert.deepEqual(G.ALL_GEAR.filter(k=>!used.has(k)),[]);
});
test('a full gym leaves nothing out',()=>assert.deepEqual(G.gearExclusions(G.ALL_GEAR),[]));
test('a home gym gets no machine, cable, trap bar, EZ-bar or incline lifts',()=>{
    const gear=G.GEAR_PRESETS.home,list=new Set(G.coarseEquipment(gear)),out=new Set(G.gearExclusions(gear));
    for(const id of ['trap-bar-deadlift','ez-curl','landmine-press','incline_db_press','decline-bench','preacher_curl'])assert.ok(out.has(id),id);
    const left=EXERCISES.filter(e=>catalogExerciseEligible(e,list,true,out));
    assert.ok(left.every(e=>G.gearAllows(e,gear)));
    for(const id of ['barbell_bench','back_squat','hip_thrust','skullcrusher'])assert.ok(left.includes(byId(id)),id);
    // Chest-Supported Row is the machine row (Haiden, Dec 27): a home gym has none.
    assert.ok(!left.includes(byId('chest_supported_row')));
});
test('one machine means that machine only',()=>{
    const gear=[...G.GEAR_PRESETS.home,'legcurl'],out=new Set(G.gearExclusions(gear));
    assert.ok(G.coarseEquipment(gear).includes('machine'));
    assert.ok(!out.has('seated_leg_curl'));
    for(const id of ['pec-deck','lying-curl','leg_extension','machine-crunch','leg_press'])assert.ok(!G.gearAllows(byId(id),gear),id);
});
test('cable lifts need the right station and attachment',()=>{
    const gear=['cable','attachment:rope'];
    assert.ok(G.gearAllows(byId('rope-pushdown'),gear));
    for(const id of ['pushdown','lat-pulldown','seated-row','cable_lateral_raise','cable-kickback','cable_fly','dual-rope-pushdown'])assert.ok(!G.gearAllows(byId(id),gear),id);
    assert.ok(G.gearAllows(byId('cable_lateral_raise'),['dualcable','attachment:handle']),'two cables include one');
    assert.ok(!G.gearAllows(byId('cable_fly'),['cable','attachment:handle']));
});
test('a saved gym reads back exactly; older gyms exclude nothing until edited',()=>{
    for(const gear of [G.ALL_GEAR,G.GEAR_PRESETS.home,['inclinebench','dumbbell'],['latpulldown','attachment:lat_bar'],['ezbar']]){
        const gym={equipment:G.storedEquipment(gear)};
        assert.deepEqual(G.gymGear(gym),G.ALL_GEAR.filter(k=>gear.includes(k)));
        assert.ok(gym.equipment.length<=100&&new Set(gym.equipment).size===gym.equipment.length&&gym.equipment.every(k=>/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/.test(k)));
    }
    const old={equipment:['barbell','machine','cable']};
    assert.equal(G.gymGear(old),null);assert.deepEqual(G.gearExclusions(G.gymGear(old)),[]);
    assert.ok(G.editableGear(old).includes('pecdeck')&&G.editableGear(old).includes('attachment:rope')&&!G.editableGear(old).includes('trapbar'));
});


test('one rope and universal cuffs are independent inventory selections',()=>{
    const legacy=G.gearFromCoarse(['cable']);
    for(const k of ['wrist_cuff','ankle_strap','dual_rope'])assert.ok(!legacy.includes('attachment:'+k));
    for(let mask=0;mask<8;mask++){
        const keys=['wrist_cuff','ankle_strap','dual_rope'];
        const gear=['cable','attachment:rope',...keys.flatMap((k,i)=>mask&(1<<i)?['attachment:'+k]:[])];
        const saved=G.gymGear({equipment:G.storedEquipment(gear)});
        for(const [i,id] of ['cuff-cable-lat-raise','cable-kickback','dual-rope-pushdown'].entries())
            assert.equal(G.gearAllows(byId(id),saved),!!(mask&(1<<i)),id);
    }
});

// Planner register I24: lifts that need one specific piece of gear (ab wheel,
// wrist roller, hand gripper, neck harness, a leg press for single-leg and calf
// presses) are only offered when the gym lists that gear.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {catalogExerciseEligible,GEAR_ONLY_EXERCISES} from './catalog-contract.mjs';
import {gearAllows,coarseEquipment,gearExclusions,GEAR_PRESETS} from './gym-gear.mjs';
import {createSharedEngine} from './shared-host.mjs';

const BASE=['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','bands','pullup_bar'];
const byId=new Map(EXERCISES.map(e=>[e.id,e]));
test('each gear-only lift needs its gear, in the coarse list and in a detailed gym',()=>{
    assert.deepEqual(Object.keys(GEAR_ONLY_EXERCISES).sort(),['ab-wheel','gripper','leg-press-calf','neck-harness','single-leg-press','wrist-roller']);
    for(const [id,gear] of Object.entries(GEAR_ONLY_EXERCISES)){
        const ex=byId.get(id);assert.ok(ex,id);
        assert.equal(catalogExerciseEligible(ex,new Set(BASE),true,new Set()),false,id+' without its gear');
        assert.equal(catalogExerciseEligible(ex,new Set([...BASE,gear[0]]),true,new Set()),true,id+' with '+gear[0]);
        const full=GEAR_PRESETS.standard;
        assert.equal(gearAllows(ex,full.filter(k=>!gear.includes(k))),false,id+' detailed gym without it');
        assert.equal(gearAllows(ex,[...full,gear[0]]),true,id+' detailed gym with it');
    }
    // A machine alone is no leg press.
    assert.equal(catalogExerciseEligible(byId.get('single-leg-press'),new Set(['machine']),false,new Set()),false);
    // The detailed gear reaches the builder's coarse list.
    assert.ok(coarseEquipment(['abwheel','neckharness','dumbbell']).includes('neckharness'));
    assert.ok(!gearExclusions([...GEAR_PRESETS.standard,'neckharness']).includes('neck-harness'));
});
test('a neck-priority program needs a neck harness before it uses one',{timeout:600000},async()=>{
    const ids=async equipment=>{
        const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID});
        const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(r.error+' '+r.message);return r.result;};
        const c=await call('createPlanFromChoices',{name:'N',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:90,barbellCap:2,
            equipment,musclePriorities:{forearms:'high',neck:'high',core:'high',calves:'high'},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,
            includeWarmups:false,automaticPairing:'none',strengthStyle:'straight_curve',split:'full_body',count:4,excludedExerciseIds:[],
            phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]});
        assert.equal(c.status,'transaction_committed',JSON.stringify(c).slice(0,300));
        return new Set((JSON.stringify(await call('read')).match(/"exerciseId":"[^"]+"/g)??[]).map(x=>x.slice(14,-1)));
    };
    const without=await ids([...BASE,'leg_press']);
    for(const id of Object.keys(GEAR_ONLY_EXERCISES))assert.ok(!without.has(id),id+' chosen without its gear');
    const withHarness=await ids([...BASE,'leg_press','neckharness']);
    // Neck work is a small dose (about 3 sets a week), so the plan may pick a
    // plate neck curl over the harness; the harness is eligible, and neck
    // work is there either way.
    assert.ok([...withHarness].some(id=>id.startsWith('neck')),'neck work with a harness');
});

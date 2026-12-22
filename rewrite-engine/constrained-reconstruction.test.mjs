// Register I11 (planner Phase 4.10, case G10): a plan created through the
// constrained shortfall review rebuilds unchanged on Optimize and Refresh,
// instead of failing MINIMUM_DOSE_UNRESOLVED.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const CHOICES={name:'Shared',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:90,barbellCap:12,
    equipment:['barbell','bench','rack','dumbbell','machine','cable'],musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,
    includeWarmups:true,automaticPairing:'none',strengthStyle:'top_backoff',split:'upper_lower',count:2,
    phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[],excludedExerciseIds:[]};

test('G10: a constrained-review plan rebuilds unchanged',{timeout:600000},async()=>{
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID});
    const call=async(m,a)=>JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a))).result;
    assert.equal((await call('createPlanFromChoices',CHOICES)).status,'transaction_committed');
    for(const operation of ['optimize','refresh']){
        const s=await call('read');
        const r=await call('reviewReconstruction',{workspaceRevision:s.workspaceRevision,operation});
        assert.equal(r.status,'operation_unchanged',operation+': '+JSON.stringify(r).slice(0,300));
    }
});

// Register I37 (planner Phase 4.20, cases B076 and B077): Refresh of a plan
// with generated pairing kept the same weeks instead of adding sets each time.
for(const [id,automaticPairing] of [['B076','ordered_sequence'],['B077','superset']])
test(id+': Refresh with '+automaticPairing+' pairing leaves the approved plan unchanged',{timeout:600000},async()=>{
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID});
    const call=async(m,a)=>JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a))).result;
    assert.equal((await call('createPlanFromChoices',{...CHOICES,count:4,barbellCap:2,allowSupersets:true,automaticPairing})).status,'transaction_committed');
    const s=await call('read');
    const r=await call('reviewReconstruction',{workspaceRevision:s.workspaceRevision,operation:'refresh'});
    assert.equal(r.status,'operation_unchanged',JSON.stringify(r).slice(0,300));
});

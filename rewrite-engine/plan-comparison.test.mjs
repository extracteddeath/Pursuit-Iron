import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {reviewPlanComparison} from './plan-comparison.mjs';
const week=(i,phase,sets)=>({id:'p:week:'+i,absoluteWeek:i,weekInBlock:1,blockId:'b'+i,phase,status:'planned',
    protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{slotId:'upper:curl',exerciseId:'db_curl',sets,
        prescription:{role:'hypertrophy_isolation',reps:[10,12],rir:2,restSeconds:90}}]}],
    audit:{days:[{dayId:'upper',seconds:1000}]}});
test('cross-block comparison derives each actual plan week, keeps missing observations null and does not trust totals',()=>{
    const p={id:'p',revision:1,weeks:[week(1,'hypertrophy_accumulation',4),week(2,'strength_accumulation',3),week(3,'peak',2)]};
    p.weeks[0].audit.workingSets=999;
    const w={revision:1,plans:[p]},before=structuredClone(w);
    const r=reviewPlanComparison({workspace:w,planId:'p',catalog:EXERCISES});
    assert.equal(r.status,'plan_comparison_ready',JSON.stringify(r));
    assert.deepEqual(r.blocks.map(b=>b.plannedAverageWorkingSets),[4,3,2]);
    assert.deepEqual(r.blocks.map(b=>b.plannedAverageMilliSets['direct.biceps']),[4000,3000,2000]);
    assert.deepEqual(r.blocks.map(b=>b.observedAverageWorkingSets),[null,null,null]);
    assert.ok(r.weeks.every(w=>w.observed===null));
    assert.deepEqual(r.weeks.map(w=>w.planned.estimatedSeconds),[1000,1000,1000]);
    assert.equal(r.weeks[0].planned.sessions[0].exercises[0].prescription.rir,2);
    assert.equal(r.fractionalIsCatalogEstimate,true);
    assert.deepEqual(w,before);
    const scoped=reviewPlanComparison({workspace:w,planId:'p',catalog:EXERCISES,blockIds:['b2']});
    assert.equal(scoped.weeks.length,1);assert.equal(scoped.weeks[0].absoluteWeek,2);
    assert.equal(reviewPlanComparison({workspace:w,planId:'p',catalog:EXERCISES,blockIds:['missing']}).reason,'INVALID_COMPARISON_BLOCK_SCOPE');
    const bad=structuredClone(w);bad.plans[0].weeks[0].sessions[0].exercises[0].exerciseId='unknown';
    assert.equal(reviewPlanComparison({workspace:bad,planId:'p',catalog:EXERCISES}).reason,'PLAN_DOSE_RECOMPUTATION_REQUIRED');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {EXERCISE_MAP} from '../modules/next-engine/exercise-db.js';

test('new ULPPL drafts vary eligible lifts while review, save and reopen agree across every block',{timeout:300000},async()=>{
    const variants=new Set();
    for(const selectionSeed of [1,3]){
        const draft={state:{selectionSeed,kind:1,goal:2,exp:2,days:5,len:75,split:'ulppl',mus:{}},
            adv:{equipment:'full',allowBodyweight:false,allowSupersets:false,barbellCap:1}};
        const config={today:'2026-12-27',newId:randomUUID};
        let host=await createSharedEngine(config);
        const call=async(m,a)=>JSON.parse(await host.call(m,JSON.stringify(a??null)));
        const audit=(await call('auditPlanFromDraft',draft)).result;
        assert.equal(audit.quality.strictAudit,'passed');assert.deepEqual(audit.violations,[]);
        const saved=await call('createPlanFromDraft',draft);
        assert.equal(saved.result.status,'transaction_committed');
        const plan=(await call('read')).result.view.plan;
        assert.equal(plan.constructionRecipe.input.selectionSeed,selectionSeed);
        assert.deepEqual([...new Set(plan.weeks.map(w=>w.phase))],['hypertrophy_accumulation','strength_accumulation','peak']);
        assert.equal(plan.weeks.length,audit.weeks.length);
        const ids=[];
        for(const [i,w] of plan.weeks.entries()){
            assert.equal(w.audit.status,'pass');
            assert.ok(w.audit.days.every(day=>day.seconds<=4500));
            for(const d of w.sessions){
                const lifts=d.exercises.map(e=>e.exerciseId);
                assert.deepEqual(lifts,audit.weeks[i].days.find(day=>day.dayId===d.dayId).lifts.map(e=>e.exerciseId));
                assert.ok(lifts.filter(id=>EXERCISE_MAP.get(id).flags.barbell).length<=1);
                assert.ok(lifts.every(id=>!EXERCISE_MAP.get(id).flags.bodyweight));
                assert.ok(!d.executionGroups?.length);
                ids.push(lifts);
            }
        }
        variants.add(JSON.stringify(ids));
        host=await createSharedEngine({...config,raw:saved.saved});
        assert.deepEqual((await call('read')).result.view.plan.weeks,plan.weeks);
    }
    assert.equal(variants.size,2);
});

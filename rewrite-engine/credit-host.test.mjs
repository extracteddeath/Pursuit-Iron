import test from 'node:test';
import assert from 'node:assert/strict';
import {createSharedEngine} from './shared-host.mjs';
import {reviewBuilderRequest} from './builder-request.mjs';
import {EXERCISE_MAP} from '../modules/next-engine/exercise-db.js';
import {catalogExerciseEligible} from './catalog-contract.mjs';

test('assisted bodyweight choices require permission even when a machine is selected',()=>{
    for(const id of ['assisted-chinup','assisted-pullup','assisted-dip']){
        const available=allow=>catalogExerciseEligible(EXERCISE_MAP.get(id),new Set(['assisted','machine']),allow,new Set());
        assert.equal(available(true),true);
        assert.equal(available(false),false);
    }
});
test('75-minute ULPPL credit review agrees across draft, choices, selected plan and cold replay',async()=>{
    let i=0;
    const config={today:'2026-12-27',newId:()=>'review-'+(++i)};
    let host=await createSharedEngine(config);
    async function read(name,arg){
        const r=JSON.parse(await host.call(name,JSON.stringify(arg)));
        assert.equal(r.saved,undefined);
        assert.equal(r.error,undefined);
        return r.result;
    }
    const draft={state:{kind:0,goal:0,exp:2,split:'ulppl',days:5,len:75,
        mus:{chest:1,biceps:1,triceps:1,forearms:1,traps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',barbellCap:1,allowBodyweight:false,allowSupersets:false}};
    const a=await read('creditReviewFromDraft',draft);
    assert.equal(a.status,'credit_review_ready');
    assert.equal(a.weeks.length,4);
    const doses=r=>r.weeks.map(w=>w.muscles);
    assert.deepEqual(doses(await read('creditReviewFromChoices',reviewBuilderRequest(draft).choices)),doses(a));
    const noTrap=structuredClone(draft);
    delete noTrap.state.mus.traps;
    const comparison=await read('compareDraftCredits',{before:noTrap,after:draft});
    assert.equal(comparison.status,'credit_comparison_ready',JSON.stringify(comparison).slice(0,200));
    assert.equal(comparison.weeks.length,4);
    for(const [i,w] of comparison.weeks.entries()){
        const t=w.changes.find(c=>c.muscle==='traps');
        assert.equal(t.to,a.weeks[i].muscles.traps.direct);
        assert.equal(t.delta,t.actions.reduce((n,r)=>n+r.to-r.from,0));
    }
    const saved=JSON.parse(await host.call('createPlanFromDraft',JSON.stringify(draft)));
    assert.equal(saved.result.status,'transaction_committed');
    const live=await read('planCreditReview');
    assert.deepEqual(doses(live),doses(a));
    host=await createSharedEngine({...config,raw:saved.saved});
    assert.deepEqual(await read('planCreditReview'),live);
    const plan=await read('planWeeks');
    for(const [i,w] of plan.weeks.entries()){
        const review=live.weeks[i];
        assert.equal(w.days.length,5);
        assert.equal(review.unknown.length,0);
        assert.ok(review.hasDirectFloors);
        assert.equal(review.lifts.reduce((n,e)=>n+e.sets,0),w.planned);
        for(const d of w.days){
            assert.ok(d.minutes>0&&d.minutes<=75);
            const ex=review.lifts.filter(x=>x.dayId===d.dayId).map(x=>EXERCISE_MAP.get(x.exerciseId));
            assert.equal(ex.length,d.lifts);
            assert.ok(ex.filter(x=>x.flags.barbell).length<=1);
            assert.ok(!ex.some(x=>x.id.startsWith('assisted-')||x.flags.bodyweight||x.equipment.includes('bodyweight')));
        }
    }
});

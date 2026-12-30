import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {reviewExerciseCredit as credit,reviewPlanCredits as review} from './muscle-credit-review.mjs';
import {automaticVisits,verticalPullBound} from './automatic-intent.mjs';

const slot=(exerciseId,sets=3)=>({exerciseId,slotId:exerciseId,sets});
const week=(exercises,ledgers=[])=>({sessions:[{dayId:'d',exercises}],audit:{ledgers}});
const floor=(muscle,min)=>({id:'direct.'+muscle,min});

test('press helpers never fill a direct floor and extensions cannot multiply sets',()=>{
    const plan={weeks:[week([slot('barbell_bench',8),{...slot('rope-pushdown'),techniqueType:'drop_set'}],
        [floor('triceps',4500),floor('biceps',2000)]),week([slot('barbell_bench',2)])]};
    const before=structuredClone(plan);
    const [a,b]=review(plan).weeks;
    assert.deepEqual(a.muscles.triceps,{originalDirect:3,originalSecondary:4,direct:3,secondary:2,minimum:4.5,shortfall:2});
    assert.equal(a.muscles.biceps.shortfall,2);
    assert.equal(b.muscles.triceps.shortfall,null);
    assert.equal(b.muscles.triceps.direct,0);
    assert.deepEqual(plan,before);
});
test('regional and parent totals are parallel and unrelated actions stay distinct',()=>{
    const [w]=review({weeks:[week(['neutral_pulldown','seated-row','cable-serratus','banded-tib-raise'].map(id=>slot(id)),
        [floor('calves',2000),floor('core',3000)])]}).weeks;
    assert.equal(w.muscles.back.direct,6);
    // The neutral-grip seated cable row counts its lats in full (Haiden's
    // pick, Dec 30, from Nippard's program), so both pulls are direct lat work.
    assert.equal(w.muscles.lats.direct,6);
    assert.equal(w.muscles.upper_back.direct,3);
    assert.equal(w.muscles.tibialis_anterior.direct,3);
    assert.equal(w.muscles.serratus_anterior.direct,3);
    assert.equal(w.muscles.calves.shortfall,2);
    assert.equal(w.muscles.core.shortfall,3);
});
test('missing targets and unclassified work do not manufacture a pass',()=>{
    for(const id of ['custom:unknown','jefferson-curl']){
        const w=review({weeks:[week([slot(id)],[floor('hamstrings',2000)])]}).weeks[0];
        assert.equal(w.unknown.length,1);
        assert.equal(w.muscles.hamstrings.shortfall,null);
        assert.equal(w.muscles.hamstrings.direct,0);
    }
    assert.equal(review({weeks:[week([slot('db_curl'),slot('db_curl')])]}).reason,'INVALID_SLOT');
    assert.equal(review({weeks:[week([],[floor('core',-1)])]}).reason,'INVALID_DIRECT_FLOOR');
});
test('matched credits retain distinct identities and original evidence',()=>{
    for(const [a,b] of [['deadlift','conventional_deadlift'],['db-rdl','db_rdl'],['pinwheel-curl','cross-hammer'],
        ['ad-press-barbell','ad-press-smith'],['rev-grip-curl','reverse-curl']]){
        assert.deepEqual(credit(a).proposed,credit(b).proposed);
        assert.notDeepEqual(credit(a).original,credit(b).original);
        assert.notEqual(credit(a).exerciseId,credit(b).exerciseId);
    }
});
test('review every built-in, preserve unverified fatigue and avoid recommending hold extensions',()=>{
    const before=JSON.stringify(EXERCISES);
    for(const e of EXERCISES){
        const c=credit(e.id);
        assert.ok(c.action&&Object.values(c.proposed).every(x=>x>0&&x<=1));
        if(c.verifyLocalFatigue||c.dose!=='reps'){
            assert.equal(c.pairCandidate,false);
            assert.deepEqual(c.extensions,[]);
        }
    }
    assert.ok(credit('preacher_curl').extensions.includes('myo_reps'));
    assert.equal(JSON.stringify(EXERCISES),before);
});
test('coached selection cannot source knee curls from a Jefferson curl or abs from protraction',()=>{
    const ids=['jefferson-curl','cable-serratus','serratus-pushup','bodyweight_crunch','seated_leg_curl'];
    const q={visitBalance:'session_budget_v1',catalog:EXERCISES.filter(e=>ids.includes(e.id)),
        athlete:{experience:'advanced',volumeApproach:'balanced',musclePriorities:{}},days:[{id:'d',intent:'full',maximumSeconds:5400}],
        equipment:['cable','bodyweight','barbell','machine'],excludedExerciseIds:[],allowBodyweight:true,allowTricepsOnLower:false};
    const phase={phase:'hypertrophy_accumulation',anchors:[],maximumAccessorySets:4};
    const result=automaticVisits(q,phase);
    assert.equal(result.status,'visits_ready');
    assert.deepEqual([...new Set(result.visits.map(v=>v.exerciseId))].sort(),['bodyweight_crunch','seated_leg_curl']);
    assert.ok(verticalPullBound(q).some(b=>b.id==='pattern.knee_flexion'));
    assert.ok(!verticalPullBound({...q,excludedExerciseIds:['seated_leg_curl']}).some(b=>b.id==='pattern.knee_flexion'));
});

test('matched weeks expose action shifts, above-floor losses and withheld comparisons',async()=>{
    const {comparePlanCredits}=await import('./muscle-credit-review.mjs');
    const make=(k,m,c)=>({weeks:[{...week([slot('kelso-shrug',k),slot('machine-shrug',m),slot('db_curl',c)],
        [floor('biceps',4000)]),phase:'hypertrophy_accumulation',weekInBlock:1}]});
    const a=make(2,5,12),b=make(5,2,10);
    const delta=comparePlanCredits(a,b).weeks[0].changes;
    const traps=delta.find(r=>r.muscle==='traps'),arms=delta.find(r=>r.muscle==='biceps');
    assert.equal(traps.delta,0);
    assert.deepEqual(traps.actions,[{action:'scapular_retraction',from:2,to:5},{action:'shrug',from:5,to:2}]);
    assert.equal(arms.delta,-2);
    assert.equal(arms.shortfall,0);
    assert.deepEqual(comparePlanCredits(a,a).weeks[0].changes,[]);
    b.weeks[0].phase='peak';
    assert.equal(comparePlanCredits(a,b).reason,'MATCHED_PHASE_WEEK_REQUIRED');
    b.weeks[0].phase=a.weeks[0].phase;
    b.weeks[0].sessions[0].exercises.push(slot('custom:unknown'));
    assert.equal(comparePlanCredits(a,b).reason,'UNRESOLVED_CREDITS');
    b.weeks.push(a.weeks[0]);
    assert.equal(comparePlanCredits(a,b).reason,'WEEK_COUNT_CHANGED');
});

test('nine exercises can meet the direct target exactly at the time limit',()=>{
    const ids=['barbell_bench','db_curl','rope-pushdown','machine-shrug','hammer','pec-deck','seated_leg_curl','leg_extension','standing_calf'];
    const w=week(ids.map(id=>slot(id,2)),[{id:'direct.triceps',min:2000,preferred:2003}]);
    w.audit.days=[{dayId:'d',seconds:4500}];
    const read=()=>review({preferences:{minutes:75},weeks:[w]}).weeks[0];
    assert.equal(read().sessionFit[0].exerciseCount,9);
    assert.equal(read().sessionFit[0].withinTime,true);
    assert.equal(read().directTargets[0].additionalWholeSets,0);
    w.audit.days[0].seconds++;
    assert.equal(read().sessionFit[0].withinTime,false);
    delete w.audit.days;
    assert.equal(read().sessionFit[0].withinTime,null);
});

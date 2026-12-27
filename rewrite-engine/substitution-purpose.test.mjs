import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES,EXERCISE_MAP} from '../modules/next-engine/exercise-db.js';
import {movementProfile,comparePurpose,rankReviewedSwaps} from './substitution-purpose.mjs';
import {exerciseDirectory} from './exercise-directory.mjs';
import {gearAllows,gearExclusions,ALL_GEAR,gearFromCoarse,coarseEquipment} from './gym-gear.mjs';
import {catalogExerciseEligible} from './catalog-contract.mjs';

test('every directory source resolves without changing primary credit or history',()=>{
    const before=JSON.stringify(EXERCISES);
    const rows=exerciseDirectory({gear:ALL_GEAR});
    assert.ok(rows.length>=491);
    for(const row of rows){
        assert.equal(row.gearMatch,true,row.variantId);
        for(const id of row.sourceIds){
            const profile=movementProfile(id);
            assert.ok(profile.action&&profile.direct.length&&profile.stability>0,id);
            assert.equal(Object.keys(profile.fatigue).length,7);
            const self=comparePurpose(id,id);
            assert.notEqual(self.tier,'changed',id);
            assert.deepEqual(self.lost,[]);
        }
    }
    assert.equal(JSON.stringify(EXERCISES),before);
});
test('a shared catalog family or body part cannot establish movement equivalence',()=>{
    for(const [a,b] of [
        ['seated_leg_curl','jefferson-curl'],['barbell_ohp','front-raise'],['lat-pulldown','straight-pulldown'],
        ['cable-abduction','cable-kickback'],['standing_calf','tibialis-raise'],['bb-shrug','kelso-shrug'],
        ['hammer-radial-dev','hammer-ulnar-dev'],['plank','cable_crunch'],['neck-extension','neck-curl'],
        ['conventional_deadlift','rdl'],['dips-chest','dips-tri'],['cable_triceps','cgbp']
    ])for(const [from,to] of [[a,b],[b,a]])assert.equal(comparePurpose(from,to).tier,'changed',from+' '+to);
    assert.ok(comparePurpose('rope-pushdown','barbell_bench').lost.includes('triceps'));
});
test('preserve arm, hip and knee positions and flag unverified strength transfers',()=>{
    for(const [source,swap] of [['overhead_cable_triceps','rope-pushdown'],['seated_leg_curl','lying-curl'],
        ['standing_calf','seated-calf'],['barbell_ohp','ad-press-smith'],['hammer','reverse-curl']])
        assert.ok(comparePurpose(source,swap).reasons.includes('POSITION_REVIEW'));
    assert.ok(comparePurpose('barbell_bench','db-bench',{protectedLift:true}).reasons.includes('PROTECTED_LIFT'));
    assert.ok(comparePurpose('db_curl','hammer',{repRange:[1,100]}).reasons.includes('REP_RANGE'));
    assert.ok(comparePurpose('chest_supported_row','barbell_row').increased.includes('lowerBack'));
    assert.equal(movementProfile('plank').reps,null);
    assert.equal(movementProfile('farmers').dose,'carry');
});
test('ranking preserves every reviewed option exactly once, including custom work and stable ties',()=>{
    const ids=['front-raise','custom:mine','barbell_ohp','barbell_ohp'];
    const opts=ids.map((exerciseId,i)=>Object.freeze({exerciseId,i}));
    const ranked=rankReviewedSwaps('barbell_ohp',Object.freeze(opts));
    assert.deepEqual(ranked.map(r=>r.i),[2,3,0,1]);
    assert.equal(ranked.at(-1).purpose.tier,'unknown');
    assert.deepEqual(rankReviewedSwaps('custom:mine',opts).map(r=>r.exerciseId),ids);
});
test('parallel dip bars require opt-in and bodyweight permission, independent of machines',()=>{
    const gear=['dip'],coarse=new Set(coarseEquipment(gear));
    assert.deepEqual([...coarse],gear);
    assert.ok(!gearFromCoarse(['machine']).includes('dip'));
    for(const id of ['dips-chest','dips-tri']){
        const ex=EXERCISE_MAP.get(id);
        assert.ok(!gearAllows(ex,['assisted','dipmachine','bench']));
        assert.ok(gearAllows(ex,gear));
        assert.ok(catalogExerciseEligible(ex,coarse,true,new Set(gearExclusions(gear))));
        assert.ok(!catalogExerciseEligible(ex,coarse,false,new Set()));
    }
});

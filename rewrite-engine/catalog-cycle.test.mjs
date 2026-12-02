import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {catalogWeekContract} from './catalog-contract.mjs';
import {constructCycle} from './construct-cycle.mjs';
import {constructWeek} from './construct-week.mjs';

const ids=['barbell_bench','incline_db_press','back_squat','seated_leg_curl',
    'cable_triceps','overhead_cable_triceps','neutral_pulldown','chest_supported_row',
    'db_curl','leg_extension','standing_calf','conventional_deadlift','barbell_ohp','pullup'];
const catalog=EXERCISES.filter(e=>ids.includes(e.id));
assert.equal(catalog.length,ids.length);
const day=id=>({id,maximumSeconds:5400,overheadSeconds:420,maxVisits:8,maxBarbellVisits:1});
const visit=(dayId,exerciseId,n)=>({id:dayId+':'+exerciseId,dayId,exerciseId,
    requiredSets:n,minimumVisitSets:2,maximumSets:n,
    setupSeconds:90,activeSeconds:35,restSeconds:120});
const target=(id,min,preferred,max)=>({id,min:Math.round(min*1000),preferred:Math.round(preferred*1000),max:Math.round(max*1000),weight:1});
const common={catalog,equipment:['barbell','bench','rack','dumbbell','machine','cable'],
    excludedExerciseIds:['conventional_deadlift','barbell_ohp'],allowBodyweight:false};
// Explicit reviewed inputs for a synthetic athlete using the ACTUAL catalog.
// These are contract test targets, not personalized coaching policy or
// a claim of incumbent quality parity.
function week(n,ratio=700){
    const visits=[
        visit('upper','barbell_bench',n),visit('upper','chest_supported_row',n),
        visit('upper','cable_triceps',n),visit('lower','back_squat',n),
        visit('lower','seated_leg_curl',n),visit('lower','standing_calf',n),
        visit('push','incline_db_press',n),visit('push','overhead_cable_triceps',n),
        visit('pull','neutral_pulldown',n),visit('pull','db_curl',n),
        visit('legs','back_squat',n),visit('legs','seated_leg_curl',n),
        visit('legs','leg_extension',n)
    ];
    // Only named strength exposures are required. Accessories are actually
    // constructed from the policy targets, rather than preselected counts.
    for(const v of visits)if(!['barbell_bench','incline_db_press','back_squat'].includes(v.exerciseId))
        v.requiredSets=0;
    // The final three visits are optional but excluded by the exact
    // request constraints. Never use a forbidden movement for coverage.
    for(const [d,e] of [['lower','conventional_deadlift'],['push','barbell_ohp'],['pull','pullup']])
        visits.push({...visit(d,e,n),requiredSets:0});
    return {days:['upper','lower','push','pull','legs'].map(day),visits,
        targets:[target('direct.chest',2*n,2*n,2*n),target('direct.triceps',2*n,2*n,2*n),
            target('fractional.triceps',3*n,3*n,3*n),target('direct.quads',3*n,3*n,3*n),
            target('direct.hamstrings',2*n,2*n,2*n),target('direct.back',2*n,2*n,2*n),
            target('direct.biceps',n,n,n),target('direct.calves',n,n,n),target('region.lats',n,1.4*n,2*n),
            target('region.upper_back',n,1.4*n,2*n)],
        minimumWorkingSets:13*n,maximumWorkingSets:13*n,
        minimumPreviousSetRatioPermille:ratio,maximumPreviousSetRatioPermille:null};
}
function fixture(){
    return {...common,blocks:[
        {id:'hyper',phase:'hypertrophy_accumulation',weeks:Array.from({length:10},()=>week(4))},
        {id:'strength',phase:'strength_accumulation',weeks:Array.from({length:5},()=>week(3))},
        {id:'peak',phase:'peak',weeks:[week(3),week(2,650),week(2)]}
    ]};
}
test('actual catalog preserves direct/fractional and independent back-region credits',()=>{
    const request={...common,...week(4)};
    const bridge=catalogWeekContract(request);
    assert.equal(bridge.status,'ready_for_construction',JSON.stringify(bridge));
    const options=bridge.contract.options;
    const bench=options.find(o=>o.exerciseId==='barbell_bench');
    assert.equal(bench.credits['direct.chest'],1000);
    assert.equal(bench.credits['direct.triceps'],undefined);
    assert.equal(bench.credits['fractional.triceps'],500);
    assert.equal(options.find(o=>o.exerciseId==='neutral_pulldown').credits['region.lats'],1000);
    assert.equal(options.find(o=>o.exerciseId==='neutral_pulldown').credits['region.upper_back'],400);
    assert.equal(options.find(o=>o.exerciseId==='chest_supported_row').credits['region.upper_back'],1000);
    assert.equal(bridge.omitted.length,3);
    assert.equal(constructWeek(bridge.contract).status,'constructed_for_review');
});
test('equipment alternatives are accepted but unavailable required visits are refused',()=>{
    const request={...common,...week(4)};
    request.days.find(d=>d.id==='upper').equipmentOverride=['machine','barbell','bench','rack','cable'];
    assert.equal(catalogWeekContract(request).status,'ready_for_construction');
    request.days.find(d=>d.id==='upper').equipmentOverride=['machine','cable'];
    assert.equal(catalogWeekContract(request).reason,'REQUIRED_EXERCISE_UNAVAILABLE');
    const blocked={...common,...week(4),excludedExerciseIds:['barbell_bench']};
    assert.equal(catalogWeekContract(blocked).reason,'REQUIRED_EXERCISE_UNAVAILABLE');
});
test('explicit 10/5/3 cycle audits all 18 actual catalog weeks without mutation',()=>{
    const input=fixture(),before=structuredClone(input);
    const result=constructCycle(input);
    assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify(result));
    const weeks=result.proposal.weeks;
    assert.equal(weeks.length,18);
    assert.deepEqual(weeks.map(w=>w.audit.workingSets),
        [...Array(10).fill(52),...Array(6).fill(39),26,26]);
    assert.ok(weeks.every(w=>w.audit.status==='pass'&&w.rows.every(r=>r.sets>=2)));
    assert.ok(weeks.every(w=>w.audit.days.every(d=>d.seconds<=5400)));
    assert.deepEqual(input,before);
    assert.deepEqual(constructCycle(input),result);
});
test('middle-week collapse or split drift refuses the whole proposal',()=>{
    const input=fixture();
    input.blocks[1].weeks[2]=week(2,900);
    const result=constructCycle(input);
    assert.equal(result.reason,'WEEK_CONTINUITY_BOUND');
    assert.equal(result.detail.absoluteWeek,13);
    assert.equal(result.evidence.completedWeeks,12);
    assert.equal(result.proposal,null);
    const drift=fixture();
    drift.blocks[1].weeks[1].days.reverse();
    assert.equal(constructCycle(drift).reason,'UNAUTHORIZED_IN_BLOCK_SPLIT_CHANGE');
});

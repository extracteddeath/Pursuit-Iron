import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {compileCyclePolicy,planCycle} from './phase-policy.mjs';
import {constructCycle} from './construct-cycle.mjs';

// Controlled high-volume fixture using real exercise metadata. Bounds are
// explicit test inputs, not clinical or personalized training recommendations.
const roster={
    upper:['barbell_bench','chest_supported_row','cable_lateral_raise','cable_triceps','db_curl','rear_delt_fly'],
    lower:['back_squat','seated_leg_curl','standing_calf','leg_extension','db_split_squat','cable_crunch'],
    push:['incline_db_press','machine_press','cable_fly','overhead_cable_triceps','db_lateral_raise','cable_crunch'],
    pull:['neutral_pulldown','one_arm_db_row','barbell_row','preacher_curl','db_rear_delt_raise','cable_curl'],
    legs:['back_squat','db_rdl','leg_press','seated_leg_curl','standing_calf','leg_extension']
};
const catalog=EXERCISES.filter(e=>Object.values(roster).flat().includes(e.id));
const anchors=new Set(['barbell_bench','incline_db_press','back_squat']);
function fixture(){
    const targets=new Map();
    const visits=[];
    for(const [dayId,exercises] of Object.entries(roster))for(const exerciseId of exercises){
        const ex=catalog.find(e=>e.id===exerciseId);
        assert.ok(ex,exerciseId);
        // Independent reference totals from the explicit 5-set roster.
        for(const [muscle,credit] of Object.entries(ex.muscles)){
            if(credit.credit===1)targets.set('direct.'+muscle,(targets.get('direct.'+muscle)??0)+5000);
        }
        visits.push({id:dayId+':'+exerciseId,exerciseId,dayId,
            requiredSets:anchors.has(exerciseId)?5:0,minimumVisitSets:2,maximumSets:5,
            setupSeconds:anchors.has(exerciseId)?180:60,activeSeconds:35,
            restSeconds:anchors.has(exerciseId)?180:90});
    }
    const bounds=[...targets].map(([id,amount])=>({id,min:amount,preferred:amount,max:amount,
        weight:id==='direct.triceps'?3:1}));
    const days=Object.keys(roster).map(id=>({id,maximumSeconds:5400,overheadSeconds:420,
        maxVisits:8,maxBarbellVisits:1}));
    const block=(id,phase,weeks,entryPermille,exitPermille,anchorSets,minimumWorkingSets,
        minimumPreviousSetRatioPermille,minimumTricepsRatio)=>({
        id,phase,weeks,doseCurve:{entryPermille,exitPermille},days,
        visits:visits.map(v=>({...v,requiredSets:anchors.has(v.exerciseId)?anchorSets:0,
            maximumSets:anchors.has(v.exerciseId)?anchorSets:v.maximumSets})),
        minimumWorkingSets,maximumWorkingSets:180,minimumPreviousSetRatioPermille,
        maximumPreviousSetRatioPermille:null,
        minimumPreviousDoseRatios:[{id:'direct.triceps',permille:minimumTricepsRatio}]
    });
    return {policyVersion:'explicit-phase-curves-v1',athleteDoseBounds:bounds,
        catalog,equipment:['barbell','bench','rack','dumbbell','machine','cable','leg_press'],
        excludedExerciseIds:['conventional_deadlift','barbell_ohp'],allowBodyweight:false,
        phases:[
            block('hyper','hypertrophy_accumulation',10,900,1000,5,135,850,850),
            block('strength','strength_accumulation',5,800,800,4,120,750,750),
            block('peak','peak',3,600,500,3,75,700,700)
        ]};
}
test('compiles explicit phase curves once, preserves original hard ceilings and supports target overrides',()=>{
    const input=fixture();
    input.phases[2].targetCurves={'direct.triceps':{entryPermille:700,exitPermille:600}};
    const before=structuredClone(input);
    const compiled=compileCyclePolicy(input);
    assert.equal(compiled.status,'policy_compiled',JSON.stringify(compiled));
    const blocks=compiled.contract.blocks;
    assert.deepEqual(blocks.map(b=>b.weeks.length),[10,5,3]);
    const find=(week,id)=>week.targets.find(t=>t.id===id);
    assert.equal(find(blocks[0].weeks[0],'direct.triceps').min,9000);
    assert.equal(find(blocks[0].weeks[9],'direct.triceps').min,10000);
    assert.equal(find(blocks[1].weeks[4],'direct.triceps').min,8000);
    assert.equal(find(blocks[2].weeks[2],'direct.triceps').min,6000);
    assert.equal(find(blocks[2].weeks[2],'direct.triceps').max,10000);
    assert.deepEqual(input,before);
});
test('constructs a high-volume five-day 18-week fixture without changing anchor identities or time caps',()=>{
    const input=fixture(),before=structuredClone(input);
    const result=planCycle(input);
    assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify({
        status:result.status,reason:result.reason,detail:result.detail}));
    const weeks=result.proposal.weeks;
    assert.equal(weeks.length,18);
    assert.ok(weeks[9].audit.workingSets>=150);
    assert.ok(weeks.slice(10,15).every(w=>w.audit.workingSets>=120));
    assert.ok(weeks.slice(15).every(w=>w.audit.workingSets>=75));
    assert.ok(weeks.every(w=>w.audit.days.every(d=>d.seconds<=5400)));
    assert.ok(weeks.every(w=>w.rows.every(r=>r.sets>=2)));
    assert.ok(weeks.every(w=>w.rows.filter(r=>/barbell_bench|incline_db_press|back_squat/.test(r.optionId)).length===4));
    assert.deepEqual(input,before);
    console.log('REWRITE_HIGH_VOLUME',JSON.stringify(weeks.map(w=>({
        week:w.absoluteWeek,phase:w.phase,sets:w.audit.workingSets,
        triceps:w.audit.ledgers.find(t=>t.id==='direct.triceps').actual/1000,
        maxSeconds:Math.max(...w.audit.days.map(d=>d.seconds))
    }))));
});
test('prior actual direct-dose continuity fails closed on incompatible next-phase maximum',()=>{
    const input=fixture();
    const compiled=compileCyclePolicy(input).contract;
    const next=compiled.blocks[1].weeks[0];
    const triceps=next.targets.find(t=>t.id==='direct.triceps');
    Object.assign(triceps,{min:1000,preferred:1000,max:2000});
    const result=constructCycle(compiled);
    assert.equal(result.reason,'DOSE_CONTINUITY_CONFLICT');
    assert.equal(result.detail.targetId,'direct.triceps');
    assert.equal(result.detail.absoluteWeek,11);
    assert.equal(result.proposal,null);
});
test('cross-block split drift requires explicit consent and hard ceilings cannot be scaled away',()=>{
    const input=fixture();
    input.phases[1].days=[...input.phases[1].days].reverse();
    const result=planCycle(input);
    assert.equal(result.reason,'UNAUTHORIZED_BLOCK_SPLIT_CHANGE');
    input.phases[1].allowSplitChangeFromPrevious=true;
    input.phases[2].allowSplitChangeFromPrevious=true;
    assert.equal(planCycle(input).status,'cycle_constructed_for_review');
    const high=fixture();
    high.phases[0].doseCurve.exitPermille=2000;
    assert.equal(compileCyclePolicy(high).reason,'PHASE_DOSE_EXCEEDS_REVIEWED_MAXIMUM');
});

test('provisional direct floor quantization is opt-in and never rounds fractional or explicit curves',()=>{
    const raw=fixture();
    const t=raw.athleteDoseBounds.find(t=>t.id==='direct.triceps');
    Object.assign(t,{min:6727,preferred:9000,max:10000});
    raw.athleteDoseBounds.push({id:'fractional.triceps',min:6727,preferred:9000,max:10000,weight:3});
    const get=(r,id)=>r.contract.blocks[0].weeks[0].targets.find(t=>t.id===id);
    const strict=compileCyclePolicy(raw);
    assert.equal(get(strict,'direct.triceps').min,6055);
    raw.provisionalDirectFloorQuantization={kind:'nearest_whole_reference_v1',targetIds:['direct.triceps']};
    const rounded=compileCyclePolicy(raw);
    assert.equal(get(rounded,'direct.triceps').min,6000);
    assert.equal(get(rounded,'direct.triceps').preferred,get(strict,'direct.triceps').preferred);
    assert.equal(get(rounded,'direct.triceps').max,10000);
    assert.deepEqual(get(rounded,'fractional.triceps'),get(strict,'fractional.triceps'));
    raw.phases[0].targetMinimumCurves={'direct.triceps':{entryPermille:900,exitPermille:1000}};
    assert.equal(get(compileCyclePolicy(raw),'direct.triceps').min,6055);
    raw.retentionWeeks=[{}];
    assert.equal(compileCyclePolicy(raw).reason,'INVALID_PROVISIONAL_DIRECT_QUANTIZATION');
});

test('observed reference near miss adjusts only exact failed week; preferred and protected bounds stay strict',()=>{
    const raw=fixture();
    const t=raw.athleteDoseBounds.find(t=>t.id==='direct.triceps');
    Object.assign(t,{min:6727,preferred:9000,max:10000});
    raw.athleteDoseBounds.push({id:'fractional.triceps',min:6800,preferred:9000,max:10000,weight:3});
    const strict=compileCyclePolicy(raw);
    raw.provisionalNearMissReview={kind:'observed_reference_near_miss_v1',entries:[
        {absoluteWeek:1,id:'direct.triceps',actual:6000,minimum:6055},
        {absoluteWeek:1,id:'fractional.triceps',actual:6000,minimum:6120}]};
    const rounded=compileCyclePolicy(raw);
    assert.equal(rounded.status,'policy_compiled',JSON.stringify(rounded));
    const get=(r,w,id)=>r.contract.blocks[0].weeks[w].targets.find(t=>t.id===id);
    for(const id of ['direct.triceps','fractional.triceps']){
        assert.equal(get(rounded,0,id).min,6000);
        assert.equal(get(rounded,0,id).preferred,get(strict,0,id).preferred);
        assert.equal(get(rounded,0,id).max,get(strict,0,id).max);
        assert.deepEqual(get(rounded,1,id),get(strict,1,id));
    }
    const bad=structuredClone(raw);bad.provisionalNearMissReview.entries[0].actual=5000;
    assert.equal(compileCyclePolicy(bad).reason,'INVALID_PROVISIONAL_NEAR_MISS_REVIEW');
    const stale=structuredClone(raw);stale.provisionalNearMissReview.entries[0].minimum=6054;
    assert.equal(compileCyclePolicy(stale).reason,'PROVISIONAL_NEAR_MISS_CONFLICT');
    const explicit=structuredClone(raw);explicit.phases[0].targetMinimumCurves={'direct.triceps':{entryPermille:900,exitPermille:1000}};
    assert.equal(compileCyclePolicy(explicit).reason,'PROVISIONAL_NEAR_MISS_CONFLICT');
    raw.lockedWeeks=[{}];
    assert.equal(compileCyclePolicy(raw).reason,'INVALID_PROVISIONAL_NEAR_MISS_REVIEW');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {projectStrengthStandards} from './strength-standards.mjs';
const scope=(id,g='g',unit='lb')=>JSON.stringify([id,g,'stock','none',unit]);
const bench=scope('barbell_bench'),squat=scope('back_squat'),db=scope('db-bench'),other=scope('barbell_bench','other');
const row=(value,id)=>({estimated1RM:{value,workoutId:id,completedAt:100}});
const data={status:'performance_review',records:{[bench]:row(20000,'bench'),[other]:row(30000,'other'),[squat]:row(30000,'squat'),
    [db]:row(15000,'db'),[scope('pullup')]:row(5000,'pullup')},historyCoverage:{scope:'replay_history_only',unmatchedReceipts:2}};
const base={bodyWeight:{value:200,unit:'lb'},reference:'male',age:30,selections:{'bb-bench':bench,'back-squat':squat}};
test('legacy threshold ladder, separate machine scopes and optional strength standards without deadlift',()=>{
    const r=projectStrengthStandards(data,base);assert.equal(r.status,'strength_standards_ready');
    assert.equal(r.choices['bb-bench'].length,2);assert.equal(r.selected[0].level,'Intermediate');
    assert.equal(r.selected[0].nextMilestone.load,300);assert.equal(r.selected[1].level,'Intermediate');
    assert.equal(r.overall,60);assert.deepEqual(r.missingPatterns,['pull','hinge']);
    assert.equal(r.normativePercentile,false);assert.equal(r.estimatedSnapshot,true);assert.equal(r.mayAutoApply,false);
    assert.equal(r.historyCoverage.unmatchedReceipts,2);
    assert.equal(r.unavailable[0].reason,'HISTORICAL_BODYWEIGHT_AND_LOAD_CONVENTION_REQUIRED');
    const empty=projectStrengthStandards(data,{...base,selections:{}});assert.equal(empty.overall,null);
    const female=projectStrengthStandards(data,{...base,reference:'female'});assert.ok(female.overall>r.overall);
    const kg=projectStrengthStandards(data,{...base,displayUnit:'kg',bodyWeight:{value:90.718474,unit:'kg'}});
    assert.equal(kg.overall,r.overall);assert.equal(kg.selected[0].sourceLoad,90.72);
});
test('equivalent estimates are explicit and never displace a real reference movement in its pattern',()=>{
    const selections={...base.selections,'db-bench':db};
    assert.equal(projectStrengthStandards(data,{...base,selections}).reason,'EXPLICIT_EQUIVALENCE_LOAD_CONVENTION_REQUIRED');
    const r=projectStrengthStandards(data,{...base,selections,equivalentScopes:[db]});
    assert.equal(r.status,'strength_standards_ready');assert.equal(r.patterns.find(p=>p.pattern==='push').scope,bench);
    const d=r.selected.find(x=>x.scope===db);assert.equal(d.crossExerciseEstimate,true);assert.equal(d.benchmarkLoad,345);
    assert.equal(d.nextMilestone.load,174);assert.equal(d.nextMilestone.level,'Elite');
    assert.equal(projectStrengthStandards(data,{...base,age:121}).status,'strength_standards_unresolved');
    assert.equal(projectStrengthStandards(data,{...base,reference:undefined}).status,'strength_standards_unresolved');
});

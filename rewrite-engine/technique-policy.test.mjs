import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {compileTechnique,reviewTechniqueLoads} from './technique-policy.mjs';
import {catalogWeekContract} from './catalog-contract.mjs';
import {constructWeek,auditConstructedWeek} from './construct-week.mjs';
import {realizePrescriptionRows} from './prescription-policy.mjs';
const ex=id=>EXERCISES.find(e=>e.id===id);
const phase='hypertrophy_accumulation',role='hypertrophy_isolation';
const compile=type=>compileTechnique(ex('overhead_cable_triceps'),role,phase,'advanced',type);
const request=type=>({technique:compile(type).proposal,workingSets:3,slotId:'upper:triceps',
    baseSet:{position:3,slotId:'upper:triceps',kind:'working',status:'performed',
        verified:true,receiptId:'actual-final-set',load:100,unit:'lb',reps:10,rir:1},
    inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5}});
test('explicit final-set extension eligibility and timing are bounded',()=>{
    const myo=compile('myo_reps').proposal,drop=compile('drop_set').proposal,
        partial=compile('lengthened_partials').proposal;
    assert.equal(myo.extraSeconds,120);
    assert.equal(drop.extraSeconds,90);
    assert.equal(partial.extraSeconds,25);
    for(const t of [myo,drop,partial]){
        assert.equal(t.additionalWorkingSets,0);
        assert.equal(t.extraDoseCredit,0);
        assert.equal(t.appliesTo,'last_working_set');
    }
    assert.equal(compileTechnique(ex('barbell_bench'),'primary_strength',phase,'advanced','drop_set').status,'technique_unresolved');
    assert.equal(compileTechnique(ex('overhead_cable_triceps'),role,'peak','advanced','myo_reps').status,'technique_unresolved');
    assert.equal(compileTechnique(ex('overhead_cable_triceps'),role,phase,'novice','myo_reps').status,'technique_unresolved');
});
test('myoreps use final logged load and drop stages are independently available',()=>{
    const r=request('myo_reps'),before=structuredClone(r);
    const result=reviewTechniqueLoads(r);
    assert.equal(result.status,'technique_review');
    assert.deepEqual(result.proposal.rows.map(s=>[s.load,s.restBeforeSeconds]),[[100,20],[100,20],[100,20]]);
    assert.deepEqual(r,before);
    assert.deepEqual(reviewTechniqueLoads(request('drop_set')).proposal.rows.map(s=>s.load),[80,60]);
    const coarse=request('drop_set');coarse.inventory={kind:'exact',unit:'lb',loads:[50,100]};
    assert.equal(reviewTechniqueLoads(coarse).reason,'EXTENSION_LOAD_UNAVAILABLE');
    r.baseSet.position=1;
    assert.equal(reviewTechniqueLoads(r).reason,'VERIFIED_FINAL_WORKING_SET_REQUIRED');
    r.baseSet.position=3;r.baseSet.kind='extension';
    assert.equal(reviewTechniqueLoads(r).reason,'VERIFIED_FINAL_WORKING_SET_REQUIRED');
});
const input=()=>({catalog:[ex('overhead_cable_triceps')],equipment:['cable'],allowBodyweight:false,
    excludedExerciseIds:[],days:[{id:'upper',maximumSeconds:900,overheadSeconds:60,maxVisits:3,maxBarbellVisits:0}],
    targets:[{id:'direct.triceps',min:3000,preferred:3000,max:3000,weight:1}],
    visits:[{id:'upper:triceps',exerciseId:'overhead_cable_triceps',dayId:'upper',
        requiredSets:3,minimumVisitSets:2,maximumSets:3,setupSeconds:45,activeSeconds:35,
        restSeconds:90,role,techniqueType:'myo_reps',techniquePhase:phase,techniqueExperience:'advanced'}]});
test('construction charges extension once, audits unchanged working-set dose, and refuses exceeding time',()=>{
    const raw=input(),adapted=catalogWeekContract(raw);
    assert.equal(adapted.status,'ready_for_construction',JSON.stringify(adapted));
    const result=constructWeek(adapted.contract);
    assert.equal(result.status,'constructed_for_review');
    assert.equal(result.proposal.audit.workingSets,3);
    assert.equal(result.proposal.audit.ledgers[0].actual,3000);
    assert.equal(result.proposal.audit.days[0].seconds,510);
    raw.days[0].maximumSeconds=509;
    const capped=catalogWeekContract(raw).contract;
    assert.equal(constructWeek(capped).reason,'REQUIRED_VISIT_CONFLICT');
    assert.ok(auditConstructedWeek(capped,result.proposal.rows).issues.includes('TIME:upper'));
});
test('extension fatigue is charged without adding straight-set credit and final prescription retains the technique',()=>{
    const raw=input();
    const stress=ex('overhead_cable_triceps').fatigue.systemic;
    assert.ok(stress>0);
    raw.recoveryBudgets=[{id:'weekly',dimension:'systemic',dayIds:['upper'],maximumPoints:stress*6}];
    const contract=catalogWeekContract(raw).contract,result=constructWeek(contract);
    assert.equal(result.status,'constructed_for_review');
    assert.equal(result.proposal.audit.ledgers.find(x=>x.id==='fatigue.weekly').actual,stress*600);
    const realized=realizePrescriptionRows(raw,phase,1,2,result.proposal.rows,raw.catalog);
    assert.equal(realized.status,'prescribed_for_review');
    assert.equal(realized.sessions[0].exercises[0].prescription.advancedTechnique.type,'myo_reps');
    raw.recoveryBudgets[0].maximumPoints=stress*6-1;
    assert.equal(constructWeek(catalogWeekContract(raw).contract).reason,'REQUIRED_VISIT_CONFLICT');
    assert.equal(realizePrescriptionRows(raw,'peak',1,2,result.proposal.rows,raw.catalog).status,'unresolved');
});

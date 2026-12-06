import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {compilePairSchedule,reviewSupersetOpportunities} from './pair-policy.mjs';
import {catalogWeekContract} from './catalog-contract.mjs';
import {constructWeek,auditConstructedWeek} from './construct-week.mjs';
import {realizePrescriptionRows} from './prescription-policy.mjs';
const phase='hypertrophy_accumulation';
const visit=(id,exerciseId)=>({id,exerciseId,dayId:'upper',role:'hypertrophy_isolation',
    requiredSets:3,minimumVisitSets:2,maximumSets:3,setupSeconds:45,activeSeconds:35,restSeconds:90});
const input=()=>({catalog:EXERCISES,equipment:['dumbbell','cable'],allowBodyweight:false,
    excludedExerciseIds:[],allowSupersets:true,days:[{id:'upper',maximumSeconds:600,
        overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],
    targets:['biceps','triceps'].map(m=>({id:'direct.'+m,min:3000,preferred:3000,max:3000,weight:1})),
    visits:[visit('z-curl','db_curl'),visit('a-extension','overhead_cable_triceps')],
    pairs:[{id:'arms',kind:'superset',optionIds:['z-curl','a-extension'],transitionSeconds:10}]});
test('pair scheduling preserves recovery of both movements, including asymmetric timing',()=>{
    const a={activeSeconds:35,restSeconds:90},b={activeSeconds:35,restSeconds:90};
    const s=compilePairSchedule(a,b,3,10);
    assert.equal(s.waitSeconds,35);
    assert.equal(s.savedSeconds,240);
    assert.equal(s.recoverySecondsA,90);
    assert.equal(s.recoverySecondsB,90);
    const asym=compilePairSchedule({activeSeconds:20,restSeconds:120},{activeSeconds:45,restSeconds:90},3,10);
    assert.ok(asym.recoverySecondsA>=120);
    assert.ok(asym.recoverySecondsB>=90);
});
test('fixed authorized pair can fit time cap without changing working sets or dose',()=>{
    const raw=input(),before=structuredClone(raw),compiled=catalogWeekContract(raw);
    assert.equal(compiled.status,'ready_for_construction',JSON.stringify(compiled));
    const result=constructWeek(compiled.contract);
    assert.equal(result.status,'constructed_for_review',JSON.stringify(result));
    assert.equal(result.proposal.audit.workingSets,6);
    assert.equal(result.proposal.audit.days[0].serialSeconds,720);
    assert.equal(result.proposal.audit.days[0].seconds,480);
    assert.equal(result.proposal.audit.days[0].savedSeconds,240);
    assert.ok(result.proposal.audit.ledgers.every(t=>t.actual===3000));
    assert.deepEqual(auditConstructedWeek(compiled.contract,result.proposal.rows),result.proposal.audit);
    assert.ok(auditConstructedWeek(compiled.contract,result.proposal.rows.slice(0,1)).issues.includes('PAIR:arms'));
    assert.deepEqual(raw,before);
    delete raw.pairs;
    assert.equal(constructWeek(catalogWeekContract(raw).contract).reason,'REQUIRED_VISIT_CONFLICT');
});
test('superset consent, distinct roles, interference and fixed counts are protected',()=>{
    const raw=input();raw.allowSupersets=false;
    assert.equal(catalogWeekContract(raw).reason,'SUPERSETS_NOT_AUTHORIZED');
    raw.allowSupersets=true;raw.visits[1].requiredSets=2;
    assert.equal(catalogWeekContract(raw).reason,'PAIR_REQUIRES_FIXED_SAME_DAY_VISITS');
    raw.visits[1].requiredSets=3;raw.visits[1].role='primary_strength';
    assert.equal(catalogWeekContract(raw).reason,'SUPERSET_INELIGIBLE_EXERCISE');
    raw.visits[1].role='hypertrophy_isolation';
    const overlapping={...EXERCISES.find(e=>e.id==='db_curl'),id:'test-curl-variant'};
    raw.catalog=[...EXERCISES,overlapping];raw.visits[1].exerciseId=overlapping.id;
    assert.equal(catalogWeekContract(raw).reason,'SUPERSET_MUSCLE_INTERFERENCE');
});
test('authored ordered sequence retains order without claiming time savings',()=>{
    const raw=input();raw.days[0].maximumSeconds=900;raw.allowSupersets=false;
    raw.pairs[0].kind='ordered_sequence';
    const result=constructWeek(catalogWeekContract(raw).contract);
    assert.equal(result.status,'constructed_for_review');
    assert.equal(result.proposal.audit.days[0].seconds,720);
    const session=realizePrescriptionRows(raw,phase,1,4,result.proposal.rows,raw.catalog).sessions[0];
    assert.deepEqual(session.exercises.map(e=>e.slotId),['z-curl','a-extension']);
    assert.equal(session.executionGroups[0].kind,'ordered_sequence');
    assert.equal(session.executionGroups[0].schedule,null);
    raw.pairs[0].kind='superset';raw.allowSupersets=true;
    const paired=realizePrescriptionRows(raw,phase,1,4,result.proposal.rows,raw.catalog);
    assert.equal(paired.status,'prescribed_for_review');
    assert.equal(paired.sessions[0].executionGroups[0].schedule.waitSeconds,35);
});

test('optional pair advisory preserves prescriptions, recovery, permission and audited time',()=>{
    const raw=input();delete raw.pairs;raw.days[0].maximumSeconds=900;
    const result=constructWeek(catalogWeekContract(raw).contract);
    assert.equal(result.status,'constructed_for_review');
    const sessions=realizePrescriptionRows(raw,phase,1,4,result.proposal.rows,raw.catalog).sessions;
    const week={absoluteWeek:1,sessions,audit:result.proposal.audit,
        constructionLimits:{swapPolicy:{allowSupersets:true,pairs:[]}}};
    const before=structuredClone(week);
    assert.equal(reviewSupersetOpportunities([week],raw.catalog),null);
    const r=reviewSupersetOpportunities([week],raw.catalog,{allowSupersets:true,transitionSeconds:10});
    assert.equal(r.appliedToPrescription,false);
    assert.equal(r.auditedTimeCreditSeconds,0);
    const pairs=r.weeks[0].sessions[0].pairs;
    assert.equal(pairs.length,1);
    assert.equal(pairs[0].schedule.savedSeconds,240);
    assert.ok(pairs[0].schedule.recoverySecondsA>=90);
    assert.ok(pairs[0].schedule.recoverySecondsB>=90);
    assert.deepEqual(week,before);
    week.constructionLimits.swapPolicy.allowSupersets=false;
    assert.deepEqual(reviewSupersetOpportunities([week],raw.catalog,{allowSupersets:true}).weeks[0].sessions,[]);
    week.constructionLimits.swapPolicy.allowSupersets=true;
    week.protectedSlotIds=[sessions[0].exercises[0].slotId];
    assert.deepEqual(reviewSupersetOpportunities([week],raw.catalog,{allowSupersets:true}).weeks[0].sessions,[]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {constructWeek,auditConstructedWeek} from './construct-week.mjs';

const target=(id,min,preferred,max,weight=1)=>({id,min,preferred,max,weight});
const day=(id,maximumSeconds=2400)=>({id,maximumSeconds,overheadSeconds:300,
    maxVisits:4,maxBarbellVisits:1});
const visit=(id,exerciseId,dayId,credits,overrides={})=>({
    id,exerciseId,dayId,credits,barbell:false,minimumVisitSets:2,maximumSets:5,
    requiredSets:0,setupSeconds:45,activeSeconds:35,restSeconds:90,...overrides
});
const fixture=()=>({
    days:[day('upper'),day('push')],
    targets:[target('chest.direct',4000,6000,8000),target('triceps.direct',4000,6000,8000,3),
        target('triceps.fractional',6000,9000,11000)],
    options:[
        visit('bench','bench','upper',{'chest.direct':1000,'triceps.fractional':500},
            {barbell:true,requiredSets:3,maximumSets:3,restSeconds:240}),
        visit('incline','incline','push',{'chest.direct':1000,'triceps.fractional':500},
            {barbell:true,requiredSets:3,maximumSets:3,restSeconds:180}),
        visit('extension','extension','upper',{'triceps.direct':1000,'triceps.fractional':1000},
            {maximumSets:3}),
        visit('pushdown','pushdown','push',{'triceps.direct':1000,'triceps.fractional':1000},
            {maximumSets:3}),
        visit('filler','filler','push',{})
    ]
});

test('reserves named lifts and constructs productive direct pairs without filler',()=>{
    const input=fixture(),snapshot=structuredClone(input);
    const result=constructWeek(input);
    assert.equal(result.status,'constructed_for_review',JSON.stringify(result));
    assert.deepEqual(result.proposal.rows,[
        {optionId:'bench',sets:3},{optionId:'extension',sets:3},
        {optionId:'incline',sets:3},{optionId:'pushdown',sets:3}
    ]);
    assert.equal(result.proposal.audit.workingSets,12);
    assert.equal(result.proposal.audit.ledgers.find(x=>x.id==='triceps.direct').actual,6000);
    assert.deepEqual(result.proposal.audit.days.map(x=>x.seconds),[1260,1140]);
    assert.deepEqual(input,snapshot);
    assert.deepEqual(result.proposal.audit,auditConstructedWeek(input,result.proposal.rows));
});
test('option and target input order cannot change selection',()=>{
    const input=fixture();
    assert.deepEqual(constructWeek(input),constructWeek({...input,
        options:input.options.toReversed(),targets:input.targets.toReversed()}));
});
test('hard cap and protected visits cannot be relaxed to satisfy targets',()=>{
    const input=fixture();
    input.days[0].maximumSeconds=900;
    const result=constructWeek(input);
    assert.equal(result.status,'search_unresolved');
    assert.equal(result.proposal,null);
    const conflict=fixture();
    conflict.days[0].maximumSeconds=500;
    assert.equal(constructWeek(conflict).reason,'REQUIRED_VISIT_CONFLICT');
});
test('independent audit catches duplicate rows, missing anchors and dose excess',()=>{
    const input=fixture(),rows=constructWeek(input).proposal.rows;
    const duplicate=auditConstructedWeek(input,[...rows,rows[0]]);
    assert.equal(duplicate.status,'fail');
    assert.ok(duplicate.issues.includes('INVALID_ROW'));
    const missing=auditConstructedWeek(input,rows.filter(r=>r.optionId!=='bench'));
    assert.ok(missing.issues.includes('REQUIRED_VISIT:bench'));
    const changed=fixture();
    changed.targets.find(t=>t.id==='triceps.direct').max=5000;
    changed.targets.find(t=>t.id==='triceps.direct').preferred=5000;
    assert.ok(auditConstructedWeek(changed,rows).issues.includes('DOSE:triceps.direct'));
});
test('exact seconds and barbell cap are enforced independently',()=>{
    const input=fixture(),rows=constructWeek(input).proposal.rows;
    const changed=fixture();
    changed.days[0].maximumSeconds=1199;
    changed.days[0].maxBarbellVisits=0;
    const audit=auditConstructedWeek(changed,rows);
    assert.ok(audit.issues.includes('TIME:upper'));
    assert.ok(audit.issues.includes('BARBELL:upper'));
});
test('reject unknown credits, duplicate identities and invalid numerical inputs',()=>{
    const bad=fixture();bad.options[0].credits.unknown=1000;
    assert.equal(constructWeek(bad).status,'invalid_request');
    const duplicate=fixture();duplicate.options.push({...duplicate.options[0],id:'other'});
    assert.equal(constructWeek(duplicate).status,'invalid_request');
    const fractional=fixture();fractional.options[0].credits['chest.direct']=999.5;
    assert.equal(constructWeek(fractional).status,'invalid_request');
});
test('no extra sets simply to fill a time budget when preferred dose is met',()=>{
    const input=fixture();
    for(const t of input.targets)t.preferred=t.min;
    const result=constructWeek(input);
    assert.equal(result.status,'constructed_for_review');
    assert.equal(result.proposal.audit.workingSets,10);
    assert.ok(result.proposal.audit.days.every(d=>d.seconds<2400));
});

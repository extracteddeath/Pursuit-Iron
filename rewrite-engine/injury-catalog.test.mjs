import test from 'node:test';
import assert from 'node:assert/strict';
import {compileInjuryCatalogProjection,reviewCatalogInjuryRestrictions,reviewCatalogInjuryAdjustment} from './injury-catalog.mjs';
import {issueWorkout} from './session-runtime.mjs';
test('actual canonical catalog maps legacy parts without inventing anatomical injury claims',()=>{
    const r=compileInjuryCatalogProjection();assert.equal(r.status,'injury_catalog_ready');
    assert.deepEqual(r.exerciseParts.barbell_bench,['chest','shoulders','triceps']);
    assert.deepEqual(r.exerciseParts.db_curl,['biceps']);
    assert.deepEqual(r.exerciseParts.overhead_cable_triceps,['triceps']);
    assert.ok(r.exerciseParts.barbell_row.includes('upper_back'));assert.ok(r.exerciseParts.pullup.includes('lats'));
    assert.deepEqual(r.exerciseParts.bodyweight_crunch,['abs']);
    const missing=compileInjuryCatalogProjection([{id:'custom',muscles:{unknown:{role:'primary',credit:1}}}]);
    assert.deepEqual(missing.unknownExerciseIds,['custom']);
    assert.equal(missing.exerciseParts.custom,undefined);
    assert.equal(compileInjuryCatalogProjection([{id:'x'},{id:'x'}]).reason,'INVALID_OR_DUPLICATE_INJURY_CATALOG');
});
test('part-only injury matches exact canonical muscle, unknown exercise coverage remains visible',async()=>{
    const ids=['db_curl','overhead_cable_triceps','barbell_bench','unknown-custom'];
    const input={workoutId:'w',planRevision:'1',issuedAt:1000,exercises:ids.map(id=>({
        identity:{exerciseId:id,slotId:id,gymId:'g',equipmentInstanceId:'stock',attachmentId:'none'},unit:'lb',
        targets:[{kind:'working',owner:'prescription',load:20,reps:8,rir:2,unit:'lb',restSeconds:90}]}))};
    const issued=issueWorkout(input);assert.equal(issued.status,'session_ready');
    const workspace={revision:0,plans:[],history:[],activeWorkout:issued.state,injuryEvents:[{
        id:'report',injuryId:'i',previousEventId:null,at:1000,action:'report',
        report:{region:null,part:'biceps',side:'left',level:'sore',impact:'skip',note:''}}]};
    const r=reviewCatalogInjuryRestrictions(workspace);assert.equal(r.status,'injury_restrictions_review');
    assert.deepEqual(r.slots.map(s=>s.exerciseId),['db_curl']);assert.deepEqual(r.unknownExerciseIds,['unknown-custom']);
    const q={operationId:'catalog-review',action:'apply',slotIds:['db_curl'],expectedWorkspaceRevision:0};
    const approved=await reviewCatalogInjuryAdjustment(workspace,q);
    assert.equal(approved.status,'injury_adjustment_review',JSON.stringify(approved));
    assert.equal(approved.proposal.rowIds.length,1);
    assert.equal((await reviewCatalogInjuryAdjustment(workspace,{...q,slotIds:['unknown-custom']})).reason,
        'AFFECTED_SLOT_OR_STRUCTURED_PROTOCOL_REVIEW_REQUIRED');
});

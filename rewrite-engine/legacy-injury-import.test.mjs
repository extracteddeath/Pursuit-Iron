import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewLegacyInjuryImport,applyLegacyInjuryImport,commitLegacyInjuryImport,verifyLegacyInjuryImports} from './legacy-injury-import.mjs';
import {readInjuryJournal,applyInjuryEvent} from './injury-journal.mjs';
import {fingerprint} from './plan-operations.mjs';
const source=[{id:'injury-1',region:'elbow',part:'biceps',side:'right',level:'sharp',impact:'reduce',
    note:'Original restriction',onset:'2026-10-01',at:100,updatedAt:200,
    adjustments:[{id:'session:injury:0',action:'skip',at:200}],lastAdjustment:{action:'skip',at:200}},
    {id:'injury-2',part:'quads',impact:'skip',at:50,resolvedAt:150}];
test('legacy injury migration preserves severity, independent restrictions, resolved status, exact source archive and actual history',async()=>{
    const w={revision:0,plans:[],history:[{id:'actual'}]},before=structuredClone(w),rows=structuredClone(source);
    const request={operationId:'import',expectedWorkspaceRevision:0,rows},review=await reviewLegacyInjuryImport(w,request);
    assert.equal(review.status,'legacy_injury_import_review',JSON.stringify(review));
    assert.equal(review.proposal.activeCount,1);assert.equal(review.proposal.resolvedCount,1);
    const args={request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}};
    assert.equal((await applyLegacyInjuryImport(w,{...args,approval:{accepted:false}})).reason,'EXACT_INJURY_IMPORT_APPROVAL_REQUIRED');
    let stored=w;
    const store={async read(){return structuredClone(stored);},async compareAndSwap(expected,next){
        if(expected.revision!==stored.revision||expected.fingerprint!==await fingerprint(stored)||next.revision!==stored.revision+1)return false;
        stored=structuredClone(next);return true;}};
    const r=await commitLegacyInjuryImport(store,args);assert.equal(r.status,'legacy_injury_import_ready',JSON.stringify(r));
    const journal=readInjuryJournal(stored);
    assert.equal(journal.active.length,1);assert.equal(journal.active[0].report.level,'sharp');
    assert.equal(journal.active[0].report.impact,'reduce');
    const old=journal.history.find(e=>e.injuryId==='injury-2'&&e.action==='report');
    assert.equal(old.report.region,null);assert.equal(old.report.part,'quads');assert.equal(old.report.level,null);
    assert.deepEqual(stored.legacyInjuryImports[0].source,source);assert.deepEqual(stored.history,before.history);
    assert.deepEqual(w,before);assert.deepEqual(rows,source);
    stored=JSON.parse(JSON.stringify(stored));assert.equal(await verifyLegacyInjuryImports(stored),true);
    assert.equal((await commitLegacyInjuryImport(store,args)).status,'legacy_injury_import_already_applied');
    const changed=structuredClone(stored);changed.legacyInjuryImports[0].source[0].note='changed';
    assert.equal(await verifyLegacyInjuryImports(changed),false);
    const missing=structuredClone(stored);missing.injuryEvents.pop();assert.equal(await verifyLegacyInjuryImports(missing),false);
    const removedArchive=structuredClone(stored);delete removedArchive.legacyInjuryImports;
    assert.equal(await verifyLegacyInjuryImports(removedArchive),false);
    const duplicate=structuredClone(stored);duplicate.injuryEvents.push(duplicate.injuryEvents[0]);
    assert.equal(await verifyLegacyInjuryImports(duplicate),false);
    const forged={...journal.active[0],id:'legacy-injury:forged',injuryId:'forged',previousEventId:null};
    assert.equal((await applyInjuryEvent(stored,{expectedWorkspaceRevision:stored.revision,event:forged})).reason,'RESERVED_INJURY_IMPORT_EVENT_ID');
    assert.equal((await reviewLegacyInjuryImport(stored,{...request,operationId:'other',expectedWorkspaceRevision:1})).reason,'LEGACY_INJURIES_ALREADY_IMPORTED');
});
test('legacy injury import refuses invalid rows, ambiguous IDs, stale approvals and active workout',async()=>{
    const w={revision:0,plans:[]},q={operationId:'import',expectedWorkspaceRevision:0,rows:source};
    assert.equal((await reviewLegacyInjuryImport({...w,activeWorkout:{}},q)).reason,'ACTIVE_WORKOUT_IMPORT_LOCK');
    assert.equal((await reviewLegacyInjuryImport(w,{...q,rows:[source[0],source[0]]})).reason,'INVALID_LEGACY_INJURY_ID_OR_DATE');
    assert.equal((await reviewLegacyInjuryImport(w,{...q,rows:[{...source[0],region:'unknown'}]})).reason,'LEGACY_INJURY_FIELDS_REQUIRE_REVIEW');
    const review=await reviewLegacyInjuryImport(w,q);
    assert.equal((await applyLegacyInjuryImport({...w,revision:1},{request:q,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}})).reason,'INVALID_OR_STALE_INJURY_IMPORT');
    const first=await applyLegacyInjuryImport(w,{request:q,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
    assert.equal((await reviewLegacyInjuryImport(first.workspace,{...q,operationId:'collision',expectedWorkspaceRevision:1,rows:[{...source[0],note:'new'}]})).reason,'INJURY_ID_COLLISION');
});

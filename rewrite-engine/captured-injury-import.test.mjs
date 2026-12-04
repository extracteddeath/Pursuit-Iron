import test from 'node:test';
import assert from 'node:assert/strict';
import {fingerprint} from './plan-operations.mjs';
import {captureLegacySettings} from './legacy-settings.mjs';
import {reviewCapturedLegacyInjuries,commitCapturedLegacyInjuries} from './captured-injury-import.mjs';
test('captured legacy injury import binds actual raw source, ownership and approval without touching original bytes',async()=>{
    const source={v:13,injuryLog:[{id:'old',part:'biceps',region:'elbow',side:'right',at:1,level:'sharp',impact:'reduce'}]};
    let bytes=JSON.stringify(source),owned=true,saved={revision:0,plans:[]};
    const storage={getItem:k=>k==='wpb:v1'?bytes:null};
    const ownership={writable:()=>owned,require(){if(!owned)throw Error('LOCK_REQUIRED');}};
    const store={async read(){return structuredClone(saved);},async compareAndSwap(expected,next){
        if(expected.revision!==saved.revision||expected.fingerprint!==await fingerprint(saved)||next.revision!==saved.revision+1)return false;
        saved=structuredClone(next);return true;}};
    const capture=await captureLegacySettings(storage),review=await reviewCapturedLegacyInjuries(saved,storage,ownership,capture,'import');
    assert.equal(review.status,'captured_injury_import_review',JSON.stringify(review));
    const args={capture,operationId:'import',review,approval:{accepted:true,fingerprint:review.approvalFingerprint}};
    owned=false;assert.equal((await commitCapturedLegacyInjuries(store,storage,ownership,args)).reason,'CAPTURED_INJURY_STORE_OWNERSHIP_REQUIRED');
    owned=true;bytes=JSON.stringify({...source,history:[{id:'new'}]});
    assert.equal((await commitCapturedLegacyInjuries(store,storage,ownership,args)).reason,'LEGACY_SETTINGS_SOURCE_STALE');
    assert.equal(saved.revision,0);bytes=JSON.stringify(source);
    assert.equal((await commitCapturedLegacyInjuries(store,storage,ownership,{...args,approval:{accepted:false}})).reason,'EXACT_CAPTURED_INJURY_APPROVAL_REQUIRED');
    assert.equal((await commitCapturedLegacyInjuries(store,storage,ownership,args)).status,'legacy_injury_import_ready');
    assert.equal(saved.injuryEvents[0].report.impact,'reduce');assert.equal(saved.revision,1);
    assert.deepEqual(saved.legacyInjuryImports[0].source,source.injuryLog);
    assert.equal((await commitCapturedLegacyInjuries(store,storage,ownership,args)).status,'legacy_injury_import_already_applied');
    assert.equal(bytes,JSON.stringify(source));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {captureLegacySettings} from './legacy-settings.mjs';
import {reviewLegacyProfileImport,commitLegacyProfileImport,verifyLegacyProfileArchive} from './legacy-profile-import.mjs';
import {readTrainingProfile,reviewHistoricalBodyWeight,projectBodyMeasurementTrend,applyProfileEvent} from './training-profile.mjs';
import {createEncryptedWorkspaceBackup,reviewWorkspaceRestore} from './workspace-backup.mjs';
import {fingerprint} from './plan-operations.mjs';
const time=s=>Date.parse(s+'T12:00Z');
test('exact saved legacy profile and dated mixed-unit weigh-ins migrate atomically and preserve provenance',async()=>{
    const source={unit:'lb',bodyweight:'195',sex:'male',birth:'1990-12-02',birthEst:true,age:35,
        savedAt:time('2026-11-23'),bwLog:[{date:time('2026-11-22'),w:190,unit:'lb'},
            {date:time('2026-11-15'),w:90.718474,unit:'kg'},{date:time('2026-11-01'),w:200}],
        history:[{id:'actual'}]};
    let bytes=JSON.stringify(source),saved={revision:0,plans:[],history:structuredClone(source.history)};
    const initial=structuredClone(saved),storage={getItem:k=>k==='wpb:v1'?bytes:null};
    const ownership={writable:()=>true,require(){}};
    const store={async read(){return structuredClone(saved);},async compareAndSwap(expected,next){
        if(expected.revision!==saved.revision||expected.fingerprint!==await fingerprint(saved)||next.revision!==saved.revision+1)return false;
        saved=structuredClone(next);return true;}};
    const capture=await captureLegacySettings(storage);
    const request={operationId:'profile-import',expectedWorkspaceRevision:0,at:time('2026-12-04'),
        missingWeightUnits:[{observedAt:time('2026-11-01'),unit:'lb'}]};
    assert.equal((await reviewLegacyProfileImport(saved,storage,ownership,capture,{...request,missingWeightUnits:[]})).reason,'LEGACY_WEIGH_IN_UNIT_REQUIRES_REVIEW');
    const review=await reviewLegacyProfileImport(saved,storage,ownership,capture,request);
    assert.equal(review.status,'legacy_profile_import_review',JSON.stringify(review));
    assert.equal(review.proposal.weights,3);assert.deepEqual(saved,initial);
    const args={capture,request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}};
    bytes=JSON.stringify({...source,bodyweight:'196'});
    assert.equal((await commitLegacyProfileImport(store,storage,ownership,args)).reason,'LEGACY_SETTINGS_SOURCE_STALE');
    bytes=JSON.stringify(source);
    assert.equal((await commitLegacyProfileImport(store,storage,ownership,args)).status,'legacy_profile_imported');
    assert.equal(saved.revision,1);assert.deepEqual(saved.history,source.history);
    assert.equal(await verifyLegacyProfileArchive(saved),true);
    assert.equal((await commitLegacyProfileImport(store,storage,ownership,args)).status,'legacy_profile_already_imported');
    const profile=readTrainingProfile(saved,time('2026-12-04'));
    assert.equal(profile.bodyWeight.value,195);assert.equal(profile.age,36);assert.equal(profile.ageEstimated,true);
    assert.deepEqual(profile.weights.map(w=>w.mass.unit),['lb','kg','lb']);
    assert.equal(reviewHistoricalBodyWeight(saved,{at:time('2026-11-22')}).bodyWeight.value,190);
    const update=await applyProfileEvent(saved,{expectedWorkspaceRevision:1,event:{id:'new-weight',at:time('2026-12-05'),
        type:'weigh_in',previousEventId:null,value:{measurementId:'new',observedAt:time('2026-12-05'),mass:{value:193,unit:'lb'}}}});
    assert.equal(update.status,'profile_event_ready');assert.equal(await verifyLegacyProfileArchive(update.workspace),true);
    assert.equal(readTrainingProfile(update.workspace,time('2026-12-05')).bodyWeight.value,193);
    const bad=structuredClone(saved);delete bad.legacyProfileImport;
    assert.equal(await verifyLegacyProfileArchive(bad),false);
    const password='legacy profile test passphrase';
    assert.equal((await createEncryptedWorkspaceBackup(bad,password)).reason,'INVALID_LEGACY_PROFILE_ARCHIVE');
    const backup=await createEncryptedWorkspaceBackup(update.workspace,password);
    assert.equal(backup.status,'encrypted_backup_ready');
    assert.equal((await reviewWorkspaceRestore(initial,backup.backup,password)).proposal.after.bodyWeightMeasurements,4);
    assert.equal(bytes,JSON.stringify(source));
});
test('age-only legacy profile refuses invented birthday and missing scalar unit requires explicit resolution',async()=>{
    const source={age:35,bodyweight:'195',sex:'male',bwLog:[]};
    const storage={getItem:k=>k==='wpb:v1'?JSON.stringify(source):null},ownership={writable:()=>true,require(){}};
    const capture=await captureLegacySettings(storage),w={revision:0,plans:[]};
    const q={operationId:'age-only',expectedWorkspaceRevision:0,at:time('2026-12-04'),missingWeightUnits:[]};
    assert.equal((await reviewLegacyProfileImport(w,storage,ownership,capture,q)).reason,'LEGACY_AGE_ONLY_REQUIRES_REVIEW');
    assert.equal((await reviewLegacyProfileImport(w,storage,ownership,capture,{...q,reviewedBirthDate:null})).reason,'LEGACY_PROFILE_UNIT_REQUIRES_REVIEW');
    const r=await reviewLegacyProfileImport(w,storage,ownership,capture,{...q,reviewedBirthDate:null,missingProfileUnit:'lb'});
    assert.equal(r.status,'legacy_profile_import_review');assert.equal(r.proposal.events[0].value.birthDate,null);
});

test('legacy circumference history retains recorded units and exact site/date review without modifying source',async()=>{
    const t1=time('2026-11-01'),t2=time('2026-11-15'),t3=time('2026-11-22');
    const source={unit:'kg',measurements:{waist:[{date:t2,v:80,unit:'cm'},{date:t1,v:'30',unit:'lb'},{date:t3,v:31}],
        arms:[{date:t1,v:35,unit:'kg'}],neck:[{date:t1,v:14,unit:'in'}]}};
    const bytes=JSON.stringify(source),storage={getItem:k=>k==='wpb:v1'?bytes:null},ownership={writable:()=>true,require(){}};
    let w={revision:0,plans:[],history:[]};const initial=structuredClone(w);
    const store={async read(){return structuredClone(w);},async compareAndSwap(expected,next){
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;w=structuredClone(next);return true;}};
    const capture=await captureLegacySettings(storage);
    const q={operationId:'measurements',expectedWorkspaceRevision:0,at:time('2026-12-04'),missingWeightUnits:[]};
    assert.equal((await reviewLegacyProfileImport(w,storage,ownership,capture,q)).reason,'LEGACY_MEASUREMENT_UNIT_REQUIRES_REVIEW');
    const request={...q,missingMeasurementUnits:[{site:'waist',observedAt:t3,unit:'in'}]};
    assert.equal((await reviewLegacyProfileImport(w,storage,ownership,capture,{...request,missingMeasurementUnits:[...request.missingMeasurementUnits,{site:'neck',observedAt:t1,unit:'cm'}]})).reason,'LEGACY_MEASUREMENT_UNIT_REQUIRES_REVIEW');
    const review=await reviewLegacyProfileImport(w,storage,ownership,capture,request);
    assert.equal(review.status,'legacy_profile_import_review',JSON.stringify(review));assert.equal(review.proposal.measurements,5);
    assert.deepEqual(w,initial);
    const args={capture,request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}};
    assert.equal((await commitLegacyProfileImport(store,storage,ownership,args)).status,'legacy_profile_imported');
    assert.equal(await verifyLegacyProfileArchive(w),true);
    assert.equal((await commitLegacyProfileImport(store,storage,ownership,args)).status,'legacy_profile_already_imported');
    const trend=projectBodyMeasurementTrend(w,{site:'waist',displayUnit:'in'});
    assert.deepEqual(trend.rows.map(e=>e.observedAt),[t1,t2,t3]);assert.equal(trend.summary.change,1);
    assert.equal(projectBodyMeasurementTrend(w,{site:'arms'}).rows[0].value,35);
    const prior=readTrainingProfile(w,time('2026-12-04')).bodyMeasurements.find(e=>e.site==='waist'&&e.observedAt===t3);
    const corrected=await applyProfileEvent(w,{expectedWorkspaceRevision:1,event:{id:'fix-waist',at:time('2026-12-05'),
        type:'body_measurement',previousEventId:prior.eventId,value:{measurementId:prior.measurementId,observedAt:t3,site:'waist',measurement:{value:32,unit:'in'}}}});
    assert.equal(corrected.status,'profile_event_ready');assert.equal(await verifyLegacyProfileArchive(corrected.workspace),true);
    assert.equal(projectBodyMeasurementTrend(corrected.workspace,{site:'waist',displayUnit:'in'}).summary.change,2);
    const invalid=structuredClone(w);invalid.profileEvents.find(e=>e.type==='body_measurement').value.measurement.value+=1;
    assert.equal(await verifyLegacyProfileArchive(invalid),false);
    const password='legacy measurement backup';
    const backup=await createEncryptedWorkspaceBackup(corrected.workspace,password);
    assert.equal(backup.status,'encrypted_backup_ready');assert.equal((await reviewWorkspaceRestore(initial,backup.backup,password)).proposal.after.bodyMeasurements,5);
    assert.equal(storage.getItem('wpb:v1'),bytes);
});

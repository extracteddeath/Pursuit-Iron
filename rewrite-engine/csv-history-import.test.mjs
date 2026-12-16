import test from 'node:test';
import assert from 'node:assert/strict';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {fingerprint} from './plan-operations.mjs';
import {verifyCsvHistoryImports} from './csv-history-import.mjs';
import {createEncryptedWorkspaceBackup,verifyEncryptedWorkspaceBackup,reviewWorkspaceRestore,restoreWorkspaceBackup} from './workspace-backup.mjs';
const header='date,workout,program,exercise,set,kind,status,load,unit,reps,rir,rpe_source\r\n';
const first='2026-12-10,old1,"Upper, Lower","Curl ""A""",1,warmup,performed,20,lb,10,,\r\n';
const second='2026-12-10,old1,"Upper, Lower","Curl ""A""",2,working,performed,40,lb,8,2,reported\r\n';
const third='2026-12-10,old1,"Upper, Lower","Curl ""A""",3,working,skipped,,lb,,,\r\n';
const csv=header+first+second+third;
test('actual reviewed CSV history import stays separate from coaching and encrypted backup',async()=>{
    let w={revision:0,plans:[],history:[{id:'existing'}],coachingReceipts:[],finishedWorkouts:[]},writes=0,serial=0;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);writes++;return true;}};
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-14',
        clock:()=>({timebaseId:'csv',wallMs:Date.parse('2026-12-14T15:00Z'),elapsedMs:0}),newId:()=> 'csv-'+(++serial)});
    let screen=reopen();await screen.read();
    const before=structuredClone(w),review=await screen.reviewCsvHistoryImport({workspaceRevision:0,csv});
    assert.equal(review.status,'csv_history_import_review',JSON.stringify(review));assert.equal(review.proposal.summary.newRows,3);
    assert.equal(review.sample[0].exercise,'Curl "A"');assert.equal(review.proposal.mayAffectCoaching,false);
    assert.deepEqual(w,before);assert.equal(writes,0);
    assert.notEqual((await screen.acceptCsvHistoryImport({workspaceRevision:0,csv,fingerprint:review.approvalFingerprint,accepted:false})).status,'csv_history_import_committed');
    assert.notEqual((await screen.acceptCsvHistoryImport({workspaceRevision:0,csv:csv.replace('40,lb','45,lb'),fingerprint:review.approvalFingerprint,accepted:true})).status,'csv_history_import_committed');
    assert.deepEqual(w,before);assert.equal(writes,0);
    const fresh=await screen.reviewCsvHistoryImport({workspaceRevision:0,csv});
    assert.equal((await screen.acceptCsvHistoryImport({workspaceRevision:0,csv,fingerprint:fresh.approvalFingerprint,accepted:true})).status,'csv_history_import_committed');
    assert.equal(writes,1);assert.deepEqual(w.coachingReceipts,[]);assert.deepEqual(w.finishedWorkouts,[]);assert.deepEqual(w.history,before.history);
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    const rows=await screen.readCsvHistoryImports({workspaceRevision:1,limit:2});
    assert.equal(rows.status,'csv_reference_history_ready');assert.equal(rows.total,3);assert.equal(rows.hasMore,true);
    assert.equal((await screen.reviewCsvHistoryImport({workspaceRevision:1,csv})).status,'csv_history_import_unchanged');
    assert.equal((await screen.reviewCsvHistoryImport({workspaceRevision:1,csv:csv.replace('40,lb','45,lb')})).reason,'CSV_IMPORTED_WORKOUT_CONFLICT');
    assert.equal((await screen.reviewCsvHistoryImport({workspaceRevision:1,csv:csv+second})).reason,'CSV_AMBIGUOUS_SET_POSITION');
    assert.equal((await screen.reviewCsvHistoryImport({workspaceRevision:1,csv:csv.replace('skipped,,lb,,,','skipped,50,lb,8,2,reported')})).reason,'CSV_INVALID_SET');
    assert.equal((await screen.reviewCsvHistoryImport({workspaceRevision:0,csv})).status,'training_screen_unresolved');
    assert.equal(writes,1);assert.equal(await verifyCsvHistoryImports(w),true);
    const saved=structuredClone(w),backup=await createEncryptedWorkspaceBackup(w,'synthetic-test-password');
    assert.equal(backup.status,'encrypted_backup_ready',JSON.stringify(backup));assert.equal(backup.summary.csvReferenceSets,3);
    assert.equal((await verifyEncryptedWorkspaceBackup(backup.backup,'synthetic-test-password')).status,'encrypted_backup_verified');
    w.csvHistoryImports[0].rows[1].load=99;
    assert.equal((await screen.readCsvHistoryImports({workspaceRevision:1})).reason,'CSV_REFERENCE_HISTORY_INTEGRITY_REQUIRED');
    assert.equal((await createEncryptedWorkspaceBackup(w,'synthetic-test-password')).reason,'INVALID_CSV_REFERENCE_HISTORY');
    w=saved;assert.equal(writes,1);
    const destination={revision:0,plans:[],history:[]};
    let restored=structuredClone(destination);
    const restoreStore={read:async()=>structuredClone(restored),compareAndSwapRestore:async(expected,next)=>{
        if(expected.revision!==restored.revision||expected.fingerprint!==await fingerprint(restored))return false;
        restored=structuredClone(next);return true;}};
    const safety=await createEncryptedWorkspaceBackup(destination,'synthetic-safety-password');
    const restoreReview=await reviewWorkspaceRestore(destination,backup.backup,'synthetic-test-password');
    assert.equal(restoreReview.status,'workspace_restore_review',JSON.stringify(restoreReview));
    assert.ok(restoreReview.proposal.replacementCoverage.some(r=>r.key==='csvHistoryImports'&&r.current===0&&r.replacement===1));
    const result=await restoreWorkspaceBackup(restoreStore,{backup:backup.backup,password:'synthetic-test-password',review:restoreReview,
        approval:{accepted:true,fingerprint:restoreReview.approvalFingerprint},safetyBackup:safety.backup,safetyPassword:'synthetic-safety-password'});
    assert.equal(result.status,'workspace_restored',JSON.stringify(result));
    assert.deepEqual(restored.csvHistoryImports,saved.csvHistoryImports);assert.deepEqual(restored.coachingReceipts,[]);
    assert.equal(await verifyCsvHistoryImports(restored),true);
    const another=await screen.reviewCsvHistoryImport({workspaceRevision:1,csv:csv.replaceAll('old1','old2')});
    assert.equal(another.status,'csv_history_import_review');
    screen.invalidateCsvHistoryReview();
    assert.notEqual((await screen.acceptCsvHistoryImport({workspaceRevision:1,csv:csv.replaceAll('old1','old2'),fingerprint:another.approvalFingerprint,accepted:true})).status,'csv_history_import_committed');
    assert.equal(writes,1);
    console.log('M3E_REVIEWED_CSV_REFERENCE_IMPORT',JSON.stringify({actualScreen:true,rows:3,atomicConsent:true,duplicatesRefused:true,corruptionRefused:true,backupVerified:true,encryptedRestoreVerified:true,cancelRefused:true,noCoachingReceipts:true,coldReplay:true}));
});


test('explicit external CSV mapping imports reference history through actual screen without native evidence',async()=>{
    let w={revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[]},writes=0;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);writes++;return true;}};
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-15',
        clock:()=>({timebaseId:'external-csv',wallMs:Date.parse('2026-12-15T15:00Z'),elapsedMs:0}),newId:()=> 'external-test'});
    const external='Day,Session,Movement,Position,Weight,Repetitions,Effort,Ignored\r\n2026-12-10,001,External Curl,1,20,10,8,private note\r\n2026-12-10,001,External Curl,2,25,8,,other note\r\n';
    const mapping={namespace:'external-test',columns:{date:'Day',workout:'Session',exercise:'Movement',set:'Position',load:'Weight',reps:'Repetitions',rpe:'Effort'},
        defaults:{program:'Imported reference',kind:'working',status:'performed',unit:'kg'},
        exerciseLabels:[{source:'External Curl',target:'Curl reference'}]};
    let screen=reopen();await screen.read();
    const inspect=await screen.inspectCsvHistoryMapping({csv:external,exerciseColumn:'Movement'});
    assert.equal(inspect.status,'csv_history_mapping_ready');assert.equal(inspect.rowCount,2);
    assert.deepEqual(inspect.exerciseLabels,['External Curl']);assert.equal(inspect.mayWrite,false);
    assert.equal((await screen.reviewCsvHistoryImport({workspaceRevision:0,csv:external})).reason,'CSV_EXPORT_HEADER_REQUIRED');
    assert.equal((await screen.reviewCsvHistoryImport({workspaceRevision:0,csv:external,mapping:{...mapping,exerciseLabels:[]}})).reason,'CSV_MAPPING_EXERCISE_REVIEW_REQUIRED');
    const missing={...mapping,defaults:{...mapping.defaults}};delete missing.defaults.unit;
    assert.equal((await screen.reviewCsvHistoryImport({workspaceRevision:0,csv:external,mapping:missing})).reason,'CSV_MAPPING_EXPLICIT_DEFAULT_REQUIRED');
    assert.equal((await screen.inspectCsvHistoryMapping({csv:external.replace('Ignored','Weight')})).reason,'CSV_MAPPING_HEADER_AMBIGUOUS');
    const request={workspaceRevision:0,csv:external,mapping};
    let review=await screen.reviewCsvHistoryImport(request);
    assert.equal(review.status,'csv_history_import_review',JSON.stringify(review));
    assert.deepEqual(review.sample.map(r=>[r.workout,r.exercise,r.unit,r.rir,r.rirSource]),[
        ['external:external-test:001','Curl reference','kg',2,'external-rpe'],
        ['external:external-test:001','Curl reference','kg',null,null]]);
    const changed={...mapping,defaults:{...mapping.defaults,unit:'lb'}};
    assert.notEqual((await screen.acceptCsvHistoryImport({...request,mapping:changed,fingerprint:review.approvalFingerprint,accepted:true})).status,'csv_history_import_committed');
    assert.equal(writes,0);
    review=await screen.reviewCsvHistoryImport(request);
    await screen.inspectCsvHistoryMapping({csv:external,exerciseColumn:'Movement'});
    assert.notEqual((await screen.acceptCsvHistoryImport({...request,fingerprint:review.approvalFingerprint,accepted:true})).status,'csv_history_import_committed');
    assert.equal(writes,0);
    review=await screen.reviewCsvHistoryImport(request);
    assert.equal((await screen.acceptCsvHistoryImport({...request,fingerprint:review.approvalFingerprint,accepted:true})).status,'csv_history_import_committed');
    assert.equal(writes,1);assert.deepEqual(w.finishedWorkouts,[]);assert.deepEqual(w.coachingReceipts,[]);assert.deepEqual(w.history,[]);
    assert.ok(!JSON.stringify(w).includes('private note'));
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    assert.equal((await screen.readCsvHistoryImports({workspaceRevision:1})).total,2);
    assert.equal((await screen.reviewCsvHistoryImport({...request,workspaceRevision:1})).status,'csv_history_import_unchanged');
    assert.equal((await screen.reviewCsvHistoryImport({...request,workspaceRevision:1,mapping:changed})).reason,'CSV_IMPORTED_WORKOUT_CONFLICT');
    assert.equal(await verifyCsvHistoryImports(w),true);assert.equal(writes,1);
    console.log('M3E_EXTERNAL_CSV_MAPPING',JSON.stringify({actualScreen:true,explicitUnit:true,explicitLabels:true,rpeConverted:true,
        unknownEffortRetained:true,changedConsentRefused:true,inspectionInvalidates:true,ignoredNotesExcluded:true,coldReplay:true,noNativeEvidence:true}));
});

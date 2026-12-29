import test from 'node:test';
import assert from 'node:assert/strict';
import {createEncryptedWorkspaceBackup,verifyEncryptedWorkspaceBackup,reviewWorkspaceRestore,restoreWorkspaceBackup} from './workspace-backup.mjs';
import {reviewWorkspaceReplacement} from './workspace-write-rules.mjs';
import {fingerprint} from './plan-operations.mjs';
test('encrypted backup preview and restore bind exact source and safety bytes without exposing plaintext or reviving undo',async()=>{
    const password='local test passphrase 123';
    const before={revision:1,plans:[],history:[{id:'current actual'}],activeWorkout:null};
    const source={revision:20,plans:[],history:[{id:'private training history'}],activeWorkout:null,operationUndo:{commitId:'old'}};
    const exported=await createEncryptedWorkspaceBackup(source,password);
    assert.equal(exported.status,'encrypted_backup_ready');
    assert.ok(!exported.backup.includes('private training history'));
    assert.notEqual(exported.backup,(await createEncryptedWorkspaceBackup(source,password)).backup);
    assert.equal((await createEncryptedWorkspaceBackup(source,'short')).reason,'BACKUP_PASSPHRASE_REQUIRED');
    assert.equal((await reviewWorkspaceRestore(before,exported.backup,'incorrect passphrase')).reason,'BACKUP_DECRYPTION_OR_INTEGRITY_FAILED');
    const broken=JSON.parse(exported.backup);broken.ciphertext=(broken.ciphertext[0]==='A'?'B':'A')+broken.ciphertext.slice(1);
    assert.equal((await reviewWorkspaceRestore(before,JSON.stringify(broken),password)).reason,'BACKUP_DECRYPTION_OR_INTEGRITY_FAILED');
    const review=await reviewWorkspaceRestore(before,exported.backup,password);
    assert.equal(review.status,'workspace_restore_review');
    assert.equal(review.proposal.before.revision,1);assert.equal(review.proposal.after.revision,20);
    let stored=structuredClone(before);
    const store={async read(){return structuredClone(stored);},async compareAndSwapRestore(expected,next){
        if(expected.revision!==stored.revision||expected.fingerprint!==await fingerprint(stored))return false;
        stored=structuredClone(next);return true;}};
    const args={backup:exported.backup,password,review,approval:{accepted:true,fingerprint:review.approvalFingerprint},safetyPassword:password};
    assert.equal((await restoreWorkspaceBackup(store,args)).reason,'CURRENT_SAFETY_BACKUP_REQUIRED');
    const safety=await createEncryptedWorkspaceBackup(before,password);
    const changed=structuredClone(review);changed.proposal.after.revision++;
    assert.equal((await restoreWorkspaceBackup(store,{...args,review:changed,safetyBackup:safety.backup})).reason,'EXACT_RESTORE_APPROVAL_REQUIRED');
    const result=await restoreWorkspaceBackup(store,{...args,safetyBackup:safety.backup});
    assert.equal(result.status,'workspace_restored',JSON.stringify(result));
    assert.equal(result.notifyNewPR,false);
    assert.deepEqual(stored,{revision:21,plans:[],history:source.history,activeWorkout:null});
    assert.equal((await restoreWorkspaceBackup(store,{...args,safetyBackup:safety.backup})).reason,'EXACT_RESTORE_APPROVAL_REQUIRED');
    assert.equal((await createEncryptedWorkspaceBackup({...before,activeWorkout:{}},password)).reason,'ACTIVE_WORKOUT_BACKUP_REVIEW_REQUIRED');
    assert.equal((await createEncryptedWorkspaceBackup({...before,finishedWorkouts:[{workoutId:'corrupt'}]},password)).reason,'BACKUP_HISTORY_REVIEW_REQUIRED');
});


test('encrypted backup preserves injury journal lineage and rejects corrupt history',async()=>{
    const password='local test passphrase 456',before={revision:0,plans:[]};
    const report={region:'elbow',side:'left',level:'sore',impact:'reduce',note:'private athlete report'};
    const first={id:'e1',injuryId:'injury',previousEventId:null,at:100,action:'report',report};
    const resolved={id:'e2',injuryId:'injury',previousEventId:'e1',at:200,action:'resolve',report:null};
    const current={revision:2,plans:[],injuryEvents:[first,resolved]};
    const encrypted=await createEncryptedWorkspaceBackup(current,password);
    assert.equal(encrypted.status,'encrypted_backup_ready');assert.equal(encrypted.summary.injuryReports,1);
    assert.equal(encrypted.summary.activeInjuries,0);assert.ok(!encrypted.backup.includes(report.note));
    assert.equal((await createEncryptedWorkspaceBackup({...current,injuryEvents:[resolved]},password)).reason,'INVALID_INJURY_HISTORY');
    assert.equal((await reviewWorkspaceRestore({...before,injuryEvents:[resolved]},encrypted.backup,password)).reason,'INVALID_CURRENT_INJURY_HISTORY');
    const review=await reviewWorkspaceRestore(before,encrypted.backup,password);
    assert.equal(review.status,'workspace_restore_review');assert.equal(review.proposal.after.injuryReports,1);
    let saved=before;
    const store={async read(){return structuredClone(saved);},async compareAndSwapRestore(expected,next){
        if(expected.revision!==saved.revision||expected.fingerprint!==await fingerprint(saved))return false;
        saved=structuredClone(next);return true;}};
    const safety=await createEncryptedWorkspaceBackup(before,password);
    const r=await restoreWorkspaceBackup(store,{backup:encrypted.backup,password,review,
        approval:{accepted:true,fingerprint:review.approvalFingerprint},safetyBackup:safety.backup,safetyPassword:password});
    assert.equal(r.status,'workspace_restored');assert.deepEqual(saved.injuryEvents,current.injuryEvents);
});


test('encrypted backup preserves verified original legacy injury records and refuses archive tampering',async()=>{
    const {reviewLegacyInjuryImport,applyLegacyInjuryImport}=await import('./legacy-injury-import.mjs');
    const before={revision:0,plans:[]},password='legacy injury test passphrase';
    const request={operationId:'import',expectedWorkspaceRevision:0,rows:[{id:'old',region:'elbow',part:'biceps',at:100,
        level:'sharp',impact:'reduce',side:'right',note:'Original private note',adjustments:[{action:'skip',at:200}]}]};
    const review=await reviewLegacyInjuryImport(before,request);
    assert.equal(review.status,'legacy_injury_import_review');
    const r=await applyLegacyInjuryImport(before,{request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
    assert.equal(r.status,'legacy_injury_import_ready');
    const exported=await createEncryptedWorkspaceBackup(r.workspace,password);
    assert.equal(exported.status,'encrypted_backup_ready');assert.equal(exported.summary.legacyInjuryImports,1);
    assert.ok(!exported.backup.includes('Original private note'));
    const bad=structuredClone(r.workspace);bad.legacyInjuryImports[0].source[0].note='tampered';
    assert.equal((await createEncryptedWorkspaceBackup(bad,password)).reason,'INVALID_LEGACY_INJURY_IMPORT_HISTORY');
    assert.equal((await reviewWorkspaceRestore(bad,exported.backup,password)).reason,'INVALID_CURRENT_LEGACY_INJURY_IMPORT_HISTORY');
    const restore=await reviewWorkspaceRestore(before,exported.backup,password);
    assert.equal(restore.status,'workspace_restore_review');assert.equal(restore.proposal.after.legacyInjuryImports,1);
});

test('fresh-device adoption preserves destination authority and source actuals, on a device already in use too',async()=>{
    const {createFreshAuthorityGenesis,verifyBrowserEngineAuthority}=await import('./browser-engine-authority.mjs');
    const password='fresh device backup passphrase';
    const local=await createFreshAuthorityGenesis('local-device'),foreign=await createFreshAuthorityGenesis('foreign-device');
    const source={...foreign,revision:3,history:[{id:'source-actual'}],operationUndo:{commitId:'stale'}};
    const encrypted=await createEncryptedWorkspaceBackup(source,password);
    assert.equal(encrypted.status,'encrypted_backup_ready');
    const used=await reviewWorkspaceRestore({...local,revision:1,history:[{id:'local-actual'}]},encrypted.backup,password);
    assert.equal(used.status,'workspace_restore_review');
    // What this device would lose is counted for the review.
    assert.equal(used.proposal.replacementCoverage.find(r=>r.key==='history').currentNotIdentical,1);
    const review=await reviewWorkspaceRestore(local,encrypted.backup,password);
    assert.equal(review.status,'workspace_restore_review');
    assert.deepEqual(review.proposal.freshDeviceAdoption.destinationAuthority,local.engineAuthority);
    assert.deepEqual(review.proposal.freshDeviceAdoption.sourceAuthority,foreign.engineAuthority);
    const safety=await createEncryptedWorkspaceBackup(local,password);
    let current=structuredClone(local);
    const store={async read(){return structuredClone(current);},async compareAndSwapRestore(expected,next){
        if(expected.revision!==current.revision||expected.fingerprint!==await fingerprint(current))return false;
        current=structuredClone(next);return true;
    }};
    const args={backup:encrypted.backup,password,review,approval:{accepted:true,fingerprint:review.approvalFingerprint},
        safetyBackup:safety.backup,safetyPassword:password};
    const bad={...args,approval:{accepted:true,fingerprint:'wrong'}};
    assert.equal((await restoreWorkspaceBackup(store,bad)).reason,'EXACT_RESTORE_APPROVAL_REQUIRED');
    assert.deepEqual(current,local);
    const result=await restoreWorkspaceBackup(store,args);
    assert.equal(result.status,'workspace_restored');
    assert.equal(result.notifyNewPR,false);
    assert.deepEqual(current.engineAuthority,local.engineAuthority);
    assert.deepEqual(current.history,source.history);
    assert.equal(current.operationUndo,undefined);
    assert.equal(current.revision,4);
    assert.equal(await verifyBrowserEngineAuthority(current),true);
    assert.equal(current.freshBackupAdoption.sourceFingerprint,await fingerprint(source));
    // The same file again, and then this device's own safety copy from before.
    for(const [backup,left] of [[encrypted.backup,source.history],[safety.backup,local.history]]){
        const again=await reviewWorkspaceRestore(current,backup,password);
        assert.equal(again.status,'workspace_restore_review',again.reason);
        const copy=await createEncryptedWorkspaceBackup(current,password),adopted=structuredClone(current);
        const done=await restoreWorkspaceBackup({...store,async compareAndSwapRestore(expected,next){
            await reviewWorkspaceReplacement(current,next,true);
            await assert.rejects(reviewWorkspaceReplacement(current,{...next,engineAuthority:foreign.engineAuthority},true));
            return store.compareAndSwapRestore(expected,next);
        }},{backup,password,review:again,approval:{accepted:true,fingerprint:again.approvalFingerprint},safetyBackup:copy.backup,safetyPassword:password});
        assert.equal(done.status,'workspace_restored',done.reason);
        assert.deepEqual(current.history,left);
        assert.deepEqual(current.engineAuthority,local.engineAuthority);
        assert.equal(await verifyBrowserEngineAuthority(current),true);
        if(backup===safety.backup)current=adopted;
    }
    assert.equal((await createEncryptedWorkspaceBackup(current,password)).status,'encrypted_backup_ready');
    const damaged=structuredClone(current);
    damaged.freshBackupAdoption.sourceFingerprint='0'.repeat(64);
    assert.equal(await verifyBrowserEngineAuthority(damaged),false);
    assert.equal((await createEncryptedWorkspaceBackup(damaged,password)).reason,'INVALID_ENGINE_AUTHORITY_RECEIPT');
});


test('standalone encrypted backup verification reveals coverage only, never restore authorization or raw records',async()=>{
    const password='standalone local backup passphrase';
    const {createFreshAuthorityGenesis}=await import('./browser-engine-authority.mjs');
    const source={...await createFreshAuthorityGenesis('source-standalone'),revision:3,history:[{id:'private-source-actual'}]};
    const destination={...await createFreshAuthorityGenesis('destination-standalone'),revision:2,history:[{id:'private-destination-actual'}]};
    const before=structuredClone(source),local=structuredClone(destination);
    const exported=await createEncryptedWorkspaceBackup(source,password);
    assert.equal(exported.status,'encrypted_backup_ready');
    const result=await verifyEncryptedWorkspaceBackup(exported.backup,password);
    assert.deepEqual(result,{status:'encrypted_backup_verified',summary:exported.summary,unmatchedReceipts:exported.unmatchedReceipts});
    assert.equal(result.summary.otherStoredHistoryRecords,1);
    assert.equal(result.summary.finishedWorkouts,0);
    assert.equal(result.summary.savedFreestyleRoutines,0);
    assert.equal(result.summary.originalArchivePresent,false);
    assert.equal(Object.hasOwn(result.summary,'originalHistoryRecords'),false);
    assert.ok(!JSON.stringify(result).includes('private-source-actual')&&!JSON.stringify(result).includes('source-standalone'));
    assert.deepEqual(await verifyEncryptedWorkspaceBackup(exported.backup,'incorrect passphrase'),{status:'backup_unresolved',reason:'BACKUP_DECRYPTION_OR_INTEGRITY_FAILED'});
    const tampered=JSON.parse(exported.backup);tampered.ciphertext=(tampered.ciphertext[0]==='A'?'B':'A')+tampered.ciphertext.slice(1);
    assert.deepEqual(await verifyEncryptedWorkspaceBackup(JSON.stringify(tampered),password),{status:'backup_unresolved',reason:'BACKUP_DECRYPTION_OR_INTEGRITY_FAILED'});
    assert.equal((await verifyEncryptedWorkspaceBackup('not an encrypted file',password)).status,'backup_unresolved');
    assert.deepEqual(source,before);assert.deepEqual(destination,local);
    console.log('M3E_BACKUP_FILE_VERIFICATION_SOURCE',JSON.stringify({actual:true,exactSummary:true,privateRecordsWithheld:true,wrongPasswordRefused:true,tamperRefused:true,authorityIndependent:true,immutable:true}));
});


test('restore review discloses exact replacement impact even at equal counts and preserves duplicate reference multiplicity',async()=>{
    const password='exact replacement impact passphrase';
    const current={revision:4,plans:[],history:[{id:'private-shared',load:25},{id:'private-shared',load:25},{id:'private-edited',load:30},{id:'private-current',load:40}]};
    const incoming={revision:5,plans:[],history:[{load:25,id:'private-shared'},{id:'private-edited',load:35},{id:'private-backup',load:40},{id:'private-backup',load:40}]};
    const original=structuredClone(current),source=structuredClone(incoming);
    const backup=await createEncryptedWorkspaceBackup(incoming,password);
    assert.equal(backup.status,'encrypted_backup_ready');
    const review=await reviewWorkspaceRestore(current,backup.backup,password);
    assert.equal(review.status,'workspace_restore_review');
    const impact=review.proposal.replacementCoverage;
    assert.equal(impact.length,9);
    assert.deepEqual(impact.find(r=>r.key==='history'),{key:'history',current:4,replacement:4,identical:1,currentNotIdentical:3,replacementNotIdentical:3});
    assert.ok(impact.filter(r=>r.key!=='history').every(r=>r.current===0&&r.replacement===0&&r.identical===0&&r.currentNotIdentical===0&&r.replacementNotIdentical===0));
    assert.ok(!JSON.stringify(impact).includes('private-'));
    const safety=await createEncryptedWorkspaceBackup(current,password);
    let writes=0;const store={async read(){return structuredClone(current);},async compareAndSwapRestore(){writes++;return false;}};
    const changed=structuredClone(review);changed.proposal.replacementCoverage.find(r=>r.key==='history').currentNotIdentical=0;
    const refusal=await restoreWorkspaceBackup(store,{backup:backup.backup,password,review:changed,approval:{accepted:true,fingerprint:review.approvalFingerprint},safetyBackup:safety.backup,safetyPassword:password});
    assert.equal(refusal.reason,'EXACT_RESTORE_APPROVAL_REQUIRED');assert.equal(writes,0);
    assert.deepEqual(current,original);assert.deepEqual(incoming,source);
    console.log('M3E_RESTORE_REPLACEMENT_COVERAGE_SOURCE',JSON.stringify({exactCounts:true,equalCountDifferences:true,canonicalOrder:true,duplicateMultiplicity:true,privacy:true,tamperedReviewRefused:true,immutable:true}));
});


test('backup integrity requires valid saved note state and structured athlete feedback lineage',async()=>{
    const password='verified workout metadata passphrase';
    const {applyTrainingNote}=await import('./training-notes.mjs');
    const original={revision:0,plans:[]};
    const note=await applyTrainingNote(original,{operationId:'note-op',noteId:'note',action:'save',expectedWorkspaceRevision:0,expectedNoteRevision:0,scope:{kind:'exercise',exerciseId:'barbell_bench'},text:'Private technique reminder',pinned:true,at:100});
    assert.equal(note.status,'training_note_ready');
    const valid=note.workspace,copy=structuredClone(valid);
    const backup=await createEncryptedWorkspaceBackup(valid,password);
    assert.equal(backup.status,'encrypted_backup_ready');
    assert.equal(backup.summary.notes,1);assert.equal(backup.summary.exerciseFeedbackRecords,0);
    assert.ok(!backup.backup.includes('Private technique reminder'));
    const malformed=structuredClone(valid);malformed.trainingNotes[0].scope={kind:'session',workoutId:'unknown'};
    assert.equal((await createEncryptedWorkspaceBackup(malformed,password)).reason,'INVALID_BACKUP_TRAINING_NOTES');
    assert.equal((await reviewWorkspaceRestore(malformed,backup.backup,password)).reason,'INVALID_CURRENT_TRAINING_NOTES');
    const brokenJournal={...valid,trainingNoteJournal:[...valid.trainingNoteJournal,...valid.trainingNoteJournal]};
    assert.equal((await createEncryptedWorkspaceBackup(brokenJournal,password)).reason,'INVALID_BACKUP_TRAINING_NOTES');
    const brokenFeedback={...valid,exerciseFeedbackEvents:[{id:'feedback',workoutId:'fixture-workout',slotId:'fixture-slot',at:200,previousEventId:'missing',feedback:{stimulus:'high'}}]};
    assert.equal((await createEncryptedWorkspaceBackup(brokenFeedback,password)).reason,'INVALID_BACKUP_EXERCISE_FEEDBACK');
    assert.equal((await reviewWorkspaceRestore(brokenFeedback,backup.backup,password)).reason,'INVALID_CURRENT_EXERCISE_FEEDBACK');
    const invalidValues={...brokenFeedback,exerciseFeedbackEvents:[{...brokenFeedback.exerciseFeedbackEvents[0],previousEventId:null,feedback:{stimulus:'invented'}}]};
    assert.equal((await createEncryptedWorkspaceBackup(invalidValues,password)).reason,'INVALID_BACKUP_EXERCISE_FEEDBACK');
    assert.deepEqual(valid,copy);assert.deepEqual(original,{revision:0,plans:[]});
    console.log('M3E_BACKUP_METADATA_INTEGRITY',JSON.stringify({validNote:true,privateTextWithheld:true,invalidNoteRefused:true,duplicateJournalRefused:true,brokenFeedbackRefused:true,invalidFeedbackRefused:true,currentRefused:true,immutable:true}));
});

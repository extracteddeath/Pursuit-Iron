import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {authenticateCandidate,reviewAppUpdate,prepareAppUpdate,verifyPreparedUpdate} from './update-safety.mjs';
const pair=generateKeyPairSync('ed25519'),pinnedKey=pair.publicKey.export({type:'spki',format:'der'});
const origin='http://127.0.0.1:4173',sourceCommit='a'.repeat(40),password='synthetic local rehearsal passphrase';
const context={origin,channel:'stable',current:{sequence:1,releaseId:'stable-1-'+'b'.repeat(40),workspaceSchema:1}};
const asset={sha256:'c'.repeat(64),bytes:2};
const manifest={schema:1,kind:'isolated-rehearsal',publishAllowed:false,origin,channel:'stable',sequence:2,sourceCommit,
    releaseId:'stable-2-'+sourceCommit,workspaceSchema:1,readableWorkspaceSchemas:[1],
    files:{'index.html':asset,'sw.js':asset,'candidate-bootstrap.mjs':asset}};
const signed=(m=manifest)=>{const payload=JSON.stringify(m);return {payload,signature:sign(null,Buffer.from(payload),pair.privateKey).toString('base64')};};
test('signed update channel, origin, version, schema and signature are exact',async()=>{
    const auth=(envelope,ctx=context)=>authenticateCandidate(envelope,pinnedKey,ctx);
    assert.equal((await auth(signed())).status,'candidate_authenticated');
    assert.equal((await auth(signed({...manifest,channel:'experimental',releaseId:'experimental-2-'+sourceCommit}))).reason,'RELEASE_SCOPE_MISMATCH');
    assert.equal((await auth(signed({...manifest,origin:'http://localhost:4173'}))).reason,'RELEASE_SCOPE_MISMATCH');
    assert.equal((await auth(signed({...manifest,sequence:1,releaseId:'stable-1-'+sourceCommit}))).reason,'UPDATE_NOT_NEWER');
    assert.equal((await auth(signed({...manifest,workspaceSchema:2}))).reason,'UPDATE_REQUIRES_SEPARATE_SCHEMA_MIGRATION');
    const tampered=signed();tampered.payload=tampered.payload.replace('stable-2','stable-9');
    assert.equal((await auth(tampered)).reason,'RELEASE_SIGNATURE_INVALID');
    const experimental=signed({...manifest,channel:'experimental',releaseId:'experimental-2-'+sourceCommit});
    assert.equal((await auth(experimental,{...context,channel:'experimental'})).status,'candidate_authenticated');
});
test('one approval prepares exact encrypted safety backup, no writes to training, cold replay and stale refusal',async()=>{
    let workspace={revision:1,plans:[],history:[{id:'synthetic training record'}],activeWorkout:null},record=null;
    const store={read:async()=>structuredClone(workspace)};
    const journal={create:async r=>{if(record)return false;record=structuredClone(r);return true;},read:async()=>structuredClone(record)};
    const args={store,journal,envelope:signed(),pinnedKey,context,password};
    const before=structuredClone(workspace);
    const review=await reviewAppUpdate(args);assert.equal(review.status,'app_update_review');
    const approval={accepted:true,fingerprint:review.approvalFingerprint};
    assert.equal((await prepareAppUpdate({...args,review,approval:{...approval,accepted:false}})).reason,'EXACT_UPDATE_APPROVAL_REQUIRED');
    assert.equal((await prepareAppUpdate({...args,review,approval:{...approval,fingerprint:'forged'}})).reason,'EXACT_UPDATE_APPROVAL_REQUIRED');
    workspace.activeWorkout={};assert.equal((await reviewAppUpdate(args)).reason,'FINISH_WORKOUT_BEFORE_UPDATE');
    workspace=structuredClone(before);workspace.revision++;
    assert.equal((await prepareAppUpdate({...args,review,approval})).reason,'UPDATE_REVIEW_STALE');
    workspace=structuredClone(before);
    assert.equal((await prepareAppUpdate({...args,review,approval,password:'short'})).reason,'BACKUP_PASSPHRASE_REQUIRED');
    const prepared=await prepareAppUpdate({...args,review,approval});assert.equal(prepared.status,'app_update_prepared',JSON.stringify(prepared));
    assert.equal(prepared.mayActivate,false);assert.ok(!record.encryptedBackup.includes('synthetic training record'));
    assert.deepEqual(workspace,before);record=JSON.parse(JSON.stringify(record));
    assert.equal((await verifyPreparedUpdate(args)).status,'prepared_update_verified');
    const original=structuredClone(record);record.encryptedBackup+='x';
    assert.equal((await verifyPreparedUpdate(args)).reason,'UPDATE_JOURNAL_INVALID');record=original;
    workspace.history.push({id:'new record'});workspace.revision++;
    assert.equal((await verifyPreparedUpdate(args)).reason,'UPDATE_REVIEW_STALE');
    console.log('IRON_UPDATE_SAFETY',JSON.stringify({encryptedExactBackup:true,declineRefused:true,forgeryRefused:true,
        activeWorkoutRefused:true,staleRefused:true,coldReplay:true,tamperedBackupRefused:true,trainingUnchanged:true,activationLocked:true}));
});

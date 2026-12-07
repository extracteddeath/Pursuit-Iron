import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewCapturedLegacyMachineHistory} from './legacy-machine-history.mjs';
import {fingerprint} from './plan-operations.mjs';
import {captureLegacySettings,reviewLegacyGymStock} from './legacy-settings.mjs';
import {reviewCapturedLegacyGyms,commitCapturedLegacyGyms,verifyLegacyGymArchive} from './captured-gym-import.mjs';
import {reviewGymBinding,reviewGymRegistryUpdate,applyGymRegistryUpdate} from './gym-registry.mjs';
import {createEncryptedWorkspaceBackup,reviewWorkspaceRestore} from './workspace-backup.mjs';
test('source-bound gym migration preserves explicit stock, machine identities, default and limits atomically',async()=>{
    const old={id:'home',name:'Home',equipment:['barbell','smith','machine','dumbbell'],limitUnit:'lb',
        inventory:{dumbbell:[5,12.5,25]},limits:{machine:100},barWeights:{unit:'lb',barbell:35,smith:0},
        platePairs:{lb:{45:0,25:2,5:1}},machineVariants:{'machine-press':{defaultId:'A',legacyHistoryMachineId:'B',
            instances:[{id:'A',label:'A',active:true,loading:{increment:5}},{id:'B',label:'B',active:false}]}}};
    const source={v:13,gyms:[old],activeGymId:'home',history:[{id:'actual',gymId:'home',programId:'p',dayId:'d',date:100,unit:'lb',perf:{'machine-press':{sets:[
        {w:40,r:10,rir:2,rirReported:true,done:true,workingSetIndex:0},
        {w:25,r:12,done:true,machineInstanceId:'A',workingSetIndex:1,attachmentId:'none',loadingMode:'machine_stack'},
        {w:40,r:8,done:false,workingSetIndex:2},
        {w:40,r:9,done:true,machineInstanceId:'B',workingSetIndex:3}]}}},
        {id:'away',gymId:'other',date:200,unit:'lb',perf:{'machine-press':{sets:[{w:90,r:10,done:true}]}}},
        {id:'unknown',date:300,unit:'lb',perf:{'machine-press':{sets:[{w:95,r:10,done:true}]}}}]};
    let bytes=JSON.stringify(source),saved={revision:0,plans:[],history:structuredClone(source.history)};
    const storage={getItem:k=>k==='wpb:v1'?bytes:null},ownership={writable:()=>true,require(){}};
    const store={async read(){return structuredClone(saved);},async compareAndSwap(expected,next){
        if(expected.revision!==saved.revision||expected.fingerprint!==await fingerprint(saved)||next.revision!==saved.revision+1)return false;
        saved=structuredClone(next);return true;}};
    const capture=await captureLegacySettings(storage),stock=await reviewLegacyGymStock(capture);
    assert.equal(stock.status,'legacy_gym_stock_review');
    const gym={id:'home',label:'Home',active:true,equipment:old.equipment,stocks:[...stock.gyms[0].stocks,
        {id:'stack',label:'Machine stack',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:5}}],
        movements:[{exerciseId:'machine_press',defaultId:'A',legacyHistoryMachineId:'B',
            variants:['A','B'].map(id=>({id,label:id,active:id==='A',stockId:'stack',attachments:['none'],defaultAttachmentId:'none'}))}]};
    const q={operationId:'import-gyms',expectedWorkspaceRevision:0,defaultGymId:'home',gyms:[gym],
        mappings:[{gymId:'home',legacyExerciseId:'machine-press',exerciseId:'machine_press'}],
        resolutions:[{gymId:'home',kind:'limit',id:'machine',stockId:'stack',note:'Confirmed physical stack'}]};
    const bad=structuredClone(q);bad.gyms[0].stocks.find(s=>s.id==='bar:smith').inventory.barWeight=35;
    assert.equal((await reviewCapturedLegacyGyms(saved,storage,ownership,capture,bad)).reason,'EXPLICIT_LEGACY_STOCK_CHANGED');
    assert.equal((await reviewCapturedLegacyGyms(saved,storage,ownership,capture,{...q,resolutions:[]})).reason,'UNRESOLVED_LEGACY_STOCK_REVIEW');
    const review=await reviewCapturedLegacyGyms(saved,storage,ownership,capture,q);
    assert.equal(review.status,'captured_gym_import_review',JSON.stringify(review));
    const args={capture,request:q,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}};
    bytes=JSON.stringify({...source,history:[]});
    assert.equal((await commitCapturedLegacyGyms(store,storage,ownership,args)).reason,'LEGACY_SETTINGS_SOURCE_STALE');
    bytes=JSON.stringify(source);
    assert.equal((await commitCapturedLegacyGyms(store,storage,ownership,args)).status,'legacy_gym_import_ready');
    assert.equal(saved.revision,1);assert.deepEqual(saved.history,source.history);
    assert.deepEqual(saved.legacyGymImport.sourceGyms,source.gyms);assert.equal(await verifyLegacyGymArchive(saved),true);
    const bind=reviewGymBinding(saved,{slotId:'chest',exerciseId:'machine_press'});
    assert.equal(bind.binding.equipmentInstanceId,'A');assert.equal(bind.legacyHistoryMachineId,'B');
    assert.equal((await commitCapturedLegacyGyms(store,storage,ownership,args)).status,'legacy_gym_import_already_applied');
    const damaged=structuredClone(saved);damaged.legacyGymImport.sourceGyms[0].name='changed';
    assert.equal(await verifyLegacyGymArchive(damaged),false);assert.equal(bytes,JSON.stringify(source));
    assert.equal(saved.legacyGymImport.schemaVersion,2);
    assert.equal(saved.gymRegistryJournal[0].legacyArchiveFingerprint,saved.legacyGymImport.archiveFingerprint);
    const missing=structuredClone(saved);delete missing.legacyGymImport;
    assert.equal(await verifyLegacyGymArchive(missing),false);
    const altered=structuredClone(saved);altered.legacyGymImport.initialRegistry.gyms[0].movements[0].defaultId='B';
    const {archiveFingerprint:ignored,...forged}=altered.legacyGymImport;
    altered.legacyGymImport.archiveFingerprint=await fingerprint(forged);
    altered.gymRegistryJournal[0].legacyArchiveFingerprint=altered.legacyGymImport.archiveFingerprint;
    assert.equal(await verifyLegacyGymArchive(altered),false);
    const edited=structuredClone(saved.gymRegistry.gyms);edited[0].label='Renamed gym';
    const editRequest={operationId:'rename',expectedWorkspaceRevision:saved.revision,expectedRegistryRevision:1,defaultGymId:'home',gyms:edited};
    const editReview=await reviewGymRegistryUpdate(saved,editRequest);
    const edit=await applyGymRegistryUpdate(saved,{request:editRequest,review:editReview,approval:{accepted:true,fingerprint:editReview.approvalFingerprint}});
    assert.equal(edit.status,'gym_registry_update_ready',JSON.stringify(edit));
    assert.equal(await verifyLegacyGymArchive(edit.workspace),true);
    const scope={gymId:'home',exerciseId:'machine_press',legacyExerciseId:'machine-press',equipmentInstanceId:'B'};
    const projected=await reviewCapturedLegacyMachineHistory(saved,storage,ownership,capture,scope);
    assert.equal(projected.status,'legacy_machine_history_ready',JSON.stringify(projected));
    assert.deepEqual(projected.records.map(r=>[r.position,r.load,r.recordedMachineInstanceId,r.effectiveMachineInstanceId]),
        [[1,40,'__legacy_machine__','B'],[4,40,'B','B']]);
    assert.equal(projected.records[0].attachmentId,null);assert.equal(projected.records[0].loadingMode,null);
    assert.equal(projected.records[0].rir,2);assert.equal(projected.mayAuthorizeLoad,false);
    assert.equal(projected.unresolved[0].reason,'HISTORICAL_GYM_UNKNOWN');
    const machineA=await reviewCapturedLegacyMachineHistory(saved,storage,ownership,capture,{...scope,equipmentInstanceId:'A'});
    assert.deepEqual(machineA.records.map(r=>[r.position,r.load]),[[2,25]]);
    assert.equal(machineA.records[0].attachmentId,'none');
    const unassignGyms=structuredClone(saved.gymRegistry.gyms);unassignGyms[0].movements[0].legacyHistoryMachineId=null;
    const unassignRequest={...editRequest,operationId:'unassign',gyms:unassignGyms};
    const unassignReview=await reviewGymRegistryUpdate(saved,unassignRequest);
    const unassigned=await applyGymRegistryUpdate(saved,{request:unassignRequest,review:unassignReview,
        approval:{accepted:true,fingerprint:unassignReview.approvalFingerprint}});
    assert.equal(unassigned.status,'gym_registry_update_ready');
    const unassignedRows=await reviewCapturedLegacyMachineHistory(unassigned.workspace,storage,ownership,capture,{...scope,equipmentInstanceId:'__legacy_machine__'});
    assert.deepEqual(unassignedRows.records.map(r=>r.position),[1]);
    const stillB=await reviewCapturedLegacyMachineHistory(unassigned.workspace,storage,ownership,capture,scope);
    assert.deepEqual(stillB.records.map(r=>r.position),[4]);
    assert.deepEqual(unassigned.workspace.history,source.history);
    assert.equal((await reviewCapturedLegacyMachineHistory(saved,storage,ownership,capture,{...scope,exerciseId:'barbell_bench'})).reason,'EXPLICIT_LEGACY_MOVEMENT_MAPPING_REQUIRED');
    bytes=JSON.stringify({...source,history:[]});
    assert.equal((await reviewCapturedLegacyMachineHistory(saved,storage,ownership,capture,scope)).reason,'LEGACY_SETTINGS_SOURCE_STALE');
    bytes=JSON.stringify(source);
    const password='test gym archive passphrase';
    const backup=await createEncryptedWorkspaceBackup(saved,password);
    assert.equal(backup.status,'encrypted_backup_ready');assert.equal(backup.summary.legacyGymImported,true);
    assert.equal((await createEncryptedWorkspaceBackup(damaged,password)).reason,'INVALID_LEGACY_GYM_ARCHIVE');
    assert.equal((await createEncryptedWorkspaceBackup(missing,password)).reason,'INVALID_LEGACY_GYM_ARCHIVE');
    assert.equal((await reviewWorkspaceRestore({revision:0,plans:[]},backup.backup,password)).status,'workspace_restore_review');
});

test('missing bar mass review preserves saved unit and plate evidence through archive and encrypted restore',async()=>{
    const source={v:13,unit:'lb',activeGymId:'gym',gyms:[{id:'gym',name:'Gym',equipment:['barbell','smith'],
        barWeights:{unit:'lb',smith:20},platePairs:{lb:{5:2,25:1,45:0}}}],history:[]};
    const raw=JSON.stringify(source),storage={getItem:k=>k==='wpb:v1'?raw:null,setItem(){throw Error('Read only');}};
    const ownership={writable:()=>true,require(){}};
    let saved={revision:0,plans:[],history:[]};
    const store={read:async()=>structuredClone(saved),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==saved.revision||expected.fingerprint!==await fingerprint(saved))return false;
        saved=structuredClone(next);return true;
    }};
    const capture=await captureLegacySettings(storage),stock=await reviewLegacyGymStock(capture);
    const issue=stock.gyms[0].issues.find(i=>i.id==='barbell');
    assert.ok(issue.partialBar);
    // Synthetic confirmation for this fixture only, never an inferred default.
    const confirmed={id:'reviewed-bar',label:'Confirmed bar',inventory:{kind:'barbell',
        unit:issue.partialBar.unit,barWeight:35,platePairs:issue.partialBar.platePairs}};
    const request={operationId:'review-missing-bar',expectedWorkspaceRevision:0,defaultGymId:'gym',
        gyms:[{id:'gym',label:'Gym',active:true,equipment:source.gyms[0].equipment,
            stocks:[...stock.gyms[0].stocks,confirmed],movements:[]}],mappings:[],
        resolutions:[{gymId:'gym',kind:'bar',id:'barbell',stockId:confirmed.id,note:'Explicit fixture confirmation'}]};
    const wrong=structuredClone(request);wrong.gyms[0].stocks.at(-1).inventory.unit='kg';
    assert.equal((await reviewCapturedLegacyGyms(saved,storage,ownership,capture,wrong)).reason,'LEGACY_PARTIAL_BAR_STOCK_UNIT_CHANGED');
    const changed=structuredClone(request);changed.gyms[0].stocks.at(-1).inventory.platePairs[0].pairs=3;
    assert.equal((await reviewCapturedLegacyGyms(saved,storage,ownership,capture,changed)).reason,'LEGACY_PLATE_COUNTS_NOT_PRESERVED');
    const reviewed=await reviewCapturedLegacyGyms(saved,storage,ownership,capture,request);
    assert.equal(reviewed.status,'captured_gym_import_review',JSON.stringify(reviewed));
    const applied=await commitCapturedLegacyGyms(store,storage,ownership,{capture,request,review:reviewed,
        approval:{accepted:true,fingerprint:reviewed.approvalFingerprint}});
    assert.equal(applied.status,'legacy_gym_import_ready',JSON.stringify(applied));
    assert.equal(await verifyLegacyGymArchive(saved),true);
    assert.deepEqual(saved.legacyGymImport.sourceGyms,source.gyms);
    const password='fixture missing stock recovery passphrase';
    const backup=await createEncryptedWorkspaceBackup(saved,password);
    assert.equal(backup.status,'encrypted_backup_ready',JSON.stringify(backup));
    assert.equal((await reviewWorkspaceRestore({revision:0,plans:[]},backup.backup,password)).status,'workspace_restore_review');
    assert.equal(storage.getItem('wpb:v1'),raw);
    console.log('PARTIAL_BAR_STOCK_ENCRYPTED_REVIEW',JSON.stringify({unitPreserved:true,plateCountsPreserved:true,archiveVerified:true,restoreReviewed:true}));
});

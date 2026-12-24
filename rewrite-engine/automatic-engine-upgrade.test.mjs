// B1114 automatic engine upgrade: the recommended choices are made without a
// person, through the same exclusive transfer reviews the upgrade screen uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/engine-api.js';
import {automaticUpgradeLibrary as library} from './automatic-engine-upgrade-fixture.mjs';
import {reviewInitialLegacyTransfer,reviewInitialTransferProgramming,reviewInactiveLegacyProgramArchive,reviewLegacyLibraryInventory} from './legacy-app-source.mjs';
import {describeAutomaticRefusal} from './automatic-engine-upgrade.mjs';
import {reviewInitialTransferContinuity,reviewInitialTransferAssembly} from './legacy-library-stage.mjs';
import {reviewInitialTransferSettings} from './legacy-settings.mjs';
import {reviewInitialContinuousSource} from './legacy-continuous-transfer.mjs';
import {runAutomaticTransfer,automaticUpgradeAttempted,runAutomaticEngineUpgrade,rememberedUpgradeRefusal,AUTOMATIC_UPGRADE_KEY} from './automatic-engine-upgrade.mjs';

const memoryStorage=raw=>{const data=new Map([['wpb:v1',raw]]);
    return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>{if(k==='wpb:v1'||k==='wpb:live')throw Error('original source is read-only');data.set(k,v);},
        removeItem:k=>data.delete(k)};};
// The same calls openExclusiveTransferReview exposes, without IndexedDB.
function transferFor(storage,saved){
    const ownership={require(){},writable:()=>true},baseCatalog=EXERCISES;
    const run=(fn,request={})=>fn(storage,{...request,ownership,baseCatalog});
    return {status:'exclusive_transfer_review_ready',
        readInventory:()=>run(reviewInitialLegacyTransfer),
        readContinuousSource:q=>run(reviewInitialContinuousSource,q),
        readProgramming:q=>run(reviewInitialTransferProgramming,q),
        readContinuity:q=>run(reviewInitialTransferContinuity,q),
        readSettings:q=>run(reviewInitialTransferSettings,q),
        reviewAssembly:async q=>{
            const r=await run(reviewInitialTransferAssembly,q);
            return r.status==='initial_transfer_assembly_review'?{...r,activationSummary:{selectedPlanId:r.proposal.selectedPlanId}}:r;
        },
        saveAssembly:async x=>{saved.push(x);return {status:'initial_transfer_activated',mayActivate:false,reloadRequired:true};},
        close:async()=>{}};
}

test('automatic upgrade carries the active cycle and visible programs, archives a hidden quick workout',async()=>{
    const {blob,active,quick,other}=library();
    const storage=memoryStorage(JSON.stringify(blob)),saved=[];
    const inventory=await reviewInitialLegacyTransfer(storage,{ownership:{require(){},writable:()=>true}});
    assert.equal(inventory.status,'initial_transfer_inventory_ready',JSON.stringify(inventory));
    const q=inventory.sources.find(s=>s.id===quick.id);
    assert.equal(q.hiddenQuickWorkout,true);assert.equal(q.programArchiveReady,true);
    assert.ok(q.issues.includes('PROGRAM_ENGINE_OR_CONTINUOUS_MODE_REQUIRES_REVIEW'));
    const result=await runAutomaticTransfer(transferFor(storage,saved),{today:'2026-11-20',timeZone:'America/New_York',operationId:'auto-op'});
    assert.equal(result.status,'automatic_upgrade_activated',JSON.stringify(result));
    assert.equal(saved.length,1);
    const {request,review,approval,activate}=saved[0];
    assert.equal(approval.accepted,true);assert.equal(approval.fingerprint,review.approvalFingerprint);
    assert.equal(activate.accepted,true);
    const byId=Object.fromEntries(request.choices.map(c=>[c.sourceId,c.disposition]));
    assert.deepEqual(byId,{[active.id]:'migrate_suffix',[other.id]:'migrate_suffix',[quick.id]:'archive_inactive_program'});
    assert.equal(review.proposal.planCount,2,'the active cycle and the visible program become plans');
    assert.equal(review.proposal.archivedHistoryCount,blob.history.length,'every history record is kept');
    assert.equal(storage.getItem('wpb:v1'),JSON.stringify(blob),'original data is unchanged');
});

test('program archive refuses the pinned program and works only on inactive sources',async()=>{
    const {blob,active,quick}=library();
    const storage=memoryStorage(JSON.stringify(blob));
    const inv=await reviewLegacyLibraryInventory(storage,{ownership:{require(){},writable:()=>true}});
    const pinned=blob.pinnedId;
    assert.equal((await reviewInactiveLegacyProgramArchive(storage,inv.packet,pinned)).status,'legacy_app_source_unresolved');
    const ok=await reviewInactiveLegacyProgramArchive(storage,inv.packet,quick.id);
    assert.equal(ok.status,'inactive_program_archive_review');
    assert.equal(ok.evidence.hiddenQuickWorkout,true);assert.equal(ok.evidence.referenceOnly,true);
    assert.ok(active.blockIds.includes(pinned));
});

test('a refusal is remembered until a build changes the carry-over policy',async()=>{
    const {blob}=library();
    const storage=memoryStorage(JSON.stringify(blob));
    const refused=await runAutomaticEngineUpgrade({storage,openExclusiveTransferReview:async()=>({status:'exclusive_transfer_review_ready',
        readInventory:async()=>({status:'legacy_app_source_unresolved',reason:'FIXTURE_REFUSAL'}),close:async()=>{}}),baseCatalog:EXERCISES});
    assert.equal(refused.reason,'FIXTURE_REFUSAL');
    assert.equal(await automaticUpgradeAttempted(storage),true);
    const again=await runAutomaticEngineUpgrade({storage,openExclusiveTransferReview:async()=>{throw Error('must not reopen');},baseCatalog:EXERCISES});
    assert.equal(again.reason,'AUTOMATIC_UPGRADE_ALREADY_ATTEMPTED');
    // The original app shows the first refusal's reason, not the repeat.
    assert.deepEqual(again.detail,{reason:'FIXTURE_REFUSAL',detail:null});
    assert.deepEqual(rememberedUpgradeRefusal(storage),{reason:'FIXTURE_REFUSAL',detail:null});
    // A refusal remembered by an older carry-over policy gets one new attempt.
    const remembered=JSON.parse(storage.data.get(AUTOMATIC_UPGRADE_KEY));
    storage.data.set(AUTOMATIC_UPGRADE_KEY,JSON.stringify({...remembered,policy:undefined}));
    assert.equal(await automaticUpgradeAttempted(storage),false,'a pre-policy refusal is retried');
    storage.data.set(AUTOMATIC_UPGRADE_KEY,JSON.stringify(remembered));
    assert.equal(await automaticUpgradeAttempted(storage),true);
    // Logging training changes the original store on almost every start; that
    // alone must not re-run the whole review at startup (it stalled the app).
    storage.data.set('wpb:v1',JSON.stringify({...blob,savedAt:2000}));
    storage.data.set('wpb:live',JSON.stringify({set:1}));
    assert.equal(await automaticUpgradeAttempted(storage),true,'changed data alone does not retry at startup');
    // A busy lease is never remembered.
    storage.data.delete(AUTOMATIC_UPGRADE_KEY);
    const busy=await runAutomaticEngineUpgrade({storage,openExclusiveTransferReview:async()=>({status:'legacy_app_source_unresolved',reason:'APP_STORAGE_BUSY'}),baseCatalog:EXERCISES});
    assert.equal(busy.reason,'APP_STORAGE_BUSY');
    assert.equal(await automaticUpgradeAttempted(storage),false);
});

test('a refusal names each saved plan that stopped the upgrade',async()=>{
    const {describeAutomaticRefusal}=await import('./automatic-engine-upgrade.mjs');
    assert.deepEqual(describeAutomaticRefusal({status:'automatic_upgrade_refused',reason:'SOURCE_PROGRAMMING_UNRESOLVED',
        detail:[{kind:'cycle',name:'SekuFit Cycle',reason:'LEGACY_PAIR_CONTRACT_UNRESOLVED',detail:'LEGACY_SEQUENTIAL_PAIR_REQUIRES_SUPPORTED_ORDINARY_ROWS',week:9}]}),
        ['SekuFit Cycle: legacy pair contract unresolved (legacy sequential pair requires supported ordinary rows) in week 9']);
    assert.deepEqual(describeAutomaticRefusal({status:'automatic_upgrade_refused',reason:'AUTOMATIC_UPGRADE_ALREADY_ATTEMPTED',
        detail:{reason:'SOURCE_NEEDS_MANUAL_REVIEW',detail:[{kind:'program',name:'Power',issues:['PROGRAM_ENGINE_OR_CONTINUOUS_MODE_REQUIRES_REVIEW']}]}}),
        ['Power: program engine or continuous mode requires review']);
    assert.deepEqual(describeAutomaticRefusal({status:'automatic_upgrade_refused',reason:'APP_STORAGE_BUSY'}),['app storage busy']);
});

test('settings blockers are described in words, never as a blank line',()=>{
    const lines=describeAutomaticRefusal({status:'automatic_upgrade_refused',reason:'TRANSFER_SETTINGS_SOURCE_REPAIR_REQUIRED',
        detail:['LEGACY_RACK_SOURCE_REPAIR_REQUIRED','SOMETHING_NEW']});
    assert.match(lines[0],/^Gym: /);assert.equal(lines[1],'something new');
    const remembered=describeAutomaticRefusal({status:'automatic_upgrade_refused',reason:'AUTOMATIC_UPGRADE_ALREADY_ATTEMPTED',
        detail:{reason:'TRANSFER_SETTINGS_SOURCE_REPAIR_REQUIRED',detail:['LEGACY_PROFILE_SOURCE_REPAIR_REQUIRED']}});
    assert.match(remembered[0],/^Profile: /);
});

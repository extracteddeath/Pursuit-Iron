import test from 'node:test';
import assert from 'node:assert/strict';
import {generateNextProgramForShell,EXERCISES,STORE_VERSION} from '../modules/engine-api.js';
import {EXERCISES as canonical} from '../modules/next-engine/exercise-db.js';
import {config,ids} from '../verification/m265-generation-fixture.mjs';
import {reviewInitialLegacyTransfer,reviewInitialTransferProgramming} from './legacy-app-source.mjs';
import {reviewInitialTransferContinuity,reviewInitialTransferAssembly,verifyInitialTransferAssemblyReceipt} from './legacy-library-stage.mjs';
import {continuousPreset} from './continuous-policy.mjs';
import {reviewBrowserEngineHandoff,commitBrowserEngineHandoff,resolveBrowserEngineAuthority} from './browser-engine-authority.mjs';
import {resolveExactCatalogRevision} from './catalog-revision.mjs';
import {fingerprint} from './plan-operations.mjs';

test('exact pre-expansion Endless catalog remains eligible for explicit Guided authority',async()=>{
    const program=generateNextProgramForShell({legacyExercises:EXERCISES,seed:7010,
        config:{...config,goal:'hypertrophy',weeks:2,deload:true,endless:true,progressionStyle:'double',noSupersets:true,noBodyweight:true},
        makeId:ids('guided-authority-regression')}).program;
    const raw=JSON.stringify({v:STORE_VERSION,savedAt:1000,saved:[program],cycles:[],history:[],custom:[],drafts:{},pinnedId:program.id,unit:'lb'});
    const data=new Map([['wpb:v1',raw]]),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
    const ownership={require(){},writable:()=>true};
    const inventory=await reviewInitialLegacyTransfer(storage,{ownership});
    const intent={ownership,baseCatalog:EXERCISES,inventoryFingerprint:inventory.inventoryFingerprint,choices:[{
        kind:'program',sourceId:program.id,disposition:'migrate_continuous_rehearsal',acceptInactiveSourceArchive:true,
        currentWeekMode:'include_unstarted',engineRirResolution:'upper',includeWarmups:false,
        manualRirMode:'preserve_range',effortProfileMode:'reviewed_profile',techniqueMigrationMode:'reviewed_replacement',
        configuration:continuousPreset('guided',{volume:true,phase:true,exercises:true,deload:true}).configuration}]};
    const programming=await reviewInitialTransferProgramming(storage,intent);
    assert.equal(programming.status,'initial_transfer_programming_review',JSON.stringify(programming));
    const calendarRequest={...intent,programmingFingerprint:programming.reviewFingerprint,today:'2026-12-01',
        sourceCalendars:[{kind:'program',sourceId:program.id,mode:'flexible'}]};
    const calendar=await reviewInitialTransferContinuity(storage,calendarRequest);
    assert.equal(calendar.status,'initial_transfer_continuity_review',JSON.stringify(calendar));
    const assembly=await reviewInitialTransferAssembly(storage,{...calendarRequest,continuityFingerprint:calendar.reviewFingerprint,
        operationId:'guided-regression-assembly',settings:{gym:null,injuries:false,profile:null}});
    assert.equal(assembly.status,'initial_transfer_assembly_review',JSON.stringify({reason:assembly.reason,detail:assembly.detail}));
    // A preview is not an approved assembly. Match the exact receipt envelope
    // written by initializeReviewedTransfer in browser-workspace-store.mjs;
    // this focused authority test uses a disposable in-memory CAS, not IDB.
    const unapproved=await reviewBrowserEngineHandoff(assembly.workspace,storage,ownership,{operationId:'guided-regression-handoff'});
    assert.equal(unapproved.status,'engine_authority_unresolved');
    assert.equal(unapproved.detail,'EXACT_UNTRAINED_INITIAL_ASSEMBLY_REQUIRED');
    const fresh=await reviewInitialTransferAssembly(storage,{...calendarRequest,continuityFingerprint:calendar.reviewFingerprint,
        operationId:'guided-regression-assembly',settings:{gym:null,injuries:false,profile:null}});
    assert.equal(fresh.status,'initial_transfer_assembly_review');
    assert.equal(fresh.approvalFingerprint,assembly.approvalFingerprint);
    assert.equal(await fingerprint(fresh.workspace),fresh.proposal.workspaceFingerprint);
    assert.equal(await fingerprint(fresh.proposal),assembly.approvalFingerprint);
    let workspace=structuredClone({...fresh.workspace,initialTransferAssembly:{
        proposal:fresh.proposal,approvalFingerprint:assembly.approvalFingerprint}});
    assert.equal(await verifyInitialTransferAssemblyReceipt(workspace),true);
    const tampered=structuredClone(workspace);
    tampered.initialTransferAssembly.proposal.planCount++;
    assert.equal(await verifyInitialTransferAssemblyReceipt(tampered),false);
    assert.equal((await reviewBrowserEngineHandoff(tampered,storage,ownership,{operationId:'guided-regression-handoff'})).status,'engine_authority_unresolved');
    const source=workspace.legacyLibraryStage.batch.results.find(r=>r.continuousRehearsal);
    const expected=source.candidate.renewalConstraintReview.catalogFingerprint;
    assert.notEqual(expected,await fingerprint(canonical),'fixture exercises historical catalog, not current fingerprint');
    assert.ok(await resolveExactCatalogRevision(canonical,expected,fingerprint));
    const altered=structuredClone(canonical);altered[0].name+=' altered';
    assert.equal(await resolveExactCatalogRevision(altered,expected,fingerprint),null);
    const before=await fingerprint(workspace);
    const review=await reviewBrowserEngineHandoff(workspace,storage,ownership,{operationId:'guided-regression-handoff'});
    assert.equal(review.status,'engine_handoff_review',JSON.stringify(review));
    assert.equal(review.proposal.continuousCapability.catalogFingerprint,expected);
    assert.equal(review.proposal.continuousCapability.sources.length,1);
    assert.equal(await fingerprint(workspace),before);
    const store={read:async()=>structuredClone(workspace),compareAndSwap:async(q,next)=>{
        if(q.revision!==workspace.revision||q.fingerprint!==await fingerprint(workspace))return false;
        workspace=structuredClone(next);return true;}};
    const denied=await commitBrowserEngineHandoff(store,storage,ownership,{operationId:'guided-regression-handoff',review,approval:{accepted:false,fingerprint:review.approvalFingerprint}});
    assert.equal(denied.status,'engine_authority_unresolved');assert.equal(await fingerprint(workspace),before);
    const accepted=await commitBrowserEngineHandoff(store,storage,ownership,{operationId:'guided-regression-handoff',review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
    assert.equal(accepted.status,'engine_handoff_committed',JSON.stringify({reason:accepted.reason,detail:accepted.detail}));
    assert.equal((await resolveBrowserEngineAuthority(JSON.parse(JSON.stringify(workspace)),storage,ownership)).status,'rewrite_authority_ready');
    assert.equal(data.get('wpb:v1'),raw);
    console.log('M3E_GUIDED_HISTORICAL_CATALOG_AUTHORITY',JSON.stringify({exactCatalog:true,alteredRefused:true,explicitConsent:true,coldAuthority:true,rawUnchanged:true}));
});

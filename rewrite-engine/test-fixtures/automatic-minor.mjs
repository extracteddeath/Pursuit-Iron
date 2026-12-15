// Development-only actual acceptance runner.
import assert from 'node:assert/strict';
import {createHighVolumeOrdinaryPlan,highVolumeOrdinaryConstruction,completeHighVolumeOrdinaryWorkout} from '../high-volume-ordinary-fixture.mjs';
import {readCoachProposalLimits,reviewCoachProposalCandidate} from '../coach-proposal-limits.mjs';
import {createBrowserTrainingController} from '../browser-training-controller.mjs';
import {createTrainingScreenSession} from '../browser-training-screen.mjs';
import {reviewPlanOperation,applyPlanOperation,fingerprint,validateWorkspace} from '../plan-operations.mjs';
import {commitPlanReview,undoPlanCommit,readCoachingDecisionHistory,verifyCoachingDecisionLineage,commitAutomaticMinorCoachAdjustment} from '../plan-transactions.mjs';
import {continuousPreset} from '../continuous-policy.mjs';
import {applyProfileEvent} from '../training-profile.mjs';
import {fixtureSnapshot} from './fixture-support.mjs';
async function buildAutomaticMinorBoundary(){
    let w={revision:0,plans:[]},failCAS=false;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(failCAS||expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const {prefs,input}=highVolumeOrdinaryConstruction();
    // Both sources are one-week productive blocks so no effort-ramp reset
    // is permitted to masquerade as a dose-only automatic adjustment.
    input.phases[0].weeks=1;
    input.athleteDoseBounds=input.athleteDoseBounds.map(b=>({...b,min:Math.max(0,b.min-5000)}));
    const config=continuousPreset('auto_coach',{deload:false,phase:false}).configuration;
    const create={operation:'create_continuous',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'high',preferences:prefs,configuration:config,
        construction:{kind:'explicit',preferences:prefs,input},calendar:{},recordConstructionRecipe:true};
    const forgedCreate=structuredClone(create);forgedCreate.configuration={...config,proposalSize:'large',minorAutoEnabled:true};
    assert.equal((await reviewPlanOperation(w,forgedCreate)).reason,'SEPARATE_COACH_MINOR_AUTO_REVIEW_REQUIRED');
    const initial=await reviewPlanOperation(w,create);
    assert.equal(initial.status,'operation_review',JSON.stringify(initial).slice(0,2000));
    const created=await commitPlanReview(store,initial,{accepted:true,fingerprint:initial.approvalFingerprint},'minor-initial');
    assert.equal(created.status,'transaction_committed',JSON.stringify(created).slice(0,2000));
    const q=(operation,extra={})=>({operation,sourcePlanId:'high',expectedWorkspaceRevision:w.revision,
        expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',...extra});
    const auto=(id='minor-auto')=>({planId:'high',expectedWorkspaceRevision:w.revision,blockId:'minor-third',operationId:id,
        asOf:Date.parse('2026-12-14T15:00Z')});
    assert.equal((await commitAutomaticMinorCoachAdjustment(store,auto())).reason,'AUTOMATIC_MINOR_COACH_REVIEWED_CONSENT_REQUIRED');
    assert.equal((await reviewPlanOperation(w,q('configure_coach_minor_auto',{enabled:true}))).reason,'COACH_MINOR_AUTO_SCOPE_REVIEW_REQUIRED');
    const size=await reviewPlanOperation(w,q('configure_coach_proposal_size',{proposalSize:'large'}));
    assert.equal((await commitPlanReview(store,size,{accepted:true,fingerprint:size.approvalFingerprint},'minor-size')).status,'transaction_committed');
    const consent=await reviewPlanOperation(w,q('configure_coach_minor_auto',{enabled:true}));
    assert.equal(consent.status,'operation_review',JSON.stringify(consent).slice(0,2000));
    assert.equal((await commitPlanReview(store,consent,{accepted:false,fingerprint:consent.approvalFingerprint},'minor-consent')).reason,'INVALID_COMMIT_REQUEST');
    const forgedConsent=structuredClone(consent);forgedConsent.proposal.plan.continuous.proposalSize='small';
    forgedConsent.approvalFingerprint=await fingerprint(forgedConsent.proposal);
    assert.equal((await applyPlanOperation(w,forgedConsent,{accepted:true,fingerprint:forgedConsent.approvalFingerprint})).reason,'COACH_MINOR_AUTO_SETTINGS_CHANGED');
    assert.equal((await commitPlanReview(store,consent,{accepted:true,fingerprint:consent.approvalFingerprint},'minor-consent')).status,'transaction_committed');
    w=JSON.parse(JSON.stringify(w));
    assert.equal(w.plans[0].continuous.minorAutoEnabled,true);
    assert.equal(verifyCoachingDecisionLineage(w),true);
    assert.equal((await reviewPlanOperation(w,q('configure_coach_proposal_size',{proposalSize:null}))).reason,'DISABLE_COACH_MINOR_AUTO_BEFORE_CLEARING_SIZE');
    const changed=await reviewPlanOperation(w,q('configure_continuous',{configuration:continuousPreset('auto_coach',{deload:false,phase:false,exercises:false}).configuration}));
    assert.equal(changed.proposal.plan.continuous.minorAutoEnabled,true);
    assert.notEqual((await commitAutomaticMinorCoachAdjustment(store,auto())).status,'transaction_committed');
    const source=w.plans[0].weeks[0],hardMissSlots=source.sessions.flatMap(d=>d.exercises.filter(e=>e.prescription.role==='hypertrophy_isolation').map(e=>e.slotId));
    assert.ok(hardMissSlots.length>=12);
    for(let i=0;i<5;i++)w=await completeHighVolumeOrdinaryWorkout(w,i,async()=>{}, {hardMissSlots});
    const second=structuredClone(input);second.phases[0].id='minor-second';
    const next=await reviewPlanOperation(w,q('advance_continuous',{predecessorWeekId:w.plans[0].weeks.at(-1).id,
        construction:{kind:'explicit',preferences:prefs,input:second}}));
    assert.equal(next.status,'operation_review',JSON.stringify(next).slice(0,2000));
    assert.equal((await commitPlanReview(store,next,{accepted:true,fingerprint:next.approvalFingerprint},'minor-second')).status,'transaction_committed');
    for(let i=5;i<10;i++)w=await completeHighVolumeOrdinaryWorkout(w,i,async()=>{}, {hardMissSlots});
    return w;
}
// Reuse only the deterministic, actual ten-workout source within this
// Node process. No disk cache, no cross-commit state and no cached result
// of commit/Undo or a test. Each consumer gets an independent deep clone.
let boundaryPromise;
async function automaticMinorBoundary(){
    const reused=boundaryPromise!==undefined,started=performance.now();
    if(!boundaryPromise)boundaryPromise=buildAutomaticMinorBoundary().then(w=>JSON.stringify(w));
    const bytes=await boundaryPromise;
    const w=JSON.parse(bytes);
    console.log('M3E_FIXTURE_SOURCE_TIMING',JSON.stringify({scenario:'automatic_minor',reused,ms:Math.round(performance.now()-started),workouts:w.finishedWorkouts.length}));
    return w;
}
export async function runAutomaticMinorCoachJourney({stopAt}={}){
    let w=await automaticMinorBoundary(),failCAS=false;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(failCAS||expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const q=(operation,extra={})=>({operation,sourcePlanId:'high',expectedWorkspaceRevision:w.revision,
        expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',...extra});
    const auto=(id='minor-auto')=>({planId:'high',expectedWorkspaceRevision:w.revision,blockId:'minor-third',operationId:id,
        asOf:Date.parse('2026-12-14T15:00Z')});
    const sourceWeeks=structuredClone(w.plans[0].weeks),receipts=structuredClone(w.coachingReceipts);
    const before=structuredClone(w),request=auto();
    if(stopAt==='completed_boundary')return fixtureSnapshot({workspace:w,today:'2026-12-14',scenario:'automatic_minor',stage:stopAt,serial:10,gymId:'g',
        variantPrefix:'',equipment:['barbell','rack','bench','dumbbell','cable','machine','leg_press'],
        inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5}});
    if(stopAt!==undefined)throw Error('Unknown automatic minor fixture stage');
    // Data without the actual approval journal can never authorize auto.
    w.operationJournal=w.operationJournal.filter(x=>x.id!=='minor-consent');
    assert.equal((await commitAutomaticMinorCoachAdjustment(store,auto())).reason,'AUTOMATIC_MINOR_COACH_REVIEWED_CONSENT_REQUIRED');
    w=structuredClone(before);
    w.coachingReceipts[0].sets[0].reps++;
    const corruptEvidence=structuredClone(w);
    assert.notEqual((await commitAutomaticMinorCoachAdjustment(store,auto())).status,'transaction_committed');
    assert.deepEqual(w,corruptEvidence);
    w=structuredClone(before);
    failCAS=true;
    assert.equal((await commitAutomaticMinorCoachAdjustment(store,request)).reason,'CONCURRENT_WORKSPACE_CHANGE');
    assert.deepEqual(w,before);
    failCAS=false;
    const result=await commitAutomaticMinorCoachAdjustment(store,request);
    assert.equal(result.status,'transaction_committed',JSON.stringify(result).slice(0,12000));
    const journal=w.operationJournal.at(-1),nextWeek=w.plans[0].weeks.at(-1);
    assert.equal(journal.decision.automaticMinorAdjustment.consentOperationId,'minor-consent');
    assert.equal(nextWeek.audit.workingSets,108);
    assert.equal((await commitAutomaticMinorCoachAdjustment(store,request)).status,'transaction_already_applied');
    assert.equal(verifyCoachingDecisionLineage(w),true);
    assert.deepEqual(w.plans[0].weeks.slice(0,2),sourceWeeks);assert.deepEqual(w.coachingReceipts,receipts);
    const tampered=structuredClone(w);tampered.operationJournal.at(-1).decision.automaticMinorAdjustment.consentOperationId='forged';
    assert.equal(verifyCoachingDecisionLineage(tampered),false);
    const committedSnapshot=structuredClone(w);
    const firstIssued=await completeHighVolumeOrdinaryWorkout(JSON.parse(JSON.stringify(w)),10,async()=>{}, {verifyAutomaticReduction:true});
    const badJournal=structuredClone(firstIssued);
    badJournal.operationJournal.at(-1).decision.automaticMinorAdjustment.consentOperationId='forged';
    const refusedJournal=await completeHighVolumeOrdinaryWorkout(badJournal,11,async()=>{}, {expectedStartRefusal:true});
    assert.equal(refusedJournal.reason,'LOAD_REVIEW_REQUIRED');
    const badReceipt=structuredClone(firstIssued);
    badReceipt.coachingReceipts[0].sets[0].reps++;
    const refusedReceipt=await completeHighVolumeOrdinaryWorkout(badReceipt,11,async()=>{}, {expectedStartRefusal:true});
    assert.equal(refusedReceipt.reason,'LOAD_REVIEW_REQUIRED');
    let executed=JSON.parse(JSON.stringify(w));
    for(let i=10;i<15;i++){
        const day=nextWeek.sessions[i-10];
        executed=await completeHighVolumeOrdinaryWorkout(executed,i,async()=>{},
            {expectedSets:day.exercises.reduce((n,e)=>n+e.sets,0),verifyAutomaticReduction:true});
    }
    assert.equal(executed.plans[0].weeks.at(-1).status,'completed');
    assert.equal(executed.coachingReceipts.filter(r=>r.weekId===nextWeek.id).reduce((n,r)=>n+r.sets.length,0),108);
    assert.deepEqual(w,committedSnapshot);
    w=JSON.parse(JSON.stringify(w));
    const undo=await undoPlanCommit(store,{operationId:'minor-auto',undoId:'undo-minor-auto',accepted:true,expectedWorkspaceRevision:w.revision});
    assert.equal(undo.status,'transaction_undone');
    assert.deepEqual(w.plans[0].weeks,sourceWeeks);assert.deepEqual(w.coachingReceipts,receipts);
    assert.equal((await commitAutomaticMinorCoachAdjustment(store,auto('minor-repeat'))).reason,'AUTOMATIC_MINOR_COACH_BOUNDARY_ALREADY_DECIDED');
    console.log('M3E_AUTOMATIC_MINOR_COACH_COMMITTED',JSON.stringify({actualWorkouts:10,sourceSets:120,newSets:108,consentPersisted:true,coldReplay:true,forgeryRefused:true,undo:true,subsequentWorkouts:5,subsequentActualSets:108,noReapply:true,strictlyLowerStock:true,corruptSourceRefused:true,casConflictRefused:true}));
    // Separate branch from the same completed real evidence, using only
    // the screen's explicit boundary command. Reads never mutate.
    let boundaryWorkspace=JSON.parse(JSON.stringify(before)),boundarySerial=0;
    const boundaryStore={read:async()=>structuredClone(boundaryWorkspace),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==boundaryWorkspace.revision||expected.fingerprint!==await fingerprint(boundaryWorkspace))return false;
        boundaryWorkspace=structuredClone(next);return true;
    }};
    const reopenBoundary=()=>createTrainingScreenSession(createBrowserTrainingController(boundaryStore),{
        today:()=> '2026-12-14',clock:()=>({timebaseId:'minor-boundary',wallMs:request.asOf,elapsedMs:0}),
        newId:()=> 'minor-boundary-ui-'+(++boundarySerial)});
    let boundaryScreen=reopenBoundary();
    const boundaryBefore=await fingerprint(boundaryWorkspace);
    await boundaryScreen.read();await boundaryScreen.read();
    assert.equal(await fingerprint(boundaryWorkspace),boundaryBefore);
    const boundaryResult=await boundaryScreen.applyAutomaticMinorCoachBoundary({workspaceRevision:boundaryWorkspace.revision});
    assert.equal(boundaryResult.status,'transaction_committed',JSON.stringify(boundaryResult).slice(0,4000));
    assert.match(boundaryResult.receipt.id,/^auto-minor-[a-f0-9]{64}$/);
    assert.equal(boundaryWorkspace.plans[0].weeks.at(-1).audit.workingSets,108);
    assert.equal((await boundaryScreen.applyAutomaticMinorCoachBoundary({workspaceRevision:boundaryWorkspace.revision})).reason,'TRAINING_BOUNDARY_NOT_COMPLETED');
    const boundaryUndo=await boundaryScreen.undoPlanSettings({workspaceRevision:boundaryWorkspace.revision,accepted:true});
    assert.equal(boundaryUndo.status,'transaction_undone');
    boundaryScreen=reopenBoundary();await boundaryScreen.read();
    assert.equal((await boundaryScreen.applyAutomaticMinorCoachBoundary({workspaceRevision:boundaryWorkspace.revision})).reason,'AUTOMATIC_MINOR_COACH_BOUNDARY_ALREADY_DECIDED');
    assert.deepEqual(boundaryWorkspace.plans[0].weeks,sourceWeeks);
    console.log('M3E_AUTOMATIC_MINOR_BOUNDARY_COMMAND',JSON.stringify({readOnlyMount:true,deterministicId:true,committed:true,undo:true,coldNoReapply:true}));
    const disable=await reviewPlanOperation(w,q('configure_coach_minor_auto',{enabled:false}));
    assert.equal(disable.status,'operation_review');
    assert.equal((await commitPlanReview(store,disable,{accepted:true,fingerprint:disable.approvalFingerprint},'minor-disable')).status,'transaction_committed');
    assert.equal(w.plans[0].continuous.minorAutoEnabled,undefined);
    assert.equal((await commitAutomaticMinorCoachAdjustment(store,auto('minor-revoked'))).reason,'AUTOMATIC_MINOR_COACH_REVIEWED_CONSENT_REQUIRED');
    console.log('M3E_MINOR_COACH_CONSENT',JSON.stringify({defaultOff:true,reviewed:true,revoked:true,exactJournalRequired:true,sourcePreserved:true}));
}

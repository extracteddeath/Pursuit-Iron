import assert from 'node:assert/strict';
import {createBrowserTrainingController} from '../browser-training-controller.mjs';
import {createTrainingScreenSession} from '../browser-training-screen.mjs';
import {candidateFingerprint} from '../plan-transactions.mjs';
import {fingerprint} from '../plan-operations.mjs';
import {createEncryptedWorkspaceBackup,verifyEncryptedWorkspaceBackup} from '../workspace-backup.mjs';

// Cold replay of the exact declined native renewal, not simply a
// matching summary or a reused approval. The new clock and generated
// IDs intentionally differ from the original review.
export async function assertReconsideredRenewal(fixture,expectedAction){
    let w=structuredClone(fixture.workspace),serial=0,wall=fixture.clock.wallMs;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),
        {today:()=>fixture.today,clock:()=>({...fixture.clock,wallMs:wall}),newId:()=>fixture.nextIdPrefix+(++serial)});
    let screen=reopen();assert.equal((await screen.read()).status,'training_screen_ready');
    const original=await screen.reviewNextBlock({workspaceRevision:w.revision});
    assert.equal(original.status,'renewal_review_ready',JSON.stringify(original).slice(0,5000));
    assert.equal(original.action,expectedAction);
    const before=structuredClone(w);
    const declined=await screen.declineCoachingReview({fingerprint:original.review.approvalFingerprint,declined:true});
    assert.equal(declined.status,'coaching_decline_recorded',JSON.stringify(declined).slice(0,3000));
    const declineId=declined.receipt.id;
    assert.ok(declined.receipt.decision.renewalSeed);
    assert.deepEqual(w.plans,before.plans);assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
    w=JSON.parse(JSON.stringify(w));wall+=60000;screen=reopen();await screen.read();
    const changed=await screen.reviewNextBlock({workspaceRevision:w.revision});
    assert.equal(changed.status,'renewal_review_ready');
    assert.notEqual(await candidateFingerprint(changed.review),await candidateFingerprint(original.review));
    const declinedState=structuredClone(w);
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:changed.review.approvalFingerprint,reconsideredDeclineId:declineId})).reason,
        'EXACT_COACHING_RECONSIDERATION_REQUIRED');
    assert.deepEqual(w,declinedState);
    const args={workspaceRevision:w.revision,reconsideredDeclineId:declineId};
    const exact=await screen.reviewNextBlock(args);
    assert.equal(exact.status,'renewal_review_ready',JSON.stringify(exact).slice(0,5000));
    assert.equal(exact.exactDeclinedCandidate,true);assert.equal(exact.currentEvidenceRechecked,true);
    assert.equal(exact.reconsideredDeclineId,declineId);
    assert.deepEqual(exact.review.proposal.plan,original.review.proposal.plan);
    assert.notEqual(exact.review.approvalFingerprint,original.review.approvalFingerprint);
    const bad=structuredClone(w);bad.coachingReceipts.at(-1).sets[0].reps++;
    const badBefore=structuredClone(bad);
    const controller=createBrowserTrainingController({read:async()=>structuredClone(bad),compareAndSwap:async()=>{throw Error('read-only');}});
    const rejected=await controller.reviewReconsideredRenewal({workspaceRevision:bad.revision,planId:fixture.selectedPlanId,declineId,asOf:wall});
    assert.notEqual(rejected.status,'renewal_review_ready');
    assert.deepEqual(bad,badBefore);
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:exact.review.approvalFingerprint})).reason,'EXACT_COACHING_RECONSIDERATION_REQUIRED');
    assert.deepEqual(w,declinedState);
    const committed=await screen.acceptPlanSettings({accepted:true,fingerprint:exact.review.approvalFingerprint,reconsideredDeclineId:declineId});
    assert.equal(committed.status,'transaction_committed',JSON.stringify(committed).slice(0,5000));
    assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
    assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);
    screen=reopen();await screen.read();
    const history=await screen.readCoachingDecisionHistory({workspaceRevision:w.revision});
    assert.equal(history.entries[0].reconsiders,declineId);assert.equal(history.entries[1].reconsideredBy,committed.receipt.id);
    const backup=await createEncryptedWorkspaceBackup(w,'synthetic-f16-fixture');
    assert.equal(backup.status,'encrypted_backup_ready',JSON.stringify(backup).slice(0,1000));
    assert.equal((await verifyEncryptedWorkspaceBackup(backup.backup,'synthetic-f16-fixture')).status,'encrypted_backup_verified');
    console.log('M3E_F16_EXACT_DECLINED_RENEWAL',JSON.stringify({scenario:fixture.scenario,action:expectedAction,
        actualWorkouts:before.finishedWorkouts.length,coldReopen:true,changedClock:true,newDraftRefused:true,
        exactCandidate:true,currentEvidence:true,corruptRefused:true,explicitConsent:true,linkedApproval:true,backupVerified:true}));
}

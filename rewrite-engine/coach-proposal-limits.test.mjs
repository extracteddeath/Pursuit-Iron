import {runAutomaticMinorCoachJourney} from './test-fixtures/automatic-minor.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHighVolumeOrdinaryPlan,highVolumeOrdinaryConstruction,completeHighVolumeOrdinaryWorkout} from './high-volume-ordinary-fixture.mjs';
import {readCoachProposalLimits,reviewCoachProposalCandidate} from './coach-proposal-limits.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {reviewPlanOperation,applyPlanOperation,fingerprint,validateWorkspace} from './plan-operations.mjs';
import {commitPlanReview,undoPlanCommit,readCoachingDecisionHistory,verifyCoachingDecisionLineage,commitAutomaticMinorCoachAdjustment} from './plan-transactions.mjs';
import {continuousPreset} from './continuous-policy.mjs';
import {applyProfileEvent} from './training-profile.mjs';
test('relative proposal limits derive from a real constructed program and respect favorites and permission',async()=>{
    let w=await createHighVolumeOrdinaryPlan({revision:0,plans:[]},async()=>{});
    const p=w.plans[0],week=p.weeks[0];
    assert.equal(week.audit.workingSets,120);
    const q=()=>({planId:p.id,weekId:week.id,expectedWorkspaceRevision:w.revision});
    const read=()=>readCoachProposalLimits(w,q());
    const r=read();assert.equal(r.status,'coach_proposal_limits_ready',JSON.stringify(r));
    assert.equal(r.workingSets,120);assert.equal(r.accessoryCount,26);assert.equal(r.mayAutoApply,false);assert.equal(r.limitsEnforced,false);
    assert.deepEqual(r.sizes.map(x=>x.maximumSwaps),[2,5,8]);
    const chest=r.sizes.map(x=>x.muscles.find(m=>m.muscle==='chest'));
    assert.ok(chest.every(x=>x.currentSets===16));
    assert.deepEqual(chest.map(x=>[x.minimumSets,x.maximumSets]),[[15,17],[13,19],[12,20]]);
    const fav=await applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:{id:'favorite',type:'exercise_favorite',previousEventId:null,
        at:Date.parse('2026-12-01T12:00Z'),value:{exerciseId:'cable_triceps',favorite:true}}});
    assert.equal(fav.status,'profile_event_ready',JSON.stringify(fav));w=fav.workspace;
    const next=read();assert.equal(next.protectedFavoriteCount,2);assert.equal(next.eligibleSwapCount,r.eligibleSwapCount-2);
    const store={read:async()=>structuredClone(w),compareAndSwap:async()=>{throw Error('read must not write')}};
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-01',
        clock:()=>({wallMs:Date.parse('2026-12-01T15:00Z'),elapsedMs:0,timebaseId:'limits'}),newId:()=> 'unused'});
    const before=structuredClone(w);await screen.read();const projected=await screen.readCoachProposalLimits({workspaceRevision:w.revision,weekId:week.id});
    assert.deepEqual(projected,next);assert.deepEqual(w,before);
    const damaged=structuredClone(w);damaged.plans[0].weeks[0].audit.workingSets++;
    assert.notEqual(readCoachProposalLimits(damaged,q()).status,'coach_proposal_limits_ready');
    const off=structuredClone(w);off.plans[0].continuous.permissions.volume=false;off.plans[0].continuous.permissions.exercises=false;
    const no=readCoachProposalLimits(off,q());assert.equal(no.status,'coach_proposal_limits_ready');
    assert.ok(no.sizes.every(s=>s.maximumSwaps===0&&s.muscles.every(m=>m.minimumSets===m.currentSets&&m.maximumSets===m.currentSets)));
    console.log('M3E_RELATIVE_COACH_PROPOSAL_PREVIEW',JSON.stringify({actualConstructedSets:120,accessories:r.accessoryCount,swapLimits:r.sizes.map(x=>x.maximumSwaps),chest,protectedFavorites:next.protectedFavoriteCount,readOnly:true,permissionRefusal:true,noAutoApply:true}));
});


test('relative candidate gate compares executable constructed weeks and refuses out-of-scope or corrupt proposals',async()=>{
    const w=await createHighVolumeOrdinaryPlan({revision:0,plans:[]},async()=>{});
    const p=w.plans[0],week=p.weeks[0],q={planId:p.id,weekId:week.id,expectedWorkspaceRevision:w.revision};
    const original=structuredClone(w);
    const compare=(candidate,size='small',workspace=w)=>reviewCoachProposalCandidate(workspace,{...q,size,candidate});
    const unchanged=compare(p.weeks[1]);
    assert.equal(unchanged.status,'coach_proposal_candidate_within_limits',JSON.stringify(unchanged));
    assert.equal(unchanged.changedSlots.length,0);assert.equal(unchanged.workingSets,120);
    // Construct an independently audited higher-dose week; do not change
    // only its displayed totals. The original remains exactly untouched.
    const {prefs,input}=highVolumeOrdinaryConstruction();
    const visit=input.phases[0].visits.find(v=>v.id==='push:cable_fly');
    assert.ok(visit);visit.requiredSets=6;visit.maximumSets=6;
    for(const [m,credit] of Object.entries(input.catalog.find(e=>e.id===visit.exerciseId).muscles)){
        if(credit.credit!==1)continue;
        const bound=input.athleteDoseBounds.find(x=>x.id==='direct.'+m);
        assert.ok(bound);bound.min+=2000;bound.preferred+=2000;bound.max+=2000;
    }
    input.phases[0].minimumWorkingSets=122;input.phases[0].maximumWorkingSets=122;
    const reviewed=await reviewPlanOperation({revision:0,plans:[]},{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'high',preferences:prefs,configuration:continuousPreset('auto_coach').configuration,
        construction:{kind:'explicit',preferences:prefs,input},calendar:{},recordConstructionRecipe:true});
    assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed).slice(0,3000));
    const candidate=reviewed.proposal.plan.weeks[0];
    assert.equal(candidate.audit.workingSets,122);
    const small=compare(candidate);
    assert.equal(small.reason,'DIRECT_MUSCLE_SET_LIMIT_EXCEEDED',JSON.stringify(small));
    assert.equal(small.detail.muscle,'chest');
    const medium=compare(candidate,'medium');
    assert.equal(medium.status,'coach_proposal_candidate_within_limits',JSON.stringify(medium));
    assert.equal(medium.workingSets,122);assert.equal(medium.changedSlots.length,1);
    assert.equal(medium.requiresExplicitApproval,true);assert.equal(medium.mayAutoApply,false);
    const damaged=structuredClone(candidate);damaged.audit.workingSets--;
    assert.equal(compare(damaged,'medium').reason,'CANDIDATE_DOSE_RECONCILIATION_REQUIRED');
    const ledger=structuredClone(candidate);ledger.audit.ledgers.find(x=>x.id==='direct.chest').actual-=1000;
    assert.equal(compare(ledger,'medium').reason,'CANDIDATE_DOSE_RECONCILIATION_REQUIRED');
    const phase=structuredClone(candidate);phase.phase='recovery';
    assert.equal(compare(phase,'medium').reason,'SAME_PHASE_AUDITED_CANDIDATE_REQUIRED');
    const reordered=structuredClone(candidate);reordered.sessions[0].exercises.reverse();
    assert.equal(compare(reordered,'medium').reason,'EXACT_DAY_AND_SLOT_STRUCTURE_REQUIRED');
    const off=structuredClone(w);off.plans[0].continuous.permissions.volume=false;
    assert.equal(compare(candidate,'medium',off).reason,'COACH_VOLUME_PERMISSION_REQUIRED');
    const mainSwap=structuredClone(candidate);
    mainSwap.sessions[0].exercises.find(e=>e.prescription.role==='primary_strength').exerciseId='incline_db_press';
    assert.equal(compare(mainSwap,'medium').reason,'PROTECTED_OR_UNPERMITTED_SWAP');
    assert.deepEqual(w,original);
    console.log('M3E_RELATIVE_COACH_CANDIDATE_GATE',JSON.stringify({before:120,candidate:122,smallRefusal:small.detail,mediumAccepted:true,
        changedSlots:medium.changedSlots,auditTamperRefused:true,phaseAndOrderRefused:true,permissionRefused:true,mainSwapRefused:true,noWrite:true,noAutoApply:true}));
});

test('reviewed size persists, survives permission edits and gates actual completed-boundary append with CAS and Undo',async()=>{
    let w=await createHighVolumeOrdinaryPlan({revision:0,plans:[]},async()=>{});
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    let seq=0;
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-01',
        clock:()=>({wallMs:Date.parse('2026-12-01T15:00Z'),elapsedMs:0,timebaseId:'relative-setting'}),newId:()=> 'relative-setting-'+(++seq)});
    let screen=reopen();await screen.read();
    const original=structuredClone(w.plans[0].weeks);
    const setting=await screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'coach_proposal_size',proposalSize:'small'});
    assert.equal(setting.status,'operation_review',JSON.stringify(setting));
    assert.equal((await screen.acceptPlanSettings({accepted:false,fingerprint:setting.approvalFingerprint})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
    const freshForgery=structuredClone(setting);freshForgery.proposal.plan.continuous.proposalSize='large';
    freshForgery.approvalFingerprint=await fingerprint(freshForgery.proposal);
    assert.equal((await applyPlanOperation(w,freshForgery,{accepted:true,fingerprint:freshForgery.approvalFingerprint})).reason,'COACH_PROPOSAL_SIZE_REVIEW_CHANGED');
    const applied=await screen.acceptPlanSettings({accepted:true,fingerprint:setting.approvalFingerprint});
    assert.equal(applied.status,'transaction_committed',JSON.stringify(applied).slice(0,2000));
    assert.equal(w.plans[0].continuous.proposalSize,'small');assert.deepEqual(w.plans[0].weeks,original);
    screen=reopen();await screen.read();
    const projection=await screen.readCoachProposalLimits({workspaceRevision:w.revision});
    assert.equal(projection.selectedSize,'small');assert.equal(projection.limitsEnforced,true);
    const q=(op,more={})=>({operation:op,sourcePlanId:'high',expectedWorkspaceRevision:w.revision,
        expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',...more});
    const changed=await reviewPlanOperation(w,q('configure_continuous',{configuration:continuousPreset('auto_coach',{frequency:true}).configuration}));
    assert.equal(changed.status,'operation_review',JSON.stringify(changed).slice(0,2000));
    assert.equal(changed.proposal.plan.continuous.proposalSize,'small');
    const forged=structuredClone(setting);forged.proposal.plan.continuous.proposalSize='large';
    forged.approvalFingerprint=await fingerprint(forged.proposal);
    assert.notEqual((await applyPlanOperation(w,forged,{accepted:true,fingerprint:forged.approvalFingerprint})).status,'operation_applied_for_persistence');
    // Actual scheduled workouts, not hand-marked completion. Fixture logs
    // every working set and persists exact receipts for two full weeks.
    for(let i=0;i<10;i++)w=await completeHighVolumeOrdinaryWorkout(w,i,async()=>{});
    assert.ok(w.plans[0].weeks.every(x=>x.status==='completed'));
    const completed=structuredClone(w.plans[0].weeks),receipts=structuredClone(w.coachingReceipts);
    // A completed continuous plan has future issuance, even before its
    // next renewal is constructed. Readiness settings must not authorize
    // that renewal or mutate the exact completed source.
    const readiness=await reviewPlanOperation(w,q('configure_workout_reviews',{workoutReviews:{readinessMode:'review'}}));
    assert.equal(readiness.status,'operation_review',JSON.stringify(readiness).slice(0,2000));
    assert.equal(readiness.proposal.transition.futureIssuanceOnly,true);
    const oldPrefs=structuredClone(w.plans[0].preferences);
    const beforeReadiness=structuredClone(w);
    const refusal=await reviewPlanOperation(w,q('configure_workout_reviews',{workoutReviews:{adaptiveRestEnabled:true,liveAdjustmentEnabled:true}}));
    assert.equal(refusal.reason,'WORKOUT_REVIEW_PREFERENCES_REQUIRE_INACTIVE_PLAN');
    const forgedReadiness=structuredClone(readiness);
    forgedReadiness.proposal.plan.preferences.readinessMode='advisory';
    forgedReadiness.approvalFingerprint=await fingerprint(forgedReadiness.proposal);
    assert.equal((await applyPlanOperation(w,forgedReadiness,{accepted:true,fingerprint:forgedReadiness.approvalFingerprint})).reason,'WORKOUT_REVIEW_PREFERENCES_CHANGED');
    assert.deepEqual(w,beforeReadiness);
    const readinessCommit=await commitPlanReview(store,readiness,{accepted:true,fingerprint:readiness.approvalFingerprint},'future-readiness');
    assert.equal(readinessCommit.status,'transaction_committed',JSON.stringify(readinessCommit).slice(0,2000));
    w=JSON.parse(JSON.stringify(w));assert.equal(validateWorkspace(w),true);
    assert.equal(w.plans[0].preferences.readinessMode,'review');
    assert.deepEqual(w.plans[0].weeks,completed);assert.deepEqual(w.coachingReceipts,receipts);
    assert.equal(w.plans[0].continuous.proposalSize,'small');
    const readinessSelected=structuredClone(w);
    const readinessUndo=await undoPlanCommit(store,{operationId:'future-readiness',undoId:'undo-future-readiness',accepted:true,expectedWorkspaceRevision:w.revision});
    assert.equal(readinessUndo.status,'transaction_undone',JSON.stringify(readinessUndo).slice(0,2000));
    assert.deepEqual(w.plans[0].preferences,oldPrefs);
    assert.deepEqual(w.plans[0].weeks,completed);assert.deepEqual(w.coachingReceipts,receipts);
    console.log('M3E_FUTURE_CONTINUOUS_READINESS',JSON.stringify({completedWorkouts:10,review:true,coldReplay:true,forgeryRefused:true,liveAdjustmentRefused:true,undo:true,sourcePreserved:true,noImplicitRenewal:true}));
    const renewal=(sets=6)=>{
        const {prefs,input}=highVolumeOrdinaryConstruction(),phase=input.phases[0],visit=phase.visits.find(v=>v.id==='push:cable_fly');
        phase.id='relative-renewal';phase.weeks=1;visit.requiredSets=visit.maximumSets=sets;
        if(w.plans[0].preferences.readinessMode!==undefined)prefs.readinessMode=w.plans[0].preferences.readinessMode;
        for(const [m,credit] of Object.entries(input.catalog.find(e=>e.id===visit.exerciseId).muscles)){
            if(credit.credit!==1)continue;
            const bound=input.athleteDoseBounds.find(x=>x.id==='direct.'+m);
            bound.min+=(sets-4)*1000;bound.preferred+=(sets-4)*1000;bound.max+=(sets-4)*1000;
        }
        phase.minimumWorkingSets=phase.maximumWorkingSets=120+sets-4;
        phase.maximumPreviousSetRatioPermille=1100;
        return q('advance_continuous',{predecessorWeekId:w.plans[0].weeks.at(-1).id,construction:{kind:'explicit',preferences:prefs,input}});
    };
    // Branch from the real committed readiness setting, not from the
    // undone copy. Persist an ordinary unchanged renewal then issue two
    // real sessions, including the next-day workload check.
    const afterReadinessUndo=structuredClone(w);
    w=JSON.parse(JSON.stringify(readinessSelected));
    const readyRenewal=await reviewPlanOperation(w,renewal(4));
    assert.equal(readyRenewal.status,'operation_review',JSON.stringify(readyRenewal).slice(0,3000));
    assert.equal(readyRenewal.proposal.plan.preferences.readinessMode,'review');
    const readyAppend=await commitPlanReview(store,readyRenewal,{accepted:true,fingerprint:readyRenewal.approvalFingerprint},'readiness-renewal');
    assert.equal(readyAppend.status,'transaction_committed',JSON.stringify(readyAppend).slice(0,2000));
    for(let i=10;i<12;i++)w=await completeHighVolumeOrdinaryWorkout(w,i,async()=>{}, {expectedReadiness:'review'});
    const nextActuals=w.finishedWorkouts.filter(x=>['high-ordinary-10','high-ordinary-11'].includes(x.workoutId));
    assert.equal(nextActuals.length,2);
    assert.ok(nextActuals.every(x=>x.issuance.readiness?.status==='readiness_ready'));
    assert.ok(nextActuals.some(x=>x.issuance.readiness.reviewRequired===true));
    assert.deepEqual(w.coachingReceipts.slice(0,receipts.length),receipts);
    console.log('M3E_FUTURE_READINESS_ISSUANCE',JSON.stringify({subsequentWorkouts:2,mode:'review',exactRenewal:true,coldReplay:true,consentRequired:true,forgedConsentRefused:true,sourcePreserved:true}));
    w=afterReadinessUndo;
    const refused=await reviewPlanOperation(w,renewal());
    assert.equal(refused.reason,'COACH_PROPOSAL_SIZE_LIMIT',JSON.stringify(refused).slice(0,3000));
    assert.equal(refused.detail.reason,'DIRECT_MUSCLE_SET_LIMIT_EXCEEDED');
    const medium=await reviewPlanOperation(w,q('configure_coach_proposal_size',{proposalSize:'medium'}));
    assert.equal(medium.status,'operation_review',JSON.stringify(medium).slice(0,2000));
    const saved=await commitPlanReview(store,medium,{accepted:true,fingerprint:medium.approvalFingerprint},'relative-medium');
    assert.equal(saved.status,'transaction_committed',JSON.stringify(saved).slice(0,2000));
    w=JSON.parse(JSON.stringify(w));assert.equal(validateWorkspace(w),true);
    const review=await reviewPlanOperation(w,renewal());
    assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,3000));
    assert.equal(review.proposal.transition.relativeCoachReview.size,'medium');
    assert.equal(review.proposal.transition.relativeCoachReview.candidates[0].workingSets,122);
    const tampered=structuredClone(review);tampered.proposal.transition.relativeCoachReview.size='large';
    tampered.approvalFingerprint=await fingerprint(tampered.proposal);
    assert.equal((await applyPlanOperation(w,tampered,{accepted:true,fingerprint:tampered.approvalFingerprint})).reason,'COACH_PROPOSAL_SIZE_REVIEW_CHANGED');
    const committed=await commitPlanReview(store,review,{accepted:true,fingerprint:review.approvalFingerprint},'relative-renewal');
    assert.equal(committed.status,'transaction_committed',JSON.stringify(committed).slice(0,2000));
    assert.deepEqual(w.plans[0].weeks.slice(0,2),completed);assert.deepEqual(w.coachingReceipts,receipts);
    assert.equal(w.plans[0].weeks.at(-1).audit.workingSets,122);
    const history=await readCoachingDecisionHistory(w,{workspaceRevision:w.revision,planId:'high'});
    assert.deepEqual(history.entries.find(x=>x.operationId==='relative-medium').proposalSizeChange,{from:'small',to:'medium'});
    assert.deepEqual(history.entries.find(x=>x.operationId==='relative-renewal').relativeSizeApplied,
        {size:'medium',sourceWeekId:completed.at(-1).id,scope:'same_phase'});
    assert.equal(verifyCoachingDecisionLineage(w),true);
    const corrupt=structuredClone(w);corrupt.operationJournal.find(x=>x.id==='relative-medium').decision.proposalSizeChange.to='unlimited';
    assert.equal(verifyCoachingDecisionLineage(corrupt),false);
    const snapshot=structuredClone(w);
    // Actual subsequent execution on a detached copy. The original
    // committed workspace remains available for exact transactional Undo.
    let executed=JSON.parse(JSON.stringify(snapshot));
    for(let i=10;i<15;i++)executed=await completeHighVolumeOrdinaryWorkout(executed,i,async()=>{},
        {expectedSets:i===12?26:24});
    assert.equal(executed.plans[0].weeks.at(-1).status,'completed');
    const newReceipts=executed.coachingReceipts.filter(x=>x.weekId===executed.plans[0].weeks.at(-1).id);
    assert.equal(newReceipts.reduce((sum,x)=>sum+x.sets.length,0),122);
    assert.deepEqual(w,snapshot);
    const undone=await undoPlanCommit(store,{operationId:'relative-renewal',undoId:'undo-relative-renewal',accepted:true,expectedWorkspaceRevision:w.revision});
    assert.equal(undone.status,'transaction_undone',JSON.stringify(undone).slice(0,2000));
    assert.deepEqual(w.plans[0].weeks,completed);assert.deepEqual(w.coachingReceipts,receipts);
    console.log('M3E_PERSISTED_COACH_PROPOSAL_SIZE',JSON.stringify({actualWorkouts:10,sourceSets:120,candidateSets:122,smallRefused:true,
        mediumAccepted:true,explicitCAS:true,coldReplay:true,forgeryRefused:true,undo:true,historyPreserved:true,decisionSizeLineage:true,subsequentWorkouts:5,subsequentActualSets:122,noAutoApply:true}));
});


test('standing minor Coach consent is separate, durable and gates real canonical automatic adjustment',()=>runAutomaticMinorCoachJourney());


test('development exports retain actual injury, stale training max and completed readiness authority',async()=>{
    const {buildAcceptanceFixture}=await import('./test-fixtures/export-fixture.mjs');
    for(const [scenario,stage] of [['injury_return','return_boundary'],['stale_tm','replacement_boundary'],['readiness','completed_boundary']]){
        const fixture=await buildAcceptanceFixture(scenario,stage);
        let w=JSON.parse(JSON.stringify(fixture.workspace)),serial=0;
        assert.equal(await fingerprint(w),fixture.workspaceFingerprint);
        assert.ok(w.finishedWorkouts.length>0);
        const store={read:async()=>structuredClone(w),compareAndSwap:async()=>{throw Error('fixture review must not persist')}};
        const screen=createTrainingScreenSession(createBrowserTrainingController(store),{
            today:()=>fixture.today,clock:()=>fixture.clock,newId:()=>fixture.nextIdPrefix+(++serial)});
        await screen.read();
        if(scenario==='injury_return'){
            const review=await screen.reviewStart({workspaceRevision:w.revision,injuryReturnLoads:[{slotId:fixture.returnSlotId,load:fixture.reviewedLoad}]});
            assert.equal(review.status,'workout_start_review',JSON.stringify(review).slice(0,2000));
            assert.equal(review.injuryReturnReviews.length,1);
        }else if(scenario==='stale_tm'){
            const review=await screen.readPercentageDiscovery({workspaceRevision:w.revision,scopeId:fixture.scopeId,
                planId:fixture.selectedPlanId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',mode:'replace_stale',
                discoverySource:fixture.discoverySource,trainingMaxPercent:fixture.trainingMaxPercent,load:fixture.proposedLoad});
            assert.equal(review.status,'stale_training_max_review',JSON.stringify(review).slice(0,2000));
            assert.equal(review.proposedLoad,120.55);
        }else{
            const review=await screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'configure_workout_reviews',workoutReviews:{readinessMode:'review'}});
            assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,2000));
            assert.equal(review.proposal.plan.preferences.readinessMode,'review');
        }
        assert.equal(await fingerprint(w),fixture.workspaceFingerprint);
        console.log('M3E_NEW_SYNTHETIC_FIXTURE_MOUNT',JSON.stringify({scenario,stage,actualWorkouts:w.finishedWorkouts.length,readOnly:true,coldReplay:true}));
    }
});


test('development automatic minor boundary export mounts exact registered consent and can commit and Undo',async()=>{
    const {buildAcceptanceFixture}=await import('./test-fixtures/export-fixture.mjs');
    const fixture=await buildAcceptanceFixture('automatic_minor','completed_boundary');
    let w=JSON.parse(JSON.stringify(fixture.workspace)),serial=0;
    assert.equal(await fingerprint(w),fixture.workspaceFingerprint);
    assert.equal(w.finishedWorkouts.length,10);assert.equal(w.plans[0].continuous.minorAutoEnabled,true);
    const source=structuredClone(w),store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
        today:()=>fixture.today,clock:()=>fixture.clock,newId:()=>fixture.nextIdPrefix+(++serial)});
    let screen=open();await screen.read();
    assert.equal(await fingerprint(w),fixture.workspaceFingerprint);
    const result=await screen.applyAutomaticMinorCoachBoundary({workspaceRevision:w.revision});
    assert.equal(result.status,'transaction_committed',JSON.stringify(result).slice(0,3000));
    assert.equal(w.plans[0].weeks.at(-1).audit.workingSets,108);
    assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,accepted:true})).status,'transaction_undone');
    w=JSON.parse(JSON.stringify(w));screen=open();await screen.read();
    assert.equal((await screen.applyAutomaticMinorCoachBoundary({workspaceRevision:w.revision})).reason,'AUTOMATIC_MINOR_COACH_BOUNDARY_ALREADY_DECIDED');
    assert.deepEqual(w.plans[0].weeks,source.plans[0].weeks);assert.deepEqual(w.coachingReceipts,source.coachingReceipts);
    // A mutated exported workspace cannot poison the source shared within
    // this test process. Re-export from the same actual completed boundary.
    fixture.workspace.coachingReceipts[0].sets[0].reps++;
    const fresh=await buildAcceptanceFixture('automatic_minor','completed_boundary');
    assert.deepEqual(fresh.workspace,source);
    assert.equal(fresh.workspaceFingerprint,await fingerprint(source));
    console.log('M3E_FIXTURE_REUSE_ISOLATION',JSON.stringify({scenario:'automatic_minor',actualWorkouts:10,mutatedCloneIsolated:true,exactFingerprint:true}));
    console.log('M3E_AUTOMATIC_MINOR_FIXTURE_MOUNT',JSON.stringify({actualWorkouts:10,registeredStock:true,commit:true,undo:true,coldNoReapply:true}));
});


test('development live advice export mounts actual registered hard misses and permits exact reviewed tuning and Undo',async()=>{
    const {buildAcceptanceFixture}=await import('./test-fixtures/export-fixture.mjs');
    const fixture=await buildAcceptanceFixture('live_advice','proposal');
    for(const kind of ['live','rest']){
        let w=JSON.parse(JSON.stringify(fixture.workspace)),serial=0,elapsed=0,writes=0;
        const source=structuredClone(w),store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
            if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
            w=structuredClone(next);writes++;return true;
        }};
        const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
            today:()=>fixture.today,clock:()=>({...fixture.clock,wallMs:fixture.clock.wallMs+elapsed,
                elapsedMs:fixture.clock.elapsedMs+elapsed}),newId:()=>fixture.nextIdPrefix+kind+'-'+(++serial)});
        let screen=open();assert.equal((await screen.read()).status,'training_screen_ready');
        assert.equal(await fingerprint(w),fixture.workspaceFingerprint);
        const context=()=>({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision});
        const review=await screen.reviewWorkoutAdvice({...context(),slotId:fixture.adviceSlotId});
        assert.equal(review.status,'workout_advice_ready',JSON.stringify(review).slice(0,2000));
        assert.equal(review.live.status,'live_review');assert.equal(review.rest.status,'rest_review');
        const q={...context(),kind,adviceId:review[kind].advice.id};
        assert.equal((await screen.acceptWorkoutAdvice({...q,accepted:false})).reason,'EXACT_WORKOUT_ADVICE_APPROVAL_REQUIRED');
        assert.equal(writes,0);
        elapsed+=1000;
        const result=await screen.acceptWorkoutAdvice({...q,accepted:true});
        assert.equal(result.status,'training_ready',JSON.stringify(result).slice(0,2000));
        assert.equal(writes,1);
        if(kind==='live'){
            const row=w.activeWorkout.rows.find(r=>r.id===review.live.advice.rowId);
            assert.equal(row.target.load,review.live.advice.to.load);
            assert.ok(row.target.load<row.issuedTarget.load);
        }else assert.equal(w.activeWorkout.timer.deadline,source.activeWorkout.timer.deadline+review.rest.advice.extraSeconds*1000);
        assert.deepEqual(w.activeWorkout.rows.map(r=>r.issuedTarget),source.activeWorkout.rows.map(r=>r.issuedTarget));
        assert.deepEqual(w.activeWorkout.rows.map(r=>r.actual),source.activeWorkout.rows.map(r=>r.actual));
        assert.deepEqual(w.plans,source.plans);
        const undo={...context(),sourceEventId:w.activeWorkout.events.at(-1).id,accepted:true};
        w=JSON.parse(JSON.stringify(w));screen=open();await screen.read();elapsed+=1000;
        assert.equal((await screen.undoWorkoutAdvice(undo)).status,'training_ready');
        assert.equal(writes,2);
        assert.deepEqual(w.activeWorkout.rows,source.activeWorkout.rows);
        assert.deepEqual(w.activeWorkout.timer,source.activeWorkout.timer);
        assert.deepEqual(w.plans,source.plans);
        assert.deepEqual(w.coachingReceipts,source.coachingReceipts);
    }
    console.log('M3E_LIVE_ADVICE_FIXTURE_MOUNT',JSON.stringify({registeredStock:true,actualHardMisses:2,readOnly:true,
        liveAccepted:true,restAccepted:true,coldUndo:true,actualsUnchanged:true,programUnchanged:true}));
});

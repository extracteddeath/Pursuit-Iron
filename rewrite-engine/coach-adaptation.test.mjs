import {planWeekHistory,ACTIVE_WEEK_LIMIT} from './continuous-history.mjs';
import {roleRestSeconds} from './prescription-policy.mjs';
import {highVolumeOrdinaryConstruction,highVolumeOrdinaryDates} from './high-volume-ordinary-fixture.mjs';
import {validAmplifierHistory} from './amplifier-history.mjs';
import {reviewExerciseEffectiveness} from './exercise-effectiveness.mjs';
import {applyExerciseFeedback} from './exercise-feedback.mjs';
import {restoreWorkout} from './session-runtime.mjs';
import {calendarToday} from './training-calendar.mjs';
import {reviewVolumeExperiment,reviewVolumeExperimentOutcome} from './observed-volume.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {deriveProductiveRenewalConstraints,deriveVolumeExperimentTemplate,deriveBrowserRenewalInputs} from './browser-renewal-inputs.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {reviewContinuousRenewal} from './continuous-renewal.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {continuousPreset} from './continuous-policy.mjs';
import {reviewPlanOperation,applyPlanOperation,fingerprint,restoreSavedConstruction} from './plan-operations.mjs';
import {assessContinuousCoaching,reviewRecoveryExit} from './coach-assessment.mjs';
import {compileCoachAdaptation} from './coach-adaptation.mjs';
import {preferences,exercises,construction,accept,createVolumeFixtureBaseline,completeVolumeFixtureWorkout} from './volume-experiment-pilot.mjs';
async function start(preset='auto_coach',initial=construction()){
    const w={revision:0,plans:[],history:[{id:'historical'}]},r=await reviewPlanOperation(w,{
        operation:'create_continuous',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'p1',preferences,configuration:continuousPreset(preset).configuration,construction:initial});
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const applied=await accept(w,r);
    assert.equal(applied.status,'operation_applied_for_persistence');
    const result=applied.workspace,p=result.plans[0];
    for(const x of p.weeks)x.status='completed';
    result.coachingReceipts=p.weeks.flatMap((week,i)=>week.sessions.flatMap(s=>s.exercises.map(e=>({
        planId:p.id,weekId:week.id,dayId:s.dayId,identity:{slotId:e.slotId,exerciseId:e.exerciseId},
        receiptId:week.id+':'+e.slotId,verified:true,completed:true,completedAt:1000+i*100,
        plannedWorkingSets:e.sets,sets:Array.from({length:e.sets},(_,j)=>({position:j+1,
            status:'performed',load:50,reps:6,rir:0}))
    }))));
    return result;
}
const req=(w,action='review_volume_reduction',extra={})=>({
    operation:'advance_continuous',expectedWorkspaceRevision:w.revision,
    sourcePlanId:'p1',expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',
    predecessorWeekId:w.plans[0].weeks.at(-1).id,coachAction:action,asOf:3000,
    construction:construction('next',action==='review_recovery_week'?1:2),...extra});
test('observed broad misses construct a bounded reduction with unchanged roster and approval',async()=>{
    const w=await start(),before=structuredClone(w),r=await reviewPlanOperation(w,req(w));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    assert.equal(r.proposal.transition.observedAdaptationCertified,true);
    assert.equal(r.proposal.transition.adaptation.originalSets,8);
    assert.equal(r.proposal.transition.adaptation.proposedSets,7);
    assert.ok(r.proposal.plan.weeks.slice(2).every(x=>x.audit.workingSets===7));
    assert.ok(r.proposal.plan.weeks.slice(2).every(x=>x.sessions[0].exercises.length===2));
    assert.equal(r.proposal.diff[0].previousSets,8);
    assert.equal(r.proposal.diff[0].proposedSets,7);
    assert.deepEqual(r.proposal.plan.weeks.slice(0,2),w.plans[0].weeks);
    const applied=await accept(w,r);assert.equal(applied.status,'operation_applied_for_persistence');
    assert.deepEqual(applied.workspace.coachingReceipts,w.coachingReceipts);
    assert.deepEqual(w,before);
    const stale=structuredClone(w);stale.coachingReceipts[0].sets[0].reps=10;
    assert.equal((await accept(stale,r)).reason,'STALE_REVIEW');
});
test('recovery review constructs one easier week without deleting exercises or creating single sets',async()=>{
    const w=await start(),r=await reviewPlanOperation(w,req(w,'review_recovery_week'));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const next=r.proposal.plan.weeks.at(-1);
    assert.equal(next.phase,'recovery');assert.equal(next.audit.workingSets,4);
    assert.ok(next.sessions[0].exercises.every(e=>e.sets===2&&e.prescription.rir===5));
    assert.equal(r.proposal.plan.weeks.length,3);
    const applied=(await accept(w,r)).workspace;
    applied.plans[0].weeks.at(-1).status='completed';
    assert.equal(assessContinuousCoaching({plan:applied.plans[0],receipts:applied.coachingReceipts,asOf:3000}).reason,
        'FRESH_COMPARABLE_PRODUCTIVE_WEEKS_REQUIRED');
});
test('missing evidence, disabled delegation and protected recovery prescriptions refuse adaptation',async()=>{
    const w=await start(),missing=structuredClone(w);missing.coachingReceipts.pop();
    assert.equal((await reviewPlanOperation(missing,req(missing))).detail.reason,'COACH_ACTION_NOT_SUPPORTED_BY_EVIDENCE');
    const guided=await start('guided');
    assert.equal((await reviewPlanOperation(guided,req(guided))).detail.reason,'COACH_ACTION_NOT_SUPPORTED_BY_EVIDENCE');
    const protectedW=structuredClone(w);protectedW.plans[0].weeks.at(-1).protectedSlotIds=['upper:db_curl'];
    assert.equal((await reviewPlanOperation(protectedW,req(protectedW,'review_recovery_week'))).detail.reason,'PROTECTED_RECOVERY_PRESCRIPTION');
    const tight=req(w);tight.construction.input.athleteDoseBounds.forEach(t=>t.min=4000);
    assert.equal((await reviewPlanOperation(w,tight)).detail.reason,'ADAPTATION_REVIEWED_DOSE_CONFLICT');
});

async function recovered(){
    const w=await start(),r=await reviewPlanOperation(w,req(w,'review_recovery_week'));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const next=(await accept(w,r)).workspace,p=next.plans[0],recovery=p.weeks.at(-1);
    recovery.status='completed';
    for(const session of recovery.sessions)for(const e of session.exercises)
        next.coachingReceipts.push({planId:p.id,weekId:recovery.id,dayId:session.dayId,
            identity:{slotId:e.slotId,exerciseId:e.exerciseId},receiptId:recovery.id+':'+e.slotId,
            verified:true,completed:true,completedAt:2000,plannedWorkingSets:e.sets,
            sets:Array.from({length:e.sets},(_,i)=>({position:i+1,status:'performed',
                load:35,reps:e.prescription.reps[0],rir:5}))});
    return next;
}
test('completed recovery restores exact productive volume rather than compounding the reduction',async()=>{
    const w=await recovered(),before=structuredClone(w);
    const r=await reviewPlanOperation(w,req(w,'review_productive_restoration',{
        construction:construction('restored',2)}));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const appended=r.proposal.plan.weeks.slice(3);
    assert.deepEqual(r.proposal.plan.weeks.map(w=>w.audit.workingSets),[8,8,4,8,8]);
    assert.ok(appended.every(x=>x.phase==='hypertrophy_accumulation'));
    assert.ok(appended.every(x=>x.sessions[0].exercises.every(e=>e.sets===4&&e.prescription.rir<5)));
    assert.equal(appended[0].doseContinuity[0].previous,4000);
    assert.equal(r.proposal.transition.adaptation.recoverySets,4);
    assert.equal(r.proposal.transition.adaptation.productiveBaselineWeekId,w.plans[0].weeks[1].id);
    assert.equal(r.proposal.diff[0].previousSets,4);
    assert.deepEqual(r.proposal.plan.weeks.slice(0,3),w.plans[0].weeks);
    assert.equal((await accept(w,r)).status,'operation_applied_for_persistence');
    assert.deepEqual(w,before);
});
test('recovery return needs fresh chronological verified data and enabled coaching permissions',async()=>{
    const w=await recovered(),p=w.plans[0];
    assert.equal(reviewRecoveryExit({plan:p,receipts:w.coachingReceipts,asOf:3000}).state,'return_review');
    const missing=structuredClone(w);missing.coachingReceipts.pop();
    assert.equal((await reviewPlanOperation(missing,req(missing,'review_productive_restoration'))).detail.reason,'COACH_ACTION_NOT_SUPPORTED_BY_EVIDENCE');
    const pain=structuredClone(w);pain.coachingReceipts.at(-1).sets[0].pain=true;
    assert.equal(reviewRecoveryExit({plan:p,receipts:pain.coachingReceipts,asOf:3000}).reason,'PAIN_REPORTED');
    const chronology=structuredClone(w);chronology.coachingReceipts.at(-1).completedAt=1000;
    assert.equal(reviewRecoveryExit({plan:p,receipts:chronology.coachingReceipts,asOf:3000}).reason,'RECOVERY_RECEIPT_CHRONOLOGY_CONFLICT');
    p.continuous.permissions.volume=false;
    assert.equal((await reviewPlanOperation(w,req(w,'review_productive_restoration'))).detail.reason,'COACH_ACTION_NOT_SUPPORTED_BY_EVIDENCE');
});
test('ordinary renewal after recovery cannot use recovery dose as productive continuity baseline',async()=>{
    const w=await recovered(),c=construction('ordinary',2);
    c.input.athleteDoseBounds.forEach(t=>{t.min=1000;t.preferred=2000;t.max=2000;});
    c.input.phases[0].visits.forEach(v=>{v.requiredSets=2;v.maximumSets=2;});
    c.input.phases[0].minimumWorkingSets=4;c.input.phases[0].maximumWorkingSets=4;
    const r=await reviewPlanOperation(w,req(w,undefined,{coachAction:undefined,construction:c}));
    assert.equal(r.reason,'CONSTRUCTION_UNRESOLVED');
    assert.equal(r.detail.reason,'DOSE_CONTINUITY_CONFLICT');
    c.input.phases[0].phase='recovery';
    assert.equal((await reviewPlanOperation(w,req(w,undefined,{coachAction:undefined,construction:c}))).reason,
        'CONSECUTIVE_RECOVERY_REQUIRES_SEPARATE_REVIEW');
});

const renewalRequest=w=>({expectedWorkspaceRevision:w.revision,planId:'p1',
    expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',asOf:3000,
    templates:{review_recovery_week:construction('auto-recovery',1),
        review_volume_reduction:construction('auto-volume',2),
        review_productive_restoration:construction('auto-return',2),
        review_maintain_structure:construction('auto-maintain',2)}});
test('renewal prioritizes recovery and returns exact reviewed proposal without automatic changes',async()=>{
    const w=await start(),before=structuredClone(w);
    const decision=await reviewContinuousRenewal(w,renewalRequest(w));
    assert.equal(decision.status,'renewal_review_ready',JSON.stringify(decision.detail));
    assert.equal(decision.action,'review_recovery_week');
    assert.equal(decision.review.proposal.plan.weeks.at(-1).phase,'recovery');
    assert.equal(decision.mayAutoApply,false);
    assert.deepEqual(w,before);
    const no=renewalRequest(w);delete no.templates.review_recovery_week;
    const blocked=await reviewContinuousRenewal(w,no);
    assert.equal(blocked.reason,'RENEWAL_TEMPLATE_REQUIRED');
    assert.equal(blocked.detail.action,'review_recovery_week');
});
test('renewal maintains exact workload under Guided when observations support it',async()=>{
    const w=await start('guided');
    for(const r of w.coachingReceipts)for(const s of r.sets){s.reps=15;s.rir=2;}
    const d=await reviewContinuousRenewal(w,renewalRequest(w));
    assert.equal(d.status,'renewal_review_ready',JSON.stringify(d.detail));
    assert.equal(d.action,'review_maintain_structure');
    assert.ok(d.review.proposal.plan.weeks.slice(2).every(w=>w.audit.workingSets===8));
    assert.deepEqual(d.review.proposal.transition.changes,[]);
    const missing=structuredClone(w);missing.coachingReceipts.pop();
    assert.equal((await reviewContinuousRenewal(missing,renewalRequest(missing))).reason,'ATHLETE_OR_EVIDENCE_REVIEW_REQUIRED');
});
test('renewal blocks unfinished or active training and selects restoration after completed recovery',async()=>{
    const w=await start();w.plans[0].weeks[1].status='issued';
    assert.equal((await reviewContinuousRenewal(w,renewalRequest(w))).reason,'TRAINING_BOUNDARY_NOT_COMPLETED');
    w.plans[0].weeks[1].status='completed';w.activeWorkout={planId:'p1',status:'active'};
    assert.equal((await reviewContinuousRenewal(w,renewalRequest(w))).reason,'ACTIVE_WORKOUT_LOCK');
    const after=await recovered(),d=await reviewContinuousRenewal(after,renewalRequest(after));
    assert.equal(d.status,'renewal_review_ready',JSON.stringify(d.detail));
    assert.equal(d.action,'review_productive_restoration');
    assert.equal(d.review.proposal.plan.weeks.at(-1).audit.workingSets,8);
});

for(const mode of [false,true,'amplifier','sequential','superset','native','native-rolling'])test('automatic recovery derives roster from actual completed work, constructs audited easier week and issues recovery loads'+(mode==='native-rolling'?' with rolling native recovery reconstruction':mode==='native'?' with native recovery reconstruction':mode===true?' with reviewed rest and timer replay':mode==='amplifier'?' with adverse amplifier suspension':mode==='sequential'?' with unequal sequential pair':mode==='superset'?' with joint superset rounds':''),async()=>{
    const reviewedRest=mode===true,adverseAmplifier=mode==='amplifier',sequential=mode==='sequential',superset=mode==='superset',native=mode==='native'||mode==='native-rolling',rolling=mode==='native-rolling';
    const raw=rolling?construction('long-productive',ACTIVE_WEEK_LIMIT):construction(),initial={revision:0,plans:[]};
    const pair={id:'authored-sequence',kind:'ordered_sequence',optionIds:['upper:db_curl','upper:overhead_cable_triceps']};
    if(sequential){
        const phase=raw.input.phases[0];phase.pairs=[pair];
        Object.assign(phase.visits[1],{requiredSets:3,maximumSets:3});
        phase.minimumWorkingSets=7;phase.maximumWorkingSets=7;
        raw.input.athleteDoseBounds[1].preferred=3000;
    }
    if(superset){raw.input.allowSupersets=true;raw.input.phases[0].pairs=[{...pair,kind:'superset',transitionSeconds:10}];}
    if(adverseAmplifier)Object.assign(raw.input.phases[0].visits[1],{techniqueType:'lengthened_partials',
        techniquePhase:'hypertrophy_accumulation',techniqueExperience:'advanced',techniqueSource:'automatic'});
    if(reviewedRest)Object.assign(raw.input.phases[0].visits[0],{restSeconds:120,reviewedRestSeconds:120});
    const create=await reviewPlanOperation(initial,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:continuousPreset('auto_coach').configuration,
        construction:raw,calendar:{},...(native?{recordConstructionRecipe:true}:{})});
    assert.equal(create.status,'operation_review',JSON.stringify(create));
    let w=(await accept(initial,create)).workspace;
    const dates=['2026-12-01','2026-12-08','2026-12-15','2026-12-22'];
    if(rolling)for(let i=2-ACTIVE_WEEK_LIMIT;i<0;i++)dates[i]=new Date(Date.parse(dates[0]+'T00:00Z')+i*7*86400000).toISOString().slice(0,10);
    function start(i){
        const p=w.plans[0],today=dates[i],session=p.weeks.find(x=>x.id===calendarToday(p,today).next.weekId).sessions[0];
        return startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:calendarToday(p,today).next.id,workoutId:'actual-recovery-'+i,today,
            issuedAt:Date.parse(today+'T15:00Z'),equipment:session.exercises.map(e=>({
                slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5},calibrationLoad:50,
                ...(i===3?{restoration:{approved:true,
                    recoveryReceiptId:w.coachingReceipts.find(r=>r.weekId===planWeekHistory(p).at(-2).id&&r.identity.slotId===e.slotId)?.receiptId,
                    productiveReceiptId:w.coachingReceipts.find(r=>r.weekId===planWeekHistory(p).at(-3).id&&r.identity.slotId===e.slotId)?.receiptId}}:{})}))});
    }
    function finish(i,miss){
        const s=start(i);assert.equal(s.status,'training_ready',JSON.stringify(s));w=s.workspace;
        const trace=w.activeWorkout.rows.map(r=>r.target.load);
        function apply(type,extra={}){
            const a=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:dates[i],
                event:{id:'e'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
        }
        const rows=superset?w.activeWorkout.executionGroups[0].rowIds.map(id=>w.activeWorkout.rows.find(r=>r.id===id)):w.activeWorkout.rows;
        if(superset){
            const group=w.activeWorkout.executionGroups[0];assert.equal(group.kind,'superset');
            assert.equal(group.schedule.rounds,rows.length/2);
            assert.deepEqual(rows.map(r=>r.identity.slotId),Array.from({length:rows.length/2},()=>pair.optionIds).flat());
        }
        if(sequential){
            const group=w.activeWorkout.executionGroups[0];
            assert.equal(group.kind,'ordered_sequence');assert.equal(group.schedule,null);
            assert.deepEqual(group.rowIds,rows.map(r=>r.id));
            assert.deepEqual(group.optionIds,pair.optionIds);
        }
        if(reviewedRest)assert.ok(rows.filter(r=>r.identity.slotId==='upper:db_curl').every(r=>r.target.restSeconds===120));
        for(const [index,row] of rows.entries()){
            apply('complete',{rowId:row.id,actual:{
                load:row.target.load,reps:miss?6:row.target.reps,rir:miss?0:row.target.rir,unit:'lb'}});
            if(sequential){
                const timer=w.activeWorkout.timer;
                assert.equal(timer.deadline-timer.startedAt,row.target.restSeconds*1000);
                if(index+1<rows.length)assert.equal(timer.nextRowId,rows[index+1].id);
                const recovered=restoreWorkout(JSON.parse(JSON.stringify(w.activeWorkout)));
                assert.equal(recovered.status,'session_ready');assert.deepEqual(recovered.state,w.activeWorkout);
            }
            if(superset){
                if(index+1<rows.length)assert.equal(w.activeWorkout.timer.nextRowId,rows[index+1].id);
                assert.equal(restoreWorkout(JSON.parse(JSON.stringify(w.activeWorkout))).status,'session_ready');
            }
            if(reviewedRest&&index===0){
                const timer=w.activeWorkout.timer;
                assert.equal(timer.deadline-timer.startedAt,120000);
                const reopened=JSON.parse(JSON.stringify(w)),replay=restoreWorkout(reopened.activeWorkout);
                assert.equal(replay.status,'session_ready',JSON.stringify(replay));
                assert.deepEqual(replay.state.timer,timer);
                w=reopened;
            }
        }
        while(w.activeWorkout.rows.some(r=>r.status==='pending')){
            const row=w.activeWorkout.rows.find(r=>r.status==='pending');
            assert.equal(row.kind,'extension');
            const bad=adverseAmplifier&&i===1;
            apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:bad?1:row.target.reps,rir:0,
                unit:'lb',...(bad?{techniqueBreakdown:true}:{})}});
        }
        apply('finish');return trace;
    }
    if(rolling)for(let i=2-ACTIVE_WEEK_LIMIT;i<0;i++)finish(i,false);
    const first=finish(0,true),second=finish(1,true),before=structuredClone(w);
    const c=raw.input,request={planId:'p1',expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,
        targetPolicyVersion:'rewrite-v1',asOf:Date.parse(dates[2]+'T12:00Z'),
        recoveryConstraints:{blockId:'auto-recovery',catalog:c.catalog,equipment:c.equipment,allowBodyweight:false,
            excludedExerciseIds:[],days:c.phases[0].days,athleteDoseBounds:c.athleteDoseBounds}};
    if(native){
        const inputs=await deriveBrowserRenewalInputs(w.plans[0],EXERCISES,'auto-recovery');
        assert.equal(inputs.status,'renewal_inputs_ready');request.recoveryConstraints=inputs.recoveryConstraints;
    }
    const verifyNative=async(action)=>{
        const plan=w.plans[0],last=plan.weeks.at(-1),snapshot=structuredClone(w);
        assert.ok(last.coachRecoveryDecision.nativeReplay);
        assert.deepEqual(plan.constructionRecipe,before.plans[0].constructionRecipe);
        const {reviewRenewedOrdinaryReconstruction}=await import('./plan-operations.mjs');
        const controller=createBrowserTrainingController({read:async()=>structuredClone(w),compareAndSwap:async()=>{throw Error('review only');}});
        const ui=createTrainingScreenSession(controller,{today:()=>dates[action==='review_recovery_week'?2:3],
            clock:()=>({wallMs:Date.parse(dates[action==='review_recovery_week'?2:3]+'T12:00Z'),elapsedMs:0,timebaseId:'native-recovery'}),newId:()=> 'native-recovery'});
        await ui.select(plan.id);
        for(const operation of ['optimize','refresh']){
            const q={operation,sourcePlanId:plan.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,
                targetPolicyVersion:plan.policyVersion,scopeWeekIds:[last.id]};
            const r=await reviewRenewedOrdinaryReconstruction(w,q,EXERCISES);
            assert.equal(r.status,'operation_unchanged',JSON.stringify(r));assert.equal(r.evidence.recoveryDecisionReplayed,true);
            assert.equal(r.evidence.recoveryAction,action);assert.equal(r.evidence.workingSets,action==='review_recovery_week'?4:8);
            if(rolling){
                assert.equal(r.evidence.rollingHistoryReplayed,true);assert.equal(r.evidence.archivedWeeksVerified,104);
                assert.equal(r.evidence.sourceActiveWeeks,action==='review_recovery_week'?104:1);
                assert.deepEqual(plan.archivedBlocks[0].weeks,before.plans[0].weeks);
                const wrong=structuredClone(w);wrong.plans[0].weeks.at(-1).coachRecoveryDecision.nativeReplay.sourceHistoryLayoutFingerprint='0'.repeat(64);
                assert.notEqual((await reviewRenewedOrdinaryReconstruction(wrong,q,EXERCISES)).status,'operation_unchanged');
                assert.notEqual((await reviewRenewedOrdinaryReconstruction(w,{...q,scopeWeekIds:[plan.archivedBlocks[0].weeks[0].id,last.id]},EXERCISES)).status,'operation_unchanged');
            }
            const screen=await ui.reviewReconstruction({workspaceRevision:w.revision,operation,fromWeekId:last.id});
            assert.equal(screen.status,'operation_unchanged',JSON.stringify(screen));assert.equal(screen.evidence.recoveryDecisionReplayed,true);
            const absent=structuredClone(w);absent.finishedWorkouts=absent.finishedWorkouts.filter(x=>x.issuance.weekId!==last.coachRecoveryDecision.evidenceWeekIds[0]);
            assert.notEqual((await reviewRenewedOrdinaryReconstruction(absent,q,EXERCISES)).status,'operation_unchanged');
            const altered=structuredClone(w);altered.plans[0].weeks.at(-1).coachRecoveryDecision.nativeReplay.constraintsFingerprint='0'.repeat(64);
            assert.notEqual((await reviewRenewedOrdinaryReconstruction(altered,q,EXERCISES)).status,'operation_unchanged');
        }
        assert.deepEqual(w,snapshot);
    };
    const d=await reviewContinuousRenewal(w,request);assert.equal(d.status,'renewal_review_ready',JSON.stringify(d.detail));
    const p=d.review.proposal.plan,rec=p.weeks.at(-1);
    assert.equal(d.action,'review_recovery_week');assert.equal(rec.phase,'recovery');
    assert.equal(rec.audit.status,'pass');assert.equal(rec.audit.workingSets,4);
    assert.deepEqual(d.review.proposal.transition.automaticRecovery.priorWeekIds,planWeekHistory(w.plans[0]).slice(-2).map(x=>x.id));
    assert.deepEqual(rec.sessions[0].exercises.map(e=>e.slotId),w.plans[0].weeks.at(-1).sessions[0].exercises.map(e=>e.slotId));
    assert.ok(rec.sessions[0].exercises.every(e=>e.sets===2&&e.prescription.rir===5));
    assert.deepEqual(planWeekHistory(p).slice(0,-1),planWeekHistory(w.plans[0]));
    assert.deepEqual(w,before);
    const missing={...w,finishedWorkouts:w.finishedWorkouts.filter(x=>x.workoutId!=='actual-recovery-0')};
    assert.equal((await reviewContinuousRenewal(missing,request)).detail.review.detail.reason,'RECOVERY_EXACT_REPLAY_REQUIRED');
    const applied=await accept(w,d.review);assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    w=applied.workspace;assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
    if(native)await verifyNative('review_recovery_week');
    const recovery=finish(2,false);
    assert.equal(recovery.length,4);assert.ok(recovery.every(v=>v<=second[0]*.8));
    assert.equal(w.plans[0].weeks.at(-1).status,'completed');
    if(reviewedRest||adverseAmplifier||sequential||superset||native){
        if(superset)assert.equal(rec.sessions[0].executionGroups[0].schedule.rounds,2);
        if(sequential)assert.deepEqual(rec.sessions[0].executionGroups,[{...pair,dayId:'upper',schedule:null}]);
        if(reviewedRest)assert.equal(rec.sessions[0].exercises[0].prescription.restSeconds,120);
        const restoration=await reviewContinuousRenewal(w,{planId:'p1',expectedWorkspaceRevision:w.revision,
            expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',
            asOf:Date.parse(dates[3]+'T12:00Z'),
            restorationConstraints:native?(await deriveBrowserRenewalInputs(w.plans[0],EXERCISES,'auto-restoration')).restorationConstraints:{...request.recoveryConstraints,blockId:'auto-restoration',weeks:1}});
        assert.equal(restoration.status,'renewal_review_ready',JSON.stringify(restoration));
        assert.equal(restoration.action,'review_productive_restoration');
        const restored=restoration.review.proposal.plan.weeks.at(-1);
        assert.equal(restored.audit.workingSets,sequential?7:8);
        if(sequential){
            assert.deepEqual(restored.sessions[0].executionGroups,rec.sessions[0].executionGroups);
            assert.deepEqual(pair.optionIds.map(id=>restored.sessions[0].exercises.find(e=>e.slotId===id).sets),[4,3]);
        }
        if(superset){
            assert.deepEqual(restored.sessions[0].executionGroups,w.plans[0].weeks[1].sessions[0].executionGroups);
            assert.equal(restored.sessions[0].executionGroups[0].schedule.rounds,4);
        }
        if(reviewedRest)assert.equal(restored.sessions[0].exercises[0].prescription.restSeconds,120);
        if(adverseAmplifier){
            const hold=restored.recoveryAmplifierSuspensions[0];
            assert.equal(hold.slotId,'upper:overhead_cable_triceps');
            assert.equal(hold.reason,'review_suspend_extension');
            assert.ok(restored.sessions[0].exercises.every(e=>e.sets===4&&!e.prescription.advancedTechnique));
            assert.equal(restoration.review.proposal.transition.adaptation.recoveryAmplifierSuspensions.length,1);
        }
        const appliedRestore=await accept(w,restoration.review);
        assert.equal(appliedRestore.status,'operation_applied_for_persistence',JSON.stringify(appliedRestore));
        w=appliedRestore.workspace;if(native)await verifyNative('review_productive_restoration');finish(3,false);
        if(native){assert.deepEqual(w.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts);assert.deepEqual(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
            if(rolling){assert.equal(w.finishedWorkouts.length,106);assert.deepEqual(w.plans[0].archivedBlocks[0].weeks,before.plans[0].weeks);
                assert.equal(w.plans[0].weeks.length,2);assert.deepEqual(planWeekHistory(w.plans[0]).slice(-4).map(x=>x.audit.workingSets),[8,8,4,8]);
                console.log('ROLLING_NATIVE_RECOVERY_RECONSTRUCTION',JSON.stringify({actualWorkouts:106,archivedWeeks:104,activeWeeks:2,workingSets:[8,8,4,8],bothDecisions:true,exactArchive:true,crossArchiveEvidence:true,layoutTamperRefused:true,lockedScopeRefused:true,optimize:true,refresh:true,screenCommands:true,missingActualRefused:true,alteredConstraintsRefused:true,immutableHistory:true}));}
            else console.log('NATIVE_RECOVERY_RECONSTRUCTION',JSON.stringify({actualWorkouts:4,workingSets:[8,8,4,8],bothDecisions:true,optimize:true,refresh:true,screenCommands:true,missingActualRefused:true,alteredConstraintsRefused:true,immutableHistory:true}));}
        assert.equal(w.plans[0].weeks.at(-1).status,'completed');
        if(superset)console.log('SUPERSET_COACH_RECOVERY_RESTORATION',JSON.stringify({sets:w.plans[0].weeks.map(w=>w.audit.workingSets),sessions:w.finishedWorkouts.length,receipts:w.coachingReceipts.length,rounds:[4,4,2,4]}));
        if(sequential)console.log('SEQUENTIAL_COACH_RECOVERY_RESTORATION',JSON.stringify({sets:w.plans[0].weeks.map(w=>w.audit.workingSets),sessions:w.finishedWorkouts.length,receipts:w.coachingReceipts.length,group:restored.sessions[0].executionGroups[0]}));
    }
    console.log('AUTOMATIC_RECOVERY_CONSTRUCTION_JOURNEY',JSON.stringify({sets:sequential?[7,7,4]:[8,8,4],first,second,recovery}));
});

for(const reviewed of [false,true])test('five-day 120-set ULPPL recovery retains all thirty visits, direct muscle dose and bounded duration'+(reviewed?' with saved reviewed targets':''),async()=>{
    const definitions=new Map(EXERCISES.map(e=>[e.id,e]));
    const rosters=[
        ['upper',['barbell_bench','chest_supported_row','neutral_pulldown','cable_lateral_raise','db_curl','cable_triceps']],
        ['lower',['back_squat','leg_press','seated_leg_curl','leg_extension','db_calf_raise','overhead_cable_triceps']],
        ['push',['incline_db_press','machine_press','cable_fly','db_lateral_raise','cable_triceps','overhead_cable_triceps']],
        ['pull',['neutral_pulldown','chest_supported_row','rear_delt_fly','db_rear_delt_raise','preacher_curl','cable_curl']],
        ['legs',['back_squat','hack_squat','seated_leg_curl','hip_thrust','leg_extension','db_calf_raise']]
    ];
    const days=rosters.map(([id])=>({id,intent:id,maximumSeconds:7200,overheadSeconds:420,maxVisits:8,maxBarbellVisits:2}));
    const visits=rosters.flatMap(([dayId,exercises])=>exercises.map(exerciseId=>{
        const ex=definitions.get(exerciseId);assert.ok(ex,exerciseId);
        const role=['barbell_bench','back_squat'].includes(exerciseId)?'primary_strength':
            exerciseId==='incline_db_press'?'secondary_strength':ex.flags.compound?'hypertrophy_compound':'hypertrophy_isolation';
        return {id:dayId+':'+exerciseId,dayId,exerciseId,role,requiredSets:4,minimumVisitSets:2,maximumSets:4,
            setupSeconds:role==='primary_strength'?405:role==='secondary_strength'?165:45,activeSeconds:35,
            restSeconds:roleRestSeconds(role,'hypertrophy_accumulation')};
    }));
    const direct=new Map();
    for(const v of visits)for(const [m,c] of Object.entries(definitions.get(v.exerciseId).muscles))
        if(c.credit===1)direct.set('direct.'+m,(direct.get('direct.'+m)??0)+4000);
    const athleteDoseBounds=[...direct].map(([id,dose])=>({id,min:dose,preferred:dose,max:dose,weight:1}));
    const input={policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,
        equipment:['barbell','rack','bench','dumbbell','cable','machine','leg_press'],
        allowBodyweight:false,excludedExerciseIds:['barbell_ohp','conventional_deadlift'],athleteDoseBounds,
        phases:[{id:'productive',phase:'hypertrophy_accumulation',weeks:2,days,visits,
            doseCurve:{entryPermille:1000,exitPermille:1000},minimumWorkingSets:120,maximumWorkingSets:120,
            minimumPreviousSetRatioPermille:1000,maximumPreviousSetRatioPermille:1000}]};
    const prefs={split:'ulppl',volumeApproach:'high_volume',focus:['chest','biceps','triceps']},empty={revision:0,plans:[]};
    const r=await reviewPlanOperation(empty,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'high',preferences:prefs,configuration:continuousPreset('auto_coach').configuration,
        construction:{kind:'explicit',preferences:prefs,input},calendar:{}});
    assert.equal(r.status,'operation_review',JSON.stringify(r));let w=(await accept(empty,r)).workspace;
    // Simulate a persisted plan with reviewed targets. The explicit
    // deterministic roster fixture precedes the automatic preference editor.
    const reviewedDoseBounds=athleteDoseBounds.filter(t=>['direct.chest','direct.biceps','direct.triceps'].includes(t.id))
        .map(({id,min,preferred,max})=>({id,min,preferred,max}));
    if(reviewed)w.plans[0].preferences.reviewedDoseBounds=structuredClone(reviewedDoseBounds);
    const renewalBounds=athleteDoseBounds.map(t=>reviewed&&reviewedDoseBounds.some(b=>b.id===t.id)?
        {...t,min:0,preferred:0,max:t.max+4000}:t);
    const dates=['2026-12-01','2026-12-02','2026-12-04','2026-12-05','2026-12-06',
        '2026-12-08','2026-12-09','2026-12-11','2026-12-12','2026-12-13',
        '2026-12-15','2026-12-16','2026-12-18','2026-12-19','2026-12-20','2026-12-22','2026-12-23','2026-12-25','2026-12-26','2026-12-27'];
    function train(i,miss){
        const p=w.plans[0],today=dates[i],next=calendarToday(p,today).next;
        const session=p.weeks.find(x=>x.id===next.weekId).sessions.find(s=>s.dayId===next.dayId);
        const start=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:next.id,workoutId:'high-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:session.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,
                attachmentId:'none',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5},calibrationLoad:100,
                ...(i>=15?{restoration:{approved:true,recoveryReceiptId:w.coachingReceipts.find(r=>r.weekId===p.weeks[2].id&&r.identity.slotId===e.slotId)?.receiptId,
                    productiveReceiptId:w.coachingReceipts.find(r=>r.weekId===p.weeks[1].id&&r.identity.slotId===e.slotId)?.receiptId}}:{})}))});
        assert.equal(start.status,'training_ready',JSON.stringify(start));w=start.workspace;
        const loads=w.activeWorkout.rows.filter(r=>r.kind==='working').map(r=>r.target.load);
        function apply(type,extra={}){
            const a=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
                event:{id:'e'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,
                    at:a.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
        }
        for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{load:row.target.load,unit:'lb',
            reps:miss&&row.kind==='working'?Math.max(1,row.target.reps-1):row.target.reps,
            rir:miss&&row.kind==='working'?0:row.target.rir}});
        apply('finish');return loads;
    }
    for(let i=0;i<10;i++)train(i,true);
    const before=structuredClone(w);
    const request={planId:'high',expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,
        targetPolicyVersion:'rewrite-v1',asOf:Date.parse(dates[10]+'T12:00Z'),
        recoveryConstraints:{blockId:'recovery',catalog:EXERCISES,equipment:input.equipment,
            allowBodyweight:false,excludedExerciseIds:input.excludedExerciseIds,days,athleteDoseBounds:renewalBounds}};
    if(reviewed){
        const missingTarget=structuredClone(request);
        missingTarget.recoveryConstraints.athleteDoseBounds=renewalBounds.filter(t=>t.id!==reviewedDoseBounds[0].id);
        const blocked=await reviewContinuousRenewal(w,missingTarget);
        assert.equal(blocked.status,'renewal_waiting',JSON.stringify(blocked));
        assert.equal(blocked.review,null);
        assert.equal(blocked.mayAutoApply,false);
        assert.equal(blocked.detail.review.detail.detail.reason,'SAVED_REVIEWED_DOSE_TARGET_REQUIRED');
    }
    const d=await reviewContinuousRenewal(w,request);assert.equal(d.status,'renewal_review_ready',JSON.stringify(d.detail));
    const rec=d.review.proposal.plan.weeks.at(-1),prior=w.plans[0].weeks.at(-1);
    assert.equal(rec.audit.workingSets,60);assert.equal(rec.audit.status,'pass');
    assert.deepEqual(rec.coachRecoveryDecision,{policyVersion:'coach-recovery-decision-v1',
        action:'review_recovery_week',sourceWeekId:prior.id,evidenceWeekIds:w.plans[0].weeks.map(x=>x.id),
        fromPhase:prior.phase,nextPhase:'recovery',asOf:request.asOf});
    assert.deepEqual(rec.sessions.map(s=>s.exercises.map(e=>[e.slotId,e.exerciseId])),
        prior.sessions.map(s=>s.exercises.map(e=>[e.slotId,e.exerciseId])));
    assert.ok(rec.sessions.every(s=>s.exercises.length===6&&s.exercises.every(e=>e.sets===2&&e.prescription.rir===5)));
    for(const t of rec.audit.ledgers)assert.equal(t.actual,direct.get(t.id)/2);
    if(reviewed){
        assert.deepEqual(d.review.proposal.plan.preferences.reviewedDoseBounds,reviewedDoseBounds);
        for(const t of reviewedDoseBounds){
            const ledger=rec.audit.ledgers.find(x=>x.id===t.id);
            assert.equal(ledger.min,Math.ceil(t.min/2));
            assert.equal(ledger.max,t.max);
        }
    }
    assert.ok(rec.audit.days.every((d,i)=>d.seconds<prior.audit.days[i].seconds&&d.seconds<=7200));
    const applied=await accept(w,d.review);assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    w=applied.workspace;assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
    assert.deepEqual(w.plans[0].weeks.slice(0,2),before.plans[0].weeks);
    const correction=(workspace,snapshot)=>{
        const row=snapshot.rows.find(r=>r.kind==='working'&&r.status==='performed');
        return {expectedWorkspaceRevision:workspace.revision,event:{id:'recovery-evidence-correction',
            workoutId:snapshot.workoutId,type:'correct_finished_actual',expectedRevision:snapshot.revision,
            at:snapshot.lastEventAt+1000,rowId:row.id,before:structuredClone(row.actual),
            actual:{...row.actual,reps:row.actual.reps+1}}};
    };
    const source=before.finishedWorkouts.at(-1);
    assert.equal(applyScheduledWorkoutEvent(before,correction(before,source)).status,'training_ready');
    const changedEvidence=applyScheduledWorkoutEvent(w,correction(w,source));
    assert.equal(changedEvidence.reason,'HISTORY_COACH_RECOVERY_REASSESSMENT_REQUIRED');
    assert.equal(changedEvidence.detail.status,'recovery_history_reassessment_unresolved');
    // Still a hard miss, so a one-rep correction within that class
    // leaves the exact original recovery assessment unchanged.
    const equivalent=correction(w,source);
    assert.ok(equivalent.event.before.reps>1);
    equivalent.event.actual.reps=equivalent.event.before.reps-1;
    const review=applyScheduledWorkoutEvent(w,equivalent);
    assert.equal(review.reason,'HISTORY_COACH_RECOVERY_REASSESSMENT_REQUIRED');
    assert.equal(review.detail.status,'recovery_history_reassessment_review',JSON.stringify(review.detail));
    const approved=structuredClone(equivalent);
    approved.event.recoveryReassessment={accepted:true,review:review.detail};
    const stale=structuredClone(approved);stale.event.recoveryReassessment.review.workspaceRevision++;
    assert.equal(applyScheduledWorkoutEvent(w,stale).reason,'HISTORY_COACH_RECOVERY_REASSESSMENT_REQUIRED');
    const corrected=applyScheduledWorkoutEvent(w,approved);
    assert.equal(corrected.status,'training_ready',JSON.stringify(corrected));
    assert.equal(corrected.correction.recoveryReassessmentPreserved,true);
    assert.equal(corrected.correction.notifyNewPR,false);
    assert.deepEqual(corrected.workspace.plans,w.plans);
    assert.equal(applyScheduledWorkoutEvent(JSON.parse(JSON.stringify(corrected.workspace)),approved).reason,'ALREADY_APPLIED');
    // Leave the control journey unchanged for the original restoration test.
    for(let i=10;i<15;i++)train(i,false);
    assert.equal(w.plans[0].weeks.at(-1).status,'completed');assert.equal(w.finishedWorkouts.length,15);
    const recoveryDone=structuredClone(w);
    const restoreRequest={planId:'high',expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,
        targetPolicyVersion:'rewrite-v1',asOf:Date.parse(dates[15]+'T12:00Z'),
        restorationConstraints:{blockId:'restored',weeks:2,catalog:EXERCISES,equipment:input.equipment,
            allowBodyweight:false,excludedExerciseIds:input.excludedExerciseIds,days,athleteDoseBounds:renewalBounds}};
    if(reviewed){
        const missingTarget=structuredClone(restoreRequest);
        missingTarget.restorationConstraints.athleteDoseBounds=renewalBounds.filter(t=>t.id!==reviewedDoseBounds[0].id);
        const blocked=await reviewContinuousRenewal(w,missingTarget);
        assert.notEqual(blocked.status,'renewal_review_ready');
        assert.equal(blocked.detail.review.detail.detail.reason,'SAVED_REVIEWED_DOSE_TARGET_REQUIRED');
    }
    const restored=await reviewContinuousRenewal(w,restoreRequest);
    assert.equal(restored.status,'renewal_review_ready',JSON.stringify(restored.detail));
    assert.equal(restored.action,'review_productive_restoration');
    const preview=restored.review.proposal.plan;
    assert.deepEqual(preview.weeks.map(x=>x.audit.workingSets),[120,120,60,120,120]);
    assert.deepEqual(preview.weeks[3].coachRecoveryDecision,{policyVersion:'coach-recovery-decision-v1',
        action:'review_productive_restoration',sourceWeekId:w.plans[0].weeks[2].id,
        evidenceWeekIds:w.plans[0].weeks.slice(-2).map(x=>x.id),
        fromPhase:'recovery',nextPhase:prior.phase,asOf:restoreRequest.asOf});
    assert.equal(preview.weeks[4].coachRecoveryDecision,undefined);
    assert.deepEqual(preview.weeks.slice(0,3),w.plans[0].weeks);
    for(const week of preview.weeks.slice(3)){
        assert.equal(week.audit.status,'pass');assert.equal(week.phase,prior.phase);
        assert.deepEqual(week.sessions.map(s=>s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets])),
            prior.sessions.map(s=>s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets])));
        for(const t of week.audit.ledgers)assert.equal(t.actual,direct.get(t.id));
        if(reviewed)for(const t of reviewedDoseBounds){
            const ledger=week.audit.ledgers.find(x=>x.id===t.id);
            assert.equal(ledger.min,t.min);
            assert.equal(ledger.max,t.max);
        }
        assert.ok(week.audit.days.every(d=>d.seconds<=7200));
    }
    const incomplete={...w,finishedWorkouts:w.finishedWorkouts.slice(0,-1)};
    assert.equal((await reviewContinuousRenewal(incomplete,restoreRequest)).detail.review.detail.reason,'RECOVERY_EXACT_REPLAY_REQUIRED');
    const tampered=structuredClone(w);tampered.coachingReceipts.at(-1).sets[0].reps+=1;
    const refused=await reviewContinuousRenewal(tampered,restoreRequest);
    assert.equal(refused.reason,'COACH_ASSESSMENT_UNRESOLVED',JSON.stringify(refused));
    assert.equal(refused.detail.reason,'COACH_WORKOUT_RECEIPT_REPAIR_REQUIRED');
    // Direct construction cannot bypass the early shared assessment.
    const directRestore=await reviewPlanOperation(tampered,{operation:'advance_continuous',
        sourcePlanId:'high',expectedWorkspaceRevision:tampered.revision,
        expectedPlanRevision:tampered.plans[0].revision,targetPolicyVersion:'rewrite-v1',
        predecessorWeekId:tampered.plans[0].weeks.at(-1).id,coachAction:'review_productive_restoration',
        asOf:restoreRequest.asOf,restorationConstraints:restoreRequest.restorationConstraints});
    assert.equal(directRestore.reason,'AUTOMATIC_RECOVERY_UNRESOLVED',JSON.stringify(directRestore));
    assert.equal(directRestore.detail.reason,'RECOVERY_EVIDENCE_OR_PERMISSION_REQUIRED');
    assert.equal(directRestore.detail.detail.reason,'COACH_WORKOUT_RECEIPT_REPAIR_REQUIRED');
    const acceptRestore=await accept(w,restored.review);
    assert.equal(acceptRestore.status,'operation_applied_for_persistence',JSON.stringify(acceptRestore));
    w=acceptRestore.workspace;
    assert.deepEqual(w.coachingReceipts,recoveryDone.coachingReceipts);
    const recoverySource=recoveryDone.finishedWorkouts.at(-1);
    assert.equal(applyScheduledWorkoutEvent(recoveryDone,correction(recoveryDone,recoverySource)).status,'training_ready');
    const returnCorrection=correction(w,recoverySource);
    const returnReview=applyScheduledWorkoutEvent(w,returnCorrection);
    assert.equal(returnReview.reason,'HISTORY_COACH_RECOVERY_REASSESSMENT_REQUIRED');
    assert.equal(returnReview.detail.status,'recovery_history_reassessment_review',JSON.stringify(returnReview.detail));
    assert.equal(returnReview.detail.decisions[0].decision.action,'review_productive_restoration');
    const wrongLoad=structuredClone(returnCorrection);wrongLoad.event.actual.load+=5;
    assert.equal(applyScheduledWorkoutEvent(w,wrongLoad).detail.reason,'RECOVERY_LOAD_OR_ADVERSE_EVIDENCE_CHANGED');
    returnCorrection.event.recoveryReassessment={accepted:true,review:returnReview.detail};
    const fixedReturn=applyScheduledWorkoutEvent(w,returnCorrection);
    assert.equal(fixedReturn.status,'training_ready',JSON.stringify(fixedReturn));
    assert.equal(fixedReturn.correction.recoveryReassessmentPreserved,true);
    assert.deepEqual(fixedReturn.workspace.plans,w.plans);
    const returnLoads=[];
    for(let i=15;i<20;i++)returnLoads.push(train(i,false));
    assert.equal(w.plans[0].weeks[3].status,'completed');
    assert.equal(w.finishedWorkouts.length,20);
    if(reviewed)assert.deepEqual(w.plans[0].preferences.reviewedDoseBounds,reviewedDoseBounds);
    assert.ok(returnLoads.every(a=>a.length===24));
    console.log('HIGH_VOLUME_RESTORATION_JOURNEY',JSON.stringify({reviewed,sets:preview.weeks.map(x=>x.audit.workingSets),
        retained:30,completedWorkouts:w.finishedWorkouts.length,returnLoadRange:[Math.min(...returnLoads.flat()),Math.max(...returnLoads.flat())]}));
    console.log('HIGH_VOLUME_RECOVERY_JOURNEY',JSON.stringify({sets:[120,120,60],retained:30,
        priorSeconds:prior.audit.days.map(d=>d.seconds),recoverySeconds:rec.audit.days.map(d=>d.seconds),receipts:w.coachingReceipts.length}));
});

test('bounded coach reduction can remove multiple sets from eligible work without violating protected slots or dose floors',async()=>{
    const high=construction();
    high.input.athleteDoseBounds.forEach(t=>{t.preferred=12000;t.max=12000;});
    const phase=high.input.phases[0];phase.minimumWorkingSets=24;phase.maximumWorkingSets=24;
    // This deliberately oversized synthetic accessory fixture needs time for all 24 sets.
    phase.days[0].maximumSeconds=3600;
    phase.visits.forEach(v=>{v.requiredSets=12;v.maximumSets=12;});
    const w=await start('auto_coach',high),plan=w.plans[0],exit=plan.weeks.at(-1);
    exit.protectedSlotIds=['upper:db_curl'];
    const template=structuredClone(high.input);template.phases[0].id='next';
    const before=structuredClone(w);
    const review=compileCoachAdaptation({plan,receipts:w.coachingReceipts,asOf:3000,
        action:'review_volume_reduction',template});
    assert.equal(review.status,'adaptation_compiled',JSON.stringify(review));
    assert.equal(review.evidence.originalSets,24);
    assert.equal(review.evidence.proposedSets,21);
    assert.deepEqual(review.evidence.changes,[{slotId:'upper:overhead_cable_triceps',before:12,after:9}]);
    assert.deepEqual(w,before);
    const operation=await reviewPlanOperation(w,req(w,'review_volume_reduction',{
        construction:{kind:'explicit',preferences,input:template}}));
    assert.equal(operation.status,'operation_review',JSON.stringify(operation));
    const appended=operation.proposal.plan.weeks.slice(2);
    assert.ok(appended.length>0);
    for(const week of appended){
        assert.equal(week.audit.status,'pass');
        assert.equal(week.audit.workingSets,21);
        assert.deepEqual(week.sessions[0].exercises.map(e=>[e.slotId,e.sets]).sort(),
            [['upper:db_curl',12],['upper:overhead_cable_triceps',9]]);
        assert.ok(week.audit.days.every(d=>d.seconds<=3600));
        assert.deepEqual(week.sessions[0].exercises.find(e=>e.slotId==='upper:db_curl'),
            exit.sessions[0].exercises.find(e=>e.slotId==='upper:db_curl'));
        assert.deepEqual(week.protectedSlotIds,['upper:db_curl']);
    }
    assert.deepEqual(operation.proposal.plan.weeks.slice(0,2),plan.weeks);
    const applied=await accept(w,operation);
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    assert.deepEqual(applied.workspace.coachingReceipts,w.coachingReceipts);
    assert.deepEqual(w,before);
    const conflict=structuredClone(template);
    conflict.phases[0].minimumPreviousDoseRatios.find(t=>t.id==='direct.triceps').permille=900;
    assert.equal(compileCoachAdaptation({plan,receipts:w.coachingReceipts,asOf:3000,
        action:'review_volume_reduction',template:conflict}).reason,'ADAPTATION_REVIEWED_DOSE_CONFLICT');
    const alternate=structuredClone(plan);delete alternate.weeks.at(-1).protectedSlotIds;
    const constrained=structuredClone(template);
    constrained.athleteDoseBounds.find(t=>t.id==='direct.biceps').min=12000;
    const redirected=compileCoachAdaptation({plan:alternate,receipts:w.coachingReceipts,asOf:3000,
        action:'review_volume_reduction',template:constrained});
    assert.equal(redirected.status,'adaptation_compiled',JSON.stringify(redirected));
    assert.deepEqual(redirected.evidence.changes,review.evidence.changes);
});

test('observed adaptation cannot bypass saved reviewed dose through a missing or weakened explicit template',async()=>{
    const initial=construction();
    initial.input.athleteDoseBounds.find(t=>t.id==='direct.biceps').min=4000;
    const w=await start('auto_coach',initial),plan=w.plans[0];
    // Synthetic persisted preference fixture: phase-local audited minimum
    // is 4 sets, with the saved full-curve band matching the source.
    plan.preferences.reviewedDoseBounds=[{id:'direct.biceps',min:4000,preferred:4000,max:6000}];
    const template=construction('next').input;
    const request={plan,receipts:w.coachingReceipts,asOf:3000,action:'review_volume_reduction',template};
    const before=structuredClone(w),review=compileCoachAdaptation(request);
    assert.equal(review.status,'adaptation_compiled',JSON.stringify(review));
    assert.deepEqual(review.evidence.changes,[{slotId:'upper:overhead_cable_triceps',before:4,after:3}]);
    assert.equal(review.input.athleteDoseBounds.find(t=>t.id==='direct.biceps').min,4000);
    const operation=await reviewPlanOperation(w,req(w,'review_volume_reduction',{
        construction:{kind:'explicit',preferences:plan.preferences,input:template}}));
    assert.equal(operation.status,'operation_review',JSON.stringify(operation));
    assert.ok(operation.proposal.plan.weeks.slice(2).every(week=>week.audit.ledgers.find(t=>t.id==='direct.biceps').actual===4000));
    assert.deepEqual(operation.proposal.plan.preferences,plan.preferences);
    assert.equal((await accept(w,operation)).status,'operation_applied_for_persistence');
    const omitted=structuredClone(template);
    omitted.athleteDoseBounds=omitted.athleteDoseBounds.filter(t=>t.id!=='direct.biceps');
    assert.equal(compileCoachAdaptation({...request,template:omitted}).reason,'SAVED_REVIEWED_DOSE_TARGET_REQUIRED');
    const tampered=structuredClone(plan);tampered.weeks.at(-1).audit.ledgers.find(t=>t.id==='direct.biceps').actual=3000;
    assert.equal(compileCoachAdaptation({...request,plan:tampered}).reason,'REVIEWED_DOSE_SOURCE_AUDIT_MISMATCH');
    const recovery=compileCoachAdaptation({...request,action:'review_recovery_week',template:construction('recovery',1).input});
    assert.equal(recovery.status,'adaptation_compiled',JSON.stringify(recovery));
    assert.equal(recovery.input.athleteDoseBounds.find(t=>t.id==='direct.biceps').min,2000);
    assert.deepEqual(w,before);
});


test('reviewed coach adaptations preserve source effort context rather than accepting template overrides',async()=>{
    const context={experience:'novice',volumeApproach:'high_volume'},initial=construction();
    initial.input.phases[0].visits.forEach(v=>v.effortContext=structuredClone(context));
    const w=await start('auto_coach',initial),before=structuredClone(w);
    for(const action of ['review_volume_reduction','review_recovery_week']){
        const c=construction('guarded-'+action,action==='review_recovery_week'?1:2);
        c.input.phases[0].visits.forEach(v=>v.effortContext={experience:'advanced',volumeApproach:'minimalist'});
        const r=await reviewPlanOperation(w,req(w,action,{construction:c}));
        assert.equal(r.status,'operation_review',JSON.stringify(r.detail));
        for(const week of r.proposal.plan.weeks.slice(2))for(const session of week.sessions)for(const e of session.exercises){
            assert.deepEqual(e.prescription.effortContext,context);
            assert.ok(e.prescription.rir>=(action==='review_recovery_week'?5:2));
        }
        if(action==='review_recovery_week'){
            const applied=await accept(w,r),next=applied.workspace,p=next.plans[0],recovery=p.weeks.at(-1);
            recovery.status='completed';
            for(const session of recovery.sessions)for(const e of session.exercises)
                next.coachingReceipts.push({planId:p.id,weekId:recovery.id,dayId:session.dayId,
                    identity:{slotId:e.slotId,exerciseId:e.exerciseId},receiptId:recovery.id+':'+e.slotId,
                    verified:true,completed:true,completedAt:2000,plannedWorkingSets:e.sets,
                    sets:Array.from({length:e.sets},(_,i)=>({position:i+1,status:'performed',
                        load:35,reps:e.prescription.reps[0],rir:5}))});
            const restored=await reviewPlanOperation(next,req(next,'review_productive_restoration',{
                construction:construction('guarded-restored',2)}));
            assert.equal(restored.status,'operation_review',JSON.stringify(restored.detail));
            assert.deepEqual(restored.proposal.plan.weeks.map(x=>x.audit.workingSets),[8,8,4,8,8]);
            assert.ok(restored.proposal.plan.weeks.slice(3).every(x=>x.sessions[0].exercises.every(e=>
                e.prescription.rir>=2&&e.prescription.effortContext?.experience==='novice')));
        }
    }
    assert.deepEqual(w,before);
    console.log('COACH_EFFORT_CONTEXT_CONTINUITY',JSON.stringify({context,actions:['reduction','recovery','restoration'],
        restoredSets:8,minimumProductiveRir:2}));
});

test('approved recovery suspends amplifiers and restores the same productive protocol and straight dose',async()=>{
    const c=construction();
    for(const [i,source] of ['automatic','authored'].entries())Object.assign(c.input.phases[0].visits[i],{
        techniqueType:i===0?'myo_reps':'lengthened_partials',techniquePhase:'hypertrophy_accumulation',
        techniqueExperience:'advanced',techniqueSource:source});
    const w=await start('auto_coach',c),original=structuredClone(w);
    const baseline=w.plans[0].weeks.at(-1),baselineRows=baseline.sessions[0].exercises;
    const r=await reviewPlanOperation(w,req(w,'review_recovery_week'));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const recovery=r.proposal.plan.weeks.at(-1);
    assert.equal(recovery.audit.workingSets,4);
    assert.ok(recovery.sessions[0].exercises.every(e=>!e.prescription.advancedTechnique));
    assert.equal(r.proposal.transition.adaptation.techniqueChanges.length,2);
    assert.ok(r.proposal.transition.adaptation.techniqueChanges.every(x=>x.action==='suspend'&&x.reason==='RECOVERY_WEEK'));
    assert.equal(r.proposal.diff[0].amplifiers.before,2);
    assert.equal(r.proposal.diff[0].amplifiers.after,0);
    assert.deepEqual(w,original);
    const next=(await accept(w,r)).workspace,p=next.plans[0],completed=p.weeks.at(-1);
    completed.status='completed';
    for(const e of completed.sessions[0].exercises)next.coachingReceipts.push({
        planId:p.id,weekId:completed.id,dayId:'upper',identity:{slotId:e.slotId,exerciseId:e.exerciseId},
        receiptId:completed.id+':'+e.slotId,verified:true,completed:true,completedAt:2000,plannedWorkingSets:e.sets,
        sets:Array.from({length:e.sets},(_,i)=>({position:i+1,status:'performed',load:35,reps:e.prescription.reps[0],rir:5}))});
    const restored=await reviewPlanOperation(next,req(next,'review_productive_restoration',{construction:construction('restored-amplifiers',2)}));
    assert.equal(restored.status,'operation_review',JSON.stringify(restored));
    for(const week of restored.proposal.plan.weeks.slice(3)){
        assert.equal(week.audit.workingSets,8);
        for(const e of week.sessions[0].exercises){
            const old=baselineRows.find(x=>x.slotId===e.slotId);
            assert.deepEqual(e.prescription.advancedTechnique,old.prescription.advancedTechnique);
            assert.deepEqual(e.prescription.techniqueContext,old.prescription.techniqueContext);
        }
    }
    assert.ok(restored.proposal.transition.adaptation.techniqueChanges.every(x=>x.action==='restore'));
    assert.equal(restored.proposal.diff[0].amplifiers.before,0);
    assert.equal(restored.proposal.diff[0].amplifiers.after,2);
    assert.equal((await accept(next,restored)).status,'operation_applied_for_persistence');
    const ambiguous=structuredClone(w);
    delete ambiguous.plans[0].weeks.at(-1).sessions[0].exercises[0].prescription.techniqueContext;
    const refused=await reviewPlanOperation(ambiguous,req(ambiguous,'review_recovery_week'));
    assert.equal(refused.detail.reason,'AMPLIFIER_ADAPTATION_CONTEXT_REQUIRED');
});

test('one-set dose experiment appends an audited executable week after four actual stalled exposures',async()=>{
    const {initial,construction:c,workspace:w}=await createVolumeFixtureBaseline();
    const next=construction('experiment-next',1);
    next.input.phases[0].visits[0].maximumSets=5;
    const request=req(w,'review_maintain_structure',{asOf:Date.parse('2026-12-25T12:00Z'),construction:next,
        volumeExperiment:{target:'direct.biceps',selectedSlotId:'upper:db_curl',
            feedback:{target:'direct.biceps',weekId:w.plans[0].weeks.at(-1).id,recovery:'adequate',
                discomfort:'none',availableTime:true,wantsDoseExperiment:true}}});
    const before=structuredClone(w),r=await reviewPlanOperation(w,request);
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    assert.equal(r.mayAutoApply,false);
    // Build the candidate capacity from the same saved productive limits;
    // reuse actual stalled exposures rather than generating another fixture.
    const evidence=reviewVolumeExperiment({workspace:w,planId:'p1',catalog:EXERCISES,asOf:request.asOf,
        target:request.volumeExperiment.target,feedback:request.volumeExperiment.feedback});
    assert.equal(evidence.status,'volume_experiment_review',JSON.stringify(evidence));
    const original=deriveProductiveRenewalConstraints(w.plans[0].weeks.at(-1),EXERCISES,c.input.athleteDoseBounds);
    assert.equal(original.status,'productive_renewal_constraints_ready',JSON.stringify(original));
    const template=structuredClone(next);template.input.phases[0].visits=original.visits;
    template.input.phases[0].days=original.common.days;
    template.input.athleteDoseBounds=original.common.athleteDoseBounds;
    const browserInputs={status:'renewal_inputs_ready',templates:{review_maintain_structure:template}};
    const alternative=deriveVolumeExperimentTemplate(browserInputs,evidence.candidates.find(x=>x.slotId==='upper:db_curl'));
    assert.equal(alternative.status,'volume_experiment_template_ready',JSON.stringify(alternative));
    assert.deepEqual(alternative.template.input.phases[0].visits.map(v=>v.maximumSets),[5,4]);
    assert.deepEqual(alternative.template.input.athleteDoseBounds,template.input.athleteDoseBounds);
    const browserReview=await reviewPlanOperation(w,{...request,construction:alternative.template});
    assert.equal(browserReview.status,'operation_review',JSON.stringify(browserReview));
    assert.deepEqual(browserReview.proposal.plan.weeks.at(-1).sessions,r.proposal.plan.weeks.at(-1).sessions);
    const proposed=r.proposal.plan.weeks.at(-1);
    assert.equal(proposed.audit.workingSets,9);
    assert.deepEqual(proposed.sessions[0].exercises.map(e=>e.sets),[5,4]);
    assert.deepEqual(r.proposal.transition.adaptation.changes,[{slotId:'upper:db_curl',before:4,after:5}]);
    assert.deepEqual(w,before);
    assert.equal((await accept(w,r)).status,'operation_applied_for_persistence');
    const capped=structuredClone(request);capped.construction.input.athleteDoseBounds[0].max=4000;
    assert.equal((await reviewPlanOperation(w,capped)).detail.reason,'ADAPTATION_REVIEWED_DOSE_CONFLICT');
    assert.equal(proposed.constructionLimits.days[0].maximumSeconds,1800);
    const relaxed=structuredClone(request);relaxed.construction.input.phases[0].days[0].maximumSeconds=1801;
    assert.equal((await reviewPlanOperation(w,relaxed)).detail.reason,'EXPERIMENT_CONSTRAINT_RELAXATION');
    const tight=structuredClone(request);tight.construction.input.phases[0].days[0].maximumSeconds=proposed.audit.days[0].seconds-1;
    assert.notEqual((await reviewPlanOperation(w,tight)).status,'operation_review');
    const legacy=structuredClone(w);delete legacy.plans[0].weeks.at(-1).constructionLimits;
    assert.equal((await reviewPlanOperation(legacy,request)).detail.reason,'EXPERIMENT_ORIGINAL_CONSTRAINTS_REQUIRED');
    const noConsent=structuredClone(request);noConsent.volumeExperiment.feedback.wantsDoseExperiment=false;
    assert.equal((await reviewPlanOperation(w,noConsent)).reason,'VOLUME_EXPERIMENT_EVIDENCE_REQUIRED');
    const renewal=await reviewContinuousRenewal(w,{planId:'p1',expectedWorkspaceRevision:w.revision,
        expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',asOf:request.asOf,
        templates:{review_maintain_structure:construction('maintain',1),review_volume_experiment:next},
        volumeExperiment:request.volumeExperiment});
    assert.equal(renewal.status,'renewal_review_ready',JSON.stringify(renewal));
    assert.equal(renewal.review.proposal.plan.weeks.at(-1).audit.workingSets,8);
    assert.equal(renewal.experimentReview.status,'operation_review',JSON.stringify(renewal.experimentReview));
    assert.equal(renewal.experimentReview.approvalFingerprint,r.approvalFingerprint);
    // Exercise the actual browser screen command and transaction owner, using
    // a serialized CAS adapter over the same eight-workout regression journey.
    // This is not a claim of physical browser IndexedDB or rendered DOM acceptance.
    let serial=0;
    function screenFixture(source,asOf){
        let persisted=JSON.stringify(source),writes=0;
        const store={read:async()=>JSON.parse(persisted),compareAndSwap:async(expected,next)=>{
            const current=JSON.parse(persisted);
            if(current.revision!==expected.revision||await fingerprint(current)!==expected.fingerprint)return false;
            persisted=JSON.stringify(next);writes++;return true;
        }};
        const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
            today:()=>new Date(asOf).toISOString().slice(0,10),clock:()=>({wallMs:asOf}),newId:()=> 'volume-ui-'+(++serial)});
        return {store,open,writes:()=>writes};
    }
    const fixture=screenFixture(w,request.asOf),volumeUI=fixture.open();
    assert.equal((await volumeUI.read()).status,'training_screen_ready');
    const selection={...structuredClone(request.volumeExperiment),disposition:'increase'};
    delete selection.selectedSlotId;
    const candidates=await volumeUI.reviewVolumeChange({workspaceRevision:w.revision,selection});
    assert.equal(candidates.status,'volume_candidates_ready',JSON.stringify(candidates));
    assert.equal(fixture.writes(),0);
    assert.equal((await volumeUI.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint})).status,'training_screen_unresolved');
    const proposedUI=await volumeUI.reviewVolumeChange({workspaceRevision:w.revision,
        selection:{...candidates.selection,selectedSlotId:'upper:db_curl'}});
    assert.equal(proposedUI.status,'operation_review',JSON.stringify(proposedUI));
    assert.deepEqual(proposedUI.proposal.plan.weeks.at(-1).sessions,r.proposal.plan.weeks.at(-1).sessions);
    assert.equal(fixture.writes(),0);
    assert.equal((await volumeUI.acceptPlanSettings({accepted:true,fingerprint:'wrong'})).status,'training_screen_unresolved');
    const savedUI=await volumeUI.acceptPlanSettings({accepted:true,fingerprint:proposedUI.approvalFingerprint});
    assert.equal(savedUI.status,'transaction_committed',JSON.stringify(savedUI));
    assert.equal(fixture.writes(),1);
    const cold=fixture.open();assert.equal((await cold.read()).status,'training_screen_ready');
    let experiment=await fixture.store.read();
    assert.deepEqual(experiment.coachingReceipts,w.coachingReceipts);
    assert.deepEqual(experiment.plans[0].weeks.slice(0,-1),w.plans[0].weeks);
    const experimentWeek=experiment.plans[0].weeks.at(-1);
    assert.equal(experimentWeek.volumeExperiment.baselineMilliSets,4000);
    assert.equal(experimentWeek.volumeExperiment.proposedMilliSets,5000);
    assert.deepEqual(experimentWeek.volumeExperiment.baselineWeekIds,w.plans[0].weeks.map(x=>x.id));
    const historyCorrection=(workspace,index)=>{
        const snap=workspace.finishedWorkouts[index],row=snap.rows.find(x=>x.kind==='working'&&x.status==='performed');
        return {expectedWorkspaceRevision:workspace.revision,event:{id:'volume-history-correction',
            workoutId:snap.workoutId,type:'correct_finished_actual',expectedRevision:snap.revision,
            at:snap.lastEventAt+1000,rowId:row.id,before:structuredClone(row.actual),
            actual:{...row.actual,reps:row.actual.reps+1}}};
    };
    const unapproved=applyScheduledWorkoutEvent(w,historyCorrection(w,0));
    assert.equal(unapproved.status,'training_ready',JSON.stringify(unapproved));
    const prior=structuredClone(experiment);
    assert.equal(applyScheduledWorkoutEvent(experiment,historyCorrection(experiment,0)).reason,
        'HISTORY_VOLUME_DECISION_REASSESSMENT_REQUIRED');
    assert.deepEqual(experiment,prior);
    const outcomeArgs={planId:'p1',catalog:EXERCISES};
    assert.equal(reviewVolumeExperimentOutcome({...outcomeArgs,workspace:experiment,
        asOf:request.asOf}).outcome,'collecting_followup');
    for(let j=0;j<4;j++){
        const today=new Date(Date.parse('2026-12-29T00:00Z')+j*7*86400000).toISOString().slice(0,10);
        experiment=await completeVolumeFixtureWorkout(experiment,today,'followup-'+j,w);
        const asOf=Date.parse(today+'T23:00Z'),outcome=reviewVolumeExperimentOutcome({
            ...outcomeArgs,workspace:experiment,asOf});
        assert.equal(outcome.completedFollowupWeeks,j+1);
        if(j<3){
            assert.equal(outcome.outcome,'collecting_followup');
            const blocked=reviewVolumeExperiment({...outcomeArgs,workspace:experiment,asOf,
                target:'direct.biceps',feedback:{...request.volumeExperiment.feedback,
                    weekId:experiment.plans[0].weeks.at(-1).id}});
            assert.equal(blocked.reason,'PRIOR_VOLUME_EXPERIMENT_REVIEW_REQUIRED');
            const continuation=construction('followup-block-'+j,1);
            continuation.input.phases[0].visits[0].maximumSets=5;
            const renewal=await reviewPlanOperation(experiment,req(experiment,'review_maintain_structure',{
                construction:continuation,asOf}));
            assert.equal(renewal.status,'operation_review',JSON.stringify(renewal));
            experiment=(await accept(experiment,renewal)).workspace;
        }else{
            assert.equal(outcome.outcome,'no_sustained_matched_improvement',JSON.stringify(outcome));
            assert.deepEqual(outcome.observedMilliSets,[4000,4000,4000,4000,5000,5000,5000,5000]);
            assert.equal(outcome.slots[0].matchedWorkingSets,4);
            assert.deepEqual(outcome.slots[0].gains,[[],[],[],[]]);
            assert.equal(outcome.measuredCausality,false);
            const openEdit=applyScheduledWorkoutEvent(experiment,historyCorrection(experiment,7));
            assert.equal(openEdit.status,'training_ready',JSON.stringify(openEdit));
            assert.deepEqual(openEdit.workspace.plans,experiment.plans);
            const renewed=await reviewContinuousRenewal(experiment,{
                planId:'p1',expectedWorkspaceRevision:experiment.revision,
                expectedPlanRevision:experiment.plans[0].revision,targetPolicyVersion:'rewrite-v1',asOf,
                templates:{review_maintain_structure:{...structuredClone(next),
                    input:{...structuredClone(next.input),phases:[{...structuredClone(next.input.phases[0]),id:'after-experiment'}]}}}});
            assert.equal(renewed.status,'renewal_review_ready',JSON.stringify(renewed));
            assert.deepEqual(renewed.experimentOutcome,outcome);
            const decisionRequest={operation:'resolve_volume_experiment',sourcePlanId:'p1',
                expectedWorkspaceRevision:experiment.revision,expectedPlanRevision:experiment.plans[0].revision,
                targetPolicyVersion:'rewrite-v1',catalog:EXERCISES,asOf,decision:{
                    experimentWeekId:experimentWeek.id,disposition:'retain_current_dose',confirmed:true,
                    weekId:experiment.plans[0].weeks.at(-1).id,recovery:'adequate',discomfort:'none'}};
            // Reuse the eight actual workout weeks: verify the same real
            // outcome and exact approval through the browser screen adapter.
            const decisionFixture=screenFixture(experiment,asOf),ui=decisionFixture.open();
            const screen=await ui.read();
            assert.equal(screen.status,'training_screen_ready',JSON.stringify(screen));
            const report=await ui.readVolumeExperiment({workspaceRevision:experiment.revision});
            assert.equal(report.status,'volume_experiment_view_ready',JSON.stringify(report));
            assert.deepEqual(report.outcome,outcome);
            assert.equal(report.decision,null);
            const decision=await ui.reviewPlanSettings({workspaceRevision:experiment.revision,
                kind:'resolve_volume_experiment',decision:decisionRequest.decision});
            assert.equal(decision.status,'operation_review',JSON.stringify(decision));
            assert.equal(decision.mayAutoApply,false);
            assert.equal(decisionFixture.writes(),0);
            const retained=await ui.acceptPlanSettings({accepted:true,fingerprint:decision.approvalFingerprint});
            assert.equal(retained.status,'transaction_committed',JSON.stringify(retained));
            assert.equal(decisionFixture.writes(),1);
            const reopened=await decisionFixture.store.read(),coldDecision=decisionFixture.open();
            assert.equal((await coldDecision.read()).status,'training_screen_ready');
            const coldReport=await coldDecision.readVolumeExperiment({workspaceRevision:reopened.revision});
            assert.equal(coldReport.decision?.disposition,'retain_current_dose');
            assert.deepEqual(reopened.plans[0].weeks,experiment.plans[0].weeks);
            assert.deepEqual(reopened.coachingReceipts,experiment.coachingReceipts);
            assert.equal(reopened.plans[0].volumeExperimentDecisions[0].disposition,'retain_current_dose');
            assert.equal(reopened.plans[0].volumeExperimentDecisions[0].outcome.outcome,'no_sustained_matched_improvement');
            // Register I19, A069: correcting a follow-up actual after the
            // decision keeps the recorded decision and asks for a fresh one.
            const corrected=applyScheduledWorkoutEvent(reopened,historyCorrection(reopened,7));
            assert.equal(corrected.status,'training_ready',JSON.stringify(corrected).slice(0,400));
            const recomputed=reviewVolumeExperimentOutcome({...outcomeArgs,workspace:corrected.workspace,asOf});
            assert.notDeepEqual(recomputed,outcome);
            assert.deepEqual(corrected.workspace.plans[0].volumeExperimentDecisions,reopened.plans[0].volumeExperimentDecisions);
            const fresh=await reviewPlanOperation(corrected.workspace,{...decisionRequest,
                expectedWorkspaceRevision:corrected.workspace.revision,expectedPlanRevision:corrected.workspace.plans[0].revision});
            assert.equal(fresh.status,'operation_review',JSON.stringify(fresh).slice(0,400));
            assert.equal(fresh.mayAutoApply,false);
            const again=await reviewPlanOperation(reopened,{...decisionRequest,
                expectedWorkspaceRevision:reopened.revision,expectedPlanRevision:reopened.plans[0].revision});
            assert.equal(again.detail.reason,'EXPERIMENT_ALREADY_RESOLVED');
            const unconfirmed=structuredClone(decisionRequest);unconfirmed.decision.confirmed=false;
            assert.equal((await reviewPlanOperation(experiment,unconfirmed)).reason,'VOLUME_DECISION_UNRESOLVED');
            const staleDecision=structuredClone(experiment);staleDecision.revision++;
            assert.equal((await accept(staleDecision,decision)).reason,'STALE_REVIEW');
            const reverseTemplate=construction('reverse-experiment',1);
            reverseTemplate.input.phases[0].visits[0].maximumSets=5;
            const reversalRequest=req(experiment,'review_maintain_structure',{
                construction:reverseTemplate,asOf,volumeExperiment:{disposition:'reverse',
                    target:'direct.biceps',selectedSlotId:'upper:db_curl',feedback:{
                        target:'direct.biceps',weekId:experiment.plans[0].weeks.at(-1).id,
                        reviewedExperimentWeekId:experimentWeek.id,wantsDoseReversal:true}}});
            const snapshot=structuredClone(experiment);
            const reversal=await reviewPlanOperation(experiment,reversalRequest);
            assert.equal(reversal.status,'operation_review',JSON.stringify(reversal));
            const reversedWeek=reversal.proposal.plan.weeks.at(-1);
            assert.equal(reversedWeek.audit.workingSets,8);
            assert.deepEqual(reversedWeek.sessions[0].exercises.map(e=>e.sets),[4,4]);
            assert.equal(reversedWeek.volumeExperimentResolution.experimentWeekId,experimentWeek.id);
            assert.equal(reversedWeek.volumeExperimentResolution.disposition,'reverse');
            assert.equal(reversal.mayAutoApply,false);
            const noConsent=structuredClone(reversalRequest);
            noConsent.volumeExperiment.feedback.wantsDoseReversal=false;
            assert.equal((await reviewPlanOperation(experiment,noConsent)).reason,'VOLUME_EXPERIMENT_EVIDENCE_REQUIRED');
            const wrongSlot=structuredClone(reversalRequest);wrongSlot.volumeExperiment.selectedSlotId='upper:overhead_cable_triceps';
            assert.equal((await reviewPlanOperation(experiment,wrongSlot)).reason,'VOLUME_EXPERIMENT_EVIDENCE_REQUIRED');
            const protectedDose=structuredClone(experiment);
            protectedDose.plans[0].weeks.at(-1).protectedSlotIds=['upper:db_curl'];
            assert.equal((await reviewPlanOperation(protectedDose,reversalRequest)).reason,'VOLUME_EXPERIMENT_EVIDENCE_REQUIRED');
            const reversalFixture=screenFixture(experiment,asOf),reverseUI=reversalFixture.open();
            assert.equal((await reverseUI.read()).status,'training_screen_ready');
            const reverseSelection=structuredClone(reversalRequest.volumeExperiment);delete reverseSelection.selectedSlotId;
            const reverseOptions=await reverseUI.reviewVolumeChange({workspaceRevision:experiment.revision,selection:reverseSelection});
            assert.equal(reverseOptions.status,'volume_candidates_ready',JSON.stringify(reverseOptions));
            assert.equal(reversalFixture.writes(),0);
            const reverseReview=await reverseUI.reviewVolumeChange({workspaceRevision:experiment.revision,
                selection:{...reverseOptions.selection,selectedSlotId:'upper:db_curl'}});
            assert.equal(reverseReview.status,'operation_review',JSON.stringify(reverseReview));
            assert.deepEqual(reverseReview.proposal.plan.weeks.at(-1).sessions,reversedWeek.sessions);
            const accepted=await reverseUI.acceptPlanSettings({accepted:true,fingerprint:reverseReview.approvalFingerprint});
            assert.equal(accepted.status,'transaction_committed',JSON.stringify(accepted));
            assert.equal(reversalFixture.writes(),1);
            const coldReverse=reversalFixture.open();assert.equal((await coldReverse.read()).status,'training_screen_ready');
            assert.equal((await coldReverse.readVolumeExperiment({workspaceRevision:accepted.workspace.revision})).reversalPendingOrRecorded,true);
            assert.deepEqual(accepted.workspace.plans[0].weeks.slice(0,-1),experiment.plans[0].weeks);
            assert.deepEqual(accepted.workspace.coachingReceipts,experiment.coachingReceipts);
            assert.equal(applyScheduledWorkoutEvent(accepted.workspace,historyCorrection(accepted.workspace,7)).reason,
                'HISTORY_VOLUME_DECISION_REASSESSMENT_REQUIRED');
            assert.deepEqual(experiment,snapshot);
        }
    }
    const stale=structuredClone(w);stale.revision++;
    assert.equal((await accept(stale,r)).reason,'STALE_REVIEW');
});

test('reviewed longer accessory rest survives recovery and restoration without template overrides',async()=>{
    const initial=construction();
    Object.assign(initial.input.phases[0].visits[0],{restSeconds:120,reviewedRestSeconds:120});
    const w=await start('auto_coach',initial),before=structuredClone(w);
    const reduction=await reviewPlanOperation(w,req(w));
    assert.equal(reduction.status,'operation_review',JSON.stringify(reduction));
    assert.ok(reduction.proposal.plan.weeks.slice(2).every(x=>x.sessions[0].exercises[0].prescription.restSeconds===120));
    const r=await reviewPlanOperation(w,req(w,'review_recovery_week'));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const recovery=r.proposal.plan.weeks.at(-1);
    assert.equal(recovery.sessions[0].exercises[0].prescription.restSeconds,120);
    assert.equal(recovery.sessions[0].exercises[0].prescription.rir,5);
    assert.equal(recovery.audit.workingSets,4);
    const applied=await accept(w,r);assert.equal(applied.status,'operation_applied_for_persistence');
    const next=JSON.parse(JSON.stringify(applied.workspace)),p=next.plans[0],week=p.weeks.at(-1);
    week.status='completed';
    for(const session of week.sessions)for(const e of session.exercises)
        next.coachingReceipts.push({planId:p.id,weekId:week.id,dayId:session.dayId,
            identity:{slotId:e.slotId,exerciseId:e.exerciseId},receiptId:week.id+':'+e.slotId,
            verified:true,completed:true,completedAt:2000,plannedWorkingSets:e.sets,
            sets:Array.from({length:e.sets},(_,i)=>({position:i+1,status:'performed',
                load:35,reps:e.prescription.reps[0],rir:5}))});
    const restored=await reviewPlanOperation(next,req(next,'review_productive_restoration',{construction:construction('restored',2)}));
    assert.equal(restored.status,'operation_review',JSON.stringify(restored));
    for(const week of restored.proposal.plan.weeks.slice(3)){
        assert.equal(week.audit.workingSets,8);
        const p=week.sessions[0].exercises[0].prescription;
        assert.equal(p.restSeconds,120);
        assert.equal(p.restAdjustment.referenceSeconds,90);
    }
    const override=req(w,'review_recovery_week');
    Object.assign(override.construction.input.phases[0].visits[0],{restSeconds:150,reviewedRestSeconds:150});
    assert.equal((await reviewPlanOperation(w,override)).detail.reason,'REVIEWED_REST_CONTINUITY_CONFLICT');
    assert.deepEqual(w,before);
});

test('recorded exercise choice survives actual continuous renewal and permits only explicit re-swap',async()=>{
    const empty={revision:0,plans:[]},initial=construction();
    const made=await reviewPlanOperation(empty,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:continuousPreset('guided').configuration,
        construction:initial,calendar:{}});
    assert.equal(made.status,'operation_review',JSON.stringify(made));
    let w=(await accept(empty,made)).workspace;
    const chosen=structuredClone(initial);chosen.input.phases[0].visits[0].exerciseId='cable_curl';
    const scope=w.plans[0].weeks.map(x=>x.id),swap=await reviewPlanOperation(w,{
        operation:'swap_exercise',expectedWorkspaceRevision:w.revision,sourcePlanId:'p1',
        expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',scopeWeekIds:scope,
        construction:chosen,exerciseSwap:{weekIds:scope,dayId:'upper',slotId:'upper:db_curl',
            exerciseId:'cable_curl',asOf:Date.parse('2026-12-01T12:00Z')}});
    assert.equal(swap.status,'operation_review',JSON.stringify(swap));
    const swapped=await accept(w,swap);
    assert.equal(swapped.status,'operation_applied_for_persistence',JSON.stringify(swapped));w=swapped.workspace;
    for(const [i,today] of ['2026-12-01','2026-12-08'].entries()){
        const p=w.plans[0],entry=calendarToday(p,today).next,session=p.weeks.find(x=>x.id===entry.weekId).sessions[0];
        const issued=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:entry.id,workoutId:'ownership-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:session.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5},calibrationLoad:50}))});
        assert.equal(issued.status,'training_ready',JSON.stringify(issued));w=issued.workspace;
        function apply(type,extra={}){
            const a=w.activeWorkout,result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
                event:{id:'e'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify(result));w=result.workspace;
        }
        for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{
            load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
        apply('finish');
    }
    const asOf=Date.parse('2026-12-15T12:00Z');
    for(const [i,snapshot] of w.finishedWorkouts.entries()){
        const event={id:'ownership-feedback-'+i,workoutId:snapshot.workoutId,slotId:'upper:db_curl',
            at:snapshot.finishedAt+1000,previousEventId:null,feedback:{stimulus:'low',fatigue:'high'}};
        const recorded=applyExerciseFeedback(w,{expectedWorkspaceRevision:w.revision,event});
        assert.equal(recorded.status,'training_ready',JSON.stringify(recorded));w=recorded.workspace;
    }
    const observed=reviewExerciseEffectiveness({workspace:w,planId:'p1',asOf});
    assert.equal(observed.status,'effectiveness_review',JSON.stringify(observed));
    const curl=observed.exercises.find(e=>e.identity.exerciseId==='cable_curl');
    assert.equal(curl.exposures,2);
    assert.equal(curl.feedback.reportedExposures,2);
    assert.equal(curl.flag,'review_reported_fatigue');
    assert.equal(observed.mayAutoApply,false);
    assert.equal(observed.measuredMuscleGrowth,false);
    assert.equal(observed.exercises.find(e=>e.identity.exerciseId==='overhead_cable_triceps').feedback.reportedExposures,0);
    const tampered=structuredClone(w);tampered.coachingReceipts[0].sets[0].reps++;
    assert.equal(reviewExerciseEffectiveness({workspace:tampered,planId:'p1',asOf}).reason,'EXACT_RECEIPT_REPLAY_REQUIRED');
    const future=applyExerciseFeedback(w,{expectedWorkspaceRevision:w.revision,event:{
        id:'future-feedback-correction',workoutId:w.finishedWorkouts[1].workoutId,slotId:'upper:db_curl',
        at:asOf+1000,previousEventId:'ownership-feedback-1',feedback:null}});
    assert.equal(future.status,'training_ready');
    assert.equal(reviewExerciseEffectiveness({workspace:future.workspace,planId:'p1',asOf}).exercises.find(e=>e.identity.exerciseId==='cable_curl').flag,'review_reported_fatigue');
    assert.equal(reviewExerciseEffectiveness({workspace:future.workspace,planId:'p1',asOf:asOf+1000}).exercises.find(e=>e.identity.exerciseId==='cable_curl').flag,'no_specific_review_signal');
    const next=construction('ownership-renewal',2);next.input.phases[0].visits[0].exerciseId='cable_curl';
    const decision=await reviewContinuousRenewal(w,{...renewalRequest(w),asOf,templates:{review_maintain_structure:next}});
    assert.equal(decision.status,'renewal_review_ready',JSON.stringify(decision.detail));
    assert.equal(decision.action,'review_maintain_structure');
    assert.deepEqual(decision.exerciseEffectiveness,observed);
    assert.equal(decision.mayAutoApply,false);

    const renewal=await reviewPlanOperation(w,req(w,'review_maintain_structure',{
        construction:next,asOf:Date.parse('2026-12-15T12:00Z')}));
    assert.equal(renewal.status,'operation_review',JSON.stringify(renewal));
    const appended=renewal.proposal.plan.weeks.slice(2);
    for(const week of appended){
        assert.deepEqual(week.protectedSlotIds,['upper:db_curl']);
        assert.deepEqual(week.exerciseSwapSelections,[{policyVersion:'exercise-swap-selection-v1',
            slotId:'upper:db_curl',exerciseId:'cable_curl'}]);
    }
    const renewed=await accept(w,renewal);assert.equal(renewed.status,'operation_applied_for_persistence');
    const reopened=JSON.parse(JSON.stringify(renewed.workspace));
    assert.deepEqual(reopened.finishedWorkouts,w.finishedWorkouts);
    assert.deepEqual(reopened.coachingReceipts,w.coachingReceipts);
    assert.deepEqual(reopened.plans[0].weeks.slice(0,2),w.plans[0].weeks);
    const ids=appended.map(x=>x.id),template=structuredClone(chosen);
    template.input.phases.push({...structuredClone(next.input.phases[0]),visits:structuredClone(initial.input.phases[0].visits)});
    const request={operation:'swap_exercise',expectedWorkspaceRevision:reopened.revision,sourcePlanId:'p1',
        expectedPlanRevision:reopened.plans[0].revision,targetPolicyVersion:'rewrite-v1',scopeWeekIds:ids,
        construction:template,exerciseSwap:{weekIds:ids,dayId:'upper',slotId:'upper:db_curl',
            exerciseId:'db_curl',asOf:Date.parse('2026-12-15T12:00Z')}};
    assert.equal((await reviewPlanOperation(reopened,request)).reason,'ELIGIBLE_SWAP_REVIEW_REQUIRED');
    request.exerciseSwap.replaceRecordedExerciseId='cable_curl';
    const again=await reviewPlanOperation(reopened,request);
    assert.equal(again.status,'operation_review',JSON.stringify(again));
    const accepted=await accept(reopened,again);assert.equal(accepted.status,'operation_applied_for_persistence');
    assert.deepEqual(accepted.workspace.finishedWorkouts,w.finishedWorkouts);
    assert.deepEqual(accepted.workspace.plans[0].weeks.slice(0,2),w.plans[0].weeks);
    assert.ok(accepted.workspace.plans[0].weeks.slice(2).every(x=>x.exerciseSwapSelections[0].exerciseId==='db_curl'));
});

test('flagged automatic amplifier can be suspended by exact reviewed consent without cutting straight-set work',async()=>{
    const initial=construction(),empty={revision:0,plans:[]};
    Object.assign(initial.input.phases[0].visits[1],{techniqueType:'lengthened_partials',
        techniquePhase:'hypertrophy_accumulation',techniqueExperience:'advanced',techniqueSource:'automatic'});
    const made=await reviewPlanOperation(empty,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:continuousPreset('auto_coach').configuration,
        construction:initial,calendar:{}});
    assert.equal(made.status,'operation_review',JSON.stringify(made));
    let w=(await accept(empty,made)).workspace;
    for(const [i,today] of ['2026-12-01','2026-12-08'].entries()){
        const p=w.plans[0],entry=calendarToday(p,today).next,session=p.weeks.find(x=>x.id===entry.weekId).sessions[0];
        const issued=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:entry.id,workoutId:'suspend-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:session.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5},calibrationLoad:50}))});
        assert.equal(issued.status,'training_ready',JSON.stringify(issued));w=issued.workspace;
        function apply(type,extra={}){
            const a=w.activeWorkout,result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
                event:{id:'e'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify(result));w=result.workspace;
        }
        while(w.activeWorkout.rows.some(r=>r.status==='pending')){
            const row=w.activeWorkout.rows.find(r=>r.status==='pending');
            apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,
                rir:row.kind==='working'?Math.min(2,row.target.rir):row.target.rir,unit:'lb'}});
        }
        apply('finish');
        const snapshot=w.finishedWorkouts.at(-1),recorded=applyExerciseFeedback(w,{expectedWorkspaceRevision:w.revision,
            event:{id:'suspend-feedback-'+i,workoutId:snapshot.workoutId,slotId:'upper:overhead_cable_triceps',
                at:snapshot.finishedAt+1000,previousEventId:null,feedback:{stimulus:'low',fatigue:'high'}}});
        assert.equal(recorded.status,'training_ready',JSON.stringify(recorded));w=recorded.workspace;
    }
    const asOf=Date.parse('2026-12-15T12:00Z'),evidence=reviewExerciseEffectiveness({workspace:w,planId:'p1',asOf});
    assert.equal(evidence.status,'effectiveness_review',JSON.stringify(evidence));
    const triceps=evidence.exercises.find(e=>e.identity.exerciseId==='overhead_cable_triceps');
    assert.equal(triceps.amplifier.recommendation,'review_recovery_before_extension');
    const q=req(w,'review_maintain_structure',{asOf,construction:construction('suspended',1)});
    const ordinary=await reviewPlanOperation(w,q);
    assert.equal(ordinary.reason,'AMPLIFIER_CARRYOVER_REVIEW_REQUIRED',JSON.stringify(ordinary));
    q.amplifierSuspension={approved:true,weekId:w.plans[0].weeks.at(-1).id,dayId:'upper',
        slotId:'upper:overhead_cable_triceps',type:'lengthened_partials',receiptIds:triceps.receiptIds};
    const renewal={...renewalRequest(w),asOf,templates:{review_maintain_structure:q.construction}};
    const blocked=await reviewContinuousRenewal(w,renewal);
    assert.equal(blocked.reason,'RENEWAL_CONSTRUCTION_UNRESOLVED',JSON.stringify(blocked));
    assert.equal(blocked.detail.exerciseEffectiveness.exercises.find(e=>e.identity.slotId===q.amplifierSuspension.slotId)
        .performanceAdvice.recommendation,'REVIEW_LOCAL_RECOVERY_AND_DOSE');
    const offered=await reviewContinuousRenewal(w,{...renewal,amplifierSuspension:q.amplifierSuspension});
    assert.equal(offered.status,'renewal_review_ready',JSON.stringify(offered));
    assert.equal(offered.mayAutoApply,false);
    const before=structuredClone(w),review=await reviewPlanOperation(w,q);
    assert.equal(review.status,'operation_review',JSON.stringify(review));
    assert.deepEqual(offered.review.proposal,review.proposal);
    const week=review.proposal.plan.weeks.at(-1);
    assert.equal(week.audit.workingSets,8);
    assert.equal(week.amplifierSuspension.type,'lengthened_partials');
    assert.ok(week.sessions[0].exercises.every(e=>e.sets===4&&!e.prescription.advancedTechnique));
    const stale=structuredClone(q);stale.amplifierSuspension.receiptIds.pop();
    assert.equal((await reviewPlanOperation(w,stale)).reason,'AMPLIFIER_SUSPENSION_EVIDENCE_REQUIRED');
    const applied=await accept(w,review);
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    assert.deepEqual(applied.workspace.finishedWorkouts,before.finishedWorkouts);
    assert.deepEqual(applied.workspace.plans[0].weeks.slice(0,2),before.plans[0].weeks);
    assert.deepEqual(w,before);
    w=applied.workspace;
    const suspensionId=w.plans[0].weeks[2].id;
    assert.equal(validAmplifierHistory(w.plans[0]),true);
    const protectedSnapshot=w.finishedWorkouts.at(-1),protectedExtension=protectedSnapshot.rows.find(r=>r.kind==='extension');
    const correction={expectedWorkspaceRevision:w.revision,event:{id:'suspended-history-correction',
        workoutId:protectedSnapshot.workoutId,type:'correct_finished_actual',expectedRevision:protectedSnapshot.revision,
        at:asOf,rowId:protectedExtension.id,before:structuredClone(protectedExtension.actual),
        actual:{...protectedExtension.actual,reps:protectedExtension.actual.reps+1}}};
    const preserved=structuredClone(w);
    assert.equal(applyScheduledWorkoutEvent(w,correction).reason,'HISTORY_AMPLIFIER_DECISION_REASSESSMENT_REQUIRED');
    assert.deepEqual(w,preserved);
    for(const mutate of [
        p=>p.weeks[2].amplifierSuspension.sourceWeekId=p.weeks[2].id,
        p=>p.weeks[2].amplifierSuspension.receiptIds=[],
        p=>p.weeks[2].amplifierSuspension.context.source='manual',
        p=>p.weeks[2].sessions[0].exercises.find(e=>e.slotId==='upper:overhead_cable_triceps').prescription.advancedTechnique=
            structuredClone(p.weeks[2].amplifierSuspension.protocol),
        p=>p.weeks[2].recoveryAmplifierSuspensions=[structuredClone(p.weeks[2].amplifierSuspension)],
        p=>p.weeks[2].amplifierRestoration={policyVersion:'amplifier-restoration-v1',
            suspensionWeekId:p.weeks[0].id,dayId:'upper',slotId:'upper:overhead_cable_triceps',
            exerciseId:'overhead_cable_triceps',type:'lengthened_partials',receiptIds:['bad1','bad2']}
    ]){
        const bad=structuredClone(w);mutate(bad.plans[0]);
        assert.equal(validAmplifierHistory(bad.plans[0]),false);
        assert.equal((await reviewPlanOperation(bad,req(bad))).status,'operation_unresolved');
    }

    // Completed historical amplifier work is not a license to regenerate
    // it in a suspended future week or drop its consent record on copy.
    const copyTemplate=structuredClone(initial);
    copyTemplate.input.phases.push(structuredClone(q.construction.input.phases[0]));
    const copyRequest={operation:'duplicate',expectedWorkspaceRevision:w.revision,
        sourcePlanId:'p1',expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',
        newPlanId:'suspended-copy',construction:copyTemplate};
    const copy=await reviewPlanOperation(w,copyRequest);
    assert.equal(copy.reason,'OPEN_AMPLIFIER_SUSPENSION_COPY_REVIEW_REQUIRED',JSON.stringify(copy));
    for(const operation of ['duplicate','restart']){
        const safeTemplate=structuredClone(copyTemplate);
        for(const phase of safeTemplate.input.phases)for(const visit of phase.visits){
            delete visit.techniqueType;delete visit.techniquePhase;delete visit.techniqueExperience;delete visit.techniqueSource;
        }
        const safe=await reviewPlanOperation(w,{...copyRequest,operation,newPlanId:'safe-'+operation,construction:safeTemplate});
        assert.equal(safe.status,'operation_review',JSON.stringify(safe));
        const plan=safe.proposal.plan;
        assert.ok(plan.weeks.every(x=>x.sessions.every(d=>d.exercises.every(e=>!e.prescription.advancedTechnique))));
        assert.equal(plan.amplifierSuspensionSeeds.length,1);
        assert.equal(validAmplifierHistory(plan),true);
        const seed=plan.amplifierSuspensionSeeds[0];
        assert.equal(seed.suspensionWeekId,plan.weeks[0].id);
        assert.deepEqual(seed.receiptIds,[]);
        assert.deepEqual(seed.copyOrigin,{planId:'p1',suspensionWeekId:suspensionId});
        const copied=await accept(w,safe);
        assert.equal(copied.status,'operation_applied_for_persistence',JSON.stringify(copied));
        assert.deepEqual(copied.workspace.plans[0],w.plans[0]);
        assert.deepEqual(copied.workspace.coachingReceipts,w.coachingReceipts);
    }
    const refreshTemplate=structuredClone(copyTemplate);
    Object.assign(refreshTemplate.input.phases[1].visits[1],{
        techniqueType:'lengthened_partials',techniquePhase:'hypertrophy_accumulation',
        techniqueExperience:'advanced',techniqueSource:'automatic'});
    const refresh=await reviewPlanOperation(w,{...copyRequest,operation:'refresh',
        scopeWeekIds:w.plans[0].weeks.slice(2).map(x=>x.id),construction:refreshTemplate});
    assert.equal(refresh.reason,'AMPLIFIER_SUSPENSION_STILL_OPEN',JSON.stringify(refresh));

    const premature=req(w,'review_maintain_structure',{asOf,construction:construction('restored-amplifier',1),
        amplifierRestoration:{approved:true,weekId:suspensionId,suspensionWeekId:suspensionId,dayId:'upper',
            slotId:'upper:overhead_cable_triceps',type:'lengthened_partials',receiptIds:[]}});
    assert.equal((await reviewPlanOperation(w,premature)).status,'operation_unresolved');
    for(const [i,today] of ['2026-12-15','2026-12-22'].entries()){
        if(i===1){
            // One-week maintenance renewals keep the same prescribed RIR.
            const continuation=await reviewPlanOperation(w,req(w,'review_maintain_structure',{
                asOf:Date.parse(today+'T12:00Z'),construction:construction('suspended-followup',1)}));
            assert.equal(continuation.status,'operation_review',JSON.stringify(continuation));
            const accepted=await accept(w,continuation);
            assert.equal(accepted.status,'operation_applied_for_persistence');w=accepted.workspace;
        }
        const p=w.plans[0],entry=calendarToday(p,today).next,session=p.weeks.find(x=>x.id===entry.weekId).sessions[0];
        const issued=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:entry.id,workoutId:'suspension-followup-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:session.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5},calibrationLoad:50}))});
        assert.equal(issued.status,'training_ready',JSON.stringify(issued));w=issued.workspace;
        function apply(type,extra={}){
            const a=w.activeWorkout,result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
                event:{id:'e'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify(result));w=result.workspace;
        }
        for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{
            load:row.target.load,reps:row.target.reps+i,rir:row.target.rir,unit:'lb'}});
        apply('finish');
        const snapshot=w.finishedWorkouts.at(-1),recorded=applyExerciseFeedback(w,{expectedWorkspaceRevision:w.revision,
            event:{id:'followup-feedback-'+i,workoutId:snapshot.workoutId,slotId:'upper:overhead_cable_triceps',
                at:snapshot.finishedAt+1000,previousEventId:null,feedback:{stimulus:'moderate',fatigue:'moderate',discomfort:'none'}}});
        assert.equal(recorded.status,'training_ready',JSON.stringify(recorded));w=recorded.workspace;
    }
    const restoreAsOf=Date.parse('2026-12-29T12:00Z'),fresh=reviewExerciseEffectiveness({workspace:w,planId:'p1',asOf:restoreAsOf});
    const current=fresh.exercises.find(e=>e.identity.exerciseId==='overhead_cable_triceps');
    const exitId=w.plans[0].weeks.at(-1).id;
    const restore=req(w,'review_maintain_structure',{asOf:restoreAsOf,construction:construction('restored-amplifier',1),
        amplifierRestoration:{approved:true,weekId:exitId,suspensionWeekId:suspensionId,dayId:'upper',
            slotId:'upper:overhead_cable_triceps',type:'lengthened_partials',receiptIds:current.receiptIds.slice(-2)}});
    const offeredRestore=await reviewContinuousRenewal(w,{...renewalRequest(w),asOf:restoreAsOf,
        templates:{review_maintain_structure:restore.construction},amplifierRestoration:restore.amplifierRestoration});
    assert.equal(offeredRestore.status,'renewal_review_ready',JSON.stringify(offeredRestore));
    const reviewed=await reviewPlanOperation(w,restore);
    assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed));
    assert.deepEqual(offeredRestore.review.proposal,reviewed.proposal);
    const restored=reviewed.proposal.plan.weeks.at(-1);
    assert.equal(restored.audit.workingSets,8);
    assert.equal(restored.amplifierRestoration.suspensionWeekId,suspensionId);
    assert.equal(validAmplifierHistory(reviewed.proposal.plan),true);
    assert.equal(restored.sessions[0].exercises.find(e=>e.slotId==='upper:overhead_cable_triceps').prescription.advancedTechnique.type,'lengthened_partials');
    assert.equal((await accept(w,reviewed)).status,'operation_applied_for_persistence');

    // A legitimate copy can regenerate an unprotected slot identity.
    // Its seed retains the original decision but cannot borrow source
    // receipts. Execute new straight work before approving restoration.
    const remapped=structuredClone(copyTemplate),slot='upper:triceps-remapped',copyId='remapped-suspended-copy';
    remapped.input.phases.push(structuredClone(construction('suspended-followup',1).input.phases[0]));
    for(const phase of remapped.input.phases)for(const visit of phase.visits){
        delete visit.techniqueType;delete visit.techniquePhase;delete visit.techniqueExperience;delete visit.techniqueSource;
        if(visit.exerciseId==='overhead_cable_triceps')visit.id=slot;
    }
    const copied=await reviewPlanOperation(w,{operation:'duplicate',expectedWorkspaceRevision:w.revision,
        sourcePlanId:'p1',expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',
        newPlanId:copyId,construction:remapped,calendar:{}});
    assert.equal(copied.status,'operation_review',JSON.stringify(copied));
    let copyWorkspace=(await accept(w,copied)).workspace;
    const copiedPlan=()=>copyWorkspace.plans.find(p=>p.id===copyId),seed=copiedPlan().amplifierSuspensionSeeds[0];
    assert.equal(seed.slotId,'upper:overhead_cable_triceps');
    assert.deepEqual(seed.receiptIds,[]);
    const ids=[];
    for(let i=0;i<4;i++){
        const today=new Date(Date.UTC(2027,0,5+7*i)).toISOString().slice(0,10);
        const p=copiedPlan(),entry=calendarToday(p,today).next,session=p.weeks.find(x=>x.id===entry.weekId).sessions[0];
        const started=startScheduledWorkout(copyWorkspace,{expectedWorkspaceRevision:copyWorkspace.revision,
            expectedPlanRevision:p.revision,planId:p.id,sessionId:entry.id,workoutId:'remapped-'+i,today,
            issuedAt:Date.parse(today+'T15:00Z'),equipment:session.exercises.map(e=>({slotId:e.slotId,gymId:'g',
                equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5},calibrationLoad:50}))});
        assert.equal(started.status,'training_ready',JSON.stringify(started));copyWorkspace=started.workspace;
        assert.ok(copyWorkspace.activeWorkout.issuance.exercises.every(e=>!e.technique));
        function apply(type,extra={}){
            const a=copyWorkspace.activeWorkout,result=applyScheduledWorkoutEvent(copyWorkspace,{expectedWorkspaceRevision:copyWorkspace.revision,today,
                event:{id:'e'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify(result));copyWorkspace=result.workspace;
        }
        for(const row of copyWorkspace.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{
            load:row.target.load,reps:row.target.reps+(i===3?1:0),rir:row.target.rir,unit:row.target.unit}});
        apply('finish');
        const snap=copyWorkspace.finishedWorkouts.at(-1),recorded=applyExerciseFeedback(copyWorkspace,{expectedWorkspaceRevision:copyWorkspace.revision,
            event:{id:'remapped-feedback-'+i,workoutId:snap.workoutId,slotId:slot,at:snap.finishedAt+1000,
                previousEventId:null,feedback:{stimulus:'moderate',fatigue:'moderate',discomfort:'none'}}});
        assert.equal(recorded.status,'training_ready',JSON.stringify(recorded));copyWorkspace=recorded.workspace;
        ids.push(copyWorkspace.coachingReceipts.find(r=>r.workoutId===snap.workoutId&&r.identity.slotId===slot).receiptId);
    }
    const asOfCopy=Date.parse('2027-02-02T12:00Z'),cp=copiedPlan(),nextTemplate=construction('remapped-restore',1);
    nextTemplate.input.phases[0].visits[1].id=slot;
    const copyRestore={operation:'advance_continuous',expectedWorkspaceRevision:copyWorkspace.revision,sourcePlanId:copyId,
        expectedPlanRevision:cp.revision,targetPolicyVersion:'rewrite-v1',predecessorWeekId:cp.weeks.at(-1).id,
        coachAction:'review_maintain_structure',asOf:asOfCopy,construction:nextTemplate,
        amplifierRestoration:{approved:true,weekId:cp.weeks.at(-1).id,suspensionWeekId:seed.suspensionWeekId,
            dayId:'upper',slotId:slot,type:'lengthened_partials',receiptIds:ids.slice(-2)}};
    const remappedReview=await reviewPlanOperation(copyWorkspace,copyRestore);
    assert.equal(remappedReview.status,'operation_review',JSON.stringify(remappedReview));
    assert.equal(remappedReview.proposal.transition.adaptation.amplifierRestoration.originalSlotId,seed.slotId);
    assert.equal(remappedReview.proposal.plan.weeks.at(-1).amplifierRestoration.slotId,slot);
    assert.equal((await accept(copyWorkspace,remappedReview)).status,'operation_applied_for_persistence');

});

test('actual adverse automatic extension holds next issued progression and extension without rewriting plan',async()=>{
    const initial=construction(),empty={revision:0,plans:[]};
    Object.assign(initial.input.phases[0].visits[1],{techniqueType:'lengthened_partials',
        techniquePhase:'hypertrophy_accumulation',techniqueExperience:'advanced',techniqueSource:'automatic'});
    const made=await reviewPlanOperation(empty,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:continuousPreset('auto_coach').configuration,
        construction:initial,calendar:{}});
    assert.equal(made.status,'operation_review',JSON.stringify(made));
    let w=(await accept(empty,made)).workspace;
    const slot='upper:overhead_cable_triceps';
    for(const [i,today] of ['2026-12-01','2026-12-08'].entries()){
        const p=w.plans[0],entry=calendarToday(p,today).next,week=p.weeks.find(x=>x.id===entry.weekId),session=week.sessions[0];
        const planned=structuredClone(week.sessions),issued=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,
            expectedPlanRevision:p.revision,planId:p.id,sessionId:entry.id,workoutId:'adverse-next-'+i,today,
            issuedAt:Date.parse(today+'T15:00Z'),equipment:session.exercises.map(e=>({
                slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5},calibrationLoad:50}))});
        assert.equal(issued.status,'training_ready',JSON.stringify(issued));w=issued.workspace;
        const exercise=w.activeWorkout.issuance.exercises.find(e=>e.identity.slotId===slot);
        if(i===0)assert.equal(exercise.technique.protocol.type,'lengthened_partials');
        else{
            const review=issued.reviews.find(r=>r.slotId===slot);
            assert.equal(review.amplifierGuard.exposure.adverse,true);
            assert.equal(exercise.technique,undefined);
            assert.equal(exercise.amplifierHold.reason,'ADVERSE_PREVIOUS_EXTENSION');
            assert.equal(exercise.amplifierHold.receiptId,review.amplifierGuard.receiptId);
            assert.equal(exercise.targets.filter(t=>t.kind==='working').length,4);
            assert.ok(exercise.targets.filter(t=>t.kind==='working').every(t=>t.load<=50));
            assert.deepEqual(w.plans[0].weeks.find(x=>x.id===entry.weekId).sessions,planned);
            assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(w.activeWorkout))).state.issuance,w.activeWorkout.issuance);
        }
        function apply(type,extra={}){
            const a=w.activeWorkout,result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
                event:{id:'e'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify(result));w=result.workspace;
        }
        while(w.activeWorkout.rows.some(r=>r.status==='pending')){
            const row=w.activeWorkout.rows.find(r=>r.status==='pending');
            apply('complete',{rowId:row.id,actual:{load:row.target.load,
                reps:row.kind==='extension'?1:row.target.reps,rir:row.kind==='working'?Math.min(2,row.target.rir):0,
                unit:row.target.unit,...(row.kind==='extension'?{techniqueBreakdown:true}:{})}});
        }
        apply('finish');
    }
    assert.equal(w.extensionReceipts.length,1);
    assert.equal(w.extensionReceipts[0].actual.techniqueBreakdown,true);
    assert.equal(w.finishedWorkouts.length,2);
    assert.equal(w.coachingReceipts.filter(r=>r.identity.slotId===slot).length,2);
});

test('scheduled automatic amplifier reentry follows two tolerated held workouts without plan mutation',async()=>{
    const initial=construction('reentry-h',13),empty={revision:0,plans:[]},phase=initial.input.phases[0];
    phase.recoveryBudgets=[{id:'weekly',dimension:'systemic',dayIds:['upper'],maximumPoints:1000}];
    phase.automaticTechniques={enabled:true,weeklyMaximum:1,dailyMaximum:1,maximumAffectedDailyMilliSets:4000,
        experience:'advanced',musclePriorities:{triceps:'high'},allowedTypes:['lengthened_partials']};
    const made=await reviewPlanOperation(empty,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:continuousPreset('auto_coach').configuration,
        construction:initial,calendar:{}});
    assert.equal(made.status,'operation_review',JSON.stringify(made));
    let w=(await accept(empty,made)).workspace;
    const slot='upper:overhead_cable_triceps',heldIds=[];
    const planned=w.plans[0].weeks.map(x=>structuredClone(x.sessions));
    const prescriptionAt=i=>planned[i]?.[0].exercises.find(e=>e.slotId===slot)?.prescription;
    const first=planned.findIndex((s,i)=>prescriptionAt(i)?.advancedTechnique&&
        [1,2,3].every(n=>prescriptionAt(i+n)?.advancedTechnique&&
            prescriptionAt(i+n).rir===prescriptionAt(i+1).rir));
    assert.ok(first>=0&&first+3<planned.length,'four amplifier-eligible exposures required');
    const effort=planned[first+1][0].exercises.find(e=>e.slotId===slot).prescription.rir;
    assert.ok(planned.slice(first+1,first+4).every(s=>s[0].exercises.find(e=>e.slotId===slot).prescription.rir===effort));
    for(let i=0;i<=first+3;i++){
        const today=new Date(Date.UTC(2026,11,1+7*i)).toISOString().slice(0,10);
        const p=w.plans[0],entry=calendarToday(p,today).next,session=p.weeks.find(x=>x.id===entry.weekId).sessions[0];
        const q={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
            sessionId:entry.id,workoutId:'reentry-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:session.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5},calibrationLoad:50}))};
        const issued=startScheduledWorkout(w,q);
        assert.equal(issued.status,'training_ready',JSON.stringify(issued));w=issued.workspace;
        const ex=w.activeWorkout.issuance.exercises.find(e=>e.identity.slotId===slot),review=issued.reviews.find(r=>r.slotId===slot);
        if(i===first+1||i===first+2){
            assert.equal(ex.technique,undefined);
            assert.equal(ex.amplifierHold.reason,'ADVERSE_PREVIOUS_EXTENSION');
        }
        if(i===first+3){
            assert.equal(ex.technique.protocol.type,'lengthened_partials');
            assert.deepEqual(review.amplifierReentry.heldReceiptIds,heldIds);
            assert.deepEqual(ex.amplifierReentry,review.amplifierReentry);
            const reopened=restoreWorkout(JSON.parse(JSON.stringify(w.activeWorkout)));
            assert.equal(reopened.status,'session_ready');
            assert.deepEqual(reopened.state.issuance.exercises.find(e=>e.identity.slotId===slot).amplifierReentry,
                ex.amplifierReentry);

        }
        assert.equal(ex.targets.filter(t=>t.kind==='working').length,4);
        assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),planned);
        function apply(type,extra={}){
            const a=w.activeWorkout,result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
                event:{id:'e'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify(result));w=result.workspace;
        }
        while(w.activeWorkout.rows.some(r=>r.status==='pending')){
            const row=w.activeWorkout.rows.find(r=>r.status==='pending'),bad=i===first&&row.kind==='extension';
            apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:bad?1:row.target.reps,
                rir:row.kind==='working'?row.target.rir:0,unit:row.target.unit,...(bad?{techniqueBreakdown:true}:{})}});
        }
        apply('finish');
        if(i===first+1||i===first+2){
            const receipt=w.coachingReceipts.find(r=>r.workoutId===q.workoutId&&r.identity.slotId===slot);
            heldIds.push(receipt.receiptId);
            const snapshot=w.finishedWorkouts.at(-1),feedback=applyExerciseFeedback(w,{expectedWorkspaceRevision:w.revision,
                event:{id:'reentry-feedback-'+i,workoutId:q.workoutId,slotId:slot,at:snapshot.finishedAt+1000,
                    previousEventId:null,feedback:{stimulus:'moderate',fatigue:'moderate',discomfort:'none'}}});
            assert.equal(feedback.status,'training_ready',JSON.stringify(feedback));w=feedback.workspace;
        }
    }
    const adverse=w.extensionReceipts.filter(r=>r.actual?.techniqueBreakdown);
    assert.equal(adverse.length,1);
    assert.equal(w.extensionReceipts.at(-1).status,'performed');
    assert.ok(!w.extensionReceipts.at(-1).actual.techniqueBreakdown);
});

test('manual pair review creates reverses converts and removes exact unissued groups',async()=>{
    const raw=construction(),empty={revision:0,plans:[],history:[{id:'retained'}]};
    raw.input.allowSupersets=true;
    const created=await reviewPlanOperation(empty,{operation:'create_program',newPlanId:'manual-pair',
        expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',preferences,construction:raw,recordConstructionRecipe:true});
    assert.equal(created.status,'operation_review',JSON.stringify(created));
    let w=(await accept(empty,created)).workspace;
    const initial=structuredClone(w.plans[0].weeks),ids=initial.map(x=>x.id),slots=initial[0].sessions[0].exercises.map(e=>e.slotId);
    const edit=async(choice)=>{
        const p=w.plans[0],request={operation:'edit_exercise_pair',sourcePlanId:p.id,expectedWorkspaceRevision:w.revision,
            expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,catalog:EXERCISES,
            pairEdit:{weekIds:ids,dayId:'upper',groupId:'manual-pair-group',...choice}};
        const reviewed=await reviewPlanOperation(w,request);
        assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed));
        assert.ok(reviewed.proposal.diff.every(d=>d.previousSets===d.proposedSets));
        const applied=await accept(w,reviewed);assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
        assert.equal((await accept(applied.workspace,reviewed)).reason,'STALE_REVIEW');
        w=applied.workspace;
        assert.deepEqual(w.history,empty.history);
        for(const [i,week] of w.plans[0].weeks.entries())assert.deepEqual(week.sessions[0].exercises.slice().sort((a,b)=>a.slotId.localeCompare(b.slotId)),initial[i].sessions[0].exercises.slice().sort((a,b)=>a.slotId.localeCompare(b.slotId)));
        return reviewed;
    };
    await edit({action:'upsert',kind:'ordered_sequence',optionIds:slots});
    assert.ok(w.plans[0].weeks.every(x=>x.sessions[0].executionGroups[0].schedule===null));
    await edit({action:'upsert',kind:'ordered_sequence',optionIds:[...slots].reverse()});
    assert.deepEqual(w.plans[0].weeks[0].sessions[0].exercises.map(e=>e.slotId),[...slots].reverse());
    const alternate=await edit({action:'upsert',kind:'superset',optionIds:slots,transitionSeconds:10});
    assert.ok(alternate.proposal.diff.every(d=>d.afterSeconds<d.beforeSeconds));
    await edit({action:'remove'});
    assert.ok(w.plans[0].weeks.every(x=>!x.sessions[0].executionGroups?.length));
    assert.deepEqual(w.plans[0].weeks.map(x=>x.audit.workingSets),initial.map(x=>x.audit.workingSets));
    // A partial override must not rewrite a block recipe or resurrect an
    // explicitly removed group when a later reconstruction runs.
    await edit({action:'upsert',kind:'ordered_sequence',optionIds:slots});
    await edit({action:'remove',weekIds:[ids[0]]});
    const p=w.plans[0],saved=await restoreSavedConstruction(p,EXERCISES);
    assert.equal(saved.status,'saved_construction_ready',JSON.stringify(saved));
    for(const operation of ['optimize','refresh','restart','duplicate']){
        const copy=['restart','duplicate'].includes(operation);
        const reviewed=await reviewPlanOperation(w,{operation,sourcePlanId:p.id,expectedWorkspaceRevision:w.revision,
            expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,construction:saved.construction,recordConstructionRecipe:true,
            retentionMode:'constructive',...(copy?{newPlanId:'copy-'+operation,calendar:{mode:'flexible'}}:{scopeWeekIds:ids})});
        assert.ok(['operation_review','operation_unchanged'].includes(reviewed.status),JSON.stringify(reviewed));
        if(reviewed.status==='operation_review'){
            assert.ok(!reviewed.proposal.plan.weeks[0].sessions[0].executionGroups?.length);
            assert.equal(reviewed.proposal.plan.weeks[1].sessions[0].executionGroups[0].kind,'ordered_sequence');
            assert.deepEqual(reviewed.proposal.plan.weeks.map(x=>x.audit.workingSets),[8,8]);
            assert.equal((await accept(w,reviewed)).status,'operation_applied_for_persistence');
        }
    }
    console.log('PAIR_RECIPE_RECONCILIATION',JSON.stringify({weekOneUnpaired:true,weekTwoPaired:true,operations:['optimize','refresh','restart','duplicate'],sets:[8,8]}));
    console.log('MANUAL_PAIR_EDIT_LIFECYCLE',JSON.stringify({weeks:ids.length,sets:initial.map(x=>x.audit.workingSets),create:true,reverse:true,convert:true,unpair:true,historyPreserved:true,staleRejected:true}));
});

test('manual pair review creates reverses converts and removes exact unissued groups: opted-in generation preserves all prescriptions',async()=>{
    const empty={revision:0,plans:[]},raw=construction();raw.input.allowSupersets=true;
    const prefs={...preferences,allowSupersets:true};
    const base={operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'generated',construction:raw,recordConstructionRecipe:true};
    const original=await reviewPlanOperation(empty,{...base,preferences:prefs,construction:{...raw,preferences:prefs}});
    assert.equal(original.status,'operation_review',JSON.stringify(original));
    for(const kind of ['ordered_sequence','superset']){
        const choices={...prefs,automaticPairing:kind};
        const reviewed=await reviewPlanOperation(empty,{...base,preferences:choices,construction:{...raw,preferences:choices}});
        assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed));
        const evidence=reviewed.proposal.transition.generatedPairReview;
        assert.ok(evidence.weeks.every(w=>w.groups===1&&w.workingSets===8&&(kind==='superset'?w.savedSeconds>0:w.savedSeconds===0)));
        assert.deepEqual(reviewed.proposal.plan.weeks.map(w=>w.sessions[0].exercises),original.proposal.plan.weeks.map(w=>w.sessions[0].exercises));
        assert.ok(reviewed.proposal.plan.weeks.every(w=>w.sessions[0].executionGroups[0].kind===kind));
        assert.equal((await accept(empty,reviewed)).status,'operation_applied_for_persistence');
        console.log('GENERATED_PAIR_REVIEW',JSON.stringify(evidence));
    }
});

 test('reviewed future caps append audited productive work only after exact separate consent',async()=>{
    const {workspace:w}=await createVolumeFixtureBaseline();
    const request=(workspace,operation,extra={})=>({operation,expectedWorkspaceRevision:workspace.revision,
        sourcePlanId:'p1',expectedPlanRevision:workspace.plans[0].revision,targetPolicyVersion:'rewrite-v1',...extra});
    const draft=await reviewPlanOperation(w,request(w,'configure_future_intent',{futureIntent:{action:'save_draft',minutes:60,barbellCap:2,maxVisits:3,allowBodyweight:true,excludedExerciseIds:['back_squat']}}));
    assert.equal(draft.status,'operation_review',JSON.stringify(draft));
    const staged=(await accept(w,draft)).workspace,before=structuredClone(staged);
    const boundary=request(staged,'advance_future_intent',{blockId:'future-reviewed',asOf:Date.parse('2026-12-25T12:00Z')});
    const stale=structuredClone(staged);
    stale.plans[0].futureBlockIntent.sourceRecipeFingerprint='0'.repeat(64);
    assert.equal((await reviewPlanOperation(stale,boundary)).reason,'STALE_FUTURE_INTENT_DRAFT');
    const r=await reviewPlanOperation(staged,boundary);
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    assert.deepEqual(staged,before);
    assert.equal((await accept(staged,r)).reason,'EXACT_FUTURE_INTENT_CONSENT_REQUIRED');
    const applied=await applyPlanOperation(staged,r,{accepted:true,fingerprint:r.approvalFingerprint,
        futureIntentConsentFingerprint:r.proposal.transition.futureIntentConsentFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    const plan=applied.workspace.plans[0],prior=staged.plans[0];
    assert.deepEqual(plan.weeks.slice(0,-1),prior.weeks);
    assert.equal(plan.weeks.at(-1).audit.workingSets,prior.weeks.at(-1).audit.workingSets);
    assert.equal(plan.weeks.at(-1).audit.status,'pass');
    assert.equal(plan.weeks.at(-1).constructionLimits.days[0].maximumSeconds,3600);
    assert.equal(plan.weeks.at(-1).constructionLimits.days[0].maxBarbellVisits,2);
    assert.equal(plan.weeks.at(-1).constructionLimits.days[0].maxVisits,3);
    assert.equal(plan.preferences.maxVisits,3);
    assert.equal(plan.constructionRecipe.input.phases[0].days[0].maxVisits,3);
    assert.equal(plan.preferences.minutes,60);
    assert.equal(plan.preferences.allowBodyweight,true);assert.deepEqual(plan.preferences.excludedExerciseIds,['back_squat']);
    assert.equal(plan.weeks.at(-1).constructionLimits.swapPolicy.allowBodyweight,true);
    assert.deepEqual(plan.weeks.at(-1).constructionLimits.swapPolicy.excludedExerciseIds,['back_squat']);
    assert.deepEqual(plan.constructionRecipe.input.excludedExerciseIds,['back_squat']);
    assert.equal(plan.futureBlockIntent,undefined);
    assert.deepEqual(applied.workspace.finishedWorkouts,staged.finishedWorkouts);
    assert.deepEqual(applied.workspace.coachingReceipts,staged.coachingReceipts);
    assert.equal((await restoreSavedConstruction(plan,EXERCISES)).reason,'SAVED_CONSTRUCTION_STALE');
    const conflictingDraft=await reviewPlanOperation(w,request(w,'configure_future_intent',{futureIntent:{action:'save_draft',excludedExerciseIds:[w.plans[0].weeks.at(-1).sessions[0].exercises[0].exerciseId]}}));
    assert.equal(conflictingDraft.status,'operation_review');
    const conflict=(await accept(w,conflictingDraft)).workspace;
    assert.equal((await reviewPlanOperation(conflict,request(conflict,'advance_future_intent',{blockId:'conflicting-future',asOf:Date.parse('2026-12-25T12:00Z')}))).reason,'FUTURE_INTENT_EXISTING_ROSTER_CONFLICT');
    const tooFewDraft=await reviewPlanOperation(w,request(w,'configure_future_intent',{futureIntent:{action:'save_draft',maxVisits:1}}));
    assert.equal(tooFewDraft.status,'operation_review');
    const tooFew=(await accept(w,tooFewDraft)).workspace,tooFewBefore=structuredClone(tooFew);
    assert.equal((await reviewPlanOperation(tooFew,request(tooFew,'advance_future_intent',{blockId:'too-few-visits',asOf:Date.parse('2026-12-25T12:00Z')}))).reason,'FUTURE_INTENT_EXISTING_ROSTER_CONFLICT');
    assert.deepEqual(tooFew,tooFewBefore);
    const nextDraft=await reviewPlanOperation(applied.workspace,request(applied.workspace,'configure_future_intent',{
        futureIntent:{action:'save_draft',minutes:75,barbellCap:1,maxVisits:4,allowBodyweight:false,excludedExerciseIds:[]}}));
    assert.equal(nextDraft.status,'operation_review',JSON.stringify(nextDraft));
    assert.deepEqual(nextDraft.proposal.plan.futureBlockIntent.before,{minutes:60,barbellCap:2,maxVisits:3,allowBodyweight:true,excludedExerciseIds:['back_squat']});
    assert.deepEqual(nextDraft.proposal.plan.weeks,plan.weeks);
    const stagedAgain=(await accept(applied.workspace,nextDraft)).workspace;
    const completed=await completeVolumeFixtureWorkout(stagedAgain,'2026-12-29','future-first',w);
    const nextBoundary=await reviewPlanOperation(completed,request(completed,'advance_future_intent',{
        blockId:'future-reviewed-again',asOf:Date.parse('2026-12-29T23:00Z')}));
    assert.equal(nextBoundary.status,'operation_review',JSON.stringify(nextBoundary));
    const second=await applyPlanOperation(completed,nextBoundary,{accepted:true,fingerprint:nextBoundary.approvalFingerprint,
        futureIntentConsentFingerprint:nextBoundary.proposal.transition.futureIntentConsentFingerprint});
    assert.equal(second.status,'operation_applied_for_persistence',JSON.stringify(second));
    assert.deepEqual(second.workspace.plans[0].weeks.slice(0,-1),completed.plans[0].weeks);
    assert.equal(second.workspace.plans[0].weeks.at(-1).audit.workingSets,8);
    assert.equal(second.workspace.plans[0].weeks.at(-1).constructionLimits.days[0].maximumSeconds,4500);
    assert.equal(second.workspace.plans[0].preferences.barbellCap,1);
    assert.equal(second.workspace.plans[0].preferences.maxVisits,4);
    assert.equal(second.workspace.plans[0].weeks.at(-1).constructionLimits.days[0].maxVisits,4);
    assert.equal(second.workspace.plans[0].preferences.allowBodyweight,false);
    assert.deepEqual(second.workspace.plans[0].preferences.excludedExerciseIds,[]);
    assert.deepEqual(second.workspace.plans[0].weeks.at(-1).constructionLimits.swapPolicy.excludedExerciseIds,[]);
    assert.equal((await restoreSavedConstruction(second.workspace.plans[0],EXERCISES)).reason,'SAVED_CONSTRUCTION_STALE');
    assert.deepEqual(second.workspace.finishedWorkouts,completed.finishedWorkouts);
});

test('authored progression continuity through actual issuance, changed-method boundary and renewal',async()=>{
    const initial={revision:0,plans:[]},c=construction('h1',4);
    const made=await reviewPlanOperation(initial,{operation:'create_continuous',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'p1',preferences,configuration:continuousPreset('auto_coach').configuration,construction:c,calendar:{},recordConstructionRecipe:true});
    assert.equal(made.status,'operation_review',JSON.stringify(made));
    let w=(await accept(initial,made)).workspace;
    const original=structuredClone(w.plans[0].weeks);
    for(let i=1;i<4;i++){
        const p=w.plans[0],week=p.weeks[i],row=week.sessions[0].exercises.find(e=>e.exerciseId==='db_curl');
        const review=await reviewPlanOperation(w,{operation:'edit_program_prescription',expectedWorkspaceRevision:w.revision,
            sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,catalog:EXERCISES,
            prescriptionEdit:{weekId:week.id,dayId:'upper',slotId:row.slotId,sets:row.sets,reps:row.prescription.reps,rir:row.prescription.rir,method:'dynamic'}});
        assert.equal(review.status,'operation_review',JSON.stringify(review));w=(await accept(w,review)).workspace;
    }
    assert.deepEqual(w.plans[0].weeks[0],original[0]);
    for(let i=1;i<4;i++)assert.deepEqual(w.plans[0].weeks[i].audit,original[i].audit);
    for(let i=0;i<4;i++){
        w=await completeVolumeFixtureWorkout(w,'2026-12-'+String(1+i*7).padStart(2,'0'),'authored-method-'+i);
        const receipt=w.coachingReceipts.find(r=>r.workoutId==='authored-method-'+i&&r.identity.exerciseId==='db_curl');
        assert.equal(receipt.progressionContext.method,i===0?'double':'dynamic');
        if(i===1){
            const prior=w.coachingReceipts.find(r=>r.workoutId==='authored-method-0'&&r.identity.exerciseId==='db_curl');
            assert.ok(receipt.sets.every((r,j)=>r.load<=prior.sets[j].load));
        }
    }
    const before=structuredClone(w),p=w.plans[0],inputs=await deriveBrowserRenewalInputs(p,EXERCISES,'authored-method-renewal');
    assert.equal(inputs.status,'renewal_inputs_ready',JSON.stringify(inputs));
    const renewal=await reviewContinuousRenewal(w,{planId:p.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
        targetPolicyVersion:p.policyVersion,asOf:Date.parse('2026-12-25T12:00Z'),templates:inputs.templates,
        recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints});
    assert.equal(renewal.status,'renewal_review_ready',JSON.stringify(renewal));
    assert.ok(['review_maintain_structure','review_evidence_maintenance'].includes(renewal.action),JSON.stringify(renewal));
    const proposed=renewal.review.proposal.plan,prior=p.weeks.at(-1).sessions[0].exercises.find(e=>e.exerciseId==='db_curl');
    const next=proposed.weeks.at(-1).sessions[0].exercises.find(e=>e.exerciseId==='db_curl');
    assert.deepEqual(next,prior);assert.deepEqual(proposed.weeks.slice(0,-1),p.weeks);
    const committed=await accept(w,renewal.review);assert.equal(committed.status,'operation_applied_for_persistence',JSON.stringify(committed));
    assert.deepEqual(committed.workspace.coachingReceipts,before.coachingReceipts);
    const complete=await completeVolumeFixtureWorkout(committed.workspace,'2026-12-29','authored-method-renewed');
    const receipt=complete.coachingReceipts.find(r=>r.workoutId==='authored-method-renewed'&&r.identity.exerciseId==='db_curl');
    assert.equal(receipt.progressionContext.method,'dynamic');
    assert.deepEqual(complete.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
    assert.deepEqual(w,before);
    console.log('AUTHORED_PROGRESSION_RENEWAL',JSON.stringify({actualWorkouts:complete.finishedWorkouts.length,receipts:complete.coachingReceipts.length,
        previousMethod:'double',authoredMethod:'dynamic',conservativeBoundary:true,renewal:renewal.action,retained:true,historyUnchanged:true}));
});


for(const scenario of ['ordinary','anchored','phase','exercise-intent','exercise-phase'])test('reviewed future topology requires a completed verified automatic recipe and exact separate consent'+(scenario==='anchored'?' with authored anchor reassignment':scenario==='phase'?' and reviewed phase strategy':scenario==='exercise-intent'?' with semantic exercise preferences':scenario==='exercise-phase'?' with semantic phase rotation':''),async()=>{
    const anchored=['anchored','phase','exercise-phase'].includes(scenario),phaseScenario=scenario==='phase',exerciseScenario=['exercise-intent','exercise-phase'].includes(scenario);
    const {normalizeBuilderChoices}=await import('./browser-builder-choices.mjs');
    const normalized=normalizeBuilderChoices({name:'Topology fixture',operation:'create_continuous',experience:'novice',volumeApproach:'minimalist',
        split:'full_body',count:3,minutes:120,barbellCap:2,equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:false,allowSupersets:false,includeWarmups:false,automaticPairing:'none',
        strengthStyle:'straight_curve',phases:[{phase:'hypertrophy_accumulation',weeks:phaseScenario?4:2}],anchors:anchored?[
            {dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'},
            {dayId:'d3',exerciseId:'back_squat',sets:3,role:'primary_strength'}]:[],excludedExerciseIds:[],preset:'auto_coach',goal:'manual'});
    assert.equal(normalized.status,'builder_ready');
    // The clear-floor refusal below (55 < 56 sets) is a property of the
    // unbudgeted roster. Pin that profile to it; the budgeted Builder roster
    // can clear this preference, which the other scenarios cover.
    if(scenario==='exercise-phase')delete normalized.input.visitBalance;
    const empty={revision:0,plans:[]};
    const created=await reviewPlanOperation(empty,{operation:'create_continuous',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'topology',
        preferences:normalized.preferences,construction:{kind:'automatic',preferences:normalized.preferences,input:{...normalized.input,catalog:EXERCISES}},
        configuration:normalized.configuration,calendar:normalized.calendar,recordConstructionRecipe:true});
    assert.equal(created.status,'operation_review',JSON.stringify(created).slice(0,3000));
    let w=(await accept(empty,created)).workspace;
    const q=()=>({operation:'advance_future_topology',expectedWorkspaceRevision:w.revision,sourcePlanId:'topology',expectedPlanRevision:w.plans[0].revision,
        targetPolicyVersion:'rewrite-v1',asOf:Date.parse('2026-12-13T12:00Z'),blockId:'topology-next',
        futureTopology:{split:'upper_lower',days:4,musclePriorities:{biceps:'high'},...(anchored?{anchorDayIds:['d1','d2']}:{})}});
    assert.equal((await reviewPlanOperation(w,q())).reason,'FUTURE_TOPOLOGY_SCOPE_REVIEW_REQUIRED');
    // Actual issued sessions and completed receipts, never synthetic week flags.
    const dates=['2026-12-01','2026-12-03','2026-12-05','2026-12-08','2026-12-10','2026-12-12',...(phaseScenario?['2026-12-15','2026-12-17','2026-12-19','2026-12-22','2026-12-24','2026-12-26']:[])];
    for(const [i,today] of dates.entries()){
        const p=w.plans[0],session=calendarToday(p,today).next,week=p.weeks.find(x=>x.id===session.weekId);
        const day=week.sessions.find(x=>x.dayId===session.dayId);
        const start=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:session.id,workoutId:'topology-workout-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:day.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:5,maximum:500,increment:2.5},calibrationLoad:50}))});
        assert.equal(start.status,'training_ready',JSON.stringify(start).slice(0,3000));w=start.workspace;
        const event=(type,extra={})=>{const a=w.activeWorkout;
            const result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{id:'topology-'+i+'-'+a.revision,type,
                workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify(result).slice(0,3000));w=result.workspace;};
        for(const row of w.activeWorkout.rows)event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
        event('finish');
    }
    const before=structuredClone(w);
    if(phaseScenario){
        const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
        const {reviewContinuousRenewal}=await import('./continuous-renewal.mjs');
        const asOf=Date.parse('2026-12-27T12:00Z'),phases=[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3},{phase:'peak',weeks:1}];
        const request={operation:'configure_phase_strategy',expectedWorkspaceRevision:w.revision,sourcePlanId:'topology',expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',asOf,phaseStrategy:{goal:'powerbuilding',phases}};
        const bad=structuredClone(request);bad.phaseStrategy.phases[0].weeks=2;
        assert.equal((await reviewPlanOperation(w,bad)).reason,'REVIEWED_PHASE_STRATEGY_REQUIRED');
        const strategy=await reviewPlanOperation(w,request);assert.equal(strategy.status,'operation_review',JSON.stringify(strategy).slice(0,6000));
        assert.deepEqual(w,before);assert.deepEqual(strategy.proposal.plan.weeks,w.plans[0].weeks);
        assert.equal(strategy.proposal.transition.phaseStrategyReview.readiness.reason,'COACH_PHASE_PERMISSION_REQUIRED');
        assert.equal(strategy.proposal.transition.phaseStrategyReview.readiness.nextPhase,null);
        assert.equal(strategy.proposal.plan.continuous.permissions.phase,false,'strategy review must not enable phase permission');
        const forged=structuredClone(strategy);forged.proposal.plan.preferences.phaseStrategy.weeksByPhase.strength_accumulation=8;forged.approvalFingerprint=await fingerprint(forged.proposal);
        assert.equal((await accept(w,forged)).reason,'PHASE_STRATEGY_REVIEW_CHANGED');
        const applied=await accept(w,strategy);assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied).slice(0,4000));
        const strategyWorkspace=applied.workspace,configured=strategyWorkspace.plans[0];
        assert.deepEqual(configured.weeks,w.plans[0].weeks);assert.deepEqual(strategyWorkspace.finishedWorkouts,w.finishedWorkouts);assert.deepEqual(strategyWorkspace.coachingReceipts,w.coachingReceipts);
        assert.equal(configured.continuous.permissions.phase,false);assert.equal((await restoreSavedConstruction(configured,EXERCISES)).status,'saved_construction_ready');
        const permission=await reviewPlanOperation(strategyWorkspace,{operation:'configure_continuous',expectedWorkspaceRevision:strategyWorkspace.revision,
            sourcePlanId:configured.id,expectedPlanRevision:configured.revision,targetPolicyVersion:configured.policyVersion,
            configuration:{...configured.continuous,permissions:{...configured.continuous.permissions,phase:true}}});
        assert.equal(permission.status,'operation_review',JSON.stringify(permission).slice(0,3000));
        assert.deepEqual(permission.proposal.plan.weeks,configured.weeks);assert.deepEqual(permission.proposal.plan.preferences,configured.preferences);
        const granted=await accept(strategyWorkspace,permission);assert.equal(granted.status,'operation_applied_for_persistence',JSON.stringify(granted).slice(0,3000));
        const nw=granted.workspace,p=nw.plans[0];assert.equal(p.continuous.permissions.phase,true);
        assert.deepEqual(nw.finishedWorkouts,w.finishedWorkouts);assert.deepEqual(nw.coachingReceipts,w.coachingReceipts);
        assert.equal((await restoreSavedConstruction(p,EXERCISES)).status,'saved_construction_ready');
        const inputs=await deriveBrowserRenewalInputs(p,EXERCISES,'strength-after-strategy');assert.equal(inputs.status,'renewal_inputs_ready',JSON.stringify(inputs).slice(0,3000));
        const next=await reviewContinuousRenewal(nw,{planId:p.id,expectedWorkspaceRevision:nw.revision,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,asOf,templates:inputs.templates,recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints});
        assert.equal(next.status,'renewal_review_ready',JSON.stringify(next).slice(0,8000));assert.equal(next.action,'review_next_phase');
        const renewed=await accept(nw,next.review);assert.equal(renewed.status,'operation_applied_for_persistence',JSON.stringify(renewed).slice(0,5000));
        const rp=renewed.workspace.plans[0],appended=rp.weeks.slice(p.weeks.length);assert.equal(appended.length,3);assert.ok(appended.every(v=>v.phase==='strength_accumulation'&&v.audit.status==='pass'&&p.preferences.anchors.every(a=>v.sessions.find(s=>s.dayId===a.dayId).exercises.some(e=>e.exerciseId===a.exerciseId&&e.sets===a.sets&&e.prescription.role===a.role))));
        assert.deepEqual(rp.weeks.slice(0,p.weeks.length),p.weeks);assert.deepEqual(renewed.workspace.finishedWorkouts,w.finishedWorkouts);assert.deepEqual(renewed.workspace.coachingReceipts,w.coachingReceipts);
        console.log('FUTURE_PHASE_STRATEGY_ACCEPTANCE',JSON.stringify({actualWorkouts:w.finishedWorkouts.length,goal:p.preferences.goal,from:p.weeks.at(-1).phase,to:appended[0].phase,sets:[p.weeks.at(-1).audit.workingSets,...appended.map(v=>v.audit.workingSets)],anchors:2,historyUnchanged:true,forgeryRefused:true,phasePermissionRefused:true,phasePermissionSeparatelyApproved:true}));return;
    }
    assert.equal((await reviewPlanOperation(w,{...q(),futureTopology:{split:'pplul',days:3,musclePriorities:{}}})).reason,'INVALID_FUTURE_TOPOLOGY');
    if(anchored){const missing=q();delete missing.futureTopology.anchorDayIds;
        assert.equal((await reviewPlanOperation(w,missing)).reason,'FUTURE_TOPOLOGY_AUTHORED_ANCHOR_MAPPING_REQUIRED');
        assert.equal((await reviewPlanOperation(w,{...q(),futureTopology:{...q().futureTopology,anchorDayIds:['d1','d9']}})).reason,'FUTURE_TOPOLOGY_AUTHORED_ANCHOR_MAPPING_REQUIRED');}
    if(exerciseScenario){
        const {compileAutomaticIntent}=await import('./automatic-intent.mjs');
        const {auditFutureExerciseIntent}=await import('./future-exercise-intent.mjs');
        const {commitPlanReview,undoPlanCommit}=await import('./plan-transactions.mjs');
        const {reviewRenewedOrdinaryReconstruction}=await import('./plan-operations.mjs');
        const baseline=await reviewPlanOperation(w,q());
        assert.equal(baseline.status,'operation_review',JSON.stringify(baseline).slice(0,3000));
        const dest=baseline.proposal.plan.weeks.at(-1),saved=await restoreSavedConstruction(baseline.proposal.plan,EXERCISES);
        assert.equal(saved.status,'saved_construction_ready');
        const compiled=compileAutomaticIntent(saved.construction.input);assert.equal(compiled.status,'automatic_intent_compiled');
        const options=compiled.contract.phases[0].visits,defs=new Map(EXERCISES.map(e=>[e.id,e]));
        const day=dest.sessions[0],intent=day.intent;
        let selected=null,refusals=[];
        for(const row of day.exercises.filter(e=>e.prescription.role==='hypertrophy_isolation'&&!e.userOwned&&!e.protected)){
            const family=defs.get(row.exerciseId).movementFamily;
            for(const v of options.filter(v=>v.dayId===day.dayId&&v.exerciseId!==row.exerciseId&&v.role==='hypertrophy_isolation'&&
                defs.get(v.exerciseId).movementFamily===family&&!day.exercises.some(e=>e.exerciseId===v.exerciseId)&&
                !defs.get(v.exerciseId).flags.bodyweight)){
                const choices=[{action:'exclude',dayIntent:intent,occurrence:1,exerciseId:row.exerciseId,role:'hypertrophy_isolation'},
                    {action:'include',dayIntent:intent,occurrence:1,exerciseId:v.exerciseId,role:'hypertrophy_isolation'}];
                const request={...q(),futureTopology:{...q().futureTopology,exerciseIntents:choices}};
                const reviewed=await reviewPlanOperation(w,request);
                if(reviewed.status==='operation_review'){selected={choices,reviewed,request};break;}
                refusals.push({from:row.exerciseId,to:v.exerciseId,reason:reviewed.reason});
            }
            if(selected)break;
        }
        assert.ok(selected,JSON.stringify({reason:'NO_FEASIBLE_SEMANTIC_EXERCISE_CHOICE',refusals:refusals.slice(0,30)}));
        const {choices,reviewed}=selected,consent=reviewed.proposal.transition.futureTopologyConsentFingerprint;
        assert.equal((await accept(w,reviewed)).reason,'EXACT_FUTURE_TOPOLOGY_CONSENT_REQUIRED');
        assert.deepEqual(reviewed.proposal.transition.futureTopologyConsent.exerciseIntentAfter,choices);
        const wrong=structuredClone(selected.request);wrong.futureTopology.exerciseIntents[0].occurrence=6;
        assert.equal((await reviewPlanOperation(w,wrong)).reason,'FUTURE_EXERCISE_DESTINATION_MAPPING_REQUIRED');
        const forged=structuredClone(reviewed);forged.proposal.plan.preferences.exerciseIntents=[];
        forged.approvalFingerprint=await fingerprint(forged.proposal);
        assert.equal((await applyPlanOperation(w,forged,{accepted:true,fingerprint:forged.approvalFingerprint,futureTopologyConsentFingerprint:consent})).reason,'FUTURE_TOPOLOGY_REVIEW_CHANGED');
        let state=structuredClone(w),writes=0;
        const store={read:async()=>structuredClone(state),compareAndSwap:async(expected,next)=>{
            if(expected.revision!==state.revision||expected.fingerprint!==await fingerprint(state))return false;
            state=structuredClone(next);writes++;return true;
        }};
        assert.equal((await commitPlanReview(store,reviewed,{accepted:true,fingerprint:reviewed.approvalFingerprint,
            futureTopologyConsentFingerprint:consent},'semantic-topology')).status,'transaction_committed');
        assert.equal(writes,1);assert.deepEqual(state.plans[0].preferences.exerciseIntents,choices);
        const committed=structuredClone(state);state=JSON.parse(JSON.stringify(state));
        assert.equal((await undoPlanCommit(store,{operationId:'semantic-topology',undoId:'semantic-topology-undo',
            expectedWorkspaceRevision:state.revision,accepted:true})).status,'transaction_undone');
        assert.equal(writes,2);assert.deepEqual(state.plans[0].preferences,w.plans[0].preferences);
        state=committed;
        let training=structuredClone(state),actualWorkouts=6,actualSets=0;
        const dates=['2026-12-14','2026-12-15','2026-12-17','2026-12-18','2026-12-21','2026-12-22','2026-12-24','2026-12-25','2026-12-28','2026-12-29','2026-12-31','2027-01-01'];
        for(let round=0;round<3;round++){
            const p=training.plans[0],week=p.weeks.at(-1);
            assert.deepEqual(p.preferences.exerciseIntents,choices);
            assert.equal(auditFutureExerciseIntent(choices,[week],EXERCISES).status,'future_exercise_intent_audited');
            assert.ok(week.audit.workingSets>=before.plans[0].weeks.at(-1).audit.workingSets);
            for(const operation of ['optimize','refresh']){
                const recipe=await restoreSavedConstruction(p,EXERCISES);
                const request={operation,sourcePlanId:p.id,expectedWorkspaceRevision:training.revision,expectedPlanRevision:p.revision,
                    targetPolicyVersion:p.policyVersion,scopeWeekIds:[week.id],recordConstructionRecipe:true,
                    ...(recipe.status==='saved_construction_ready'?{construction:recipe.construction}:{})};
                // A stale whole-plan recipe after renewal is not a reason
                // to skip reconstruction. Require native historical replay.
                const result=recipe.status==='saved_construction_ready'?await reviewPlanOperation(training,request):
                    await reviewRenewedOrdinaryReconstruction(training,request,EXERCISES);
                assert.equal(result.status,'operation_unchanged',JSON.stringify({round,operation,reason:result.reason,detail:result.detail}).slice(0,3000));
                if(round>0){
                    const missing=structuredClone(training);
                    missing.finishedWorkouts=missing.finishedWorkouts.filter(x=>x.issuance.weekId!==p.weeks.at(-2).id);
                    assert.notEqual((await reviewRenewedOrdinaryReconstruction(missing,request,EXERCISES)).status,'operation_unchanged');
                }
            }
            for(const today of dates.slice(round*4,(round+1)*4)){
                const plan=training.plans[0],entry=calendarToday(plan,today).next,
                    day=plan.weeks.find(w=>w.id===entry.weekId).sessions.find(d=>d.dayId===entry.dayId);
                const workoutId='semantic-actual-'+actualWorkouts;
                const start=startScheduledWorkout(training,{expectedWorkspaceRevision:training.revision,expectedPlanRevision:plan.revision,
                    planId:plan.id,sessionId:entry.id,workoutId,today,issuedAt:Date.parse(today+'T15:00Z'),
                    equipment:day.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                        inventory:{kind:'grid',unit:'lb',minimum:5,maximum:500,increment:2.5},calibrationLoad:50}))});
                assert.equal(start.status,'training_ready',JSON.stringify(start).slice(0,2500));training=start.workspace;
                assert.deepEqual(training.activeWorkout.rows.filter(r=>r.kind==='working').map(r=>r.identity.slotId),day.exercises.flatMap(e=>Array(e.sets).fill(e.slotId)));
                const event=(type,extra={})=>{
                    const a=training.activeWorkout,result=applyScheduledWorkoutEvent(training,{expectedWorkspaceRevision:training.revision,today,event:{
                        id:workoutId+'-'+a.revision,workoutId:a.workoutId,type,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                    assert.equal(result.status,'training_ready',JSON.stringify(result).slice(0,2500));training=result.workspace;
                };
                for(const row of training.activeWorkout.rows)event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
                event('finish');actualWorkouts++;actualSets+=day.exercises.reduce((n,e)=>n+e.sets,0);
            }
            if(round<2){
                const plan=training.plans[0],blockId='semantic-renew-'+round,
                    inputs=await deriveBrowserRenewalInputs(plan,EXERCISES,blockId);
                assert.equal(inputs.status,'renewal_inputs_ready',JSON.stringify(inputs).slice(0,3000));
                const renewal=await reviewContinuousRenewal(training,{planId:plan.id,expectedWorkspaceRevision:training.revision,
                    expectedPlanRevision:plan.revision,targetPolicyVersion:plan.policyVersion,asOf:Date.parse(dates[(round+1)*4]+'T12:00Z'),
                    templates:inputs.templates,recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints});
                assert.equal(renewal.status,'renewal_review_ready',JSON.stringify(renewal).slice(0,5000));
                assert.equal(renewal.action,'review_maintain_structure');
                assert.ok(renewal.review.proposal.transition.futureExerciseIntentAudit?.applied.length);
                const dropped=structuredClone(renewal.review);delete dropped.proposal.plan.preferences.exerciseIntents;
                dropped.approvalFingerprint=await fingerprint(dropped.proposal);
                assert.equal((await accept(training,dropped)).reason,'SEPARATE_FUTURE_EXERCISE_INTENT_REVIEW_REQUIRED');
                const altered=structuredClone(renewal.review);altered.proposal.transition.futureExerciseIntentAudit.applied=[];
                altered.approvalFingerprint=await fingerprint(altered.proposal);
                assert.equal((await accept(training,altered)).status,'operation_unresolved');
                const applied=await accept(training,renewal.review);
                assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied).slice(0,3000));training=applied.workspace;
            }
        }
        assert.equal(actualWorkouts,18);assert.equal(training.finishedWorkouts.length,18);
        assert.deepEqual(training.finishedWorkouts.slice(0,6),before.finishedWorkouts);
        assert.deepEqual(training.plans[0].preferences.exerciseIntents,choices);
        // A separate metadata review may never implicitly clear the preference.
        const final=training.plans[0],finalSnapshot=structuredClone(training);
        const metadata=await reviewPlanOperation(training,{operation:'rename_program',sourcePlanId:final.id,
            expectedWorkspaceRevision:training.revision,expectedPlanRevision:final.revision,targetPolicyVersion:final.policyVersion,
            programName:'Semantic topology renamed'});
        assert.equal(metadata.status,'operation_review',JSON.stringify(metadata).slice(0,3000));
        assert.deepEqual(metadata.proposal.plan.preferences.exerciseIntents,choices);
        const dropped=structuredClone(metadata);delete dropped.proposal.plan.preferences.exerciseIntents;
        dropped.approvalFingerprint=await fingerprint(dropped.proposal);
        assert.equal((await accept(training,dropped)).reason,'SEPARATE_FUTURE_EXERCISE_INTENT_REVIEW_REQUIRED');
        assert.deepEqual(training,finalSnapshot);
        // Only an actual completed boundary and distinct consent can clear it.
        const clear=await reviewPlanOperation(training,{operation:'advance_future_topology',sourcePlanId:final.id,
            expectedWorkspaceRevision:training.revision,expectedPlanRevision:final.revision,targetPolicyVersion:final.policyVersion,
            asOf:Date.parse('2027-01-02T12:00Z'),blockId:'semantic-explicit-clear',
            futureTopology:{split:final.preferences.split,days:final.preferences.days,musclePriorities:final.preferences.musclePriorities,exerciseIntents:[]}});
        // Both profiles clear the preference. The anchored exercise-phase
        // profile once refused here at its productive floor (55 < 56); a
        // focused muscle may now take a second variant on a long day, so the
        // cleared week reaches the floor without relaxing dose.
        {
        assert.equal(clear.status,'operation_review',JSON.stringify(clear).slice(0,4000));
        assert.deepEqual(clear.proposal.transition.futureTopologyConsent.exerciseIntentBefore,choices);
        assert.deepEqual(clear.proposal.transition.futureTopologyConsent.exerciseIntentAfter,[]);
        assert.equal((await accept(training,clear)).reason,'EXACT_FUTURE_TOPOLOGY_CONSENT_REQUIRED');
        const cleared=await applyPlanOperation(training,clear,{accepted:true,fingerprint:clear.approvalFingerprint,
            futureTopologyConsentFingerprint:clear.proposal.transition.futureTopologyConsentFingerprint});
        assert.equal(cleared.status,'operation_applied_for_persistence',JSON.stringify(cleared).slice(0,4000));
        assert.deepEqual(cleared.workspace.plans[0].preferences.exerciseIntents,[]);
        assert.deepEqual(cleared.workspace.plans[0].constructionRecipe.input.phases[0].exerciseIntents,[]);
        assert.deepEqual(cleared.workspace.finishedWorkouts,training.finishedWorkouts);
        assert.deepEqual(cleared.workspace.coachingReceipts,training.coachingReceipts);
        assert.deepEqual(cleared.workspace.plans[0].weeks.slice(0,-1),final.weeks);
        console.log('M3E_DURABLE_EXERCISE_INTENT_ACTUAL',JSON.stringify({choices,actualWorkouts,actualDestinationSets:actualSets,
            twoRenewals:true,exactIssuedOrder:true,historyPreserved:true,explicitConsent:true,coldUndo:true,
            forgedRenewalRefused:true,metadataDropRefused:true,explicitClear:true,allRenewalReconstructions:true}));
        }
        // Independent continuation from the unchanged, completed 18-workout
        // source: actual broad misses, reviewed recovery, actual reduced
        // sessions and exact productive restoration with persisted intent.
        let recovered=structuredClone(training),serial=0;
        const renewalAt=async(blockId,today,omit=false)=>{
            const plan=recovered.plans[0],inputs=await deriveBrowserRenewalInputs(plan,EXERCISES,blockId);
            assert.equal(inputs.status,'renewal_inputs_ready',JSON.stringify(inputs).slice(0,3000));
            return reviewContinuousRenewal(recovered,{planId:plan.id,expectedWorkspaceRevision:recovered.revision,
                expectedPlanRevision:plan.revision,targetPolicyVersion:plan.policyVersion,asOf:Date.parse(today+'T12:00Z'),
                templates:inputs.templates,recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints,
                ...(omit?{reviewTemporaryAccessoryOmission:true}:{})});
        };
        const commitRenewal=async(review)=>{
            assert.equal(review.status,'renewal_review_ready',JSON.stringify(review).slice(0,4500));
            assert.deepEqual(review.review.proposal.plan.preferences.exerciseIntents,choices);
            const result=await accept(recovered,review.review);
            assert.equal(result.status,'operation_applied_for_persistence',JSON.stringify(result).slice(0,3000));
            recovered=result.workspace;
        };
        const postPeakApprovals=[];
        const perform=async(dates,miss,restore=false,postPeak=false)=>{
            for(const today of dates){
                const plan=recovered.plans[0],entry=calendarToday(plan,today).next,week=plan.weeks.find(w=>w.id===entry.weekId),
                    day=week.sessions.find(d=>d.dayId===entry.dayId),workoutId='semantic-recovery-'+serial++;
                const request={expectedWorkspaceRevision:recovered.revision,expectedPlanRevision:plan.revision,
                    planId:plan.id,sessionId:entry.id,workoutId,today,issuedAt:Date.parse(today+'T15:00Z'),equipment:day.exercises.map(e=>{
                        const a=recovered.coachingReceipts.find(r=>r.weekId===plan.weeks.at(-2).id&&r.identity.slotId===e.slotId),
                            b=recovered.coachingReceipts.find(r=>r.weekId===plan.weeks.at(-3).id&&r.identity.slotId===e.slotId);
                        return {slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                            inventory:{kind:'grid',unit:'lb',minimum:5,maximum:500,increment:2.5},...(!restore?{calibrationLoad:50}:{}),
                            ...(restore&&a&&b?{restoration:{approved:true,recoveryReceiptId:a.receiptId,productiveReceiptId:b.receiptId}}:{})};
                    })};
                const beforeStart=structuredClone(recovered),approvedOmissions=new Set();
                let start=startScheduledWorkout(recovered,request);
                // A temporarily omitted exercise has no recovery receipt.
                // Obtain its exact read-only productive calibration, never
                // supply a generic calibration load or manufacture a receipt.
                for(let n=0;restore&&start.status==='training_unresolved'&&
                    ['EXACT_OMITTED_PRODUCTIVE_START_REVIEW_REQUIRED','EXACT_PRODUCTIVE_RESTORATION_START_REVIEW_REQUIRED'].includes(start.reason)&&n<day.exercises.length;n++){
                    const {slotId,restoration}=start.detail,stock=request.equipment.find(x=>x.slotId===slotId);
                    assert.ok(stock&&restoration?.approved);assert.deepEqual(recovered,beforeStart);
                    if(restoration.omittedRecoveryCalibration){
                        assert.equal(start.reason,'EXACT_OMITTED_PRODUCTIVE_START_REVIEW_REQUIRED');
                        assert.equal(restoration.recoveryReceiptId,undefined);
                        assert.ok(!recovered.coachingReceipts.some(r=>r.weekId===plan.weeks.at(-2).id&&r.identity.slotId===slotId));
                        approvedOmissions.add(slotId);
                    }
                    stock.restoration=restoration;
                    start=startScheduledWorkout(recovered,request);
                }
                // Returning from the peak requires its own explicit start
                // approval, distinct from accepting the new training block.
                // Take the exact source IDs from the canonical refusal,
                // not from the future plan's last two (unperformed) weeks.
                const reviewedPeak=new Set();
                const peakReasons=['POST_PEAK_STRENGTH_RESTORATION_APPROVAL_REQUIRED','POST_PEAK_ACCESSORY_RESTORATION_APPROVAL_REQUIRED'];
                while(postPeak&&start.status==='training_unresolved'&&peakReasons.includes(start.reason)){
                    const {slotId,recoveryReceiptId,productiveReceiptId}=start.detail,reason=start.reason;
                    assert.ok(!reviewedPeak.has(slotId));reviewedPeak.add(slotId);
                    const stock=request.equipment.find(x=>x.slotId===slotId);
                    assert.ok(stock&&!stock.restoration);
                    const taper=recovered.coachingReceipts.find(r=>r.receiptId===recoveryReceiptId);
                    const productive=recovered.coachingReceipts.find(r=>r.receiptId===productiveReceiptId);
                    assert.ok(taper&&productive&&taper.planId===plan.id&&productive.planId===plan.id);
                    assert.equal(taper.identity.slotId,slotId);assert.deepEqual(taper.identity,productive.identity);
                    assert.ok(taper.completedAt>productive.completedAt);
                    assert.ok(recovered.finishedWorkouts.some(w=>w.workoutId===taper.workoutId));
                    assert.ok(recovered.finishedWorkouts.some(w=>w.workoutId===productive.workoutId));
                    assert.deepEqual(recovered,beforeStart);
                    stock.restoration={approved:false,recoveryReceiptId,productiveReceiptId};
                    assert.equal(startScheduledWorkout(recovered,request).reason,reason);
                    stock.restoration={approved:true,recoveryReceiptId,productiveReceiptId:recoveryReceiptId};
                    assert.equal(startScheduledWorkout(recovered,request).reason,reason);
                    assert.deepEqual(recovered,beforeStart);
                    stock.restoration={approved:true,recoveryReceiptId,productiveReceiptId};
                    postPeakApprovals.push({slotId,reason,recoveryReceiptId,productiveReceiptId});
                    start=startScheduledWorkout(recovered,request);
                }
                if(restore)assert.deepEqual([...approvedOmissions].sort(),
                    (week.coachRecoveryDecision.restoredTemporaryAccessoryOmissions??[]).filter(o=>o.dayId===day.dayId).map(o=>o.slotId).sort());
                assert.equal(start.status,'training_ready',JSON.stringify(start).slice(0,4000));recovered=start.workspace;
                for(const row of recovered.activeWorkout.rows){
                    const a=recovered.activeWorkout,result=applyScheduledWorkoutEvent(recovered,{expectedWorkspaceRevision:recovered.revision,today,event:{
                        id:workoutId+'-'+a.revision,workoutId,type:'complete',expectedRevision:a.revision,at:a.lastEventAt+1000,rowId:row.id,
                        actual:{load:row.target.load,reps:miss?Math.max(1,row.target.reps-1):row.target.reps,rir:miss?0:row.target.rir,unit:'lb'}}});
                    assert.equal(result.status,'training_ready',JSON.stringify(result).slice(0,3000));recovered=result.workspace;
                }
                const a=recovered.activeWorkout,result=applyScheduledWorkoutEvent(recovered,{expectedWorkspaceRevision:recovered.revision,today,event:{
                    id:workoutId+'-'+a.revision,workoutId,type:'finish',expectedRevision:a.revision,at:a.lastEventAt+1000}});
                assert.equal(result.status,'training_ready',JSON.stringify(result).slice(0,3000));recovered=result.workspace;
            }
        };
        if(scenario==='exercise-phase'){
            const original=structuredClone(recovered),p=recovered.plans[0];
            const strategy=await reviewPlanOperation(recovered,{operation:'configure_phase_strategy',
                sourcePlanId:p.id,expectedWorkspaceRevision:recovered.revision,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,
                asOf:Date.parse('2027-01-04T12:00Z'),phaseStrategy:{goal:'powerbuilding',phases:[
                    {phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3},{phase:'peak',weeks:2}]}});
            assert.equal(strategy.status,'operation_review',JSON.stringify(strategy).slice(0,4000));
            assert.deepEqual(strategy.proposal.plan.preferences.exerciseIntents,choices);
            const saved=await accept(recovered,strategy);assert.equal(saved.status,'operation_applied_for_persistence');recovered=saved.workspace;
            const configured=recovered.plans[0];
            const permission=await reviewPlanOperation(recovered,{operation:'configure_continuous',sourcePlanId:configured.id,
                expectedWorkspaceRevision:recovered.revision,expectedPlanRevision:configured.revision,targetPolicyVersion:configured.policyVersion,
                configuration:{...configured.continuous,permissions:{...configured.continuous.permissions,phase:true}}});
            assert.equal(permission.status,'operation_review',JSON.stringify(permission).slice(0,3000));
            const granted=await accept(recovered,permission);assert.equal(granted.status,'operation_applied_for_persistence');recovered=granted.workspace;
            const {compileCoachPhase,auditCoachPhase}=await import('./coach-phase.mjs');
            const inputs=await deriveBrowserRenewalInputs(recovered.plans[0],EXERCISES,'semantic-strength');
            assert.equal(inputs.status,'renewal_inputs_ready');
            const bad=structuredClone(inputs.templates.review_next_phase.input);delete bad.phases[0].exerciseIntents;
            assert.equal(compileCoachPhase({plan:recovered.plans[0],receipts:recovered.coachingReceipts,
                finishedWorkouts:recovered.finishedWorkouts,asOf:Date.parse('2027-01-04T12:00Z'),template:bad}).reason,
                'COACH_PHASE_EXERCISE_INTENT_MISMATCH');
            const phases=[['strength_accumulation',3,'2027-01-04'],['peak',2,'2027-01-25'],['hypertrophy_accumulation',4,'2027-02-08'],
                ['strength_accumulation',3,'2027-03-08'],['peak',2,'2027-03-29'],['hypertrophy_accumulation',4,'2027-04-12']];
            const doses=[];
            for(const [phaseIndex,[phase,weeks,date]] of phases.entries()){
                const proposal=await renewalAt('semantic-phase-'+phaseIndex+'-'+phase,date);
                const previous=recovered.plans[0].weeks.slice(-2);
                const identity=w=>w.sessions.flatMap(d=>d.exercises.map(e=>[d.dayId,e.slotId,e.exerciseId,e.sets,e.prescription.role]));
                console.log('M3E_SEMANTIC_PHASE_BOUNDARY',JSON.stringify({destination:phase,actualWorkouts:recovered.finishedWorkouts.length,
                    status:proposal.status,action:proposal.action??null,reason:proposal.detail?.reason??proposal.reason??null,
                    previous:previous.map(w=>({phase:w.phase,week:w.weekInBlock,sets:w.audit.workingSets,rows:identity(w)}))}));
                assert.equal(proposal.action,'review_next_phase',JSON.stringify({phase,proposal}).slice(0,4500));
                const plan=proposal.review.proposal.plan,added=plan.weeks.slice(-weeks);
                assert.ok(added.every(w=>w.phase===phase&&w.audit.status==='pass'));
                const audit=proposal.review.proposal.transition.futureExerciseIntentAudit;
                assert.equal(audit.applied.length,phase==='hypertrophy_accumulation'?weeks:0);
                assert.equal(audit.deferred.length,phase==='hypertrophy_accumulation'?0:weeks);
                doses.push(added.map(w=>w.audit.workingSets));
                const rows=w=>w.sessions.flatMap(d=>d.exercises.map(e=>({id:JSON.stringify([d.dayId,e.slotId,e.exerciseId]),sets:e.sets})));
                const taper=phase==='peak'?added.slice(1).map((w,i)=>{
                    const before=rows(added[i]),after=rows(w),known=new Set(before.map(e=>e.id)),shared=after.filter(e=>known.has(e.id));
                    return {previousSlots:before.length,currentSlots:after.length,shared:shared.length,
                        familiarSets:shared.reduce((n,e)=>n+e.sets,0),currentSets:w.audit.workingSets,
                        exactSlotRetry:w.evidence?.exactPeakSlotRetention??null,
                        previousRows:before,currentRows:after,novelRows:after.filter(e=>!known.has(e.id))};
                }):[];
                console.log('M3E_SEMANTIC_PHASE_CONSTRUCTED',JSON.stringify({phase,weeklySets:doses.at(-1),applied:audit.applied.length,deferred:audit.deferred.length,taper}));
                for(const t of taper){
                    assert.ok(t.shared*100>=t.currentSlots*90,JSON.stringify(t));
                    assert.ok(t.familiarSets*100>=t.currentSets*90,JSON.stringify(t));
                    assert.ok(t.shared*100>=t.previousSlots*60,JSON.stringify(t));
                    assert.ok(t.currentSlots<=t.previousSlots,JSON.stringify(t));
                }
                // A second independent audit checks realized rows, not
                // only the solver options. Corrupt the forecast without
                // ever writing it or weakening the original constraints.
                const selection=proposal.review.proposal.transition.phaseSelection;
                const baseline=planWeekHistory(recovered.plans[0]).find(w=>w.id===selection.productiveDoseBaselineWeekId);
                assert.ok(baseline&&selection.semanticPhaseIntent===true);
                assert.equal(auditCoachPhase(added,selection,baseline).status,'phase_audit_pass');
                const badLedger=structuredClone(added);badLedger[0].audit.workingSets++;
                assert.equal(auditCoachPhase(badLedger,selection,baseline).reason,'SEMANTIC_PHASE_REALIZED_DOSE_MISMATCH');
                const fragmented=structuredClone(added),accessory=fragmented[0].sessions.flatMap(s=>s.exercises)
                    .find(e=>['hypertrophy_isolation','hypertrophy_compound'].includes(e.prescription.role)&&e.sets>=2&&!e.userOwned&&!e.protected);
                assert.ok(accessory);fragmented[0].audit.workingSets-=accessory.sets-1;accessory.sets=1;
                assert.equal(auditCoachPhase(fragmented,selection,baseline).reason,'SEMANTIC_PHASE_FRAGMENTED_ACCESSORY_DOSE');
                if(phase==='peak'){
                    const altered=structuredClone(added);
                    altered[1].sessions[0].intent='lower';
                    assert.equal(auditCoachPhase(altered,selection,baseline).reason,'SEMANTIC_PHASE_REALIZED_TAPER_NOT_COMPARABLE');
                }
                console.log('M3E_SEMANTIC_REALIZED_PHASE_AUDIT',JSON.stringify({phase,phaseIndex,exactDose:true,
                    fragmentedRefused:true,corruptedLedgerRefused:true,changedTaperScheduleRefused:phase==='peak'}));
                await commitRenewal(proposal);
                for(const operation of ['optimize','refresh']){
                    const current=recovered.plans[0],result=await reviewRenewedOrdinaryReconstruction(recovered,{operation,
                        sourcePlanId:current.id,expectedWorkspaceRevision:recovered.revision,expectedPlanRevision:current.revision,
                        targetPolicyVersion:current.policyVersion,scopeWeekIds:added.map(w=>w.id)},EXERCISES);
                    assert.equal(result.status,'operation_unchanged',JSON.stringify({phase,result}).slice(0,4000));
                }
                const completedBefore=recovered.finishedWorkouts.length;
                const actualWeeks=phaseIndex===phases.length-1?1:weeks;
                for(let i=0;i<actualWeeks;i++){
                    await perform([0,1,3,4].map(n=>new Date(Date.parse(date+'T00:00Z')+(i*7+n)*86400000).toISOString().slice(0,10)),false,false,phase==='hypertrophy_accumulation');
                    // Preserve the independently verified first-rotation
                    // milestone even if a later repeated phase fails.
                    if(phaseIndex===2&&i===0){
                        assert.equal(recovered.finishedWorkouts.length,42);
                        // One approval per lift that restores its load after the peak.
                        assert.ok(postPeakApprovals.length>0);
                        assert.deepEqual(recovered.plans[0].preferences.exerciseIntents,choices);
                        console.log('M3E_DURABLE_EXERCISE_INTENT_PHASE_ACTUAL',JSON.stringify({actualWorkouts:recovered.finishedWorkouts.length,
                            doses:[...doses],phases:phases.slice(0,3).map(p=>p[0]),deferredStrengthPeak:true,restoredHypertrophy:true,
                            forgedTemplateRefused:true,optimizeRefresh:true}));
                    }
                }
                assert.equal(recovered.finishedWorkouts.length-completedBefore,actualWeeks*4);
                for(const w of added.slice(0,actualWeeks)){
                    const executed=recovered.plans[0].weeks.find(x=>x.id===w.id);
                    assert.equal(executed.status,'completed');
                    assert.deepEqual(executed.sessions,w.sessions);
                    const receipts=recovered.coachingReceipts.filter(r=>r.weekId===w.id);
                    assert.equal(receipts.length,w.sessions.reduce((n,d)=>n+d.exercises.length,0));
                    assert.equal(receipts.flatMap(r=>r.sets).filter(s=>s.status==='performed').length,w.audit.workingSets);
                }
                // Cold reload the actual journal and prove every completed
                // phase workout and its canonical receipt, without copying
                // either phase's consent or history into a new occurrence.
                const {workoutReceipts}=await import('./session-runtime.mjs');
                const cold=JSON.parse(JSON.stringify(recovered));
                for(const actual of cold.finishedWorkouts.slice(completedBefore)){
                    const replay=restoreWorkout(actual);
                    assert.equal(replay.status,'session_ready');
                    assert.deepEqual(replay.state,actual);
                    const receipts=workoutReceipts(replay.state);
                    assert.equal(receipts.status,'receipts_ready');
                    assert.deepEqual(receipts.receipts,cold.coachingReceipts.filter(r=>r.workoutId===actual.workoutId));
                }
                assert.deepEqual(cold,recovered);
                recovered=cold;
                console.log('M3E_SEMANTIC_PHASE_EXACT_ISSUANCE',JSON.stringify({phase,actualWorkouts:actualWeeks*4,
                    actualWorkingSets:added.slice(0,actualWeeks).reduce((n,w)=>n+w.audit.workingSets,0),
                    exactReceipts:true,exactSessions:true}));
            }
            assert.deepEqual(recovered.finishedWorkouts.slice(0,original.finishedWorkouts.length),original.finishedWorkouts);
            assert.deepEqual(recovered.plans[0].preferences.exerciseIntents,choices);
            assert.ok(postPeakApprovals.some(a=>a.reason==='POST_PEAK_STRENGTH_RESTORATION_APPROVAL_REQUIRED'));
            assert.equal(recovered.finishedWorkouts.length,78);
            assert.equal(new Set(postPeakApprovals.map(a=>a.recoveryReceiptId)).size,postPeakApprovals.length);
            assert.ok(postPeakApprovals.filter(a=>a.reason==='POST_PEAK_STRENGTH_RESTORATION_APPROVAL_REQUIRED').length>=4);
            console.log('M3E_REPEATED_SEMANTIC_PHASE_ACTUAL',JSON.stringify({actualWorkouts:recovered.finishedWorkouts.length,
                phaseTransitions:phases.length,doses,coldReplay:true,exactReceipts:true,freshPostPeakConsent:true,allPriorHistoryPreserved:true}));
            console.log('M3E_SEMANTIC_POST_PEAK_APPROVALS',JSON.stringify({count:postPeakApprovals.length,
                strength:postPeakApprovals.filter(a=>a.reason==='POST_PEAK_STRENGTH_RESTORATION_APPROVAL_REQUIRED').length,
                accessory:postPeakApprovals.filter(a=>a.reason==='POST_PEAK_ACCESSORY_RESTORATION_APPROVAL_REQUIRED').length,
                actualSources:true,declinedRefused:true,forgedRefused:true,noWritesBeforeStart:true}));

            return;
        }
        let next=await renewalAt('semantic-adverse-1','2027-01-04');
        assert.equal(next.action,'review_maintain_structure');await commitRenewal(next);
        await perform(['2027-01-04','2027-01-05','2027-01-07','2027-01-08'],true);
        next=await renewalAt('semantic-adverse-2','2027-01-11');
        let recoveryDate='2027-01-11',restoreDate='2027-01-18';
        if(next.action==='review_maintain_structure'){
            await commitRenewal(next);await perform(['2027-01-11','2027-01-12','2027-01-14','2027-01-15'],true);
            recoveryDate='2027-01-18';restoreDate='2027-01-25';next=await renewalAt('semantic-recovery','2027-01-18');
        }
        // Manual-goal Builder deliberately disabled phase changes. The
        // two completed adverse weeks must NOT cause a deload until
        // the athlete separately permits that phase transition.
        assert.equal(next.action,'review_volume_reduction',JSON.stringify(next).slice(0,4500));
        assert.equal(next.assessment.reason,'REPEATED_BROAD_HARD_MISSES');
        assert.equal(next.assessment.configuration.permissions.phase,false);
        // One rep short at RIR 0 is a hard miss wherever the target sits at the
        // bottom of its range; nearly every comparable set misses.
        assert.ok(next.assessment.evidence.every(e=>e.hardMisses>0&&e.hardMisses>=e.comparable*.9),JSON.stringify(next.assessment.evidence.map(e=>[e.hardMisses,e.comparable])));
        const source=recovered.plans[0],beforePermission=structuredClone(recovered);
        const grant=await reviewPlanOperation(recovered,{operation:'configure_continuous',sourcePlanId:source.id,
            expectedWorkspaceRevision:recovered.revision,expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,
            configuration:{...source.continuous,permissions:{...source.continuous.permissions,phase:true}}});
        assert.equal(grant.status,'operation_review',JSON.stringify(grant).slice(0,3000));
        assert.deepEqual(grant.proposal.plan.weeks,source.weeks);
        assert.deepEqual(grant.proposal.plan.preferences,source.preferences);
        const granted=await accept(recovered,grant);
        assert.equal(granted.status,'operation_applied_for_persistence',JSON.stringify(granted).slice(0,3000));
        recovered=granted.workspace;
        assert.deepEqual(recovered.finishedWorkouts,beforePermission.finishedWorkouts);
        assert.deepEqual(recovered.coachingReceipts,beforePermission.coachingReceipts);
        next=await renewalAt('semantic-authorized-recovery',recoveryDate);
        if(next.status==='renewal_waiting'&&next.detail?.action==='review_recovery_week'){
            assert.equal(next.review,null);
            next=await renewalAt('semantic-reviewed-recovery',recoveryDate,true);
        }
        assert.equal(next.action,'review_recovery_week',JSON.stringify(next).slice(0,4500));
        const productive=structuredClone(recovered.plans[0].weeks.at(-1)),history=structuredClone(recovered.finishedWorkouts);
        assert.ok(next.review.proposal.transition.futureExerciseIntentAudit.deferred.length);
        await commitRenewal(next);const reduced=recovered.plans[0].weeks.at(-1);
        assert.equal(reduced.phase,'recovery');assert.ok(reduced.audit.workingSets<productive.audit.workingSets);
        const daysFrom=d=>[0,1,3,4].map(n=>new Date(Date.parse(d+'T00:00Z')+n*86400000).toISOString().slice(0,10));
        await perform(daysFrom(recoveryDate),false);
        const restoration=await renewalAt('semantic-restoration',restoreDate);
        assert.equal(restoration.action,'review_productive_restoration',JSON.stringify(restoration).slice(0,4500));
        assert.ok(restoration.review.proposal.transition.futureExerciseIntentAudit.applied.length);
        await commitRenewal(restoration);const restored=recovered.plans[0].weeks.at(-1);
        assert.deepEqual(restored.sessions,productive.sessions);
        assert.equal(auditFutureExerciseIntent(choices,[restored],EXERCISES).status,'future_exercise_intent_audited');
        for(const operation of ['optimize','refresh']){
            const p=recovered.plans[0],result=await reviewRenewedOrdinaryReconstruction(recovered,{operation,sourcePlanId:p.id,
                expectedWorkspaceRevision:recovered.revision,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,scopeWeekIds:[restored.id]},EXERCISES);
            assert.equal(result.status,'operation_unchanged',JSON.stringify(result).slice(0,3000));
        }
        await perform(daysFrom(restoreDate),false,true);
        assert.deepEqual(recovered.finishedWorkouts.slice(0,history.length),history);
        assert.deepEqual(recovered.plans[0].preferences.exerciseIntents,choices);
        console.log('M3E_DURABLE_EXERCISE_INTENT_RECOVERY_ACTUAL',JSON.stringify({actualWorkouts:recovered.finishedWorkouts.length,
            workingSets:[productive.audit.workingSets,reduced.audit.workingSets,restored.audit.workingSets],exactRestoredSessions:true,
            intentDeferredDuringRecovery:true,restoredIntent:true,optimizeRefresh:true,historyPreserved:true,phasePermissionSeparatelyGranted:true}));
        return;
    }
    const r=await reviewPlanOperation(w,q());
    assert.equal(r.status,'operation_review',JSON.stringify(r).slice(0,8000));
    assert.deepEqual(w,before);
    assert.equal((await accept(w,r)).reason,'EXACT_FUTURE_TOPOLOGY_CONSENT_REQUIRED');
    const consent=r.proposal.transition.futureTopologyConsentFingerprint;
    const forged=structuredClone(r);forged.proposal.plan.weeks[0].sessions[0].exercises[0].sets=99;forged.approvalFingerprint=await fingerprint(forged.proposal);
    assert.equal((await applyPlanOperation(w,forged,{accepted:true,fingerprint:forged.approvalFingerprint,futureTopologyConsentFingerprint:consent})).reason,'FUTURE_TOPOLOGY_REVIEW_CHANGED');
    const applied=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint,futureTopologyConsentFingerprint:consent});
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied).slice(0,4000));
    const p=applied.workspace.plans[0],next=p.weeks.at(-1);
    assert.equal(next.sessions.length,4);assert.equal(p.preferences.split,'upper_lower');
    assert.equal(p.preferences.musclePriorities.biceps,'high');assert.equal(next.audit.status,'pass');
    if(anchored){const expected=normalized.preferences.anchors.map((a,i)=>({...a,dayId:['d1','d2'][i]}));
        assert.deepEqual(p.preferences.anchors,expected);assert.deepEqual(p.constructionRecipe.input.phases[0].anchors,expected);
        for(const a of expected)assert.ok(next.sessions.find(s=>s.dayId===a.dayId).exercises.some(e=>e.exerciseId===a.exerciseId&&e.sets===a.sets&&e.prescription.role===a.role));
        assert.equal(r.proposal.transition.futureTopologyConsent.anchorChanges[1].fromDayId,'d3');
        assert.equal(r.proposal.transition.futureTopologyConsent.anchorChanges[1].toDayId,'d2');}
    assert.ok(next.audit.workingSets>=before.plans[0].weeks.at(-1).audit.workingSets);
    assert.deepEqual(p.constructionRecipe.input.phases[0].reviewedProductiveContinuation,{policyVersion:'productive-continuation-v1',minimumWorkingSets:before.plans[0].weeks.at(-1).audit.workingSets});
    assert.deepEqual(p.weeks.slice(0,-1),before.plans[0].weeks);assert.deepEqual(applied.workspace.finishedWorkouts,before.finishedWorkouts);
    assert.deepEqual(applied.workspace.coachingReceipts,before.coachingReceipts);
    assert.equal((await restoreSavedConstruction(p,EXERCISES)).status,'saved_construction_ready');
    console.log(anchored?'FUTURE_TOPOLOGY_AUTHORED_ANCHOR_ACCEPTANCE':'FUTURE_TOPOLOGY_ENGINE_ACCEPTANCE',JSON.stringify({sessions:next.sessions.length,split:p.preferences.split,priority:p.preferences.musclePriorities.biceps,previousSets:before.plans[0].weeks.at(-1).audit.workingSets,nextSets:next.audit.workingSets,finishedWorkouts:before.finishedWorkouts.length}));
});


test('authored progression continuity: ordinary renewed maintenance Optimize and Refresh require exact reconstructed round and actual receipts',async()=>{
    const {workspace:w}=await createVolumeFixtureBaseline();
    const p=w.plans[0],inputs=await deriveBrowserRenewalInputs(p,EXERCISES,'ordinary-maintenance-review');
    assert.equal(inputs.status,'renewal_inputs_ready',JSON.stringify(inputs));
    const renewal=await reviewContinuousRenewal(w,{planId:p.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
        targetPolicyVersion:p.policyVersion,asOf:Date.parse('2026-12-25T12:00Z'),templates:inputs.templates,
        recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints});
    assert.equal(renewal.status,'renewal_review_ready',JSON.stringify(renewal));
    assert.equal(renewal.action,'review_maintain_structure','four comparable actual workouts support native maintenance');
    const missingFirst=structuredClone(w);
    missingFirst.finishedWorkouts=missingFirst.finishedWorkouts.filter(x=>x.workoutId!=='experiment-2');
    const missingSnapshot=structuredClone(missingFirst);
    const denied=await reviewContinuousRenewal(missingFirst,{planId:p.id,expectedWorkspaceRevision:w.revision,
        expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,asOf:Date.parse('2026-12-25T12:00Z'),
        templates:inputs.templates,recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints});
    assert.notEqual(denied.status,'renewal_review_ready','even an unchanged first maintenance decision needs both actual weeks');
    assert.deepEqual(missingFirst,missingSnapshot);
    const committed=await accept(w,renewal.review);assert.equal(committed.status,'operation_applied_for_persistence');
    const next=committed.workspace,plan=next.plans[0],last=plan.weeks.at(-1),before=structuredClone(next);
    assert.equal((await restoreSavedConstruction(plan,EXERCISES)).reason,'SAVED_CONSTRUCTION_STALE');
    assert.deepEqual(plan.weeks.slice(0,-1),p.weeks);assert.deepEqual(last.sessions,p.weeks.at(-1).sessions);
    assert.ok(last.coachMaintenanceDecision,'first unchanged native maintenance retains exact decision');
    assert.deepEqual(last.coachMaintenanceDecision.evidenceWeekIds,p.weeks.slice(-2).map(x=>x.id));
    const {reviewRenewedOrdinaryReconstruction}=await import('./plan-operations.mjs');
    const q={operation:'optimize',expectedWorkspaceRevision:next.revision,sourcePlanId:plan.id,expectedPlanRevision:plan.revision,
        targetPolicyVersion:plan.policyVersion,scopeWeekIds:[last.id]};
    for(const operation of ['optimize','refresh']){
        const r=await reviewRenewedOrdinaryReconstruction(next,{...q,operation},EXERCISES);
        assert.equal(r.status,'operation_unchanged',JSON.stringify(r));assert.equal(r.evidence.kind,'renewed_ordinary_round_reconstructed');
        assert.equal(r.evidence.workingSets,8);assert.equal(r.evidence.actualPredecessorVerified,true);assert.equal(r.proposal,null);
        assert.equal(r.evidence.maintenanceDecisionReplayed,true);assert.equal(r.evidence.reviewedEffortReset,false);
        assert.deepEqual(r.evidence.evidenceWeeksVerified,p.weeks.slice(-2).map(x=>x.id));
        const missing=structuredClone(next);missing.finishedWorkouts=missing.finishedWorkouts.filter(x=>x.workoutId!=='experiment-2');
        const saved=structuredClone(missing);
        assert.notEqual((await reviewRenewedOrdinaryReconstruction(missing,{...q,operation},EXERCISES)).status,'operation_unchanged');
        assert.deepEqual(missing,saved);
    }
    for(const changed of [n=>{n.coachingReceipts=n.coachingReceipts.slice(0,-1);},n=>{n.plans[0].constructionRecipe.input.phases[0].weeks++;},
        n=>{n.plans[0].weeks.at(-1).sessions[0].exercises[0].prescription.rir++;}]){
        const bad=structuredClone(next);changed(bad);const snapshot=structuredClone(bad);
        assert.notEqual((await reviewRenewedOrdinaryReconstruction(bad,q,EXERCISES)).status,'operation_unchanged');assert.deepEqual(bad,snapshot);
    }
    assert.notEqual((await reviewRenewedOrdinaryReconstruction(next,{...q,scopeWeekIds:[p.weeks[0].id,last.id]},EXERCISES)).status,'operation_unchanged');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs'),{createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const pc=createBrowserTrainingController({read:async()=>structuredClone(next),compareAndSwap:async()=>{throw Error('review only');}});
    const ui=createTrainingScreenSession(pc,{today:()=> '2026-12-29',clock:()=>({wallMs:Date.parse('2026-12-29T15:00Z'),elapsedMs:0,timebaseId:'ordinary-review'}),newId:()=> 'ordinary-review'});
    await ui.select(plan.id);
    for(const operation of ['optimize','refresh']){
        const r=await ui.reviewReconstruction({workspaceRevision:next.revision,operation,fromWeekId:last.id});
        assert.equal(r.status,'operation_unchanged',JSON.stringify(r));assert.equal(r.evidence.actualPredecessorVerified,true);
    }
    assert.deepEqual(next,before);
    console.log('RENEWED_ORDINARY_OPTIMIZE_REFRESH',JSON.stringify({actualPredecessors:w.finishedWorkouts.length,workingSets:8,optimize:true,refresh:true,missingReceiptRefused:true,
        tamperedRecipeRefused:true,changedPrescriptionRefused:true,lockedScopeRefused:true,immutable:true}));
    console.log('NATIVE_UNCHANGED_MAINTENANCE_DECISION',JSON.stringify({actualPredecessors:4,workingSets:8,firstDecision:true,
        unchangedPrescriptions:true,effortReset:false,bothEvidenceWeeks:true,missingEarlierActualRefused:true,optimize:true,refresh:true,immutable:true}));
});


test('ordinary renewed high-volume five-day ULPPL: exact 120-set maintenance Optimize and Refresh and actual completion',async()=>{
    const {prefs,input}=highVolumeOrdinaryConstruction(),empty={revision:0,plans:[]};
    const r=await reviewPlanOperation(empty,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'high',preferences:prefs,configuration:continuousPreset('auto_coach').configuration,
        construction:{kind:'explicit',preferences:prefs,input},calendar:{},recordConstructionRecipe:true});
    assert.equal(r.status,'operation_review',JSON.stringify(r));let w=(await accept(empty,r)).workspace;

    const dates=highVolumeOrdinaryDates;
    const trained=[];
    const train=i=>{
        const p=w.plans[0],today=dates[i],next=calendarToday(p,today).next,
            week=p.weeks.find(x=>x.id===next.weekId),session=week.sessions.find(s=>s.dayId===next.dayId),workoutId='high-ordinary-'+i;
        const start=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:next.id,workoutId,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:session.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,
                attachmentId:'none',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5},calibrationLoad:100}))});
        assert.equal(start.status,'training_ready',JSON.stringify({reason:start.reason,detail:start.detail}));w=start.workspace;
        const apply=(type,extra={})=>{
            const a=w.activeWorkout,result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{
                id:'high-ordinary-event-'+a.revision,type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify({reason:result.reason,detail:result.detail}));w=result.workspace;
        };
        for(const row of [...w.activeWorkout.rows])apply('complete',{rowId:row.id,actual:{
            load:row.target.load,unit:'lb',reps:row.target.reps,rir:row.target.rir}});
        apply('finish');
        const receipts=w.coachingReceipts.filter(r=>r.workoutId===workoutId);
        assert.equal(receipts.length,6);assert.equal(receipts.reduce((a,r)=>a+r.sets.length,0),24);
        trained.push({week:week.absoluteWeek,workoutId,sets:24});
    };
    for(let i=0;i<10;i++)train(i);
    const before=structuredClone(w),source=w.plans[0],inputs=await deriveBrowserRenewalInputs(source,EXERCISES,'high-volume-maintenance');
    assert.equal(inputs.status,'renewal_inputs_ready',JSON.stringify(inputs).slice(0,4000));
    const renewal=await reviewContinuousRenewal(w,{planId:source.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:source.revision,
        targetPolicyVersion:source.policyVersion,asOf:Date.parse(dates[10]+'T12:00Z'),templates:inputs.templates,
        recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints});
    assert.equal(renewal.status,'renewal_review_ready',JSON.stringify({reason:renewal.reason,detail:renewal.detail}).slice(0,12000));
    assert.ok(['review_maintain_structure','review_evidence_maintenance'].includes(renewal.action),JSON.stringify({action:renewal.action}));
    const applied=await accept(w,renewal.review);assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied).slice(0,4000));w=applied.workspace;
    const plan=w.plans[0],round=plan.weeks.at(-1),snapshot=structuredClone(w);
    assert.deepEqual(plan.weeks.slice(0,-1),source.weeks);
    const roster=week=>week.sessions.map(s=>({dayId:s.dayId,exercises:s.exercises.map(e=>({slotId:e.slotId,exerciseId:e.exerciseId,sets:e.sets,role:e.prescription.role,rest:e.prescription.restSeconds,reps:e.prescription.reps}))}));
    assert.deepEqual(roster(round),roster(source.weeks.at(-1)));
    const beforeRows=source.weeks.at(-1).sessions.flatMap(s=>s.exercises),afterRows=round.sessions.flatMap(s=>s.exercises);
    // A hypertrophy block runs main lifts 3 to 2 RIR and accessories 2 to 1, so
    // the new round opens one RIR easier than the last week.
    assert.ok(afterRows.every((e,i)=>e.prescription.rir===beforeRows[i].prescription.rir+1),'canonical opening-week effort reset');
    assert.ok(round.coachMaintenanceDecision,'durable actual maintenance decision');
    assert.equal(round.audit.workingSets,120);assert.equal(round.sessions.length,5);assert.equal(round.sessions.flatMap(s=>s.exercises).length,30);
    const dose=w=>w.audit.ledgers.map(t=>[t.id,t.actual]).sort((a,b)=>a[0].localeCompare(b[0]));
    assert.deepEqual(dose(round),dose(source.weeks.at(-1)));
    const {reviewRenewedOrdinaryReconstruction}=await import('./plan-operations.mjs');
    for(const operation of ['optimize','refresh']){
        const q={operation,expectedWorkspaceRevision:w.revision,sourcePlanId:plan.id,expectedPlanRevision:plan.revision,
            targetPolicyVersion:plan.policyVersion,scopeWeekIds:[round.id]};
        const review=await reviewRenewedOrdinaryReconstruction(w,q,EXERCISES);
        assert.equal(review.status,'operation_unchanged',JSON.stringify(review));assert.equal(review.evidence.kind,'renewed_ordinary_round_reconstructed');
        assert.equal(review.evidence.workingSets,120);assert.equal(review.evidence.actualPredecessorVerified,true);
        assert.equal(review.evidence.maintenanceDecisionReplayed,true);assert.equal(review.evidence.reviewedEffortReset,true);
        assert.deepEqual(review.evidence.evidenceWeeksVerified,source.weeks.slice(-2).map(x=>x.id));
        const missingEarlier=structuredClone(w);missingEarlier.finishedWorkouts=missingEarlier.finishedWorkouts.slice(1);
        assert.notEqual((await reviewRenewedOrdinaryReconstruction(missingEarlier,q,EXERCISES)).status,'operation_unchanged');
        const altered=structuredClone(w);altered.plans[0].weeks.at(-1).coachMaintenanceDecision.templateFingerprint='0'.repeat(64);
        assert.notEqual((await reviewRenewedOrdinaryReconstruction(altered,q,EXERCISES)).status,'operation_unchanged');
        const missing=structuredClone(w);missing.finishedWorkouts=missing.finishedWorkouts.slice(0,-1);
        assert.notEqual((await reviewRenewedOrdinaryReconstruction(missing,q,EXERCISES)).status,'operation_unchanged');
    }
    assert.deepEqual(w,snapshot);
    // The stale full-plan hash is intentional after native maintenance.
    // A separate explicit original-round restart must reproduce the
    // verified original recipe, not silently copy the appended round.
    const {restoreSavedConstruction,fingerprint:restartFingerprint}=await import('./plan-operations.mjs');
    assert.equal((await restoreSavedConstruction(plan,EXERCISES)).reason,'SAVED_CONSTRUCTION_STALE');
    const restart={operation:'restart',restartScope:'original_round',sourcePlanId:plan.id,
        expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,targetPolicyVersion:plan.policyVersion,
        newPlanId:'restarted-high',calendar:{mode:'flexible'}};
    const corruptRestart=structuredClone(w);corruptRestart.coachingReceipts[0].sets[0].reps++;
    assert.notEqual((await reviewPlanOperation(corruptRestart,restart)).status,'operation_review');
    const reviewRestart=await reviewPlanOperation(w,restart);
    assert.equal(reviewRestart.status,'operation_review',JSON.stringify(reviewRestart).slice(0,3000));
    assert.equal(reviewRestart.proposal.transition.restartScope,'original_round');
    assert.deepEqual(reviewRestart.proposal.transition.excludedRenewalWeekIds,[round.id]);
    assert.equal(reviewRestart.proposal.plan.weeks.length,2);
    assert.ok(reviewRestart.proposal.plan.weeks.every(x=>x.status==='planned'&&x.audit.workingSets===120));
    assert.deepEqual(reviewRestart.proposal.plan.weeks.map(x=>x.sessions),source.weeks.map(x=>x.sessions));
    assert.deepEqual(w,snapshot);
    const forged=structuredClone(reviewRestart);forged.proposal.transition.excludedRenewalWeekIds=[];
    forged.approvalFingerprint=await restartFingerprint(forged.proposal);
    assert.notEqual((await accept(w,forged)).status,'operation_applied_for_persistence');
    let branch=structuredClone(w),restartSerial=0;
    const restartStore={read:async()=>structuredClone(branch),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==branch.revision||expected.fingerprint!==await restartFingerprint(branch))return false;
        branch=structuredClone(next);return true;
    }};
    const reopenRestart=()=>createTrainingScreenSession(createBrowserTrainingController(restartStore),{
        today:()=>dates[10],clock:()=>({wallMs:Date.parse(dates[10]+'T15:00Z'),elapsedMs:0,timebaseId:'restart-original'}),
        newId:()=> 'restart-original-'+(++restartSerial)});
    let restartScreen=reopenRestart();await restartScreen.read();await restartScreen.select(plan.id);
    const mountedRestart=await restartScreen.reviewReconstruction({workspaceRevision:branch.revision,operation:'restart',
        restartScope:'original_round',calendar:{mode:'flexible'}});
    assert.equal(mountedRestart.status,'operation_review',JSON.stringify(mountedRestart).slice(0,3000));
    assert.equal((await restartScreen.acceptPlanSettings({accepted:true,fingerprint:mountedRestart.approvalFingerprint})).status,'transaction_committed');
    assert.deepEqual(branch.plans[0],plan);assert.deepEqual(branch.finishedWorkouts,w.finishedWorkouts);
    assert.deepEqual(branch.coachingReceipts,w.coachingReceipts);assert.equal(branch.plans.length,2);
    const freshPlan=branch.plans[1];
    assert.equal((await restoreSavedConstruction(freshPlan,EXERCISES)).status,'saved_construction_ready');
    assert.ok(freshPlan.calendar.entries.every(e=>e.status==='planned'));
    branch=JSON.parse(JSON.stringify(branch));restartScreen=reopenRestart();await restartScreen.read();
    const undoRestart=await restartScreen.readPlanUndo({workspaceRevision:branch.revision});
    assert.equal(undoRestart.status,'plan_undo_available',JSON.stringify(undoRestart));
    assert.equal((await restartScreen.undoPlanSettings({workspaceRevision:branch.revision,operationId:undoRestart.operationId,accepted:true})).status,'transaction_undone');
    assert.deepEqual(branch.plans,w.plans);assert.deepEqual(branch.finishedWorkouts,w.finishedWorkouts);assert.deepEqual(branch.coachingReceipts,w.coachingReceipts);
    console.log('M3E_VERIFIED_ORIGINAL_ROUND_RESTART',JSON.stringify({actualSourceWorkouts:10,originalWeeks:2,sourceWeeks:3,weeklySets:120,
        actualMaintenanceReplay:true,corruptReceiptRefused:true,forgedScopeRefused:true,sourcePreserved:true,newExactRecipe:true,coldUndo:true}));
    for(let i=10;i<15;i++)train(i);
    assert.deepEqual(w.plans[0].weeks.map(x=>x.audit.workingSets),[120,120,120]);
    assert.deepEqual(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
    assert.deepEqual(w.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts);
    console.log('RENEWED_HIGH_VOLUME_ULPPL',JSON.stringify({actualWorkouts:trained.length,predecessors:10,renewed:5,weeklySets:[120,120,120],
        visits:30,directDoseRetained:true,exactRoster:true,reviewedEffortReset:true,maintenanceDecisionReplayed:true,optimize:true,refresh:true,missingWorkoutRefused:true,historyUnchanged:true}));

    // A second ordinary renewal must retain exact native decision lineage,
    // even if the opening-week effort is already the intended prescription.
    const secondSource=w.plans[0],completed=structuredClone(w),secondInputs=await deriveBrowserRenewalInputs(secondSource,EXERCISES,'high-volume-maintenance-2');
    assert.equal(secondInputs.status,'renewal_inputs_ready');
    const secondRequest={planId:secondSource.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:secondSource.revision,
        targetPolicyVersion:secondSource.policyVersion,asOf:Date.parse(dates[15]+'T12:00Z'),templates:secondInputs.templates,
        recoveryConstraints:secondInputs.recoveryConstraints,restorationConstraints:secondInputs.restorationConstraints};
    const missingBoundary=structuredClone(w);missingBoundary.finishedWorkouts=missingBoundary.finishedWorkouts.filter(x=>x.workoutId!=='high-ordinary-5');
    const denied=await reviewContinuousRenewal(missingBoundary,secondRequest);
    assert.notEqual(denied.status,'renewal_review_ready','missing first evidence-week actual cannot authorize reviewed chain');
    const second=await reviewContinuousRenewal(w,secondRequest);
    assert.equal(second.status,'renewal_review_ready',JSON.stringify({reason:second.reason,detail:second.detail}).slice(0,6000));
    assert.equal(second.action,'review_maintain_structure');
    const next=await accept(w,second.review);
    assert.equal(next.status,'operation_applied_for_persistence',JSON.stringify(next).slice(0,3000));w=next.workspace;
    const fourth=w.plans[0].weeks.at(-1),prior=secondSource.weeks.at(-1),reconstructionSnapshot=structuredClone(w);
    assert.ok(fourth.coachMaintenanceDecision,'second reviewed maintenance decision retained');
    assert.deepEqual(w.plans[0].weeks.slice(0,-1),secondSource.weeks);
    assert.deepEqual(roster(fourth),roster(prior));assert.deepEqual(dose(fourth),dose(prior));
    assert.equal(fourth.audit.workingSets,120);
    for(const operation of ['optimize','refresh']){
        const q={operation,expectedWorkspaceRevision:w.revision,sourcePlanId:secondSource.id,expectedPlanRevision:w.plans[0].revision,
            targetPolicyVersion:secondSource.policyVersion,scopeWeekIds:[fourth.id]};
        const reviewed=await reviewRenewedOrdinaryReconstruction(w,q,EXERCISES);
        assert.equal(reviewed.status,'operation_unchanged',JSON.stringify(reviewed));assert.equal(reviewed.evidence.maintenanceDecisionReplayed,true);
        assert.deepEqual(reviewed.evidence.evidenceWeeksVerified,secondSource.weeks.slice(-2).map(x=>x.id));
        assert.equal(reviewed.evidence.workingSets,120);
        const earlier=structuredClone(w);earlier.finishedWorkouts=earlier.finishedWorkouts.filter(x=>x.workoutId!=='high-ordinary-5');
        assert.notEqual((await reviewRenewedOrdinaryReconstruction(earlier,q,EXERCISES)).status,'operation_unchanged');
    }
    assert.deepEqual(w,reconstructionSnapshot);
    // Both reviewed renewals must be replayed, not merely the most recent.
    // Fifteen real workouts already exist; restart only the original round.
    const chainedPlan=w.plans[0],chainRequest={...restart,expectedWorkspaceRevision:w.revision,
        expectedPlanRevision:chainedPlan.revision,newPlanId:'restarted-high-chain'};
    const corruptedFirstDecision=structuredClone(w);
    corruptedFirstDecision.plans[0].weeks[2].coachMaintenanceDecision.templateFingerprint='0'.repeat(64);
    assert.notEqual((await reviewPlanOperation(corruptedFirstDecision,chainRequest)).status,'operation_review',
        'a corrupted historical renewal cannot be concealed by a valid latest renewal');
    const missingOriginal=structuredClone(w);
    missingOriginal.finishedWorkouts=missingOriginal.finishedWorkouts.filter(x=>x.workoutId!=='high-ordinary-0');
    assert.notEqual((await reviewPlanOperation(missingOriginal,chainRequest)).status,'operation_review');
    const chainReview=await reviewPlanOperation(w,chainRequest);
    assert.equal(chainReview.status,'operation_review',JSON.stringify(chainReview).slice(0,3000));
    assert.deepEqual(chainReview.proposal.transition.excludedRenewalWeekIds,[round.id,fourth.id]);
    assert.equal(chainReview.proposal.transition.maintenanceDecisionsReplayed,2);
    assert.equal(chainReview.proposal.transition.originalRoundWeeks,2);
    assert.equal(chainReview.proposal.transition.sourceActiveWeeks,4);
    assert.deepEqual(chainReview.proposal.plan.weeks.map(x=>x.sessions),source.weeks.map(x=>x.sessions));
    assert.ok(chainReview.proposal.plan.weeks.every(x=>x.status==='planned'&&x.audit.workingSets===120));
    assert.deepEqual(w,reconstructionSnapshot);
    branch=structuredClone(w);
    const openChain=()=>createTrainingScreenSession(createBrowserTrainingController(restartStore),{
        today:()=>dates[15],clock:()=>({wallMs:Date.parse(dates[15]+'T15:00Z'),elapsedMs:0,timebaseId:'restart-chain'}),
        newId:()=> 'restart-chain-'+(++restartSerial)});
    let chainScreen=openChain();await chainScreen.read();await chainScreen.select(chainedPlan.id);
    const chainMounted=await chainScreen.reviewReconstruction({workspaceRevision:branch.revision,operation:'restart',
        restartScope:'original_round',calendar:{mode:'flexible'}});
    assert.equal(chainMounted.status,'operation_review',JSON.stringify(chainMounted).slice(0,3000));
    assert.equal(chainMounted.proposal.transition.maintenanceDecisionsReplayed,2);
    assert.equal((await chainScreen.acceptPlanSettings({accepted:true,fingerprint:chainMounted.approvalFingerprint})).status,
        'transaction_committed');
    assert.deepEqual(branch.plans[0],chainedPlan);assert.deepEqual(branch.finishedWorkouts,w.finishedWorkouts);
    assert.deepEqual(branch.coachingReceipts,w.coachingReceipts);
    assert.equal((await restoreSavedConstruction(branch.plans[1],EXERCISES)).status,'saved_construction_ready');
    branch=JSON.parse(JSON.stringify(branch));chainScreen=openChain();await chainScreen.read();
    const chainUndo=await chainScreen.readPlanUndo({workspaceRevision:branch.revision});
    assert.equal(chainUndo.status,'plan_undo_available',JSON.stringify(chainUndo));
    assert.equal((await chainScreen.undoPlanSettings({workspaceRevision:branch.revision,operationId:chainUndo.operationId,
        accepted:true})).status,'transaction_undone');
    assert.deepEqual(branch.plans,w.plans);assert.deepEqual(branch.finishedWorkouts,w.finishedWorkouts);
    assert.deepEqual(branch.coachingReceipts,w.coachingReceipts);
    console.log('M3E_VERIFIED_CHAINED_ORIGINAL_ROUND_RESTART',JSON.stringify({actualSourceWorkouts:15,originalWeeks:2,
        sourceWeeks:4,weeklySets:120,replayedDecisions:2,oldDecisionCorruptionRefused:true,missingOriginalActualRefused:true,
        sourcePreserved:true,newExactRecipe:true,coldUndo:true}));
    for(let i=15;i<20;i++)train(i);
    assert.deepEqual(w.plans[0].weeks.map(x=>x.audit.workingSets),[120,120,120,120]);
    assert.deepEqual(w.finishedWorkouts.slice(0,15),completed.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts.slice(0,completed.coachingReceipts.length),completed.coachingReceipts);
    // At the fully completed boundary, all 20 actual workouts (including
    // the final renewed round) must be verified before copying anything.
    const completedPlan=w.plans[0],completedSnapshot=structuredClone(w),
        completedRequest={...chainRequest,expectedWorkspaceRevision:w.revision,expectedPlanRevision:completedPlan.revision,
            newPlanId:'restart-completed-chain'};
    const missingFinal=structuredClone(w);
    missingFinal.finishedWorkouts=missingFinal.finishedWorkouts.filter(x=>x.workoutId!=='high-ordinary-19');
    assert.notEqual((await reviewPlanOperation(missingFinal,completedRequest)).status,'operation_review');
    const corruptFinal=structuredClone(w);
    corruptFinal.coachingReceipts.at(-1).sets[0].reps++;
    assert.notEqual((await reviewPlanOperation(corruptFinal,completedRequest)).status,'operation_review');
    const completedReview=await reviewPlanOperation(w,completedRequest);
    assert.equal(completedReview.status,'operation_review',JSON.stringify(completedReview).slice(0,3000));
    assert.equal(completedReview.proposal.transition.sourceBoundary,'completed');
    assert.equal(completedReview.proposal.transition.completedSourceWeeks,4);
    assert.equal(completedReview.proposal.transition.maintenanceDecisionsReplayed,2);
    assert.deepEqual(completedReview.proposal.transition.excludedRenewalWeekIds,[round.id,fourth.id]);
    assert.deepEqual(completedReview.proposal.plan.weeks.map(x=>x.sessions),source.weeks.map(x=>x.sessions));
    assert.ok(completedReview.proposal.plan.weeks.every(x=>x.status==='planned'&&x.audit.workingSets===120));
    assert.deepEqual(w,completedSnapshot);
    const appliedCompleted=await accept(w,completedReview);
    assert.equal(appliedCompleted.status,'operation_applied_for_persistence',JSON.stringify(appliedCompleted).slice(0,3000));
    assert.deepEqual(appliedCompleted.workspace.plans[0],completedPlan);
    assert.deepEqual(appliedCompleted.workspace.finishedWorkouts,w.finishedWorkouts);
    assert.deepEqual(appliedCompleted.workspace.coachingReceipts,w.coachingReceipts);
    assert.equal((await restoreSavedConstruction(appliedCompleted.workspace.plans[1],EXERCISES)).status,'saved_construction_ready');
    branch=structuredClone(w);
    const completeDay=new Date(Date.parse(dates.at(-1)+'T12:00Z')+86400000).toISOString().slice(0,10);
    const openCompleted=()=>createTrainingScreenSession(createBrowserTrainingController(restartStore),{
        today:()=>completeDay,clock:()=>({wallMs:Date.parse(completeDay+'T15:00Z'),elapsedMs:0,timebaseId:'restart-completed'}),
        newId:()=> 'restart-completed-'+(++restartSerial)});
    let completedScreen=openCompleted();await completedScreen.read();await completedScreen.select(completedPlan.id);
    const completedMounted=await completedScreen.reviewReconstruction({workspaceRevision:branch.revision,operation:'restart',
        restartScope:'original_round',calendar:{mode:'flexible'}});
    assert.equal(completedMounted.status,'operation_review',JSON.stringify(completedMounted).slice(0,3000));
    assert.equal(completedMounted.proposal.transition.sourceBoundary,'completed');
    assert.equal((await completedScreen.acceptPlanSettings({accepted:true,fingerprint:completedMounted.approvalFingerprint})).status,
        'transaction_committed');
    assert.deepEqual(branch.plans[0],completedPlan);assert.deepEqual(branch.finishedWorkouts,w.finishedWorkouts);
    assert.deepEqual(branch.coachingReceipts,w.coachingReceipts);
    branch=JSON.parse(JSON.stringify(branch));completedScreen=openCompleted();await completedScreen.read();
    const completedUndo=await completedScreen.readPlanUndo({workspaceRevision:branch.revision});
    assert.equal(completedUndo.status,'plan_undo_available',JSON.stringify(completedUndo));
    assert.equal((await completedScreen.undoPlanSettings({workspaceRevision:branch.revision,operationId:completedUndo.operationId,
        accepted:true})).status,'transaction_undone');
    assert.deepEqual(branch.plans,w.plans);assert.deepEqual(branch.finishedWorkouts,w.finishedWorkouts);
    assert.deepEqual(branch.coachingReceipts,w.coachingReceipts);
    console.log('M3E_VERIFIED_COMPLETED_ORIGINAL_ROUND_RESTART',JSON.stringify({actualSourceWorkouts:20,originalWeeks:2,
        completedSourceWeeks:4,weeklySets:120,replayedDecisions:2,missingFinalActualRefused:true,corruptFinalReceiptRefused:true,
        sourcePreserved:true,newExactRecipe:true,coldUndo:true}));
    console.log('RENEWED_HIGH_VOLUME_ULPPL_CHAIN',JSON.stringify({actualWorkouts:trained.length,weeklySets:[120,120,120,120],
        exactRoster:true,directDoseRetained:true,twoReviewedDecisions:true,fullEvidenceWindows:true,missingEarlierActualRefused:true,
        optimize:true,refresh:true,historyUnchanged:true}));
});


test('ordinary renewed high-volume exported original-round restart review and pending draft refusal',async()=>{
    const {buildAcceptanceFixture}=await import('./test-fixtures/export-fixture.mjs');
    for(const stage of ['restart_review','future_intent_refused']){
        const fixture=await buildAcceptanceFixture('original_round',stage);
        let w=JSON.parse(JSON.stringify(fixture.workspace)),serial=0;
        const before=structuredClone(w);
        assert.equal(await fingerprint(w),fixture.workspaceFingerprint);
        assert.equal(w.finishedWorkouts.length,10);
        assert.ok(w.gymRegistry);
        const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
            if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
            w=structuredClone(next);return true;
        }};
        const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
            today:()=>fixture.today,clock:()=>fixture.clock,newId:()=>fixture.nextIdPrefix+(++serial)});
        let screen=open();await screen.read();
        const q={workspaceRevision:w.revision,operation:'restart',restartScope:'original_round',calendar:{mode:'flexible'}};
        const r=await screen.reviewReconstruction(q);
        assert.deepEqual(w,before);
        if(stage==='future_intent_refused'){
            assert.equal(r.reason,'EXACT_ORIGINAL_ROUND_RESTART_REQUIRED');
            assert.equal(r.detail,'UNSUPPORTED_OR_STALE_RESTART_SCOPE');
            assert.equal(w.plans[0].futureBlockIntent.proposed.minutes,115);
            const source=w.plans[0],draft=structuredClone(source.futureBlockIntent);
            const request={operation:'restart',restartScope:'original_round_keep_draft',sourcePlanId:source.id,
                expectedWorkspaceRevision:w.revision,expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,
                newPlanId:'restart-keeping-draft',calendar:{mode:'flexible'}};
            const stale=structuredClone(w);stale.plans[0].futureBlockIntent.sourceRecipeFingerprint='0'.repeat(64);
            assert.notEqual((await reviewPlanOperation(stale,request)).status,'operation_review');
            const altered=structuredClone(w);altered.plans[0].futureBlockIntent.before.minutes=119;
            assert.notEqual((await reviewPlanOperation(altered,request)).status,'operation_review');
            const missing=structuredClone(w);missing.finishedWorkouts=missing.finishedWorkouts.slice(1);
            assert.notEqual((await reviewPlanOperation(missing,request)).status,'operation_review');
            const exact=await reviewPlanOperation(w,request);
            assert.equal(exact.status,'operation_review',JSON.stringify(exact).slice(0,3000));
            assert.deepEqual(exact.proposal.transition.pendingFutureIntent,{disposition:'kept_on_source',copied:false,
                sourcePlanId:source.id,fingerprint:await fingerprint(draft),before:draft.before,proposed:draft.proposed});
            assert.equal(exact.proposal.plan.futureBlockIntent,undefined);
            const forged=structuredClone(exact);forged.proposal.transition.pendingFutureIntent.copied=true;
            forged.approvalFingerprint=await fingerprint(forged.proposal);
            assert.notEqual((await accept(w,forged)).status,'operation_applied_for_persistence');
            const separate=await screen.reviewReconstruction({...q,restartScope:'original_round_keep_draft'});
            assert.equal(separate.status,'operation_review',JSON.stringify(separate).slice(0,3000));
            assert.deepEqual(w,before);
            assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:separate.approvalFingerprint})).status,'transaction_committed');
            assert.deepEqual(w.plans[0],source);
            assert.deepEqual(w.plans[0].futureBlockIntent,draft);
            assert.equal(w.plans[1].futureBlockIntent,undefined);
            assert.equal((await restoreSavedConstruction(w.plans[1],EXERCISES)).status,'saved_construction_ready');
            assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
            const sourceName=before.plans[0].preferences.name??before.plans[0].name??before.plans[0].id;
            const copyId=w.plans[1].id;
            assert.notEqual(copyId,before.plans[0].id);
            w=JSON.parse(JSON.stringify(w));screen=open();const cold=await screen.read();
            assert.equal(cold.library.find(x=>x.id===copyId).name,sourceName);
            assert.equal(cold.library.find(x=>x.id===before.plans[0].id).name,sourceName);
            assert.equal(cold.selectedPlanId,copyId);
            console.log('M3E_ORIGINAL_ROUND_DISPLAY_NAME',JSON.stringify({stage,sourceName,copyName:sourceName,selectedCopy:true,coldRead:true}));
            const undo=await screen.readPlanUndo({workspaceRevision:w.revision});
            assert.equal(undo.status,'plan_undo_available');
            assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
            assert.deepEqual(w.plans,before.plans);assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);
            assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
            console.log('M3E_ORIGINAL_ROUND_KEEP_DRAFT',JSON.stringify({actualSourceWorkouts:10,exactDraftReplay:true,
                explicitScope:true,sourceDraftPreserved:true,copyHasNoDraft:true,staleDraftRefused:true,
                forgedDisclosureRefused:true,missingActualRefused:true,coldUndo:true}));
        }else{
            assert.notEqual((await screen.reviewReconstruction({...q,restartScope:'original_round_keep_draft'})).status,'operation_review');
            const r=await screen.reviewReconstruction(q);
            assert.equal(r.status,'operation_review',JSON.stringify(r).slice(0,2000));
            assert.equal(r.proposal.transition.originalRoundWeeks,2);
            assert.deepEqual(r.proposal.transition.excludedRenewalWeekIds,fixture.excludedRenewalWeekIds);
            assert.equal(r.proposal.plan.preferences.name??r.proposal.plan.name??r.proposal.plan.id,before.plans[0].preferences.name??before.plans[0].name??before.plans[0].id);
            assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint})).status,'transaction_committed');
            assert.deepEqual(w.plans[0],before.plans[0]);assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);
            assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
            assert.equal((await restoreSavedConstruction(w.plans[1],EXERCISES)).status,'saved_construction_ready');
            const sourceName=before.plans[0].preferences.name??before.plans[0].name??before.plans[0].id;
            const copyId=w.plans[1].id;
            assert.notEqual(copyId,before.plans[0].id);
            w=JSON.parse(JSON.stringify(w));screen=open();const cold=await screen.read();
            assert.equal(cold.library.find(x=>x.id===copyId).name,sourceName);
            assert.equal(cold.library.find(x=>x.id===before.plans[0].id).name,sourceName);
            assert.equal(cold.selectedPlanId,copyId);
            console.log('M3E_ORIGINAL_ROUND_DISPLAY_NAME',JSON.stringify({stage,sourceName,copyName:sourceName,selectedCopy:true,coldRead:true}));
            const undo=await screen.readPlanUndo({workspaceRevision:w.revision});
            assert.equal(undo.status,'plan_undo_available');
            assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
            assert.deepEqual(w.plans,before.plans);assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);
            assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
        }
        console.log('M3E_ORIGINAL_ROUND_FIXTURE_MOUNT',JSON.stringify({stage,actualSourceWorkouts:10,registeredGym:true,
            originalWeeks:2,sourceWeeks:3,reviewOnly:true,sourcePreserved:true,
            ...(stage==='restart_review'?{explicitCommit:true,coldUndo:true}:{pendingDraftPreserved:true,refused:true})}));
    }
});

test('ordinary renewed high-volume library disposition retains actual history and supports targeted cold Undo',async()=>{
    const {buildAcceptanceFixture}=await import('./test-fixtures/export-fixture.mjs');
    const fixture=await buildAcceptanceFixture('original_round','restart_review');
    let w=structuredClone(fixture.workspace),serial=0;
    const sourceId=w.plans[0].id,actuals=structuredClone(w.finishedWorkouts),receipts=structuredClone(w.coachingReceipts);
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const controller=createBrowserTrainingController(store);
    const open=()=>createTrainingScreenSession(controller,{today:()=>fixture.today,clock:()=>fixture.clock,newId:()=> 'library-'+(++serial)});
    let screen=open();await screen.read();
    const restart=await screen.reviewReconstruction({workspaceRevision:w.revision,operation:'restart',restartScope:'original_round',calendar:{mode:'flexible'}});
    assert.equal(restart.status,'operation_review');
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:restart.approvalFingerprint})).status,'transaction_committed');
    const selected=w.selectedTrainingPlanId,source=structuredClone(w.plans.find(p=>p.id===sourceId));
    assert.notEqual(selected,sourceId);
    assert.notEqual((await screen.reviewLibraryDisposition({workspaceRevision:w.revision,planId:selected,action:'delete'})).status,'operation_review');
    const request=action=>({workspaceRevision:w.revision,planId:sourceId,action});
    const apply=async action=>{
        const before=structuredClone(w),r=await screen.reviewLibraryDisposition(request(action));
        assert.equal(r.status,'operation_review',JSON.stringify(r).slice(0,2000));
        assert.equal(r.proposal.transition.workoutsRetained,10);
        assert.equal(r.proposal.transition.receiptsRetained,receipts.length);
        assert.deepEqual(w,before);
        const forged=structuredClone(r);forged.proposal.transition.workoutsRetained=0;
        forged.approvalFingerprint=await fingerprint(forged.proposal);
        assert.notEqual((await accept(w,forged)).status,'operation_applied_for_persistence');
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint})).status,'transaction_committed');
        assert.equal(w.selectedTrainingPlanId,selected);
        assert.deepEqual(w.finishedWorkouts,actuals);assert.deepEqual(w.coachingReceipts,receipts);
        const p=w.plans.find(x=>x.id===sourceId);
        const {documentHolds,documentOf}=await import('./plan-document.mjs');
        assert.ok(documentHolds(p));
        assert.deepEqual(p,r.proposal.plan);
        const {revision,libraryDisposition,edits,...rest}=p;
        const {revision:originalRevision,edits:initialEdits,...original}=documentOf(source);
        assert.deepEqual(edits.slice(0,initialEdits.length),initialEdits);
        assert.ok(edits.slice(initialEdits.length).every(e=>e.operation==='manage_library_disposition'));
        assert.deepEqual(rest,original);
        return p;
    };
    assert.equal((await apply('archive')).libraryDisposition,'archived');
    let current=await screen.read();
    assert.ok(!current.library.some(p=>p.id===sourceId));
    assert.equal(current.archivedLibrary.find(p=>p.id===sourceId).libraryDisposition,'archived');
    assert.notEqual((await controller.selectTrainingPlan({planId:sourceId,expectedWorkspaceRevision:w.revision})).status,'training_selection_ready');
    const archived=w.plans.find(p=>p.id===sourceId),next=calendarToday(archived,fixture.today).next;
    const hiddenStart=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:archived.revision,
        planId:sourceId,sessionId:next.id,workoutId:'archived-start',today:fixture.today,issuedAt:fixture.clock.wallMs,equipment:[]});
    assert.equal(hiddenStart.reason,'PROGRAM_NOT_IN_ACTIVE_LIBRARY');
    const {reviewRenewedOrdinaryReconstruction,reviewAutomaticMinorCoachAdjustment}=await import('./plan-operations.mjs');
    const hiddenReconstruction=await reviewRenewedOrdinaryReconstruction(w,{operation:'optimize',sourcePlanId:sourceId,
        expectedWorkspaceRevision:w.revision,expectedPlanRevision:archived.revision,targetPolicyVersion:archived.policyVersion,
        scopeWeekIds:[archived.weeks.at(-1).id]},EXERCISES);
    assert.equal(hiddenReconstruction.detail,'PROGRAM_NOT_IN_ACTIVE_LIBRARY');
    const hiddenRenewal=await reviewContinuousRenewal(w,{planId:sourceId,expectedWorkspaceRevision:w.revision,
        expectedPlanRevision:archived.revision,targetPolicyVersion:archived.policyVersion,asOf:fixture.clock.wallMs});
    assert.equal(hiddenRenewal.reason,'PROGRAM_NOT_IN_ACTIVE_LIBRARY');
    const hiddenAuto=await reviewAutomaticMinorCoachAdjustment(w,{planId:sourceId,expectedWorkspaceRevision:w.revision,
        asOf:fixture.clock.wallMs,blockId:'hidden-auto'});
    assert.equal(hiddenAuto.reason,'PROGRAM_NOT_IN_ACTIVE_LIBRARY');
    assert.equal((await apply('restore')).libraryDisposition,undefined);
    current=await screen.read();assert.ok(current.library.some(p=>p.id===sourceId));
    assert.equal((await apply('delete')).libraryDisposition,'deleted');
    current=await screen.read();
    assert.ok(![...current.library,...(current.archivedLibrary??[])].some(p=>p.id===sourceId));
    const history=await controller.readHistory({filter:{planId:sourceId}});
    assert.equal(history.status,'training_history_ready',JSON.stringify(history).slice(0,1000));
    assert.equal(history.total,10);
    assert.equal(history.historyPlans.find(p=>p.id===sourceId).name,'Deleted program');
    assert.ok(history.workouts.every(x=>x.libraryDisposition==='deleted'&&x.planId===sourceId));
    // Test the genuine encrypted backup/restore contract in a separate
    // empty synthetic destination; never replace the original Undo branch.
    const {createEncryptedWorkspaceBackup,verifyEncryptedWorkspaceBackup,reviewWorkspaceRestore,restoreWorkspaceBackup}
        =await import('./workspace-backup.mjs');
    const password='synthetic-library-regression-only';
    const exported=await createEncryptedWorkspaceBackup(w,password);
    assert.equal(exported.status,'encrypted_backup_ready',JSON.stringify({reason:exported.reason,detail:exported.detail}).slice(0,2000));
    const verified=await verifyEncryptedWorkspaceBackup(exported.backup,password);
    assert.equal(verified.status,'encrypted_backup_verified');
    assert.equal(verified.summary.finishedWorkouts,10);
    assert.equal(verified.summary.receipts,receipts.length);
    let destination={revision:0,plans:[]};
    const safety=await createEncryptedWorkspaceBackup(destination,password);
    assert.equal(safety.status,'encrypted_backup_ready');
    const review=await reviewWorkspaceRestore(destination,exported.backup,password);
    assert.equal(review.status,'workspace_restore_review',JSON.stringify(review).slice(0,2000));
    const restoreStore={read:async()=>structuredClone(destination),compareAndSwapRestore:async(expected,next)=>{
        if(expected.revision!==destination.revision||expected.fingerprint!==await fingerprint(destination))return false;
        destination=structuredClone(next);return true;
    }};
    const restored=await restoreWorkspaceBackup(restoreStore,{backup:exported.backup,password,review,
        approval:{accepted:true,fingerprint:review.approvalFingerprint},safetyBackup:safety.backup,safetyPassword:password});
    assert.equal(restored.status,'workspace_restored',JSON.stringify(restored).slice(0,2000));
    assert.deepEqual(destination.plans,w.plans);
    assert.deepEqual(destination.finishedWorkouts,actuals);assert.deepEqual(destination.coachingReceipts,receipts);
    assert.equal(destination.selectedTrainingPlanId,selected);assert.equal(destination.operationUndo,undefined);
    const restoredController=createBrowserTrainingController({read:async()=>structuredClone(destination),
        compareAndSwap:async()=>{throw Error('restore read only');}});
    const restoredScreen=await restoredController.readTrainingScreen({today:fixture.today});
    assert.equal(restoredScreen.selectedPlanId,selected);
    assert.ok(![...restoredScreen.library,...(restoredScreen.archivedLibrary??[])].some(p=>p.id===sourceId));
    const restoredHistory=await restoredController.readHistory({filter:{planId:sourceId}});
    assert.equal(restoredHistory.status,'training_history_ready');
    assert.equal(restoredHistory.total,10);
    assert.equal(restoredHistory.historyPlans.find(p=>p.id===sourceId).name,'Deleted program');
    console.log('M3E_LIBRARY_BACKUP_RESTORE',JSON.stringify({actualWorkouts:10,receipts:receipts.length,
        exactPlans:true,deletedHidden:true,historyLabel:true,selectionPreserved:true,
        safeRestore:true,originalUndoUnaffected:true,restoreDiscardsOldUndo:true}));
    assert.notEqual((await controller.selectTrainingPlan({planId:sourceId,expectedWorkspaceRevision:w.revision})).status,'training_selection_ready');
    w=JSON.parse(JSON.stringify(w));screen=open();await screen.read();
    const undo=await screen.readPlanUndo({workspaceRevision:w.revision,planId:sourceId});
    assert.equal(undo.status,'plan_undo_available');
    assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,operationId:undo.operationId,planId:sourceId,accepted:true})).status,'transaction_undone');
    assert.equal(w.plans.find(p=>p.id===sourceId).libraryDisposition,undefined);
    assert.equal(w.selectedTrainingPlanId,selected);
    assert.deepEqual(w.finishedWorkouts,actuals);assert.deepEqual(w.coachingReceipts,receipts);
    console.log('M3E_LIBRARY_DISPOSITION_ACTUAL',JSON.stringify({actualWorkouts:10,archive:true,restore:true,delete:true,
        retainedReceipts:receipts.length,hiddenSelectionRefused:true,hiddenIssuanceRefused:true,deletedHistoryLabel:true,
        activeTargetRefused:true,forgedRefused:true,coldUndo:true,selectionUnchanged:true}));
});

for(const kind of ['ordered_sequence','superset'])test('ordinary renewed paired maintenance '+kind+' preserves exact groups, actual evidence and reconstruction',async()=>{
    const sequential=kind==='ordered_sequence',raw=construction(),initial={revision:0,plans:[]};
    const pair={id:'maintenance-pair',kind,optionIds:['upper:db_curl','upper:overhead_cable_triceps'],
        ...(!sequential?{transitionSeconds:10}:{})};
    const phase=raw.input.phases[0];phase.pairs=[pair];
    if(sequential){
        Object.assign(phase.visits[1],{requiredSets:3,maximumSets:3});
        phase.minimumWorkingSets=7;phase.maximumWorkingSets=7;raw.input.athleteDoseBounds[1].preferred=3000;
    }else raw.input.allowSupersets=true;
    const made=await reviewPlanOperation(initial,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:continuousPreset('auto_coach').configuration,
        construction:raw,calendar:{},recordConstructionRecipe:true});
    assert.equal(made.status,'operation_review',JSON.stringify(made));let w=(await accept(initial,made)).workspace;
    const expected=sequential?7:8,dates=['2026-12-01','2026-12-08','2026-12-15'];
    function train(i){
        const p=w.plans[0],today=dates[i],entry=calendarToday(p,today).next,session=p.weeks.find(x=>x.id===entry.weekId).sessions[0];
        const started=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:entry.id,workoutId:'maintenance-'+kind+'-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:session.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5},calibrationLoad:50}))});
        assert.equal(started.status,'training_ready',JSON.stringify({reason:started.reason,detail:started.detail}));w=started.workspace;
        const group=w.activeWorkout.executionGroups[0],rows=group.rowIds.map(id=>w.activeWorkout.rows.find(r=>r.id===id));
        assert.equal(group.kind,kind);assert.equal(rows.length,expected);
        assert.deepEqual(rows.map(r=>r.identity.slotId),sequential?[...Array(4).fill(pair.optionIds[0]),...Array(3).fill(pair.optionIds[1])]:
            Array.from({length:4},()=>pair.optionIds).flat());
        const apply=(type,extra={})=>{
            const a=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{
                id:'paired-maintenance-'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify({reason:r.reason,detail:r.detail}));w=r.workspace;
        };
        for(const row of rows)apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
        apply('finish');assert.deepEqual(restoreWorkout(w.finishedWorkouts.at(-1)).state,w.finishedWorkouts.at(-1));
    }
    train(0);train(1);
    const before=structuredClone(w),source=w.plans[0],inputs=await deriveBrowserRenewalInputs(source,EXERCISES,'paired-maintenance-next');
    assert.equal(inputs.status,'renewal_inputs_ready',JSON.stringify(inputs).slice(0,3000));
    const request={planId:source.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:source.revision,
        targetPolicyVersion:source.policyVersion,asOf:Date.parse(dates[2]+'T12:00Z'),templates:inputs.templates,
        recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints};
    const reviewed=await reviewContinuousRenewal(w,request);
    assert.equal(reviewed.status,'renewal_review_ready',JSON.stringify(reviewed).slice(0,5000));
    assert.equal(reviewed.action,'review_maintain_structure');assert.deepEqual(w,before);
    const applied=await accept(w,reviewed.review);assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied).slice(0,3000));w=applied.workspace;
    const plan=w.plans[0],last=plan.weeks.at(-1),prior=source.weeks.at(-1);
    assert.equal(last.audit.workingSets,expected);assert.deepEqual(last.sessions[0].executionGroups,prior.sessions[0].executionGroups);
    assert.deepEqual(last.audit.ledgers.map(t=>[t.id,t.actual]).sort(),prior.audit.ledgers.map(t=>[t.id,t.actual]).sort());
    assert.deepEqual(last.coachMaintenanceDecision.evidenceWeekIds,source.weeks.map(x=>x.id));
    const {reviewRenewedOrdinaryReconstruction}=await import('./plan-operations.mjs'),snapshot=structuredClone(w);
    for(const operation of ['optimize','refresh']){
        const q={operation,sourcePlanId:plan.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,
            targetPolicyVersion:plan.policyVersion,scopeWeekIds:[last.id]};
        const r=await reviewRenewedOrdinaryReconstruction(w,q,EXERCISES);
        assert.equal(r.status,'operation_unchanged',JSON.stringify(r));assert.equal(r.evidence.pairedGroupsVerified,true);
        assert.equal(r.evidence.groupCount,1);assert.equal(r.evidence.workingSets,expected);assert.equal(r.evidence.maintenanceDecisionReplayed,true);
        const changed=structuredClone(w);changed.plans[0].weeks.at(-1).sessions[0].executionGroups=[];
        assert.notEqual((await reviewRenewedOrdinaryReconstruction(changed,q,EXERCISES)).status,'operation_unchanged');
        const missing=structuredClone(w);missing.finishedWorkouts=missing.finishedWorkouts.slice(1);
        assert.notEqual((await reviewRenewedOrdinaryReconstruction(missing,q,EXERCISES)).status,'operation_unchanged');
    }
    assert.deepEqual(w,snapshot);train(2);
    assert.deepEqual(w.plans[0].weeks.map(x=>x.audit.workingSets),[expected,expected,expected]);
    assert.deepEqual(w.finishedWorkouts.slice(0,2),before.finishedWorkouts);assert.deepEqual(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
    console.log('RENEWED_PAIRED_MAINTENANCE',JSON.stringify({kind,actualWorkouts:3,workingSets:[expected,expected,expected],exactGroups:true,
        exactDose:true,bothEvidenceWeeks:true,optimize:true,refresh:true,changedGroupRefused:true,missingActualRefused:true,immutableHistory:true}));
});


test('automatic four-day Upper Lower actual renewal and saved future draft restart diagnostic',async()=>{
    const {buildAcceptanceFixture}=await import('./test-fixtures/export-fixture.mjs');
    const fixture=await buildAcceptanceFixture('upper_lower_draft','restart_diagnostic');
    let w=JSON.parse(JSON.stringify(fixture.workspace)),serial=0;
    const before=structuredClone(w),d=fixture.diagnostic;
    assert.equal(await fingerprint(w),fixture.workspaceFingerprint);
    assert.equal(w.finishedWorkouts.length,16);
    assert.equal(d.exactRecipientProfile,false);
    assert.equal(d.weeklySets.length,4);
    assert.deepEqual(d.draft.before,{minutes:75,excludedExerciseIds:[]});
    assert.deepEqual(d.draft.proposed,{minutes:60,excludedExerciseIds:['leg_press']});
    assert.deepEqual(w.plans[0].weeks.slice(0,4).map(x=>x.audit.workingSets),d.weeklySets);
    assert.ok(w.plans[0].weeks.slice(0,4).every(x=>x.status==='completed'));
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
        today:()=>fixture.today,clock:()=>fixture.clock,newId:()=>fixture.nextIdPrefix+(++serial)});
    let screen=open();await screen.read();
    const q={workspaceRevision:w.revision,operation:'restart',calendar:{mode:'flexible'}};
    const plain=await screen.reviewReconstruction(q);
    assert.equal(plain.status,d.ordinary.status);assert.equal(plain.reason??null,d.ordinary.reason);
    const scoped=await screen.reviewReconstruction({...q,restartScope:'original_round'});
    assert.notEqual(scoped.status,'operation_review');
    assert.equal(scoped.reason??null,d.originalRound.reason);
    const keeping=await screen.reviewReconstruction({...q,restartScope:'original_round_keep_draft'});
    assert.equal(keeping.status,d.keepDraft.status);assert.equal(keeping.reason??null,d.keepDraft.reason);
    assert.deepEqual(w,before);
    if(keeping.status==='operation_review'){
        assert.deepEqual(keeping.proposal.transition.pendingFutureIntent.before,d.draft.before);
        assert.deepEqual(keeping.proposal.transition.pendingFutureIntent.proposed,d.draft.proposed);
        assert.equal(keeping.proposal.transition.pendingFutureIntent.copied,false);
        assert.equal(keeping.proposal.plan.weeks.length,4);
        assert.deepEqual(keeping.proposal.plan.weeks.map(x=>x.audit.workingSets),d.weeklySets);
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:keeping.approvalFingerprint})).status,'transaction_committed');
        assert.deepEqual(w.plans[0],before.plans[0]);assert.equal(w.plans[1].futureBlockIntent,undefined);
        assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
        w=JSON.parse(JSON.stringify(w));screen=open();await screen.read();
        const undo=await screen.readPlanUndo({workspaceRevision:w.revision});
        assert.equal(undo.status,'plan_undo_available');
        assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
        assert.deepEqual(w.plans,before.plans);assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
    }
    console.log('M3E_UPPER_LOWER_DRAFT_RESTART_DIAGNOSTIC',JSON.stringify({actualWorkouts:16,
        weeklySets:d.weeklySets,renewalAction:d.renewalAction,renewalWeeks:d.renewalWeeks,
        ordinary:d.ordinary,originalRound:d.originalRound,keepDraft:d.keepDraft,
        exactRecipientProfile:false,readOnly:true,coldUndo:keeping.status==='operation_review'}));
});


// The shared cp5 export, remade by the engine from the choices the UI's
// export recorded (export-fixture.mjs cp5 block2_draft) under the Dec 25
// 2026 programming rules (Haiden's SekuFit plan); remade Dec 30 for build
// 1189 (lat credit on rows, abs on two days, light weeks).
test('exact UI-owned synthetic cp5 same-hypertrophy renewal permits separate draft-preserving original round restart',async()=>{
    const {readFile}=await import('node:fs/promises');
    const {gunzipSync}=await import('node:zlib');
    const fixture=JSON.parse(gunzipSync(await readFile(new URL('../ui-next/shared-fixtures/cp5-block2_draft.json.gz',import.meta.url))).toString('utf8'));
    assert.equal(fixture.synthetic,true);
    assert.equal(fixture.workspaceFingerprint,'f0746360d13567401463ae48a1d98fe324107498b39b2316c9cde6a2dbca258a');
    let w=structuredClone(fixture.workspace),serial=0;
    assert.equal(await fingerprint(w),fixture.workspaceFingerprint);
    const before=structuredClone(w),source=w.plans.find(p=>p.id===fixture.selectedPlanId);
    assert.equal(w.finishedWorkouts.length,16);assert.equal(w.coachingReceipts.length,112);
    assert.deepEqual(source.weeks.map(x=>x.audit.workingSets),[77,80,85,87,77,80,85,87]);
    assert.equal(source.weeks[4].coachPhaseDecision.fromPhase,'hypertrophy_accumulation');
    assert.equal(source.weeks[4].coachPhaseDecision.nextPhase,'hypertrophy_accumulation');
    assert.deepEqual(source.futureBlockIntent.before,{minutes:75,excludedExerciseIds:[]});
    assert.deepEqual(source.futureBlockIntent.proposed,{minutes:60,excludedExerciseIds:['leg_press']});
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;}};
    const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
        today:()=>fixture.today,clock:()=>fixture.clock,newId:()=>fixture.nextIdPrefix+(++serial)});
    let screen=open();await screen.read();
    const q={workspaceRevision:w.revision,operation:'restart',calendar:{mode:'flexible'}};
    const plain=await screen.reviewReconstruction(q);assert.equal(plain.reason,'SAVED_CONSTRUCTION_STALE');
    assert.notEqual((await screen.reviewReconstruction({...q,restartScope:'original_round'})).status,'operation_review');
    const request={operation:'restart',restartScope:'original_round_keep_draft',sourcePlanId:source.id,
        expectedWorkspaceRevision:w.revision,expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,
        newPlanId:'cp5-exact-direct',calendar:{mode:'flexible'}};
    const missing=structuredClone(w);missing.finishedWorkouts=missing.finishedWorkouts.slice(1);
    assert.notEqual((await reviewPlanOperation(missing,request)).status,'operation_review');
    const forgedPhase=structuredClone(w);forgedPhase.plans.find(p=>p.id===source.id).weeks[4].coachPhaseDecision.nativeReplay.templateFingerprint='0'.repeat(64);
    assert.notEqual((await reviewPlanOperation(forgedPhase,request)).status,'operation_review');
    const forgedDraft=structuredClone(w);forgedDraft.plans.find(p=>p.id===source.id).futureBlockIntent.sourceRecipeFingerprint='0'.repeat(64);
    assert.notEqual((await reviewPlanOperation(forgedDraft,request)).status,'operation_review');
    const direct=await reviewPlanOperation(w,request);
    assert.equal(direct.status,'operation_review',JSON.stringify(direct).slice(0,5000));
    assert.equal(direct.proposal.transition.phaseDecisionReplayed,true);
    assert.equal(direct.proposal.transition.renewalDecisionKind,'same_hypertrophy_phase');
    assert.equal(direct.proposal.transition.maintenanceDecisionReplayed,undefined);
    const forged=structuredClone(direct);forged.proposal.transition.pendingFutureIntent.copied=true;
    forged.approvalFingerprint=await fingerprint(forged.proposal);
    assert.notEqual((await applyPlanOperation(w,forged,{accepted:true,fingerprint:forged.approvalFingerprint})).status,'operation_applied_for_persistence');
    const review=await screen.reviewReconstruction({...q,restartScope:'original_round_keep_draft'});
    assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,5000));
    assert.equal(review.proposal.transition.phaseDecisionReplayed,true);
    assert.equal(review.proposal.transition.originalRoundWeeks,4);
    assert.deepEqual(review.proposal.transition.excludedRenewalWeekIds,source.weeks.slice(4).map(x=>x.id));
    assert.deepEqual(review.proposal.transition.pendingFutureIntent.before,source.futureBlockIntent.before);
    assert.deepEqual(review.proposal.transition.pendingFutureIntent.proposed,source.futureBlockIntent.proposed);
    assert.equal(review.proposal.transition.pendingFutureIntent.copied,false);
    assert.deepEqual(review.proposal.plan.weeks.map(x=>x.sessions),source.weeks.slice(0,4).map(x=>x.sessions));
    assert.deepEqual(review.proposal.plan.weeks.map(x=>x.audit),source.weeks.slice(0,4).map(x=>x.audit));
    assert.ok(review.proposal.plan.weeks.every(x=>x.status==='planned'&&!x.coachPhaseDecision));
    assert.equal(review.proposal.plan.preferences.name,source.preferences.name);
    assert.equal(review.proposal.plan.futureBlockIntent,undefined);
    assert.deepEqual(w,before);
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint})).status,'transaction_committed');
    assert.deepEqual(w.plans.find(p=>p.id===source.id),source);
    assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
    assert.equal((await restoreSavedConstruction(w.plans.find(p=>p.id===review.proposal.plan.id),EXERCISES)).status,'saved_construction_ready');
    w=JSON.parse(JSON.stringify(w));screen=open();const cold=await screen.read();
    assert.equal(cold.selectedPlanId,review.proposal.plan.id);
    assert.equal(cold.library.find(x=>x.id===review.proposal.plan.id).name,source.preferences.name);
    assert.equal(cold.library.find(x=>x.id===source.id).name,source.preferences.name);
    console.log('M3E_CP5_DISPLAY_NAME',JSON.stringify({sourceName:source.preferences.name,copyName:source.preferences.name,selectedCopy:true,coldRead:true}));
    const undo=await screen.readPlanUndo({workspaceRevision:w.revision});
    assert.equal(undo.status,'plan_undo_available');
    assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
    assert.deepEqual(w.plans,before.plans);assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
    console.log('M3E_EXACT_UI_CP5_PHASE_RESTART',JSON.stringify({workspaceFingerprint:fixture.workspaceFingerprint,
        actualWorkouts:16,receipts:122,originalWeeklySets:[80,86,89,91],excludedRenewalWeeks:4,phaseDecisionReplayed:true,
        draftPreserved:true,sourcePreserved:true,missingActualRefused:true,forgedPhaseRefused:true,forgedDisclosureRefused:true,coldUndo:true}));
});
test('discomfort in the block is reviewed after a missed week too, as after clean training',async()=>{
    const run=async dates=>{
        const empty={revision:0,plans:[]};
        const made=await reviewPlanOperation(empty,{operation:'create_continuous',expectedWorkspaceRevision:0,
            targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:continuousPreset('guided').configuration,
            construction:construction('hurt',4),calendar:{}});
        let w=(await accept(empty,made)).workspace;
        for(const [i,today] of dates.entries()){
            if(today==='skip'){const p=w.plans[0],wk=calendarToday(p,'2026-12-08').next.weekId;
                for(const e of p.calendar.entries.filter(e=>e.weekId===wk))Object.assign(e,{status:'skipped',skipReason:'athlete_missed',resolvedOn:'2026-12-08'});continue;}
            const p=w.plans[0],entry=calendarToday(p,today).next,session=p.weeks.find(x=>x.id===entry.weekId).sessions[0];
            const issued=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
                planId:p.id,sessionId:entry.id,workoutId:'hurt-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),
                equipment:session.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                    inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5},calibrationLoad:50}))});
            assert.equal(issued.status,'training_ready',JSON.stringify(issued));w=issued.workspace;
            const apply=(type,extra={})=>{const a=w.activeWorkout,result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
                event:{id:'e'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                assert.equal(result.status,'training_ready',JSON.stringify(result));w=result.workspace;};
            for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
            apply('finish');
        }
        // Limiting discomfort reported on the first workout's curl only.
        const first=w.finishedWorkouts[0],slot=first.rows.find(r=>r.kind==='working').identity.slotId;
        const recorded=applyExerciseFeedback(w,{expectedWorkspaceRevision:w.revision,event:{id:'hurt-feedback',workoutId:first.workoutId,slotId:slot,
            at:first.finishedAt+1000,previousEventId:null,feedback:{discomfort:'limiting'}}});
        assert.equal(recorded.status,'training_ready',JSON.stringify(recorded));w=recorded.workspace;
        const observed=reviewExerciseEffectiveness({workspace:w,planId:'p1',asOf:Date.parse('2026-12-15T23:00Z')});
        return {observed,slot};
    };
    const clean=await run(['2026-12-01','2026-12-08','2026-12-15']);
    const skipped=await run(['2026-12-01','skip','2026-12-15']);
    const flag=r=>r.observed.exercises?.find(e=>e.identity.slotId===r.slot)?.flag;
    assert.equal(flag(clean),'review_discomfort');
    assert.equal(flag(skipped),'review_discomfort');
});

test('two-set recovery offers a single accessory set only through an exact approved review',async()=>{
    const small=(id,weeks)=>{
        const c=construction(id,weeks),p=c.input.phases[0];
        p.minimumWorkingSets=p.maximumWorkingSets=4;
        for(const v of p.visits)v.requiredSets=2;
        for(const b of c.input.athleteDoseBounds)b.preferred=2000;
        return c;
    };
    const w=await start('auto_coach',small('first',2)),before=structuredClone(w);
    const r=await reviewPlanOperation(w,req(w,'review_recovery_week',{construction:small('next',1)}));
    assert.equal(r.status,'operation_review',JSON.stringify(r).slice(0,450));
    assert.equal(r.mayAutoApply,false);
    const next=r.proposal.plan.weeks.at(-1);
    assert.equal(next.audit.status,'pass');
    assert.deepEqual(next.sessions[0].exercises.map(e=>e.sets).sort(),[1,2]);
    assert.equal(next.sessions[0].exercises.find(e=>e.sets===1).prescription.role,'hypertrophy_isolation');
    const {draftView}=await import('./coach-view.mjs');
    const view=draftView({view:{plan:w.plans[0]}},r);
    assert.ok(view.changed.some(x=>x.includes('1 set for recovery')));
    assert.equal((await applyPlanOperation(w,r,{accepted:false,fingerprint:r.approvalFingerprint})).reason,'EXACT_APPROVAL_REQUIRED');
    assert.equal((await applyPlanOperation(w,r,{accepted:true,fingerprint:'wrong'})).reason,'EXACT_APPROVAL_REQUIRED');
    assert.deepEqual(w,before);
    const applied=await accept(w,r);
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied).slice(0,180));
    assert.deepEqual(applied.workspace.plans[0].weeks.at(-1),next);
    assert.deepEqual(applied.workspace.plans[0].weeks.slice(0,-1),before.plans[0].weeks);
});

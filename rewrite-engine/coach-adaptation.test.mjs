import {calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {reviewContinuousRenewal} from './continuous-renewal.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {continuousPreset} from './continuous-policy.mjs';
import {reviewPlanOperation,applyPlanOperation} from './plan-operations.mjs';
import {assessContinuousCoaching,reviewRecoveryExit} from './coach-assessment.mjs';
const preferences={split:'upper_lower',focus:['biceps','triceps']};
const exercises=['db_curl','overhead_cable_triceps'];
const construction=(id='h1',weeks=2)=>({kind:'explicit',preferences,input:{
    policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,equipment:['dumbbell','cable'],
    allowBodyweight:false,excludedExerciseIds:[],
    athleteDoseBounds:['biceps','triceps'].map(m=>({id:'direct.'+m,min:2000,preferred:4000,max:6000,weight:3})),
    phases:[{id,phase:'hypertrophy_accumulation',weeks,doseCurve:{entryPermille:1000,exitPermille:1000},
        days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],
        visits:exercises.map(e=>({id:'upper:'+e,exerciseId:e,dayId:'upper',requiredSets:4,
            minimumVisitSets:2,maximumSets:4,setupSeconds:45,activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'})),
        minimumWorkingSets:8,maximumWorkingSets:8,minimumPreviousSetRatioPermille:800,
        maximumPreviousSetRatioPermille:null,
        minimumPreviousDoseRatios:['biceps','triceps'].map(m=>({id:'direct.'+m,permille:700}))}]}});
const accept=(w,r)=>applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
async function start(preset='auto_coach'){
    const w={revision:0,plans:[],history:[{id:'historical'}]},r=await reviewPlanOperation(w,{
        operation:'create_continuous',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'p1',preferences,configuration:continuousPreset(preset).configuration,construction:construction()});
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

test('automatic recovery derives roster from actual completed work, constructs audited easier week and issues recovery loads',async()=>{
    const raw=construction(),initial={revision:0,plans:[]};
    const create=await reviewPlanOperation(initial,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:continuousPreset('auto_coach').configuration,
        construction:raw,calendar:{}});
    assert.equal(create.status,'operation_review',JSON.stringify(create));
    let w=(await accept(initial,create)).workspace;
    const dates=['2026-12-01','2026-12-08','2026-12-15'];
    function start(i){
        const p=w.plans[0],today=dates[i],session=p.weeks.find(x=>x.id===calendarToday(p,today).next.weekId).sessions[0];
        return startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:calendarToday(p,today).next.id,workoutId:'actual-recovery-'+i,today,
            issuedAt:Date.parse(today+'T15:00Z'),equipment:session.exercises.map(e=>({
                slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5},calibrationLoad:50}))});
    }
    function finish(i,miss){
        const s=start(i);assert.equal(s.status,'training_ready',JSON.stringify(s));w=s.workspace;
        const trace=w.activeWorkout.rows.map(r=>r.target.load);
        function apply(type,extra={}){
            const a=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:dates[i],
                event:{id:'e'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
        }
        for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{
            load:row.target.load,reps:miss?6:row.target.reps,rir:miss?0:row.target.rir,unit:'lb'}});
        apply('finish');return trace;
    }
    const first=finish(0,true),second=finish(1,true),before=structuredClone(w);
    const c=raw.input,request={planId:'p1',expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,
        targetPolicyVersion:'rewrite-v1',asOf:Date.parse(dates[2]+'T12:00Z'),
        recoveryConstraints:{blockId:'auto-recovery',catalog:c.catalog,equipment:c.equipment,allowBodyweight:false,
            excludedExerciseIds:[],days:c.phases[0].days,athleteDoseBounds:c.athleteDoseBounds}};
    const d=await reviewContinuousRenewal(w,request);assert.equal(d.status,'renewal_review_ready',JSON.stringify(d.detail));
    const p=d.review.proposal.plan,rec=p.weeks.at(-1);
    assert.equal(d.action,'review_recovery_week');assert.equal(rec.phase,'recovery');
    assert.equal(rec.audit.status,'pass');assert.equal(rec.audit.workingSets,4);
    assert.deepEqual(d.review.proposal.transition.automaticRecovery.priorWeekIds,w.plans[0].weeks.map(x=>x.id));
    assert.deepEqual(rec.sessions[0].exercises.map(e=>e.slotId),w.plans[0].weeks.at(-1).sessions[0].exercises.map(e=>e.slotId));
    assert.ok(rec.sessions[0].exercises.every(e=>e.sets===2&&e.prescription.rir===5));
    assert.deepEqual(p.weeks.slice(0,2),w.plans[0].weeks);
    assert.deepEqual(w,before);
    const missing={...w,finishedWorkouts:w.finishedWorkouts.slice(1)};
    assert.equal((await reviewContinuousRenewal(missing,request)).detail.review.detail.reason,'RECOVERY_EXACT_REPLAY_REQUIRED');
    const applied=await accept(w,d.review);assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    w=applied.workspace;assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
    const recovery=finish(2,false);
    assert.equal(recovery.length,4);assert.ok(recovery.every(v=>v<=second[0]*.8));
    assert.equal(w.plans[0].weeks.at(-1).status,'completed');
    console.log('AUTOMATIC_RECOVERY_CONSTRUCTION_JOURNEY',JSON.stringify({sets:[8,8,4],first,second,recovery}));
});

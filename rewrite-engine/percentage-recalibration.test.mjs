import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePercentagePrescription} from './percentage-prescription.mjs';
import {reviewPercentageRecalibration} from './percentage-recalibration.mjs';
import {validTrainingMaxRegistry,reviewTrainingMax} from './training-max.mjs';
import {reviewPlanOperation,applyPlanOperation} from './plan-operations.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
const basis={approved:true,planId:'p',blockId:'s',kind:'training_max',identity,revision:'tm1',approvedAt:1,load:250,unit:'lb'};
const dates=['2026-12-01','2026-12-08','2026-12-15','2026-12-22','2026-12-29','2027-01-04','2027-01-11','2027-01-18','2027-02-01'];
function setup(){
    const p={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},trainingMaxBases:[basis],
        weeks:[1,2,3,4].map(week=>({id:'p:week:'+week,absoluteWeek:week,weekInBlock:week,blockId:'s',
            phase:'strength_accumulation',status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                slotId:identity.slotId,exerciseId:identity.exerciseId,sets:3,activeSeconds:35,setupSeconds:405,
                prescription:{role:'primary_strength',reps:[1,5],rir:2,restSeconds:240,loadingMode:'external_load',
                    progressionMethod:'percentage',progressionSelection:{source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'},
                    percentageProtocol:compilePercentagePrescription({scheme:'531',blockId:'s',week,weeks:4,phase:'strength_accumulation'})}}]}]}))};
    p.calendar=initializeCalendar(p).calendar;return {revision:0,plans:[p]};
}
function issue(w,i,extra={}){
    const p=w.plans[0],today=dates[i];
    return startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
        planId:p.id,sessionId:calendarToday(p,today).next.id,workoutId:'recal-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),
        equipment:[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory,...extra}]});
}
function finish(w,i,mode){
    const today=dates[i];
    function apply(type,extra={}){
        const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
            event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    }
    for(const row of w.activeWorkout.rows){
        const fail=row.position===3&&['miss','pain'].includes(mode);
        apply('complete',{rowId:row.id,actual:{load:row.target.load,unit:'lb',reps:fail?3:row.target.reps+(mode==='strong'&&row.position===3?1:0),
            rir:fail?0:row.target.rir,...(fail&&mode==='pain'?{pain:true}:{})}});
    }
    apply('finish');return w;
}
const op=(w,extra={})=>({operation:'recalibrate_percentage',sourcePlanId:'p',targetPolicyVersion:'v1',
    expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,
    recalibration:{identity,blockId:'s',fromWeek:2,revision:'tm2',load:220,inventory,
        asOf:Date.parse(dates[1]+'T12:00Z'),...extra}});
const review=(w,extra={})=>reviewPercentageRecalibration({workspace:w,plan:w.plans[0],request:op(w,extra).recalibration});
test('actual failed percentage exposure can resume after exact reviewed bounded recalibration',async()=>{
    const first=issue(setup(),0);assert.equal(first.status,'training_ready',JSON.stringify(first));
    const failed=finish(first.workspace,0,'miss');
    assert.equal(issue(failed,1).detail.reviewed.reason,'PERCENTAGE_EXPOSURE_REVIEW_REQUIRED');
    assert.equal(review(failed,{load:240}).reason,'BOUNDED_RECALIBRATION_LOAD_REQUIRED');
    assert.equal(review(failed,{load:230}).reason,'RECALIBRATION_NEXT_EXPOSURE_CAPACITY_REQUIRED');
    const r=await reviewPlanOperation(failed,op(failed));assert.equal(r.status,'operation_review',JSON.stringify(r));
    const a=await applyPlanOperation(failed,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));
    let w=a.workspace;
    assert.deepEqual(w.plans[0].trainingMaxBases,failed.plans[0].trainingMaxBases);
    assert.deepEqual(w.plans[0].weeks,failed.plans[0].weeks);
    assert.deepEqual(w.coachingReceipts,failed.coachingReceipts);
    assert.equal(w.plans[0].percentageRecalibrations[0].basis.load,220);
    assert.equal(issue(w,1,{percentageBasis:basis}).reason,'REGISTERED_TRAINING_MAX_REQUIRED');
    const traces=[];
    for(let i=1;i<4;i++){
        const s=issue(w,i);assert.equal(s.status,'training_ready',JSON.stringify(s));
        traces.push(s.workspace.activeWorkout.rows.map(z=>z.target.load));
        w=finish(s.workspace,i,'normal');
    }
    assert.deepEqual(traces,[[150,175,195],[165,185,205],[85,110,130]]);
    assert.deepEqual(w.coachingReceipts.map(r=>r.percentageBasis.load),[250,220,220,220]);
    assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),failed.plans[0].weeks.map(w=>w.sessions));
    console.log('PERCENTAGE_RECALIBRATION_JOURNEY',JSON.stringify({previous:250,reduced:220,traces}));
});
test('recalibration refuses clean success, adverse work, missing replay, edited history and invalid timeline',async()=>{
    const first=issue(setup(),0);
    const clean=finish(first.workspace,0,'normal'),pain=finish(first.workspace,0,'pain'),failed=finish(first.workspace,0,'miss');
    assert.equal(review(clean).reason,'ACTUAL_EFFORT_SHORTFALL_REQUIRED');
    assert.equal(review(pain).reason,'CLEAN_COMPLETED_REASSESSMENT_REQUIRED');
    assert.equal(review({...failed,finishedWorkouts:[]}).reason,'EXACT_FAILED_WORKOUT_REPLAY_REQUIRED');
    const edited=structuredClone(failed);edited.coachingReceipts[0].sets[2].reps=5;
    assert.equal(review(edited).reason,'EXACT_FAILED_RECEIPT_REQUIRED');
    const r=await reviewPlanOperation(failed,op(failed));
    const a=await applyPlanOperation(failed,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence');
    const corrupt=structuredClone(a.workspace.plans[0]);corrupt.percentageRecalibrations[0].basis.load=300;
    assert.equal(validTrainingMaxRegistry(corrupt),false);
    assert.equal(review(a.workspace).reason,'INDIVIDUAL_REGISTERED_BASIS_REQUIRED');
});

function recoveryPlan(scheme){
    const w=setup(),p=w.plans[0];
    const count=scheme==='531'?4:1;
    p.weeks=Array.from({length:count*2},(_,i)=>{
        const week=i%count+1,blockId=i<count?'s':'next',x=structuredClone(p.weeks[0]);
        x.id='p:week:'+(i+1);x.absoluteWeek=i+1;x.weekInBlock=week;x.blockId=blockId;
        const e=x.sessions[0].exercises[0],protocol=compilePercentagePrescription({scheme,blockId,week,weeks:count,phase:'strength_accumulation'});
        e.sets=protocol.rows.length;e.prescription.percentageProtocol=protocol;
        return x;
    });
    p.trainingMaxBases=[{...basis,kind:scheme==='531'?'training_max':'working_weight'}];
    delete p.calendar;
    const calendar=initializeCalendar(p);assert.equal(calendar.status,'calendar_ready',JSON.stringify(calendar));
    p.calendar=calendar.calendar;return w;
}
const recoverOp=(w,load,i)=>({operation:'configure_training_max',sourcePlanId:'p',targetPolicyVersion:'v1',
    expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,
    trainingMax:{action:'recover',identity,blockId:'next',predecessorBlockId:'s',revision:'recovery-next',unit:'lb',
        load,inventory,asOf:Date.parse(dates[i]+'T12:00Z')}});
async function recover(w,load,i){
    const r=await reviewPlanOperation(w,recoverOp(w,load,i));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));return a.workspace;
}
test('recalibrated completed block can carry its reduced reference into next block without earning an automatic increase',async()=>{
    let w=recoveryPlan('531');
    w=finish(issue(w,0).workspace,0,'miss');
    const r=await reviewPlanOperation(w,op(w));
    const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));w=a.workspace;
    let insufficient=structuredClone(w);
    for(let i=1;i<4;i++){const s=issue(insufficient,i);assert.equal(s.status,'training_ready',JSON.stringify(s));insufficient=finish(s.workspace,i,'normal');}
    const weakRequest=recoverOp(insufficient,220,4).trainingMax;
    assert.equal(reviewTrainingMax({workspace:insufficient,plan:insufficient.plans[0],request:weakRequest}).reason,'RECOVERY_OPENING_CAPACITY_REQUIRED');
    for(let i=1;i<4;i++){const s=issue(w,i);assert.equal(s.status,'training_ready',JSON.stringify(s));w=finish(s.workspace,i,i===2?'strong':'normal');}
    const req=recoverOp(w,225,4).trainingMax;
    assert.equal(reviewTrainingMax({workspace:w,plan:w.plans[0],request:req}).reason,'RECOVERY_BOUNDED_BASIS_REQUIRED');
    const next=await recover(w,220,4);
    assert.deepEqual(next.coachingReceipts,w.coachingReceipts);
    assert.deepEqual(next.plans[0].weeks,w.plans[0].weeks);
    const issued=issue(next,4);assert.equal(issued.status,'training_ready',JSON.stringify(issued));
    assert.deepEqual(issued.workspace.activeWorkout.rows.map(z=>z.target.load),[140,165,185]);
    console.log('RECOVERY_CARRY_JOURNEY',JSON.stringify({initial:250,recalibrated:220,next:220,loads:[140,165,185]}));
});
test('failed final exposure can bind reduced next block only with exact history and supported opening loads',async()=>{
    let w=recoveryPlan('madcow');
    const s=issue(w,0);assert.equal(s.status,'training_ready',JSON.stringify(s));
    w=finish(s.workspace,0,'miss');
    const req=recoverOp(w,225,1).trainingMax;
    const recovered=reviewTrainingMax({workspace:w,plan:w.plans[0],request:req});
    assert.equal(recovered.status,'training_max_review',JSON.stringify(recovered));
    assert.equal(reviewTrainingMax({workspace:w,plan:w.plans[0],request:{...req,load:250}}).reason,'RECOVERY_BOUNDED_BASIS_REQUIRED');
    assert.equal(reviewTrainingMax({workspace:{...w,finishedWorkouts:[]},plan:w.plans[0],request:req}).reason,'RECOVERY_EXACT_REPLAY_REQUIRED');
    const next=await recover(w,225,1);
    const issued=issue(next,1);assert.equal(issued.status,'training_ready',JSON.stringify(issued));
    assert.deepEqual(issued.workspace.activeWorkout.rows.map(z=>z.target.load),[110,140,165,195,225]);
    assert.deepEqual(next.coachingReceipts,w.coachingReceipts);
    const clean=finish(s.workspace,0,'normal');
    assert.equal(reviewTrainingMax({workspace:clean,plan:clean.plans[0],request:req}).reason,'RECOVERY_FAILURE_OR_RECALIBRATION_REQUIRED');
    console.log('RECOVERY_FINAL_MISS_JOURNEY',JSON.stringify({initial:250,next:225,loads:[110,140,165,195,225]}));
});

test('flexible missed percentage session can be restored without manufacturing performance or jumping weeks',async()=>{
    let w=setup();
    const initial=issue(w,0);assert.equal(initial.status,'training_ready',JSON.stringify(initial));
    w=finish(initial.workspace,0,'normal');
    const skippedId=calendarToday(w.plans[0],dates[1]).next.id;
    const calOp=(w,calendar)=>({operation:'reschedule_calendar',sourcePlanId:'p',targetPolicyVersion:'v1',
        expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,calendar});
    async function apply(w,request){
        const r=await reviewPlanOperation(w,request);assert.equal(r.status,'operation_review',JSON.stringify(r));
        const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
        assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));return a.workspace;
    }
    const performed=structuredClone(w.coachingReceipts),sessions=w.plans[0].weeks.map(x=>x.sessions);
    w=await apply(w,calOp(w,{action:'skip',sessionId:skippedId,today:dates[1],reason:'work_schedule'}));
    assert.equal(w.plans[0].weeks[1].status,'completed');
    assert.equal(issue(w,2).detail.reviewed.reason,'PERCENTAGE_HISTORY_SEQUENCE_REVIEW_REQUIRED');
    assert.deepEqual(w.coachingReceipts,performed);
    w=await apply(w,calOp(w,{action:'restore_skipped',sessionId:skippedId,today:dates[2]}));
    assert.equal(w.plans[0].weeks[1].status,'planned');
    assert.equal(calendarToday(w.plans[0],dates[1]).issueEligible,false);
    assert.equal(calendarToday(w.plans[0],dates[2]).next.id,skippedId);
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),sessions);
    assert.deepEqual(w.coachingReceipts,performed);
    const restored=issue(w,2);assert.equal(restored.status,'training_ready',JSON.stringify(restored));
    const loads=restored.workspace.activeWorkout.rows.map(z=>z.target.load);
    assert.deepEqual(loads,[175,200,225]);
    w=finish(restored.workspace,2,'normal');
    assert.deepEqual(w.coachingReceipts.map(x=>x.percentageProtocol.week),[1,2]);
    assert.equal(w.plans[0].calendar.entries[1].recoveredSkips[0].skipReason,'work_schedule');
    const next=issue(w,3);assert.equal(next.status,'training_ready',JSON.stringify(next));
    assert.deepEqual(next.workspace.activeWorkout.rows.map(z=>z.target.load),[185,210,235]);
    console.log('RESTORED_SKIP_PERCENTAGE_JOURNEY',JSON.stringify({restored:loads,next:[185,210,235],receipts:w.coachingReceipts.length}));
});

test('clean percentage history after prolonged absence resumes through approved basis reduction without fabricated failure',async()=>{
    const first=issue(setup(),0);assert.equal(first.status,'training_ready');
    const before=finish(first.workspace,0,'normal');
    const proposed={cause:'interruption',load:225,asOf:Date.parse(dates[5]+'T12:00Z')};
    assert.equal(issue(before,5).detail.reason,'PERCENTAGE_INTERRUPTION_RECALIBRATION_REQUIRED');
    assert.equal(review(before,{...proposed,asOf:Date.parse(dates[1]+'T12:00Z')}).reason,'INTERRUPTION_GAP_REVIEW_REQUIRED');
    assert.equal(review(before,{...proposed,load:235}).reason,'BOUNDED_RECALIBRATION_LOAD_REQUIRED');
    assert.equal(review(before,{...proposed,asOf:Date.parse('2027-04-15T12:00Z')}).reason,'INTERRUPTION_GAP_REVIEW_REQUIRED');
    assert.equal(review({...before,finishedWorkouts:[]},proposed).reason,'INTERRUPTION_LATEST_REPLAY_REQUIRED');
    const r=await reviewPlanOperation(before,op(before,proposed));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const a=await applyPlanOperation(before,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));
    let w=a.workspace;
    assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
    assert.deepEqual(w.plans[0].weeks,before.plans[0].weeks);
    assert.equal(w.plans[0].percentageRecalibrations[0].interruption.days,33);
    assert.equal(issue(w,5,{inventory:{...inventory,increment:10}}).detail.reason,'PERCENTAGE_INTERRUPTION_RECALIBRATION_REQUIRED');
    const trace=[];
    for(let i=5;i<8;i++){
        const started=issue(w,i);assert.equal(started.status,'training_ready',JSON.stringify(started));
        trace.push(started.workspace.activeWorkout.rows.map(x=>x.target.load));
        w=finish(started.workspace,i,'normal');
    }
    assert.deepEqual(trace,[[155,180,200],[165,190,210],[90,110,135]]);
    assert.deepEqual(w.coachingReceipts.map(x=>x.percentageBasis.load),[250,225,225,225]);
    console.log('PERCENTAGE_INTERRUPTION_JOURNEY',JSON.stringify({original:250,returnBasis:225,trace}));
});

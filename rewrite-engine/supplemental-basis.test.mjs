import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePercentagePrescription} from './percentage-prescription.mjs';
import {validTrainingMaxRegistry,reviewTrainingMax} from './training-max.mjs';
import {reviewPlanOperation,applyPlanOperation} from './plan-operations.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
const tiers=['t1','t2'],days=['main','supplemental'];
const ids=days.map(day=>({exerciseId:'barbell_bench',slotId:day+':bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'}));
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
function setup(){
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},trainingMaxBases:[],
        weeks:Array.from({length:8},(_,i)=>{
            const blockId=i<4?'b1':'b2',week=i%4+1;
            return {id:'p:week:'+(i+1),absoluteWeek:i+1,weekInBlock:week,blockId,phase:'strength_accumulation',
                status:'planned',protectedSlotIds:[],sessions:days.map((day,j)=>{
                    const p=compilePercentagePrescription({scheme:'531beg',tier:tiers[j],blockId,week,weeks:4,phase:'strength_accumulation'});
                    return {dayId:day,exercises:[{slotId:ids[j].slotId,exerciseId:ids[j].exerciseId,sets:p.rows.length,
                        activeSeconds:35,setupSeconds:405,prescription:{role:j===0?'primary_strength':'secondary_strength',
                        reps:[5,5],rir:3,restSeconds:240,loadingMode:'external_load',progressionMethod:'percentage',
                        progressionSelection:{source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'},percentageProtocol:p}}]};
                })};
        })};
    plan.calendar=initializeCalendar(plan).calendar;return {revision:0,plans:[plan]};
}
const dates=['2026-12-01','2026-12-03','2026-12-08','2026-12-10','2026-12-15','2026-12-17','2026-12-22','2026-12-24','2026-12-29','2026-12-31','2027-02-01','2027-02-03'];
function op(w,i,extra={}){
    return {operation:'configure_training_max',sourcePlanId:'p',targetPolicyVersion:'v1',
        expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,
        trainingMax:{groupKind:'531beg-fsl-v1',groupIdentities:ids,blockId:'b'+i,revision:'basis'+i,unit:'lb',
            asOf:Date.parse(dates[i===1?0:8]+'T12:00Z'),
            ...(i===1?{action:'initialize',load:250}:{action:'advance',predecessorBlockId:'b1',inventory,increment:5}),...extra}};
}
async function bind(w,i){
    const r=await reviewPlanOperation(w,op(w,i));assert.equal(r.status,'operation_review',JSON.stringify(r));
    const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));return a.workspace;
}
function issue(w,i,extra={}){
    const p=w.plans[0],today=dates[i],identity=ids[i%2];
    return startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
        planId:p.id,sessionId:calendarToday(p,today).next.id,workoutId:'fsl-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),
        equipment:[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory,...extra}]});
}
function finish(w,i,mode){
    function apply(type,extra={}){
        const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:dates[i],
            event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    }
    for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{load:row.target.load,unit:'lb',
        reps:row.target.reps+(i<6&&(mode==='strong'||mode==='fatigue'||mode==='miss')?i%2===0?4:2:0)
            -(mode==='miss'&&i===7||mode==='earlyMiss'&&i===1?1:0),
        rir:mode==='earlyMiss'&&i===1?1:mode==='fatigue'&&i===5||mode==='hardDeload'&&i===7?0:row.target.rir}});
    apply('finish');return w;
}
async function run(mode){
    let w=await bind(setup(),1);
    for(let i=0;i<8;i++){
        const s=issue(w,i);assert.equal(s.status,'training_ready',JSON.stringify(s));w=finish(s.workspace,i,mode);
    }
    return w;
}
test('linked beginner main and FSL basis requires atomic approval and refuses independent advancement',async()=>{
    const w=setup(),req=op(w,1).trainingMax;
    const single={...req,identity:ids[0]};delete single.groupIdentities;
    assert.equal(reviewTrainingMax({workspace:w,plan:w.plans[0],request:single}).reason,'SUPPLEMENTAL_SHARED_BASIS_REQUIRED');
    assert.equal(issue(w,0).reason,'SUPPLEMENTAL_SHARED_BASIS_REQUIRED');
    const a=await bind(w,1),bases=a.plans[0].trainingMaxBases;
    assert.equal(bases.length,2);assert.ok(bases.every(b=>b.load===250&&b.sharedGroup==='531beg-fsl-v1'));
    assert.equal(issue(a,0,{percentageBasis:{...bases[0],load:255}}).reason,'REGISTERED_TRAINING_MAX_REQUIRED');
    const corrupt=structuredClone(a.plans[0]);corrupt.trainingMaxBases[1].load=255;
    assert.equal(validTrainingMaxRegistry(corrupt),false);
    corrupt.trainingMaxBases.pop();assert.equal(validTrainingMaxRegistry(corrupt),false);
});
test('complete linked beginner cycle earns one shared increment only when main and supplemental work support it',async()=>{
    const strong=await run('strong'),normal=await run('normal'),fatigue=await run('fatigue'),failed=await run('miss');
    const advanced=await bind(strong,2),held=await bind(normal,2),tired=await bind(fatigue,2);
    assert.deepEqual(advanced.plans[0].trainingMaxBases.slice(2).map(b=>b.load),[255,255]);
    assert.deepEqual(held.plans[0].trainingMaxBases.slice(2).map(b=>b.load),[250,250]);
    assert.deepEqual(tired.plans[0].trainingMaxBases.slice(2).map(b=>b.load),[250,250]);
    assert.equal((await reviewPlanOperation(failed,op(failed,2))).detail.reason,'SUPPLEMENTAL_COMPLETE_COMPARABLE_WORK_REQUIRED');
    const partial={...strong,finishedWorkouts:strong.finishedWorkouts.filter(w=>w.workoutId!=='fsl-3')};
    assert.equal((await reviewPlanOperation(partial,op(partial,2))).detail.reason,'SUPPLEMENTAL_EXACT_REPLAY_REQUIRED');
    assert.deepEqual(advanced.plans[0].weeks,strong.plans[0].weeks);
    assert.deepEqual(advanced.coachingReceipts,strong.coachingReceipts);
    const first=issue(advanced,8);assert.equal(first.status,'training_ready',JSON.stringify(first));
    const second=issue(finish(first.workspace,8,'normal'),9);assert.equal(second.status,'training_ready',JSON.stringify(second));
    const main=first.workspace.activeWorkout.rows.map(r=>r.target.load),fsl=second.workspace.activeWorkout.rows.map(r=>r.target.load);
    assert.deepEqual(main,[165,190,215]);assert.deepEqual(fsl,[165,165,165,165,165]);
    console.log('LINKED_FSL_JOURNEY',JSON.stringify({previous:250,earned:255,held:250,main,fsl}));
});

test('linked Beginner 85/90 renewal uses one reviewed capacity cap and persists both bases atomically',async()=>{
    const w=await run('strong'),p=w.plans[0],q=percent=>op(w,2,{trainingMaxPercent:percent});
    const conservative=reviewTrainingMax({workspace:w,plan:p,request:q(85).trainingMax});
    const standard=reviewTrainingMax({workspace:w,plan:p,request:q(90).trainingMax});
    assert.equal(conservative.status,'training_max_review',JSON.stringify(conservative));
    assert.equal(standard.status,'training_max_review',JSON.stringify(standard));
    assert.ok(conservative.evidence.supportedTrainingMax<standard.evidence.supportedTrainingMax);
    assert.ok(conservative.bases.every(b=>b.load===conservative.bases[0].load&&b.load>=250&&b.load<=255&&b.renewalCapacityPercent===85));
    assert.ok(standard.bases.every(b=>b.load===255&&b.renewalCapacityPercent===90));
    const reviewed=await reviewPlanOperation(w,q(85));assert.equal(reviewed.status,'operation_review');
    const result=await applyPlanOperation(w,reviewed,{accepted:true,fingerprint:reviewed.approvalFingerprint});
    assert.equal(result.status,'operation_applied_for_persistence',JSON.stringify(result));
    const saved=JSON.parse(JSON.stringify(result.workspace));
    assert.equal(validTrainingMaxRegistry(saved.plans[0]),true);
    assert.deepEqual(saved.coachingReceipts,w.coachingReceipts);
    const bad=structuredClone(saved.plans[0]);bad.trainingMaxBases.at(-1).renewalCapacityPercent=90;
    assert.equal(validTrainingMaxRegistry(bad),false);
    const main=issue(saved,8);assert.equal(main.status,'training_ready',JSON.stringify(main));
    const fsl=issue(finish(main.workspace,8,'normal'),9);assert.equal(fsl.status,'training_ready',JSON.stringify(fsl));
    console.log('M3E_REVIEWED_SHARED_RENEWAL_PERCENT',JSON.stringify({conservative:conservative.bases[0].load,standard:255,
        conservativeCap:conservative.evidence.supportedTrainingMax,standardCap:standard.evidence.supportedTrainingMax,
        coldIssuance:true,sharedMismatchRefused:true,sourcePreserved:true}));
});

test('difficult productive FSL work permits reduced shared next-block basis, not independent increases',async()=>{
    const tired=await run('fatigue'),clean=await run('normal'),deload=await run('hardDeload');
    assert.equal((await reviewPlanOperation(clean,op(clean,2,{action:'recover',load:225}))).detail.detail.reason,'SHARED_RECOVERY_HARD_SHORTFALL_REQUIRED');
    assert.equal((await reviewPlanOperation(deload,op(deload,2,{action:'recover',load:225}))).detail.detail.reason,'SHARED_RECOVERY_FAILED_DELOAD_REPLAN_REQUIRED');
    const r=await reviewPlanOperation(tired,op(tired,2,{action:'recover',load:225}));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const a=await applyPlanOperation(tired,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));
    const w=a.workspace;
    assert.deepEqual(w.plans[0].trainingMaxBases.slice(2).map(b=>b.load),[225,225]);
    assert.deepEqual(w.plans[0].weeks,tired.plans[0].weeks);assert.deepEqual(w.coachingReceipts,tired.coachingReceipts);
    const main=issue(w,8);assert.equal(main.status,'training_ready',JSON.stringify(main));
    const fsl=issue(finish(main.workspace,8,'normal'),9);assert.equal(fsl.status,'training_ready',JSON.stringify(fsl));
    const next=[main.workspace.activeWorkout.rows.map(r=>r.target.load),fsl.workspace.activeWorkout.rows.map(r=>r.target.load)];
    assert.deepEqual(next,[[145,165,190],[145,145,145,145,145]]);
    console.log('FSL_SHARED_RECOVERY',JSON.stringify({previous:250,reduced:225,next}));
});

test('linked mid-block recovery updates both timelines atomically and carries the reduced basis into the next block',async()=>{
    let w=await bind(setup(),1);
    const a=issue(w,0);assert.equal(a.status,'training_ready',JSON.stringify(a));w=finish(a.workspace,0,'normal');
    const b=issue(w,1);assert.equal(b.status,'training_ready',JSON.stringify(b));w=finish(b.workspace,1,'earlyMiss');
    const failed=w;
    const request={operation:'recalibrate_percentage',sourcePlanId:'p',targetPolicyVersion:'v1',
        expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,
        recalibration:{groupKind:'531beg-fsl-v1',groupIdentities:ids,blockId:'b1',fromWeek:2,revision:'recal-2',
            load:212.5,inventory,asOf:Date.parse(dates[2]+'T12:00Z')}};
    const single=structuredClone(request);delete single.recalibration.groupIdentities;single.recalibration.identity=ids[1];
    assert.equal((await reviewPlanOperation(w,single)).detail.reason,'INDIVIDUAL_REGISTERED_BASIS_REQUIRED');
    const insufficient=structuredClone(request);insufficient.recalibration.load=225;
    assert.equal((await reviewPlanOperation(w,insufficient)).detail.reason,'SHARED_RECALIBRATION_MEMBER_UNRESOLVED');
    const r=await reviewPlanOperation(w,request);assert.equal(r.status,'operation_review',JSON.stringify(r));
    const applied=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));w=applied.workspace;
    assert.deepEqual(w.plans[0].trainingMaxBases,failed.plans[0].trainingMaxBases);
    assert.deepEqual(w.coachingReceipts,failed.coachingReceipts);
    assert.deepEqual(w.plans[0].weeks,failed.plans[0].weeks);
    assert.deepEqual(w.plans[0].percentageRecalibrations.map(x=>x.basis.load),[212.5,212.5]);
    const partial=structuredClone(w.plans[0]);partial.percentageRecalibrations.pop();assert.equal(validTrainingMaxRegistry(partial),false);
    const divergent=structuredClone(w.plans[0]);divergent.percentageRecalibrations[0].basis.load=220;
    assert.equal(validTrainingMaxRegistry(divergent),false);
    const trace=[];
    for(let i=2;i<8;i++){
        const next=issue(w,i);assert.equal(next.status,'training_ready',JSON.stringify(next));
        trace.push(next.workspace.activeWorkout.rows.map(z=>z.target.load));w=finish(next.workspace,i,'normal');
    }
    assert.deepEqual(trace,[[145,170,190],[145,145,145,145,145],[155,180,200],[155,155,155,155,155],[85,105,125],[85,85,85,85,85]]);
    assert.deepEqual(w.coachingReceipts.map(x=>x.percentageBasis.load),[250,250,212.5,212.5,212.5,212.5,212.5,212.5]);
    assert.equal((await reviewPlanOperation(w,op(w,2))).detail.reason,'SHARED_RECALIBRATED_BLOCK_RECOVERY_REQUIRED');
    const carry=await reviewPlanOperation(w,op(w,2,{action:'recover',load:212.5}));
    assert.equal(carry.status,'operation_review',JSON.stringify(carry));
    const bound=await applyPlanOperation(w,carry,{accepted:true,fingerprint:carry.approvalFingerprint});
    assert.equal(bound.status,'operation_applied_for_persistence',JSON.stringify(bound));
    const next=issue(bound.workspace,8);assert.equal(next.status,'training_ready',JSON.stringify(next));
    const main=next.workspace.activeWorkout.rows.map(z=>z.target.load);
    assert.deepEqual(main,[135,155,180]);
    assert.deepEqual(bound.workspace.plans[0].trainingMaxBases.slice(2).map(b=>b.load),[212.5,212.5]);
    assert.deepEqual(bound.workspace.coachingReceipts,w.coachingReceipts);
    console.log('FSL_MID_BLOCK_RECOVERY_JOURNEY',JSON.stringify({initial:250,recalibrated:212.5,trace,next:main}));
});

test('linked percentage return uses one reviewed basis after long absence and keeps both slot histories',async()=>{
    let w=await bind(setup(),1);
    for(let i=0;i<2;i++)w=finish(issue(w,i).workspace,i,'normal');
    const before=w;
    const request={operation:'recalibrate_percentage',sourcePlanId:'p',targetPolicyVersion:'v1',
        expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,
        recalibration:{cause:'interruption',groupKind:'531beg-fsl-v1',groupIdentities:ids,blockId:'b1',fromWeek:2,
            revision:'return-basis',load:212.5,inventory,asOf:Date.parse(dates[10]+'T12:00Z')}};
    const r=await reviewPlanOperation(w,request);assert.equal(r.status,'operation_review',JSON.stringify(r));
    const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));w=a.workspace;
    assert.deepEqual(w.plans[0].percentageRecalibrations.map(x=>x.basis.load),[212.5,212.5]);
    assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
    const main=issue(w,10);assert.equal(main.status,'training_ready',JSON.stringify(main));
    w=finish(main.workspace,10,'normal');
    const supplemental=issue(w,11);assert.equal(supplemental.status,'training_ready',JSON.stringify(supplemental));
    const next=[main.workspace.activeWorkout.rows.map(x=>x.target.load),supplemental.workspace.activeWorkout.rows.map(x=>x.target.load)];
    assert.deepEqual(next,[[145,170,190],[145,145,145,145,145]]);
    console.log('LINKED_PERCENTAGE_INTERRUPTION_JOURNEY',JSON.stringify({original:250,returnBasis:212.5,next}));
});

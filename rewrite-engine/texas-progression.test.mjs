import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePercentagePrescription} from './percentage-prescription.mjs';
import {reviewTrainingMax,validTrainingMaxRegistry} from './training-max.mjs';
import {reviewPlanOperation,applyPlanOperation} from './plan-operations.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';

const types=['tx_volume','tx_recovery','tx_intensity'];
const days=['volume','recovery','intensity'];
const ids=days.map(day=>({exerciseId:'back_squat',slotId:day+':squat',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'}));
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:500,increment:5};
function setup(){
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},trainingMaxBases:[],
        weeks:[1,2].map(i=>({id:'p:week:'+i,absoluteWeek:i,weekInBlock:1,blockId:'b'+i,
            phase:'strength_accumulation',status:'planned',protectedSlotIds:[],
            sessions:days.map((day,j)=>{
                const p=compilePercentagePrescription({scheme:'texas',dayType:types[j],blockId:'b'+i,
                    week:1,weeks:1,phase:'strength_accumulation'});
                return {dayId:day,exercises:[{slotId:ids[j].slotId,exerciseId:ids[j].exerciseId,
                    sets:p.rows.length,activeSeconds:35,setupSeconds:405,
                    prescription:{role:'primary_strength',reps:[5,5],rir:2,restSeconds:240,
                        loadingMode:'external_load',progressionMethod:'percentage',
                        progressionSelection:{source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'},percentageProtocol:p}}]};
            })}))};
    plan.calendar=initializeCalendar(plan).calendar;return {revision:0,plans:[plan]};
}
const day=i=>'2026-12-'+String([1,3,5,8,10,12][i]).padStart(2,'0');
function op(w,i,extra={}){
    return {operation:'configure_training_max',sourcePlanId:'p',targetPolicyVersion:'v1',
        expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,
        trainingMax:{groupIdentities:ids,blockId:'b'+i,revision:'basis'+i,unit:'lb',
            asOf:Date.parse(day(i===1?0:3)+'T12:00Z'),
            ...(i===1?{action:'initialize',load:350}:{action:'advance',predecessorBlockId:'b1',inventory,increment:5}),...extra}};
}
async function bind(w,i){
    const r=await reviewPlanOperation(w,op(w,i));assert.equal(r.status,'operation_review',JSON.stringify(r));
    const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));return a.workspace;
}
function issue(w,i,extra={}){
    const p=w.plans[0],today=day(i),identity=ids[i%3];
    return startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
        planId:p.id,sessionId:calendarToday(p,today).next.id,workoutId:'tx-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),
        equipment:[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory,...extra}]});
}
function finish(w,i,mode){
    const today=day(i);
    function apply(type,extra={}){
        const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
            event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    }
    for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{load:row.target.load,unit:'lb',
        reps:row.target.reps+(i===2&&mode!=='normal'?2:mode==='miss'&&i===0?-1:0),
        rir:mode==='miss'&&i===0?0:mode==='fatigue'&&i===1?1:row.target.rir}});
    apply('finish');return w;
}
async function run(mode){
    let w=await bind(setup(),1);
    for(let i=0;i<3;i++){const s=issue(w,i);assert.equal(s.status,'training_ready',JSON.stringify(s));w=finish(s.workspace,i,mode);}
    return w;
}
test('complete Texas trio requires atomic basis approval and rejects partial or divergent binding',async()=>{
    const w=setup(),request=op(w,1).trainingMax;
    const single={...request,identity:ids[0]};delete single.groupIdentities;
    assert.equal(reviewTrainingMax({workspace:w,plan:w.plans[0],request:single}).reason,'TEXAS_SHARED_BASIS_REQUIRED');
    assert.equal(issue(w,0).reason,'TEXAS_SHARED_BASIS_REQUIRED');
    const a=await bind(w,1),bases=a.plans[0].trainingMaxBases;
    assert.equal(bases.length,3);assert.ok(bases.every(b=>b.load===350&&b.sharedGroup==='texas-v1'));
    assert.equal(issue(a,0,{percentageBasis:{...bases[0],load:355}}).reason,'REGISTERED_TRAINING_MAX_REQUIRED');
    const corrupt=structuredClone(a.plans[0]);corrupt.trainingMaxBases[1].load=355;
    assert.equal(validTrainingMaxRegistry(corrupt),false);
    corrupt.trainingMaxBases.pop();assert.equal(validTrainingMaxRegistry(corrupt),false);
    const incorrect={...request,groupIdentities:[ids[0],{...ids[1],equipmentInstanceId:'other'},ids[2]]};
    assert.equal(reviewTrainingMax({workspace:w,plan:w.plans[0],request:incorrect}).reason,'UNISSUED_TEXAS_TRIO_REQUIRED');
});
test('actual shared Texas weekly renewal checks volume, recovery and intensity before issuing next week',async()=>{
    const strong=await run('strong'),normal=await run('normal'),fatigue=await run('fatigue'),failed=await run('miss');
    const advanced=await bind(strong,2),held=await bind(normal,2),tired=await bind(fatigue,2);
    assert.deepEqual(advanced.plans[0].trainingMaxBases.slice(3).map(b=>b.load),[355,355,355]);
    assert.deepEqual(held.plans[0].trainingMaxBases.slice(3).map(b=>b.load),[350,350,350]);
    assert.deepEqual(tired.plans[0].trainingMaxBases.slice(3).map(b=>b.load),[350,350,350]);
    const kept=async(w,request=op(w,2))=>{const t=(await reviewPlanOperation(w,request)).proposal.transition.trainingMax;return [...t.bases.map(b=>b.load),t.evidence.refused];};
    assert.deepEqual(await kept(failed),[315,315,315,'TEXAS_COMPLETE_COMPARABLE_WORK_REQUIRED']);
    const partial={...strong,finishedWorkouts:strong.finishedWorkouts.slice(1)};
    assert.deepEqual(await kept(partial),[350,350,350,'TEXAS_EXACT_REPLAY_REQUIRED']);
    const changed=op(strong,2,{inventory:{...inventory,increment:10}});
    assert.deepEqual(await kept(strong,changed),[350,350,350,'TEXAS_SHARED_BASIS_OR_INVENTORY_CHANGED']);
    assert.deepEqual(advanced.plans[0].weeks,strong.plans[0].weeks);
    assert.deepEqual(advanced.coachingReceipts,strong.coachingReceipts);
    let w=advanced;const next=[];
    for(let i=3;i<6;i++){
        const s=issue(w,i);assert.equal(s.status,'training_ready',JSON.stringify(s));
        next.push(s.workspace.activeWorkout.rows.map(r=>r.target.load));w=finish(s.workspace,i,'normal');
    }
    assert.deepEqual(next,[[315,315,315,315,315],[280,280],[355]]);
    assert.equal(w.coachingReceipts.length,6);
    console.log('TEXAS_SHARED_RENEWAL_JOURNEY',JSON.stringify({previous:350,earned:355,held:350,next}));
});

test('failed Texas volume day permits one explicitly reduced shared basis for all next-week sessions',async()=>{
    const failed=await run('miss'),clean=await run('normal');
    const request=op(failed,2,{action:'recover',load:315});
    assert.equal((await reviewPlanOperation(failed,op(failed,2,{action:'recover',load:350}))).detail.detail.reason,'SHARED_RECOVERY_BOUNDED_REDUCTION_REQUIRED');
    assert.equal((await reviewPlanOperation(clean,op(clean,2,{action:'recover',load:315}))).detail.detail.reason,'SHARED_RECOVERY_HARD_SHORTFALL_REQUIRED');
    const tampered=structuredClone(failed);tampered.coachingReceipts[0].sets[0].reps=5;
    assert.equal((await reviewPlanOperation(tampered,op(tampered,2,{action:'recover',load:315}))).detail.reason,'SHARED_RECOVERY_EXACT_RECEIPT_REQUIRED');
    const r=await reviewPlanOperation(failed,request);assert.equal(r.status,'operation_review',JSON.stringify(r));
    const a=await applyPlanOperation(failed,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));
    let w=a.workspace;
    assert.deepEqual(w.plans[0].trainingMaxBases.slice(3).map(b=>b.load),[315,315,315]);
    assert.deepEqual(w.plans[0].weeks,failed.plans[0].weeks);
    assert.deepEqual(w.coachingReceipts,failed.coachingReceipts);
    const next=[];
    for(let i=3;i<6;i++){
        const s=issue(w,i);assert.equal(s.status,'training_ready',JSON.stringify(s));
        next.push(s.workspace.activeWorkout.rows.map(r=>r.target.load));w=finish(s.workspace,i,'normal');
    }
    assert.deepEqual(next,[[280,280,280,280,280],[250,250],[315]]);
    console.log('TEXAS_SHARED_RECOVERY',JSON.stringify({previous:350,reduced:315,next}));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePercentagePrescription,reviewProtocolLoads,validPercentagePrescription} from './percentage-prescription.mjs';
import {PCT_SCHEMES} from '../modules/next-engine/percentage-protocols.js';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {reviewPlanOperation,applyPlanOperation} from './plan-operations.mjs';
import {restoreWorkout} from './session-runtime.mjs';
const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
const cases=[
    ['madcow','t1',undefined,'strength_accumulation',2],
    ['nsuns','t1',undefined,'strength_accumulation',2],
    ['texas','t1','tx_volume','strength_accumulation',2],
    ['texas','t1','tx_recovery','strength_accumulation',2],
    ['texas','t1','tx_intensity','strength_accumulation',2],
    ['gzclp','t1',undefined,'strength_accumulation',2],
    ['gvt','t1',undefined,'hypertrophy_accumulation',2],
    ['rippler','t1',undefined,'strength_accumulation',3],
    ['rippler','t2',undefined,'strength_accumulation',3],
    ['jt','t1',undefined,'mixed_accumulation',2],
    ['jt','t2',undefined,'mixed_accumulation',2]
];
const make=(c,week)=>compilePercentagePrescription({scheme:c[0],tier:c[1],dayType:c[2],phase:c[3],weeks:c[4],week,blockId:'s'});
function original(c,week){
    const s=PCT_SCHEMES[c[0]];
    return c[1]==='t2'?s.t2.sets:c[2]?s.days[c[2]].sets:s.wave?s.weeks[(week-1)%s.weeks.length].sets:s.weeks[0].sets;
}
test('all additional loading components preserve exact legacy row shape, excluding legacy automatic creep',()=>{
    for(const c of cases)for(let i=1;i<=c[4];i++){
        const p=make(c,i);assert.ok(validPercentagePrescription(p),JSON.stringify(c));
        assert.deepEqual(p.rows.map(r=>[r.permille/1000,String(r.reps)+(r.amrap?'+':'')]),original(c,i));
        const basis={approved:true,planId:'p',blockId:'s',kind:p.basisKind,identity,revision:'b1',approvedAt:1,load:250,unit:'lb'};
        const r=reviewProtocolLoads({protocol:p,basis,identity,planId:'p',inventory,asOf:2000});
        assert.equal(r.status,'progression_review');
        assert.deepEqual(r.targets.map(t=>t.load),p.rows.map(t=>Math.floor(250*t.permille/1000/5)*5));
        assert.ok(r.targets.every(t=>t.rir>=1));
        const wrong={...basis,kind:p.basisKind==='training_max'?'working_weight':'training_max'};
        assert.equal(reviewProtocolLoads({protocol:p,basis:wrong,identity,planId:'p',inventory,asOf:2000}).status,'percentage_unresolved');
    }
    assert.equal(make(['texas','t1',undefined,'strength_accumulation',2],1),null);
});
async function run(c){
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},trainingMaxBases:[],
        weeks:Array.from({length:c[4]},(_,i)=>{
            const p=make(c,i+1);
            return {id:'p:week:'+(i+1),absoluteWeek:i+1,weekInBlock:i+1,blockId:'s',phase:c[3],
                status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                    slotId:identity.slotId,exerciseId:identity.exerciseId,sets:p.rows.length,activeSeconds:35,setupSeconds:405,
                    prescription:{role:c[1]==='t2'?'secondary_strength':'primary_strength',reps:[1,10],rir:2,
                        restSeconds:240,loadingMode:'external_load',progressionMethod:'percentage',
                        progressionSelection:{source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'},percentageProtocol:p}}]}]};
        })};
    plan.calendar=initializeCalendar(plan).calendar;
    let w={revision:0,plans:[plan]},trace=[];
    const r=await reviewPlanOperation(w,{operation:'configure_training_max',sourcePlanId:'p',targetPolicyVersion:'v1',
        expectedWorkspaceRevision:0,expectedPlanRevision:1,trainingMax:{action:'initialize',identity,blockId:'s',
            revision:'b1',load:250,unit:'lb',asOf:1}});
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));w=a.workspace;
    for(let i=0;i<c[4];i++){
        const p=w.plans[0],today='2026-12-'+String(1+i*7).padStart(2,'0');
        const req={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:'p',
            sessionId:calendarToday(p,today).next.id,workoutId:'pct-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory}]};
        if(i===1){
            const missing={...w,coachingReceipts:[]};
            assert.equal(startScheduledWorkout(missing,req).status,'training_ready','a week without a record never stops the next');
        }
        const issued=startScheduledWorkout(w,req);assert.equal(issued.status,'training_ready',JSON.stringify(issued));w=issued.workspace;
        trace.push(w.activeWorkout.rows.map(r=>r.target.load));
        assert.equal(restoreWorkout(w.activeWorkout).status,'session_ready');
        const apply=(type,extra={})=>{
            const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
                event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
        };
        for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{
            load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
        apply('finish');
    }
    assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),plan.weeks.map(w=>w.sessions));
    assert.equal(w.coachingReceipts.length,c[4]);
    assert.ok(w.coachingReceipts.every(r=>r.percentageBasis.kind===make(c,1).basisKind&&r.sets.every(s=>s.nonComparable)));
    return trace;
}
test('eleven additional protocol components execute actual registered basis issuance, logging and replay',async()=>{
    const result=[];
    for(const c of cases)result.push({scheme:c[0],tier:c[1],dayType:c[2]??null,loads:await run(c)});
    console.log('LEGACY_PERCENTAGE_JOURNEYS',JSON.stringify(result));
});

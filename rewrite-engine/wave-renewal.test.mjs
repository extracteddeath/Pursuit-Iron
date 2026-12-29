import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePercentagePrescription} from './percentage-prescription.mjs';
import {reviewPercentageLoading} from './strength-loading.mjs';
import {reviewWaveRenewal} from './wave-renewal.mjs';
import {reviewPlanOperation,applyPlanOperation} from './plan-operations.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
const protocol=(scheme,blockId,week,tier='t1')=>compilePercentagePrescription({scheme,tier,blockId,week,weeks:3,phase:'strength_accumulation'});
const basis={approved:true,kind:'training_max',load:250,unit:'lb',revision:'b1'};
function actual(t,mode,i){
    return {load:t.load,unit:t.unit,reps:t.reps+(mode==='strong'?2:mode==='miss'&&i===2&&t.position===1?-1:0),
        rir:mode==='miss'&&i===2&&t.position===1?0:mode==='fatigue'&&i===2&&t.position===1?0:t.rir};
}
function fixture(scheme,mode,tier='t1'){
    const exposures=[1,2,3].map((week,i)=>{
        const p=protocol(scheme,'b1',week,tier),r=reviewPercentageLoading({basis,inventory,rows:p.rows});
        return {protocol:p,working:r.targets.map(t=>({position:t.position,status:'performed',
            target:{owner:'prescription'},issuedTarget:t,actual:actual(t,mode,i)}))};
    });
    return {exposures,nextProtocols:[1,2,3].map(i=>protocol(scheme,'b2',i,tier)),basis,inventory,increment:5};
}
test('wave renewal compares corresponding ordinals and all increased rows for both protocols',()=>{
    for(const scheme of ['rippler','jt']){
        const r=reviewWaveRenewal(fixture(scheme,'strong'));
        assert.equal(r.reason,'WAVE_EARNED_INCREMENT',JSON.stringify(r));assert.equal(r.nextLoad,255);
        assert.equal(reviewWaveRenewal(fixture(scheme,'normal')).nextLoad,250);
        assert.equal(reviewWaveRenewal(fixture(scheme,'fatigue')).reason,'WAVE_HOLD_EFFORT_SHORTFALL');
        assert.equal(reviewWaveRenewal(fixture(scheme,'miss')).reason,'WAVE_MINIMUM_REPS_REASSESSMENT_REQUIRED');
        const reordered=fixture(scheme,'strong');reordered.exposures.reverse();
        assert.equal(reviewWaveRenewal(reordered).reason,'WAVE_CORRESPONDING_ORDINAL_REQUIRED');
        const missing=fixture(scheme,'strong');missing.exposures[1].working.pop();
        assert.equal(reviewWaveRenewal(missing).reason,'WAVE_EXACT_ISSUED_ROWS_REQUIRED');
        assert.ok(r.primaryEvidence.every(x=>x.position===(scheme==='rippler'?3:4)));
    }
});
function setup(scheme,tier='t1'){
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},trainingMaxBases:[],
        weeks:Array.from({length:6},(_,i)=>{
            const blockId=i<3?'b1':'b2',week=i%3+1,p=protocol(scheme,blockId,week,tier);
            return {id:'p:week:'+(i+1),absoluteWeek:i+1,weekInBlock:week,blockId,phase:p.phase,
                status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                    slotId:identity.slotId,exerciseId:identity.exerciseId,sets:p.rows.length,activeSeconds:35,setupSeconds:405,
                    prescription:{role:tier==='t2'?'secondary_strength':'primary_strength',reps:[Math.min(...p.rows.map(r=>r.reps)),Math.max(...p.rows.map(r=>r.reps))],rir:1,restSeconds:240,loadingMode:'external_load',
                        progressionMethod:'percentage',progressionSelection:{source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'},
                        percentageProtocol:p}}]}]};
        })};
    plan.calendar=initializeCalendar(plan).calendar;return {revision:0,plans:[plan]};
}
const day=i=>['2026-12-01','2026-12-08','2026-12-15','2026-12-22'][i];
const op=(w,i)=>({operation:'configure_training_max',sourcePlanId:'p',targetPolicyVersion:'v1',
    expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,
    trainingMax:{identity,blockId:'b'+i,revision:'basis'+i,unit:'lb',asOf:Date.parse(day(i===1?0:3)+'T12:00Z'),
        ...(i===1?{action:'initialize',load:250}:{action:'advance',predecessorBlockId:'b1',inventory,increment:5})}});
async function bind(w,i){
    const r=await reviewPlanOperation(w,op(w,i));assert.equal(r.status,'operation_review',JSON.stringify(r));
    const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));return a.workspace;
}
function issue(w,i){
    const p=w.plans[0],today=day(i);
    return startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
        planId:p.id,sessionId:calendarToday(p,today).next.id,workoutId:'wave-'+i,today,
        issuedAt:Date.parse(today+'T15:00Z'),equipment:[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',
            attachmentId:'none',inventory}]});
}
function finish(w,i,mode){
    function apply(type,extra={}){
        const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:day(i),
            event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    }
    for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:actual({...row.target,position:row.position},mode,i)});
    apply('finish');return w;
}
async function run(scheme,mode,tier='t1'){
    let w=await bind(setup(scheme,tier),1);
    for(let i=0;i<3;i++){const s=issue(w,i);assert.equal(s.status,'training_ready',JSON.stringify(s));w=finish(s.workspace,i,mode);}
    return w;
}
const nextMax=async w=>{const r=await reviewPlanOperation(w,op(w,2));assert.equal(r.status,'operation_review',JSON.stringify(r).slice(0,400));return r.proposal.plan.trainingMaxBases.at(-1).load;};
test('actual complete wave renewal retains prescription/history and issues the next opening week',async()=>{
    const trace=[];
    for(const scheme of ['rippler','jt']){
        const strong=await run(scheme,'strong'),normal=await run(scheme,'normal'),failed=await run(scheme,'miss');
        const a=await bind(strong,2),hold=await bind(normal,2);
        assert.equal(a.plans[0].trainingMaxBases[1].load,255);assert.equal(hold.plans[0].trainingMaxBases[1].load,250);
        assert.deepEqual(a.plans[0].weeks,strong.plans[0].weeks);assert.deepEqual(a.coachingReceipts,strong.coachingReceipts);
        const next=issue(a,3);assert.equal(next.status,'training_ready',JSON.stringify(next));
        const loads=next.workspace.activeWorkout.rows.map(r=>r.target.load);
        assert.deepEqual(loads,scheme==='rippler'?[175,190,200,190,175]:[175,200,220,235,210,190]);
        assert.equal(await nextMax(failed),225); // a missed wave goes on a tenth lighter (held-max.mjs)
        const missing={...strong,finishedWorkouts:strong.finishedWorkouts.slice(1)};
        assert.equal(await nextMax(missing),250); // a wave that can't be read in full keeps its max
        trace.push({scheme,previous:250,earned:255,held:250,next:loads});
    }
    console.log('WAVE_RENEWAL_JOURNEYS',JSON.stringify(trace));
});

test('secondary Rippler and J&T waves require same tier and exact complete actuals before reviewed advancement',async()=>{
    const trace=[];
    for(const scheme of ['rippler','jt']){
        const strongFixture=fixture(scheme,'strong','t2');
        const direct=reviewWaveRenewal(strongFixture);
        assert.equal(direct.status,'wave_renewal_review',JSON.stringify(direct));
        assert.equal(direct.policyVersion,'secondary-wave-renewal-v1');
        assert.equal(direct.tier,'t2');assert.equal(direct.nextLoad,255);
        assert.ok(direct.secondaryEvidence.every(x=>x.position===3));
        assert.equal(reviewWaveRenewal(fixture(scheme,'fatigue','t2')).nextLoad,250);
        assert.equal(reviewWaveRenewal(fixture(scheme,'miss','t2')).reason,'WAVE_MINIMUM_REPS_REASSESSMENT_REQUIRED');
        const mismatch={...strongFixture,nextProtocols:fixture(scheme,'strong').nextProtocols};
        assert.equal(reviewWaveRenewal(mismatch).reason,'WAVE_CORRESPONDING_ORDINAL_REQUIRED');
        const strong=await run(scheme,'strong','t2'),failed=await run(scheme,'miss','t2');
        const before=structuredClone(strong),a=await bind(strong,2);
        assert.deepEqual(strong,before);
        assert.equal(a.plans[0].trainingMaxBases[1].load,255);
        assert.deepEqual(a.plans[0].weeks,strong.plans[0].weeks);
        assert.deepEqual(a.coachingReceipts,strong.coachingReceipts);
        assert.deepEqual(a.finishedWorkouts,strong.finishedWorkouts);
        const next=issue(a,3);assert.equal(next.status,'training_ready',JSON.stringify(next));
        const expected=reviewPercentageLoading({basis:{...basis,load:255},inventory,rows:protocol(scheme,'b2',1,'t2').rows}).targets;
        assert.deepEqual(next.workspace.activeWorkout.rows.map(r=>r.target.load),expected.map(t=>t.load));
        assert.equal(await nextMax(failed),225); // a missed wave goes on a tenth lighter (held-max.mjs)
        const missing={...strong,finishedWorkouts:strong.finishedWorkouts.slice(1)};
        assert.equal(await nextMax(missing),250); // a wave that can't be read in full keeps its max
        trace.push({scheme,tier:'t2',sourceWorkouts:strong.finishedWorkouts.length,previous:250,earned:255,next:expected.map(t=>t.load),immutable:true});
    }
    console.log('M3E_SECONDARY_WAVE_RENEWAL',JSON.stringify(trace));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePercentagePrescription} from './percentage-prescription.mjs';
import {reviewPercentageLoading} from './strength-loading.mjs';
import {reviewNsunsProgression} from './nsuns-progression.mjs';
import {reviewPlanOperation,applyPlanOperation} from './plan-operations.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
const protocol=blockId=>compilePercentagePrescription({scheme:'nsuns',blockId,week:1,weeks:1,phase:'strength_accumulation'});
const basis={approved:true,kind:'training_max',load:250,unit:'lb',revision:'b1'};
const actual=(t,mode)=>({load:t.load,unit:t.unit,reps:t.reps+(t.position===3?
    (mode==='normal'?0:5):mode==='strong'?2:mode==='miss'&&t.position===9?-1:0),
    rir:mode==='miss'&&t.position===9?0:t.rir});
function sample(mode){
    const p=protocol('b1'),r=reviewPercentageLoading({basis,inventory,rows:p.rows});
    return {protocol:p,basis,inventory,increment:5,working:r.targets.map(t=>({
        position:t.position,status:'performed',target:{owner:'prescription'},issuedTarget:t,actual:actual(t,mode)}))};
}
test('nSuns advancement requires heavy third set and corroborating work from every increased row',()=>{
    const strong=reviewNsunsProgression(sample('strong'));
    assert.equal(strong.reason,'NSUNS_EARNED_INCREMENT');
    assert.equal(strong.nextLoad,255);assert.equal(strong.referencePosition,3);
    const topOnly=reviewNsunsProgression(sample('top'));
    assert.equal(topOnly.nextLoad,250);assert.equal(topOnly.reason,'NSUNS_HOLD_CAPACITY_OR_STOCK');
    assert.equal(reviewNsunsProgression(sample('normal')).reason,'NSUNS_HOLD_TOP_REP_EVIDENCE');
    assert.equal(reviewNsunsProgression(sample('miss')).reason,'NSUNS_FAILED_MINIMUM_REPS_REASSESSMENT_REQUIRED');
    const fatigue=sample('strong');fatigue.working[8].actual.rir=0;
    assert.equal(reviewNsunsProgression(fatigue).reason,'NSUNS_HOLD_EFFORT_SHORTFALL');
    const lastOnly=sample('normal');lastOnly.working[8].actual.reps=10;
    assert.equal(reviewNsunsProgression(lastOnly).reason,'NSUNS_HOLD_TOP_REP_EVIDENCE');
    const edited=sample('strong');edited.working[3].actual.load=200;
    assert.equal(reviewNsunsProgression(edited).reason,'NSUNS_COMPARABLE_COMPLETE_WORK_REQUIRED');
    const unavailable=sample('strong');unavailable.increment=100;
    assert.equal(reviewNsunsProgression(unavailable).reason,'NSUNS_BOUNDED_INCREMENT_REQUIRED');
});
function setup(){
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},trainingMaxBases:[],
        weeks:[1,2].map(i=>({id:'p:week:'+i,absoluteWeek:i,weekInBlock:1,blockId:'b'+i,
            phase:'strength_accumulation',status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                slotId:identity.slotId,exerciseId:identity.exerciseId,sets:9,activeSeconds:35,setupSeconds:405,
                prescription:{role:'primary_strength',reps:[1,5],rir:1,restSeconds:240,loadingMode:'external_load',
                    progressionMethod:'percentage',progressionSelection:{source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'},
                    percentageProtocol:protocol('b'+i)}}]}]}))};
    plan.calendar=initializeCalendar(plan).calendar;
    return {revision:0,plans:[plan]};
}
const day=i=>i===1?'2026-12-01':'2026-12-08';
const op=(w,i)=>({operation:'configure_training_max',sourcePlanId:'p',targetPolicyVersion:'v1',
    expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,
    trainingMax:{identity,blockId:'b'+i,revision:'basis'+i,unit:'lb',asOf:Date.parse(day(i)+'T12:00Z'),
        ...(i===1?{action:'initialize',load:250}:{action:'advance',predecessorBlockId:'b1',inventory,increment:5})}});
async function bind(w,i){
    const r=await reviewPlanOperation(w,op(w,i));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));return a.workspace;
}
function issue(w,i){
    const p=w.plans[0],today=day(i);
    return startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
        planId:p.id,sessionId:calendarToday(p,today).next.id,workoutId:'nsuns-'+i,today,
        issuedAt:Date.parse(today+'T15:00Z'),equipment:[{slotId:identity.slotId,gymId:'g',
            equipmentInstanceId:'bar',attachmentId:'none',inventory}]});
}
function finish(w,mode){
    function apply(type,extra={}){
        const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:day(1),
            event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,
                at:s.lastEventAt+1000,...extra}});
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    }
    for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:actual({...row.target,position:row.position},mode)});
    apply('finish');return w;
}
test('nSuns actual replayed renewal issues all nine next rows and retains authored sessions',async()=>{
    const initial=await bind(setup(),1),issued=issue(initial,1);
    assert.equal(issued.status,'training_ready',JSON.stringify(issued));
    const strong=finish(issued.workspace,'strong'),topOnly=finish(issued.workspace,'top'),failed=finish(issued.workspace,'miss');
    const advanced=await bind(strong,2),held=await bind(topOnly,2);
    assert.equal(advanced.plans[0].trainingMaxBases[1].load,255);
    assert.equal(held.plans[0].trainingMaxBases[1].load,250);
    const next=issue(advanced,2);assert.equal(next.status,'training_ready',JSON.stringify(next));
    assert.deepEqual(next.workspace.activeWorkout.rows.map(r=>r.target.load),[190,215,240,225,215,200,190,175,165]);
    assert.deepEqual(advanced.plans[0].weeks,strong.plans[0].weeks);
    assert.deepEqual(advanced.coachingReceipts,strong.coachingReceipts);
    // Missed reps ease the max by a tenth instead of ending the program.
    const eased=(await reviewPlanOperation(failed,op(failed,2))).proposal.transition.trainingMax;
    assert.deepEqual([eased.basis.load,eased.evidence.refused],[225,'NSUNS_FAILED_MINIMUM_REPS_REASSESSMENT_REQUIRED']);
    console.log('NSUNS_RENEWAL_JOURNEY',JSON.stringify({previous:250,earned:255,topOnly:250,next:next.workspace.activeWorkout.rows.map(r=>r.target.load)}));
});

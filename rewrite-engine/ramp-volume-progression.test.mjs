import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePercentagePrescription} from './percentage-prescription.mjs';
import {reviewPercentageLoading} from './strength-loading.mjs';
import {reviewRampVolumeProgression} from './ramp-volume-progression.mjs';
import {reviewPlanOperation,applyPlanOperation} from './plan-operations.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
const protocol=(scheme,blockId)=>compilePercentagePrescription({scheme,blockId,week:1,weeks:1,
    phase:scheme==='gvt'?'hypertrophy_accumulation':'strength_accumulation'});
const increment=scheme=>scheme==='gvt'?10:5;
function actual(scheme,t,mode){
    return {load:t.load,unit:t.unit,reps:t.reps+(mode==='miss'&&t.position===1?-1:
        scheme==='madcow'&&(mode==='strong'||mode==='top'&&t.position===5)?2:0),
        rir:mode==='miss'&&t.position===1?0:scheme==='gvt'&&mode==='strong'?3:t.rir};
}
function fixture(scheme,mode){
    const p=protocol(scheme,'b1'),basis={approved:true,kind:p.basisKind,load:250,unit:'lb',revision:'b1'};
    const r=reviewPercentageLoading({basis,inventory,rows:p.rows});
    return {protocol:p,basis,inventory,increment:increment(scheme),working:r.targets.map(t=>({
        position:t.position,status:'performed',target:{owner:'prescription'},issuedTarget:t,actual:actual(scheme,t,mode)}))};
}
test('Madcow requires whole ramp capacity, GVT uses all 100 reps and reserve without inventing 1RM',()=>{
    for(const scheme of ['madcow','gvt']){
        const earned=reviewRampVolumeProgression(fixture(scheme,'strong'));
        assert.equal(earned.reason,'RAMP_VOLUME_EARNED_INCREMENT',JSON.stringify(earned));
        assert.equal(earned.nextLoad,250+increment(scheme));
        assert.equal(earned.completedSets,scheme==='gvt'?10:5);
        if(scheme==='gvt'){assert.equal(earned.completedReps,100);assert.equal(earned.priorTopEstimate,null);}
        assert.equal(reviewRampVolumeProgression(fixture(scheme,'normal')).nextLoad,250);
        assert.equal(reviewRampVolumeProgression(fixture(scheme,'miss')).reason,'RAMP_VOLUME_MINIMUM_REPS_REASSESSMENT_REQUIRED');
        const skipped=fixture(scheme,'strong');skipped.working[0].status='skipped';
        assert.equal(reviewRampVolumeProgression(skipped).reason,'RAMP_VOLUME_COMPARABLE_COMPLETE_WORK_REQUIRED');
        const fatigue=fixture(scheme,'strong');fatigue.working.at(-1).actual.rir=0;
        assert.equal(reviewRampVolumeProgression(fatigue).reason,'RAMP_VOLUME_HOLD_EFFORT_SHORTFALL');
    }
    assert.equal(reviewRampVolumeProgression(fixture('madcow','top')).nextLoad,250);
    const excessive=fixture('madcow','strong');excessive.increment=10;
    assert.equal(reviewRampVolumeProgression(excessive).reason,'RAMP_VOLUME_BOUNDED_INCREMENT_REQUIRED');
});
function setup(scheme){
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},trainingMaxBases:[],
        weeks:[1,2].map(i=>{
            const p=protocol(scheme,'b'+i);
            return {id:'p:week:'+i,absoluteWeek:i,weekInBlock:1,blockId:'b'+i,
                phase:p.phase,status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                    slotId:identity.slotId,exerciseId:identity.exerciseId,sets:p.rows.length,activeSeconds:35,setupSeconds:405,
                    prescription:{role:'primary_strength',reps:[p.rows[0].reps,p.rows[0].reps],rir:2,restSeconds:240,
                        loadingMode:'external_load',progressionMethod:'percentage',
                        progressionSelection:{source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'},percentageProtocol:p}}]}]};
        })};
    plan.calendar=initializeCalendar(plan).calendar;return {revision:0,plans:[plan]};
}
const day=i=>i===1?'2026-12-01':'2026-12-08';
const op=(w,i,scheme)=>({operation:'configure_training_max',sourcePlanId:'p',targetPolicyVersion:'v1',
    expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,
    trainingMax:{identity,blockId:'b'+i,revision:'basis'+i,unit:'lb',asOf:Date.parse(day(i)+'T12:00Z'),
        ...(i===1?{action:'initialize',load:250}:{action:'advance',predecessorBlockId:'b1',inventory,increment:increment(scheme)})}});
async function bind(w,i,scheme){
    const r=await reviewPlanOperation(w,op(w,i,scheme));assert.equal(r.status,'operation_review',JSON.stringify(r));
    const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));return a.workspace;
}
function issue(w,i){
    const p=w.plans[0],today=day(i);
    return startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
        planId:p.id,sessionId:calendarToday(p,today).next.id,workoutId:'ramp-'+i,today,
        issuedAt:Date.parse(today+'T15:00Z'),equipment:[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory}]});
}
function finish(w,scheme,mode){
    function apply(type,extra={}){
        const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:day(1),
            event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    }
    for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:actual(scheme,{...row.target,position:row.position},mode)});
    apply('finish');return w;
}
test('actual Madcow and GVT renewal preserves prescription and history and refuses changed inventory',async()=>{
    const trace=[];
    for(const scheme of ['madcow','gvt']){
        const initial=await bind(setup(scheme),1,scheme),s=issue(initial,1);
        assert.equal(s.status,'training_ready',JSON.stringify(s));
        const strong=finish(s.workspace,scheme,'strong'),normal=finish(s.workspace,scheme,'normal'),
            failed=finish(s.workspace,scheme,'miss');
        const advanced=await bind(strong,2,scheme),held=await bind(normal,2,scheme);
        assert.equal(advanced.plans[0].trainingMaxBases[1].load,250+increment(scheme));
        assert.equal(held.plans[0].trainingMaxBases[1].load,250);
        const next=issue(advanced,2);assert.equal(next.status,'training_ready',JSON.stringify(next));
        const loads=next.workspace.activeWorkout.rows.map(r=>r.target.load);
        assert.deepEqual(loads,scheme==='madcow'?[125,155,190,220,255]:Array(10).fill(155));
        assert.deepEqual(advanced.plans[0].weeks,strong.plans[0].weeks);
        assert.deepEqual(advanced.coachingReceipts,strong.coachingReceipts);
        const eased=(await reviewPlanOperation(failed,op(failed,2,scheme))).proposal.transition.trainingMax;
        assert.deepEqual([eased.basis.load,eased.evidence.refused],[225,'RAMP_VOLUME_MINIMUM_REPS_REASSESSMENT_REQUIRED']);
        const changed=op(strong,2,scheme);changed.trainingMax.inventory={...inventory,increment:10};
        const carried=(await reviewPlanOperation(strong,changed)).proposal.transition.trainingMax;
        assert.deepEqual([carried.basis.load,carried.evidence.refused],[250,'RAMP_VOLUME_INVENTORY_CHANGED']);
        trace.push({scheme,basis:250+increment(scheme),next:loads});
    }
    console.log('RAMP_VOLUME_RENEWAL_JOURNEYS',JSON.stringify(trace));
});

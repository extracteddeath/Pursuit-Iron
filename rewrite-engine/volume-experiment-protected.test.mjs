// Register I19, case A051: a one-set volume trial whose follow-up costs a
// protected lift its target is a tradeoff for the athlete to weigh, never a
// plain result. A protected lift that keeps its target leaves the ordinary
// outcome unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {reviewPlanOperation} from './plan-operations.mjs';
import {reviewVolumeExperimentOutcome,reviewVolumeExperimentReversal} from './observed-volume.mjs';
import {calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {exercises,construction,accept,createVolumeFixtureBaseline} from './volume-experiment-pilot.mjs';

const req=(w,extra={})=>({operation:'advance_continuous',expectedWorkspaceRevision:w.revision,
    sourcePlanId:'p1',expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',
    predecessorWeekId:w.plans[0].weeks.at(-1).id,coachAction:'review_maintain_structure',asOf:3000,...extra});
// Complete the next session, repeating the baseline's sets; `short` takes reps
// off every set of one slot.
async function complete(workspace,today,workoutId,baseline,short=null){
    let w=workspace;
    const p=w.plans.find(p=>p.id==='p1'),session=calendarToday(p,today).next;
    const apply=next=>{assert.equal(next.status,'training_ready',JSON.stringify(next).slice(0,400));w=next.workspace;};
    apply(startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
        planId:p.id,sessionId:session.id,workoutId,today,issuedAt:Date.parse(today+'T15:00Z'),
        equipment:exercises.map(e=>({slotId:'upper:'+e,gymId:'g',equipmentInstanceId:e,attachmentId:'none',
            inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5},calibrationLoad:50}))}));
    const event=(type,extra={})=>{const a=w.activeWorkout;
        apply(applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{
            id:workoutId+'-e'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}}));};
    for(const row of w.activeWorkout.rows){
        const prior=baseline.coachingReceipts.findLast(x=>x.identity.slotId===row.identity.slotId);
        const actual=prior.sets[Math.min(row.position??1,prior.sets.length)-1];
        event('complete',{rowId:row.id,actual:{load:actual.load,reps:actual.reps-(row.identity.slotId===short?3:0),rir:actual.rir,unit:'lb'}});
    }
    event('finish');return w;
}
async function trial(short){
    const {workspace:w}=await createVolumeFixtureBaseline();
    const next=construction('experiment-next',1);next.input.phases[0].visits[0].maximumSets=5;
    const r=await reviewPlanOperation(w,req(w,{asOf:Date.parse('2026-12-25T12:00Z'),construction:next,
        volumeExperiment:{target:'direct.biceps',selectedSlotId:'upper:db_curl',
            feedback:{target:'direct.biceps',weekId:w.plans[0].weeks.at(-1).id,recovery:'adequate',
                discomfort:'none',availableTime:true,wantsDoseExperiment:true}}}));
    assert.equal(r.status,'operation_review',JSON.stringify(r).slice(0,400));
    let x=(await accept(w,r)).workspace,asOf;
    for(let j=0;j<4;j++){
        const today=new Date(Date.parse('2026-12-29T00:00Z')+j*7*86400000).toISOString().slice(0,10);
        x=await complete(x,today,'followup-'+j,w,j===2?short:null);asOf=Date.parse(today+'T23:00Z');
        if(j<3){
            const c=construction('followup-block-'+j,1);c.input.phases[0].visits[0].maximumSets=5;
            const renewal=await reviewPlanOperation(x,req(x,{construction:c,asOf}));
            assert.equal(renewal.status,'operation_review',JSON.stringify(renewal).slice(0,400));
            x=(await accept(x,renewal)).workspace;
        }
    }
    return {x,asOf};
}
// The triceps lift stands in for a strength anchor: the outcome reads each
// window week's roles, so mark it protected in every week it was planned.
const asProtected=w=>{const y=structuredClone(w);
    for(const wk of y.plans[0].weeks)for(const s of wk.sessions)for(const e of s.exercises)
        if(e.slotId==='upper:overhead_cable_triceps')e.prescription.role='secondary_strength';
    return y;};

test('a trial that costs a protected lift its target is a tradeoff, and can be reversed',{timeout:600000},async()=>{
    const {x,asOf}=await trial('upper:overhead_cable_triceps');
    const args={planId:'p1',catalog:EXERCISES,asOf};
    // Unprotected, the miss on an unrelated isolation leaves the plain outcome.
    assert.equal(reviewVolumeExperimentOutcome({...args,workspace:x}).outcome,'no_sustained_matched_improvement');
    const p=asProtected(x),outcome=reviewVolumeExperimentOutcome({...args,workspace:p});
    assert.equal(outcome.outcome,'protected_lift_tradeoff',JSON.stringify(outcome).slice(0,600));
    assert.deepEqual(outcome.protectedMisses,[{slotId:'upper:overhead_cable_triceps',dayId:'upper',exerciseId:'overhead_cable_triceps',followupWeek:3}]);
    assert.equal(outcome.mayAutoApply,false);assert.equal(outcome.measuredCausality,false);
    const reversal=reviewVolumeExperimentReversal({...args,workspace:p,target:'direct.biceps',feedback:{target:'direct.biceps',
        weekId:p.plans[0].weeks.at(-1).id,reviewedExperimentWeekId:outcome.experimentWeekId,wantsDoseReversal:true}});
    assert.equal(reversal.status,'volume_experiment_review',JSON.stringify(reversal).slice(0,400));
    assert.deepEqual(reversal.candidates.map(c=>[c.before,c.after]),[[5,4]]);
});

test('a protected lift that keeps its target leaves the ordinary outcome',{timeout:600000},async()=>{
    const {x,asOf}=await trial(null);
    const outcome=reviewVolumeExperimentOutcome({planId:'p1',catalog:EXERCISES,asOf,workspace:asProtected(x)});
    assert.equal(outcome.outcome,'no_sustained_matched_improvement',JSON.stringify(outcome).slice(0,400));
    assert.equal(outcome.protectedMisses,undefined);
});

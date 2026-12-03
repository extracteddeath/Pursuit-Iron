import test from 'node:test';
import assert from 'node:assert/strict';
import {compileStrengthCurve} from './strength-intensity-curve.mjs';
import {validProgressionContext} from './phase-load-continuity.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {reviewProgression} from './double-progression.mjs';
const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
const contexts=[...Array.from({length:5},(_,i)=>({phase:'strength_accumulation',week:i+1,weeks:5,blockId:'s'})),
    ...Array.from({length:3},(_,i)=>({phase:'peak',week:i+1,weeks:3,blockId:'p'}))].map(c=>{
        const straightCurve=compileStrengthCurve(c);
        return {phase:c.phase,sets:c.phase==='peak'?2:3,reps:[straightCurve.topReps,straightCurve.topReps],
            rir:straightCurve.topRir,method:'double',straightCurve};
    });
function simulate(performance){
    const plan={id:'plan',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},
        weeks:contexts.map((c,i)=>({id:'week-'+i,absoluteWeek:i+1,weekInBlock:c.straightCurve.week,
            blockId:c.straightCurve.blockId,phase:c.phase,status:'planned',protectedSlotIds:[],
            sessions:[{dayId:'upper',exercises:[{slotId:identity.slotId,exerciseId:identity.exerciseId,
                sets:c.sets,activeSeconds:35,setupSeconds:405,prescription:{role:'primary_strength',
                    reps:c.reps,rir:c.rir,restSeconds:240,progressionMethod:c.method,straightCurve:c.straightCurve}}]}]}))};
    plan.calendar=initializeCalendar(plan).calendar;
    let w={revision:0,plans:[plan]};const trace=[];
    for(const [i,c] of contexts.entries()){
        const p=w.plans[0],today='2026-12-'+String(i*3+1).padStart(2,'0');
        const b={slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory};
        if(i===0)b.calibrationLoad=225;
        const start=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:calendarToday(p,today).next.id,workoutId:'curve-'+i,today,issuedAt:1000+i*100000,
            equipment:[b]});
        assert.equal(start.status,'training_ready',JSON.stringify(start));w=start.workspace;
        const top=w.activeWorkout.rows[0].target,actual=performance(top,i);
        trace.push({week:i+1,load:top.load,reps:top.reps,rir:top.rir,actualRir:actual.rir,actualReps:actual.reps,
            demand:top.load*(30+top.reps+top.rir)/30,actualEstimate:top.load*(30+actual.reps+actual.rir)/30,
            reason:start.reviews[0].reason});
        const apply=(type,extra={})=>{
            const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
                event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,
                    at:s.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
        };
        for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{
            load:row.target.load,reps:actual.reps,rir:actual.rir,unit:'lb'}});
        apply('finish');
    }
    assert.equal(w.coachingReceipts.length,8);
    assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),plan.weeks.map(w=>w.sessions));
    for(let i=1;i<trace.length;i++)assert.ok(trace[i].demand<=trace[i-1].actualEstimate+.001,JSON.stringify(trace[i]));
    return trace;
}
test('ordinary straight-set intensity curve is bound to immutable rep, effort and block context',()=>{
    assert.ok(contexts.every(validProgressionContext));
    const corrupt=structuredClone(contexts[0]);corrupt.rir=0;
    assert.equal(validProgressionContext(corrupt),false);
    const taper=contexts.at(-1);
    const request={identity,prescription:taper,progressionContext:taper,inventory,asOf:1000,
        history:[],loadingMode:'external_load',calibrationLoad:225};
    assert.equal(reviewProgression(request).reason,'TAPER_REQUIRES_PRODUCTIVE_HISTORY');
});
test('straight-set curve responds to improvement, unchanged effort and fatigue without invented capacity',()=>{
    const stable=simulate(t=>({reps:t.reps,rir:t.rir}));
    const improving=simulate(t=>({reps:t.reps,rir:Math.min(4,t.rir+1)}));
    const fatigued=simulate((t,i)=>({reps:t.reps,rir:i===1?0:t.rir}));
    assert.ok(improving[6].load>stable[6].load);
    assert.ok(fatigued[2].load<fatigued[1].load);
    assert.ok(fatigued[6].load<stable[6].load);
    for(const trace of [stable,improving,fatigued]){
        assert.equal(trace[7].reason,'PEAK_TAPER_REDUCED_DEMAND');
        assert.ok(trace[7].load<trace[6].load);
    }
    console.log('STRAIGHT_CURVE_SCENARIOS',JSON.stringify({stable,improving,fatigued}));
});

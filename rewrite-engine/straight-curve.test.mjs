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
            reason:start.reviews[0].reason,strengthTrend:start.reviews[0].strengthTrend??null});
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

test('same lift on two weekly days retains distinct heavy/light performance streams and equipment loads',()=>{
    const plan={id:'exposures',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},
        weeks:[1,2].map(week=>({id:'week-'+week,absoluteWeek:week,weekInBlock:week,
            blockId:'s',phase:'strength_accumulation',status:'planned',protectedSlotIds:[],
            sessions:['heavy','light'].map(exposure=>{
                const curve=compileStrengthCurve({phase:'strength_accumulation',week,weeks:2,blockId:'s',exposure});
                return {dayId:exposure,exercises:[{slotId:exposure+':bench',exerciseId:'barbell_bench',
                    sets:3,activeSeconds:35,setupSeconds:405,prescription:{
                        role:exposure==='heavy'?'primary_strength':'secondary_strength',
                        reps:[curve.topReps,curve.topReps],rir:curve.topRir,restSeconds:240,
                        progressionMethod:'double',straightCurve:curve}}]};
            })}))};
    plan.calendar=initializeCalendar(plan).calendar;
    let w={revision:0,plans:[plan]},trace=[];
    for(let i=0;i<4;i++){
        const p=w.plans[0],today='2026-12-'+String(1+i*3).padStart(2,'0'),next=calendarToday(p,today).next;
        const slotId=next.dayId+':bench',equipment={slotId,gymId:'g',equipmentInstanceId:'bar',
            attachmentId:'none',inventory};
        if(i<2)equipment.calibrationLoad=i===0?225:195;
        const start=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:next.id,workoutId:'exposure-'+i,today,issuedAt:1000+i*100000,equipment:[equipment]});
        assert.equal(start.status,'training_ready',JSON.stringify(start));w=start.workspace;
        trace.push({day:next.dayId,weight:w.activeWorkout.rows[0].target.load,
            reps:w.activeWorkout.rows[0].target.reps,reference:start.reviews[0].referenceId});
        if(i>=2)assert.equal(start.reviews[0].referenceId,w.coachingReceipts[i-2].receiptId);
        const apply=(type,extra={})=>{
            const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
                event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,
                    at:s.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
        };
        for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{
            load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
        apply('finish');
    }
    assert.deepEqual(trace.map(x=>[x.day,x.weight,x.reps]),[['heavy',225,5],['light',195,7],['heavy',245,3],['light',210,5]]);
    assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),plan.weeks.map(w=>w.sessions));
    console.log('WEEKLY_EXPOSURE_ISSUANCE',JSON.stringify(trace));
});

test('a single favorable logged workout is moderated by actual preceding workout evidence at issuance',()=>{
    // Week 3 is a one-off good day (two more reps at RIR 4). Week 4 (the same
    // 4 reps at RIR 2 under the Dec 25 2026 curve) is issued against the
    // three-workout trend: never above 3% over the median estimate, never
    // below the latest load.
    const trace=simulate((t,i)=>({reps:t.reps+(i===2?2:0),rir:i===2?4:t.rir}));
    const next=trace[3],trend=next.strengthTrend;
    assert.equal(trend.sampleCount,3);
    assert.ok(trend.latestEstimated1RM>trend.medianEstimated1RM);
    const cap=Math.floor(trend.medianEstimated1RM*1.03*30/(30+next.reps+next.rir));
    assert.ok(next.load<=Math.max(trace[2].load,cap),JSON.stringify(next));
    assert.ok(next.load>=trace[2].load);
    assert.ok(next.demand<=next.actualEstimate+.001);
    console.log('ACTUAL_STRENGTH_TREND_OUTLIER',JSON.stringify({previous:trace[2],next}));
});

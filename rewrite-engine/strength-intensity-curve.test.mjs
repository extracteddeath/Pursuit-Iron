import test from 'node:test';
import assert from 'node:assert/strict';
import {compileStrengthCurve} from './strength-intensity-curve.mjs';
import {compileTopBackoff,validStrengthScheme} from './strength-scheme.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
const make=(phase,week,weeks,blockId,sets=3)=>compileTopBackoff({
    phase,week,weeks,blockId,sets,role:'primary_strength',experience:'advanced',rir:2});
test('weekly strength and peak curves prescribe explicit rep/effort targets without extra working sets',()=>{
    const strength=Array.from({length:5},(_,i)=>make('strength_accumulation',i+1,5,'s'));
    const peak=Array.from({length:3},(_,i)=>make('peak',i+1,3,'p',2));
    assert.deepEqual(strength.map(s=>s.curve.topReps),[5,5,4,4,3]);
    assert.deepEqual(peak.map(s=>s.curve.topReps),[2,1,1]);
    assert.deepEqual(peak.map(s=>s.curve.topRir),[2,2,4]);
    assert.equal(peak[2].curve.stage,'taper');
    assert.ok([...strength,...peak].every(validStrengthScheme));
    assert.equal(strength[0].rows.length,3);
    const invalid=structuredClone(peak[1]);invalid.curve.topRir=0;
    assert.equal(validStrengthScheme(invalid),false);
    assert.equal(compileStrengthCurve({phase:'peak',week:4,weeks:3,blockId:'p'}),null);
});
test('actual eight-week issued journey intensifies then tapers with exact-target simulated performance and fixed roster',()=>{
    const schemes=[...Array.from({length:5},(_,i)=>make('strength_accumulation',i+1,5,'s')),
        ...Array.from({length:3},(_,i)=>make('peak',i+1,3,'p',2))];
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},
        weeks:schemes.map((s,i)=>({id:'p:week:'+(i+1),absoluteWeek:i+1,weekInBlock:s.curve.week,
            blockId:s.curve.blockId,phase:s.phase,status:'planned',protectedSlotIds:[],
            sessions:[{dayId:'upper',exercises:[{slotId:identity.slotId,exerciseId:identity.exerciseId,
                sets:s.sets,activeSeconds:35,setupSeconds:405,prescription:{role:'primary_strength',
                    reps:[1,6],rir:2,restSeconds:240,progressionMethod:'double',strengthScheme:s}}]}]}))};
    plan.calendar=initializeCalendar(plan).calendar;
    let w={revision:0,plans:[plan]};const trace=[];
    for(const [i,scheme] of schemes.entries()){
        const p=w.plans[0],today='2026-12-'+String(i*3+1).padStart(2,'0');
        const equipment={slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory};
        if(i===0)equipment.strengthBasis={identity,unit:'lb',load:225,approved:true,referenceReceiptId:null};
        const start=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:calendarToday(p,today).next.id,workoutId:'curve-'+i,today,
            issuedAt:1000+i*100000,equipment:[equipment]});
        assert.equal(start.status,'training_ready',JSON.stringify(start));
        w=start.workspace;
        const top=w.activeWorkout.rows[0].target;
        trace.push({week:i+1,phase:scheme.phase,sets:scheme.sets,load:top.load,reps:top.reps,rir:top.rir,
            demand:top.load*(30+top.reps+top.rir)/30,reason:start.reviews[0].reason});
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
    assert.ok(trace[4].load>trace[0].load);
    assert.ok(trace[6].load>trace[4].load);
    assert.ok(trace[7].load<trace[6].load);
    assert.equal(trace[7].reason,'PEAK_TAPER_REDUCED_DEMAND');
    for(let i=1;i<trace.length;i++)assert.ok(trace[i].demand<=trace[i-1].demand+.001);
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),plan.weeks.map(x=>x.sessions));
    assert.equal(w.coachingReceipts.length,8);
    console.log('STRENGTH_CURVE_JOURNEY',JSON.stringify(trace));
});

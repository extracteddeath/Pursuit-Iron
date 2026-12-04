import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePercentagePrescription,reviewProtocolLoads} from './percentage-prescription.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {restoreWorkout} from './session-runtime.mjs';
const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
const basis={approved:true,planId:'p',blockId:'s',kind:'training_max',identity,revision:'tm1',approvedAt:1,load:250,unit:'lb'};
const protocol=(week,scheme='531',tier='t1')=>compilePercentagePrescription({scheme,tier,blockId:'s',week,weeks:4,phase:'strength_accumulation'});
test('percentage main wave and supplemental table preserve authored rows and a fixed approved basis',()=>{
    const rows=[1,2,3,4].map(week=>reviewProtocolLoads({protocol:protocol(week),basis,identity,planId:'p',inventory,asOf:2000}));
    assert.deepEqual(rows.map(r=>r.targets.map(t=>t.load)),[[160,185,210],[175,200,225],[185,210,235],[100,125,150]]);
    assert.deepEqual(rows.map(r=>r.targets.map(t=>t.reps)),[[5,5,5],[3,3,3],[5,3,1],[5,5,5]]);
    assert.deepEqual(rows.map(r=>r.targets.map(t=>t.amrap)),[[false,false,true],[false,false,true],[false,false,true],[false,false,false]]);
    assert.ok(protocol(3,'531beg').rows.every(t=>t.reps===5&&!t.amrap));
    assert.deepEqual(protocol(2,'531beg','t2').rows.map(t=>t.permille),Array(5).fill(700));
    assert.equal(protocol(2,'531','t2'),null);
    assert.equal(reviewProtocolLoads({protocol:protocol(1),basis:{...basis,blockId:'other'},identity,planId:'p',inventory,asOf:2000}).reason,'EXACT_APPROVED_TRAINING_MAX_REQUIRED');
});
test('real four-week issuance and completion preserve percentage rows, basis and original plan',()=>{
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},
        weeks:[1,2,3,4].map(week=>({id:'p:week:'+week,absoluteWeek:week,weekInBlock:week,blockId:'s',
            phase:'strength_accumulation',status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                slotId:identity.slotId,exerciseId:identity.exerciseId,sets:3,activeSeconds:35,setupSeconds:405,
                prescription:{role:'primary_strength',reps:[1,5],rir:2,restSeconds:240,loadingMode:'external_load',
                    progressionMethod:'percentage',progressionSelection:{source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'},
                    percentageProtocol:protocol(week)}}]}]}))};
    plan.calendar=initializeCalendar(plan).calendar;
    let w={revision:0,plans:[plan]},trace=[];
    for(let i=0;i<4;i++){
        const p=w.plans[0],today='2026-12-'+String(1+i*7).padStart(2,'0');
        const req={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:'p',
            sessionId:calendarToday(p,today).next.id,workoutId:'pct-'+i,today,issuedAt:Date.parse(today+'T15:00:00Z'),
            equipment:[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory,percentageBasis:basis}]};
        if(i===1){
            const changed=structuredClone(req);changed.equipment[0].percentageBasis.load=255;
            assert.equal(startScheduledWorkout(w,changed).detail.reviewed.reason,'PERCENTAGE_BASIS_OR_HISTORY_CHANGED');
        }
        const s=startScheduledWorkout(w,req);assert.equal(s.status,'training_ready',JSON.stringify(s));w=s.workspace;
        trace.push(w.activeWorkout.rows.map(r=>r.target.load));
        const tamper=structuredClone(w.activeWorkout);tamper.issuance.exercises[0].targets[0].load=400;
        assert.equal(restoreWorkout(tamper).reason,'INVALID_PERCENTAGE_ISSUANCE');
        const apply=(type,extra={})=>{
            const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
                event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
        };
        for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
        apply('finish');
    }
    assert.deepEqual(trace,[[160,185,210],[175,200,225],[185,210,235],[100,125,150]]);
    assert.ok(w.coachingReceipts.every(r=>r.percentageBasis.load===250&&r.sets.every(s=>s.nonComparable)));
    assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),plan.weeks.map(w=>w.sessions));
    assert.equal(w.coachingReceipts.length,4);
    console.log('PERCENTAGE_WAVE_JOURNEY',JSON.stringify(trace));
});

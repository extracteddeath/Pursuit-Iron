import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewSharedStrength,constrainSharedStrength} from './shared-strength.mjs';
import {resolveLoadInventory} from './load-inventory.mjs';
import {compileStrengthCurve} from './strength-intensity-curve.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
const inventorySpec={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
const stock=resolveLoadInventory(inventorySpec);
const identity={exerciseId:'barbell_bench',slotId:'heavy:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const catalog=[{id:'barbell_bench',liftSpecificity:{bench_press:1}},
    {id:'incline_db_press',liftSpecificity:{bench_press:.7}}];
const day=86400000,asOf=50*day;
const ctx={phase:'strength_accumulation',method:'double',sets:3,reps:[3,8],rir:2};
function receipt(i,slot,load,reps,rir,extra={}){
    return {identity:{...identity,slotId:slot},unit:'lb',receiptId:'r'+i,workoutId:'w'+i,
        verified:true,completed:true,completedAt:(40+i)*day,progressionContext:ctx,plannedWorkingSets:3,
        sets:[1,2,3].map(position=>({position,status:'performed',load,reps,rir})),...extra};
}
const own=receipt(1,'heavy:bench',225,5,3),moderate=receipt(2,'moderate:bench',195,6,4),
    light=receipt(3,'light:bench',190,7,4);
const related=receipt(4,'incline:press',90,6,3,{identity:{...identity,exerciseId:'incline_db_press',slotId:'incline:press',equipmentInstanceId:'db'}});
const history=[own,moderate,light,related];
const assess=(h=history)=>reviewSharedStrength({identity,unit:'lb',history:h,asOf,catalog});
const proposal=load=>({status:'progression_review',reason:'PHASE_INTENSITY_INCREASE',referenceId:'r1',
    targets:[1,2,3].map(position=>({position,load,reps:3,rir:2,unit:'lb'}))});
test('same lift peer capacity can limit an earned increase but variant weights never transfer',()=>{
    const e=assess();
    assert.equal(e.status,'shared_strength_ready');assert.equal(e.sampleCount,2);
    assert.equal(e.peerNumerator,19000*41);assert.equal(e.ownEstimate,285);
    assert.equal(e.variants[0].exerciseId,'incline_db_press');assert.equal(e.variants[0].transferAllowed,false);
    const r=constrainSharedStrength(proposal(240),e,stock,own);
    assert.equal(r.reason,'SHARED_STRENGTH_LIMITED_INCREASE');
    assert.deepEqual(r.targets.map(t=>t.load),[230,230,230]);
    assert.equal(constrainSharedStrength(proposal(210),e,stock,own).targets[0].load,210);
    assert.equal(constrainSharedStrength(proposal(225),e,stock,own).targets[0].load,225);
    assert.equal(constrainSharedStrength(proposal(240),e,stock,null).targets[0].load,240);
    assert.equal(assess([own,related]).peerNumerator,null);
});
test('temporary, incomplete, stale, alternate-equipment and same-workout peers cannot corroborate capacity',()=>{
    const temporary=receipt(5,'light:bench',170,7,4,{temporarySession:true});
    const e=assess([...history,temporary]);
    assert.equal(e.sampleCount,1);assert.equal(e.peerNumerator,null);
    assert.deepEqual(e.excludedReceiptIds,['r5']);
    const skipped=structuredClone(light);skipped.sets[1].status='skipped';
    assert.equal(assess([own,moderate,skipped]).peerNumerator,null);
    const other={...light,identity:{...light.identity,equipmentInstanceId:'bar-b'}};
    assert.equal(assess([own,moderate,other]).peerNumerator,null);
    assert.equal(assess([own,moderate,{...light,workoutId:moderate.workoutId}]).peerNumerator,null);
    assert.equal(assess([own,moderate,{...light,completedAt:day}]).peerNumerator,null);
    assert.equal(assess([...history,light]).status,'shared_strength_unresolved');
});
test('actual separate heavy, moderate and light sessions provide optional guard without changing slots or sets',()=>{
    const exposures=['heavy','moderate','light'];
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false,sharedStrengthMode:'guard'},
        weeks:[1,2].map(week=>({id:'week-'+week,absoluteWeek:week,weekInBlock:week,blockId:'s',
            phase:'strength_accumulation',status:'planned',protectedSlotIds:[],
            sessions:exposures.map(exposure=>{
                const c=compileStrengthCurve({phase:'strength_accumulation',week,weeks:2,blockId:'s',exposure});
                return {dayId:exposure,exercises:[{slotId:exposure+':bench',exerciseId:'barbell_bench',sets:3,
                    activeSeconds:35,setupSeconds:405,prescription:{role:exposure==='heavy'?'primary_strength':'secondary_strength',
                        reps:[c.topReps,c.topReps],rir:c.topRir,restSeconds:240,progressionMethod:'double',straightCurve:c}}]};
            })}))};
    plan.calendar=initializeCalendar(plan).calendar;
    let w={revision:0,plans:[plan]};
    function request(i){
        const p=w.plans[0],today='2026-12-'+String(i*3+1).padStart(2,'0'),next=calendarToday(p,today).next;
        return {expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
            sessionId:next.id,workoutId:'shared-'+i,today,issuedAt:Date.parse(today+'T15:00:00Z'),
            sharedStrength:{catalog},equipment:[{slotId:next.dayId+':bench',gymId:'g',equipmentInstanceId:'bar',
                attachmentId:'none',inventory:inventorySpec,...(i<3?{calibrationLoad:[225,195,190][i]}:{})}]};
    }
    for(let i=0;i<3;i++){
        const req=request(i),start=startScheduledWorkout(w,req);
        assert.equal(start.status,'training_ready',JSON.stringify(start));w=start.workspace;
        const apply=(type,extra={})=>{
            const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:req.today,
                event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
        };
        for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{load:row.target.load,
            reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
        apply('finish');
    }
    const req=request(3),advisory=structuredClone(w);advisory.plans[0].preferences.sharedStrengthMode='advisory';
    const original=startScheduledWorkout(advisory,req),limited=startScheduledWorkout(w,req);
    assert.equal(original.status,'training_ready',JSON.stringify(original));
    assert.equal(limited.status,'training_ready',JSON.stringify(limited));
    assert.equal(original.workspace.activeWorkout.rows[0].target.load,240);
    assert.equal(limited.workspace.activeWorkout.rows[0].target.load,230);
    assert.equal(limited.reviews[0].reason,'SHARED_STRENGTH_LIMITED_INCREASE');
    assert.equal(limited.reviews[0].referenceId,w.coachingReceipts[0].receiptId);
    assert.deepEqual(limited.workspace.plans[0].weeks.map(w=>w.sessions),plan.weeks.map(w=>w.sessions));
    assert.equal(limited.workspace.activeWorkout.rows.length,3);
    console.log('SHARED_STRENGTH_JOURNEY',JSON.stringify({original:240,guarded:230,own:225,peers:limited.reviews[0].sharedStrength}));
});

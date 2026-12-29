import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {restoreWorkout} from './session-runtime.mjs';
import {continuousPreset} from './continuous-policy.mjs';
import {reviewPlanOperation} from './plan-operations.mjs';
import {applyInjuryEvent} from './injury-journal.mjs';
import {INJURY_REGIONS} from './injury-journal.mjs';
import {compileInjuryCatalogProjection,injuryAmplifierHold} from './injury-parts.mjs';
import {methodTip} from './logger-tip.mjs';
import {preferences,construction,accept} from './volume-experiment-pilot.mjs';

// Haiden, Dec 29: a lift with an active injury skips its planned drop set, myo-reps,
// rest-pause or lengthened partials. Straight sets stay; the extension returns once the
// report is resolved; the logger says why in a few words.
test('a planned extension is skipped while the lift\'s area has an active injury, and returns once it is resolved',async()=>{
    const initial=construction(),empty={revision:0,plans:[]};
    Object.assign(initial.input.phases[0].visits[1],{techniqueType:'lengthened_partials',
        techniquePhase:'hypertrophy_accumulation',techniqueExperience:'advanced',techniqueSource:'automatic'});
    const made=await reviewPlanOperation(empty,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:continuousPreset('auto_coach').configuration,
        construction:initial,calendar:{}});
    assert.equal(made.status,'operation_review',JSON.stringify(made));
    let w=(await accept(empty,made)).workspace;
    const p0=w.plans[0],planned=p0.weeks[0].sessions[0].exercises.find(e=>e.prescription.advancedTechnique);
    assert.ok(planned,'a lift with a planned extension');
    const parts=compileInjuryCatalogProjection().exerciseParts[planned.exerciseId];
    const region=Object.entries(INJURY_REGIONS).find(([,ps])=>ps.some(x=>parts.includes(x)))[0];
    const report={region,side:'left',level:'twinge',impact:'monitor',note:'Athlete report'};
    w=(await applyInjuryEvent(w,{expectedWorkspaceRevision:w.revision,event:{id:'hurt-1',injuryId:'inj',previousEventId:null,at:1000,report,action:'report'}})).workspace;
    const start=(today,id)=>{
        const p=w.plans[0],entry=calendarToday(p,today).next,session=p.weeks.find(x=>x.id===entry.weekId).sessions[0];
        const r=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:entry.id,workoutId:id,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:session.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5},calibrationLoad:50}))});
        assert.equal(r.status,'training_ready',JSON.stringify(r).slice(0,600));return r.workspace;
    };
    w=start('2026-12-01','hurt-w1');
    const held=w.activeWorkout.issuance.exercises.find(e=>e.identity.slotId===planned.slotId);
    assert.equal(held.technique,undefined);
    assert.deepEqual(held.injuryAmplifierHold,{policyVersion:'injury-amplifier-hold-v1',type:'lengthened_partials',injuryEventIds:['hurt-1']});
    // Straight sets stay as planned, and the workout replays.
    assert.equal(held.targets.filter(t=>t.kind==='working').length,planned.sets);
    assert.equal(restoreWorkout(w.activeWorkout).status,'session_ready');
    // Every other lift is untouched; a lift outside the area keeps nothing new.
    assert.ok(w.activeWorkout.issuance.exercises.filter(e=>e.identity.slotId!==planned.slotId).every(e=>!e.injuryAmplifierHold));
    // The logger's tip says why, in both apps.
    assert.match(methodTip({method:'double',range:[8,12],target:{load:50,reps:8,rir:2},held:'lengthened_partials'}).d,
        /No lengthened partials today: your injury journal lists this area\. You can still add one\.$/);
    // Finish it, resolve the report: the next workout has its extension back.
    const apply=(type,extra={})=>{const a=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:'2026-12-01',
        event:{id:'e'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
        assert.equal(r.status,'training_ready',JSON.stringify(r).slice(0,400));w=r.workspace;};
    while(w.activeWorkout.rows.some(r=>r.status==='pending'&&r.kind!=='extension')){
        const row=w.activeWorkout.rows.find(r=>r.status==='pending');
        apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
    }
    apply('finish');
    w=(await applyInjuryEvent(w,{expectedWorkspaceRevision:w.revision,event:{id:'hurt-2',injuryId:'inj',previousEventId:'hurt-1',at:Date.parse('2026-12-02T12:00Z'),report:null,action:'resolve'}})).workspace;
    assert.equal(injuryAmplifierHold(w,planned.exerciseId,'lengthened_partials'),null);
    w=start('2026-12-08','hurt-w2');
    const back=w.activeWorkout.issuance.exercises.find(e=>e.identity.slotId===planned.slotId);
    assert.equal(back.injuryAmplifierHold,undefined);
    assert.equal(back.technique?.protocol?.type,'lengthened_partials');
});

// Dev-only CLI: create a new synthetic fixture file, never write to app storage.
import {writeFile} from 'node:fs/promises';
import {runAdvancedCustomJourney,ADVANCED_CUSTOM_SCENARIOS} from './advanced-custom.mjs';
import {runTerminalPeakJourney} from './terminal-peak.mjs';
import {runStandaloneRemovalJourney,REMOVAL_SCENARIOS} from './standalone-removal.mjs';
import {pathToFileURL} from 'node:url';
import {runInjuryReturnJourney} from './injury-return.mjs';
import {runAutomaticMinorCoachJourney} from './automatic-minor.mjs';
import {runStaleTrainingMaxJourney} from './stale-training-max.mjs';
import {createHighVolumeOrdinaryPlan,completeHighVolumeOrdinaryWorkout} from '../high-volume-ordinary-fixture.mjs';
import {fixtureSnapshot} from './fixture-support.mjs';
import assert from 'node:assert/strict';
import {highVolumeOrdinaryConstruction} from '../high-volume-ordinary-fixture.mjs';
import {reviewPlanOperation,applyPlanOperation,fingerprint} from '../plan-operations.mjs';
import {calendarToday} from '../training-calendar.mjs';
import {reviewGymBinding} from '../gym-registry.mjs';
import {createBrowserTrainingController} from '../browser-training-controller.mjs';
import {createTrainingScreenSession} from '../browser-training-screen.mjs';

async function readinessBoundary(stage){
    if(stage!=='completed_boundary')throw Error('Unknown readiness fixture stage');
    let w=await createHighVolumeOrdinaryPlan({revision:0,plans:[]},async()=>{});
    for(let i=0;i<10;i++)w=await completeHighVolumeOrdinaryWorkout(w,i,async()=>{});
    assert.ok(w.plans[0].weeks.every(x=>x.status==='completed'));
    return fixtureSnapshot({workspace:w,today:'2026-12-14',scenario:'readiness',stage,serial:10,gymId:'g',
        variantPrefix:'',equipment:['barbell','rack','bench','dumbbell','cable','machine','leg_press'],
        inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5}});
}


// A genuine reviewed plan, registered physical stock and two actual logged
// hard misses. Never inject advice, targets, timers or artificial receipts.
async function liveAdviceProposal(stage){
    if(stage!=='proposal')throw Error('Unknown live advice fixture stage');
    const today='2026-12-14',initial={revision:0,plans:[]};
    const {prefs,input}=highVolumeOrdinaryConstruction();
    const preferences={...prefs,liveAdjustmentEnabled:true,adaptiveRestEnabled:true,includeWarmups:false};
    const review=await reviewPlanOperation(initial,{operation:'create_program',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'live-advice',preferences,
        construction:{kind:'explicit',preferences,input},calendar:{},recordConstructionRecipe:true});
    assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,2000));
    const created=await applyPlanOperation(initial,review,{accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(created.status,'operation_applied_for_persistence',JSON.stringify(created).slice(0,2000));
    const fixture=await fixtureSnapshot({workspace:created.workspace,today,scenario:'live_advice',stage,serial:0,
        gymId:'g',variantPrefix:'',equipment:input.equipment,inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5}});
    let w=fixture.workspace,elapsedMs=0,serial=0;
    const clock=()=>({...fixture.clock,wallMs:fixture.clock.wallMs+elapsedMs,elapsedMs});
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const controller=createBrowserTrainingController(store);
    const screen=createTrainingScreenSession(controller,{today:()=>today,clock,newId:()=> 'fixture-advice-'+(++serial)});
    const plan=w.plans[0],next=calendarToday(plan,today).next;
    const session=plan.weeks.find(x=>x.id===next.weekId).sessions.find(x=>x.dayId===next.dayId);
    const equipment=session.exercises.map(e=>{
        const binding=reviewGymBinding(w,{slotId:e.slotId,exerciseId:e.exerciseId});
        assert.equal(binding.status,'gym_binding_ready',JSON.stringify(binding));
        return {...binding.binding,calibrationLoad:100};
    });
    const started=await controller.start({expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,
        planId:plan.id,sessionId:next.id,workoutId:'fixture-live-advice-workout',today,
        issuedAt:clock().wallMs,clockSample:clock(),equipment});
    assert.equal(started.status,'training_ready',JSON.stringify(started).slice(0,2500));
    const eligible=w.activeWorkout.issuance.exercises.find(e=>e.livePolicy?.enabled===true&&e.livePolicy?.adaptiveRest===true&&
        w.activeWorkout.rows.filter(r=>r.identity.slotId===e.identity.slotId&&r.kind==='working').length>=3);
    assert.ok(eligible,'actual issued eligible positive-load slot required');
    const slotId=eligible.identity.slotId;
    await screen.read();
    let misses=0;
    for(const row of [...w.activeWorkout.rows]){
        const miss=row.kind==='working'&&row.identity.slotId===slotId;
        elapsedMs+=1000;
        const result=await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,
            type:'complete',rowId:row.id,actual:{load:row.target.load,unit:row.target.unit,
                reps:miss?Math.max(1,eligible.livePolicy.reps[0]-2):row.target.reps,
                rir:miss?0:row.target.rir,rirSource:'reported'}});
        assert.equal(result.status,'training_ready',JSON.stringify(result).slice(0,2000));
        if(miss&&++misses===2)break;
    }
    assert.equal(misses,2);
    const before=await fingerprint(w),advice=await screen.reviewWorkoutAdvice({workspaceRevision:w.revision,
        workoutRevision:w.activeWorkout.revision,slotId});
    assert.equal(advice.status,'workout_advice_ready',JSON.stringify(advice).slice(0,2000));
    assert.equal(advice.live.status,'live_review',JSON.stringify(advice.live));
    assert.equal(advice.rest.status,'rest_review',JSON.stringify(advice.rest));
    assert.ok(advice.live.advice.to.load<advice.live.advice.from.load);
    assert.equal(await fingerprint(w),before);
    return {...fixture,clock:clock(),workspace:structuredClone(w),workspaceFingerprint:before,adviceSlotId:slotId,
        nextIdPrefix:'fixture-live-advice-mounted-'};
}


// The event UI must see the genuine productive peak and unfinished taper,
// not a fabricated block or a calendar edited behind the engine's back.
async function peakEventFixture(stage){
    if(!['choices_available','date_conflict'].includes(stage))throw Error('Unknown peak event fixture stage');
    const fixture=await runTerminalPeakJourney({stopAt:'taper_pending'});
    let w=fixture.workspace,serial=0;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{
        today:()=>fixture.today,clock:()=>fixture.clock,newId:()=> 'peak-event-export-'+(++serial)});
    const original=structuredClone(w),mounted=await screen.read();
    assert.equal(mounted.status,'training_screen_ready');
    assert.equal(w.finishedWorkouts.length,20);
    const choices=mounted.view.peakEventChoices;
    const choice=choices.find(x=>x.blockId===w.plans[0].weeks.at(-1).blockId);
    assert.ok(choice?.exerciseIds.includes('barbell_bench'),JSON.stringify(choices));
    assert.deepEqual(w,original);
    const request={action:'set',blockId:choice.blockId,date:fixture.today,
        kind:'strength_test',exerciseIds:['barbell_bench'],minimumRestDays:2};
    const forecast=w.plans[0].calendar.entries.filter(e=>e.status==='planned').map((e,i)=>({
        sessionId:e.id,date:new Date(Date.parse(fixture.today+'T00:00Z')+i*86400000).toISOString().slice(0,10)}));
    if(stage==='date_conflict'){
        const review=await screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'peak_event',peakEvent:request});
        assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,2000));
        assert.deepEqual(w,original);
        const committed=await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint});
        assert.equal(committed.status,'transaction_committed',JSON.stringify(committed).slice(0,2000));
        assert.deepEqual(w.plans[0].weeks,original.plans[0].weeks);
        assert.deepEqual(w.plans[0].calendar,original.plans[0].calendar);
        assert.deepEqual(w.finishedWorkouts,original.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts,original.coachingReceipts);
        const assessment=await screen.readPeakForecast({workspaceRevision:w.revision,forecast});
        assert.equal(assessment.status,'peak_event_review',JSON.stringify(assessment));
        assert.equal(assessment.state,'review_required');
        assert.ok(assessment.conflicts.some(c=>c.kind==='TRAINING_INSIDE_REST_WINDOW'));
        assert.equal(assessment.testAutomaticallyAuthorized,false);
    }
    return {...fixture,scenario:'peak_event',stage,nextIdPrefix:'fixture-peak-event-mounted-',
        workspace:structuredClone(w),workspaceFingerprint:await fingerprint(w),
        peakEventRequest:request,peakEventForecast:forecast};
}

export async function buildAcceptanceFixture(scenario,stage){
    if(typeof stage!=='string'||!stage)throw Error('A concrete fixture stage is required');
    const result=scenario==='peak_event'?await peakEventFixture(stage):
        scenario==='live_advice'?await liveAdviceProposal(stage):
        scenario==='automatic_minor'?await runAutomaticMinorCoachJourney({stopAt:stage}):
        scenario==='injury_return'?await runInjuryReturnJourney({stopAt:stage}):
        scenario==='stale_tm'?await runStaleTrainingMaxJourney({stopAt:stage}):
        scenario==='readiness'?await readinessBoundary(stage):
        scenario==='terminal_peak'?await runTerminalPeakJourney({stopAt:stage}):
        ADVANCED_CUSTOM_SCENARIOS.includes(scenario)?await runAdvancedCustomJourney(scenario,{stopAt:stage}):
        REMOVAL_SCENARIOS.includes(scenario)?await runStandaloneRemovalJourney(scenario.slice('removal_'.length),{stopAt:stage}):null;
    if(result?.synthetic!==true||result.stage!==stage||result.scenario!==scenario)
        throw Error('Fixture stage did not complete; no fixture exported');
    return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
    const [scenario,stage,path,...rest]=process.argv.slice(2);
    if(!scenario||!stage||!path||rest.length||!path.endsWith('.json'))throw Error('Usage: node rewrite-engine/test-fixtures/export-fixture.mjs SCENARIO STAGE NEW_FILE.json');
    const fixture=await buildAcceptanceFixture(scenario,stage);
    await writeFile(path,JSON.stringify(fixture,null,2)+'\n',{flag:'wx'});
    console.log('M3E_SYNTHETIC_FIXTURE_EXPORTED',JSON.stringify({scenario,stage,completedWorkouts:fixture.workspace.finishedWorkouts?.length??0,
        workspaceFingerprint:fixture.workspaceFingerprint,path}));
}

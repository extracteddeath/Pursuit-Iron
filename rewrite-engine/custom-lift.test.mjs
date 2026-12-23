// A custom lift made in the middle of a workout is set up on its base lift's
// equipment and offered as a lift to add today, through the same session calls
// the web logger makes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine,createMemoryWorkspaceStore} from './shared-host.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {createCustomLift} from './custom-lift.mjs';

const GYM={id:'home',label:'Home gym',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable','pullup_bar'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:75,increment:5},
    stations:[{id:'cables',label:'Functional trainer',kind:'cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','v_bar','lat_bar','d_handle']}]};
const CHOICES={name:'Custom',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:120,barbellCap:2,
    equipment:GYM.equipment,musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,
    includeWarmups:false,automaticPairing:'none',strengthStyle:'top_backoff',split:'upper_lower',count:4,
    phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[],excludedExerciseIds:[]};

test('a custom lift made mid-workout can be added to that workout',{timeout:300000},async()=>{
    const host=await createSharedEngine({today:'2026-12-14',newId:randomUUID});
    let raw=null;const ask=async(m,a)=>{const r=JSON.parse(await host.call(m,a===undefined?null:JSON.stringify(a)));if(r.saved)raw=r.saved;return r.result;};
    assert.equal((await ask('registerHostGym',GYM)).status,'gym_registered');
    assert.equal((await ask('createPlanFromChoices',CHOICES)).status,'transaction_committed');
    const store=await createMemoryWorkspaceStore(raw,()=>{});
    const session=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>'2026-12-14',
        clock:()=>({wallMs:Date.now(),timebaseId:'t',elapsedMs:Date.now()}),newId:randomUUID});
    let s=await session.read(),calibrations=[],start;
    for(let k=0;k<20;k++){
        start=await session.reviewStart({workspaceRevision:s.workspaceRevision,calibrations,maximumMinutes:null});
        if(start?.reason!=='LOAD_REVIEW_REQUIRED')break;
        calibrations.push({slotId:start.detail.slotId,load:50});
    }
    assert.equal(start.status,'workout_start_review',JSON.stringify(start).slice(0,300));
    assert.ok(['training_ready','training_screen_ready'].includes((await session.acceptStart({})).status));
    s=await session.read();
    const at=()=>({workspaceRevision:s.workspaceRevision,workoutRevision:s.view.activeWorkout.revision});
    const before=await session.readLiveAdditionOptions(at());
    assert.equal(before.status,'live_addition_options_ready',JSON.stringify(before).slice(0,300));
    const base=before.options.find(o=>!o.exerciseId.startsWith('custom:'));
    const made=await createCustomLift(session,{name:'My '+base.name.toLowerCase()+', paused',baseExerciseId:base.exerciseId,gymFilter:g=>g.id===base.gymId});
    assert.equal(made.status,'custom_lift_created',JSON.stringify(made));assert.equal(made.gyms,1);
    s=await session.read();assert.ok(s.view.activeWorkout,'the workout goes on');
    const after=await session.readLiveAdditionOptions(at());
    const mine=after.options.find(o=>o.exerciseId===made.exerciseId);
    assert.ok(mine,JSON.stringify(after.options.map(o=>o.exerciseId)));
    assert.deepEqual([mine.gymId,mine.equipmentInstanceId,mine.attachmentId],[base.gymId,base.equipmentInstanceId,base.attachmentId]);
    const choice={exerciseId:mine.exerciseId,gymId:mine.gymId,equipmentInstanceId:mine.equipmentInstanceId,attachmentId:mine.attachmentId,unit:mine.unit,
        load:mine.loads[2],sets:2,reps:mine.reps[0],rir:mine.rir,restSeconds:mine.restSeconds};
    const review=await session.reviewLiveExerciseAddition({...at(),choice});
    assert.equal(review.status,'live_exercise_addition_review',JSON.stringify(review).slice(0,300));
    assert.equal((await session.acceptLiveExerciseAddition({workspaceRevision:s.workspaceRevision,review,accepted:true})).status,'training_ready');
    s=await session.read();
    assert.ok(s.view.activeWorkout.rows.some(r=>r.identity.exerciseId===made.exerciseId));
});

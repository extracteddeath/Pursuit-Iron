// Start goes straight into the workout; when the engine needs one answer, that
// is the only thing asked (models/start-now.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {startNow,injuryChoice} from './start-now.mjs';
import {createSharedEngine,createMemoryWorkspaceStore} from '../../rewrite-engine/shared-host.mjs';
import {createBrowserTrainingController} from '../../rewrite-engine/browser-training-controller.mjs';
import {createTrainingScreenSession} from '../../rewrite-engine/browser-training-screen.mjs';
import {todaySwapOptions,swapTodayLift} from '../../rewrite-engine/today-swap-host.mjs';
import {todaySwappable} from '../../rewrite-engine/today-swap.mjs';

const today='2026-12-14';let clock=Date.parse(today+'T15:00:00Z');
async function open(draft){
    const e=await createSharedEngine({today,newId:randomUUID,now:()=>clock+=200});
    const r=JSON.parse(await e.call('createPlanFromDraft',JSON.stringify(draft)));assert.equal(r.result.status,'transaction_committed');
    return createTrainingScreenSession(createBrowserTrainingController(await createMemoryWorkspaceStore(r.saved,()=>{})),
        {today:()=>today,newId:randomUUID,clock:()=>({timebaseId:'t',wallMs:clock+=200,elapsedMs:clock})});
}
test('a workout with a swapped lift, one-arm or not, starts at once with it',{timeout:900000},async()=>{
    const s=await open({state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:75,mus:{}},adv:{equipment:'full'}});
    const v=await s.read(),slots=[...todaySwappable(v)];assert.ok(slots.length);
    // A lift done with both arms for one done an arm at a time takes twice as long.
    let want=null;
    for(const slotId of slots){
        const o=(await todaySwapOptions(s,{slotId})).options,x=o.find(x=>/One-Arm|Single|1-Arm|Unilateral/i.test(x.name))??(slotId===slots.at(-1)?o[0]:null);
        if(!x)continue;
        const r=await swapTodayLift(s,{slotId,exerciseId:x.exerciseId});assert.equal(r.status,'today_lift_swapped',r.why);want={slotId,id:x.exerciseId};break;
    }
    const r=await startNow(s);assert.equal(r.status,'started',JSON.stringify(r).slice(0,300));
    const w=(await s.read()).view.activeWorkout;assert.ok(w);
    assert.ok(w.rows.some(x=>x.identity.slotId===want.slotId&&x.identity.exerciseId===want.id));
});
// The engine's answers one by one, as a session gives them.
const fake=answers=>{const seen=[];return {seen,read:async()=>({status:'training_screen_ready',workspaceRevision:1,preferredUnit:'lb',view:{nextSession:{session:{exercises:[{slotId:'a',exerciseId:'squat',prescription:{reps:[3,5],rir:2,strengthScheme:'top'}}]}}}}),
    reviewStart:async q=>{seen.push(q);return answers.shift();},acceptStart:async q=>{seen.push(q);return {status:'training_ready'};}};};
test('only the one thing the engine needs is asked, and its answer starts the workout',async()=>{
    const load={reason:'LOAD_REVIEW_REQUIRED',detail:{slotId:'a',reviewed:{reason:'CALIBRATION_REQUIRED'}}},ready={status:'workout_start_review',request:{}};
    let s=fake([load,ready]);let r=await startNow(s);
    assert.deepEqual([r.status,r.ask,r.lift.slotId],['ask','load','a']);
    r=await startNow(s,{loads:{a:225}});assert.equal(r.status,'started');
    assert.deepEqual(s.seen[1].calibrations,[{slotId:'a',load:225,kind:'initial_top_set'}]);
    const waves=[{slotId:'a'}];s=fake([{...ready,waveRestorationReviews:waves},{...ready,waveRestorationReviews:waves}]);
    assert.equal((await startNow(s)).ask,'waves');
    assert.equal((await startNow(s,{waves:true})).status,'started');assert.deepEqual(s.seen.at(-1),{waveRestorationAccepted:true,waveRestorationReviews:waves});
    // A meet day the training fits asks nothing; one with a conflict shows it.
    const peak=c=>({...ready,request:{peakEvent:{review:{conflicts:c}}}});
    assert.equal((await startNow(fake([peak([])]))).status,'started');assert.equal((await startNow(fake([peak([{}])]))).ask,'peak');
    assert.equal((await startNow(fake([{reason:'REGISTERED_TRAINING_MAX_REQUIRED'}]))).status,'page');
    assert.equal((await startNow(fake([{reason:'NO_NEXT_SESSION'}]))).status,'refused');
    // A main lift can't be swapped for one workout, so its broken rack is said, not asked.
    assert.equal((await startNow(fake([{reason:'GYM_BINDING_REVIEW_REQUIRED',detail:{slotId:'a',review:{reason:'ACTIVE_EQUIPMENT_INSTANCE_REQUIRED'}}}]))).status,'refused');
    const back=injuryChoice({reason:'LOAD_REVIEW_REQUIRED',detail:{slotId:'a',reviewed:{reason:'NON_COMPARABLE_EXPOSURE_REVIEW_REQUIRED'},
        injuryReturnAvailability:{requiresAthleteSelection:true,maximumReviewLoad:50,inventory:{kind:'grid',unit:'lb',minimum:40,maximum:100,increment:5}}}});
    assert.deepEqual([back.slotId,back.max,back.opts],['a',50,[50,45,40]]);
});

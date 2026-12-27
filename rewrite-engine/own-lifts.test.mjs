// Lifts the lifter adds to a program themselves (own-lifts.mjs). Before Dec
// 26 a ULPPL cycle from the builder couldn't take any added lift: the only
// add was the block topology edit, which needs one block with no main lifts
// and no workout done. Haiden adds neck work after a cycle is made.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {ownLiftRow,reviewOwnLiftEdit,sessionWithOwnLifts,validOwnLifts,carriedOwnLifts} from './own-lifts.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {exerciseName} from './today-view.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};
const ULPPL={state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:75,mus:{}},adv:{equipment:'full'}};

async function engine(){
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    assert.equal((await call('createPlanFromDraft',ULPPL)).status,'transaction_committed');
    // One whole workout, every set logged at its target (or 50 when it has none).
    const workout=async()=>{
        let w=await call('startWorkout',{});
        assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
        const started=structuredClone(w);
        for(const e of started.exercises)for(const x of e.sets){
            const now=w.exercises.find(q=>q.slotId===e.slotId).sets.find(q=>q.rowId===x.rowId);
            let r;for(const load of [now.target.load??now.start?.load??50,50,45,40,25,20,0]){r=await call('logSet',{rowId:x.rowId,load,reps:now.target.reps??12,rir:2});if(r.status==='workout_ready')break;}
            assert.equal(r.status,'workout_ready',e.exerciseId+' '+JSON.stringify(r).slice(0,200));w=r;
        }
        assert.equal((await call('finishWorkout')).status,'workout_finished');clock+=26*3600000;
        return started;
    };
    return {call,workout};
}

test('a neck lift added to a started ULPPL cycle joins its day, progresses, and stays through Refresh, Optimize and Restart',{timeout:1800000},async()=>{
    const {call,workout}=await engine();
    await workout();
    const before=await call('ownLifts');
    assert.equal(before.status,'own_lifts_ready');assert.equal(before.editable,true);
    const day=before.days[1].dayId;
    const options=await call('ownLiftOptions',{dayId:day});
    assert.ok(options.options.some(o=>o.exerciseId==='neck-curl'),'neck work can be added');
    const edit={action:'add',dayId:day,exerciseId:'neck-curl',sets:3};
    const review=await call('reviewOwnLift',edit);
    assert.equal(review.status,'own_lift_review',JSON.stringify(review));
    // The day's new length is shown for every week still to come, beside the program's session length.
    assert.ok(review.weeks.length>=9&&review.weeks.every(w=>w.afterMinutes>w.beforeMinutes&&w.limitMinutes>0),JSON.stringify(review.weeks));
    assert.equal((await call('saveOwnLift',edit)).status,'own_lift_saved');
    const after=await call('ownLifts');
    assert.deepEqual(after.days[1].lifts.map(l=>[l.exerciseId,l.sets,l.fromWeek]),[['neck-curl',3,1]]);
    assert.deepEqual(after.days[1].lifts[0].next.reps,[12,20]);
    // Adding it twice is refused with its reason. A bodyweight lift can be added too.
    assert.equal((await call('reviewOwnLift',edit)).reason,'OWN_LIFT_ALREADY_ADDED');
    assert.ok(options.options.some(o=>o.exerciseId==='pushup'),'bodyweight lifts are offered');
    assert.equal((await call('saveOwnLift',{action:'add',dayId:day,exerciseId:'pushup',sets:2})).status,'own_lift_saved');
    // The next workout is that day, with neck curls last, three working sets.
    const second=await workout();
    const neck=second.exercises.find(e=>e.exerciseId==='neck-curl');
    assert.ok(neck,'neck curls are in the workout');
    assert.equal(neck.slotId,'own:'+day+':neck-curl');
    assert.equal(neck.sets.filter(x=>x.kind==='working').length,3);
    assert.deepEqual(second.exercises.slice(-2).map(e=>e.exerciseId),['neck-curl','pushup']);
    assert.equal(second.exercises.at(-1).sets.filter(x=>x.kind==='working').length,2);
    // Refresh and Optimize leave the engine's weeks as they were and keep it.
    for(const operation of ['refresh','optimize']){
        const s=await call('read');
        const r=await call('reviewReconstruction',{workspaceRevision:s.workspaceRevision,operation});
        assert.ok(['operation_unchanged','operation_review'].includes(r.status),operation+' '+r.status+' '+r.reason);
        if(r.status==='operation_review')assert.deepEqual(r.proposal.plan.ownLifts.map(l=>l.slotId),['own:'+day+':neck-curl']);
    }
    // A week later the same day has it again, with a load from last time.
    let third;for(let n=0;n<5;n++){const w=await workout();if(w.exercises.some(e=>e.exerciseId==='neck-curl')){third=w;break;}}
    assert.ok(third,'the day a week later has neck curls');
    const firstSet=third.exercises.find(e=>e.exerciseId==='neck-curl').sets.find(x=>x.kind==='working');
    assert.ok(firstSet.target.load!==null||firstSet.start?.load!==undefined,'a load to start from: '+JSON.stringify(firstSet));
    // Restart: the new copy has it from its week 1.
    const s=await call('read');
    const rv=await call('reviewPlanChange',{planId:s.view.plan.id,operation:'restart'});
    assert.equal(rv.status,'plan_change_review',JSON.stringify(rv).slice(0,300));
    assert.equal((await call('reconstructPlan',{planId:s.view.plan.id,operation:'restart',fingerprint:rv.fingerprint})).status,'plan_changed');
    const copy=(await call('read')).view.plan;
    assert.notEqual(copy.id,s.view.plan.id);
    assert.deepEqual(copy.ownLifts,[{slotId:'own:'+day+':neck-curl',dayId:day,exerciseId:'neck-curl',sets:3,fromWeek:1},
        {slotId:'own:'+day+':pushup',dayId:day,exerciseId:'pushup',sets:2,fromWeek:1}]);
    // Removing it takes it off the day.
    assert.equal((await call('saveOwnLift',{action:'remove',slotId:'own:'+day+':neck-curl'})).status,'own_lift_saved');
    assert.equal((await call('saveOwnLift',{action:'remove',slotId:'own:'+day+':pushup'})).status,'own_lift_saved');
    assert.equal((await call('read')).view.plan.ownLifts,undefined);
});

test('an own lift: weeks already done keep what they had, a deload week takes half the sets, other days are untouched',()=>{
    const neck=EXERCISES.find(e=>e.id==='neck-curl');
    const week=(n,phase,status='planned')=>({id:'w'+n,blockId:phase==='recovery'?'b1':'b0',phase,weekInBlock:phase==='recovery'?1:n,absoluteWeek:n,status,
        sessions:[{dayId:'d1',exercises:[]},{dayId:'d2',exercises:[{slotId:'d2:neck-curl',exerciseId:'neck-curl',sets:2,prescription:{}}]}],
        audit:{days:[{dayId:'d1',seconds:3000},{dayId:'d2',seconds:3000}]},constructionLimits:{days:[{dayId:'d1',maximumSeconds:3600},{dayId:'d2',maximumSeconds:3600}]}});
    const plan={preferences:{experience:'intermediate',volumeApproach:'balanced'},
        weeks:[week(1,'hypertrophy_accumulation','completed'),week(2,'hypertrophy_accumulation'),week(3,'hypertrophy_accumulation'),week(4,'recovery')]};
    const r=reviewOwnLiftEdit(plan,{action:'add',dayId:'d1',exerciseId:'neck-curl',sets:4},EXERCISES);
    assert.equal(r.status,'own_lifts_ready');
    assert.equal(r.lift.fromWeek,2,'joins from the first week not done');
    assert.ok(validOwnLifts(r.ownLifts));
    assert.deepEqual(r.dayLength.map(d=>d.absoluteWeek),[2,3,4]);
    assert.ok(r.dayLength.every(d=>d.afterSeconds>d.beforeSeconds&&d.maximumSeconds===3600));
    const p={...plan,ownLifts:r.ownLifts};
    assert.equal(sessionWithOwnLifts(p,p.weeks[0],p.weeks[0].sessions[0],EXERCISES).exercises.length,0,'a finished week is not changed');
    assert.equal(sessionWithOwnLifts(p,p.weeks[1],p.weeks[1].sessions[0],EXERCISES).exercises[0].sets,4);
    assert.equal(sessionWithOwnLifts(p,p.weeks[3],p.weeks[3].sessions[0],EXERCISES).exercises[0].sets,2,'deload: half the sets');
    assert.equal(sessionWithOwnLifts(p,p.weeks[1],p.weeks[1].sessions[1],EXERCISES).exercises.length,1,'other days are untouched');
    assert.equal(ownLiftRow(p,p.weeks[1],r.lift,EXERCISES).prescription.role,'hypertrophy_isolation');
    // A bodyweight lift climbs the rep ladder, as in a program written by hand.
    const push=ownLiftRow(p,p.weeks[1],{slotId:'own:d1:pushup',dayId:'d1',exerciseId:'pushup',sets:3,fromWeek:2},EXERCISES).prescription;
    assert.deepEqual([push.loadingMode,push.progressionMethod,push.progressionSelection.method],['bodyweight','ladder','ladder']);
    assert.ok(neck);
    // The lift is already on every remaining d2, and an unknown day: refused.
    assert.equal(reviewOwnLiftEdit(plan,{action:'add',dayId:'d2',exerciseId:'neck-curl',sets:3},EXERCISES).reason,'LIFT_ALREADY_ON_THIS_DAY');
    assert.equal(reviewOwnLiftEdit(plan,{action:'add',dayId:'d9',exerciseId:'neck-curl',sets:3},EXERCISES).reason,'UNKNOWN_PROGRAM_DAY');
    assert.equal(reviewOwnLiftEdit(plan,{action:'add',dayId:'d1',exerciseId:'neck-curl',sets:9},EXERCISES).reason,'OWN_LIFT_SETS_OUT_OF_RANGE');
    // A copy keeps the lifts on days it has, from its week 1.
    assert.deepEqual(carriedOwnLifts(p,{weeks:[{sessions:[{dayId:'d1'}]}]},{copy:true}).map(l=>l.fromWeek),[1]);
    assert.equal(carriedOwnLifts(p,{weeks:[{sessions:[{dayId:'d3'}]}]},{copy:true}),undefined);
});

test('a lift the lifter made from a catalog lift can be one of their own lifts, and its workout carries it',{timeout:1200000},async()=>{
    const {call,workout}=await engine();
    const made=await call('createCustomLift',{name:'Seated shrug',baseExerciseId:'db-shrug'});
    assert.equal(made.status,'custom_lift_created',JSON.stringify(made));
    const day=(await call('read')).view.nextSession.session.dayId;
    const options=await call('ownLiftOptions',{dayId:day});
    const mine=options.options.find(o=>o.exerciseId===made.exerciseId);
    assert.ok(mine?.mine,'offered as your lift');
    assert.equal(options.options[0].mine,true,'your lifts come first');
    const review=await call('reviewOwnLift',{action:'add',dayId:day,exerciseId:made.exerciseId,sets:3});
    assert.equal(review.status,'own_lift_review',JSON.stringify(review));
    assert.equal(review.name,'Seated shrug');
    assert.equal((await call('saveOwnLift',{action:'add',dayId:day,exerciseId:made.exerciseId,sets:3})).status,'own_lift_saved');
    assert.equal((await call('ownLifts')).days.find(d=>d.dayId===day).lifts[0].name,'Seated shrug');
    // The apps name it from the engine's library: its name and the lift it moves like.
    const screen=await call('read'),item=screen.personalExerciseLibrary.find(x=>x.exerciseId===made.exerciseId);
    assert.deepEqual([item.entry?.name,item.entry?.movementFamily],['Seated shrug',EXERCISES.find(e=>e.id==='db-shrug').movementFamily]);
    assert.equal(exerciseName(screen,made.exerciseId),'Seated shrug');
    const w=await workout();
    const row=w.exercises.find(e=>e.exerciseId===made.exerciseId);
    assert.ok(row,'the workout has it: '+w.exercises.map(e=>e.exerciseId).join());
    assert.equal(row.sets.filter(x=>x.kind==='working').length,3);
    const s=await call('read');
    const r=await call('reviewReconstruction',{workspaceRevision:s.workspaceRevision,operation:'refresh'});
    assert.ok(['operation_unchanged','operation_review'].includes(r.status),r.status+' '+r.reason);
});

// Haiden, Dec 27: "In the plan weekly view I'm not seeing abs, even though
// there's 4 sets of machine crunch". The weekly sets read only the engine's
// audit, which leaves own lifts out by design, and the lists had no row for the
// catalog's core muscle (only an "abs" key nothing credits).
test('an own lift counts in the plan week and program detail: its day, its sets and its muscle (Abs)',{timeout:900000},async()=>{
    const {call}=await engine();
    const abs=w=>w.muscles.find(m=>m.id==='core');
    const before=(await call('planWeeks')).weeks.find(w=>w.current);
    const day=(await call('ownLifts')).days[0];
    assert.equal((await call('saveOwnLift',{action:'add',dayId:day.dayId,exerciseId:'machine-crunch',sets:4})).status,'own_lift_saved');
    const after=(await call('planWeeks')).weeks.find(w=>w.current);
    assert.equal(abs(after)?.name,'Abs');
    assert.equal(abs(after).direct,(abs(before)?.direct??0)+4,'4 direct sets of abs');
    assert.equal(after.planned,before.planned+4);
    const d=after.days.find(x=>x.dayId===day.dayId),was=before.days.find(x=>x.dayId===day.dayId);
    assert.equal(d.lifts,was.lifts+1);assert.equal(d.sets,was.sets+4);assert.ok(d.minutes>was.minutes,'the day is longer');
    assert.ok(d.preview.some(x=>x.name==='Machine Crunch'&&/^4 ×/.test(x.dose)),JSON.stringify(d.preview));
    // Other muscles are unchanged: a crunch credits only the core.
    for(const m of after.muscles)if(m.id!=='core')assert.deepEqual(m,before.muscles.find(x=>x.id===m.id),m.id);
    const row=(await call('programDetail')).muscles.rows.find(r=>r.key==='core');
    assert.equal(row?.muscle,'Abs');assert.equal(row.direct,abs(after).direct,'program detail counts it the same');
});

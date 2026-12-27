// A barbell lift the lifter adds themselves may pass the day's barbell limit
// (Haiden, Dec 27: "if I'm personally adding another barbell lift, it should
// be allowed"), with a warning in place of a block: in today's workout and on
// a program day, on the web and through the shared host on Android.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {barbellLimitText,barbellLimitOptionText,barbellLimitDayText} from './barbell-limit-note.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};
async function engine(){
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:0,exp:1,split:'ulppl',days:5,len:60,mus:{}},adv:{equipment:'full',barbellCap:1}})).status,'transaction_committed');
    return call;
}

test('the warning texts',()=>{
    assert.equal(barbellLimitText({lifts:2,limit:1}),'This workout now has 2 barbell lifts, above your limit of 1.');
    assert.equal(barbellLimitOptionText({lifts:3,limit:2}),'Makes 3 barbell lifts today, above your limit of 2');
    assert.equal(barbellLimitDayText({lifts:2,limit:1}),'This day will have 2 barbell lifts, above your limit of 1.');
    assert.equal(barbellLimitText({lifts:1,limit:1}),null);
});

test('a second barbell lift added to today\'s workout is allowed and warned about',{timeout:900000},async()=>{
    const call=await engine();
    let w=await call('startWorkout',{});
    assert.equal(w.status,'workout_ready');
    const ids=()=>w.exercises.map(x=>x.exerciseId);
    assert.equal((await call('barbellLimit',{exerciseIds:ids()})).status,'within_barbell_limit');
    w=await call('addToWorkout',{exerciseId:'barbell_row',load:95,sets:3,reps:8});
    assert.equal(w.status,'workout_ready');
    const o=await call('workoutAddOptions');
    const rdl=o.options.find(x=>x.exerciseId==='rdl');
    assert.ok(rdl?.outsidePlan,'a second barbell lift is still offered');
    assert.deepEqual(rdl.barbellLimit,{lifts:2,limit:1});
    assert.equal(rdl.barbellLimitText,'Makes 2 barbell lifts today, above your limit of 1');
    assert.equal(o.options.find(x=>x.exerciseId==='db_curl'||x.exerciseId==='cable_curl')?.barbellLimit,undefined,'not on a lift without a barbell');
    w=await call('addToWorkout',{exerciseId:'rdl',load:135,sets:3,reps:8});
    assert.equal(w.status,'workout_ready','added past the limit');
    assert.ok(ids().includes('rdl'));
    const c=await call('barbellLimit',{exerciseIds:ids()});
    assert.equal(c.status,'over_barbell_limit');
    assert.equal(c.text,'This workout now has 2 barbell lifts, above your limit of 1.');
});

test('a second barbell lift added to a program day is allowed and warned about',{timeout:900000},async()=>{
    const call=await engine();
    const day=(await call('ownLifts')).days[0];
    const first={action:'add',dayId:day.dayId,exerciseId:'barbell_row',sets:3};
    assert.equal((await call('reviewOwnLift',first)).barbellLimitText,undefined,'the first is within the limit');
    assert.equal((await call('saveOwnLift',first)).status,'own_lift_saved');
    const o=await call('ownLiftOptions',{dayId:day.dayId});
    assert.equal(o.options.find(x=>x.exerciseId==='rdl')?.barbellLimitText,'Makes 2 barbell lifts on this day, above your limit of 1');
    const second={action:'add',dayId:day.dayId,exerciseId:'rdl',sets:3};
    const r=await call('reviewOwnLift',second);
    assert.equal(r.status,'own_lift_review');
    assert.equal(r.barbellLimitText,'This day will have 2 barbell lifts, above your limit of 1.');
    assert.equal((await call('saveOwnLift',second)).status,'own_lift_saved');
    const w=await call('startWorkout',{});
    assert.equal(w.status,'workout_ready');
    assert.ok(['barbell_row','rdl'].every(id=>w.exercises.some(x=>x.exerciseId===id)),'both join the workout');
});

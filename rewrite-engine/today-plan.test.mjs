// Haiden, Dec 29: "improve the "today's plan" section of the today screen".
// Today's plan (today-view.mjs todayPlanView) shows each muscle the next
// workout trains with today's direct sets and the week's planned direct sets,
// split into done, today and still to come. Both apps draw it from this model;
// Android didn't show the section before build 1182.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {shownLedgers} from './week-muscles.mjs';
import {screenOwnLiftCatalog} from './own-lifts.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','leg_press','hacksquat'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};

test('today\'s plan: today\'s sets per muscle, and the week split into done, today and still to come',{timeout:600000},async()=>{
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:0,exp:2,split:'ulppl',days:5,len:60,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    let t=(await call('today')).model.todayPlan;
    assert.equal(t.week,'0 of 5 workouts done this week');
    assert.ok(t.muscles.length>0&&t.muscles.every(m=>m.done===0&&m.today>=.5&&m.week===Math.round((m.today+m.later)*10)/10));
    assert.ok(!t.muscles.some(m=>m.key==='back'),'back shows as its regions');
    let w=await call('startWorkout',{});
    assert.equal((await call('today')).model.todayPlan,undefined,'no plan card during a workout');
    for(const x of w.exercises)for(const s of x.sets.filter(s=>s.kind==='working'))w=await call('logSet',{rowId:s.rowId,load:50,reps:s.target.reps??8,rir:2});
    assert.equal((await call('finishWorkout',{})).status,'workout_finished');
    // A swap on the next day (calves to another calf lift) counts for the lift that will be done.
    // Dec 30: day 2's calf lift by what it trains, not by its name.
    const ed=await call('programEditor'),calf=ed.days.find(d=>d.dayId==='d2').rows.find(r=>/calf/.test(r.exerciseId));
    assert.ok(calf,'day 2 has a calf lift');
    const at={weekId:ed.weekId,dayId:'d2',slotId:calf.slotId};
    const o=await call('programSwapOptions',at);
    assert.equal((await call('swapProgramLift',{...at,exerciseId:o.options[0].exerciseId})).status,'program_changed');
    t=(await call('today')).model.todayPlan;
    assert.equal(t.week,'1 of 5 workouts done this week');
    const s=await call('read'),plan=s.view.plan,week=plan.weeks.find(x=>x.id===s.view.nextSession.weekId),cat=screenOwnLiftCatalog(s);
    const ledger=new Map(shownLedgers(plan,week,cat).map(l=>[l.id,l.actual/1000]));
    for(const m of t.muscles){
        assert.equal(m.week,Math.round((m.done+m.today+m.later)*10)/10,m.key);
        assert.ok(Math.abs(m.week-(ledger.get('direct.'+m.key)??0))<.11,m.key+': '+m.week+' against the week\'s ledger '+ledger.get('direct.'+m.key));
        assert.ok(m.weekText.startsWith(m.week+' this week'));
    }
    // The finished day counts as done for each of today's muscles it trained
    // directly (Dec 30: Lower no longer shares a muscle with Upper in every plan).
    const first=week.sessions.find(d=>d.dayId==='d1'),byId=new Map(cat.map(x=>[x.id,x]));
    const trained=new Set(first.exercises.flatMap(e=>Object.entries(byId.get(e.exerciseId)?.muscles??{}).filter(([,v])=>v.credit===1).map(([m])=>m)));
    for(const m of t.muscles.filter(m=>trained.has(m.key)))assert.ok(m.done>0,'the finished day counts as done: '+m.key);
    assert.ok(t.scale>=Math.max(...t.muscles.map(m=>Math.max(m.week,m.minimum))));
});

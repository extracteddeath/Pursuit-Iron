import {catalogWithParts} from './muscle-parts.mjs';
import {catalogLedgerContribution} from './catalog-contract.mjs';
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
    // Use an eligible lift from this plan, regardless of the equipment variant selected.
    const ed=await call('programEditor'),day=ed.days.find(d=>d.dayId==='d2');
    let swapped=false;
    for(const row of day.rows.filter(r=>r.can.swap)){
        const at={weekId:ed.weekId,dayId:day.dayId,slotId:row.slotId};
        const o=await call('programSwapOptions',at);
        if(!o.options?.length)continue;
        assert.equal((await call('swapProgramLift',{...at,exerciseId:o.options[0].exerciseId})).status,'program_changed');
        swapped=true;break;
    }
    assert.ok(swapped);
    t=(await call('today')).model.todayPlan;
    assert.equal(t.week,'1 of 5 workouts done this week');
    const s=await call('read'),plan=s.view.plan,week=plan.weeks.find(x=>x.id===s.view.nextSession.weekId),cat=screenOwnLiftCatalog(s);
    const ledger=new Map(shownLedgers(plan,week,cat).map(l=>[l.id,l.actual/1000]));
    for(const m of t.muscles){
        assert.equal(m.week,Math.round((m.done+m.today+m.later)*10)/10,m.key);
        assert.ok(Math.abs(m.week-(ledger.get('direct.'+m.key)??0))<.11,m.key+': '+m.week+' against the week\'s ledger '+ledger.get('direct.'+m.key));
        assert.ok(m.weekText.startsWith(m.week+' this week'));
    }
    // Upper and lower days can have no overlap. Check each completed contribution exactly.
    const full=catalogWithParts(cat);
    for(const m of t.muscles){
        const expected=week.sessions[0].exercises.reduce((n,e)=>n+e.sets*catalogLedgerContribution(full.find(x=>x.id===e.exerciseId),'direct.'+m.key)/1000,0);
        assert.equal(m.done,Math.round(expected*10)/10,m.key);
    }
    assert.ok(t.scale>=Math.max(...t.muscles.map(m=>Math.max(m.week,m.minimum))));
});

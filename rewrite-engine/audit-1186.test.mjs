import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {setsWithCredit,splitCredit} from './muscle-rows.mjs';
import {projectWorkoutDuration,RECOVERED_GAP_MAX_MS} from './workout-clock.mjs';
import {reviewShortSession} from './short-session.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

test('every screen writes weekly sets the same way: direct, then +credited',()=>{
    assert.equal(setsWithCredit(8,0.8),'8 +1');
    assert.equal(setsWithCredit(7,0),'7');
    assert.equal(setsWithCredit(5,0.4),'5');
    assert.deepEqual(splitCredit([{sets:4,credit:1,direct:true},{sets:3,credit:0.25}]),{direct:4,credited:0.75});
});

test('reopening mid-workout keeps the time that passed, up to half an hour, marked as estimated',()=>{
    const base={issuedAt:1000,events:[{type:'complete',at:61000},{type:'recover_clock',at:181000}]};
    const d=projectWorkoutDuration(base,191000);
    assert.equal(d.durationMs,190000);assert.equal(d.durationIncomplete,true);
    const long=projectWorkoutDuration({issuedAt:1000,events:[{type:'recover_clock',at:1000+3*3600000}]},1000+3*3600000);
    assert.equal(long.durationMs,RECOVERED_GAP_MAX_MS);
});

test('a lift whose progression was picked can still be shortened',async()=>{
    let clock=Date.parse('2026-12-29T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-29',newId:randomUUID,now:()=>clock+=200});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    await call('registerHostGym',{id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
        barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
        dumbbells:{minimum:5,maximum:100,increment:5},stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
            {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]});
    await call('createPlanFromDraft',{state:{kind:1,goal:0,exp:1,split:'ulppl',days:5,len:45,mus:{}},adv:{equipment:'full'}});
    const s=await call('read'),day=structuredClone(s.view.nextSession.session);
    const auto=reviewShortSession({session:day,catalog:EXERCISES,maximumMinutes:20,overheadSeconds:420});
    assert.equal(auto.status,'short_session_review',auto.reason);
    const row=day.exercises.find(x=>!x.prescription.role.endsWith('_strength')&&auto.selections.find(y=>y.slotId===x.slotId)?.selectedSets<x.sets);
    assert.ok(row,'a lift the short workout cuts');
    row.prescription.progressionSelection={...(row.prescription.progressionSelection??{}),source:'manual'};
    const picked=reviewShortSession({session:day,catalog:EXERCISES,maximumMinutes:20,overheadSeconds:420});
    assert.deepEqual(picked.selections,auto.selections,'the picked progression changes nothing about the cut');
});

test('This week shows the workout under way on a flexible schedule',{timeout:600000},async()=>{
    let clock=Date.parse('2026-12-29T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-29',newId:randomUUID,now:()=>clock+=200});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    await call('registerHostGym',{id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
        barbell:{barWeight:45,platePairs:[{weight:45,pairs:6}]},dumbbells:{minimum:5,maximum:100,increment:5},stations:[]});
    await call('createPlanFromDraft',{state:{kind:1,goal:0,exp:1,split:'ulppl',days:5,len:45,mus:{}},adv:{equipment:'full'}});
    const s=await call('read');
    if(s.view.calendar?.mode==='strict')return;
    await call('startWorkout',{});
    const m=(await call('today')).model;
    assert.equal(m.state,'resume');
    assert.ok(m.weekQueue,'the queue shows during the workout');
    assert.equal(m.weekQueue.days.find(d=>d.kind==='now')?.s,'In progress');
});
test('a workout counts neither the sets moved to a swap nor the sets left out for time',async()=>{
    const {plannedWorking}=await import('./recap-view.mjs');
    const r=(status,omissionReason,kind='working')=>({kind,status,...(omissionReason?{omissionReason}:{})});
    const rows=[r('performed'),r('performed'),r('skipped','LIVE_SUBSTITUTION'),r('skipped','LIVE_SUBSTITUTION'),r('skipped','TIME_LIMIT'),r('skipped'),r('performed',null,'warmup'),{kind:'working',status:'skipped',liveSubstituted:true}];
    assert.equal(plannedWorking(rows).length,3);
});

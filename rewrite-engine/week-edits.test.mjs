// Haiden, Dec 29: "The edited program still doesn't match". With a workout
// done this week, a swap reached the days still to come (week-swaps.mjs), but
// new sets, reps, effort, rest and a lift moved within its day started next
// week: the editor showed them, Today, Plan and the workout didn't. Each is
// now kept beside the week under way (plan.weekEdits) and done on its open
// days; the finished day stays as logged. A program swapped or reordered
// before build 1176 follows the next week's lifts and order.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {weekSwapFor,sessionWithWeekSwap} from './week-swaps.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};
async function oneDone(){
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:0,exp:1,split:'ulppl',days:5,len:60,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    let w=await call('startWorkout',{});
    for(const x of w.exercises)for(const t of x.sets.filter(t=>t.kind==='working'))w=await call('logSet',{rowId:t.rowId,load:50,reps:t.target.reps??8,rir:2});
    assert.equal((await call('finishWorkout',{})).status,'workout_finished');
    return call;
}
// The next day as each place shows it: the editor's next week, Today's
// outline, Plan's day and the workout itself.
async function places(call){
    const s=await call('read'),n=s.view.nextSession,week=s.view.plan.weeks.find(w=>w.id===n.weekId);
    const t=await call('today'),pw=await call('planWeeks');
    const plan=pw.weeks.find(w=>w.id===n.weekId).days.find(d=>d.dayId===n.session.dayId).preview.map(x=>x.name+' '+x.dose);
    return {s,n,week,today:t.model.outline.map(x=>x.name+' '+x.dose),plan,
        next:n.session.exercises.map(e=>[e.exerciseId,e.sets,e.prescription.reps.join('-')])};
}
const name=id=>EXERCISES.find(e=>e.id===id).name;

test('new sets and a moved lift reach this week\'s days still to come, and the workout does them',{timeout:600000},async()=>{
    const call=await oneDone();
    let {n}=await places(call);
    assert.equal(n.weekId.endsWith(':week:1'),true,'week 1 is under way');
    const ed=await call('programEditor'),day=ed.days.find(d=>d.dayId===n.session.dayId);
    assert.equal(ed.week,2);
    const row=day.rows.filter(r=>r.can.targets&&!r.mainLift).sort((a,b)=>a.sets-b.sets)[0];
    let r=await call('setProgramTargets',{weekId:ed.weekId,dayId:day.dayId,slotId:row.slotId,sets:row.sets+1});
    assert.equal(r.status,'program_changed',r.why);
    assert.ok(r.weeks.includes(1)&&r.thisWeek.length,'week 1 changes too: '+JSON.stringify(r.weeks));
    let p=await places(call);
    const was=n.session.exercises.find(e=>e.slotId===row.slotId).sets;
    assert.equal(p.next.find(x=>x[0]===row.exerciseId)[1],was+1,'the next workout has the new sets');
    const line=name(row.exerciseId)+' '+(was+1)+' ×';
    assert.ok(p.today.some(x=>x.startsWith(line)),'Today: '+p.today.join('; '));
    assert.ok(p.plan.some(x=>x.startsWith(line)),'Plan: '+p.plan.join('; '));
    // Move the first movable lift to the end of its day.
    const movable=day.rows.filter(x=>x.can.move);
    r=await call('moveProgramLift',{weekId:ed.weekId,dayId:day.dayId,slotId:movable[0].slotId,to:day.rows.indexOf(movable.at(-1))});
    assert.equal(r.status,'program_changed',r.why);
    p=await places(call);
    assert.equal(p.next.at(-1)[0],movable[0].exerciseId,'moved to the end this week too');
    assert.ok(p.today.at(-1).startsWith(name(movable[0].exerciseId)));
    // The workout is issued as shown, and finishes.
    let w=await call('startWorkout',{});
    assert.deepEqual(w.exercises.map(x=>x.exerciseId),p.next.map(x=>x[0]));
    assert.equal(w.exercises.find(x=>x.exerciseId===row.exerciseId).sets.filter(t=>t.kind==='working').length,was+1);
    for(const x of w.exercises)for(const t of x.sets.filter(t=>t.kind==='working'))w=await call('logSet',{rowId:t.rowId,load:50,reps:t.target.reps??8,rir:2});
    assert.equal((await call('finishWorkout',{})).status,'workout_finished');
});

test('a swap and new sets on the same lift both reach this week, and the workout does both',{timeout:600000},async()=>{
    const call=await oneDone();
    const {n}=await places(call),ed=await call('programEditor'),day=ed.days.find(d=>d.dayId===n.session.dayId);
    const row=day.rows.filter(r=>r.can.targets&&r.can.swap&&!r.mainLift).sort((a,b)=>a.sets-b.sets)[0];
    let r=await call('setProgramTargets',{weekId:ed.weekId,dayId:day.dayId,slotId:row.slotId,sets:row.sets+1});
    assert.equal(r.status,'program_changed',r.why);
    const o=await call('programSwapOptions',{weekId:ed.weekId,dayId:day.dayId,slotId:row.slotId});
    r=await call('swapProgramLift',{weekId:ed.weekId,dayId:day.dayId,slotId:row.slotId,exerciseId:o.options[0].exerciseId});
    assert.equal(r.status,'program_changed',r.why);
    const p=await places(call),was=n.session.exercises.find(e=>e.slotId===row.slotId).sets;
    assert.deepEqual(p.next.find(x=>x[0]===o.options[0].exerciseId)?.[1],was+1,JSON.stringify(p.next));
    const w=await call('startWorkout',{});
    const x=w.exercises.find(q=>q.slotId===row.slotId);
    assert.equal(x?.exerciseId,o.options[0].exerciseId,JSON.stringify(w).slice(0,300));
    assert.equal(x.sets.filter(t=>t.kind==='working').length,was+1);
});

test('a program swapped before build 1176: this week\'s days still to come take the next week\'s swap',{timeout:600000},async()=>{
    const call=await oneDone();
    const {n}=await places(call),ed=await call('programEditor'),day=ed.days.find(d=>d.dayId===n.session.dayId);
    let row,o;
    for(const q of day.rows.filter(r=>r.can.swap&&!r.mainLift)){o=await call('programSwapOptions',{weekId:ed.weekId,dayId:day.dayId,slotId:q.slotId});if(o.options?.length){row=q;break;}}
    assert.ok(row,'a lift on the day can be swapped');
    assert.equal((await call('swapProgramLift',{weekId:ed.weekId,dayId:day.dayId,slotId:row.slotId,exerciseId:o.options[0].exerciseId})).status,'program_changed');
    // As such a program was saved: the swap in the weeks after, none kept for this week.
    const plan=structuredClone((await call('read')).view.plan);delete plan.weekSwaps;
    const week=plan.weeks.find(w=>w.id===n.weekId),session=week.sessions.find(d=>d.dayId===n.session.dayId);
    assert.deepEqual(weekSwapFor(plan,week.id,session.dayId),{weekId:week.id,dayId:session.dayId,slotId:row.slotId,exerciseId:o.options[0].exerciseId});
    assert.ok(sessionWithWeekSwap(plan,week,session,EXERCISES).exercises.some(e=>e.slotId===row.slotId&&e.exerciseId===o.options[0].exerciseId));
});

// Haiden, Dec 29: "The last exercise on the list is still showing the old one"
// (Hack Squat Calf Raise, exercise 6, on 1180). A day with a workout done this
// week took one swap; a second swap on the same day was left out of the week.
import {encodeWorkspace,decodeWorkspace} from './shared-host.mjs';
test('a second swap on the same day reaches this week, and a program saved without it is put right',{timeout:600000},async()=>{
    let clock=Date.parse('2026-12-14T15:00:00Z'),raw=null;
    const GYM2={...GYM,equipment:[...GYM.equipment,'smith','leg_press','hacksquat','pullup_bar','inclinebench']};
    const start=async from=>{
        const e=await createSharedEngine({raw:from,today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
        return async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);if(r.saved)raw=r.saved;return r.result;};
    };
    let call=await start(null);
    await call('registerHostGym',GYM2);
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:0,exp:2,split:'ulppl',days:5,len:60,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    let w=await call('startWorkout',{});
    for(const x of w.exercises)for(const t of x.sets.filter(t=>t.kind==='working'))w=await call('logSet',{rowId:t.rowId,load:50,reps:t.target.reps??8,rir:2});
    assert.equal((await call('finishWorkout',{})).status,'workout_finished');
    const ed=await call('programEditor'),at=slotId=>({weekId:ed.weekId,dayId:'d2',slotId});
    // Day 2's last two lifts (Hack Squat Calf Raise and Machine Crunch on 1180;
    // Dec 30: the lifts there now vary with abs on two days), the last first.
    const rows=ed.days.find(d=>d.dayId==='d2').rows,[A,B]=rows.slice(-2).map(r=>r.slotId),ia=rows.length-2,ib=rows.length-1;
    assert.ok(rows.length>=4&&A&&B);
    const to={};
    for(const slot of [B,A]){
        const o=await call('programSwapOptions',at(slot));to[slot]=o.options[0].exerciseId;
        const r=await call('swapProgramLift',{...at(slot),exerciseId:to[slot]});
        assert.equal(r.status,'program_changed',r.why);assert.deepEqual(r.kept,[],JSON.stringify(r.kept));
    }
    const both=async()=>{
        const s=await call('read'),n=s.view.nextSession,ids=n.session.exercises.map(e=>e.exerciseId);
        const t=(await call('today')).model.outline.map(x=>x.name);
        const p=(await call('planWeeks')).weeks.find(x=>x.id===n.weekId).days.find(d=>d.dayId==='d2').preview.map(x=>x.name);
        return {ids,t,p};
    };
    let v=await both();
    assert.equal(v.ids[ia],to[A]);assert.equal(v.ids[ib],to[B]);
    assert.equal(v.t[ia],name(to[A]));assert.equal(v.p[ia],name(to[A]));
    // As a program was saved before this build: the second swap kept out of this week.
    const old=structuredClone((await decodeWorkspace(raw)).workspace);delete old.plans[0].weekEdits;
    call=await start((await encodeWorkspace(old)).raw);
    v=await both();
    assert.equal(v.ids[ia],to[A],'this week takes the swap the next week holds: '+v.ids.join(' '));
    assert.equal(v.t[ia],name(to[A]));assert.equal(v.p[ia],name(to[A]));
    w=await call('startWorkout',{});
    assert.deepEqual(w.exercises.map(x=>x.exerciseId),v.ids);
    for(const x of w.exercises)for(const t of x.sets.filter(t=>t.kind==='working'))w=await call('logSet',{rowId:t.rowId,load:50,reps:t.target.reps??8,rir:2});
    assert.equal((await call('finishWorkout',{})).status,'workout_finished');
});

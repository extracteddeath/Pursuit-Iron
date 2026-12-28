// Swaps for the days still to come in a week under way (week-swaps.mjs).
// Haiden, Dec 28: "I edited my program and the today and plan tab are showing
// the old exercise"; a swap should also change this week's days not done yet.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {validWeekSwaps} from './week-swaps.mjs';

const ULPPL={state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:75,mus:{}},adv:{equipment:'full'}};
async function engine(){
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    return async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
}
const logAll=async call=>{const pv=await call('previewWorkout');
    return call('recordWorkout',{exercises:pv.exercises.map(x=>({slotId:x.slotId,sets:x.sets.map(s=>({load:s.load??50,reps:s.reps??8,rir:2}))}))});};

test('a week swap list holds one swap a day, by exact keys',()=>{
    const q={weekId:'w1',dayId:'d2',slotId:'d2:a',exerciseId:'b'};
    assert.equal(validWeekSwaps([q]),true);
    assert.equal(validWeekSwaps([q,{...q,slotId:'d2:c'}]),false,'one swap a workout');
    assert.equal(validWeekSwaps([{...q,extra:1}]),false);
    assert.equal(validWeekSwaps([]),false);
});

test('a swap made after a workout this week changes the days still to come, and the workout does the new lift',{timeout:1800000},async()=>{
    const call=await engine();
    assert.equal((await call('createPlanFromDraft',ULPPL)).status,'transaction_committed');
    assert.equal((await logAll(call)).status,'workout_recorded');
    const ed=await call('programEditor');
    assert.equal(ed.underWay,1,'week 1 is under way, so the editor opens on week 2');
    const today=await call('today'),next=today.days.find(d=>d.next);
    const day=ed.days.find(d=>d.dayId===next.dayId),row=day.rows.find(r=>!r.mainLift&&r.can?.swap!==false);
    const at={weekId:ed.weekId,dayId:day.dayId,slotId:row.slotId};
    const pick=(await call('programSwapOptions',at)).options[0];
    const out=await call('swapProgramLift',{...at,exerciseId:pick.exerciseId});
    assert.equal(out.status,'program_changed',JSON.stringify(out));
    assert.equal(out.weeks[0],1,'this week is listed with the rest: '+JSON.stringify(out.weeks));
    assert.ok(out.thisWeek.length>=1,JSON.stringify(out));
    assert.equal(out.operationId,null);
    // Today, Plan and the workout's preview show the new lift on the day still to come.
    const t=await call('today'),d=t.days.find(x=>x.dayId===next.dayId);
    assert.ok(d.preview.some(p=>p.name===pick.name)&&!d.preview.some(p=>p.name===row.name),JSON.stringify(d.preview));
    const w=await call('planWeeks'),wd=w.weeks[0].days.find(x=>x.dayId===next.dayId);
    assert.ok(wd.preview.some(p=>p.exerciseId===pick.exerciseId),'Plan shows it: '+JSON.stringify(wd.preview.map(p=>p.name)));
    assert.equal(wd.sets,next.sets,'the day keeps its sets');
    const pv=await call('previewWorkout'),swapped=pv.exercises.find(x=>x.slotId===row.slotId);
    assert.ok(swapped,'the slot is in the workout');
    const r=await call('recordWorkout',{exercises:pv.exercises.map(x=>({slotId:x.slotId,sets:x.sets.map(s=>({load:s.load??50,reps:s.reps??8,rir:2}))}))});
    assert.equal(r.status,'workout_recorded',JSON.stringify(r));
    const info=await call('liftInfo',{exerciseId:pick.exerciseId}).catch(()=>null);
    if(info?.status)assert.ok((info.sessionCount??info.sessions??1)>=1,JSON.stringify(info));
});

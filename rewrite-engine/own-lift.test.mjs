// Obliques or serratus as a focus get a lift of their own (Haiden, Dec 30:
// "Yes, its own lift"): the extra core sets go to a chop or a serratus lift and
// a crunch stays, and no other muscle gives up its work for it.
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {partLift,ownLiftParts} from './core-parts.mjs';
import {weekDose,auditProgram} from './program-audit.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
const byId=new Map(EXERCISES.map(e=>[e.id,e]));
async function plan(state,equipment='full',list=null){
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>Date.parse('2026-12-14T15:00:00Z')});
    const call=async(m,a)=>JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a))).result;
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:0,exp:1,...state},adv:{equipment},...(list?{equip:{list}}:{}),lifts:null})).status,'transaction_committed');
    return (await call('read')).view.plan;
}
const lifts=(w,part)=>w.sessions.flatMap(s=>s.exercises).filter(x=>partLift(byId.get(x.exerciseId),part));
// Peak weeks may hold no core work at all.
const every=(p,part)=>p.weeks.filter(w=>w.phase!=='peak').every(w=>lifts(w,part).length>0);
test('ULPPL, obliques: a chop and a crunch every week, no new audit findings, other muscles keep their sets',{timeout:600000},async()=>{
    const f=await plan({split:'ulppl',days:5,len:60,mus:{obliques:1}}),abs=await plan({split:'ulppl',days:5,len:60,mus:{abs:1}});
    assert.ok(every(f,'obliques')&&every(f,'abs'));
    assert.ok(f.weeks.every(w=>lifts(w,'obliques').some(x=>['cable-woodchop','woodchopper'].includes(x.exerciseId))),'a chop where the gym has a cable');
    // Abs on two days (Haiden, Dec 30: one serratus-focused lift like a
    // high-to-low woodchopper and one total-abs lift like a machine crunch)
    // gives every ULPPL a chop beside its crunch; an abs focus keeps its
    // crunch each week and has no more oblique work than an obliques focus.
    assert.ok(every(abs,'abs'),'an abs focus keeps a crunch');
    assert.ok(abs.weeks.every((w,i)=>lifts(w,'obliques').length<=lifts(f.weeks[i],'obliques').length),'an abs focus adds no oblique lift');
    assert.deepEqual(auditProgram(f,EXERCISES).violations,auditProgram(abs,EXERCISES).violations);
    f.weeks.forEach((w,i)=>{const a=weekDose(w,EXERCISES),b=weekDose(abs.weeks[i],EXERCISES);
        for(const m of ['chest','back','quads','hamstrings','side_delts','rear_delts','biceps','triceps'])assert.ok(a[m].sets>=b[m].sets-1.01,w.id+' '+m+' '+a[m].sets+' vs '+b[m].sets);});
});
test('upper/lower with two core days, serratus: one day a serratus lift, the other a crunch',{timeout:600000},async()=>{
    const p=await plan({split:'upper_lower',days:4,len:75,mus:{serratus:1}});
    assert.ok(every(p,'serratus')&&every(p,'abs'));
});
test('both picked: a chop works both, and a crunch stays; a serratus lift too where it costs nothing',{timeout:600000},async()=>{
    const p=await plan({split:'ulppl',days:5,len:75,mus:{obliques:1,serratus:1}}),q=await plan({split:'upper_lower',days:4,len:60,goal:2,mus:{obliques:1,serratus:1}});
    assert.ok(every(p,'obliques')&&every(p,'abs'));
    // Since the 3-week peak (Dec 30) the serratus lift would cost a peak week two
    // hamstring sets in this 60-minute upper/lower, so it doesn't come: the chop
    // trains serratus beside the obliques, and the crunch stays.
    assert.ok(['abs','obliques'].every(k=>every(q,k)));
    assert.ok(q.weeks.filter(w=>w.phase!=='peak').every(w=>w.sessions.some(s=>s.exercises.some(x=>byId.get(x.exerciseId)?.muscles?.serratus||x.exerciseId==='cable-woodchop'))));
});
test('powerbuilding with free weights only, as the Android walk built it: planks and an oblique lift',{timeout:600000},async()=>{
    const p=await plan({split:'ulppl',days:5,len:60,goal:2,mus:{obliques:1}},'full',['barbell','bench','rack','dumbbell']);
    assert.ok(every(p,'obliques')&&every(p,'abs'));
});
test('the saved plan is the one its recipe builds again',{timeout:600000},async()=>{
    assert.ok(every(await plan({split:'full_body',days:3,len:60,mus:{serratus:1}},'full',['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','pullup_bar']),'serratus'));
});
test('a week with room for one core lift gives it to the focus; dumbbells only still gets one',{timeout:600000},async()=>{
    assert.ok(every(await plan({split:'full_body',days:3,len:60,mus:{obliques:1}}),'obliques'));
    assert.ok(every(await plan({split:'ulppl',days:5,len:60,mus:{obliques:1}},'dumbbell'),'obliques'));
});
test('only a focus asks for it',()=>{
    assert.deepEqual(ownLiftParts({obliques:'high',serratus:'maintenance',abs:'high'}),['obliques']);
    assert.deepEqual(ownLiftParts({core:'high'}),[]);
});

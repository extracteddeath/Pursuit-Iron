// A lift swapped right from Today, for the next workout alone (today-swap.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const ULPPL={state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:75,mus:{}},adv:{equipment:'full'}};
async function engine(){
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    return async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
}
const names=async call=>{
    const t=await call('today'),pw=await call('planWeeks'),pv=await call('sessionPreview');
    const day=pw.weeks.flatMap(w=>w.days).find(d=>d.next);
    return {today:t.model.outline.map(x=>x.exerciseId),plan:day.preview.map(x=>x.exerciseId),workout:pv.lifts.map(x=>x.exerciseId),outline:t.model.outline};
};
const programLifts=ed=>JSON.stringify(ed.days.map(d=>d.rows.map(r=>r.exerciseId)));

test('swaps in the first workout of a week show everywhere, leave the program alone, and undo',{timeout:1800000},async()=>{
    const call=await engine();
    assert.equal((await call('createPlanFromDraft',ULPPL)).status,'transaction_committed');
    const before=await names(call),program=programLifts(await call('programEditor'));
    const open=before.outline.filter(x=>x.swap&&!x.main);
    assert.ok(open.length>=2,'accessory lifts can be swapped: '+JSON.stringify(before.outline));
    for(const x of before.outline.filter(x=>!x.swap))assert.notEqual((await call('swapOptions',{slotId:x.slotId})).options.length>0,true,x.name+' has no swaps, so no button');
    const main=before.outline.find(x=>x.main);
    assert.ok(main.swap,'a main lift has its own versions: '+main.name);
    const want=[...before.today],undos=[];
    for(const lift of open.slice(0,2)){
        const o=(await call('swapOptions',{slotId:lift.slotId})).options;
        assert.ok(o.length,lift.name);
        const r=await call('swapTodayLift',{slotId:lift.slotId,exerciseId:o[0].exerciseId});
        assert.equal(r.status,'today_lift_swapped',JSON.stringify(r));
        assert.match(r.text,/for this workout only$/);
        want[want.indexOf(lift.exerciseId)]=o[0].exerciseId;undos.push(r.undo);
        const now=await names(call);
        assert.deepEqual(now.today,want);assert.deepEqual(now.plan,want);assert.deepEqual(now.workout,want);
        assert.equal(now.outline.find(x=>x.slotId===lift.slotId).swapped,lift.name);
    }
    assert.equal(programLifts(await call('programEditor',{weekId:(await call('planWeeks')).weeks[1].id})).length>0,true);
    const wk2=(await call('planWeeks')).weeks[1].days[0].preview.map(x=>x.exerciseId);
    assert.deepEqual(wk2,before.plan,'next week keeps the program\'s lifts');
    // The swapped lift offers the program's own first.
    const back=(await call('swapOptions',{slotId:open[0].slotId})).options[0];
    assert.equal(back.planned,true);assert.equal(back.exerciseId,open[0].exerciseId);
    // Undo the second; the first stays.
    assert.equal((await call('swapTodayLift',undos[1])).status,'today_lift_swapped');
    want[want.indexOf(want.find((id,i)=>id!==before.today[i]&&before.today[i]===open[1].exerciseId))]=open[1].exerciseId;
    const now=await names(call);
    assert.deepEqual(now.today,want);assert.deepEqual(now.workout,want);
    // The workout does it, and the rest of the program is as it was.
    const live=await call('startWorkout');
    assert.equal(live.status,'workout_ready',JSON.stringify(live).slice(0,300));
    const lifts=live.lifts??live.exercises;
    assert.deepEqual(lifts.map(x=>x.exerciseId),want,'the started workout has the swapped lift');
    assert.equal((await call('swapTodayLift',undos[0])).status,'today_lift_not_swapped','not once the workout has started');
    const row=lifts.flatMap(l=>l.sets??l.rows).find(r=>r.status==='pending'||r.done===false)??lifts[0].sets[0];
    const set=await call('logSet',{rowId:row.rowId??row.id,load:50,reps:8,rir:2});
    assert.equal(set.status,'workout_ready',JSON.stringify(set).slice(0,300));
    assert.equal((await call('finishWorkout')).status,'workout_finished');
    const pw=await call('planWeeks');
    assert.deepEqual(pw.weeks[1].days[0].preview.map(x=>x.exerciseId),before.plan);
    assert.equal(typeof program,'string');
    // And a later day of the same week, now under way.
    const t=await names(call);let l,o;
    for(l of t.outline.filter(x=>x.swap)){const r=await call('swapOptions',{slotId:l.slotId});o=r.options[0];if(o)break;console.log('#none',l.name,JSON.stringify(r));}
    const s=await call('swapTodayLift',{slotId:l.slotId,exerciseId:o.exerciseId});
    assert.equal(s.status,'today_lift_swapped',JSON.stringify(s));
    const u=await names(call);
    assert.ok(u.today.includes(o.exerciseId)&&u.plan.includes(o.exerciseId)&&u.workout.includes(o.exerciseId));
    assert.equal((await call('swapTodayLift',s.undo)).status,'today_lift_swapped');
    assert.deepEqual((await names(call)).today,t.today);
});

test('a lift whose sets were changed in the editor can still be swapped for one workout',{timeout:1800000},async()=>{
    const call=await engine();
    assert.equal((await call('createPlanFromDraft',ULPPL)).status,'transaction_committed');
    const ed=await call('programEditor'),d=ed.days[0],row=d.rows.find(r=>r.can.targets&&r.can.swap);
    const e=await call('setProgramTargets',{weekId:ed.weekId,dayId:d.dayId,slotId:row.slotId,sets:row.sets+1,reps:row.reps,rir:row.rir});
    assert.equal(e.status,'program_changed',JSON.stringify(e));
    const l=(await call('today')).model.outline.find(x=>x.slotId===row.slotId);
    assert.equal(l.swap,true);
    const o=(await call('swapOptions',{slotId:row.slotId})).options[0];
    const s=await call('swapTodayLift',{slotId:row.slotId,exerciseId:o.exerciseId});
    assert.equal(s.status,'today_lift_swapped',JSON.stringify(s));
    const now=await names(call),at=now.outline.find(x=>x.slotId===row.slotId);
    assert.equal(at.exerciseId,o.exerciseId);assert.match(at.dose,new RegExp('^'+(row.sets+1)+' '));
    const live=await call('startWorkout');
    assert.equal(live.status,'workout_ready',JSON.stringify(live).slice(0,300));
    assert.deepEqual((live.lifts??live.exercises).map(x=>x.exerciseId),now.today);
});

test('a program run by Auto Coach takes a swap for one workout too',{timeout:1800000},async()=>{
    const call=await engine();
    assert.equal((await call('createPlanFromDraft',{...ULPPL,state:{...ULPPL.state,kind:2,goal:0}})).status,'transaction_committed');
    assert.equal((await call('today')).model.coach,'Auto');
    for(const which of ['planned','under way']){
        const before=await names(call);let l,o;
        for(l of before.outline.filter(x=>x.swap)){o=(await call('swapOptions',{slotId:l.slotId})).options[0];if(o)break;}
        assert.ok(o,which+' '+JSON.stringify(before.outline));
        const s=await call('swapTodayLift',{slotId:l.slotId,exerciseId:o.exerciseId});
        assert.equal(s.status,'today_lift_swapped',which+' '+JSON.stringify(s));
        const now=await names(call);
        assert.ok(now.today.includes(o.exerciseId)&&now.plan.includes(o.exerciseId)&&now.workout.includes(o.exerciseId));
        const live=await call('startWorkout'),lifts=live.lifts??live.exercises;
        assert.deepEqual(lifts.map(x=>x.exerciseId),now.today,which);
        const row=lifts[0].sets[0];
        await call('logSet',{rowId:row.rowId??row.id,load:50,reps:8,rir:2});
        assert.equal((await call('finishWorkout')).status,'workout_finished',which);
    }
});

test('a swap for the program changes this workout and the weeks after it, and undoes',{timeout:1800000},async()=>{
    const call=await engine();
    assert.equal((await call('createPlanFromDraft',ULPPL)).status,'transaction_committed');
    const weekLifts=async()=>(await call('planWeeks')).weeks.map(w=>w.days.map(d=>d.preview.map(x=>x.exerciseId)));
    const swapOne=async()=>{
        const before=await names(call),weeks=await weekLifts();
        for(const lift of before.outline.filter(x=>x.swap)){
            const o=await call('swapOptions',{slotId:lift.slotId});assert.equal(o.program,true);
            for(const pick of o.options.slice(0,3)){
                const r=await call('swapTodayLift',{slotId:lift.slotId,exerciseId:pick.exerciseId,scope:'program'});
                if(r.status!=='today_lift_swapped'){assert.ok(r.why,'a refusal says why');assert.deepEqual(await weekLifts(),weeks,'and changes nothing');continue;}
                return {before,weeks,lift,pick,r};
            }
        }
        assert.fail('no lift could be swapped in the program');
    };
    // Before anything is done, then again in a week under way.
    for(let day=0;day<2;day++){
        const {before,weeks,lift,pick,r}=await swapOne(),now=await names(call),after=await weekLifts();
        assert.match(r.text,/ in your program, weeks? \d/);
        const want=before.today.map(id=>id===lift.exerciseId?pick.exerciseId:id);
        assert.deepEqual(now.today,want);assert.deepEqual(now.plan,want);assert.deepEqual(now.workout,want);
        // A main lift's new version has its own slot.
        const row=now.outline.find(x=>x.exerciseId===pick.exerciseId);
        assert.ok(!row.swapped,'it is the program\'s lift now');
        assert.ok(after[1].flat().includes(pick.exerciseId),'week 2 has it');assert.notDeepEqual(after[1],weeks[1]);
        const u=await call('swapTodayLift',r.undo);
        assert.equal(u.status,'today_lift_swapped',JSON.stringify(u));
        assert.deepEqual(await weekLifts(),weeks,'undo puts every week back');
        assert.deepEqual((await names(call)).workout,before.workout);
        // The swap again, so the workout does it.
        assert.equal((await call('swapTodayLift',{slotId:lift.slotId,exerciseId:pick.exerciseId,scope:'program'})).status,'today_lift_swapped');
        const live=await call('startWorkout'),lifts=live.lifts??live.exercises;
        assert.deepEqual(lifts.map(x=>x.exerciseId),want);
        for(const x of lifts)for(const row of x.sets??x.rows)await call('logSet',{rowId:row.rowId??row.id,load:50,reps:8,rir:2});
        assert.equal((await call('finishWorkout')).status,'workout_finished');
    }
});

// Haiden's app, Dec 29: a home gym's block changes some lifts from week to week,
// and a lift that wasn't in every week was refused ("Unissued block swap required.").
test('a lift that is only in some weeks of its block can be swapped in the program',{timeout:600000},async()=>{
    const call=await engine(),B=(phase,weeks)=>({phase,weeks,deload:true});
    assert.equal((await call('createPlanFromDraft',{state:{...ULPPL.state,len:60},adv:{equipment:'home'},
        blocks:[B('hypertrophy_accumulation',6),B('strength_accumulation',5),B('peak',3)]})).status,'transaction_committed');
    const block=async()=>{const p=(await call('read')).view.plan;return p.weeks.filter(w=>w.blockId===p.weeks[0].blockId).map(w=>w.sessions[0].exercises);};
    // Since build 1190 this plan keeps its lifts week to week (its peak's speed
    // primer no longer fails the Builder construction), so no lift is left out
    // of a week; the swap still has to reach every week that holds the lift.
    const rows=await block(),lift=rows[0].find(e=>e.sets&&rows.some(w=>!w.some(x=>x.slotId===e.slotId)))??
        rows[0].find(e=>e.sets&&e.prescription.role==='hypertrophy_isolation');
    assert.ok(lift,'a lift to swap');
    const has=w=>w.some(e=>e.slotId===lift.slotId),o=await call('swapOptions',{slotId:lift.slotId});assert.equal(o.program,true);
    const to=o.options[0].exerciseId,r=await call('swapTodayLift',{slotId:lift.slotId,exerciseId:to,scope:'program'});
    assert.equal(r.status,'today_lift_swapped',JSON.stringify(r));
    const now=await block();
    now.forEach((w,i)=>has(rows[i])?assert.equal(w.find(e=>e.slotId===lift.slotId).exerciseId,to):assert.deepEqual(w,rows[i],'a week without it stays'));
    const weeks=rows.flatMap((w,i)=>has(w)?[i+1]:[]);
    // Every week that holds it is named, one by one or as a run ("weeks 1 to 6").
    for(const n of [weeks[0],weeks.at(-1)])assert.match(r.text,new RegExp('\\b'+n+'\\b'));
    assert.equal((await call('swapTodayLift',r.undo)).status,'today_lift_swapped');
    assert.deepEqual(await block(),rows);
});

test('a workout planned for a later weekday offers the same swaps as one due today',async()=>{
    const call=await engine();
    assert.equal((await call('createPlanFromDraft',ULPPL)).status,'transaction_committed');
    const lift=(await names(call)).outline.find(x=>x.swap&&!x.main),list=async()=>(await call('swapOptions',{slotId:lift.slotId})).options.map(o=>o.exerciseId);
    const due=await list();assert.ok(due.length);
    // Dec 14 is a Monday: with these days it is a rest day.
    assert.equal((await call('changeSchedule',{action:'weekdays',weekdays:[1,2,3,4,5]})).status,'schedule_changed');
    assert.equal((await call('schedule')).canStart,false);
    assert.deepEqual(await list(),due);
    assert.equal((await call('swapTodayLift',{slotId:lift.slotId,exerciseId:due[0]})).status,'today_lift_swapped');
});

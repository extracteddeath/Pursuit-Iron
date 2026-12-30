import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {changeMainLift,mainLiftVersions} from './main-lift-versions.mjs';
import {builderLiftChoices} from './builder-guide.mjs';
import {placeLifts} from './main-lifts.mjs';
import {createSharedEngine} from './shared-host.mjs';

const off={on:false,imp:'normal',n:1,first:0,variant:0},bench=(first,variant,n=2)=>({bench:{on:true,imp:'normal',n,first,variant},squat:off,deadlift:off,ohp:off});
const roles=a=>a.map(x=>[x.dayId,x.exerciseId,x.role,x.sets]);

test('either bench of the week can be the incline one, and the flat one trains heaviest',()=>{
    assert.deepEqual(roles(placeLifts('ulppl',5,bench(1,0)).anchors),[['d1','inc-bb-bench','secondary_strength',3],['d3','barbell_bench','primary_strength',4]]);
    assert.deepEqual(roles(placeLifts('ulppl',5,bench(0,1)).anchors),[['d1','barbell_bench','primary_strength',4],['d3','inc-bb-bench','secondary_strength',3]]);
    const m=builderLiftChoices({state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:75,mus:{}},adv:{equipment:'full'},lifts:bench(1,0)}),b=m.lifts[0];
    assert.deepEqual(b.versions,[{key:'first',label:'Day 1 · Upper'},{key:'variant',label:'Day 3 · Push'}]);
    assert.equal(b.note,'The flat day trains heaviest: Day 3 · Push.');
    assert.equal(m.summary,'Bench press 2× (incline, flat)');
    // Lifts saved before the first one had a choice are flat.
    const {first,...old}=bench(0,1).bench;
    assert.equal(placeLifts('ulppl',5,{...bench(0,1),bench:old}).anchors[0].exerciseId,'barbell_bench');
});
test('changing one version moves only that day',()=>{
    const a=placeLifts('ulppl',5,bench(0,0)).anchors,d1={dayId:'d1',from:'barbell_bench',to:'inc-bb-bench'};
    assert.deepEqual(roles(changeMainLift(a,d1)),[['d1','inc-bb-bench','secondary_strength',4],['d3','barbell_bench','primary_strength',3]]);
    assert.deepEqual(changeMainLift(changeMainLift(a,d1),{dayId:'d1',from:'inc-bb-bench',to:'barbell_bench'}),a);
    assert.equal(changeMainLift(a,{...d1,dayId:'d2'}),null);
    assert.equal(changeMainLift(a,{...d1,to:'back_squat'}),null);
    assert.deepEqual(mainLiftVersions('barbell_bench'),['inc-bb-bench','cgbp']);
});
test('Today changes a bench to incline for the rest of the program, and back',{timeout:600000},async()=>{
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:2,exp:1,split:'ulppl',days:5,len:75,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    const day=async i=>(await call('read')).view.plan.weeks.map(w=>[w.phase,w.sessions[i].exercises.map(x=>x.exerciseId)]);
    const was=await day(0),push=await day(2),slotId=(await call('today')).model.outline[0].slotId;
    assert.equal(was[0][1][0],'barbell_bench');
    const o=await call('swapOptions',{slotId});
    assert.deepEqual(o.options.map(x=>x.exerciseId),['inc-bb-bench','cgbp']);
    const r=await call('swapTodayLift',{slotId,exerciseId:'inc-bb-bench',scope:'program'});
    assert.equal(r.status,'today_lift_swapped',JSON.stringify(r));
    assert.match(r.text,/^Incline Barbell Press in your program, weeks 1 to \d+\. Peak weeks keep Barbell Bench Press\.$/);
    const now=await day(0);
    // The same day trains incline in every block but the peak, with its other lifts.
    now.forEach(([phase,ids],w)=>assert.deepEqual(ids,phase==='peak'?was[w][1]:was[w][1].map(id=>id==='barbell_bench'?'inc-bb-bench':id),'week '+(w+1)));
    assert.deepEqual(await day(2),push);
    assert.equal((await call('swapTodayLift',r.undo)).status,'today_lift_swapped');
    assert.deepEqual(await day(0),was);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {changeMainLift,mainLiftVersions,mainLiftVersionsIn} from './main-lift-versions.mjs';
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
test('a version the program leaves out, or this gym has no equipment for, is not offered',()=>{
    const plan={constructionRecipe:{kind:'automatic'}},e={exerciseId:'barbell_bench',prescription:{role:'primary_strength'}};
    const week=p=>({constructionLimits:{swapPolicy:{equipment:['barbell','bench','rack'],excludedExerciseIds:[],allowBodyweight:true,...p}}});
    assert.deepEqual(mainLiftVersionsIn(plan,week({}),'d1',e),['inc-bb-bench','cgbp']);
    assert.deepEqual(mainLiftVersionsIn(plan,week({excludedExerciseIds:['inc-bb-bench']}),'d1',e),['cgbp']);
    assert.deepEqual(mainLiftVersionsIn(plan,week({dayEquipment:[{dayId:'d1',equipment:['dumbbell']}]}),'d1',e),[]);
    assert.deepEqual(mainLiftVersionsIn({...plan,continuous:{}},week({}),'d1',e),[]);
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
    // The other bench becomes primary. Only its prescribed lighter back-off
    // may be added to Push, with the original unrelated lifts intact.
    const updated=(await call('read')).view.plan;
    for(const [i,w] of updated.weeks.entries()){
        const rows=w.sessions[2].exercises,extra=rows.filter(e=>!push[i][1].includes(e.exerciseId));
        assert.deepEqual(rows.filter(e=>!extra.includes(e)).map(e=>e.exerciseId),push[i][1]);
        assert.ok(extra.length<=1);
        for(const e of extra){
            assert.equal(w.phase,'strength_accumulation');
            assert.deepEqual(e.prescription.backoffStart,{slotId:rows[0].slotId,permille:900});
            assert.equal(e.sets,2);assert.ok(e.prescription.rir>=2);
        }
        assert.equal(w.audit.status,'pass');
    }
    assert.equal((await call('swapTodayLift',r.undo)).status,'today_lift_swapped');
    assert.deepEqual(await day(0),was);assert.deepEqual(await day(2),push);
});

// Haiden, Dec 29: the first or second bench can be another version. Close-grip
// trains the chest less, which this week's chest minimum refused.
test('Today takes a version that trains a muscle less this week, and the workout is done with it',async()=>{
    const equipment=['barbell','bench','rack','dumbbell','pullup_bar'];
    let raw=null,clock=Date.parse('2026-12-29T15:00:00Z');
    const opts={today:'2026-12-29',newId:randomUUID,now:()=>clock+=2000},e=await createSharedEngine(opts);
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.saved)raw=r.saved;assert.ok(!r.error,m+' '+r.error+' '+r.message);return r.result;};
    await call('registerHostGym',{id:'home',label:'Home',unit:'lb',equipment,barbell:{barWeight:45,platePairs:[45,25,10,5,2.5].map(weight=>({weight,pairs:4}))},dumbbells:{minimum:5,maximum:75,increment:5}});
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:60,mus:{}},adv:{blockWeeks:6},equip:{list:equipment}})).status,'transaction_committed');
    const slotId=(await call('read')).view.nextSession.session.exercises[0].slotId;
    const r=await call('swapTodayLift',{slotId,exerciseId:'cgbp',scope:'today'});
    assert.equal(r.status,'today_lift_swapped',JSON.stringify(r));
    // Another lift of the same day still swaps.
    const other=(await call('read')).view.nextSession.session.exercises.find(x=>x.prescription.role==='hypertrophy_isolation'),more=(await call('swapOptions',{slotId:other.slotId})).options[0];
    if(more)assert.equal((await call('swapTodayLift',{slotId:other.slotId,exerciseId:more.exerciseId,scope:'today'})).status,'today_lift_swapped');
    const n=(await call('read')).view.nextSession;
    assert.equal(n.session.exercises.find(x=>x.slotId===slotId).exerciseId,'cgbp');
    let w=await call('startWorkout',{});assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    assert.equal(w.exercises.find(x=>x.slotId===slotId).exerciseId,'cgbp');
    for(const x of w.exercises)for(const s of x.sets)await call('logSet',{rowId:s.rowId,load:s.target.load??50,reps:s.target.reps??10,rir:2});
    assert.equal((await call('finishWorkout')).status,'workout_finished');
    // The other app opens the same program, on its next workout.
    const o=await createSharedEngine({...opts,raw}),v=JSON.parse(await o.call('read',null)).result.view;
    assert.notEqual(v.nextSession.session.dayId,n.session.dayId);
});

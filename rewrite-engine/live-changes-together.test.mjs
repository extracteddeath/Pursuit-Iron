// Haiden, Dec 29: a lift added mid-workout closed every other lift's Swap. What
// else changed in a workout is no reason to refuse a swap: these are the mixes
// a lifter makes, each reopened in a second engine (the other app), undone or
// finished, and read back from history.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable','pullup_bar'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};
const PLAN={name:'M',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:75,barbellCap:2,equipment:GYM.equipment,
    musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:true,includeWarmups:false,automaticPairing:'none',
    strengthStyle:'straight_curve',split:'upper_lower',count:4,excludedExerciseIds:[],phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]};
const near=(o,n=60)=>o.anyWeight||!o.loads?.length?n:o.loads.reduce((b,x)=>Math.abs(x-n)<Math.abs(b-n)?x:b,o.loads[0]);

// One program with one workout done, saved once; each test opens its own copy.
let saved;
async function ready(plan=PLAN,done=1){
    let raw=null,clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.saved)raw=r.saved;if(r.error)throw Error(r.error+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    const c=await call('createPlanFromChoices',plan);assert.equal(c.status,'transaction_committed',JSON.stringify(c).slice(0,300));
    for(let n=0;n<done;n++){
        const ex=(await call('read')).view.nextSession.session.exercises;
        const r=await call('recordWorkout',{exercises:ex.map(x=>({slotId:x.slotId,sets:Array.from({length:x.sets},(_,i)=>({position:i+1,
            load:x.prescription.loadingMode==='external_load'?100:0,reps:x.prescription.reps[0],rir:2}))}))});
        assert.equal(r.status,'workout_recorded',JSON.stringify(r).slice(0,300));
    }
    return raw;
}
async function open(raw){
    let clock=Date.parse('2026-12-15T15:00:00Z');
    const opts={today:'2026-12-15',newId:randomUUID,now:()=>clock};
    const e=await createSharedEngine({...opts,raw});
    const call=async(m,a)=>{clock+=2000;const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.saved)raw=r.saved;if(r.error)throw Error(m+': '+r.error+' '+r.message);return r.result;};
    const ok=(w,label)=>{assert.equal(w.status,'workout_ready',label+' '+JSON.stringify(w).slice(0,400));return w;};
    const shape=w=>w.exercises.map(x=>[x.slotId,x.exerciseId,x.sets.map(s=>[s.status,s.done?.load??null])]);
    // Every step is what the other app shows too.
    const same=async(w,label)=>{const o=await createSharedEngine({...opts,raw});
        assert.deepEqual(shape(JSON.parse(await o.call('workout',null)).result),shape(w),label+': the same in the other app');return w;};
    const add=async(pick=()=>true)=>{const o=await call('workoutAddOptions');assert.equal(o.status,'add_options_ready',JSON.stringify(o).slice(0,300));
        const x=o.options.find(pick);assert.ok(x,'a lift to add');
        const w=await same(ok(await call('addToWorkout',{exerciseId:x.exerciseId,load:near(x),sets:3,reps:10,rir:2}),'added '+x.exerciseId),'added');
        return {w,id:x.exerciseId,slotId:w.exercises.find(e=>e.exerciseId===x.exerciseId).slotId};};
    const options=async slotId=>{const o=await call('workoutSwapOptions',{slotId});assert.equal(o.status,'swap_options_ready',slotId+' '+JSON.stringify(o).slice(0,300));return o.options;};
    // The first of these lifts with something to swap to, swapped.
    const swap=async slots=>{for(const slotId of [slots].flat()){const [x]=await options(slotId);if(!x)continue;
        const w=await same(ok(await call('swapInWorkout',{slotId,exerciseId:x.exerciseId,load:near(x)}),'swapped '+slotId),'swapped');
        return {w,id:x.exerciseId,from:slotId,slotId:w.exercises.find(e=>e.exerciseId===x.exerciseId).slotId};}
        assert.fail('nothing to swap to');};
    const lift=(w,slotId)=>w.exercises.find(x=>x.slotId===slotId);
    const log=async(slotId,n=1,extra={})=>{let w=await call('workout');for(let i=0;i<n;i++){
        const x=lift(w,slotId).sets.find(s=>s.kind==='working'&&s.status==='pending');
        w=ok(await call('logSet',{rowId:x.rowId,load:x.target.load??60,reps:x.target.reps??10,rir:2,...extra}),'logged '+slotId);}return w;};
    const finish=async()=>{const r=await call('finishWorkout');assert.equal(r.status,'workout_finished',JSON.stringify(r));
        const h=await call('readHistory',{workspaceRevision:(await call('read')).workspaceRevision,limit:1});
        // exercise id → sets done, as history has it.
        const done=new Map();for(const r of h.workouts[0].rows)if(r.kind==='working'&&r.status==='performed')done.set(r.identity.exerciseId,(done.get(r.identity.exerciseId)??0)+1);
        // The next workout still starts.
        const n=await call('startWorkout',{loads:Object.fromEntries((await call('read')).view.nextSession.session.exercises.map(x=>[x.slotId,60]))});
        assert.equal(n.status,'workout_ready',JSON.stringify(n).slice(0,300));
        return done;};
    const w=ok(await call('startWorkout',{loads:Object.fromEntries((await call('read')).view.nextSession.session.exercises.map(x=>[x.slotId,60]))}),'started');
    return {call,ok,same,add,options,swap,lift,log,finish,w,planned:w.exercises.map(x=>x.slotId)};
}
const fresh=async()=>open(saved??=await ready());

test('add a lift, then swap others: planned ones, and the added one itself',{timeout:600000},async()=>{
    const t=await fresh(),plain=[];
    for(const id of t.planned)plain.push((await t.options(id)).map(x=>x.exerciseId));
    const a=await t.add();
    // Adding took nothing away from any other lift's list but the lift added.
    for(const [i,id] of t.planned.entries())assert.deepEqual((await t.options(id)).map(x=>x.exerciseId),plain[i].filter(x=>x!==a.id),id);
    const one=await t.swap(t.planned),two=await t.swap(t.planned.filter(x=>x!==one.from));
    const own=await t.swap(a.slotId);
    assert.ok(!own.w.exercises.some(x=>x.slotId===a.slotId&&x.sets.some(s=>s.status==='pending')),'the added lift gave its sets away');
    assert.equal(t.lift(own.w,own.slotId).sets.length,3);
    for(const x of [one,two,own])await t.log(x.slotId,2);
    const done=await t.finish();
    assert.deepEqual([...done],[one,two,own].map(x=>[x.id,2]).sort((a,b)=>[...done.keys()].indexOf(a[0])-[...done.keys()].indexOf(b[0])));
});

test('swap, then add, twice over; two adds then a swap',{timeout:600000},async()=>{
    const t=await fresh(),one=await t.swap(t.planned),a=await t.add(),b=await t.add(x=>x.exerciseId!==a.id&&x.anyWeight!==true&&!/barbell/.test(x.exerciseId));
    const two=await t.swap(t.planned.filter(x=>x!==one.from)),c=await t.add();
    assert.equal(new Set([a.id,b.id,c.id,one.id,two.id]).size,5);
    for(const x of [one,a,b,two,c])await t.log(x.slotId);
    const done=await t.finish();
    assert.deepEqual([...done.keys()].sort(),[one,a,b,two,c].map(x=>x.id).sort());
});

test('a half-done lift keeps what was logged, whatever else changed',{timeout:600000},async()=>{
    const t=await fresh(),a=await t.add(),slot=await (async()=>{for(const id of t.planned)if((await t.options(id)).length)return id;})();
    const first=t.lift(t.w,slot).exerciseId,sets=t.lift(t.w,slot).sets.length;
    await t.log(slot,1,{load:60,reps:7});
    const s=await t.swap(slot);
    assert.equal(t.lift(s.w,s.slotId).sets.length,sets-1);
    await t.log(a.slotId);const half=await t.swap(a.slotId);
    assert.equal(t.lift(half.w,half.slotId).sets.length,2,'an added lift swaps its last two sets');
    await t.log(s.slotId,sets-1);await t.log(half.slotId,2);
    const done=await t.finish();
    assert.deepEqual([done.get(first),done.get(s.id),done.get(a.id),done.get(half.id)],[1,sets-1,1,2]);
});

test('a swapped lift can be swapped again, and one planned slot follows it',{timeout:600000},async()=>{
    const t=await fresh(),one=await t.swap(t.planned);
    await t.log(one.slotId);
    // Android asks by the planned lift's slot, the web by the lift on screen.
    const again=await t.swap(one.from);
    assert.notEqual(again.id,one.id);
    await t.log(again.slotId);
    const done=await t.finish();
    assert.deepEqual([done.get(one.id),done.get(again.id)],[1,1]);
});

test('Undo takes back any swap that has no set yet, not only the last change',{timeout:600000},async()=>{
    const t=await fresh(),shape=w=>w.exercises.map(x=>[x.slotId,x.sets.map(s=>s.status)]);
    const one=await t.swap(t.planned),two=await t.swap(t.planned.filter(x=>x!==one.from)),a=await t.add();
    let w=await t.same(t.ok(await t.call('undoSwapInWorkout',{slotId:one.from}),'undone'),'undone');
    assert.ok(t.lift(w,one.from).sets.every(s=>s.status==='pending'),'its own sets are back');
    assert.ok(!w.exercises.some(x=>x.slotId===one.slotId)&&w.exercises.some(x=>x.slotId===two.slotId)&&w.exercises.some(x=>x.slotId===a.slotId));
    // And swapped again after it.
    const back=await t.swap(one.from);
    await t.log(two.slotId);
    assert.equal((await t.call('undoSwapInWorkout',{slotId:two.from})).status,'workout_not_changed','a set done as the new lift stays');
    t.ok(await t.call('undoSwapInWorkout',{slotId:back.slotId}),'undone by the new lift');
    // The added lift's swap comes back the same way.
    const own=await t.swap(a.slotId);
    w=t.ok(await t.call('undoSwapInWorkout',{slotId:own.slotId}),'undone');
    assert.ok(t.lift(w,a.slotId).sets.every(s=>s.status==='pending'));
    assert.deepEqual(shape(w).filter(([id])=>t.planned.includes(id)&&id!==two.from),shape(t.w).filter(([id])=>id!==two.from));
});

test('with a lift left out, a warm-up added or a sore spot logged, a lift still swaps',{timeout:600000},async()=>{
    const t=await open(await ready(PLAN,4));
    const ev=async(type,extra)=>{const s=await t.call('read'),a=s.view.activeWorkout;return t.call('event',{workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,type,...extra});};
    const swappable=[];for(const id of t.planned)if((await t.options(id)).length)swappable.push(id);
    assert.equal((await ev('edit_live_roster',{rosterChange:{action:'omit',slotId:swappable.at(-1)}})).status,'training_ready');
    assert.equal((await t.call('workoutSwapOptions',{slotId:swappable.at(-1)})).reason,'LIVE_SUBSTITUTION_PROTECTED_SLOT');
    // A warm-up set of the lift's own goes with it when it is swapped.
    const lift=swappable.find(id=>t.lift(t.w,id).sets[0].target.load>20)??swappable[0],w=t.lift(t.w,lift).sets[0].target;
    const warm=await ev('edit_manual_warmup',{warmupChange:{action:'add',slotId:lift,target:{load:Math.max(20,Math.round((w.load??0)/10)*5),reps:8,rir:null,restSeconds:60,unit:w.unit}}});
    assert.equal(warm.status,'training_ready',JSON.stringify(warm).slice(0,300));
    const s=await t.swap(lift);
    assert.ok(t.lift(s.w,lift).sets.every(x=>x.status==='skipped'));
    const rest=swappable.slice(0,-1).filter(id=>id!==lift);
    // A sore spot in the journal: the Hurt sheet offers this very swap.
    assert.equal((await t.call('reportInjury',{region:'shoulder',level:'sore',impact:'monitor',note:'During',onset:'2026-12-15'})).status,'injury_saved');
    const h=await t.swap(rest);
    await t.log(s.slotId);await t.log(h.slotId);
    const done=await t.finish();
    assert.deepEqual([done.get(s.id),done.get(h.id)],[1,1]);
});

test('a workout started with a swap, and one in a strength block, still swap and add',{timeout:600000},async()=>{
    const raw=saved??=await ready();
    // Swapped on Today, for this workout alone, then started.
    const e=await createSharedEngine({raw,today:'2026-12-15',newId:randomUUID,now:()=>Date.parse('2026-12-15T14:00:00Z')});
    let kept=raw;const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.saved)kept=r.saved;if(r.error)throw Error(r.error);return r.result;};
    let slot,to;for(const x of (await call('read')).view.nextSession.session.exercises){const o=await call('swapOptions',{slotId:x.slotId});if(o.options.length){slot=x.slotId;to=o.options[0];break;}}
    assert.equal((await call('swapTodayLift',{slotId:slot,exerciseId:to.exerciseId})).status,'today_lift_swapped');
    const t=await open(kept);
    assert.equal(t.lift(t.w,slot).exerciseId,to.exerciseId);
    const s=await t.swap(t.planned.filter(x=>x!==slot)),a=await t.add(),again=await t.swap(slot);
    for(const x of [s,a,again])await t.log(x.slotId);
    const done=await t.finish();
    assert.deepEqual([done.get(s.id),done.get(a.id),done.get(again.id)],[1,1,1]);
    const p=await open(await ready({...PLAN,mainLifts:'strength',phases:[{phase:'strength_accumulation',weeks:4}]},0));
    const main=p.planned.find(id=>/_strength|bench|squat/.test(id));
    // A main lift can be swapped for today too, its warm-ups going with it; the program keeps it.
    assert.ok((await p.call('workoutSwapOptions',{slotId:main})).options.length);
    await p.log((await p.swap(main)).slotId);
    const x=await p.add();
    const swapped=await (async()=>{for(const id of p.planned){const o=await p.call('workoutSwapOptions',{slotId:id});if(o.options.length)return p.swap(id);}})();
    await p.log(swapped.slotId);await p.log(x.slotId);
    assert.equal((await p.finish()).get(swapped.id),1);
});

test('a workout sent whole records every lift added, swapped and swapped again',{timeout:600000},async()=>{
    const e=await createSharedEngine({raw:saved??=await ready(),today:'2026-12-15',newId:randomUUID,now:()=>Date.parse('2026-12-15T15:00:00Z')});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(r.error);return r.result;};
    const plan=(await call('read')).view.nextSession.session.exercises,swaps=[];
    for(const x of plan){const o=(await call('swapOptions',{slotId:x.slotId})).options;if(o.length>1&&x.sets>=3)swaps.push({x,o:o.filter(o=>!swaps.some(s=>s.o.slice(0,2).some(y=>y.exerciseId===o.exerciseId)))});if(swaps.length===2)break;}
    const set=(position,load=60)=>({position,load,reps:10,rir:2}),[a,b]=swaps;
    const r=await call('recordWorkout',{exercises:[...plan.filter(x=>x!==a.x&&x!==b.x).map(x=>({slotId:x.slotId,sets:[set(1)]})),
        {slotId:a.x.slotId,sets:[set(1)]},{slotId:a.x.slotId,swappedTo:a.o[0].exerciseId,sets:[set(1)]},{slotId:a.x.slotId,swappedTo:a.o[1].exerciseId,sets:[set(1)]},
        {slotId:b.x.slotId,swappedTo:b.o[0].exerciseId,sets:[set(1),set(2)]},{slotId:'',added:'db_curl',sets:[set(1)]}]});
    assert.equal(r.status,'workout_recorded',JSON.stringify(r).slice(0,300));
    assert.deepEqual(r.refused,[]);
    const h=await call('readHistory',{workspaceRevision:(await call('read')).workspaceRevision,limit:1}),n=id=>h.workouts[0].rows.filter(r=>r.identity.exerciseId===id&&r.status==='performed').length;
    assert.deepEqual([a.x.exerciseId,a.o[0].exerciseId,a.o[1].exerciseId,b.o[0].exerciseId,'db_curl'].map(n),[1,1,1,2,1]);
});

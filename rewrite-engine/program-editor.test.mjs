// The program editor both apps show (program-editor-host.mjs), on the ULPPL
// cycle it was made for: what the page says, and that its buttons change the
// rest of the block in one save with one Undo.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};
async function started(){
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:90,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    return call;
}
const lift=(v,day,slotId)=>v.days.find(d=>d.dayId===day).rows.find(r=>r.slotId===slotId);

test('the page: what a day trains, each lift, and the equipment in groups',{timeout:300000},async()=>{
    const call=await started(),v=await call('programEditor');
    assert.equal(v.status,'program_editor_ready');assert.equal(v.week,1);assert.equal(v.locked,null);
    assert.deepEqual(v.blocks.map(b=>b.title),['Hypertrophy','Strength','Peak']);
    for(const d of v.days){
        assert.ok(d.hits.length&&!d.hits.some(h=>h.label==='Back'),'back shows as its parts');
        // Direct sets, as Today and Plan count them (Haiden's audit, Dec 29): the lifts that train it as a main muscle.
        for(const h of d.hits)assert.ok(h.from.every(l=>l.direct)&&h.from.reduce((n,l)=>n+l.sets,0)===h.sets,h.label+' adds up to its lifts');
        assert.equal(d.sets,d.rows.reduce((n,r)=>n+r.sets,0));
    }
    const main=v.days[0].rows[0],row=v.days[0].rows[1];
    assert.ok(main.mainLift&&!main.can.move&&main.can.progression);
    assert.ok(row.can.swap&&row.can.targets&&row.progression.chosenBy==='program');
    assert.ok(v.days[0].equipment.groups.length>1&&v.days[0].equipment.without.includes('Bands'));
    // A finished workout puts its week under way: the page opens on the next one, and shows the last set.
    let w=await call('startWorkout',{});
    for(const e of w.exercises)for(const s of e.sets.filter(s=>s.kind==='working'))w=await call('logSet',{rowId:s.rowId,load:50,reps:s.target.reps??8,rir:2});
    assert.equal((await call('finishWorkout',{})).status,'workout_finished');
    const after=await call('programEditor');
    assert.equal(after.week,2);assert.equal(after.underWay,1);
    assert.equal(after.days[0].rows[1].last.load,50);
    assert.match((await call('programEditor',{weekId:v.weekId})).locked,/under way/);
});

test('swap, drag and new targets each change the rest of the block, with one Undo',{timeout:300000},async()=>{
    const call=await started(),v=await call('programEditor'),day=v.days.find(d=>d.rows.filter(r=>r.can.move).length>2),movable=day.rows.filter(r=>r.can.move);
    const at=r=>({weekId:v.weekId,dayId:day.dayId,slotId:r.slotId}),weeks=v.weeks.filter(w=>w.blockId===v.blocks[0].id);
    const undo=async r=>{assert.equal((await call('undoPlanChange',{operationId:r.operationId})).status,'plan_change_undone');assert.deepEqual((await call('programEditor')).days,v.days);};
    // Drag the first accessory below the last one.
    let r=await call('moveProgramLift',{...at(movable[0]),to:day.rows.indexOf(movable.at(-1))});
    assert.equal(r.status,'program_changed',r.why);assert.deepEqual(r.weeks,weeks.map(w=>w.week));assert.deepEqual(r.kept,[]);
    for(const w of weeks)assert.equal((await call('programEditor',{weekId:w.id})).days.find(d=>d.dayId===day.dayId).rows.at(-1).slotId,movable[0].slotId);
    await undo(r);
    // Main lifts keep their place, and the reason is in words.
    r=await call('moveProgramLift',{...at(day.rows[0]),to:2});
    assert.equal(r.status,'program_not_changed');assert.match(r.why,/accessories/);
    // Effort moves by the same amount in every week; "week" changes one.
    const row=day.rows.find(x=>x.can.targets);
    r=await call('setProgramTargets',{...at(row),rir:row.rir+1});
    assert.equal(r.status,'program_changed',r.why);
    assert.equal(lift(await call('programEditor'),day.dayId,row.slotId).rir,row.rir+1);
    await undo(r);
    r=await call('setProgramTargets',{...at(row),scope:'week',restSeconds:row.restSeconds+15});
    assert.deepEqual(r.weeks,[1],r.why);
    assert.equal(lift(await call('programEditor',{weekId:weeks[1].id}),day.dayId,row.slotId).restSeconds,row.restSeconds);
    await undo(r);
    const o=await call('programSwapOptions',at(movable[0]));
    assert.equal(o.status,'swap_options_ready');assert.ok(o.options.length);
    r=await call('swapProgramLift',{...at(movable[0]),exerciseId:o.options[0].exerciseId});
    assert.equal(r.status,'program_changed',r.why);
    assert.equal(lift(await call('programEditor',{weekId:weeks.at(-1).id}),day.dayId,movable[0].slotId).exerciseId,o.options[0].exerciseId);
    await undo(r);
    // Both at once, and rest later on its own, after RIR was already changed.
    r=await call('setProgramTargets',{...at(row),rir:row.rir+1,restSeconds:row.restSeconds+15});
    assert.equal(r.status,'program_changed',r.why);assert.deepEqual(r.kept,[]);
    const again=await call('setProgramTargets',{...at(row),restSeconds:row.restSeconds+30});
    assert.equal(again.status,'program_changed',again.why);assert.deepEqual(again.weeks,weeks.map(w=>w.week));
});

test('a lift can be edited, swapped, edited again, dragged and given back, in any order',{timeout:300000},async()=>{
    const call=await started(),v=await call('programEditor'),day=v.days.find(d=>d.rows.filter(r=>r.can.move).length>2),movable=day.rows.filter(r=>r.can.move);
    const [first,second]=[movable.at(-1),movable.at(-2)],at=r=>({weekId:v.weekId,dayId:day.dayId,slotId:r.slotId}),now=async r=>lift(await call('programEditor'),day.dayId,r.slotId);
    const change=async(m,a)=>{const r=await call(m,a);assert.equal(r.status,'program_changed',m+' '+r.why);assert.deepEqual(r.kept,[]);return r;};
    const swap=async r=>{
        const o=await call('programSwapOptions',at(r));
        for(const c of o.options??[])if((await call('swapProgramLift',{...at(r),exerciseId:c.exerciseId})).status==='program_changed')return c.exerciseId;
        assert.fail('nothing to swap to '+o.why);
    };
    // Your own effort and rest stay with the slot through a swap.
    await change('setProgramTargets',{...at(first),rir:first.rir+1,restSeconds:first.restSeconds+15});
    const other=await swap(first);let x=await now(first);
    assert.deepEqual([x.exerciseId,x.rir,x.restSeconds,x.sets],[other,first.rir+1,first.restSeconds+15,first.sets]);
    // The new lift takes new targets, a drag and another swap.
    assert.ok(x.can.targets&&x.can.rest&&x.can.move&&x.can.swap);
    await change('setProgramTargets',{...at(first),rir:first.rir+2});
    await change('moveProgramLift',{...at(first),to:x.n-2});
    const third=await swap(first);x=await now(first);assert.deepEqual([x.exerciseId,x.rir],[third,first.rir+2]);
    // Given back, it keeps the lift and takes the program's effort again.
    await change('resetProgramTargets',at(first));x=await now(first);
    assert.deepEqual([x.exerciseId,x.rir,x.can.reset],[third,first.rir,false]);
    // Swapped first and edited after.
    const swapped=await swap(second);await change('setProgramTargets',{...at(second),rir:second.rir+1,sets:second.sets+1});
    x=await now(second);assert.deepEqual([x.exerciseId,x.rir,x.sets],[swapped,second.rir+1,second.sets+1]);
});

test('an Auto Coach program takes a change over its whole block as one save too',{timeout:120000},async()=>{
    const {construction,preferences,accept}=await import('./volume-experiment-pilot.mjs');
    const {reviewPlanOperation,fingerprint}=await import('./plan-operations.mjs');
    const {continuousPreset}=await import('./continuous-policy.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {programEditorOf,setProgramTargets}=await import('./program-editor-host.mjs');
    const empty={revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null};
    let w=(await accept(empty,await reviewPlanOperation(empty,{operation:'create_continuous',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'coach',
        preferences,construction:construction('editor',2),calendar:{},recordConstructionRecipe:true,configuration:continuousPreset('auto_coach').configuration}))).workspace,n=0;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(q,next)=>q.revision===w.revision&&q.fingerprint===await fingerprint(w)&&(w=structuredClone(next),true)};
    const s=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>'2026-12-16',clock:()=>({wallMs:Date.parse('2026-12-16T12:00Z'),timebaseId:'coach',elapsedMs:0}),newId:()=>'e-'+(++n)});
    const v=await programEditorOf(s),day=v.days[0],row=day.rows[0],before=structuredClone(w.plans[0]);
    const r=await setProgramTargets(s,{weekId:v.weekId,dayId:day.dayId,slotId:row.slotId,rir:row.rir+1,restSeconds:row.restSeconds+15});
    assert.equal(r.status,'program_changed',r.why);assert.deepEqual(r.weeks,[1,2]);assert.deepEqual(r.kept,[]);
    assert.ok(w.plans[0].continuous&&w.plans[0].revision===before.revision+1);
    // The program's own fall in RIR from week to week stays; each week moves by one.
    for(const [i,x] of w.plans[0].weeks.entries()){const p=x.sessions[0].exercises[0].prescription,q=before.weeks[i].sessions[0].exercises[0].prescription;
        assert.deepEqual([p.rir,p.restSeconds],[q.rir+1,row.restSeconds+15]);}
    const c=await s.read();assert.equal((await s.undoPlanSettings({workspaceRevision:c.workspaceRevision,accepted:true,operationId:r.operationId})).status,'transaction_undone');
    assert.deepEqual(w.plans[0].weeks,before.weeks);
});

test('a program lift taken out and another put in',{timeout:120000},async()=>{
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    assert.equal((await call('createPlanFromDraft',{state:{kind:0,goal:0,exp:1,split:'ulppl',days:5,len:90,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    const v=await call('programEditor');assert.equal(v.moves,true);
    // Out, then another in: both over every week of the block.
    // Each Remove is checked when pressed: one a week can't take is refused
    // in words and changes nothing (plan-lift-edits.mjs).
    const o=await call('programLiftMoves',{weekId:v.weekId});
    assert.equal(o.status,'lift_moves_ready');
    let out=null,r=null;
    for(const l of o.days.flatMap(d=>d.lifts).filter(l=>l.remove)){
        r=await call('changeProgramLifts',{weekId:v.weekId,...l.remove});
        if(r.status==='program_changed'){out=l;break;}
        assert.equal(r.status,'program_not_changed');assert.match(r.why,/\.$/);
    }
    assert.ok(out);assert.equal(r.weeks.length,v.weeks.length);
    for(const w of v.weeks)assert.ok(!(await call('programEditor',{weekId:w.id})).days.some(d=>d.rows.some(x=>x.slotId===out.slotId)));
    const more=(await call('programLiftMoves',{weekId:v.weekId})).days.find(d=>d.add.length),into=more.add[0];
    r=await call('changeProgramLifts',{weekId:v.weekId,edit:into.edit,label:into.label,sets:into.sets[0]});
    assert.equal(r.status,'program_changed',r.why);
    assert.ok((await call('programEditor')).days.find(d=>d.dayId===more.dayId).rows.some(x=>x.exerciseId===into.exerciseId&&x.sets===into.sets[0]));
});

test('two lifts paired for the block, then apart again',{timeout:120000},async()=>{
    const call=await started(),v=await call('programEditor');let r;
    assert.equal(v.moves,true,'a cycle\'s lifts can be moved or removed too (Haiden, Dec 30)');
    const at={weekId:v.weekId,dayId:v.days[0].dayId},p=await call('programPairOptions',at);
    let a=null,b=null;for(const f of p.free){a=f;b=(await call('programPairOptions',{...at,slotId:f.slotId})).with[0];if(b)break;}
    assert.ok(b);assert.equal(new Set(b.ways.map(x=>x.kind)).size,b.ways.length);
    r=await call('pairProgramLifts',{...at,slotId:a.slotId,withSlotId:b.slotId,kind:b.ways[0].kind});
    assert.equal(r.status,'program_changed',r.why);
    const pair=(await call('programPairOptions',at)).pairs;assert.equal(pair.length,1);
    assert.deepEqual((await call('programEditor')).days[0].rows.filter(x=>x.pair).map(x=>x.pair).sort(),['A1','A2']);
    r=await call('unpairProgramLifts',{...at,groupId:pair[0].groupId});
    assert.equal(r.status,'program_changed',r.why);assert.equal((await call('programPairOptions',at)).pairs.length,0);
});

// A change reaches every later week of the block that has the lift, and names
// any week that doesn't. A dumbbell-only block now keeps one lineup, so every
// later week takes the change.
test('a change names the weeks that don\'t have the lift',{timeout:120000},async()=>{
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    await call('registerHostGym',{...GYM,equipment:['barbell','bench','rack','dumbbell'],stations:[]});
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:60,mus:{}},adv:{equipment:'dumbbell',allowSupersets:true},
        blocks:[{phase:'hypertrophy_accumulation',weeks:6,deload:true},{phase:'strength_accumulation',weeks:5,deload:true},{phase:'peak',weeks:3,deload:true}]})).status,'transaction_committed');
    const first=await call('programEditor'),pages=[];
    for(const w of first.weeks.filter(w=>w.blockId===first.blocks[0].id))pages.push(await call('programEditor',{weekId:w.id}));
    const has=(p,d,x)=>p.days.find(y=>y.dayId===d).rows.some(y=>y.slotId===x.slotId&&y.exerciseId===x.exerciseId);
    for(const p of pages)for(const d of p.days)for(const x of d.rows)if(x.can.rest&&x.restSeconds+15<=x.can.rest[1]){
        const later=pages.filter(y=>y.week>=p.week),without=later.filter(y=>!has(y,d.dayId,x)).map(y=>y.week);
        if(!without.length)continue;
        const r=await call('setProgramTargets',{weekId:p.weekId,dayId:d.dayId,slotId:x.slotId,restSeconds:x.restSeconds+15});
        assert.equal(r.status,'program_changed',r.why);
        assert.deepEqual(r.kept.filter(k=>/isn't in/.test(k.why)).map(k=>k.week),without);
        assert.equal(r.weeks.length+r.kept.length,later.length);return;
    }
    // Every week of the block has every lift: a change reaches them all.
    const p=pages[0],d=p.days.find(d=>d.rows.some(x=>x.can.rest&&x.restSeconds+15<=x.can.rest[1])),x=d.rows.find(x=>x.can.rest&&x.restSeconds+15<=x.can.rest[1]);
    assert.ok(pages.every(y=>has(y,d.dayId,x)),'the block keeps its lifts');
    const r=await call('setProgramTargets',{weekId:p.weekId,dayId:d.dayId,slotId:x.slotId,restSeconds:x.restSeconds+15});
    assert.equal(r.status,'program_changed',r.why);
    assert.deepEqual(r.kept.filter(k=>/isn't in/.test(k.why)),[]);
    assert.equal(r.weeks.length+r.kept.length,pages.length);
});

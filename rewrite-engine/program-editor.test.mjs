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
        for(const h of d.hits)assert.ok(Math.abs(h.from.reduce((n,l)=>n+l.sets*l.credit,0)-h.sets)<.06,h.label+' adds up to its lifts');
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

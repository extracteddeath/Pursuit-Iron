// Haiden, Dec 29: "Fix all 9" (the screen audit). The shared parts both apps draw.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {gearKind,gearWord,GEAR_KIND_WORD,GEAR_LABEL} from './gym-gear.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

test('Exercises names gear by its kind, never its id; Chest-Supported Row is the machine',()=>{
    const word=id=>GEAR_KIND_WORD[gearKind(EXERCISES.find(e=>e.id===id))];
    assert.equal(word('chest_supported_row'),'Machine');
    for(const id of ['standing_calf','rear_delt_fly','hack_squat','leg-press-calf'])assert.equal(word(id),'Machine',id);
    for(const e of EXERCISES)assert.ok(Object.values(GEAR_KIND_WORD).includes(word(e.id)),e.id);
});

test('small equipment reads as its own item, never "Machine"',()=>{
    const lift=id=>EXERCISES.find(e=>e.id===id)??assert.fail(id);
    assert.equal(gearWord(lift('ab-wheel')),'Ab wheel');
    for(const e of EXERCISES){
        const kind=gearKind(e),w=gearWord(e);
        if(kind==='Small')assert.ok(Object.values(GEAR_LABEL).includes(w)&&w!=='Machine',e.id);
        else assert.equal(w,GEAR_KIND_WORD[kind],e.id);
    }
    assert.deepEqual(EXERCISES.filter(e=>gearKind(e)==='Small').map(e=>gearWord(e)).sort(),['Ab wheel','Hand gripper','Neck harness','Wrist roller']);
});

test('editor, Today and Plan count a week the same way; a flexible week lists its workouts',{timeout:600000},async()=>{
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    await call('registerHostGym',{id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
        barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
        dumbbells:{minimum:5,maximum:100,increment:5},stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
            {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]});
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:0,exp:2,split:'ulppl',days:5,len:60,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    const ed=await call('programEditor'),m=(await call('today')).model;
    assert.equal(ed.weekInBlock,1);assert.ok(ed.blockWeeks>1);assert.equal(ed.block,1);
    assert.ok(m.over.includes('Week 1 of '+ed.blockWeeks),m.over);
    // "This day trains" counts direct sets, as Today's plan does.
    const d=ed.days.find(x=>x.next);assert.ok(d,'the editor marks the next day');
    let same=0;for(const hit of d.hits){const t=m.todayPlan.muscles.find(x=>x.key===hit.muscle);if(t){assert.equal(hit.sets,t.today,hit.muscle);same++;}}
    assert.ok(same>=3,'the editor and Today name the same muscles');
    const s=await call('read'),q=m.weekQueue;
    assert.equal(!!q,s.view.calendar?.mode!=='strict','a flexible week lists its workouts; fixed weekdays keep the strip');
    if(q){assert.equal(q.days.length,5);assert.equal(q.days[0].kind,'next');assert.equal(q.sub,'0 of 5 workouts done');assert.ok(q.days.every(x=>x.d&&!/^\d+$/.test(x.d)));}
});

// The week by muscle in the program editor (editor-muscles.mjs): the same
// counts as Plan, and new sets for a muscle's lifts as one draft change.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {setsWithCredit} from './muscle-rows.mjs';
import {muscleWithSets,liftMuscles,liftKey} from './editor-muscles.mjs';
import {ORDER} from './muscle-parts.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

const UL={state:{kind:0,goal:0,exp:1,split:'upper_lower',days:4,len:60,mus:{}},adv:{equipment:'full'}};
async function engine(){
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    return async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
}

test('new sets show what they come to before anything changes',()=>{
    const m={key:'upper_back',label:'Upper back',range:{min:8,max:12},lifts:[
        {dayId:'d1',slotId:'a',sets:3,credit:1,direct:true},{dayId:'d2',slotId:'a',sets:4,credit:1,direct:true},{dayId:'d2',slotId:'b',sets:3,credit:.5,direct:false}]};
    assert.deepEqual([muscleWithSets(m).text,muscleWithSets(m).sets,muscleWithSets(m).level],['7 +2',8.5,'ok']);
    const more=muscleWithSets(m,{[liftKey(m.lifts[1])]:9});
    assert.deepEqual([more.text,more.level,more.levelText,m.lifts[1].sets],['12 +2','high','Over its range',4]);
    assert.equal(muscleWithSets(m,{'d1 a':1}).level,'low');
    const main=f=>liftMuscles(EXERCISES.find(e=>e.movementFamily===f&&e.flags?.compound))[0];
    assert.deepEqual(['horizontal_press','vertical_pull','horizontal_pull'].map(main),['chest','lats','upper_back']);
});

test('the week by muscle counts as Plan does, changes in one step, and names what stays',{timeout:900000},async()=>{
    const call=await engine();
    assert.equal((await call('createPlanFromDraft',UL)).status,'transaction_committed');
    // A lift the lifter added counts too, and its sets can change.
    const day0=(await call('programEditor')).days[0],free=(await call('ownLiftOptions',{dayId:day0.dayId})).options.find(o=>o.muscle==='neck'||o.muscle==='upper_back');
    assert.equal((await call('saveOwnLift',{action:'add',dayId:day0.dayId,exerciseId:free.exerciseId,sets:2})).status,'own_lift_saved');
    const v=await call('programEditor'),plan=(await call('planWeeks')).weeks.find(w=>w.id===v.weekId);
    assert.deepEqual(v.muscles.map(m=>m.key),[...ORDER],'every muscle, back by its parts');
    for(const p of plan.muscles){const m=v.muscles.find(x=>x.key===p.id);
        assert.equal(m?.text,setsWithCredit(p.direct,p.credited),p.name+' reads as on Plan');}
    for(const m of v.muscles){
        assert.equal(m.direct,m.lifts.filter(l=>l.direct||l.credit>=1).reduce((n,l)=>n+l.sets,0));
        for(const l of m.lifts){const r=v.days.find(d=>d.dayId===l.dayId).rows.find(x=>x.slotId===l.slotId);assert.equal(l.sets,r.sets);assert.ok(l.limits||l.why);}
    }
    await call('startEditorDraft');
    // Two lifts that can take one set less, changed together, and the lifter's own up one.
    const m=v.muscles.filter(x=>x.lifts.filter(l=>l.direct&&l.limits&&!l.slotId.startsWith('own:')&&l.sets>2).length>1)[0];
    const two=m.lifts.filter(l=>l.direct&&l.limits&&l.sets>2&&!l.slotId.startsWith('own:')).slice(0,2);
    const changes=two.map(l=>({dayId:l.dayId,slotId:l.slotId,name:l.name,sets:l.sets-1}));
    const seen=(await call('previewMuscleSets',{muscle:m,sets:Object.fromEntries(changes.map(c=>[liftKey(c),c.sets]))})).muscle;
    const r=await call('setMuscleSets',{weekId:v.weekId,label:m.label,changes});
    assert.equal(r.status,'program_changed',JSON.stringify(r));
    assert.equal(r.changes,1,'one change to review and undo');
    const now=(await call('programEditor')).muscles.find(x=>x.key===m.key);
    if(!r.refused.length)assert.equal(now.text,seen.text,'the preview is what it came to');
    assert.ok(now.sets<m.sets);
    const own=v.muscles.flatMap(x=>x.lifts).find(l=>l.slotId.startsWith('own:'));
    const o=await call('setMuscleSets',{weekId:v.weekId,changes:[{dayId:own.dayId,slotId:own.slotId,name:own.name,sets:3}]});
    assert.equal(o.status,'program_changed',JSON.stringify(o));assert.match(o.label,/ 2 → 3 sets$/);
    // A change the engine won't make says why, by name, and leaves the draft alone.
    const none=await call('setMuscleSets',{weekId:v.weekId,changes:[{dayId:two[0].dayId,slotId:two[0].slotId,name:two[0].name,sets:20}]});
    assert.equal(none.status,'program_not_changed');assert.ok(none.why.startsWith(two[0].name+': ')&&none.why.length>two[0].name.length+8);
    assert.equal((await call('editorDraftState')).changes,2);
    assert.equal((await call('undoEditorDraft')).status,'plan_change_undone');
    assert.equal((await call('programEditor')).muscles.flatMap(x=>x.lifts).find(l=>l.slotId===own.slotId).sets,2);
    assert.equal((await call('saveEditorDraft')).status,'program_changed');
    assert.equal((await call('programEditor',{draft:false})).muscles.find(x=>x.key===m.key).text,now.text);
});

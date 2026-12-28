// The program editor's draft (editor-draft.mjs). Haiden, Dec 28: "While
// editing, there should be a review before saving".
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {draftEffect,groupedEffect} from './editor-draft.mjs';

const ULPPL={state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:75,mus:{}},adv:{equipment:'full'}};

async function engine(){
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    return async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
}
const dayNames=(ed,dayId)=>ed.days.find(d=>d.dayId===dayId).rows.map(r=>r.name);

test('the effect lists only the weeks, muscles and days a change moves',()=>{
    const w=(chest,names,sets)=>({id:'w1',week:1,phase:'Hypertrophy',current:true,muscles:[{id:'chest',name:'Chest',direct:chest,credited:0},{id:'quads',name:'Quads',direct:6,credited:0}],
        days:[{dayId:'d1',title:'Upper',sets,minutes:50,preview:names.map(name=>({name}))},{dayId:'d2',title:'Lower',sets:12,minutes:48,preview:[{name:'Squat'}]}]});
    assert.deepEqual(draftEffect([w(8,['Bench','Row'],10)],[w(8,['Bench','Row'],10)]),[]);
    const [x]=draftEffect([w(8,['Bench','Row'],10)],[w(11,['Bench','Machine Row'],13)]);
    assert.deepEqual(x.muscles,[{id:'chest',name:'Chest',before:8,after:11}]);
    assert.deepEqual(x.days,[{dayId:'d1',title:'Upper',removed:['Row'],added:['Machine Row'],reordered:false,setsBefore:10,setsAfter:13,minutesBefore:50,minutesAfter:50}]);
    assert.equal(draftEffect([w(8,['Bench','Row'],10)],[w(8,['Row','Bench'],10)])[0].days[0].reordered,true);
    const e=(week,b,a)=>({week,muscles:[{id:'chest',name:'Chest',before:b,after:a}],days:[]});
    const g=groupedEffect([e(1,8,9),e(2,8,9),e(3,9,10),e(4,9,11)],1);
    assert.deepEqual(g.map(x=>x.weeks),[[1],[2,3],[4]],'the week under way stands alone; the same change in a row groups');
    assert.deepEqual([g[0].underWay,g[1].muscles[0].change],[true,1]);
});

test('a draft changes nothing until Save, is reviewed, can undo, and saves every change in order',{timeout:1800000},async()=>{
    const call=await engine();
    assert.equal((await call('createPlanFromDraft',ULPPL)).status,'transaction_committed');
    const saved=await call('programEditor'),day=saved.days[0],rows=day.rows.filter(r=>!r.mainLift);
    const at=r=>({weekId:saved.weekId,dayId:day.dayId,slotId:r.slotId});
    // Without an open draft, a draft change is refused rather than saved.
    assert.equal((await call('swapProgramLift',{...at(rows[0]),exerciseId:'machine_row',draft:true})).reason,'EDITOR_DRAFT_REQUIRED');
    assert.equal((await call('startEditorDraft')).status,'editor_draft_open');
    const pick=(await call('programSwapOptions',{...at(rows[0]),draft:true})).options[0];
    const one=await call('swapProgramLift',{...at(rows[0]),exerciseId:pick.exerciseId,draft:true});
    assert.equal(one.status,'program_changed');
    assert.equal(one.operationId,null,'nothing saved, so nothing to undo in the program');
    assert.deepEqual(dayNames(await call('programEditor',{draft:false}),day.dayId),dayNames(saved,day.dayId),'the saved program is unchanged');
    assert.ok(dayNames(await call('programEditor'),day.dayId).includes(pick.name),'while a draft is open, the editor reads it');
    assert.ok(dayNames(await call('programEditor',{draft:true}),day.dayId).includes(pick.name),'the draft holds the swap');
    // The review: the change, its weeks, and what it does to the day.
    let review=await call('reviewEditorDraft');
    assert.equal(review.status,'editor_draft_review');
    assert.deepEqual(review.changes.map(c=>c.label),[rows[0].name+' → '+pick.name]);
    const first=review.effect.find(w=>w.weeks.includes(saved.week));
    assert.ok(first,'the edited week is in the review');
    const d1=first.days.find(d=>d.dayId===day.dayId);
    assert.deepEqual([d1.removed,d1.added],[[rows[0].name],[pick.name]]);
    // Undo takes it back in the draft only.
    assert.equal((await call('undoEditorDraft')).status,'plan_change_undone');
    assert.deepEqual(dayNames(await call('programEditor',{draft:true}),day.dayId),dayNames(saved,day.dayId));
    // Two changes, then Save: both are made on the program, in order.
    await call('swapProgramLift',{...at(rows[0]),exerciseId:pick.exerciseId,draft:true});
    const sets=await call('setProgramTargets',{...at(rows[1]),sets:rows[1].sets+1,draft:true});
    assert.equal(sets.status,'program_changed',JSON.stringify(sets));
    review=await call('reviewEditorDraft');
    assert.equal(review.changes.length,2);
    const s=await call('saveEditorDraft');
    assert.equal(s.status,'program_changed',JSON.stringify(s));
    assert.deepEqual([s.label,s.changes],['2 changes saved',2]);
    const after=await call('programEditor'),row=after.days[0].rows.find(r=>r.slotId===rows[1].slotId);
    assert.ok(dayNames(after,day.dayId).includes(pick.name));
    assert.equal(row.sets,rows[1].sets+1);
    // The draft is closed after Save: a draft change is refused again.
    assert.equal((await call('swapProgramLift',{...at(rows[1]),exerciseId:'cable_fly',draft:true})).reason,'EDITOR_DRAFT_REQUIRED');
});

test('discarding a draft leaves the program as it was',{timeout:1800000},async()=>{
    const call=await engine();
    await call('createPlanFromDraft',ULPPL);
    const saved=await call('programEditor'),day=saved.days[0],r=day.rows.find(x=>!x.mainLift);
    await call('startEditorDraft');
    const pick=(await call('programSwapOptions',{weekId:saved.weekId,dayId:day.dayId,slotId:r.slotId,draft:true})).options[0];
    await call('swapProgramLift',{weekId:saved.weekId,dayId:day.dayId,slotId:r.slotId,exerciseId:pick.exerciseId,draft:true});
    assert.equal((await call('discardEditorDraft')).status,'editor_draft_discarded');
    assert.deepEqual(dayNames(await call('programEditor'),day.dayId),dayNames(saved,day.dayId));
    assert.equal((await call('saveEditorDraft')).reason,'EDITOR_DRAFT_REQUIRED');
});

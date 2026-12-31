// Remove a lift or move it to another day on a whole cycle (Haiden, Dec 30),
// on a real 1189 save of his 18-week ULPPL after a workout.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {documentHolds} from './plan-document.mjs';

const saved=name=>gunzipSync(readFileSync(new URL(`./fixtures/plan-1189/${name}.json.gz`,import.meta.url))).toString();
const planOf=raw=>{let r=JSON.parse(raw);while(typeof r==='string')r=JSON.parse(r);return r.workspace.plans[0];};
const open=async raw=>{
    let clock=Date.parse('2026-12-29T18:00:00Z');
    const e=await createSharedEngine({raw,today:'2026-12-29',newId:randomUUID,now:()=>clock+=200});
    let last=raw;
    const call=async(m,a)=>{const j=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(j.saved)last=j.saved;assert.equal(j.error,undefined,m+': '+j.error);return j.result;};
    return {call,raw:()=>last};
};
const shown=async call=>(await call('planWeeks')).weeks.map(w=>w.days.map(d=>d.preview.map(x=>x.exerciseId)));

test('remove and move on a cycle keep every block, and refuse in plain words what a week can\'t take',async()=>{
    const {call,raw}=await open(saved('c6-trained')),before=planOf(raw());
    const ed=await call('programEditor');
    assert.equal(ed.moves,true);
    const o=await call('programLiftMoves',{weekId:ed.weekId});
    assert.equal(o.status,'lift_moves_ready');assert.match(o.note,/every block/);
    const lift=(day,re)=>o.days.find(d=>d.label===day).lifts.find(l=>re.test(l.name));
    // Main lifts aren't offered here.
    const mains=new Set(before.weeks[1].sessions.flatMap(s=>s.exercises).filter(e=>/strength/.test(e.prescription.role)).map(e=>e.slotId));
    assert.ok(mains.size>=4);
    assert.ok(!o.days.some(d=>d.lifts.some(l=>mains.has(l.slotId))));
    const was=await shown(call);
    // Remove: a lift the plan can do without.
    const rm=lift('Lower',/Reverse Hyperextension/);
    const one=await call('changeProgramLifts',{weekId:ed.weekId,edit:rm.remove.edit,label:rm.remove.label});
    assert.equal(one.status,'program_changed',JSON.stringify(one));
    assert.deepEqual(one.weeks,[2,3,4,5,6,7,8,9,10,11,12,13,14,15]);
    // Move: to another day, in every block that has it.
    const mv=lift('Upper',/Cross-Body Hammer/),to=mv.to.find(x=>x.day==='Lower');
    const two=await call('changeProgramLifts',{weekId:ed.weekId,edit:to.edit,label:to.label});
    assert.equal(two.status,'program_changed',JSON.stringify(two));
    // Refused: a lift whose muscle would fall under the weekly minimum.
    const short=lift('Upper',/Reverse Pec Deck/);
    const three=await call('changeProgramLifts',{weekId:ed.weekId,edit:short.remove.edit,label:short.remove.label});
    assert.equal(three.status,'program_not_changed');
    assert.match(three.why,/^Rear delts would drop under this plan's weekly minimum from week \d+\.$/);

    const after=planOf(raw()),now=await shown(call);
    assert.equal(after.weeks.length,18);
    assert.deepEqual([...new Set(after.weeks.map(w=>w.blockId))],[...new Set(before.weeks.map(w=>w.blockId))]);
    assert.deepEqual(now[0],was[0],'the week under way stays as it is');
    const hammer=now[1][before.weeks[1].sessions.findIndex(s=>s.dayId===to.edit.dayId)];
    assert.ok(hammer.includes(before.weeks[1].sessions.flatMap(s=>s.exercises).find(e=>e.slotId===mv.slotId).exerciseId));
    for(const w of now.slice(1,15))assert.ok(!w.flat().includes(before.weeks[1].sessions.flatMap(s=>s.exercises).find(e=>e.slotId===rm.slotId).exerciseId));
    assert.deepEqual(after.edits.map(e=>e.operation).filter(o=>o!=='recorded'),['edit_plan_lifts','edit_plan_lifts'],JSON.stringify(after.edits.map(e=>[e.operation,e.steps.length])));
    assert.ok(documentHolds(after));
    // Each changed week still passes its own check.
    for(const w of after.weeks.slice(1,15))assert.equal(w.audit.status,'pass');
    // Closing and opening again shows the same weeks.
    const again=await open(raw());
    assert.deepEqual(await shown(again.call),now);
    const again2=await open(again.raw());
    const where={weekId:ed.weekId,dayId:to.edit.dayId,slotId:mv.slotId};
    const {options}=await again2.call('programSwapOptions',where);
    const exerciseId=options[0].exerciseId;
    const swap=await again2.call('swapProgramLift',{...where,exerciseId});
    assert.equal(swap.status,'program_changed',JSON.stringify(swap));
    const p0=planOf(again2.raw());
    assert.ok(documentHolds(p0));
    assert.ok(swap.weeks.length);
    for(const n of swap.weeks)assert.equal(p0.weeks[n-1].sessions.find(d=>d.dayId===where.dayId)
        .exercises.find(e=>e.slotId===mv.slotId).exerciseId,exerciseId);
    const {restoreSavedConstruction}=await import('./plan-operations.mjs');
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    assert.equal((await restoreSavedConstruction(p0,EXERCISES)).status,'saved_construction_ready');
    // Recreate the original 1190 writer's two week-only deltas.
    const old=structuredClone(after);
    old.constructionRecipe=structuredClone(before.constructionRecipe);
    for(const edit of old.edits){
        delete edit.intent;
        edit.steps=edit.steps.filter(step=>step.p[0]==='weeks');
    }
    assert.ok(documentHolds(old));
    assert.equal((await restoreSavedConstruction(old,EXERCISES)).status,'saved_construction_ready');
    old.weeks[1].sessions[0].exercises[0].sets++;
    assert.equal((await restoreSavedConstruction(old,EXERCISES)).reason,'SAVED_CONSTRUCTION_STALE');
    const corrupt=structuredClone(p0);
    corrupt.weeks[1].sessions[0].exercises[0].sets++;
    assert.equal((await restoreSavedConstruction(corrupt,EXERCISES)).reason,'SAVED_CONSTRUCTION_STALE');
    const {createMemoryWorkspaceStore}=await import('./shared-host.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');

    for(const operation of ['optimize','refresh']){
        let savedReview;
        const db=await createMemoryWorkspaceStore(again2.raw(),r=>{savedReview=r;});
        const sc=createTrainingScreenSession(createBrowserTrainingController(db),{today:()=>'2026-12-29',
            clock:()=>({timebaseId:'swap-check',wallMs:Date.parse('2026-12-29T18:00:00Z'),elapsedMs:100}),newId:randomUUID});
        const s=await sc.read();
        const r=await sc.reviewReconstruction({workspaceRevision:s.workspaceRevision,operation});
        assert.equal(r.status,'operation_review',r.reason);
        const accepted=await sc.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
        assert.equal(accepted.status,'transaction_committed',accepted.reason);
        const reopened=planOf((await open(savedReview)).raw());
        assert.ok(documentHolds(reopened));
        assert.equal(reopened.weeks.length,18);
        assert.deepEqual(reopened.weeks[0],before.weeks[0]);
        for(const n of new Set([...one.weeks,...two.weeks]))
            assert.deepEqual(reopened.weeks[n-1].sessions,p0.weeks[n-1].sessions);
    }

});

test('a cycle edit follows the selected lift and leaves a replacement in the same slot alone',async()=>{
    const {planLiftEdit}=await import('./plan-lift-edits.mjs');
    const week=(id,exerciseId)=>({id,blockId:id,absoluteWeek:Number(id),status:'planned',sessions:[
        {dayId:'a',exercises:[{slotId:'one',exerciseId},{slotId:'two',exerciseId:'second'}]},
        {dayId:'b',exercises:[{slotId:'three',exerciseId:'third'}]}]});
    const plan={weeks:[week('1','old'),week('2','chosen'),week('3','chosen')]};
    const before=structuredClone(plan);
    const edit={blockId:'2',weekId:'2',scope:'cycle',slotId:'one',exerciseId:'chosen',fromDay:'a'};
    const apply=q=>planLiftEdit(plan,{...edit,...q},[],()=>({status:'pass'}));
    for(const action of ['move','remove']){
        const r=apply({action,dayId:'b'});
        assert.deepEqual(r.weeks,[2,3]);assert.deepEqual(r.plan.weeks[0],before.weeks[0]);
        assert.deepEqual(r.kept,[{week:1,why:'OTHER_LIFT'}]);
        assert.equal(apply({action,dayId:'b',exerciseId:'old'}).reason,'LIFT_CHANGED');
    }
    assert.equal(apply({action:'move',dayId:'a',fromDay:'b',slotId:'three',exerciseId:'third'}).reason,'LAST_LIFT_OF_DAY');
    assert.deepEqual(plan,before);
});

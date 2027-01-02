import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {createMemoryWorkspaceStore} from './shared-host.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {documentOf} from './plan-document.mjs';
import {createEditorDraft} from './editor-draft.mjs';
import {programEditorOf,programSwapOptions} from './program-editor-host.mjs';
import {handDraftFromPlan,handLiftDefaults,saveHandProgram,reviewHandProgram} from './hand-program.mjs';

const saved=()=>gunzipSync(readFileSync(new URL('./fixtures/plan-1189/c6-trained.json.gz',import.meta.url))).toString();
async function setup(raw=saved()){
    const writes=[];
    const store=await createMemoryWorkspaceStore(raw,raw=>writes.push(raw));
    const session=createTrainingScreenSession(createBrowserTrainingController(store),{newId:randomUUID,today:()=>'2026-12-29',
        clock:()=>({wallMs:Date.parse('2026-12-29T18:00:00Z'),elapsedMs:100,timebaseId:'draft'})});
    return {session,store,writes};
}
for(const conflict of [true,false])test('two edits to an 18-week trained cycle '+(conflict?'publish nothing on a competing write':'publish once and survive reopen'),async()=>{
    const {session,store,writes}=await setup(),before=await store.read();
    let attempts=0,external;
    const stage=store.builderStage.bind(store);
    store.builderStage=async()=>{
        const s=await stage();
        return {...s,commit:async()=>{
            attempts++;
            if(!conflict&&attempts===1)throw new Error('Storage unavailable');
            if(conflict){
                const {fingerprint}=await import('./plan-operations.mjs');
                const expected={revision:before.revision,fingerprint:await fingerprint(before)};
                assert.ok(await store.compareAndSwap(expected,{...before,revision:before.revision+1}));
                external=store.raw();
            }
            return s.commit();
        }};
    };
    const draft=createEditorDraft(session);
    await draft.start();
    const ed=await programEditorOf(draft.session(),{});
    const rows=ed.days.flatMap(d=>d.rows.map(r=>({...r,dayId:d.dayId})));
    const where=r=>({weekId:ed.weekId,dayId:r.dayId,slotId:r.slotId});
    const fly=rows.find(r=>/fly/.test(r.exerciseId));
    const pick=(await programSwapOptions(draft.session(),where(fly))).options[0];
    const changed=await draft.apply('swapProgramLift',{...where(fly),exerciseId:pick.exerciseId});
    assert.equal(changed.status,'program_changed',JSON.stringify(changed));
    const other=rows.find(r=>r!==fly&&!r.mainLift&&r.can.rest&&r.restSeconds+15<=r.can.rest[1]);
    const second=await draft.apply('setProgramTargets',{...where(other),restSeconds:other.restSeconds+15});
    assert.equal(second.status,'program_changed',JSON.stringify(second));
    assert.equal((await draft.review()).changes.length,2);
    const preview=(await draft.session().read()).view.plan;
    assert.equal(writes.length,0);
    if(!conflict){
        const failed=draft.save();
        assert.equal(draft.discard().reason,'EDITOR_SAVE_PENDING');
        assert.equal((await draft.undo()).reason,'EDITOR_SAVE_PENDING');
        assert.equal((await draft.rebase()).reason,'EDITOR_SAVE_PENDING');
        assert.equal((await draft.save()).reason,'EDITOR_SAVE_PENDING');
        assert.equal((await failed).reason,'EDITOR_SAVE_FAILED');
        assert.equal(writes.length,0);
        assert.equal(draft.count,2);
    }
    const result=await draft.save();
    assert.equal(attempts,conflict?1:2);
    if(conflict){
        assert.equal(result.reason,'EDITOR_DRAFT_CONFLICT');
        assert.equal(writes.length,1);
        assert.equal(store.raw(),external);
        assert.equal(draft.count,2);
        assert.deepEqual((await store.read()).plans[0].weeks,before.plans[0].weeks);
    }else{
        assert.equal(result.status,'program_changed',JSON.stringify(result));
        assert.equal(writes.length,1);
        const cold=await setup(writes[0]),reopened=await cold.store.read();
        assert.deepEqual(reopened.plans[0],preview);
        assert.deepEqual(reopened.finishedWorkouts,before.finishedWorkouts);
        assert.equal(reopened.plans[0].weeks.length,18);
        // The saved swap must still be editable after a cold start.
        const next=createEditorDraft(cold.session);
        await next.start();
        const options=await programSwapOptions(next.session(),where(fly));
        const back=options.options.find(x=>x.exerciseId===fly.exerciseId)??options.options[0];
        assert.ok(back&&back.exerciseId!==pick.exerciseId);
        const again=await next.apply('swapProgramLift',{...where(fly),exerciseId:back.exerciseId});
        assert.equal(again.status,'program_changed',again.reason);
        const committed=await next.save();
        assert.equal(committed.status,'program_changed',committed.reason);
        assert.ok(committed.operationId);
        const check=await setup(cold.writes[0]),editor=await programEditorOf(check.session,{});
        const day=editor.days.find(d=>d.dayId===fly.dayId);
        assert.equal(day.rows.find(r=>r.slotId===fly.slotId).exerciseId,back.exerciseId);
        assert.equal(editor.days.flatMap(d=>d.rows).find(r=>r.slotId===other.slotId).restSeconds,other.restSeconds+15);
        const final=await check.store.read();
        assert.equal(final.plans[0].weeks.length,18);
        assert.deepEqual(final.finishedWorkouts,before.finishedWorkouts);
    }
});
test('hand copy cannot archive a generated cycle or overwrite a different program',async()=>{
    const {session,store,writes}=await setup(),before=await store.read();
    const draft=handDraftFromPlan(before.plans[0]);
    assert.equal(draft.copyOnly,true);
    assert.equal(draft.days.length,5);
    assert.ok(draft.days.flatMap(d=>d.lifts).some(l=>l.exerciseId===before.plans[0].ownLifts[0].exerciseId));
    const copy={...draft,name:'Bench practice',weeks:3,days:[{label:'Press',lifts:[handLiftDefaults('barbell_bench')]}]};
    delete copy.copyOnly;
    assert.equal((await saveHandProgram(session,{...copy,sourceRevision:0})).reason,'HAND_SOURCE_CHANGED');
    assert.equal(writes.length,0);
    const r=await saveHandProgram(session,copy);
    assert.equal(r.status,'hand_program_saved',JSON.stringify(r));
    assert.equal(r.archived,false);
    const after=await store.read();
    assert.deepEqual(after.plans.find(p=>p.id===draft.replaces),documentOf(before.plans[0]));
    assert.deepEqual(after.finishedWorkouts,before.finishedWorkouts);
    assert.equal((await saveHandProgram(session,copy)).reason,'HAND_SOURCE_CHANGED');
});
test('bench assistance is separate from direct arm work in the hand editor',()=>{
    const {muscles}=reviewHandProgram({days:[{lifts:[handLiftDefaults('barbell_bench')]}]});
    assert.equal(muscles.find(m=>m.id==='chest').direct,3);
    const tri=muscles.find(m=>m.id==='triceps');
    assert.equal(tri.direct,0);assert.ok(tri.assisted>0);
});

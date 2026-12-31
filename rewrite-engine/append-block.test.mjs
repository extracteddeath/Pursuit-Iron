// Plans saved by build 1189 open as they were and take new edits onto one edit
// list (plan-document.mjs). The saves are real ones made by the 1189 engine
// (fixtures/plan-1189/README.md).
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
for(const [name,main] of [['single',false],['c6-trained',false],['c6-trained',true]])test('append, reopen and swap a '+(main?'main lift':'supporting lift')+' on '+name,async()=>{
    const raw=name==='single'?JSON.parse(gunzipSync(Buffer.from(JSON.parse(readFileSync(new URL('./fixtures/plan-1189/other-saves.json',import.meta.url))).single.save,'base64')).toString()):saved(name);
    const before=planOf(raw),e=await open(raw);
    const invalid=await e.call('appendProgramBlock',{phase:'recovery',weeks:2});
    assert.equal(invalid.status,'program_not_changed');
    assert.equal(e.raw(),raw);
    if(name==='single')await e.call('startEditorDraft');
    const result=await e.call('appendProgramBlock',{phase:name==='single'?'strength_accumulation':'hypertrophy_accumulation',weeks:4});
    assert.equal(result.status,'program_changed',JSON.stringify(result));
    if(name==='single'){
        assert.equal(e.raw(),raw);
        const review=await e.call('reviewEditorDraft');
        assert.ok(review.effect.length);
        assert.equal((await e.call('saveEditorDraft')).status,'program_changed');
    }
    const again=await open(e.raw()),p=planOf(again.raw());
    assert.equal(p.kind,'cycle');
    assert.equal(p.weeks.length,before.weeks.length+4);
    assert.deepEqual(p.weeks.slice(0,-4),before.weeks);
    assert.ok(documentHolds(p));
    const w=p.weeks.at(-4);
    const ed=await again.call('programEditor',{weekId:w.id});
    for(const d of ed.days)for(const row of d.rows){
        if(!row.can.swap||!!row.mainLift!==main)continue;
        const where={weekId:w.id,dayId:d.dayId,slotId:row.slotId};
        const opts=await again.call('programSwapOptions',where);
        if(!opts.options?.length)continue;
        const swap=await again.call('swapProgramLift',{...where,exerciseId:opts.options[0].exerciseId});
        assert.equal(swap.status,'program_changed',JSON.stringify(swap));
        const last=planOf(again.raw());
        assert.equal(last.weeks.length,p.weeks.length);
        assert.deepEqual(last.weeks.slice(0,-4),before.weeks);
        assert.ok(documentHolds(last));
        assert.ok(last.weeks.slice(-4).some(w=>w.sessions.some(s=>s.dayId===d.dayId&&s.exercises.some(e=>e.exerciseId===opts.options[0].exerciseId))));
        const {restoreSavedConstruction}=await import('./plan-operations.mjs');
        const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
        assert.equal((await restoreSavedConstruction(last,EXERCISES)).status,'saved_construction_ready');
        return;
    }
    assert.fail('no swap accepted');
});

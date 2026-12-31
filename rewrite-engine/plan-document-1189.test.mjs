// Plans saved by build 1189 open as they were and take new edits onto one edit
// list (plan-document.mjs). The saves are real ones made by the 1189 engine
// (fixtures/plan-1189/README.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {documentHolds,firstPlan,same} from './plan-document.mjs';

const saved=name=>gunzipSync(readFileSync(new URL(`./fixtures/plan-1189/${name}.json.gz`,import.meta.url))).toString();
const planOf=raw=>{let r=JSON.parse(raw);while(typeof r==='string')r=JSON.parse(r);return r.workspace.plans[0];};
const open=async raw=>{
    let clock=Date.parse('2026-12-29T18:00:00Z');
    const e=await createSharedEngine({raw,today:'2026-12-29',newId:randomUUID,now:()=>clock+=200});
    let last=raw;
    const call=async(m,a)=>{const j=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(j.saved)last=j.saved;assert.equal(j.error,undefined,m+': '+j.error);return j.result;};
    return {call,raw:()=>last};
};
// Each week's days as the Plan screen shows them: slot, lift and sets.
const shown=async call=>(await call('planWeeks')).weeks.map(w=>w.days.map(d=>(d.preview??[]).map(x=>[x.slotId,x.exerciseId,(x.dose??'').split(' ')[0]].join(':'))));

test('1189 saves show the same weeks on this engine',async()=>{
    // What the 1189 engine shows for the same saves (hash of the list above,
    // read on main at c270037c9 with /tmp-side tooling, Dec 31).
    const on1189={'c0-created':-537930101,'c4-own':1022071008,'c6-trained':1022071008};
    for(const [name,want] of Object.entries(on1189)){
        const {call}=await open(saved(name));
        const weeks=await shown(call);
        assert.equal(weeks.length,18,name);
        const sig=weeks.map(w=>w.map(d=>d.join(',')).join('|')).join('\n');
        let h=0;for(const c of sig)h=(h*31+c.charCodeAt(0))|0;
        assert.equal(h,want,name);
    }
});

test('a trained 1189 save takes swaps 1189 refused, on one edit list, and reopens the same',async()=>{
    const raw=saved('c6-trained'),before=planOf(raw);
    assert.equal(before.edits,undefined);
    const {call,raw:now}=await open(raw);
    const ed=await call('programEditor');
    const rows=ed.days.flatMap(d=>d.rows.map(r=>({...r,dayId:d.dayId})));
    // A swap in the week under way, after a workout (refused on 1189).
    const fly=rows.find(r=>/fly/.test(r.exerciseId));
    const opts=(await call('programSwapOptions',{weekId:ed.weekId,dayId:fly.dayId,slotId:fly.slotId})).options.map(o=>o.exerciseId);
    const one=await call('swapProgramLift',{weekId:ed.weekId,dayId:fly.dayId,slotId:fly.slotId,exerciseId:opts[0]});
    assert.equal(one.status,'program_changed',JSON.stringify(one));
    // A lift with an amplifier in week 7 (refused on 1189).
    const plan=planOf(now()),w7=plan.weeks.find(w=>w.absoluteWeek===7);
    const day=w7.sessions.find(s=>s.exercises.some(x=>x.prescription?.advancedTechnique)),amp=day.exercises.find(x=>x.prescription?.advancedTechnique);
    const ampOpts=(await call('programSwapOptions',{weekId:w7.id,dayId:day.dayId,slotId:amp.slotId})).options.map(o=>o.exerciseId);
    const two=await call('swapProgramLift',{weekId:w7.id,dayId:day.dayId,slotId:amp.slotId,exerciseId:ampOpts[0]});
    assert.equal(two.status,'program_changed',JSON.stringify(two));

    const after=planOf(now());
    assert.equal(after.source.upgradedFrom,before.revision);
    assert.deepEqual(after.edits.map(e=>e.operation),['swap_exercise','swap_exercise']);
    assert.ok(documentHolds(after));
    // Taking every edit back gives the plan as 1189 saved it.
    const {revision,...as1189}=before;
    assert.ok(same(firstPlan(after),as1189));
    // The day trained is as it was trained.
    const ws=(r=>{while(typeof r==='string')r=JSON.parse(r);return r.workspace;})(JSON.parse(raw));
    const {weekId,dayId}=ws.finishedWorkouts[0].issuance;
    const dayOf=p=>p.weeks.find(w=>w.id===weekId).sessions.find(s=>s.dayId===dayId);
    assert.ok(same(dayOf(after),dayOf(before)));
    // Closing and opening again shows the same plan.
    const again=await open(now());
    assert.deepEqual(await shown(again.call),await shown(call));
    assert.ok(documentHolds(planOf(again.raw())));
});

test('1189 hand-written, single and Auto Coach plans retain every displayed week across upgrade',async()=>{
    const {createHash}=await import('node:crypto');
    const {documentOf}=await import('./plan-document.mjs');
    const fixtures=JSON.parse(readFileSync(new URL('./fixtures/plan-1189/other-saves.json',import.meta.url),'utf8'));
    for(const name of ['hand','single','coach']){
        const f=fixtures[name],raw=JSON.parse(gunzipSync(Buffer.from(f.save,'base64')).toString());
        const before=planOf(raw),doc=documentOf(before);
        assert.equal(doc.source.kind,{hand:'shared',single:'generated',coach:'auto_coach'}[name]);
        assert.equal(doc.source.upgradedFrom,before.revision);
        assert.deepEqual(doc.weeks,before.weeks);
        assert.ok(documentHolds(doc));
        const {call}=await open(raw);
        const shown=(await call('planWeeks')).weeks;
        assert.equal(shown.length,f.weeks);
        // Build 1190 adds the RIR to preview labels. Compare every slot,
        // exercise, set and rep range, with full saved prescriptions above.
        const rows=shown.map(w=>w.days.map(d=>d.preview.map(x=>[x.slotId,x.exerciseId,x.dose.split(' · RIR ')[0]])));
        assert.equal(createHash('sha256').update(JSON.stringify(rows)).digest('hex'),f.display,name);
    }
});

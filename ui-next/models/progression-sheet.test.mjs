// The Progression engine sheet model on a real engine plan (fixture).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {progressionSheetModel,methodRequest,previewRows,SCHEME_OPTIONS} from './progression-sheet.mjs';

const screen=JSON.parse(readFileSync(new URL('../fixtures/screen-ready.json',import.meta.url)));
const plan=screen.view.plan,week=plan.weeks.find(w=>w.status==='planned');

test('stand-alone schemes only: linked Texas and 5/3/1 Beginner groups stay in the builder',()=>{
    assert.ok(SCHEME_OPTIONS.length>0);
    assert.ok(SCHEME_OPTIONS.every(o=>!o.group));
    assert.ok(!SCHEME_OPTIONS.some(o=>['texas','531beg'].includes(o.scheme)));
});
test('a non-barbell lift lists the engine methods and no loadable scheme',()=>{
    const s=week.sessions.find(x=>x.exercises.some(e=>!/barbell|squat|deadlift/.test(e.exerciseId)));
    const e=s.exercises.find(e=>!/barbell|squat|deadlift/.test(e.exerciseId));
    const m=progressionSheetModel({plan,dayId:s.dayId,exerciseId:e.exerciseId});
    assert.ok(m.ready);
    assert.ok(m.methods.some(x=>x.active));
    assert.ok(m.schemes.every(x=>x.why==='Barbell lifts only'));
});
test('a method change covers every unissued week the engine allows, latest first',()=>{
    for(const s of week.sessions)for(const e of s.exercises){
        const m=progressionSheetModel({plan,dayId:s.dayId,exerciseId:e.exerciseId});
        const alt=m.methods.find(x=>x.editable&&!x.active);if(!alt)continue;
        const q=methodRequest({plan,dayId:s.dayId,exerciseId:e.exerciseId},alt.id);
        assert.ok(q);
        const steps=q.batchEdits??[{prescriptionEdit:q.prescriptionEdit}];
        const weeks=steps.map(x=>plan.weeks.findIndex(w=>w.id===x.prescriptionEdit.weekId));
        assert.deepEqual(weeks,[...weeks].sort((a,b)=>b-a));
        assert.ok(steps.every(x=>x.prescriptionEdit.method===alt.id&&x.prescriptionEdit.slotId));
        const skip=methodRequest({plan,dayId:s.dayId,exerciseId:e.exerciseId},alt.id,[steps.at(-1).prescriptionEdit.weekId]);
        assert.equal((skip?.batchEdits??(skip?[skip]:[])).length,steps.length-1);
        return;
    }
    assert.fail('no editable lift in the fixture');
});
test('preview rows show reps × percent, a rep-out marker and loads from a basis',()=>{
    const rows=previewRows([{position:1,permille:650,reps:5},{position:2,permille:875,reps:3,amrap:true}],200);
    assert.deepEqual(rows.map(r=>[r.reps,r.pct,r.load,r.amrap]),[['5','65%',130,false],['3+','87.5%',175,true]]);
});

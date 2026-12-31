import test from 'node:test';
import assert from 'node:assert/strict';
import {changes,replay,withEdit,firstPlan,materialize,documentHolds,documentOf,same} from './plan-document.mjs';

const week=(id,status,lift)=>({id,status,sessions:[{dayId:'d1',exercises:[{slotId:'s1',exerciseId:lift,sets:3}]}]});
const plan=()=>({id:'p',revision:1,preferences:{name:'A'},weeks:[week('w1','completed','bench'),week('w2','planned','bench'),week('w3','planned','bench')]});

test('changes are field by field, and replay takes them back and makes them again',()=>{
    const a=plan(),b=structuredClone(a);b.weeks[1].sessions[0].exercises[0].exerciseId='incline';delete b.preferences.name;b.ownLifts=[{x:1}];
    const steps=changes(a,b);
    assert.equal(steps.length,3);
    assert.deepEqual(replay(a,steps),b);
    assert.deepEqual(replay(b,steps,'backward'),a);
});

test('a list that changes length is one step',()=>{
    const a=plan(),b=structuredClone(a);b.weeks.push(week('w4','planned','squat'));
    const steps=changes(a,b);
    assert.equal(steps.length,1);assert.deepEqual(steps[0].p,['weeks']);
    assert.deepEqual(replay(a,steps),b);
});

test('edits in order: the first plan, the plan now, and each edit in between',()=>{
    const p0=plan();
    const p1=structuredClone(p0);p1.revision=2;p1.weeks[1].sessions[0].exercises[0].exerciseId='incline';p1.weeks[2].sessions[0].exercises[0].exerciseId='incline';
    const r1=withEdit(p0,p1,{operation:'swap_exercise',intent:{from:'bench',to:'incline',scope:'block'}});
    const p2=structuredClone(r1.plan);p2.revision=3;p2.weeks[2].sessions[0].exercises[0].sets=4;
    const r2=withEdit(r1.plan,p2,{operation:'edit_program_prescription',intent:{slotId:'s1',sets:4}});
    const doc=r2.plan;
    assert.equal(doc.edits.length,2);
    assert.deepEqual(doc.edits.map(e=>e.operation),['swap_exercise','edit_program_prescription']);
    assert.deepEqual(r1.touched,[1,2]);assert.deepEqual(r1.lockedWeeks,[]);
    assert.ok(documentHolds(doc));
    const first=firstPlan(doc);
    assert.equal(first.weeks[2].sessions[0].exercises[0].exerciseId,'bench');assert.equal(first.revision,undefined);
    assert.equal(materialize(doc,{upTo:1}).weeks[2].sessions[0].exercises[0].sets,3);
    assert.equal(materialize(doc).weeks[2].sessions[0].exercises[0].sets,4);
});

test('a change to a trained week is named, so it can be refused',()=>{
    const p0=plan(),p1=structuredClone(p0);p1.weeks[0].sessions[0].exercises[0].sets=5;
    assert.deepEqual(withEdit(p0,p1,{operation:'x'}).lockedWeeks,[0]);
});

test('a plan saved before edit lists starts one, as it is now',()=>{
    const old={...plan(),constructionRecipe:{kind:'automatic',input:{split:'ulppl'},catalogFingerprint:'c'}};
    const doc=documentOf(old);
    assert.equal(doc.source.kind,'generated');assert.equal(doc.source.input.split,'ulppl');assert.equal(doc.source.upgradedFrom,1);
    assert.deepEqual(doc.edits,[]);assert.ok(documentHolds(doc));
    const {revision,...rest}=old;assert.ok(same(firstPlan(doc),rest));
});

test('a plan whose recorded edits no longer fit is caught',()=>{
    const p0=plan(),p1=structuredClone(p0);p1.weeks[1].sessions[0].exercises[0].exerciseId='incline';
    const {plan:doc}=withEdit(p0,p1,{operation:'swap_exercise'});
    doc.weeks[1].sessions[0].exercises[0].exerciseId='dip'; // changed outside the list
    assert.equal(documentHolds(doc),false);
});

test('an appended week cannot hide a changed completed or issued week',()=>{
    const a=plan();
    a.weeks[1].status='issued';
    const b=structuredClone(a);
    b.weeks.push(week('w4','planned','squat'));
    assert.deepEqual(withEdit(a,b).lockedWeeks,[]);
    b.weeks[0].sessions[0].exercises[0].sets++;
    b.weeks[1].sessions[0].exercises[0].sets++;
    const r=withEdit(a,b);
    assert.deepEqual(r.lockedWeeks,[0,1]);
    assert.ok(documentHolds(r.plan));
    r.plan.edits[0].n=2;
    assert.equal(documentHolds(r.plan),false);
});

test('rolling week edits keep just the new and archived rows and replay in both directions',()=>{
    const a=plan(),b=structuredClone(a);
    b.weeks.push(week('w4','planned','squat'));
    const appended=changes(a,b);
    assert.deepEqual(appended[0].a,[]);
    assert.deepEqual(appended[0].b,[b.weeks.at(-1)]);
    assert.deepEqual(replay(b,appended,'backward'),a);
    b.weeks.shift();
    const shifted=changes(a,b);
    assert.equal(shifted.length,2);
    assert.deepEqual(replay(a,shifted),b);
    assert.deepEqual(replay(b,shifted,'backward'),a);
    b.weeks.at(-1).status='issued';
    assert.throws(()=>replay(b,shifted,'backward'),/DOES_NOT_FIT/);
});

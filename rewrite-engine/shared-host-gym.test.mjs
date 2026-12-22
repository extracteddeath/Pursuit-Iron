// Register I23: a cable lift is offered on a station only with an attachment
// that does its job; a station that names no attachments stays open.
import test from 'node:test';
import assert from 'node:assert/strict';
import {hostGymDraft} from './shared-host.mjs';

const gym=stations=>hostGymDraft({id:'g',unit:'lb',equipment:['cable'],stations});
const st=(id,attachments)=>({id,kind:'cable',minimum:5,maximum:200,increment:5,...(attachments?{attachments}:{})});
const lift=(d,pattern)=>d.movements.find(m=>pattern.test(m.exerciseId));

test('rope only: no single-handle kickback, rope pushdown-style lifts stay',()=>{
    const d=gym([st('ropes',['rope'])]);
    assert.equal(lift(d,/tri-kickback/),undefined,'a kickback needs a single handle');
    const face=lift(d,/face-pull/);assert.ok(face);assert.equal(face.variants[0].defaultAttachmentId,'rope');
});
test('a same-job attachment is used, an unrelated one is not',()=>{
    const d=gym([st('a',['d_handle']),st('b',['rope'])]);
    const k=lift(d,/tri-kickback/);assert.ok(k);
    assert.deepEqual(k.variants.map(v=>[v.id,v.defaultAttachmentId]),[['a','d_handle']]);
    assert.equal(k.defaultId,'a');
});
test('a station that lists no attachments stays open with none',()=>{
    const d=gym([st('plain')]);
    const k=lift(d,/tri-kickback/);assert.ok(k);assert.equal(k.variants[0].defaultAttachmentId,'none');
});

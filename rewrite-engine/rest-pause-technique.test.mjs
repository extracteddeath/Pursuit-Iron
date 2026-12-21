// Rest-pause (Android "RP" set type) as an explicit amplifier on the final
// working set: two clusters at the same load, ~15 s apart, never more sets.
import test from 'node:test';
import assert from 'node:assert/strict';
import {compileTechnique,reviewTechniqueLoads} from './technique-policy.mjs';
import {validTechniqueProtocol} from './technique-runtime.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

const machine=EXERCISES.find(e=>!e.flags.barbell&&!e.flags.bodyweight&&e.flags.compound&&Number(e.stability)>=5);
const barbell=EXERCISES.find(e=>e.flags.barbell&&e.flags.compound);

test('rest-pause compiles for a stable compound or isolation lift with two same-load clusters',()=>{
    const c=compileTechnique(machine,'hypertrophy_compound','hypertrophy_accumulation','intermediate','rest_pause');
    assert.equal(c.status,'technique_compiled');
    const p=c.proposal;
    assert.equal(p.type,'rest_pause');
    assert.deepEqual(p.stages.map(s=>[s.reps,s.restBeforeSeconds,s.loadPermille]),[[[2,4],15,1000],[[2,4],15,1000]]);
    assert.equal(p.additionalWorkingSets,0);
    assert.equal(p.extraSeconds,60);
    assert.ok(validTechniqueProtocol(p));
});
test('rest-pause keeps the technique policy limits: no barbell, no novice, no strength phase',()=>{
    assert.equal(compileTechnique(barbell,'hypertrophy_compound','hypertrophy_accumulation','advanced','rest_pause').status,'technique_unresolved');
    assert.equal(compileTechnique(machine,'hypertrophy_compound','hypertrophy_accumulation','novice','rest_pause').status,'technique_unresolved');
    assert.equal(compileTechnique(machine,'hypertrophy_compound','strength_accumulation','advanced','rest_pause').status,'technique_unresolved');
});
test('rest-pause clusters use the exact final working load',()=>{
    const p=compileTechnique(machine,'hypertrophy_compound','hypertrophy_accumulation','advanced','rest_pause').proposal;
    const r=reviewTechniqueLoads({technique:p,inventory:{kind:'exact',unit:'lb',loads:[100,110,120]},slotId:'s',workingSets:3,
        baseSet:{status:'performed',verified:true,position:3,kind:'working',slotId:'s',receiptId:'r',reps:10,rir:1,load:120,unit:'lb'}});
    assert.equal(r.status,'technique_review');
    assert.deepEqual(r.proposal.rows.map(x=>[x.stage,x.load,x.reps]),[[1,120,[2,4]],[2,120,[2,4]]]);
});

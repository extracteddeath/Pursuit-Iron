import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {selectProgressionMethod} from './progression-selection.mjs';
const context=(id,overrides={})=>({exercise:EXERCISES.find(e=>e.id===id),
    role:'primary_strength',phase:'strength_accumulation',experience:'novice',
    loadingMode:'external_load',...overrides});
test('auto selection reflects role, experience, actual load changes and phase',()=>{
    assert.equal(selectProgressionMethod(context('barbell_bench')).method,'linear');
    assert.equal(selectProgressionMethod(context('barbell_bench',{experience:'advanced'})).method,'double');
    assert.equal(selectProgressionMethod(context('barbell_bench',{phase:'peak'})).method,'double');
    assert.equal(selectProgressionMethod(context('incline_db_press',{experience:'advanced',quickLoadChanges:true})).method,'dynamic');
    assert.equal(selectProgressionMethod(context('db_curl',{role:'hypertrophy_isolation',quickLoadChanges:true})).method,'double');
    assert.equal(selectProgressionMethod(context('pullup',{loadingMode:'bodyweight'})).method,'ladder');
});
test('explicit choices win and unsupported methods cannot silently fall back',()=>{
    const r=selectProgressionMethod(context('barbell_bench',{requestedMethod:'linear',manualMethod:'ladder'}));
    assert.equal(r.method,'ladder');
    assert.equal(r.source,'manual');
    assert.equal(selectProgressionMethod(context('barbell_bench',{manualMethod:'wave'})).reason,'METHOD_NOT_IMPLEMENTED');
    assert.equal(selectProgressionMethod(context('pullup',{loadingMode:'bodyweight',manualMethod:'linear'})).reason,'BODYWEIGHT_METHOD_UNSUPPORTED');
    assert.equal(selectProgressionMethod(context('barbell_bench',{manualMethod:'bogus'})).reason,'UNKNOWN_METHOD');
});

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
    assert.equal(selectProgressionMethod(context('barbell_bench',{manualMethod:'wave'})).reason,'WAVE_CONTEXT_REQUIRED');
    assert.equal(selectProgressionMethod(context('pullup',{loadingMode:'bodyweight',manualMethod:'linear'})).reason,'BODYWEIGHT_METHOD_UNSUPPORTED');
    assert.equal(selectProgressionMethod(context('barbell_bench',{manualMethod:'bogus'})).reason,'UNKNOWN_METHOD');
});

test('advanced selection requires reliable movement, low reps and actual context',()=>{
    const base={experience:'advanced',phase:'peak',reps:[3,5],effortEvidenceReady:true};
    assert.equal(selectProgressionMethod(context('barbell_bench',base)).method,'e1rm');
    assert.equal(selectProgressionMethod(context('barbell_bench',{...base,effortEvidenceReady:false})).method,'double');
    assert.equal(selectProgressionMethod(context('barbell_bench',{...base,phase:'intensification',
        approvedWaveReady:true,blockWeeks:6})).method,'wave');
    assert.equal(selectProgressionMethod(context('barbell_bench',{...base,manualMethod:'e1rm',
        effortEvidenceReady:false})).reason,'E1RM_CONTEXT_REQUIRED');
    assert.equal(selectProgressionMethod(context('db_curl',{...base,manualMethod:'e1rm',
        role:'hypertrophy_isolation'})).reason,'E1RM_CONTEXT_REQUIRED');
});

// B1115: Auto matches the original engine's per-exercise choices. Peak,
// maintenance and recovery keep per-set loading for quick-change compounds,
// and novices take simple load steps on any loadable, stable compound.
test('conservative phases keep positional loading and novices progress compounds linearly',()=>{
    for(const phase of ['peak','maintenance','recovery']){
        const r=selectProgressionMethod(context('incline_db_press',{role:'hypertrophy_compound',experience:'advanced',phase,quickLoadChanges:true}));
        assert.equal(r.method,'dynamic',phase);
        assert.equal(r.reason,'CONSERVATIVE_PHASE_POSITIONAL');
        assert.equal(selectProgressionMethod(context('db_curl',{role:'hypertrophy_isolation',experience:'advanced',phase,quickLoadChanges:true})).method,'double',phase);
        assert.equal(selectProgressionMethod(context('barbell_bench',{experience:'advanced',phase})).method,'double',phase);
    }
    const novice=selectProgressionMethod(context('leg_press',{role:'hypertrophy_compound',phase:'hypertrophy_accumulation',quickLoadChanges:true}));
    assert.equal(novice.method,'linear');
    assert.equal(novice.reason,'NOVICE_LOADABLE_COMPOUND');
    assert.equal(selectProgressionMethod(context('db_curl',{role:'hypertrophy_isolation',phase:'hypertrophy_accumulation',quickLoadChanges:true})).method,'double');
});

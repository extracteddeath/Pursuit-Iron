import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewBuilderRequest} from './builder-request.mjs';
import {normalizeBuilderChoices} from './browser-builder-choices.mjs';
import {compileAutomaticIntent} from './automatic-intent.mjs';
import {planCycle} from './phase-policy.mjs';
import {auditFixedSwapWeek} from './plan-operations.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

function review(split,days){
    return reviewBuilderRequest({state:{kind:1,goal:2,exp:2,len:120,mus:{},split,days},adv:{barbellCap:4}});
}

test('older choices replay unchanged and new drafts explicitly request optional work',()=>{
    const {choices,normalized}=review('ulppl',5);
    const {automaticAmplifiers,heavySingles,...legacy}=choices;
    assert.equal(automaticAmplifiers,true);
    assert.equal(heavySingles,true);
    assert.ok(normalized.input.phases.every(p=>p.builderExtras.extensions&&p.builderExtras.singles));
    assert.ok(normalizeBuilderChoices(legacy).input.phases.every(p=>!p.builderExtras));
    const one=normalizeBuilderChoices({...legacy,automaticAmplifiers:true});
    assert.ok(one.input.phases.every(p=>p.builderExtras.extensions&&!p.builderExtras.singles));
});

for(const [split,days] of [['bro',5],['upper_lower',6],['glute_focus',5]]){
    test('budgeted peak and primer clocks for '+split,()=>{
        const {normalized}=review(split,days);
        const c=compileAutomaticIntent({...normalized.input,catalog:EXERCISES},{focusedChestPhaseExperiment:true});
        const peak=c.contract.phases.at(-1);
        assert.equal(peak.terminalPrimer,true);
        assert.ok(peak.days.every(d=>d.maxBarbellVisits<=d.maxVisits&&d.maxBarbellVisits<=4));
        const r=planCycle(c.contract);
        assert.equal(r.status,'cycle_constructed_for_review',r.reason);
        const weeks=r.proposal.weeks.filter(w=>w.phase==='peak');
        assert.equal(weeks.length,2);
        const primers=weeks[0].sessions.flatMap(s=>s.exercises).filter(e=>e.prescription.speedPrimer);
        assert.ok(primers.length);
        assert.ok(primers.every(e=>e.prescription.restSeconds===120));
        for(const w of weeks){
            const check=auditFixedSwapWeek(w,EXERCISES);
            assert.equal(check.status,'pass');
            assert.deepEqual(check.days,w.audit.days);
        }
    });
}

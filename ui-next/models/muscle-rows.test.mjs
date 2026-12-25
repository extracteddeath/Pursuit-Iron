// Haiden, Dec 22: "Back is just 'back' instead of upper back, lower back,
// and lats." Weekly volume rows show the three back regions from the
// engine's own ledgers of a real ULPPL week.
import test from 'node:test';
import assert from 'node:assert/strict';
import {muscleRows} from './muscle-rows.mjs';
import {normalizeBuilderChoices} from '../../rewrite-engine/browser-builder-choices.mjs';
import {planAutomaticCycle} from '../../rewrite-engine/automatic-intent.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';

const MUS=[['chest','Chest'],['back','Back'],['biceps','Biceps']];
test('back shows as lats, upper back and lower back from the week ledgers',()=>{
    const n=normalizeBuilderChoices({name:'T',operation:'create_program',experience:'advanced',volumeApproach:'balanced',split:'ulppl',count:5,minutes:90,barbellCap:2,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','pullup_bar'],musclePriorities:{chest:'high'},
        spreadSessions:true,forearmsOnLower:true,allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:true,includeWarmups:true,automaticPairing:'none',
        strengthStyle:'top_backoff',phases:[{phase:'hypertrophy_accumulation',weeks:2}],anchors:[],excludedExerciseIds:[]});
    const r=planAutomaticCycle({...n.input,catalog:EXERCISES});
    assert.equal(r.status,'cycle_constructed_for_review',r.reason);
    const ledgers=r.proposal.weeks[0].audit.ledgers,L=new Map(ledgers.map(l=>[l.id,l.actual/1000]));
    const rows=muscleRows(ledgers,MUS);
    assert.deepEqual(rows.map(r=>r.m).filter(m=>m!=='Lower back'),['Chest','Lats','Upper back','Biceps']);
    assert.ok(!rows.some(r=>r.m==='Back'));
    const lats=rows.find(r=>r.k==='lats'),upper=rows.find(r=>r.k==='upper_back');
    assert.equal(lats.dv,L.get('direct.lats'));assert.equal(lats.dv+lats.fv,Math.max(L.get('direct.lats'),L.get('region.lats')));
    assert.equal(upper.dv,L.get('direct.upper_back'));
    const lower=rows.find(r=>r.k==='lower_back');
    if(lower)assert.equal(lower.dv,L.get('direct.lower_back'));else assert.ok(!(L.get('direct.lower_back')>0)&&!(L.get('fractional.lower_back')>0));
    assert.deepEqual(muscleRows([],MUS),[]);
});

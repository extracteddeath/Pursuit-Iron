import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {constructCycle} from './construct-cycle.mjs';
const ex=EXERCISES.find(e=>e.id==='overhead_cable_triceps');
const fixture=()=>({catalog:[ex],equipment:['cable'],excludedExerciseIds:[],allowBodyweight:false,
    blocks:[{id:'h',phase:'hypertrophy_accumulation',weeks:[{
        days:[{id:'upper',maximumSeconds:600,overheadSeconds:60,maxVisits:3,maxBarbellVisits:0}],
        visits:[{id:'upper:triceps',exerciseId:ex.id,dayId:'upper',role:'hypertrophy_isolation',
            requiredSets:3,minimumVisitSets:2,maximumSets:3,setupSeconds:45,activeSeconds:35,restSeconds:90}],
        targets:[{id:'direct.triceps',min:3000,preferred:3000,max:3000,weight:3}],
        recoveryBudgets:[{id:'weekly',dimension:'systemic',dayIds:['upper'],maximumPoints:60}],
        automaticTechniques:{enabled:true,weeklyMaximum:1,dailyMaximum:1,maximumAffectedDailyMilliSets:4000,
            experience:'advanced',musclePriorities:{triceps:'high'},allowedTypes:['myo_reps','lengthened_partials','drop_set']},
        minimumWorkingSets:3,maximumWorkingSets:3,minimumPreviousSetRatioPermille:0,
        maximumPreviousSetRatioPermille:null
    }]}]});
const get=r=>{const result=constructCycle(r);assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify(result.detail));return result.proposal.weeks[0];};
test('automatic extension is opt-in, deterministic, and keeps exact working rows and muscle dose',()=>{
    const r=fixture(),before=structuredClone(r),enhanced=get(r);
    assert.equal(enhanced.techniqueEvidence.added.length,1);
    assert.equal(enhanced.techniqueEvidence.added[0].type,'lengthened_partials');
    assert.equal(enhanced.sessions[0].exercises[0].prescription.advancedTechnique.type,'lengthened_partials');
    assert.deepEqual(r,before);
    assert.deepEqual(get(r),enhanced);
    r.blocks[0].weeks[0].automaticTechniques=false;
    const plain=get(r);
    assert.deepEqual(enhanced.rows,plain.rows);
    assert.equal(enhanced.audit.workingSets,3);
    assert.equal(enhanced.audit.days[0].seconds-plain.audit.days[0].seconds,25);
    assert.equal(enhanced.audit.ledgers.find(x=>x.id==='direct.triceps').actual,3000);
});
test('time or fatigue constraints reject optional extensions without trimming work',()=>{
    const r=fixture(),w=r.blocks[0].weeks[0];
    w.days[0].maximumSeconds=390;
    let result=get(r);
    assert.equal(result.techniqueEvidence.added.length,0);
    assert.ok(result.techniqueEvidence.rejected.some(e=>e.issues.includes('TIME:upper')));
    assert.equal(result.audit.workingSets,3);
    w.days[0].maximumSeconds=600;
    w.recoveryBudgets[0].maximumPoints=ex.fatigue.systemic*3;
    result=get(r);
    assert.equal(result.techniqueEvidence.added.length,0);
    assert.ok(result.techniqueEvidence.rejected.some(e=>e.issues.includes('DOSE:fatigue.weekly')));
});
test('protected prescriptions, missing recovery budgets, novices and non-focus work are not amplified',()=>{
    for(const mutate of [
        w=>{w.visits[0].userOwned=true;},
        w=>{delete w.recoveryBudgets;},
        w=>{w.automaticTechniques.experience='novice';},
        w=>{w.automaticTechniques.musclePriorities={triceps:'normal'};},
        w=>{w.automaticTechniques.weeklyMaximum=0;}
    ]){
        const r=fixture();mutate(r.blocks[0].weeks[0]);
        assert.equal(get(r).techniqueEvidence.added.length,0);
    }
});

test('four and five straight sets may receive extensions without losing required dose',()=>{
    for(const sets of [4,5]){
        const r=fixture(),w=r.blocks[0].weeks[0];
        w.days[0].maximumSeconds=1000;
        w.visits[0].requiredSets=sets;w.visits[0].maximumSets=sets;
        w.targets[0]={...w.targets[0],min:sets*1000,preferred:sets*1000,max:sets*1000};
        w.minimumWorkingSets=sets;w.maximumWorkingSets=sets;
        w.automaticTechniques.maximumAffectedDailyMilliSets=sets*1000;
        w.recoveryBudgets[0].maximumPoints=ex.fatigue.systemic*(sets+3);
        const enhanced=get(r);
        assert.equal(enhanced.techniqueEvidence.added.length,1);
        assert.equal(enhanced.audit.workingSets,sets);
        assert.equal(enhanced.audit.ledgers.find(t=>t.id==='direct.triceps').actual,sets*1000);
        w.automaticTechniques.maximumAffectedDailyMilliSets=(sets-1)*1000;
        const limited=get(r);
        assert.equal(limited.techniqueEvidence.added.length,0);
        assert.ok(limited.techniqueEvidence.ineligible.some(x=>x.reason==='DAILY_MUSCLE_DOSE_LIMIT'));
        assert.deepEqual(limited.rows,enhanced.rows);
    }
});

test('open suspension prevents automatic amplification without sacrificing required straight work',()=>{
    // A fresh input: construct-cycle keeps built cycles by their visit lists
    // and expects an input not to change after it is built.
    const normal=get(fixture()),r=fixture(),w=r.blocks[0].weeks[0];
    w.visits[0].amplifierSuspended=true;
    const suspended=get(r);
    assert.equal(suspended.techniqueEvidence.added.length,0);
    assert.ok(suspended.techniqueEvidence.ineligible.some(x=>x.reason==='OPEN_AMPLIFIER_SUSPENSION'));
    assert.deepEqual(suspended.rows,normal.rows);
    assert.equal(suspended.audit.workingSets,normal.audit.workingSets);
    assert.equal(suspended.audit.ledgers.find(x=>x.id==='direct.triceps').actual,3000);
    assert.equal(suspended.sessions[0].exercises[0].prescription.advancedTechnique,undefined);
    assert.equal(normal.audit.days[0].seconds-suspended.audit.days[0].seconds,25);
});

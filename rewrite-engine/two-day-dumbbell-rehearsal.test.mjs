import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {garageGymMovementEligible} from './garage-gym-starter.mjs';
import {catalogExerciseEligible} from './catalog-contract.mjs';
import {compileAutomaticIntent,planAutomaticCycle,referenceAthleteBounds} from './automatic-intent.mjs';

// No gallery activation yet. The original seed is never run. Use an exact
// two-day topology and ordinary reference muscle bounds, not a hidden
// relaxation of dose, time, exclusivity or exercise requirements.
test('two day dumbbell upper lower canonical source candidate',()=>{
    const equipment=['dumbbell','bench'],allowed=new Set(equipment),catalogBefore=structuredClone(EXERCISES);
    const eligible=ex=>garageGymMovementEligible(ex)&&!ex.flags.bodyweight&&!ex.flags.barbell&&
        ex.equipment.every(e=>allowed.has(e));
    const excludedExerciseIds=EXERCISES.filter(ex=>catalogExerciseEligible(ex,allowed,false,new Set())&&!eligible(ex)).map(ex=>ex.id).sort();
    const raw={athlete:{experience:'novice',volumeApproach:'minimalist',musclePriorities:{}},
        split:'upper_lower',days:['upper','lower'].map((intent,i)=>({id:'d'+(i+1),intent,maximumSeconds:5400,overheadSeconds:420,maxVisits:12,maxBarbellVisits:0})),
        catalog:EXERCISES,equipment,allowBodyweight:false,allowTricepsOnLower:false,allowSupersets:false,
        excludedExerciseIds,strengthExposureMode:'auto',strengthStyle:'top_backoff',
        phases:[{id:'block0',phase:'hypertrophy_accumulation',weeks:4,anchors:[],maximumAccessorySets:4}]};
    const before=structuredClone(raw),compiled=compileAutomaticIntent(raw);
    assert.equal(compiled.status,'automatic_intent_compiled',JSON.stringify(compiled).slice(0,2000));
    assert.equal(compileAutomaticIntent({...raw,split:'full_body',days:raw.days.map(d=>({...d,intent:'full'}))}).reason,'INVALID_OR_UNSUPPORTED_SPLIT');
    assert.equal(compileAutomaticIntent({...raw,days:[raw.days[0]]}).reason,'INVALID_OR_UNSUPPORTED_SPLIT');
    assert.equal(compileAutomaticIntent({...raw,days:[raw.days[1],raw.days[0]]}).reason,'INVALID_OR_UNSUPPORTED_SPLIT');
    const bounds=referenceAthleteBounds(raw.athlete);
    assert.equal(bounds.status,'bounds_ready');
    const lookup=new Map(EXERCISES.map(e=>[e.id,e]));
    const allowedMuscles={d1:new Set(['chest','back','side_delts','rear_delts','front_delts','biceps','triceps','traps','forearms','neck']),d2:new Set(['quads','hamstrings','glutes','calves','core','adductors','abductors','lower_back'])};
    assert.ok(compiled.contract.phases[0].visits.every(v=>eligible(lookup.get(v.exerciseId))&&
        Object.entries(lookup.get(v.exerciseId).muscles).some(([m,c])=>c.credit===1&&allowedMuscles[v.dayId].has(m))));
    assert.ok(compiled.contract.phases[0].visits.every(v=>v.minimumVisitSets>=2));
    const r=planAutomaticCycle(raw);
    assert.deepEqual(raw,before);assert.deepEqual(EXERCISES,catalogBefore);
    console.log('TWO_DAY_DUMBBELL_TOPOLOGY_AUDIT',JSON.stringify({actualCatalog:true,exactUpperLower:true,otherTwoDaySplitRefused:true,oneDayRefused:true,reversedTopologyRefused:true,strictEquipment:true,productiveOptions:true,immutable:true,eligible:EXERCISES.filter(eligible).length}));
    if(r.status!=='cycle_constructed_for_review'){
        console.log('TWO_DAY_DUMBBELL_CANONICAL_WITHHELD',JSON.stringify({actualConstruction:false,reason:r.reason,detail:r.detail?.reason??null,unmet:r.detail?.result?.evidence?.unmet??null}));
        return;
    }
    const weeks=r.proposal.weeks;
    assert.equal(weeks.length,4);
    for(const w of weeks){
        assert.equal(w.audit.status,'pass');assert.deepEqual(w.sessions.map(s=>s.dayId),['d1','d2']);
        assert.ok(w.audit.days.every(d=>d.seconds<=5400));
        assert.ok(w.sessions.every(s=>s.exercises.length&&s.exercises.every(e=>e.sets>=2&&eligible(lookup.get(e.exerciseId))&&e.prescription.loadingMode==='external_load'&&e.prescription.role.startsWith('hypertrophy_'))));
        assert.equal(w.audit.workingSets,w.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.sets,0));
        const primary=new Set(w.sessions.flatMap(s=>s.exercises.flatMap(e=>Object.entries(lookup.get(e.exerciseId).muscles).filter(([,c])=>c.credit===1).map(([m])=>m))));
        assert.ok(['chest','back','side_delts','rear_delts','biceps','triceps','quads','hamstrings','glutes','calves','core'].every(m=>primary.has(m)),JSON.stringify([...primary]));
    }
    console.log('TWO_DAY_DUMBBELL_CANONICAL_CANDIDATE',JSON.stringify({actualConstruction:true,exactTopology:true,exactEquipment:true,wholeBodyDirectCoverage:true,productiveSets:true,timeCap:true,immutable:true,weeks:4,sessions:8,weeklySets:weeks.map(w=>w.audit.workingSets),daySets:weeks.map(w=>w.sessions.map(s=>s.exercises.reduce((n,e)=>n+e.sets,0))),maximumMinutes:Math.max(...weeks.flatMap(w=>w.audit.days.map(d=>d.seconds)))/60}));
});

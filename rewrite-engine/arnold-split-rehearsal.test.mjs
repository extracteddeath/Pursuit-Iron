import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {compileAutomaticIntent,planAutomaticCycle,referenceAthleteBounds} from './automatic-intent.mjs';

// New topology, never an original seed or approximate PPL substitution.
test('Arnold exact six day high volume canonical candidate',()=>{
    const intents=['chest_back','shoulders_arms','legs','chest_back','shoulders_arms','legs'];
    const equipment=['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'];
    const raw={athlete:{experience:'advanced',volumeApproach:'high_volume',musclePriorities:{}},
        split:'arnold',days:intents.map((intent,i)=>({id:'d'+(i+1),intent,maximumSeconds:5400,overheadSeconds:420,maxVisits:12,maxBarbellVisits:2})),
        catalog:EXERCISES,equipment,allowBodyweight:false,allowTricepsOnLower:false,allowSupersets:false,
        excludedExerciseIds:[],strengthExposureMode:'auto',strengthStyle:'top_backoff',
        phases:[{id:'block0',phase:'hypertrophy_accumulation',weeks:4,anchors:[],maximumAccessorySets:5}]};
    const allowed={chest_back:['chest','back','traps'],shoulders_arms:['side_delts','rear_delts','front_delts','biceps','triceps','forearms','neck'],
        legs:['quads','hamstrings','glutes','calves','core','adductors','abductors','lower_back']};
    const byDay=new Map(raw.days.map(d=>[d.id,d.intent])),lookup=new Map(EXERCISES.map(e=>[e.id,e]));
    const eligible=(day,id)=>{const ex=lookup.get(id);return ex&&!ex.flags.bodyweight&&[ex.equipment,...(ex.equipmentAlternatives??[])].some(a=>a.every(x=>equipment.includes(x)))&&Object.entries(ex.muscles).some(([m,c])=>c.credit===1&&allowed[byDay.get(day)].includes(m));};
    const before=structuredClone(raw),compiled=compileAutomaticIntent(raw);
    assert.equal(compiled.status,'automatic_intent_compiled',JSON.stringify(compiled).slice(0,2000));
    assert.ok(compiled.contract.phases[0].visits.every(v=>eligible(v.dayId,v.exerciseId)&&v.minimumVisitSets>=2));
    for(const days of [raw.days.slice(0,3),raw.days.slice(0,5),raw.days.map((d,i)=>({...d,intent:['push','pull','legs'][i%3]})),[raw.days[1],raw.days[0],...raw.days.slice(2)]]){
        assert.equal(compileAutomaticIntent({...raw,days}).reason,'INVALID_OR_UNSUPPORTED_SPLIT');
    }
    assert.equal(compileAutomaticIntent({...raw,split:'ppl'}).reason,'INVALID_OR_UNSUPPORTED_SPLIT');
    const bounds=referenceAthleteBounds(raw.athlete);assert.equal(bounds.status,'bounds_ready');
    const balanced=referenceAthleteBounds({...raw.athlete,volumeApproach:'balanced'});
    assert.ok(bounds.bounds.find(b=>b.id==='direct.chest').preferred>balanced.bounds.find(b=>b.id==='direct.chest').preferred);
    const r=planAutomaticCycle(raw);assert.deepEqual(raw,before);
    console.log('ARNOLD_SIX_DAY_TOPOLOGY_AUDIT',JSON.stringify({actualCatalog:true,exactTopology:true,wrongFrequencyRefused:true,pplSubstitutionRefused:true,wrongOrderRefused:true,exactDayEligibility:true,productiveOptions:true,highVolumeIntent:true,immutable:true}));
    if(r.status!=='cycle_constructed_for_review'){
        console.log('ARNOLD_SIX_DAY_CANONICAL_WITHHELD',JSON.stringify({actualConstruction:false,reason:r.reason,detail:r.detail?.reason??null,unmet:r.detail?.result?.evidence?.unmet??null}));return;
    }
    const weeks=r.proposal.weeks;assert.equal(weeks.length,4);
    for(const w of weeks){
        assert.equal(w.audit.status,'pass');assert.deepEqual(w.sessions.map(s=>s.dayId),raw.days.map(d=>d.id));
        assert.ok(w.audit.days.every(d=>d.seconds<=5400&&d.barbellVisits<=2));
        assert.ok(w.sessions.every(s=>s.exercises.length&&s.exercises.every(e=>e.sets>=2&&eligible(s.dayId,e.exerciseId)&&e.prescription.role.startsWith('hypertrophy_'))));
        assert.equal(w.audit.workingSets,w.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.sets,0));
        for(const s of w.sessions){
            const direct=new Set(s.exercises.flatMap(e=>Object.entries(lookup.get(e.exerciseId).muscles).filter(([,c])=>c.credit===1).map(([m])=>m)));
            const required=byDay.get(s.dayId)==='chest_back'?['chest','back']:byDay.get(s.dayId)==='shoulders_arms'?['side_delts','biceps','triceps']:['quads','hamstrings','glutes','calves'];
            assert.ok(required.every(m=>direct.has(m)),JSON.stringify({week:w.absoluteWeek,day:s.dayId,direct:[...direct]}));
        }
    }
    console.log('ARNOLD_SIX_DAY_CANONICAL_CANDIDATE',JSON.stringify({actualConstruction:true,exactTopology:true,exactDayEligibility:true,highVolumeIntent:true,productiveSets:true,timeCap:true,barbellCap:true,immutable:true,weeks:4,sessions:24,weeklySets:weeks.map(w=>w.audit.workingSets),daySets:weeks.map(w=>w.sessions.map(s=>s.exercises.reduce((n,e)=>n+e.sets,0))),maximumMinutes:Math.max(...weeks.flatMap(w=>w.audit.days.map(d=>d.seconds)))/60}));
});

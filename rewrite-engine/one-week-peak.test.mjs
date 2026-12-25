// Planner register I16: a one-week peak is a manual choice. A fixed cycle
// may end with one peak week and still runs; Auto Coach rotation needs two
// peak weeks (same-phase evidence) and says so instead of building.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5}};
const base={name:'Peak',experience:'advanced',volumeApproach:'balanced',minutes:60,barbellCap:2,equipment:GYM.equipment,musclePriorities:{},
    allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:false,automaticPairing:'none',
    strengthStyle:'top_backoff',split:'upper_lower',count:4,excludedExerciseIds:[],
    anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'}]};
async function host(){
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(r.error+' '+r.message);return r.result;};
    assert.equal((await call('registerHostGym',GYM)).status,'gym_registered');
    return call;
}
test('a fixed cycle may end with a one-week peak, and its peak week starts',{timeout:300000},async()=>{
    const call=await host();
    const c=await call('createPlanFromChoices',{...base,operation:'create_cycle',
        phases:[{phase:'strength_accumulation',weeks:1},{phase:'peak',weeks:1}]});
    assert.equal(c.status,'transaction_committed',JSON.stringify(c).slice(0,300));
    const weeks=await call('planWeeks',{});
    assert.deepEqual(weeks.weeks.map(w=>w.phase),['Strength','Peak']);
    // Train the strength week, then the peak week starts like any other.
    for(let n=0;n<4;n++){
        const ex=(await call('read')).view.nextSession.session.exercises;
        const r=await call('recordWorkout',{exercises:ex.map(x=>{const sc=x.prescription.strengthScheme;
            return {slotId:x.slotId,sets:Array.from({length:x.sets},(_,i)=>({position:i+1,
                load:x.exerciseId==='barbell_bench'?(i&&sc?165:185):x.prescription.loadingMode==='external_load'?40:0,
                reps:sc?sc.rows[i].reps[0]:x.prescription.reps[0],rir:sc?sc.rows[i].rir:x.prescription.rir}))};})});
        assert.equal(r.status,'workout_recorded',n+' '+JSON.stringify(r).slice(0,300));
    }
    const s=await call('read');
    // The peak is a full-body week whose main lift runs straight sets
    // (Haiden's SekuFit plan, Dec 25 2026).
    assert.equal(s.view.nextSession.session.intent,'full');
    assert.ok(s.view.nextSession.session.exercises.some(x=>x.exerciseId==='barbell_bench'&&x.prescription.role==='primary_strength'));
    const start=await call('reviewStart',{workspaceRevision:s.workspaceRevision,calibrations:[]});
    assert.equal(start.status,'workout_start_review',JSON.stringify(start).slice(0,400));
});
test('Auto Coach rotation refuses a one-week peak and builds with two',{timeout:300000},async()=>{
    const call=await host();
    const auto={...base,operation:'create_continuous',preset:'auto_coach',goal:'strength'};
    const one=await call('createPlanFromChoices',{...auto,phases:[{phase:'strength_accumulation',weeks:3},{phase:'intensification',weeks:3},{phase:'peak',weeks:1}]});
    assert.equal(one.reason,'AUTO_ROTATION_REQUIRES_TWO_WEEK_PEAK',JSON.stringify(one).slice(0,300));
    const two=await call('createPlanFromChoices',{...auto,phases:[{phase:'strength_accumulation',weeks:3},{phase:'intensification',weeks:3},{phase:'peak',weeks:2}]});
    assert.equal(two.status,'transaction_committed',JSON.stringify(two).slice(0,300));
});

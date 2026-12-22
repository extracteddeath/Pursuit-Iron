// Planner register I36: records follow a corrected set, stay with their own
// equipment, and read the same after the workspace is reopened.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5}};
async function host(raw=null){
    const e=await createSharedEngine({raw,today:'2026-12-14',newId:randomUUID});
    let saved=raw;
    const call=async(m,a)=>{const o=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(o.error)throw Error(o.error+' '+o.message);if(o.saved)saved=o.saved;return o.result;};
    return {call,saved:()=>saved};
}
const bench=async call=>{
    const s=await call('read');
    const all=await call('readPerformanceDashboard',{workspaceRevision:s.workspaceRevision});
    const scope=all.scopes.find(x=>x.exerciseId==='barbell_bench');
    const d=await call('readPerformanceDashboard',{workspaceRevision:s.workspaceRevision,scope:scope.id});
    return {scopes:all.scopes.filter(x=>x.exerciseId==='barbell_bench').length,heaviest:d.records.heaviestLoad.value/100,
        e1rm:d.records.estimated1RM.value/100,fiveRM:d.records['loadAtReps:5']?.value/100};
};
test('a corrected set changes the records, and a reopened workspace reads the same',{timeout:300000},async()=>{
    const {call,saved}=await host();
    await call('registerHostGym',GYM);
    const c=await call('createPlanFromChoices',{name:'R',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:60,barbellCap:2,
        equipment:GYM.equipment,musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:false,
        automaticPairing:'none',strengthStyle:'straight_curve',split:'upper_lower',count:4,excludedExerciseIds:[],
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'}]});
    assert.equal(c.status,'transaction_committed');
    const ex=(await call('read')).view.nextSession.session.exercises;
    const r=await call('recordWorkout',{exercises:ex.map(x=>({slotId:x.slotId,sets:Array.from({length:x.sets},(_,i)=>({position:i+1,
        load:x.exerciseId==='barbell_bench'?185:x.prescription.loadingMode==='external_load'?40:0,reps:5,rir:2}))}))});
    assert.equal(r.status,'workout_recorded');
    assert.deepEqual(await bench(call),{scopes:1,heaviest:185,e1rm:215.83,fiveRM:185});
    // Correct the first bench set to 195 × 5 in History.
    let s=await call('read');
    const h=await call('readHistory',{workspaceRevision:s.workspaceRevision,limit:5});
    const w=h.workouts[0],row=w.rows.find(x=>x.identity.exerciseId==='barbell_bench'&&x.kind==='working'&&x.status==='performed');
    const rv=await call('reviewHistoryCorrection',{workspaceRevision:s.workspaceRevision,workoutId:w.workoutId,workoutRevision:w.revision,
        rowId:row.id,actual:{load:195,reps:5,rir:2}});
    assert.equal(rv.status,'history_correction_review',JSON.stringify(rv).slice(0,300));
    const ok=await call('acceptHistoryCorrection',{fingerprint:rv.approvalFingerprint,accepted:true});
    assert.ok(!/unresolved|refus/.test(ok.status),JSON.stringify(ok).slice(0,300));
    const after=await bench(call);
    assert.deepEqual(after,{scopes:1,heaviest:195,e1rm:227.5,fiveRM:195});
    // Reopen from what the host saved: the same records.
    const again=await host(saved());
    assert.deepEqual(await bench(again.call),after);
});

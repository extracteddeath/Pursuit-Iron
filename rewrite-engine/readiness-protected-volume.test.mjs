// Planner register I18: readiness advice after hard misses is advice. With
// readiness set to review, hard overlapping work in the last 36 hours asks
// for an acknowledgement before the workout; once accepted, every lift is
// issued with its planned sets (protected volume included) and the same
// loads the plan would issue without readiness.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};
async function run(readinessMode){
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(r.error+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    const c=await call('createPlanFromChoices',{name:'R',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:60,barbellCap:2,
        equipment:GYM.equipment,musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:false,
        automaticPairing:'none',strengthStyle:'straight_curve',split:'full_body',count:3,excludedExerciseIds:[],readinessMode,
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'}]});
    assert.equal(c.status,'transaction_committed',JSON.stringify(c).slice(0,300));
    // Three full-body days back to back, every set at RIR 0 (hard misses),
    // a few hours apart: the next day overlaps recent hard work.
    for(let n=0;n<3;n++){
        const ex=(await call('read')).view.nextSession.session.exercises;
        const r=await call('recordWorkout',{exercises:ex.map(x=>({slotId:x.slotId,sets:Array.from({length:x.sets},(_,i)=>({position:i+1,
            load:x.prescription.loadingMode==='external_load'?100:0,reps:x.prescription.reps[0],rir:0}))}))});
        assert.equal(r.status,'workout_recorded',JSON.stringify(r).slice(0,300));
        clock+=8*3600000;
    }
    const s=await call('read');
    const planned=s.view.nextSession.session.exercises.map(x=>[x.slotId,x.sets]);
    const start=await call('reviewStart',{workspaceRevision:s.workspaceRevision,calibrations:[]});
    return {call,start,planned};
}
const issued=async call=>{const rows=(await call('read')).view.activeWorkout.rows.filter(r=>r.kind==='working');
    const by={};for(const r of rows)(by[r.identity.slotId]??=[]).push(r.target.load);return by;};
test('hard recent work asks for a readiness review, and accepting it keeps every planned set and load',{timeout:600000},async()=>{
    const off=await run('off');
    assert.equal(off.start.status,'workout_start_review');
    await off.call('acceptStart',{});
    const baseline=await issued(off.call);
    const on=await run('review');
    assert.equal(on.start.status,'workout_start_review',JSON.stringify(on.start).slice(0,300));
    const rd=on.start.request?.readiness;
    assert.ok(rd&&rd.review?.reviewRequired===true,JSON.stringify(rd).slice(0,300));
    assert.ok(rd.review.signals.some(s=>s.kind==='recent_overlapping_hard_work'||s.kind==='combined_stress_budget'),JSON.stringify(rd.review.signals).slice(0,400));
    assert.equal(rd.review.mayAutoApply,false);
    // Not accepting it doesn't start the workout.
    const refused=await on.call('acceptStart',{});
    assert.notEqual(refused.status,'training_ready');
    assert.equal((await on.call('read')).view.activeWorkout,null);
    const ok=await on.call('acceptStart',{readinessAccepted:true,readinessReview:rd.review});
    assert.ok(['training_ready','training_screen_ready'].includes(ok.status),JSON.stringify(ok).slice(0,300));
    const got=await issued(on.call);
    for(const [slot,sets] of on.planned)assert.equal(got[slot]?.length,sets,slot+' keeps its planned sets');
    assert.deepEqual(got,baseline,'readiness changes no load or set');
});

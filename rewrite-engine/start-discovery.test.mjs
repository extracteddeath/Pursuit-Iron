// No weight review before starting (Haiden, Dec 22): a lift with no history
// is started with no weight, in any phase but recovery, and the athlete
// picks the weight during the workout from the rep and RIR target.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5}};
for(const [phase,style] of [['intensification','top_backoff'],['peak','top_backoff'],['strength_accumulation','straight_curve']])
test('a new program starting in '+phase+' ('+style+') starts with no weight asked',{timeout:300000},async()=>{
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(r.error+' '+r.message);return r.result;};
    assert.equal((await call('registerHostGym',GYM)).status,'gym_registered');
    const c=await call('createPlanFromChoices',{name:'Peak',operation:'create_cycle',experience:'advanced',volumeApproach:'balanced',minutes:60,barbellCap:2,
        equipment:GYM.equipment,musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,
        includeWarmups:false,automaticPairing:'none',strengthStyle:style,split:'upper_lower',count:4,
        phases:[{phase,weeks:2}],anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'}],excludedExerciseIds:[]});
    assert.equal(c.status,'transaction_committed',JSON.stringify(c).slice(0,300));
    const s=await call('read');
    const r=await call('reviewStart',{workspaceRevision:s.workspaceRevision,calibrations:[]});
    assert.equal(r.status,'workout_start_review',JSON.stringify(r).slice(0,500));
    assert.ok(['training_ready','training_screen_ready'].includes((await call('acceptStart',{})).status));
    const rows=(await call('read')).view.activeWorkout.rows.filter(x=>x.kind==='working');
    const bench=rows.filter(x=>x.identity.slotId==='d1:barbell_bench');
    assert.ok(bench.length>0&&bench.every(x=>x.target.load===null),'bench weight is picked in the workout');
    assert.ok(bench.every(x=>Number.isInteger(x.target.rir)),'each set keeps its RIR target');
});

test('after a discovered first week in peak, week 2 starts from what was lifted',{timeout:400000},async()=>{
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(r.error+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    await call('createPlanFromChoices',{name:'Peak',operation:'create_cycle',experience:'advanced',volumeApproach:'balanced',minutes:60,barbellCap:2,
        equipment:GYM.equipment,musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,
        includeWarmups:false,automaticPairing:'none',strengthStyle:'top_backoff',split:'upper_lower',count:4,
        phases:[{phase:'peak',weeks:2}],anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'}],excludedExerciseIds:[]});
    for(let n=0;n<4;n++){
        const ex=(await call('read')).view.nextSession.session.exercises;
        const exercises=ex.map(x=>{const sc=x.prescription.strengthScheme;
            return {slotId:x.slotId,sets:Array.from({length:x.sets},(_,i)=>({position:i+1,
                load:x.exerciseId==='barbell_bench'?(i?165:185):x.prescription.loadingMode==='external_load'?40:0,
                reps:sc?sc.rows[i].reps[0]:x.prescription.reps[0],rir:sc?sc.rows[i].rir:x.prescription.rir}))};});
        const r=await call('recordWorkout',{exercises});
        assert.equal(r.status,'workout_recorded',n+' '+JSON.stringify(r).slice(0,300));
    }
    const s=await call('read');
    const r=await call('reviewStart',{workspaceRevision:s.workspaceRevision,calibrations:[]});
    assert.equal(r.status,'workout_start_review',JSON.stringify(r).slice(0,500));
    await call('acceptStart',{});
    const bench=(await call('read')).view.activeWorkout.rows.filter(x=>x.kind==='working'&&x.identity.slotId==='d1:barbell_bench');
    assert.equal(bench[0].target.load>0,true,JSON.stringify(bench.map(b=>b.target)));
});

// Planner register I25: a week trained exactly as planned logs the same
// sets per muscle as the plan shows, direct and credited, with back as
// lats, upper back and lower back on both sides. Direct and credited are
// reported separately, never added into one number.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};
test('a week trained as planned logs the planned sets per muscle',{timeout:600000},async()=>{
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(r.error+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    const c=await call('createPlanFromChoices',{name:'V',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:60,barbellCap:2,
        equipment:GYM.equipment,musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:false,
        automaticPairing:'none',strengthStyle:'straight_curve',split:'upper_lower',count:4,excludedExerciseIds:[],
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]});
    assert.equal(c.status,'transaction_committed');
    const plan=(await call('planWeeks',{})).weeks[0];
    for(let n=0;n<4;n++){
        const ex=(await call('read')).view.nextSession.session.exercises;
        const r=await call('recordWorkout',{exercises:ex.map(x=>({slotId:x.slotId,sets:Array.from({length:x.sets},(_,i)=>({position:i+1,
            load:x.prescription.loadingMode==='external_load'?100:0,reps:x.prescription.reps[0],rir:2}))}))});
        assert.equal(r.status,'workout_recorded');assert.deepEqual([r.skipped,r.refused.length],[0,0],JSON.stringify(r.refused));
    }
    const s=await call('read');
    const lv=(await call('readPerformanceDashboard',{workspaceRevision:s.workspaceRevision,volume:true})).loggedVolume;
    assert.equal(lv.status,'ready');assert.equal(lv.workingSets,plan.planned);
    const get=(rows,m)=>rows.find(r=>r.name===m)?.sets??0;
    for(const m of plan.muscles){
        const region=['lats','upper_back'].includes(m.id);
        assert.equal(get(lv.direct,m.id),m.direct,m.id+' direct');
        // Plan rows show credited work beyond direct sets; the logged ledger
        // reports the inclusive total. Compare like with like.
        assert.equal(Math.round(((region?get(lv.regions,m.id):get(lv.credited,m.id))-m.direct)*1000)/1000,m.credited,m.id+' credited');
    }
    assert.ok(plan.muscles.some(m=>m.id==='lats')&&!plan.muscles.some(m=>m.id==='back'),'plan shows back as regions');
});

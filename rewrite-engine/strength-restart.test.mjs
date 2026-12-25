// A program never stops after ordinary training (UI handoff, Dec 22): a
// skipped or off-weight back-off set still lets the next strength session
// start, and one skipped set in the last workout still gets a next block.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};
async function engine(choices){
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(r.error+' '+r.message);return r.result;};
    assert.equal((await call('registerHostGym',GYM)).status,'gym_registered');
    const c=await call('createPlanFromChoices',choices);
    assert.equal(c.status,'transaction_committed',JSON.stringify(c).slice(0,400));
    return call;
}
// Every set at its target; a first exposure uses a plain starting load.
async function logNext(call,edit=()=>{}){
    const s=await call('read');
    const ex=s.view.nextSession.session.exercises;
    const exercises=ex.map(e=>{
        const scheme=e.prescription.strengthScheme;
        const start=e.exerciseId==='barbell_bench'?135:e.prescription.loadingMode==='external_load'?50:0;
        return {slotId:e.slotId,sets:Array.from({length:e.sets},(_,i)=>({position:i+1,
            load:scheme&&i>0?115:start,reps:scheme?scheme.rows[i].reps[0]:e.prescription.reps[0],rir:e.prescription.rir}))};
    });
    edit(exercises);
    return {result:await call('recordWorkout',{exercises}),exercises};
}
const PLANNED=async call=>{
    // The planned targets the engine issues for the next workout's bench.
    const s=await call('read');
    const r=await call('reviewStart',{workspaceRevision:s.workspaceRevision,calibrations:[]});
    return r;
};

test('a skipped or off-weight back-off set lets the next strength session start, holding the top set',{timeout:600000},async()=>{
    for(const variant of ['skipped','heavy']){
        const call=await engine({name:'Strength',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:60,barbellCap:2,
            equipment:GYM.equipment,musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,
            includeWarmups:false,automaticPairing:'none',strengthStyle:'top_backoff',split:'full_body',count:3,
            phases:[{phase:'strength_accumulation',weeks:3}],
            // Without a paused bench the heavy day keeps a top set and back-offs
            // of its own (3 sets in a strength block; Haiden's SekuFit plan).
            anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:4,role:'primary_strength'}],excludedExerciseIds:['paused_bench','pause-bench']});
        const first=await logNext(call,ex=>{
            const bench=ex.find(e=>e.slotId==='d1:barbell_bench');
            if(variant==='skipped')bench.sets[2]={skipped:true};
            else for(const s of bench.sets)s.load=135;
        });
        assert.equal(first.result.status,'workout_recorded',JSON.stringify(first.result));
        for(let i=0;i<2;i++)assert.equal((await logNext(call)).result.status,'workout_recorded');
        const start=await PLANNED(call);
        assert.equal(start.status,'workout_start_review',variant+' '+JSON.stringify(start).slice(0,500));
        await call('acceptStart',{});
        const rows=(await call('read')).view.activeWorkout.rows.filter(r=>r.kind==='working'&&r.identity.slotId==='d1:barbell_bench');
        assert.deepEqual(rows.map(r=>r.target.load),[135,120,120],variant);
    }
});

test('one skipped set in the last workout still offers a next block',{timeout:600000},async()=>{
    const call=await engine({name:'Hypertrophy',operation:'create_continuous',preset:'auto_coach',goal:'hypertrophy',
        experience:'intermediate',volumeApproach:'balanced',minutes:60,barbellCap:2,
        equipment:GYM.equipment,musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,
        includeWarmups:false,automaticPairing:'none',strengthStyle:'straight_curve',split:'upper_lower',count:4,
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[],excludedExerciseIds:[]});
    for(let n=1;n<=16;n++){
        const {result}=await logNext(call,ex=>{if(n===16)ex[0].sets.pop();});
        assert.equal(result.status,'workout_recorded',n+' '+JSON.stringify(result));
    }
    const s=await call('read');
    const next=await call('reviewNextBlock',{workspaceRevision:s.workspaceRevision});
    console.log('NEXT_BLOCK',JSON.stringify({status:next.status,reason:next.reason??null,action:next.action??next.proposal?.renewal?.action??null}).slice(0,400));
    assert.notEqual(next.status,'renewal_waiting',JSON.stringify(next).slice(0,600));
});

test('a two-day high-volume full body with every set done still offers a next block',{timeout:600000},async()=>{
    const call=await engine({name:'Full body',operation:'create_continuous',preset:'auto_coach',goal:'hypertrophy',
        experience:'intermediate',volumeApproach:'high_volume',minutes:40,barbellCap:2,
        equipment:GYM.equipment,musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,
        includeWarmups:false,automaticPairing:'none',strengthStyle:'straight_curve',split:'full_body',count:2,
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[],excludedExerciseIds:[]});
    for(let n=1;n<=8;n++)assert.equal((await logNext(call)).result.status,'workout_recorded',String(n));
    const s=await call('read');
    const next=await call('reviewNextBlock',{workspaceRevision:s.workspaceRevision});
    console.log('NEXT_BLOCK_FB',JSON.stringify({status:next.status,reason:next.reason??null}).slice(0,300));
    assert.notEqual(next.status,'renewal_waiting',JSON.stringify(next).slice(0,600));
});

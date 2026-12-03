// Paired shared-intent benchmark against consolidation-base generator.
// Same runner, common eligible catalog restrictions, alternating order.
// Differences in phase dose/time/anchor policy are disclosed, not hidden.
import {performance} from 'node:perf_hooks';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const minutes=Number(process.argv[2]);
assert.ok([90,120].includes(minutes));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const now=()=>performance.now();
async function load(){
    const [legacy,adapter,fixture,rewrite]=await Promise.all([
        import('../modules/engine-api.js'),import('../modules/next-engine/app-shell-adapter.js'),
        import('./benchmark-fixture.mjs'),import('./automatic-intent.mjs')]);
    return {...legacy,...adapter,...fixture,...rewrite};
}
function prepare(api){
    const {input}=api.focusedCycleFixture(minutes);
    // The incumbent supports standard/minimalist, not high_volume.
    // Balanced vs standard is common intent, not identical dose policy.
    input.athlete.volumeApproach='balanced';
    const focus=Object.fromEntries(Object.entries(input.athlete.musclePriorities)
        .filter(([,p])=>p!=='maintenance').map(([m,p])=>[m,p==='specialization'?2:1]));
    const config={name:'Paired benchmark',unit:'lb',goal:'both',experience:'advanced',
        split:'ulppl',days:5,session:minutes===90?'s90':'s120',weeks:10,progression:'auto',deload:false,
        equipment:[...input.equipment.filter(e=>e!=='leg_press'),'legpress'],
        focus,focusList:Object.keys(focus),reduce:['front_delts'],barbellCap:2,noBodyweight:true,
        noSupersets:true,volumeApproach:'standard',
        strengthPreferences:{bench_press:{priority:'high',frequency:2,secondaryExerciseId:'incline_db_press'},
            back_squat:{priority:'high',frequency:2},deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}}};
    const seed=7010,banned=[...input.excludedExerciseIds];
    const normalized=api.shellConfigToNextRequest(config,banned,api.EXERCISES,seed);
    input.excludedExerciseIds=[...new Set([...banned,...normalized.preferences.avoidedExercises])].sort();
    input.equipment=input.equipment.filter(e=>normalized.equipment.available.includes(e));
    const blocks=input.phases.map(p=>({phase:p.phase,weeks:p.weeks,split:'ulppl',days:5}));
    return {input,config,seed,banned,normalized,blocks,focus:Object.keys(focus),
        definitions:new Map(input.catalog.map(e=>[e.id,e]))};
}
function measure(api,fixture,engine){
    const {input,config,seed,banned,blocks,focus,definitions}=fixture;
    const start=now();
    try{
        let weeks,generationMs;
        if(engine==='incumbent'){
            let seq=0;
            const built=api.generateNextCycleForShell({legacyExercises:api.EXERCISES,
                config,banned,seed,templateId:'custom',blocks,adaptBetweenBlocks:false,adaptTrainingSplit:false,
                makeId:()=> 'paired-'+(++seq)});
            generationMs=now()-start;
            weeks=built.blocks.flatMap(p=>Array.from({length:p.config.weeks},(_,i)=>{
                const snap=api.captureShellVolumeSnapshot(p,i+1,api.EXERCISES);
                if(!snap||snap.missing)throw new Error('Unresolved executable projection');
                return {phase:p.nextEngine.program.phase,days:snap.sessions.map(s=>({
                    intent:s.intent,minutes:s.estimatedMinutes,
                    exercises:s.exercises.filter(e=>e.sets>0).map(e=>({id:e.exerciseId,sets:e.sets,role:e.role}))}))};
            }));
        }else{
            const result=api.planAutomaticCycle(input);
            generationMs=now()-start;
            if(result.status!=='cycle_constructed_for_review')return {status:'unresolved',generationMs,
                reason:result.reason,detail:result.detail};
            weeks=result.proposal.weeks.map(w=>({phase:w.phase,days:w.sessions.map(s=>({
                intent:s.intent,minutes:w.audit.days.find(d=>d.dayId===s.dayId).seconds/60,
                exercises:s.exercises.map(e=>({id:e.exerciseId,sets:e.sets,role:e.prescription.role}))}))}));
        }
        const metrics=weeks.map(w=>{
            const rows=w.days.flatMap(d=>d.exercises);
            const unknown=[...new Set(rows.filter(e=>!definitions.has(e.id)).map(e=>e.id))].sort();
            const excluded=[...new Set(rows.filter(e=>input.excludedExerciseIds.includes(e.id)).map(e=>e.id))].sort();
            const dose=Object.fromEntries(focus.map(m=>[m,{
                direct:rows.reduce((n,e)=>n+(definitions.get(e.id)?.muscles[m]?.credit===1?e.sets:0),0),
                fractional:Math.round(rows.reduce((n,e)=>n+e.sets*(definitions.get(e.id)?.muscles[m]?.credit??0),0)*1000)/1000}]));
            return {phase:w.phase,sets:rows.reduce((n,e)=>n+e.sets,0),
                singleSets:rows.filter(e=>e.sets===1).length,unknown,excluded,dose,
                days:w.days.map(d=>({intent:d.intent,minutes:d.minutes,sets:d.exercises.reduce((n,e)=>n+e.sets,0),
                    visits:d.exercises.length}))};
        });
        return {status:'generated',generationMs,projectionMs:now()-start-generationMs,
            hash:hash(weeks),metrics,quality:{weeks:metrics.length,
                expectedPhaseOrder:JSON.stringify(metrics.map(w=>w.phase))===JSON.stringify(input.phases.flatMap(p=>Array(p.weeks).fill(p.phase))),
                allFiveDays:metrics.every(w=>w.days.length===5),
                overCapDays:metrics.flatMap(w=>w.days).filter(d=>!Number.isFinite(d.minutes)||d.minutes>minutes+1e-6).length,
                unknown:[...new Set(metrics.flatMap(w=>w.unknown))],excluded:[...new Set(metrics.flatMap(w=>w.excluded))]}};
    }catch(error){return {status:'unresolved',elapsedMs:now()-start,code:error?.code??null,reason:String(error?.message??error)};}
}
function pair(api,f,order){
    const result={};
    for(const engine of order)result[engine]=measure(api,f,engine);
    return result;
}
const order=i=>i%2?['rewrite','incumbent']:['incumbent','rewrite'];
const samples=10;
if(process.argv[3]==='--child'){
    const api=await load(),f=prepare(api);
    console.log(JSON.stringify(pair(api,f,order(Number(process.argv[4])))));
}else{
    const api=await load(),f=prepare(api),cold=[],warm=[];
    for(let i=0;i<samples;i++){
        const child=spawnSync(process.execPath,[fileURLToPath(import.meta.url),String(minutes),'--child',String(i)],
            {encoding:'utf8',timeout:30000,maxBuffer:2*1024*1024});
        assert.equal(child.status,0,child.stderr||String(child.error));
        cold.push(JSON.parse(child.stdout.trim().split('\n').at(-1)));
    }
    pair(api,f,order(0)); // excluded warm-up
    for(let i=0;i<samples;i++)warm.push(pair(api,f,order(i)));
    const stats=xs=>{
        const s=[...xs].sort((a,b)=>a-b);
        return s.length?{n:s.length,min:s[0],median:(s[Math.floor((s.length-1)/2)]+s[Math.floor(s.length/2)])/2,max:s.at(-1)}:null;
    };
    const report=rows=>Object.fromEntries(['incumbent','rewrite'].map(engine=>{
        const all=rows.map(r=>r[engine]),good=all.filter(r=>r.status==='generated');
        return [engine,{success:good.length,unresolved:all.length-good.length,
            generationMs:stats(good.map(r=>r.generationMs)),projectionMs:stats(good.map(r=>r.projectionMs)),
            deterministic:good.length===all.length&&new Set(good.map(r=>r.hash)).size===1,
            quality:good[0]?.quality,metrics:good[0]?.metrics,
            failures:all.filter(r=>r.status!=='generated').map(({reason,code})=>({reason,code})),
            raw:all.map(({generationMs,projectionMs,elapsedMs,status,hash})=>({generationMs,projectionMs,elapsedMs,status,hash}))}];
    }));
    const ratios=rows=>stats(rows.filter(r=>r.incumbent.status==='generated'&&r.rewrite.status==='generated')
        .map(r=>(r.incumbent.generationMs+r.incumbent.projectionMs)/(r.rewrite.generationMs+r.rewrite.projectionMs)));
    console.log('PAIRED_BENCHMARK '+JSON.stringify({minutes,node:process.version,samples,
        common:{equipment:f.input.equipment,excludedExerciseIds:f.input.excludedExerciseIds,
            volumePolicies:{incumbent:f.normalized.preferences.volumeApproach,rewrite:f.input.athlete.volumeApproach},
            remainingDifferences:['anchor prescription and phase dose curves','soft session minimum and exercise hint','time estimator','legacy projection versus native executable output']},
        cold:report(cold),warm:report(warm),coldRatios:ratios(cold),warmRatios:ratios(warm)}));
}

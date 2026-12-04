// Diagnostic pilot against the consolidation-base shell generator, NOT
// the currently deployed engine. Match shared intent and expose differences.
import {performance} from 'node:perf_hooks';
import {generateNextCycleForShell,EXERCISES,captureShellVolumeSnapshot} from '../modules/engine-api.js';
import {shellConfigToNextRequest} from '../modules/next-engine/app-shell-adapter.js';
import {focusedCycleFixture} from './benchmark-fixture.mjs';
import {planAutomaticCycle} from './automatic-intent.mjs';
import {createHash} from 'node:crypto';
const minutes=Number(process.argv[2]);
if(![90,120].includes(minutes))throw new Error('Expected 90 or 120 minutes');
const {input}=focusedCycleFixture(minutes);
const focus=Object.fromEntries(Object.entries(input.athlete.musclePriorities).filter(([,p])=>p!=='maintenance').map(([m,p])=>[m,p==='specialization'?2:1]));
const config={name:'Incumbent comparison pilot',unit:'lb',goal:'both',experience:'advanced',
    split:'ulppl',days:5,session:minutes===90?'s90':'s120',weeks:10,progression:'auto',deload:false,
    equipment:[...input.equipment.filter(e=>e!=='leg_press'),'legpress'],focus,focusList:Object.keys(focus),
    reduce:['front_delts'],barbellCap:2,noBodyweight:true,noSupersets:true,volumeApproach:'high_volume',
    strengthPreferences:{bench_press:{priority:'high',frequency:2,secondaryExerciseId:'incline_db_press'},
        back_squat:{priority:'high',frequency:2},deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}}};
const seed=7010,banned=input.excludedExerciseIds;
const normalized=shellConfigToNextRequest(config,banned,EXERCISES,seed);
const blocks=input.phases.map(p=>({phase:p.phase,weeks:p.weeks,split:'ulppl',days:5}));
let seq=0;
const start=performance.now();
try{
    const built=generateNextCycleForShell({legacyExercises:EXERCISES,config,banned,seed,
        templateId:'custom',blocks,adaptBetweenBlocks:false,adaptTrainingSplit:false,makeId:()=> 'pilot-'+(++seq)});
    const generationMs=performance.now()-start,t=performance.now();
    const rows=built.blocks.flatMap(p=>Array.from({length:p.config.weeks},(_,i)=>{
        const snap=captureShellVolumeSnapshot(p,i+1,EXERCISES);
        if(!snap||snap.missing)throw new Error('Unresolved executable projection');
        const days=snap.sessions.map(s=>({intent:s.intent,sets:s.exercises.reduce((n,e)=>n+e.sets,0),
            minutes:s.estimatedMinutes,singleSets:s.exercises.filter(e=>e.sets===1).length,
            exercises:s.exercises.filter(e=>e.sets>0).map(e=>({id:e.exerciseId,sets:e.sets,role:e.role}))}));
        return {phase:p.nextEngine.program.phase,week:i+1,sets:days.reduce((n,d)=>n+d.sets,0),days,
            focus:Object.fromEntries(Object.keys(focus).map(m=>[m,snap.muscleLedger[m]??null]))};
    }));
    console.log('INCUMBENT_PILOT '+JSON.stringify({minutes,status:'generated',generationMs,projectionMs:performance.now()-t,
        normalized:{athlete:normalized.athlete,goal:normalized.goal,schedule:normalized.schedule,equipment:normalized.equipment.available,
            restrictions:normalized.restrictions,preferences:normalized.preferences},weeks:rows,
        hash:createHash('sha256').update(JSON.stringify(rows)).digest('hex')}));
}catch(error){
    console.log('INCUMBENT_PILOT '+JSON.stringify({minutes,status:'unresolved',elapsedMs:performance.now()-start,
        code:error?.code??null,message:String(error?.message??error)}));
}
const t=performance.now(),next=planAutomaticCycle(input);
console.log('REWRITE_PILOT '+JSON.stringify({minutes,status:next.status,reason:next.reason,constructionMs:performance.now()-t,
    weeks:next.proposal?.weeks.map(w=>({phase:w.phase,sets:w.audit.workingSets,days:w.audit.days}))}));

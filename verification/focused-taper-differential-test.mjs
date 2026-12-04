import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {config,ids} from './m265-generation-fixture.mjs';
import * as candidate from '../modules/engine-api.js';
import * as candidateCycle from '../modules/next-engine/cycle-runtime-adapter.js';
import * as candidateReview from '../modules/next-engine/program-refresh-review.js';

// Diagnostic differential: distinguish changed predecessor programming from
// changed peak realization. Keep the independent b1078 golden gates intact.
const focus=['chest','biceps','triceps','traps','forearms'];
const cfg={...config,goal:'both',days:5,split:'ulppl',
    equipment:[...new Set([...config.equipment,'inclinebench'])],
    focus:Object.fromEntries(focus.map(m=>[m,1])),focusList:focus,
    pressingPreference:'inc-bb-bench',strengthPreferences:{
        bench_press:{priority:'primary',frequency:2,secondaryExerciseId:'inc-bb-bench'},
        back_squat:{priority:'high',frequency:2},
        deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}}};
const phases=[{phase:'hypertrophy_accumulation',weeks:10},{phase:'strength_accumulation',weeks:5},{phase:'peak',weeks:3}];
const current={api:candidate,cycle:candidateCycle,review:candidateReview};
const basePath=process.env.ENGINE_COMPARE_BASE;
if(!basePath){
    console.log('TAPER_DIFFERENTIAL_SKIPPED: exact baseline checkout unavailable; no differential certification');
} else {
    const load=relative=>import(pathToFileURL(path.join(basePath,relative)).href);
    const baseline={api:await load('modules/engine-api.js'),cycle:await load('modules/next-engine/cycle-runtime-adapter.js'),
        review:await load('modules/next-engine/program-refresh-review.js')};
    const build=(engine,session,tag)=>engine.api.generateNextCycleForShell({
        legacyExercises:engine.api.EXERCISES,templateId:'custom',blocks:phases,adaptBetweenBlocks:true,
        adaptTrainingSplit:false,seed:7010,config:{...cfg,session},makeId:ids(tag)});
    const stage=(engine,source,prior,cycle,tag)=>{
        const result=engine.cycle.generateForecastRefreshForShell({refreshSource:source,forecastPredecessor:prior,
            legacyExercises:engine.api.EXERCISES,seed:source.seed,makeId:ids(tag)});
        const issuance={firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false,cycle,futurePreview:true};
        const staged=engine.review.reviewCompatibleProgramOptimization({source,candidate:result.program,firstWeek:1,
            history:[],issuance,legacyExercises:engine.api.EXERCISES,retainedExerciseKeys:[]}).staged;
        engine.cycle.assertForecastPredecessorContinuity(prior,staged,engine.api.EXERCISES);
        return staged;
    };
    const read=(engine,p)=>Array.from({length:p.config.weeks},(_,i)=>{
        const snap=engine.api.captureShellVolumeSnapshot(p,i+1,engine.api.EXERCISES);
        assert.ok(snap&&!snap.missing);
        assert.ok(snap.sessions.every(s=>s.estimatedMinutes<=s.maxMinutes+.001));
        return {week:i+1,sets:snap.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.sets,0),
            muscleLedger:snap.muscleLedger,regions:snap.regions,
            rows:snap.sessions.map(s=>({intent:s.intent,minutes:s.estimatedMinutes,
                exercises:s.exercises.map(e=>[e.exerciseId,e.sets,e.role,e.supersetGroup??null])}))};
    });
    const failures=[];
    for(const session of ['s60','s90','s120']){
        try{
            const old=build(baseline,session,'taper-old-'+session),fresh=build(current,session,'taper-new-'+session);
            const [oldEntry,oldStrength,oldPeak]=old.blocks,[entry,strength,peak]=fresh.blocks;
            const oldPrior=stage(baseline,oldStrength,oldEntry,old.cycle,'old-strength-'+session);
            const newPrior=stage(current,strength,entry,fresh.cycle,'new-strength-'+session);
            const oldResult=stage(baseline,oldPeak,oldPrior,old.cycle,'old-peak-'+session);
            const newResult=stage(current,peak,newPrior,fresh.cycle,'new-peak-'+session);
            // Exact same persisted baseline peak source and reviewed predecessor.
            // Do not ask the old engine to understand future engine-version state.
            const sameSource=stage(current,oldPeak,oldPrior,old.cycle,'same-source-peak-'+session);
            const oldWeeks=read(baseline,oldResult),newWeeks=read(current,newResult),sameWeeks=read(current,sameSource);
            const oldExit=read(baseline,oldPrior).at(-1),newExit=read(current,newPrior).at(-1);
            console.log('TAPER_DIFFERENTIAL '+JSON.stringify({session,oldExit,newExit,oldWeeks,newWeeks,sameWeeks}));
        }catch(error){
            failures.push({session,error:String(error),stack:error.stack});
            console.error('TAPER_DIFFERENTIAL_FAILURE '+JSON.stringify(failures.at(-1)));
        }
    }
    assert.equal(failures.length,0,'Differential fixtures must all complete: '+JSON.stringify(failures));
    console.log('PASS focused taper differential: actual old, new, and identical saved baseline inputs');
}

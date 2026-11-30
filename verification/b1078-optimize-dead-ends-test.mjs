// Build 1078: Optimize must not advertise work it can never apply.
// 1. A forecast peak optimized from its reviewed strength predecessor tapers by
//    SETS and passes the continuity review that previously refused it, which
//    blocked the whole cycle group and left the Optimize action on screen.
// 2. Completed training (done cycles, finished standalone programs) never keeps
//    the cycle action or the Home upgrade banner armed.
import assert from 'node:assert/strict';
import {generateNextCycleForShell,EXERCISES,captureShellVolumeSnapshot} from '../modules/engine-api.js';
import {generateForecastRefreshForShell,assertForecastPredecessorContinuity} from '../modules/next-engine/cycle-runtime-adapter.js';
import {reviewCompatibleProgramOptimization} from '../modules/next-engine/program-refresh-review.js';
import {cycleProgrammingReviewAvailable,programmingReviewLibrary} from '../modules/program-review.js';
import {config,ids} from './m265-generation-fixture.mjs';

const weekSets=(p,w)=>captureShellVolumeSnapshot(p,w,EXERCISES).sessions.reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0);
const distinct=(p,w)=>captureShellVolumeSnapshot(p,w,EXERCISES).sessions.reduce((n,s)=>n+new Set(s.exercises.filter(e=>e.sets>0).map(e=>e.exerciseId)).size,0);
// Each of these refused on Build 1077 with "The peak does not reduce working sets".
const cases=[[3,'s60',7000],[5,'s60',7008],[5,'s90',7010],[6,'s60',7012]];
let armed=0;
for(const [days,session,seed] of cases){
    const built=generateNextCycleForShell({legacyExercises:EXERCISES,seed,templateId:'auto_coach',
        config:{...config,goal:'both',days,session,split:'auto'},makeId:ids('b1078-'+seed)});
    const [hyp,strength,peak]=built.blocks;
    assert.deepEqual(built.blocks.map(p=>p.nextEngine.program.phase),['hypertrophy_accumulation','strength_accumulation','peak']);
    const issuance={firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false,cycle:built.cycle,futurePreview:true};
    const review=(source,predecessor,tag)=>{
        const candidate=generateForecastRefreshForShell({refreshSource:source,forecastPredecessor:predecessor,
            legacyExercises:EXERCISES,seed:source.seed,makeId:ids(tag+seed)}).program;
        return reviewCompatibleProgramOptimization({source,candidate,firstWeek:1,history:[],issuance,
            legacyExercises:EXERCISES,retainedExerciseKeys:[]}).staged;
    };
    const stagedStrength=review(strength,hyp,'b1078-s-');
    const stagedPeak=review(peak,stagedStrength,'b1078-p-');
    const prior=weekSets(stagedStrength,stagedStrength.config.weeks);
    const volumes=assertForecastPredecessorContinuity(stagedStrength,stagedPeak,EXERCISES);
    assert.ok(volumes[0]<=Math.floor(prior*.85),`${days}d ${session}: peak week 1 ${volumes[0]} must taper below strength exit ${prior}`);
    assert.ok(volumes.every((v,i)=>i===0||v<=volumes[i-1]),'Peak sets never rise week to week');
    // The taper comes from sets: the optimized peak keeps at least the
    // exercise coverage of the peak it replaces.
    assert.ok(distinct(stagedPeak,1)>=distinct(peak,1),`${days}d ${session}: optimized peak dropped exercises`);
    armed++;
}
assert.equal(armed,cases.length,'Every refused configuration was exercised');
console.log('PASS forecast peak optimization tapers sets, keeps exercises and passes continuity in '+armed+' previously refused cycles');

const old='0.65.5';
const prog=(id,extra={})=>({id,engineSource:'pursuit-next',engineSourceVersion:old,days:[{id:'d'}],...extra});
const blocks=[prog('b0',{cycleId:'c'}),prog('b1',{cycleId:'c'})];
const done={id:'c',done:true,activeBlock:1,blockIds:['b0','b1']};
const live={id:'c2',done:false,activeBlock:0,blockIds:['l0','l1']};
const liveBlocks=[prog('l0',{cycleId:'c2'}),prog('l1',{cycleId:'c2'})];
assert.equal(cycleProgrammingReviewAvailable(done,blocks),false,'A completed cycle has no group optimization route');
assert.equal(cycleProgrammingReviewAvailable(live,liveBlocks),true,'An active cycle with older blocks still offers review');
const finished=prog('f',{config:{weeks:1,deload:false},weeks:1,nextEngine:{request:{},program:{}}});
const history=[{id:'h1',programId:'f',dayId:'d',weekIndex:1,date:1,perf:{}}];
const listed=programmingReviewLibrary([...blocks,finished,...liveBlocks,prog('s')],[done,live],history).map(p=>p.id).sort();
assert.deepEqual(listed,['l0','l1','s'],'Banner lists only plans the bulk review can change');
console.log('PASS completed cycles and finished programs no longer keep Optimize prompts armed');

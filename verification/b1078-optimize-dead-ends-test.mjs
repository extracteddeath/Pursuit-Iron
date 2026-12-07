// Build 1078: Optimize must not advertise work it can never apply.
// 1. A forecast peak optimized from its reviewed strength predecessor tapers by
//    SETS and passes the continuity review that previously refused it, which
//    blocked the whole cycle group and left the Optimize action on screen.
// 2. Completed training (done cycles, finished standalone programs) never keeps
//    the cycle action or the Home upgrade banner armed.
import assert from 'node:assert/strict';
import {generateNextCycleForShell,EXERCISES,EXERCISE_MAP,captureShellVolumeSnapshot} from '../modules/engine-api.js';
import {generateForecastRefreshForShell,assertForecastPredecessorContinuity,FORECAST_PEAK_ENTRY_FRACTION} from '../modules/next-engine/cycle-runtime-adapter.js';
import {reviewCompatibleProgramOptimization} from '../modules/next-engine/program-refresh-review.js';
import {cycleProgrammingReviewAvailable,programmingReviewLibrary} from '../modules/program-review.js';
import {config,ids} from './m265-generation-fixture.mjs';
import {shellConfigToNextRequest,generateNextProgramForShell} from '../modules/next-engine/app-shell-adapter.js';
import {normalizeRequest,createMusclePrescriptions,focusedDirectWorkPolicyApplies} from '../modules/next-engine/prescription.js';
import {getNextShellCell} from '../modules/next-engine/shell-projection.js';
import {consolidateGeneratedAccessoryPairs} from '../modules/next-engine/volume-repair.js';
import {createExerciseMap} from '../modules/next-engine/exercise-db.js';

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

/* Explicit athlete pressing preference must reach real executable weeks,
 * not just the builder's strength-target summary. Keep the default matrix. */
for(const split of ['ulppl','pplul']) for(const pressingPreference of ['barbell_ohp','inc-bb-bench','barbell_bench']){
    const built=generateNextCycleForShell({legacyExercises:EXERCISES,seed:7010,templateId:'powerbuilding',
        config:{...config,equipment:[...config.equipment,'inclinebench'],goal:'both',days:5,session:'s90',split,pressingPreference},
        adaptBetweenBlocks:true,adaptTrainingSplit:false,makeId:ids('press-'+split+'-'+pressingPreference)});
    assert.deepEqual(built.blocks.map(p=>p.nextEngine.program.phase),['hypertrophy_accumulation','strength_accumulation','peak']);
    for(const block of built.blocks){
        assert.equal(block.config.split,split);
        assert.equal(block.nextEngine.request.preferences.preferredPressingExercise,pressingPreference);
        for(let w=1;w<=block.config.weeks;w++){
            const snapshot=captureShellVolumeSnapshot(block,w,EXERCISES);
            assert.ok(snapshot&&!snapshot.missing);
            const exercises=snapshot.sessions.flatMap(d=>d.exercises.filter(e=>e.sets>0));
            console.log('PRESSING_PHASE_DENSITY',JSON.stringify({split,pressingPreference,phase:block.nextEngine.program.phase,week:w,days:snapshot.sessions.map(d=>({day:d.day,movements:d.exercises.filter(e=>e.sets>0).length,workingSets:d.exercises.reduce((n,e)=>n+e.sets,0),minutes:d.estimatedMinutes}))}));
            assert.ok(exercises.some(e=>e.exerciseId===pressingPreference),split+' '+pressingPreference+' '+block.nextEngine.program.phase+' week '+w+' omitted the selected press');
            if(pressingPreference!=='barbell_ohp') for(const ex of exercises)
                assert.ok(!block.nextEngine.request.preferences.avoidedExercises.includes(ex.exerciseId),'Avoided pressing exercise was programmed: '+ex.exerciseId);
        }
    }
}
console.log('PASS all-phase press preference on actual fixed five-day powerbuilding cycles');

/* Explicit selection cannot be discarded at a protected Optimize boundary,
 * and infeasible preferences are reported before trying alternate seeds. */
{
    const cfg={...config,equipment:[...config.equipment,'inclinebench'],split:'ulppl',days:5,pressingPreference:'inc-bb-bench'};
    const request=shellConfigToNextRequest(cfg,[],EXERCISES,7010);
    assert.equal(normalizeRequest(request).preferences.preferredPressingExercise,'inc-bb-bench');
    const invalid=structuredClone(request);
    invalid.preferences.preferredPressingExercise='unknown-press';
    assert.throws(()=>normalizeRequest(invalid),/Unsupported pressing preference/);
    const unavailable=structuredClone(request);
    unavailable.restrictions.maxBarbellMovementsPerDay=0;
    assert.throws(()=>normalizeRequest(unavailable),/cannot be performed on any selected training day/);
    const banned=structuredClone(request);
    banned.preferences.avoidedExercises.push('inc-bb-bench');
    assert.throws(()=>normalizeRequest(banned),/cannot be performed on any selected training day/);
    const conflict=structuredClone(request);
    conflict.goal.liftPriorities.overhead_press='primary';
    assert.throws(()=>normalizeRequest(conflict),/conflicts with an overhead press strength target/);
    const invalidProvenance=structuredClone(request);
    invalidProvenance.preferences.pressingAvoidedExercises.push('barbell_bench');
    assert.throws(()=>normalizeRequest(invalidProvenance),/Pressing-policy exclusions/);
    assert.throws(()=>shellConfigToNextRequest({...cfg,strengthPreferences:{bench_press:{priority:'primary'},overhead_press:{priority:'primary'}}},[],EXERCISES,7010),/conflicts with your explicit overhead press strength priority/);
    const built=generateNextCycleForShell({legacyExercises:EXERCISES,seed:7010,templateId:'powerbuilding',config:cfg,
        adaptBetweenBlocks:true,adaptTrainingSplit:false,makeId:ids('press-protection')});
    const source=built.blocks[0], frozen=JSON.stringify(source);
    const issuance={firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false,cycle:built.cycle,futurePreview:false};
    const candidate={...structuredClone(source),id:'press-unsafe-candidate'};
    candidate.nextEngine.request.preferences.preferredPressingExercise='barbell_bench';
    assert.throws(()=>reviewCompatibleProgramOptimization({source,candidate,firstWeek:1,issuance,history:[],legacyExercises:EXERCISES}),/preferredPressingExercise/);
    candidate.nextEngine.request.preferences.preferredPressingExercise='inc-bb-bench';
    candidate.nextEngine.request.preferences.preferredStrengthVariants={bench_press:'barbell_bench'};
    assert.throws(()=>reviewCompatibleProgramOptimization({source,candidate,firstWeek:1,issuance,history:[],legacyExercises:EXERCISES}),/preferredStrengthVariants/);
    assert.equal(JSON.stringify(source),frozen,'Rejected Optimize choices leave the original untouched');
}
console.log('PASS invalid pressing requests fail before search; explicit pressing and secondary variants cannot drift during protected Optimize');

/* Reproduce the focused five-day athlete's crowded pull days, rather than
 * extrapolating from unfocused intermediate fixtures. The shipped 1078
 * reference produced nine visits in both strength and peak on both splits.
 * These are fixture-specific regression bounds, not universal movement caps.
 */
for(const split of ['ulppl','pplul']){
    const cfg={...config,goal:'both',days:5,session:'s90',split,experience:'intermediate',
        focus:{chest:1,biceps:1,triceps:1,traps:1,forearms:1},focusList:['chest','biceps','triceps','traps','forearms']};
    const built=generateNextCycleForShell({legacyExercises:EXERCISES,seed:7010,templateId:'powerbuilding',config:cfg,
        adaptBetweenBlocks:true,adaptTrainingSplit:false,makeId:ids('focus-density-'+split)});
    const frozen=JSON.stringify(built);
    const metrics=p=>{
        const weeks=[];
        for(let week=1;week<=p.config.weeks;week++){
            const v=captureShellVolumeSnapshot(p,week,EXERCISES);
            assert.ok(v&&!v.missing);
            const days=v.sessions.map(d=>({intent:d.intent,movements:d.exercises.filter(e=>e.sets>0).length,
                sets:d.exercises.reduce((n,e)=>n+e.sets,0),minutes:d.estimatedMinutes,
                singleSetAccessories:d.exercises.filter(e=>['hypertrophy_isolation','hypertrophy_compound'].includes(e.role)&&e.sets===1).length,
                multiSetAccessories:d.exercises.filter(e=>['hypertrophy_isolation','hypertrophy_compound'].includes(e.role)&&e.sets>=2).length}));
            assert.ok(v.sessions.every(d=>d.estimatedMinutes<=d.maxMinutes));
            const muscles=Object.fromEntries(['chest','biceps','triceps','traps','forearms','quads','hamstrings'].map(m=>[m,v.muscleLedger[m]]));
            weeks.push({week,days,muscles});
        }
        return {max:Math.max(...weeks.flatMap(w=>w.days.map(d=>d.movements))),weeks};
    };
    let prior=built.blocks[0];
    for(const source of built.blocks.slice(1)){
        const fresh=metrics(source);
        assert.ok(fresh.max<9,split+' fresh '+source.nextEngine.program.phase+' still concentrates nine movements on one day');
        const candidate=generateForecastRefreshForShell({refreshSource:source,forecastPredecessor:prior,
            legacyExercises:EXERCISES,seed:source.seed,makeId:ids('focus-refresh-'+split)}).program;
        const issuance={firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false,cycle:built.cycle,futurePreview:true};
        const {staged}=reviewCompatibleProgramOptimization({source,candidate,firstWeek:1,history:[],issuance,legacyExercises:EXERCISES});
        const volumes=assertForecastPredecessorContinuity(prior,staged,EXERCISES);
        const optimized=metrics(staged);
        assert.ok(optimized.max<9,split+' Optimize reintroduced crowded training');
        assert.equal(staged.id,source.id);assert.deepEqual(staged.schedule,source.schedule);
        if(source.nextEngine.program.phase==='peak')assert.ok(volumes.every((v,i)=>!i||v<=volumes[i-1]));
        console.log('FOCUSED_PHASE_COMPARISON '+JSON.stringify({split,phase:source.nextEngine.program.phase,fresh,optimized,volumes}));
        prior=staged;
    }
    assert.equal(JSON.stringify(built),frozen,'Forecast review must not mutate original cycle');
}
console.log('PASS high-focus fixed-cycle and Optimize density regressions with executable dose and taper');

// The executable phase split, not a stale entry request or a matching
// weekday-ID map, owns the layout of an ordinary refresh or Optimize review.
{
    const cfg={...config,goal:'both',days:5,session:'s90',split:'pplul',
        focus:{chest:1,biceps:1,triceps:1,traps:1,forearms:1},
        focusList:['chest','biceps','triceps','traps','forearms']};
    const built=generateNextCycleForShell({legacyExercises:EXERCISES,seed:7010,templateId:'powerbuilding',config:cfg,
        adaptBetweenBlocks:true,adaptTrainingSplit:false,makeId:ids('saved-split')});
    const [hyp,strength]=built.blocks;
    assert.equal(strength.nextEngine.program.split.family,'pplul');
    const issuance={firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false,cycle:built.cycle,futurePreview:true};
    const intents=p=>p.nextEngine.program.sessions.map(s=>s.intent).sort();
    assert.deepEqual(intents(strength),['legs','lower','pull','push','upper']);
    for(const stale of ['full_body',null]){
        const source=structuredClone(strength);
        if(stale===null){
            delete source.nextEngine.request.preferences.lockedSplit;
            delete source.nextEngine.request.preferences.preferredSplit;
        }else{
            source.nextEngine.request.preferences.lockedSplit=stale;
            source.nextEngine.request.preferences.preferredSplit=stale;
        }
        const frozen=JSON.stringify(source);
        const refreshed=generateNextProgramForShell({config:source.config,refreshSource:source,legacyExercises:EXERCISES,
            seed:source.seed,makeId:ids('ordinary-split-refresh-'+stale)}).program;
        const optimized=generateForecastRefreshForShell({refreshSource:source,forecastPredecessor:hyp,legacyExercises:EXERCISES,
            seed:source.seed,makeId:ids('forecast-split-refresh-'+stale)}).program;
        for(const candidate of [refreshed,optimized]){
            assert.equal(candidate.nextEngine.program.split.family,'pplul');
            assert.equal(candidate.nextEngine.request.preferences.lockedSplit,'pplul');
            assert.deepEqual(intents(candidate),intents(source));
        }
        const reviewed=reviewCompatibleProgramOptimization({source,candidate:optimized,firstWeek:1,history:[],issuance,legacyExercises:EXERCISES});
        assert.deepEqual(reviewed.staged.days.map(d=>[d.id,d.focus??d.type]),source.days.map(d=>[d.id,d.focus??d.type]));
        assert.equal(reviewed.staged.nextEngine.program.split.family,'pplul');
        assert.equal(JSON.stringify(source),frozen,'The saved phase must not be mutated');
    }
    // Identical calendar keys previously short-circuited intent alignment.
    const wrong={...structuredClone(strength),id:'wrong-realized-split'};
    wrong.nextEngine.program.split.family='full_body';
    assert.throws(()=>reviewCompatibleProgramOptimization({source:strength,candidate:wrong,firstWeek:1,
        history:[],issuance,legacyExercises:EXERCISES}),/realized training split/);
    wrong.nextEngine.program.split.family='pplul';
    wrong.days[0].focus='full';
    assert.throws(()=>reviewCompatibleProgramOptimization({source:strength,candidate:wrong,firstWeek:1,
        history:[],issuance,legacyExercises:EXERCISES}),/saved training-day intent/);
    console.log('PASS same-phase Refresh and Optimize preserve actual PPLUL split under stale and unlocked requests');
}


/* Keep the focused diagnostic separate from the unfocused legacy fixture.
 * Exercise the actual 10/5/3 custom phase lengths and explicit bench/squat
 * strength choices. This is synthetic; it is not a copy of the user's data.
 */
{
    const focus=['chest','biceps','triceps','traps','forearms'];
    const cfg={...config,goal:'both',days:5,session:'s90',split:'ulppl',
        equipment:[...new Set([...config.equipment,'inclinebench'])],
        focus:Object.fromEntries(focus.map(m=>[m,1])),focusList:focus,
        pressingPreference:'inc-bb-bench',strengthPreferences:{
            bench_press:{priority:'primary',frequency:2,secondaryExerciseId:'inc-bb-bench'},
            back_squat:{priority:'high',frequency:2},
            deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}}};
    const phases=[{phase:'hypertrophy_accumulation',weeks:10},{phase:'strength_accumulation',weeks:5},{phase:'peak',weeks:3}];
    const cycleOptions={legacyExercises:EXERCISES,templateId:'custom',blocks:phases,
        adaptBetweenBlocks:true,adaptTrainingSplit:false};
    const built=generateNextCycleForShell({...cycleOptions,seed:7010,config:cfg,makeId:ids('focused-custom-10-5-3')});
    assert.deepEqual(built.blocks.map(b=>b.config.weeks),[10,5,3]);
    const frozen=JSON.stringify(built);
    const [,strength,peak]=built.blocks;
    // Weekly totals alone cannot detect a one-set direct exercise.
    // Deliberately redistribute the verified 3+3 dose to 1+5 on
    // a saved, engine-owned strength week with a real superset.
    const uneven=structuredClone(strength);
    const originalView=captureShellVolumeSnapshot(uneven,1,EXERCISES);
    const directRows=originalView.sessions.flatMap(day=>day.exercises.filter(e=>
        (EXERCISE_MAP.get(e.exerciseId)?.muscles.triceps?.credit??0)>=1));
    assert.equal(directRows.length,2);
    assert.ok(directRows.some(e=>e.supersetGroup),'Exercise the real superset path');
    const receiver=directRows.find(e=>e.supersetGroup),donor=directRows.find(e=>e!==receiver);
    assert.equal(receiver.sets+donor.sets,6);
    uneven.nextWeekPrescriptions[receiver.shellKey][1].sets=1;
    uneven.nextWeekPrescriptions[donor.shellKey][1].sets=5;
    const unevenFrozen=JSON.stringify(uneven);
    const repairedPair=consolidateGeneratedAccessoryPairs(uneven,EXERCISES,{strengthDirectOnly:true});
    assert.equal(JSON.stringify(uneven),unevenFrozen,'Pair repair cannot mutate the source');
    const repairedView=captureShellVolumeSnapshot(repairedPair.program,1,EXERCISES);
    const repairedRows=repairedView.sessions.flatMap(day=>day.exercises.filter(e=>
        (EXERCISE_MAP.get(e.exerciseId)?.muscles.triceps?.credit??0)>=1));
    assert.ok(repairedRows.every(e=>e.sets>=2),'Satisfied weekly dose does not excuse single-set triceps');
    assert.equal(repairedView.muscleLedger.triceps.directSets,6,'Use a dose-neutral trade before adding sets');
    assert.equal(weekSets(repairedPair.program,1),weekSets(uneven,1));
    assert.ok(repairedRows.find(e=>e.shellKey===receiver.shellKey)?.supersetGroup,
        'The retained paired exercise must remain paired');
    assert.ok(repairedPair.changes.some(c=>c.week===1&&c.reason==='strength_direct_accessory_pair'));

    // Capacity search may relax the requested minimum while retaining
    // the same available maximum. A useful dose-neutral trade must
    // still be possible, but the repair may not add weekly work.
    const relaxed=structuredClone(uneven);
    relaxed.nextEngine.request.schedule.days=relaxed.nextEngine.request.schedule.days.map(d=>({...d,minMinutes:40}));
    const relaxedFrozen=JSON.stringify(relaxed);
    const relaxedRepair=consolidateGeneratedAccessoryPairs(relaxed,EXERCISES,{strengthDirectOnly:true});
    const relaxedView=captureShellVolumeSnapshot(relaxedRepair.program,1,EXERCISES);
    assert.ok(relaxedView.sessions.flatMap(d=>d.exercises)
        .filter(e=>(EXERCISE_MAP.get(e.exerciseId)?.muscles.triceps?.credit??0)>=1).every(e=>e.sets>=2),
        'Capacity-relaxed strength preserves useful direct pairs');
    for(let w=1;w<=relaxed.config.weeks;w++)
        assert.equal(weekSets(relaxedRepair.program,w),weekSets(relaxed,w),'Relaxed lower clock edge does not authorize extra work');
    assert.equal(JSON.stringify(relaxed),relaxedFrozen);
    console.log('PASS capacity-relaxed strength direct accessory pairs preserve weekly dose');

    // An Optimize review may retain the original layout instead of using
    // the regenerated roster (e.g. after a shared group blocks replacement).
    // Even an already-current engine version must repair the actual reviewed
    // cells, rather than deciding that an unchanged candidate is a no-op.
    const unchangedCandidate={...structuredClone(uneven),id:'review-pair-unchanged'};
    const futureIssuance={firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false,cycle:built.cycle,futurePreview:true};
    const reviewedPair=reviewCompatibleProgramOptimization({source:uneven,candidate:unchangedCandidate,firstWeek:1,
        history:[],issuance:futureIssuance,legacyExercises:EXERCISES});
    assert.ok(reviewedPair.refresh.weeks.some(w=>w.changes.length),'The reviewed prescription must expose the actual improvement');
    const reviewedRows=captureShellVolumeSnapshot(reviewedPair.staged,1,EXERCISES).sessions.flatMap(d=>d.exercises)
        .filter(e=>(EXERCISE_MAP.get(e.exerciseId)?.muscles.triceps?.credit??0)>=1);
    assert.ok(reviewedRows.every(e=>e.sets>=2),'Optimize must repair the actual staged direct strength rows');
    assert.equal(weekSets(reviewedPair.staged,1),weekSets(uneven,1),'Review uses the same dose-neutral correction');
    assert.equal(JSON.stringify(uneven),unevenFrozen,'Optimize review cannot modify the saved source');

    // Protect an earlier week and an issued session in the first remaining
    // week, while still repairing a later unissued occurrence of the slot.
    const partial=structuredClone(uneven);
    for(const week of [2,3]){
        partial.nextWeekPrescriptions[receiver.shellKey][week].sets=1;
        partial.nextWeekPrescriptions[donor.shellKey][week].sets=5;
    }
    const receiverDay=originalView.sessions.find(d=>d.exercises.includes(receiver)).shellDayId;
    const partialBefore=JSON.stringify(partial);
    const partialCandidate={...structuredClone(partial),id:'review-pair-partial'};
    const activeCycle={...structuredClone(built.cycle),activeBlock:strength.cycleIndex};
    const partialIssuance={firstWeek:2,issuedWeeks:[1],issuedSessions:[{weekIndex:2,dayId:receiverDay}],
        inProgress:false,cycle:activeCycle,futurePreview:false};
    const partialReview=reviewCompatibleProgramOptimization({source:partial,candidate:partialCandidate,firstWeek:2,
        history:[],issuance:partialIssuance,legacyExercises:EXERCISES});
    for(const [key,cells] of Object.entries(partial.nextWeekPrescriptions)){
        assert.deepEqual(partialReview.staged.nextWeekPrescriptions[key][1],cells[1],'Earlier week remains immutable');
        if(key.startsWith(receiverDay+':'))assert.deepEqual(partialReview.staged.nextWeekPrescriptions[key][2],cells[2],
            'The already-issued workout remains immutable');
    }
    assert.ok(captureShellVolumeSnapshot(partialReview.staged,3,EXERCISES).sessions.flatMap(d=>d.exercises)
        .filter(e=>(EXERCISE_MAP.get(e.exerciseId)?.muscles.triceps?.credit??0)>=1).every(e=>e.sets>=2),
        'The later unissued strength workout is still repaired');
    assert.equal(JSON.stringify(partial),partialBefore,'Review does not mutate the saved partial-week source');
    console.log('PASS protected Optimize direct accessory parity and issuance boundary');

    const flatPeak=structuredClone(peak);
    for(const cells of Object.values(flatPeak.nextWeekPrescriptions))
        for(let week=2;week<=flatPeak.config.weeks;week++)
            cells[week]=structuredClone(cells[1]);
    const flatSets=weekSets(flatPeak,1);
    assert.ok(flatSets<weekSets(strength,strength.config.weeks),'Flat-peak fixture already reduces work at entry');
    assert.deepEqual([2,3].map(week=>weekSets(flatPeak,week)),[flatSets,flatSets]);
    assert.throws(()=>assertForecastPredecessorContinuity(strength,flatPeak,EXERCISES),
        error=>error?.code==='NEXT_REFRESH_REVIEW_UNAVAILABLE'&&/does not reduce working sets/.test(error.message),
        'A decrease at entry cannot substitute for a taper across the peak');
    const report=(block,mode)=>{
        const req=normalizeRequest(block.nextEngine.request);
        assert.equal(req.preferences.preferredPressingExercise,'inc-bb-bench');
        assert.equal(req.goal.liftPriorities.deadlift,'maintenance');
        assert.equal(req.goal.liftPriorities.overhead_press,'maintenance');
        const directTargets=createMusclePrescriptions(req,block.nextEngine.program.phase).filter(p=>focus.includes(p.muscle));
        assert.ok(directTargets.every(p=>p.directPreferred>=p.directMinimum&&p.directPreferred<=p.preferred));
        assert.ok(directTargets.every(p=>focusedDirectWorkPolicyApplies(req,block.nextEngine.program.phase,p.muscle)));
        const weeks=[];
        for(let week=1;week<=block.config.weeks;week++){
            const view=captureShellVolumeSnapshot(block,week,EXERCISES);
            assert.ok(view&&!view.missing);
            assert.ok(view.sessions.every(s=>s.estimatedMinutes<=s.maxMinutes));
            assert.ok(view.sessions.some(s=>s.exercises.some(e=>e.exerciseId==='inc-bb-bench')));
            // Measure actual week cells separately from the phase's base
            // prescription. A passing fractional floor is not proof that
            // the athlete's direct-work or session-band preference was met.
            if(block.nextEngine.program.phase==='strength_accumulation'){
                const dose=directTargets.map(p=>{
                    const actual=view.muscleLedger[p.muscle];
                    assert.ok(actual.directSets>=p.directMinimum,
                        mode+' week '+week+' '+p.muscle+' lost focused direct minimum');
                    return {muscle:p.muscle,direct:actual.directSets,preferred:p.directPreferred,
                        directGap:Math.max(0,p.directPreferred-actual.directSets),
                        fractional:actual.fractionalSets,fractionalGap:Math.max(0,p.preferred-actual.fractionalSets)};
                });
                const sessionGaps=view.sessions.map(s=>{
                    const day=req.schedule.days.find(d=>d.day===s.day);
                    assert.ok(day,'Executable session must map to an actual schedule day');
                    const minimum=day.minMinutes??0;
                    return {day:s.day,intent:s.intent,minimum,minutes:s.estimatedMinutes,
                        gap:Math.max(0,minimum-s.estimatedMinutes)};
                });
                const tricepsRows=view.sessions.flatMap(s=>s.exercises.filter(e=>
                    (EXERCISE_MAP.get(e.exerciseId)?.muscles.triceps?.credit??0)>=1)
                    .map(e=>({day:s.day,intent:s.intent,id:e.exerciseId,sets:e.sets,
                        cap:e.workingSetCap??null,paired:!!e.supersetGroup,technique:!!e.advancedTechnique,
                        setsOwner:getNextShellCell(block,block.days.find(d=>d.id===s.shellDayId),e.shellSlot,week)?.ownership?.sets})));
                console.log('FOCUSED_STRENGTH_WEEK_GAPS '+JSON.stringify({mode,week,dose,sessionGaps,tricepsRows}));
                // This well-equipped, non-minimalist fixture has two
                // established triceps slots and ample time. Require an actual
                // improvement over the former four-set late strength weeks.
                assert.ok(view.muscleLedger.triceps.directSets>=6,
                    mode+' week '+week+' failed to meet the verified direct triceps preference');
                assert.ok(tricepsRows.every(e=>e.sets>=2),mode+' week '+week+' contains a fragmented single-set direct triceps exercise');
            }
            weeks.push({week,muscles:Object.fromEntries([...focus,'quads','hamstrings'].map(m=>[m,view.muscleLedger[m]])),
                days:view.sessions.map(s=>({intent:s.intent,minutes:s.estimatedMinutes,maxMinutes:s.maxMinutes,
                    rows:s.exercises.map(e=>({id:e.exerciseId,sets:e.sets,role:e.role}))}))});
        }
        console.log('FOCUSED_CUSTOM_10_5_3 '+JSON.stringify({mode,phase:block.nextEngine.program.phase,directTargets,weeks}));
    };
    const readWeek=(p,w)=>captureShellVolumeSnapshot(p,w,EXERCISES);
    const rows=(p,w)=>readWeek(p,w).sessions
        .map(day=>day.exercises.map(e=>[e.exerciseId,e.sets,e.role,e.supersetGroup]));
    const supersets=(p,week)=>readWeek(p,week).sessions.flatMap(day=>day.exercises.flatMap((e,i)=>{
        const next=day.exercises[i+1];
        return e.supersetGroup&&e.supersetGroup===next?.supersetGroup?[[day.shellDayId,e.exerciseId,next.exerciseId]]:[];
    }));
    // No retirement record is legitimate when no pair required consolidation.
    // Still verify every original pair remains in that case.
    const checkSupersets=(p,changes=[])=>{
        const opening=supersets(p,1);
        assert.ok(opening.length,'Exercise the enabled-superset path');
        for(let week=2;week<=3;week++){
            const retained=opening.filter(([day,...pair])=>!changes.some(change=>
                change.week===week&&change.removedDay===day&&pair.includes(change.removed)));
            assert.deepEqual(supersets(p,week),retained,'Only a pair containing a removed exercise may be retired');
        }
    };
    let prior=built.blocks[0];
    report(prior,'fresh');
    for(const source of built.blocks.slice(1)){
        report(source,'fresh');
        const {program:candidate,reviewDiagnostics}=generateForecastRefreshForShell({refreshSource:source,forecastPredecessor:prior,
            legacyExercises:EXERCISES,seed:source.seed,makeId:ids('focused-custom-refresh'),includeReviewDiagnostics:true});
        if(source===strength)console.log('FOCUSED_STRENGTH_FINALISTS '+JSON.stringify(reviewDiagnostics));
        if(source===peak)console.log('FOCUSED_PEAK_FINALISTS '+JSON.stringify(reviewDiagnostics));
        const issuance={firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false,cycle:built.cycle,futurePreview:true};
        const {staged}=reviewCompatibleProgramOptimization({source,candidate,firstWeek:1,history:[],issuance,legacyExercises:EXERCISES});
        assertForecastPredecessorContinuity(prior,staged,EXERCISES);
        if(source===peak){
            checkSupersets(staged,[...(candidate.nextEngine.executablePeakAccessoryConsolidation??[]),...(candidate.nextEngine.executablePeakSurplusConsolidation??[])]);
            const singleRows=week=>readWeek(staged,week).sessions.flatMap(day=>day.exercises)
                .filter(e=>e.sets===1&&['hypertrophy_isolation','hypertrophy_compound'].includes(e.role)).length;
            assert.ok(singleRows(2)<10&&singleRows(3)<12,'Reduce later peak fragmentation on the audited ULPPL cycle');
            const totals=[1,2,3].map(week=>weekSets(staged,week));
            const priorSets=weekSets(prior,prior.config.weeks);
            assert.equal(priorSets,71,'Verified stronger strength exit is the actual taper predecessor');
            assert.deepEqual(totals,[60,54,49],
                'The stronger audited predecessor produces a progressive taper');
            assert.ok(totals[0]<=Math.floor(priorSets*FORECAST_PEAK_ENTRY_FRACTION));
            for(const change of candidate.nextEngine.executablePeakAccessoryConsolidation??[]){
                assert.equal(change.weeklySetsBefore,change.weeklySetsAfter,'Consolidation itself must never increase or reduce total dose');
                assert.equal(change.weeklySetsAfter,totals[change.week-1],'Staged week retains the exact pre-consolidation taper dose');
            }
            const restored=JSON.parse(JSON.stringify(staged));
            for(let week=1;week<=3;week++){
                assert.deepEqual(rows(staged,week),rows(candidate,week),'Staging retains the reviewed executable roster');
                assert.deepEqual(rows(restored,week),rows(staged,week),'Cold projection retains the reviewed roster and set counts');
            }
        }
        report(staged,'optimized');
        prior=staged;
    }
    assert.equal(JSON.stringify(built),frozen);

    const unpaired=generateNextCycleForShell({...cycleOptions,seed:7012,config:{...cfg,noSupersets:true},
        makeId:ids('focused-unpaired-10-5-3')});
    const stage=(source,predecessor,cycle,retainedExerciseKeys=[],diagnosticLabel=null)=>{
        const result=generateForecastRefreshForShell({refreshSource:source,forecastPredecessor:predecessor,
            legacyExercises:EXERCISES,seed:source.seed,makeId:ids('peak-'+source.id),retainedExerciseKeys,
            includeReviewDiagnostics:!!diagnosticLabel});
        const candidate=result.program;
        if(diagnosticLabel)console.log('FOCUSED_TAPER_FINALISTS '+JSON.stringify({session:diagnosticLabel,predecessorExit:weekSets(predecessor,predecessor.config.weeks),review:result.reviewDiagnostics,repair:candidate.nextEngine.forecastPeakTaperRepair??[]}));
        const issuance={firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false,cycle,futurePreview:true};
        const {staged}=reviewCompatibleProgramOptimization({source,candidate,firstWeek:1,history:[],
            issuance,legacyExercises:EXERCISES,retainedExerciseKeys});
        assertForecastPredecessorContinuity(predecessor,staged,EXERCISES);
        return {candidate,staged};
    };
    const [base,unpairedStrength,unpairedPeak]=unpaired.blocks;
    const {candidate,staged}=stage(unpairedPeak,stage(unpairedStrength,base,unpaired.cycle).staged,unpaired.cycle);
    const changes=candidate.nextEngine.executablePeakAccessoryConsolidation??[];
    assert.ok(changes.some(change=>change.week===2&&change.after<change.before),'A later week should consolidate accessories');
    assert.ok(changes.every(change=>change.week>1),'The opening taper week must retain its prescription');
    const restored=JSON.parse(JSON.stringify(staged));
    for(let week=1;week<=3;week++){
        assert.deepEqual(rows(staged,week),rows(candidate,week),'Staging must retain the reviewed executable roster');
        assert.deepEqual(rows(restored,week),rows(staged,week),'Cold reads must retain week-local identities and sets');
    }
    const taperFailures=[];
    // Historical final-only fingerprints 37/50 predate the currently audited
    // predecessor-aware selection. They are not prescribed universal targets.
    // Anchor the exact replacement fingerprints to the executable strength exit,
    // actual opening, existing 18% later-week taper preference (2ddae142), and
    // independent direct-dose checks, rather than cutting useful work to fit 37/50.
    const focusedPeakCases=[
        ['s60',37,59,[48,43,39],[6,4,3,3,2,4,3]],
        ['s120',50,80,[66,58,53],[8,8,3,3,3,3,5]]
    ];
    const directDoseMuscles=['chest','back','biceps','triceps','traps','forearms','hamstrings'];
    for(const [session,historicalSets,expectedPrior,expectedTrajectory,expectedDirect] of focusedPeakCases){
        const expectedSets=expectedTrajectory.at(-1);
        const started=performance.now();
        const check=(name,fn)=>{
            try{fn();console.log('FOCUSED_TAPER_CHECK '+JSON.stringify({session,name,passed:true}));}
            catch(error){
                const failure={session,name,message:String(error),stack:error.stack};
                taperFailures.push(failure);
                console.error('FOCUSED_TAPER_CHECK '+JSON.stringify({...failure,passed:false}));
            }
        };
        check('scenario',()=>{
            const {cycle,blocks:[entry,strength,peak]}=generateNextCycleForShell({...cycleOptions,seed:7010,
                config:{...cfg,session},makeId:ids('triceps-peak-'+session)});
            const predecessor=stage(strength,entry,cycle).staged;
            const {candidate,staged}=stage(peak,predecessor,cycle,[],session);
            const final=readWeek(staged,3);
            const request=normalizeRequest(candidate.nextEngine.request);
            const catalog=createExerciseMap(request.customExercises);
            const credits=id=>{
                const definition=catalog.get(id);
                assert.ok(definition,'Missing canonical credit definition '+id);
                return Object.entries(definition.muscles).filter(([,m])=>m.credit!==0)
                    .map(([muscle,m])=>[muscle,m.credit]).sort(([a],[b])=>a.localeCompare(b));
            };
            console.log('FOCUSED_TAPER_ACTUAL '+JSON.stringify({session,expectedSets,historicalSets,predecessorExit:weekSets(predecessor,predecessor.config.weeks),weeklySets:[1,2,3].map(w=>weekSets(staged,w)),finalLedger:final.muscleLedger,finalRows:final.sessions.map(d=>({intent:d.intent,minutes:d.estimatedMinutes,rows:d.exercises.map(e=>({id:e.exerciseId,sets:e.sets,role:e.role,pair:e.supersetGroup??null}))}))}));
            const triceps=final.sessions.flatMap(day=>day.exercises.filter(e=>
                (EXERCISE_MAP.get(e.exerciseId)?.muscles.triceps?.credit??0)>=1));
            check('direct-triceps',()=>{
                assert.deepEqual(triceps.map(e=>e.sets),[3],'Consolidate the final-week pressdown into the existing extension');
                assert.equal(final.muscleLedger.triceps.directSets,3);
            });
            check('focused-triceps-no-single',()=>assert.ok(triceps.every(e=>e.sets>=2),
                'Focused triceps should not be fragmented when a dose-neutral multi-set alternative is lawful'));
            check('dose-neutral-redistribution',()=>{
                const redistributions=candidate.nextEngine.executablePeakAccessoryRedistribution??[];
                const surplus=candidate.nextEngine.executablePeakSurplusConsolidation??[];
                for(const change of [...redistributions,...surplus])
                    assert.ok(change.week>1&&change.week<=3,'Opening taper is protected and receipt week is valid');
                let linkedDonor=false;
                for(let week=2;week<=3;week++){
                    const changes=redistributions.filter(c=>c.week===week);
                    const later=surplus.filter(c=>c.week===week);
                    if(!changes.length&&!later.length)continue;
                    // Reverse the actual final rows in reverse transaction order.
                    // A 3+1 -> 2+2 receipt precedes the optional 2+2 -> 3
                    // retirement; it cannot require the retired donor to remain.
                    const view=readWeek(candidate,week);
                    const sets=new Map();
                    const key=(day,id)=>JSON.stringify([day,id]);
                    for(const day of view.sessions)for(const e of day.exercises){
                        const id=key(day.shellDayId,e.exerciseId);
                        assert.ok(!sets.has(id),'Ambiguous exercise identity in receipt replay');
                        sets.set(id,e.sets);
                    }
                    const total=()=>[...sets.values()].reduce((n,v)=>n+v,0);
                    for(const change of [...later].reverse()){
                        assert.equal(change.reason,'final_peak_exact_credit_surplus');
                        assert.equal(change.removedDay,change.receiverDay);
                        assert.deepEqual(credits(change.removed),credits(change.receiver));
                        const removed=key(change.removedDay,change.removed),receiver=key(change.receiverDay,change.receiver);
                        assert.ok(!sets.has(removed),'Retired identity must not exist in final rows');
                        assert.equal(sets.get(receiver),change.receiverAfter);
                        assert.equal(total(),change.weeklySetsAfter);
                        sets.set(removed,change.removedSets);
                        sets.set(receiver,change.receiverBefore);
                        assert.equal(total(),change.weeklySetsBefore);
                    }
                    for(const change of [...changes].reverse()){
                        assert.equal(change.weeklySetsBefore,change.weeklySetsAfter);
                        assert.equal(change.receiverBefore,1);
                        assert.equal(change.receiverAfter,2);
                        assert.equal(change.donorAfter,change.donorBefore-1);
                        assert.ok(change.donorAfter>=2);
                        assert.deepEqual(credits(change.receiver),credits(change.donor),
                            'Redistribution must preserve every direct and fractional muscle credit');
                        const receiver=key(change.day,change.receiver),donor=key(change.day,change.donor);
                        assert.notEqual(receiver,donor);
                        assert.equal(total(),change.weeklySetsAfter);
                        assert.equal(sets.get(receiver),change.receiverAfter,'Intermediate receiver count must replay exactly');
                        assert.equal(sets.get(donor),change.donorAfter,'Intermediate donor count must replay exactly');
                        sets.set(receiver,change.receiverBefore);
                        sets.set(donor,change.donorBefore);
                        assert.equal(total(),change.weeklySetsBefore,'Reverse redistribution is dose-neutral');
                        if(later.some(c=>c.removedDay===change.day&&c.removed===change.donor&&
                            c.receiverDay===change.day&&c.receiver===change.receiver&&c.removedSets===change.donorAfter))
                            linkedDonor=true;
                    }
                    assert.deepEqual(rows(staged,week),rows(candidate,week),
                        'Reviewed final prescriptions must survive staging');
                }
                if(session==='s120')assert.ok(linkedDonor,'Exercise the actual later retirement of a redistributed donor');
            });
            check('final-surplus-evidence',()=>{
                const changes=candidate.nextEngine.executablePeakSurplusConsolidation??[];
                assert.ok(changes.length<=1,'One bounded final-week surplus consolidation at most');
                for(const change of changes){
                    assert.equal(change.week,3);
                    assert.equal(change.reason,'final_peak_exact_credit_surplus');
                    assert.equal(change.removedSets,2);
                    assert.equal(change.receiverBefore,2);
                    assert.equal(change.receiverAfter,3);
                    assert.equal(change.weeklySetsAfter,change.weeklySetsBefore-1);
                    assert.equal(change.weeklySetsAfter,weekSets(staged,3));
                    const saved=readWeek(peak,3);
                    assert.ok(!saved.sessions.some(d=>d.exercises.some(e=>e.exerciseId===change.removed)),
                        'Never remove an established source exercise in a surplus consolidation');
                    const day=saved.sessions.find(d=>d.shellDayId===change.receiverDay);
                    assert.ok(day.exercises.some(e=>e.exerciseId===change.receiver),'Retain the established movement');
                    const actual=final.sessions.find(d=>d.shellDayId===change.receiverDay);
                    assert.ok(actual.exercises.some(e=>e.exerciseId===change.receiver&&e.sets===3));
                    assert.ok(!actual.exercises.some(e=>e.exerciseId===change.removed));
                }
                console.log('FINAL_PEAK_SURPLUS_CONSOLIDATION '+JSON.stringify({session,changes}));
            });
            // Independent disposition: preserve an exact three-week fingerprint
            // and verify the existing policy from the actual preceding work.
            // Do not use the historical final-only count as a reason to remove sets.
            check('final-dose',()=>{
                const prior=weekSets(predecessor,predecessor.config.weeks);
                const weekly=[1,2,3].map(w=>weekSets(staged,w));
                assert.equal(prior,expectedPrior,'Exact reviewed strength exit');
                assert.deepEqual(weekly,expectedTrajectory,'Exact predecessor-aware executable trajectory');
                assert.ok(weekly[0]<=Math.floor(prior*.85)&&weekly[0]>=Math.ceil(prior*.4));
                for(let i=1;i<weekly.length;i++){
                    assert.ok(weekly[i]<weekly[i-1],'Progressive taper, not a flat peak');
                    assert.ok(weekly[i]<=Math.floor(weekly[0]*(1-.18*i/(weekly.length-1))+.0001),
                        'Actual opening-relative taper preference');
                }
                const actualDirect=directDoseMuscles.map(muscle=>final.sessions.reduce((n,d)=>
                    n+d.exercises.reduce((sum,e)=>sum+((catalog.get(e.exerciseId)?.muscles[muscle]?.credit??0)>=1?e.sets:0),0),0));
                assert.deepEqual(actualDirect,expectedDirect,'Protect exact final direct stimulus, not just total sets');
                assert.deepEqual(actualDirect,directDoseMuscles.map(m=>final.muscleLedger[m].directSets),
                    'Independent row-derived direct dose equals the projected ledger');
                assert.deepEqual(assertForecastPredecessorContinuity(predecessor,staged,EXERCISES),weekly);
                console.log('FOCUSED_TAPER_POLICY_REVIEW '+JSON.stringify({session,prior,weekly,historicalSets,actualDirect}));
            });
            check('supersets',()=>checkSupersets(staged,[...(candidate.nextEngine.executablePeakAccessoryConsolidation??[]),...(candidate.nextEngine.executablePeakSurplusConsolidation??[])]));
            const cold=JSON.parse(JSON.stringify(staged));
            check('cold-reload',()=>assert.deepEqual(rows(cold,3),rows(candidate,3),'Cold reload preserves the week-local exercise pairs'));
            // New predecessor programming can legitimately change the fresh
            // peak roster. Retention must be exercised on a real saved identity,
            // not a hard-coded exercise that the source no longer contains.
            if(session==='s120')check('retention',()=>{
                const retentionSource=structuredClone(peak);
                const sourceWeek=readWeek(retentionSource,3);
                const actualRemoval=(candidate.nextEngine.executablePeakAccessoryConsolidation??[])
                    .find(change=>change.week===3&&sourceWeek.sessions.some(day=>day.shellDayId===change.removedDay&&
                        day.exercises.some(e=>e.exerciseId===change.removed)));
                if(actualRemoval){
                    const day=sourceWeek.sessions.find(d=>d.shellDayId===actualRemoval.removedDay);
                    const exercise=day.exercises.find(e=>e.exerciseId===actualRemoval.removed);
                    const selected=[JSON.stringify([day.shellDayId,exercise.shellId])];
                    const retained=stage(retentionSource,predecessor,cycle,selected).staged;
                    assert.ok(readWeek(retained,3).sessions.find(d=>d.shellDayId===day.shellDayId)
                        .exercises.some(e=>e.exerciseId===exercise.exerciseId),
                        'An explicit retention choice disallows consolidating away a selected saved exercise');
                }else{
                    // Test the saved triceps identity that actually exists in
                    // this revised source; do not invent a removed pressdown.
                    const day=sourceWeek.sessions.find(d=>d.exercises.some(e=>
                        (EXERCISE_MAP.get(e.exerciseId)?.muscles.triceps?.credit??0)>=1));
                    assert.ok(day,'The saved peak must contain direct triceps work');
                    const exercise=day.exercises.find(e=>(EXERCISE_MAP.get(e.exerciseId)?.muscles.triceps?.credit??0)>=1);
                    const selected=[JSON.stringify([day.shellDayId,exercise.shellId])];
                    const retained=stage(retentionSource,predecessor,cycle,selected).staged;
                    assert.ok(readWeek(retained,3).sessions.find(d=>d.shellDayId===day.shellDayId)
                        .exercises.some(e=>e.exerciseId===exercise.exerciseId),
                        'Explicit saved triceps retention must survive review');
                }
            });
        });
        console.log('FOCUSED_TAPER_TIMING '+JSON.stringify({session,ms:Math.round(performance.now()-started)}));
    }
    assert.equal(taperFailures.length,0,'Focused taper checks failed: '+JSON.stringify(taperFailures));
}
console.log('PASS focused 10/5/3 custom cycle preserves pressing, explicit strength choices and exact executable weeks');

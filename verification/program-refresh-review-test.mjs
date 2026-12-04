import assert from 'node:assert/strict';
import { EXERCISES, generateNextProgramForShell, generateNextCycleForShell, queueAutoCoachNextRoundSettings,
    autoCoachNextRoundSettings, cycleRoadmapForReview, compareProgramRefresh, previewStandaloneProgramRefresh,
    markUserPrescriptionOverride, getNextShellCell, reviewRemainingProgramRefresh, remainingRefreshIsCurrent, stageRemainingRefreshRevision, refreshUndoBoundary, refreshUndoAllowed, combineRefreshUndoBoundaries } from '../modules/engine-api.js';
import { config, ids, completedHistory, auditedAccessoryEdit } from './m265-generation-fixture.mjs';
const options = { config, legacyExercises: EXERCISES, seed: 265265 };
const original = generateNextProgramForShell({...options, makeId: ids('refresh-original')}).program;
const key = original.days[0].id + ':0';
const source = {...original, overrides:{...original.overrides,
    [key]: markUserPrescriptionOverride(original.overrides[key], 'sets', 1)}};
const frozen = JSON.stringify(source);
{
    const {assertGeneratedRevisionPreservesIssuedTraining}=await import('../modules/next-engine/program-refresh-review.js');
    const day=source.days[0], key=day.id+':1';
    const proposed=structuredClone(source);
    proposed.nextWeekPrescriptions[key][2].sets++;
    const issued={programId:source.id,weekIndex:1,dayId:day.id};
    assert.doesNotThrow(()=>assertGeneratedRevisionPreservesIssuedTraining(source,proposed,[issued],EXERCISES));
    assert.throws(()=>assertGeneratedRevisionPreservesIssuedTraining(source,proposed,
        [issued,{...issued,weekIndex:2}],EXERCISES),/rewrite an issued workout/);
    const rerolled=structuredClone(source);
    rerolled.days[0].exercises.reverse();
    assert.throws(()=>assertGeneratedRevisionPreservesIssuedTraining(source,rerolled,[issued],EXERCISES));
    assert.doesNotThrow(()=>assertGeneratedRevisionPreservesIssuedTraining(source,rerolled,[],EXERCISES));
}

const {candidate,review} = previewStandaloneProgramRefresh({source,sourceWeek:1,
    legacyExercises:EXERCISES,seed:265265,makeId:ids('refresh-candidate')});
assert.equal(JSON.stringify(source),frozen);
assert.notEqual(candidate.id,source.id);
assert.equal(review.reviewOnly,true);
assert.equal(review.before.sets,review.before.sessions.reduce((n,d)=>n+d.sets,0));
assert.ok(review.before.sessions[0].exercises[0].userOwnedFields.includes('sets'));
assert.equal(review.before.sessions[0].exercises[0].sets,1);
assert.ok(review.after.sessions.every(d=>Number.isFinite(d.estimatedMinutes)));
assert.throws(()=>compareProgramRefresh({source,candidate:source,sourceWeek:1,legacyExercises:EXERCISES}));
assert.throws(()=>compareProgramRefresh({source,candidate,sourceWeek:0,legacyExercises:EXERCISES}));
assert.throws(()=>previewStandaloneProgramRefresh({source:{...source,cycleId:'linked'},sourceWeek:1,legacyExercises:EXERCISES}));
const built = generateNextCycleForShell({...options,templateId:'auto_coach',makeId:ids('roadmap')});
const cycle = queueAutoCoachNextRoundSettings(built.cycle,autoCoachNextRoundSettings(built.cycle),EXERCISES);
const saved = JSON.stringify({cycle,blocks:built.blocks});
const roadmap = cycleRoadmapForReview(cycle,built.blocks);
assert.equal(roadmap.mode,'auto_coach');
assert.equal(roadmap.round,1);
assert.equal(roadmap.blocks[0].status,'current');
assert.ok(roadmap.blocks.slice(1).every(b=>b.preview&&b.status==='preview'));
assert.equal(roadmap.hasPendingPreferences,true);
assert.deepEqual(roadmap.nextRoundSettings,cycle.nextEngineCycle.pendingPreferences);
assert.equal(JSON.stringify({cycle,blocks:built.blocks}),saved);
assert.throws(()=>cycleRoadmapForReview(cycle,built.blocks.slice(1)));
console.log('PASS read-only roadmap and refresh review');

const {reviewFreshCycleRestartSource}=await import('../modules/program-review.js');
const restartCycleContext={cycles:[built.cycle],saved:built.blocks,history:[],drafts:{},inProgress:false};
const restartCycleBefore=JSON.stringify(restartCycleContext);
const cycleRestartSource=reviewFreshCycleRestartSource(built.cycle,restartCycleContext,EXERCISES);
assert.deepEqual(cycleRestartSource.phaseSpecs,built.cycle.nextEngineCycle.plannedBlocks);
assert.equal(cycleRestartSource.blockEvidence.length,built.blocks.length);
assert.equal(JSON.stringify(restartCycleContext),restartCycleBefore);
assert.throws(()=>reviewFreshCycleRestartSource(built.cycle,{...restartCycleContext,saved:built.blocks.slice(1)},EXERCISES),/ownership/);
assert.throws(()=>reviewFreshCycleRestartSource(built.cycle,{...restartCycleContext,inProgress:true},EXERCISES),/workout in progress/);
assert.throws(()=>reviewFreshCycleRestartSource(built.cycle,{...restartCycleContext,drafts:{[built.blocks[1].id]:{}}},EXERCISES),/drafts/);
assert.throws(()=>reviewFreshCycleRestartSource(built.cycle,{...restartCycleContext,history:[{programId:built.blocks[1].id}]},EXERCISES),/preview already/);
assert.throws(()=>reviewFreshCycleRestartSource(cycle,{...restartCycleContext,cycles:[cycle]},EXERCISES),/pending-preference/);
console.log('PASS whole-cycle fresh restart source preflight, exact roadmap and preview ownership');

const {freshCycleRestartGenerationOptions,reviewFreshCycleRestart,stageFreshCycleRestart}=await import('../modules/program-review.js');
const cycleRestartSaved=structuredClone(built.blocks);
const restartDay=cycleRestartSaved[0].days[0],restartSlot=restartDay.id+':0';
const restartRest=getNextShellCell(cycleRestartSaved[0],restartDay,0,1).rest;
cycleRestartSaved[0].overrides[restartSlot]=markUserPrescriptionOverride(cycleRestartSaved[0].overrides[restartSlot],'rest',restartRest);
const restartHistory=completedHistory(cycleRestartSaved[0]).slice(0,1);
const partialCycleContext={...restartCycleContext,saved:cycleRestartSaved,history:restartHistory};
const partialCycleFrozen=JSON.stringify(partialCycleContext);
const restartChoices={[cycleRestartSaved[0].id]:[JSON.stringify([restartDay.id,restartDay.exercises[0]])]};
const restartBuilt=generateNextCycleForShell({...freshCycleRestartGenerationOptions(built.cycle,partialCycleContext,EXERCISES),legacyExercises:EXERCISES,makeId:ids('fresh-cycle-review')});
const restartReview=reviewFreshCycleRestart(built.cycle,restartBuilt,partialCycleContext,EXERCISES,restartChoices);
const restartStaged=stageFreshCycleRestart(restartReview,built.cycle,partialCycleContext,EXERCISES,restartChoices);
assert.equal(restartStaged.cycle.activeBlock,0);
assert.equal(restartStaged.cycle.startedAt,null);
assert.notEqual(restartStaged.cycle.id,built.cycle.id);
assert.equal(restartStaged.cycle.optimizedCopyOf.sourceId,built.cycle.id);
assert.deepEqual(restartStaged.cycle.blockIds,restartStaged.blocks.map(p=>p.id));
assert.deepEqual(restartStaged.cycle.blockMeta.map(m=>[m.phase,m.weeks]),built.cycle.blockMeta.map(m=>[m.phase,m.weeks]));
assert.ok(restartStaged.blocks.every((p,i)=>p.cycleId===restartStaged.cycle.id&&p.cycleIndex===i&&p.optimizedCopyOf.sourceId===cycleRestartSaved[i].id&&!built.cycle.blockIds.includes(p.id)));
assert.equal(getNextShellCell(restartStaged.blocks[0],restartStaged.blocks[0].days[0],0,1).ownership.rest,'user');
assert.equal(getNextShellCell(restartStaged.blocks[0],restartStaged.blocks[0].days[0],0,1).rest,restartRest);
assert.deepEqual(restartStaged.blocks[0].optimizedCopyOf.retainedExerciseKeys,restartChoices[cycleRestartSaved[0].id]);
assert.equal(restartReview.reviews[0].refresh.firstWeek,1);
assert.ok(restartReview.reviews[0].loadReferences.length>0);
assert.equal(JSON.stringify(partialCycleContext),partialCycleFrozen);
assert.throws(()=>stageFreshCycleRestart(restartReview,built.cycle,{...partialCycleContext,history:[]},EXERCISES,restartChoices));
assert.throws(()=>stageFreshCycleRestart({...restartReview,candidateCycle:{...restartReview.candidateCycle,name:'unreviewed'}},built.cycle,partialCycleContext,EXERCISES,restartChoices));
const repeatContext={...partialCycleContext,cycles:[built.cycle,restartStaged.cycle],saved:[...cycleRestartSaved,...restartStaged.blocks]};
const repeatFrozen=JSON.stringify(repeatContext);
assert.throws(()=>stageFreshCycleRestart(restartReview,built.cycle,repeatContext,EXERCISES,restartChoices),/separate complete unstarted/);
for(const owner of [built.cycle,restartStaged.cycle]){
    const prefix='repeat-cycle-'+owner.id;
    const regenerated=generateNextCycleForShell({...freshCycleRestartGenerationOptions(owner,repeatContext,EXERCISES),legacyExercises:EXERCISES,makeId:ids(prefix)});
    const reviewed=reviewFreshCycleRestart(owner,regenerated,repeatContext,EXERCISES);
    const staged=stageFreshCycleRestart(reviewed,owner,repeatContext,EXERCISES);
    assert.equal(staged.cycle.optimizedCopyOf.sourceId,owner.id);
    assert.equal(staged.cycle.name,built.cycle.name+' · Optimized copy 2');
    assert.ok(!repeatContext.cycles.some(c=>c.name===staged.cycle.name));
    assert.equal(staged.cycle.activeBlock,0);
    assert.equal(staged.cycle.startedAt,null);
    assert.deepEqual(staged.cycle.blockMeta.map(m=>[m.phase,m.weeks]),owner.blockMeta.map(m=>[m.phase,m.weeks]));
    assert.equal(staged.cycle.nextEngineCycle.autoCoach.version,1);
    assert.equal(staged.cycle.onComplete,owner.onComplete);
    assert.ok(staged.blocks.every((p,i)=>!repeatContext.saved.some(s=>s.id===p.id)&&p.cycleId===staged.cycle.id&&p.optimizedCopyOf.sourceId===owner.blockIds[i]));
    assert.throws(()=>stageFreshCycleRestart(reviewed,owner,{...repeatContext,cycles:[...repeatContext.cycles,staged.cycle],saved:[...repeatContext.saved,...staged.blocks]},EXERCISES),/separate complete unstarted/);
}
assert.equal(JSON.stringify(repeatContext),repeatFrozen);
console.log('PASS repeatable Auto Coach Week 1 restart, including an optimized copy, with duplicate save replay refused');
assert.throws(()=>reviewFreshCycleRestart(built.cycle,{...restartBuilt,blocks:restartBuilt.blocks.slice(1)},partialCycleContext,EXERCISES,restartChoices),/complete unstarted/);
console.log('PASS actual canonical whole-cycle restart from Week 1 with protected manual target, retained exercise, source loads and atomic staging');



const issued = {issuedWeeks:[1,2],inProgress:false};
const history = [{id:'logged-week-2',programId:original.id,weekIndex:2}];
const manual = {...original,overrides:{...original.overrides,
    [key]:markUserPrescriptionOverride(original.overrides[key],'rest',
        getNextShellCell(original,original.days[0],0,3).rest)}};
const candidateBefore = JSON.stringify(candidate);
const remaining = reviewRemainingProgramRefresh({source:manual,candidate,firstWeek:3,
    history,issuance:issued,legacyExercises:EXERCISES});
assert.equal(remaining.scope,'remaining');
assert.equal(remaining.protectManual,true);
assert.equal(remaining.historyContext.workoutCount,0);
assert.equal(remaining.historyContext.needsRecoveryReview,false);
assert.deepEqual(remaining.weeks.map(w=>w.before.week),[3,4,5,6]);
assert.equal(JSON.stringify(candidate),candidateBefore);
assert.ok(remaining.weeks.every(w=>!w.changesUserOwnedFields));
assert.ok(remaining.weeks.every(w=>w.after.sessions[0].exercises[0].userOwnedFields.includes('rest')));
assert.equal(remainingRefreshIsCurrent(remaining,{source:manual,history,issuance:issued}),true);
assert.equal(remainingRefreshIsCurrent(remaining,{source:manual,history:[...history,{id:'later',programId:manual.id,weekIndex:3}],issuance:issued}),false);
assert.equal(remainingRefreshIsCurrent(remaining,{source:manual,history,issuance:{...issued,inProgress:true}}),false);
for (const input of [
    {firstWeek:2},
    {issuance:{...issued,inProgress:true}},
    {issuance:{...issued,issuedWeeks:[1,2,3]}},
    {history:[...history,{programId:manual.id,weekIndex:3}]},
    {history:[{programId:manual.id}]}
]) assert.throws(()=>reviewRemainingProgramRefresh({source:manual,candidate,firstWeek:3,history,
    issuance:issued,legacyExercises:EXERCISES,...input}));
console.log('PASS remaining refresh protection and freshness');

const stage = stageRemainingRefreshRevision(remaining,{source:manual,history,issuance:issued,legacyExercises:EXERCISES});
assert.equal(stage.id,manual.id);
assert.deepEqual(stage.days,manual.days);
assert.deepEqual(stage.overrides,manual.overrides);
assert.deepEqual(stage.nextEngine,manual.nextEngine);
for (const slot of Object.keys(manual.nextWeekPrescriptions))
    for (const week of [1,2]) assert.deepEqual(stage.nextWeekPrescriptions[slot][week],manual.nextWeekPrescriptions[slot][week]);
assert.throws(()=>stageRemainingRefreshRevision(remaining,{source:manual,history,issuance:{...issued,inProgress:true},legacyExercises:EXERCISES}));
const tampered = {...remaining,candidate:{...remaining.candidate,name:'unreviewed change'}};
assert.equal(remainingRefreshIsCurrent(tampered,{source:manual,history,issuance:issued}),false);
assert.throws(()=>stageRemainingRefreshRevision(tampered,{source:manual,history,issuance:issued,legacyExercises:EXERCISES}));
console.log('PASS same-roster revision staging, earlier weeks and candidate integrity');

const partialDay=manual.days[0].id;
const partialHistory=[...history,{id:'logged-week-3-first',programId:manual.id,weekIndex:3,dayId:partialDay}];
const partialIssued={issuedWeeks:[1,2],issuedSessions:[{weekIndex:3,dayId:partialDay}],inProgress:false};
const partial=reviewRemainingProgramRefresh({source:manual,candidate,firstWeek:3,
    history:partialHistory,issuance:partialIssued,legacyExercises:EXERCISES});
const partialStage=stageRemainingRefreshRevision(partial,{source:manual,history:partialHistory,issuance:partialIssued,legacyExercises:EXERCISES});
assert.deepEqual(partial.weeks[0].before.sessions[0],partial.weeks[0].after.sessions[0]);
for(const slot of Object.keys(manual.nextWeekPrescriptions).filter(k=>k.startsWith(partialDay+':')))
    assert.deepEqual(partialStage.nextWeekPrescriptions[slot][3],manual.nextWeekPrescriptions[slot][3]);
assert.throws(()=>reviewRemainingProgramRefresh({source:manual,candidate,firstWeek:3,
    history:partialHistory,issuance:{...partialIssued,issuedSessions:[]},legacyExercises:EXERCISES}));
const phaseSource=built.blocks[1];
const phaseCandidate=generateNextProgramForShell({config:phaseSource.config,refreshSource:phaseSource,
    legacyExercises:EXERCISES,seed:phaseSource.seed,makeId:ids('phase-refresh')}).program;
assert.equal(phaseCandidate.nextEngine.program.phase,phaseSource.nextEngine.program.phase);
assert.deepEqual(phaseCandidate.nextEngine.request.goal,phaseSource.nextEngine.request.goal);
console.log('PASS partial-week protected session and saved-phase generation');

const undoBoundary=refreshUndoBoundary(partial);
assert.equal(refreshUndoAllowed(manual,undoBoundary,partialHistory,false),true);
assert.equal(refreshUndoAllowed(manual,undoBoundary,partialHistory,true),false);
assert.equal(refreshUndoAllowed(manual,undoBoundary,[...partialHistory,{programId:manual.id,weekIndex:3,dayId:manual.days[1].id}],false),false);
assert.equal(refreshUndoAllowed(manual,undoBoundary,[...partialHistory,{programId:manual.id,weekIndex:4,dayId:manual.days[0].id}],false),false);
const sameWeekBoundary={firstWeek:3,protectedDayIds:[manual.days[1].id]};
const laterBoundary={firstWeek:4,protectedDayIds:[]};
assert.deepEqual(combineRefreshUndoBoundaries([laterBoundary,undoBoundary]),undoBoundary);
const redoBoundary=combineRefreshUndoBoundaries([laterBoundary,undoBoundary,sameWeekBoundary]);
assert.deepEqual(redoBoundary,{firstWeek:3,protectedDayIds:[]});
assert.equal(refreshUndoAllowed(manual,redoBoundary,partialHistory,false),false);
assert.equal(refreshUndoAllowed(manual,redoBoundary,history,false),true);
assert.equal(refreshUndoAllowed(manual,undoBoundary,[...history,{programId:manual.id,weekIndex:0}],false),false);
assert.throws(()=>combineRefreshUndoBoundaries([]));
console.log('PASS guarded refresh undo and combined redo boundary');

for(const variant of ['barbell_bench','inc-bb-bench']){
    const strengthConfig={...config,goal:'strength',equipment:[...new Set([...config.equipment,'inclinebench'])],
        strengthPreferences:{bench_press:{priority:'primary',frequency:2,secondaryExerciseId:variant},
            back_squat:{priority:'primary',frequency:2},deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}}};
    const builtVariant=generateNextProgramForShell({config:strengthConfig,legacyExercises:EXERCISES,seed:265265,makeId:ids('press-'+variant)}).program;
    const sessions=builtVariant.nextEngine.program.sessions;
    assert.equal(sessions.filter(s=>s.exercises.some(e=>e.role==='secondary_strength'&&e.exerciseId===variant)).length,1);
    assert.ok(!sessions.some(s=>s.exercises.some(e=>['primary_strength','secondary_strength'].includes(e.role)&&e.exerciseId==='barbell_ohp')));
    assert.equal(builtVariant.nextEngine.request.goal.liftFrequency.bench_press,2);
}
console.log('PASS explicit flat and incline barbell secondary practice');

// Authored deload remains a distinct, unchanged executable recovery week.
const deloadConfig={...config,deload:true};
const deloadSource=generateNextProgramForShell({...options,config:deloadConfig,makeId:ids('deload-source')}).program;
const deloadCandidate=generateNextProgramForShell({...options,config:deloadConfig,refreshSource:deloadSource,seed:deloadSource.seed,makeId:ids('deload-candidate')}).program;
const deloadIssuance={issuedWeeks:[],inProgress:false};
const deloadReview=reviewRemainingProgramRefresh({source:deloadSource,candidate:deloadCandidate,firstWeek:1,history:[],issuance:deloadIssuance,legacyExercises:EXERCISES});
assert.equal(deloadReview.preservedDeloadWeek,7);
assert.deepEqual(deloadReview.weeks.map(w=>w.before.week),[1,2,3,4,5,6]);
const deloadStaged=stageRemainingRefreshRevision(deloadReview,{source:deloadSource,history:[],issuance:deloadIssuance,legacyExercises:EXERCISES});
for(const k of Object.keys(deloadSource.nextWeekPrescriptions))assert.deepEqual(deloadStaged.nextWeekPrescriptions[k][7],deloadSource.nextWeekPrescriptions[k][7]);
assert.throws(()=>reviewRemainingProgramRefresh({source:deloadSource,candidate:deloadCandidate,firstWeek:7,history:[],issuance:deloadIssuance,legacyExercises:EXERCISES}));
assert.throws(()=>reviewRemainingProgramRefresh({source:manual,candidate,firstWeek:3,history:[{programId:manual.id,weekIndex:0}],issuance:issued,legacyExercises:EXERCISES}));
console.log('PASS preserve authored deload and refuse invalid history week');

// Use actual typed workout evidence for the recovery gate, not merely the
// existence of historical rows or an athlete's current plan settings.
const completed=completedHistory(original).filter(h=>h.weekIndex===1);
const freshIssuance={issuedWeeks:[1],inProgress:false};
const measuredRefresh=reviewRemainingProgramRefresh({source:original,candidate,firstWeek:2,history:completed,issuance:freshIssuance,legacyExercises:EXERCISES});
assert.equal(measuredRefresh.historyContext.workoutCount,completed.length);
const fatigueHistory=Array.from({length:5},(_,i)=>{
    const e=structuredClone(completed[0]);e.id='refresh-fatigue-'+i;e.date+=i*86400000;e.updatedAt=e.date;
    for(const lift of Object.values(e.perf)){lift.weight=140-i*10;lift.reps=1;for(const set of lift.sets){set.w=lift.weight;set.r=1;set.rir=0;set.rirReported=true;}}
    return e;
});
const fatiguedRefresh=reviewRemainingProgramRefresh({source:original,candidate,firstWeek:2,history:fatigueHistory,issuance:freshIssuance,legacyExercises:EXERCISES});
assert.equal(fatiguedRefresh.historyContext.needsRecoveryReview,true);
assert.throws(()=>stageRemainingRefreshRevision(fatiguedRefresh,{source:original,history:fatigueHistory,issuance:freshIssuance,legacyExercises:EXERCISES}),/Review recovery/);
console.log('PASS measured refresh recovery gate');

// A started linked block uses the same staging authority as a standalone
// program, but only with exact active-cycle ownership. No future preview or
// archived predecessor can borrow that permission.
const activeSource=built.blocks[0],activeCandidate={...structuredClone(activeSource),id:'active-refresh-candidate'};
const activeHistory=completedHistory(activeSource).filter(h=>h.weekIndex===1);
const activeIssuance={issuedWeeks:[1],issuedSessions:[],inProgress:false,cycle:built.cycle};
const activeInput={source:activeSource,candidate:activeCandidate,firstWeek:2,history:activeHistory,issuance:activeIssuance,legacyExercises:EXERCISES};
const activeBefore=JSON.stringify({activeSource,activeCandidate,activeHistory,activeIssuance});
const activeReview=reviewRemainingProgramRefresh(activeInput);
const activeStaged=stageRemainingRefreshRevision(activeReview,activeInput);
assert.equal(activeStaged.id,activeSource.id);
assert.equal(activeStaged.cycleId,built.cycle.id);
assert.deepEqual(activeStaged.nextEngine,activeSource.nextEngine);
assert.equal(JSON.stringify({activeSource,activeCandidate,activeHistory,activeIssuance}),activeBefore);
for(const k of Object.keys(activeSource.nextWeekPrescriptions))
    assert.deepEqual(activeStaged.nextWeekPrescriptions[k][1],activeSource.nextWeekPrescriptions[k][1]);
for(const owner of [null,{...built.cycle,done:true},{...built.cycle,activeBlock:1},
    {...built.cycle,id:'other-cycle'},{...built.cycle,blockMeta:[]}])
    assert.throws(()=>reviewRemainingProgramRefresh({...activeInput,issuance:{...activeIssuance,cycle:owner}}),/active saved cycle/);
assert.throws(()=>stageRemainingRefreshRevision(activeReview,{...activeInput,issuance:{...activeIssuance,cycle:{...built.cycle,activeBlock:1}}}),/stale/);
console.log('PASS started active-cycle refresh ownership, preserved earlier prescriptions, and stale transition refusal');

// Future forecasts are opt-in and never impersonate an active block. They
// must have a real cycle owner, intact preview metadata and no issuance.
const futureSource=built.blocks[1];
const futureCandidate={...structuredClone(futureSource),id:'future-refresh-candidate'};
const futureIssuance={firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false,cycle:built.cycle,futurePreview:true};
const futureInput={source:futureSource,candidate:futureCandidate,firstWeek:1,history:activeHistory,issuance:futureIssuance,legacyExercises:EXERCISES};
const futureBefore=JSON.stringify(futureInput);
const futureReview=reviewRemainingProgramRefresh(futureInput);
const futureStaged=stageRemainingRefreshRevision(futureReview,futureInput);
assert.equal(futureStaged.id,futureSource.id);
assert.equal(futureStaged.cycleId,built.cycle.id);
assert.deepEqual(futureStaged.nextEngine,futureSource.nextEngine);
assert.equal(JSON.stringify(futureInput),futureBefore);
for(const issuance of [{...futureIssuance,futurePreview:false},{...futureIssuance,inProgress:true},
    {...futureIssuance,cycle:{...built.cycle,activeBlock:1}},
    {...futureIssuance,cycle:{...built.cycle,done:true}},
    {...futureIssuance,issuedSessions:[{weekIndex:1,dayId:futureSource.days[0].id}]}])
    assert.throws(()=>reviewRemainingProgramRefresh({...futureInput,issuance}));
assert.throws(()=>reviewRemainingProgramRefresh({...futureInput,history:[...activeHistory,{programId:futureSource.id,weekIndex:1,dayId:futureSource.days[0].id}]}));
assert.throws(()=>stageRemainingRefreshRevision(futureReview,{...futureInput,issuance:{...futureIssuance,cycle:{...built.cycle,name:'Changed since review'}}}),/stale/);
console.log('PASS future forecast owner fence and stale/issued refusal');

// Same-phase forecast refresh is not a second taper. Reproduce the reported
// five-exercise Push day becoming two exercises even while the weekly total
// remains plausible. Check strength and peak separately against their OWN
// existing work weeks, not against the preceding phase's heavier dose.
{
    const {forecastOptimizationContinuityReason}=await import('../modules/next-engine/program-refresh-review.js');
    const day=(day,label,sets)=>({day,label,sets:sets.reduce((n,v)=>n+v,0),exercises:sets.map((sets,i)=>({exerciseId:day+'-'+i,sets}))});
    const week=sessions=>({sessions,sets:sessions.reduce((n,d)=>n+d.sets,0)});
    const before=week([day('monday','Push — Bench Volume',[3,3,4,3,3]),day('tuesday','Pull',[4,4,3,3])]);
    const contracted=week([day('monday','Push — Bench Volume',[3,4]),day('tuesday','Pull',[4,4,3,3])]);
    for(const phase of ['strength_accumulation','intensification','peak']){
        assert.match(forecastOptimizationContinuityReason(phase,before,contracted),/exercise coverage.*Push/);
        assert.equal(forecastOptimizationContinuityReason(phase,before,before),'');
        const doseOnly=week([day('monday','Push — Bench Volume',[1,1,1,1,1]),day('tuesday','Pull',[1,1,1,1])]);
        assert.match(forecastOptimizationContinuityReason(phase,before,doseOnly),/weekly working sets/);
        const repaired=week([day('monday','Push — Bench Volume',[3,3,4,3]),day('tuesday','Pull',[4,4,3,3])]);
        assert.equal(forecastOptimizationContinuityReason(phase,before,repaired),'');
    }
    assert.equal(forecastOptimizationContinuityReason('hypertrophy_accumulation',before,contracted),'');
    const {hypertrophyOptimizationContinuityReason}=await import('../modules/next-engine/program-refresh-review.js');
    // Reported five-day cycle preview: same phase, 132 -> 76 weekly sets.
    const savedDose={sets:132,regions:{chest:15,lats:12.4,'upper back':12.6,'side delts':11,'rear delts':11,biceps:14.8,triceps:11.5,quads:12,hamstrings:10,glutes:8,calves:13,core:10}};
    const collapsed={sets:76,regions:{chest:10,lats:4.2,'upper back':4.2,'side delts':5,'rear delts':5,biceps:10,triceps:10.5,quads:8,hamstrings:7,glutes:6,calves:5,core:3}};
    assert.match(hypertrophyOptimizationContinuityReason(savedDose,collapsed),/weekly working sets/);
    assert.match(hypertrophyOptimizationContinuityReason(savedDose,{sets:132,regions:{...savedDose.regions,lats:4.2}}),/lats regional volume/);
    assert.equal(hypertrophyOptimizationContinuityReason(savedDose,savedDose),'');
    assert.equal(hypertrophyOptimizationContinuityReason(savedDose,{sets:120,regions:{...savedDose.regions,lats:11}}),'');


    // Inject the reported contraction into actual executable five-day programs.
    // This isolates the review regression from seed-dependent generation quality.
    const {reviewCompatibleProgramOptimization}=await import('../modules/next-engine/program-refresh-review.js');
    for(const split of ['pplul','ulppl']){
        const cfg={...config,name:'Protected '+split,goal:'hypertrophy',experience:'advanced',
            split,days:5,weeks:3,deload:false};
        const source=generateNextProgramForShell({config:cfg,legacyExercises:EXERCISES,
            seed:265265,makeId:ids('dose-source-'+split)}).program;
        assert.equal(source.config.split,split);
        assert.equal(source.days.length,5);
        const before=JSON.stringify(source);
        const contracted={...structuredClone(source),id:'dose-collapsed-'+split};
        for(const weekly of Object.values(contracted.nextWeekPrescriptions))
            for(const cell of Object.values(weekly))if(cell&&Number(cell.sets)>1)cell.sets=1;
        const input={source,candidate:contracted,firstWeek:1,history:[],
            issuance:{firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false},legacyExercises:EXERCISES};
        const collapsed=compareProgramRefresh({source,candidate:contracted,sourceWeek:1,legacyExercises:EXERCISES});
        assert.ok(collapsed.after.sets<collapsed.before.sets*.85,split+' injected executable contraction');
        assert.throws(()=>reviewRemainingProgramRefresh(input),error=>
            error.code==='NEXT_REFRESH_REVIEW_UNAVAILABLE'&&error.refreshConstraint==='dose_continuity');
        const repaired=reviewCompatibleProgramOptimization(input);
        assert.equal(repaired.layoutConstrained,true);
        assert.equal(repaired.constraint,'dose_continuity');
        assert.equal(repaired.retainedSavedDose,true);
        assert.equal(repaired.staged.id,source.id);
        assert.equal(repaired.staged.config.split,split);
        assert.equal(repaired.prescriptionChanged,false,'Preserving an identical prescription is not a programming improvement');
        assert.equal(repaired.outcome,'unchanged','Same-version dose-only rejection should remain a no-op');
        for(const week of repaired.refresh.weeks){
            assert.equal(week.after.sets,week.before.sets,split+' retained weekly dose');
            assert.deepEqual(week.after.regions,week.before.regions,split+' retained regional dose');
        }
        assert.equal(JSON.stringify(source),before);
    }
    const standaloneMixed=generateNextProgramForShell({...options,config:{...config,weeks:3,deload:false},
        makeId:ids('mixed-dose-source')}).program;
    assert.equal(standaloneMixed.nextEngine.program.phase,'mixed_accumulation');
    const active=structuredClone(futureSource);
    assert.equal(active.nextEngine.program.phase,'strength_accumulation');
    active.nextEngine.cycleTemplate.preview=false;
    const activeOwner={...built.cycle,activeBlock:1,
        blockMeta:built.cycle.blockMeta.map((meta,index)=>index===1?{...meta,preview:false}:meta)};
    const protectedDay=active.days[0];
    for(const [source,owner,issuedSessions] of [
        [standaloneMixed,undefined,[]],
        [active,activeOwner,[{dayId:protectedDay.id,weekIndex:1}]]
    ]){
        const candidate={...structuredClone(source),id:source.id+'-collapsed'};
        // A healthy opening week must not hide a collapse deeper in the block.
        for(const weekly of Object.values(candidate.nextWeekPrescriptions))weekly[2].sets=1;
        const input={source,candidate,firstWeek:1,history:[],legacyExercises:EXERCISES,
            issuance:{issuedWeeks:[],issuedSessions,inProgress:false,cycle:owner}};
        const before=JSON.stringify(input);
        assert.throws(()=>reviewRemainingProgramRefresh(input),error=>
            error.code==='NEXT_REFRESH_REVIEW_UNAVAILABLE'&&error.refreshConstraint==='dose_continuity');
        const repaired=reviewCompatibleProgramOptimization(input);
        assert.equal(repaired.layoutConstrained,true);
        assert.equal(repaired.constraint,'dose_continuity');
        assert.equal(repaired.retainedSavedDose,true);
        assert.ok(repaired.refresh.weeks.every(week=>week.after.sets>=week.before.sets));
        if(owner)assert.deepEqual(repaired.refresh.weeks[0].after.sessions[0],
            repaired.refresh.weeks[0].before.sessions[0]);
        assert.equal(JSON.stringify(input),before);
    }
    console.log('PASS same-phase dose protection in PPLUL, ULPPL, mixed standalone and active strength weeks');
}


const {completedOptimizationSource,completedOptimizationCopyBlockReason,reviewCompletedOptimizationCopy}=await import('../modules/program-review.js');
const finishedHistory=completedHistory(original);
const completedContext={history:finishedHistory,cycles:[],saved:[original],drafts:{},inProgress:false};
const finishedBefore=JSON.stringify(completedContext);
assert.equal(completedOptimizationSource(original,completedContext),true);
assert.equal(completedOptimizationSource(original,{...completedContext,history:finishedHistory.slice(0,-1)}),false);
const reuse=reviewCompletedOptimizationCopy(original,{...structuredClone(original),id:'completed-copy'},completedContext,EXERCISES);
assert.equal(reuse.candidate.id,'completed-copy');
assert.equal(reuse.candidate.optimizedCopyOf.sourceId,original.id);
assert.equal(JSON.stringify(completedContext),finishedBefore);
assert.ok(completedOptimizationCopyBlockReason(original,{...completedContext,saved:[original,reuse.candidate]}));
assert.ok(completedOptimizationCopyBlockReason(original,{...completedContext,inProgress:true}));
const completedOwner={...built.cycle,activeBlock:1};
const completedBlockContext={history:completedHistory(activeSource),cycles:[completedOwner],saved:built.blocks,drafts:{},inProgress:false};
assert.equal(completedOptimizationSource(activeSource,completedBlockContext),true);
assert.equal(completedOptimizationSource(activeSource,{...completedBlockContext,cycles:[built.cycle]}),false);
const completedBlockCopy=reviewCompletedOptimizationCopy(activeSource,activeCandidate,completedBlockContext,EXERCISES);
assert.equal(completedBlockCopy.candidate.cycleId,undefined);
assert.equal(completedBlockCopy.candidate.nextEngine.cycleTemplate,undefined);
assert.equal(completedBlockCopy.candidate.optimizedCopyOf.sourceId,activeSource.id);
assert.deepEqual(completedBlockCopy.candidate.nextEngine.cycleState,activeCandidate.nextEngine.cycleState);
assert.equal(completedOptimizationSource(futureSource,completedBlockContext),false);
const partialContext={...completedContext,history:finishedHistory.slice(0,1),freshRestart:true};
const partialBefore=JSON.stringify(partialContext);
assert.equal(completedOptimizationSource(original,partialContext),false);
assert.equal(completedOptimizationCopyBlockReason(original,partialContext),'');
const restarted=reviewCompletedOptimizationCopy(original,{...structuredClone(original),id:'fresh-week-one'},partialContext,EXERCISES);
assert.equal(restarted.refresh.firstWeek,1);
assert.equal(restarted.candidate.id,'fresh-week-one');
assert.equal(restarted.candidate.optimizedCopyOf.sourceId,original.id);
assert.equal(JSON.stringify(partialContext),partialBefore);
const repeatProgramContext={...partialContext,saved:[original,restarted.candidate]};
const secondRestart=reviewCompletedOptimizationCopy(original,{...structuredClone(original),id:'fresh-week-one-second'},repeatProgramContext,EXERCISES);
assert.equal(secondRestart.candidate.name,original.name+' · Optimized copy 2');
assert.throws(()=>reviewCompletedOptimizationCopy(original,{...structuredClone(original),id:restarted.candidate.id},repeatProgramContext,EXERCISES),/separate program ID/);
const fromCopy=reviewCompletedOptimizationCopy(restarted.candidate,{...structuredClone(original),id:'fresh-from-copy'},repeatProgramContext,EXERCISES);
assert.equal(fromCopy.candidate.name,original.name+' · Optimized copy 2');
assert.equal(fromCopy.candidate.optimizedCopyOf.sourceId,restarted.candidate.id);
assert.ok(completedOptimizationCopyBlockReason(original,{...partialContext,inProgress:true}));
assert.ok(completedOptimizationCopyBlockReason(futureSource,{...completedBlockContext,freshRestart:true}));
console.log('PASS completed and explicit fresh standalone copy, Week 1 restart and original owner protection');

{
    const {nextWorkoutSuggestionForShell}=await import('../modules/next-engine/workout-history-adapter.js');
    const {sessionSuggestion,prescribeSets}=await import('../modules/training-domain/prescriptions.js');
    for(const [review,context,sourceProgram] of [[reuse,completedContext,original],[completedBlockCopy,completedBlockContext,activeSource]]){
        const copy=JSON.parse(JSON.stringify(review.candidate));
        const seed=copy.optimizedCopyOf.startingReferences.find(row=>{
            const ex=EXERCISES.find(e=>e.id===row.legacyId);
            return ex?.equip.some(e=>['barbell','dumbbell','kettlebell','ezbar','trapbar'].includes(e))&&
                !ex.equip.some(e=>['smith','cable','machine','band','bands'].includes(e));
        });
        assert.ok(seed,'A completed source must expose a reviewed physical exercise');
        assert.ok(review.loadReferences.some(row=>row.historyEntryId===seed.historyEntryId&&row.legacyId===seed.legacyId));
        const day=copy.days.find(d=>d.id===seed.dayId),slot=day.exercises.indexOf(seed.legacyId);
        assert.ok(slot>=0);
        const ex=EXERCISES.find(e=>e.id===seed.legacyId);
        const cell=getNextShellCell(copy,day,slot,1);
        const input=structuredClone(context.history);
        const prior=input.find(h=>h.id===seed.historyEntryId&&h.programId===sourceProgram.id);
        assert.ok(prior&&prior.dayId===seed.sourceDayId);
        assert.equal(prior.weekIndex,sourceProgram.config.weeks);
        // A corrected original exposure with compatible actual reps and effort
        // can authorize a starting reference, never a new-program progression.
        const targetRep=Number(String(cell.reps).match(/\d+/)[0]),targetRir=Number(String(cell.rir).match(/\d+/)[0]);
        const perf=prior.perf[seed.legacyId];
        perf.sets.forEach(row=>Object.assign(row,{w:100,r:targetRep,rir:targetRir,rirReported:true}));
        const before=JSON.stringify(input);
        const suggestion=nextWorkoutSuggestionForShell(copy,input,EXERCISES,day,slot,1,'lb');
        assert.equal(suggestion?.reasonCode,'optimized_copy_reference');
        assert.equal(suggestion.weight,100);
        assert.equal(suggestion.referenceOnly,true);
        assert.equal(suggestion.action,'initial');
        const shellSuggestion=sessionSuggestion(copy,day,slot,{},'lb',1,input);
        const issued=prescribeSets(copy,day,ex,slot,1,'lb',shellSuggestion,{}, {},input,false).filter(row=>!row.warm);
        assert.ok(issued.length>0&&issued.every(row=>Number(row.weight)>0&&Number(row.weight)<=100));
        assert.equal(JSON.stringify(input),before);
        const wrongDay=structuredClone(input);
        wrongDay.find(h=>h.id===seed.historyEntryId).dayId='wrong-source-day';
        assert.equal(nextWorkoutSuggestionForShell(copy,wrongDay,EXERCISES,day,slot,1,'lb')?.weight,null);
    }
    console.log('PASS completed standalone and cycle-block copy starting load issuance with original owner and source-day fences');
}


// Generate and independently stage every active/future Auto Coach block
// using its saved phase request (not a cloned forecast or standalone goal).
const {cycleOptimizationGroupReason,reviewCompatibleProgramOptimization,reconcileOptimizedForecastTransition}=await import('../modules/next-engine/program-refresh-review.js');
const wholeCycleSource=JSON.stringify({cycle:built.cycle,blocks:built.blocks,history:activeHistory});
const wholeItems=[];
for(const source of built.blocks){
    const future=source.id!==activeSource.id;
    const issuance=future?{...futureIssuance}:{...activeIssuance,firstWeek:2};
    const candidate=generateNextProgramForShell({config:{...source.config,
        ...(source.nextEngine.request.equipment?.loading?{loadingInventory:source.nextEngine.request.equipment.loading}:{})},
        refreshSource:source,legacyExercises:EXERCISES,seed:source.seed,makeId:ids('whole-'+source.id)}).program;
    const input={source,candidate,firstWeek:future?1:2,history:activeHistory,issuance,legacyExercises:EXERCISES};
    const {refresh,staged}=reviewCompatibleProgramOptimization(input);
    assert.equal(staged.id,source.id);
    assert.equal(staged.cycleId,built.cycle.id);
    assert.equal(staged.cycleIndex,source.cycleIndex);
    assert.deepEqual(staged.nextEngine.cycleTemplate,source.nextEngine.cycleTemplate);
    assert.deepEqual(staged.nextEngine.cycleState,source.nextEngine.cycleState);
    assert.deepEqual(staged.nextEngine.baseRequest,source.nextEngine.baseRequest??source.nextEngine.request);
    if(!future)assert.deepEqual(staged.nextEngine,source.nextEngine);
    else assert.equal(staged.nextEngine.program.audit.result,'pass');
    wholeItems.push({id:source.id,name:source.name,reason:'',review:{remainingRefresh:refresh},staged});
}
assert.equal(cycleOptimizationGroupReason(built.cycle,wholeItems,{reviewed:true}),'');
assert.equal(JSON.stringify({cycle:built.cycle,blocks:built.blocks,history:activeHistory}),wholeCycleSource);
assert.ok(cycleOptimizationGroupReason(built.cycle,wholeItems.slice(1),{reviewed:true}));
assert.ok(cycleOptimizationGroupReason(built.cycle,wholeItems.map((item,i)=>i===1?{...item,reason:'Manual target cannot be preserved'}:item),{reviewed:true}));
assert.equal(cycleOptimizationGroupReason(built.cycle,wholeItems.map((item,i)=>i===1?{...item,reason:'Already optimized',review:{...item.review,noChange:true}}:item),{reviewed:true}),'');
assert.ok(cycleOptimizationGroupReason(built.cycle,wholeItems.map((item,i)=>i===1?{...item,review:{...item.review,readOnly:true}}:item),{reviewed:true}));
console.log('PASS actual whole Auto Coach round generation, protected staging, no-op and blocked-sibling group gates');

// The worker's measured next phase may supersede generated forecasts, but
// manually owned values must survive or the entire transition is refused.
const activated={...structuredClone(futureSource),nextEngine:{...structuredClone(futureSource.nextEngine),
    cycleTemplate:{...futureSource.nextEngine.cycleTemplate,preview:false}}};
const futureKey=futureSource.days[0].id+':0',futureRest=getNextShellCell(futureSource,futureSource.days[0],0,1).rest;
const manuallyOwnedForecast={...structuredClone(futureSource),overrides:{...futureSource.overrides,
    [futureKey]:markUserPrescriptionOverride(futureSource.overrides[futureKey],'rest',futureRest)}};
const forecastSaved=built.blocks.map(p=>p.id===futureSource.id?manuallyOwnedForecast:p);
const forecastInput={cycle:built.cycle,saved:forecastSaved,history:activeHistory,advanced:{replaceProgramId:futureSource.id,nextProgram:activated},legacyExercises:EXERCISES};
const frozenForecast=JSON.stringify(forecastInput);
const reconciled=reconcileOptimizedForecastTransition(forecastInput);
assert.equal(reconciled.nextProgram.id,futureSource.id);
assert.equal(reconciled.nextProgram.nextEngine.cycleTemplate.preview,false);
for(let w=1;w<=futureSource.config.weeks;w++){
    const cell=getNextShellCell(reconciled.nextProgram,reconciled.nextProgram.days[0],0,w);
    assert.equal(cell.rest,futureRest);
    assert.equal(cell.ownership.rest,'user');
}
assert.equal(JSON.stringify(forecastInput),frozenForecast);
assert.throws(()=>reconcileOptimizedForecastTransition({...forecastInput,history:[...activeHistory,{programId:futureSource.id}]}),/no longer an unissued/);
assert.throws(()=>reconcileOptimizedForecastTransition({...forecastInput,advanced:{...forecastInput.advanced,nextProgram:{...activated,config:{...activated.config,weeks:1}}}}),/calendar/);
console.log('PASS measured transition retains manual forecast ownership, exact proposal and issued-block refusal');

{
    // Exercise the real measured transition, not a constructed replacement
    // forecast. Use the actual staged program and its executable week roster.
    const {advanceNextCycleForShell}=await import('../modules/next-engine/cycle-runtime-adapter.js');
    const {shellDayForWeek,snapshotNextShellPrescription}=await import('../modules/next-engine/shell-projection.js');
    const {EX_BY_ID,captureShellVolumeSnapshot}=await import('../modules/engine-api.js');
    const stagedBlocks=wholeItems.map(item=>JSON.parse(JSON.stringify(item.staged)));
    const current=stagedBlocks[0],forecast=stagedBlocks[1],owner=JSON.parse(JSON.stringify(built.cycle));
    const observations=[];
    const total=current.config.weeks+(current.config.deload?1:0);
    const start=Date.now()-(total*7+1)*86400000;
    for(let week=1;week<=total;week++)for(const authoredDay of current.days){
        const day=shellDayForWeek(current,authoredDay,week);
        const perf=Object.fromEntries(day.exercises.map((id,slot)=>{
            const cell=getNextShellCell(current,day,slot,week);
            const reps=Math.max(...String(cell.reps).match(/\d+/g).map(Number));
            const rir=Math.min(10,Math.max(...String(cell.rir).match(/\d+/g).map(Number))+1);
            const weight=100+5*week;
            return [id,{weight,reps,prescription:snapshotNextShellPrescription(current,day,slot,EX_BY_ID[id],week),
                sets:Array.from({length:cell.sets},(_,workingSetIndex)=>({w:weight,r:reps,rir,rirReported:true,done:true,workingSetIndex}))}];
        }));
        observations.push({id:'optimized-measured-'+observations.length,programId:current.id,dayId:day.id,
            weekIndex:week,date:start+observations.length*86400000,unit:'lb',perf});
    }
    const before=JSON.stringify({owner,stagedBlocks,observations});
    const actual=advanceNextCycleForShell({cycle:owner,activeProgram:current,history:observations,
        legacyExercises:EXERCISES,makeId:ids('optimized-measured-transition')});
    assert.equal(actual.analysis.readyForNextBlock,true);
    assert.equal(actual.insertedRecovery,false,'Productive completed exposures should reach the next planned block');
    assert.equal(actual.replaceProgramId,forecast.id);
    assert.equal(actual.nextProgram.id,forecast.id);
    const proposal=reconcileOptimizedForecastTransition({cycle:owner,saved:stagedBlocks,history:observations,advanced:actual,legacyExercises:EXERCISES});
    assert.equal(proposal.cycle.activeBlock,1);
    assert.equal(proposal.nextProgram.nextEngine.cycleTemplate.preview,false);
    assert.equal(proposal.cycle.blockMeta[1].preview,false);
    assert.equal(proposal.analysis.workoutCount,observations.length);
    assert.equal(JSON.stringify({owner,stagedBlocks,observations}),before);
    // Find a genuinely shared canonical weekday/exercise, then demonstrate
    // that an explicit forecast lock survives the real measured proposal.
    let protectedProof=false;
    const oldSnap=captureShellVolumeSnapshot(forecast,1,EXERCISES);
    const newSnap=captureShellVolumeSnapshot(actual.nextProgram,1,EXERCISES);
    outer:for(const oldSession of oldSnap.sessions){
        const newSession=newSnap.sessions.find(d=>d.day===oldSession.day);
        if(!newSession)continue;
        for(const ex of oldSession.exercises){
            const match=newSession.exercises.find(e=>e.exerciseId===ex.exerciseId&&e.shellId===ex.shellId);
            if(!match)continue;
            const key=oldSession.shellDayId+':'+ex.shellSlot;
            const desired=match.prescription.restSeconds;
            const locked=structuredClone(forecast);
            locked.overrides[key]=markUserPrescriptionOverride(locked.overrides[key],'rest',desired);
            const saved=stagedBlocks.map(p=>p.id===locked.id?locked:p);
            let reviewed;
            try{reviewed=reconcileOptimizedForecastTransition({cycle:owner,saved,history:observations,advanced:actual,legacyExercises:EXERCISES});}
            catch(err){if(!/protected forecast|training audit|manually customized|calendar|varies by week/.test(String(err.message)))throw err;continue;}
            const targetDay=reviewed.nextProgram.days.find(d=>d.id===newSession.shellDayId);
            for(let week=1;week<=locked.config.weeks;week++){
                const cell=getNextShellCell(reviewed.nextProgram,targetDay,match.shellSlot,week);
                assert.equal(cell.rest,desired);
                assert.equal(cell.ownership.rest,'user');
            }
            protectedProof=true;break outer;
        }
    }
    assert.ok(protectedProof,'Actual measured transition must retain a compatible explicit forecast target');

    // Reconcile an actual measured proposal with copy-retention provenance.
    // A retained physical exercise must survive by exact weekday, identity
    // and role; an unmatchable choice must stop activation without mutation.
    let retainedProof=false,missingProof=false;
    for(const oldSession of oldSnap.sessions){
        const newSession=newSnap.sessions.find(d=>d.day===oldSession.day);
        for(const ex of oldSession.exercises){
            const match=newSession?.exercises.find(e=>e.exerciseId===ex.exerciseId&&e.shellId===ex.shellId&&e.role===ex.role);
            const copied=structuredClone(forecast),key=JSON.stringify([oldSession.shellDayId,ex.shellId]);
            copied.optimizedCopyOf={sourceId:'original-forecast',sourceCycleId:'original-cycle',
                retainedExerciseKeys:[key],startingReferences:[]};
            const input={cycle:owner,saved:stagedBlocks.map(p=>p.id===copied.id?copied:p),
                history:observations,advanced:actual,legacyExercises:EXERCISES};
            const frozen=JSON.stringify(input);
            if(!match&&!missingProof){
                assert.throws(()=>reconcileOptimizedForecastTransition(input),/cannot retain the selected copied exercise/);
                missingProof=true;
            }else if(match&&!retainedProof){
                try{
                    const next=reconcileOptimizedForecastTransition(input).nextProgram;
                    assert.equal(next.optimizedCopyOf.sourceCycleId,'original-cycle');
                    assert.deepEqual(next.optimizedCopyOf.retainedExerciseKeys,[JSON.stringify([newSession.shellDayId,match.shellId])]);
                    retainedProof=true;
                }catch(error){
                    if(!/selected copied exercise/.test(error.message))throw error;
                }
            }
            assert.equal(JSON.stringify(input),frozen);
        }
    }
    assert.ok(retainedProof,'An actual compatible measured proposal retains the copied exercise');
    if(!missingProof){
        const copied={...forecast,optimizedCopyOf:{sourceId:'original-forecast',sourceCycleId:'original-cycle',
            retainedExerciseKeys:[JSON.stringify(['unknown-day','unknown-exercise'])],startingReferences:[]}};
        assert.throws(()=>reconcileOptimizedForecastTransition({cycle:owner,saved:stagedBlocks.map(p=>p.id===copied.id?copied:p),
            history:observations,advanced:actual,legacyExercises:EXERCISES}),/cannot be verified/);
    }
    console.log('PASS measured forecast activation preserves copied exercise identity or refuses unsafe activation');
    assert.throws(()=>reconcileOptimizedForecastTransition({cycle:owner,saved:stagedBlocks,
        history:[...observations,{programId:forecast.id}],advanced:actual,legacyExercises:EXERCISES}),/no longer an unissued/);
    console.log('PASS actual optimized Auto Coach measured transition, compatible manual ownership and issued forecast refusal');
}





const {programmingVersionFor,isRemainingRefreshNoop}=await import('../modules/next-engine/program-refresh-review.js');
assert.ok(programmingVersionFor(futureSource)!=null);
assert.equal(isRemainingRefreshNoop(futureSource,futureReview,futureStaged),true);
assert.equal(isRemainingRefreshNoop(futureSource,futureReview,null),false);
const newerVersion={...futureReview,candidate:{...futureReview.candidate,engineSourceVersion:'newer-test-version'}};
assert.equal(isRemainingRefreshNoop(futureSource,newerVersion,futureStaged),false);
assert.equal(isRemainingRefreshNoop({...futureSource,programmingRefresh:{targetVersion:'newer-test-version'}},newerVersion,futureStaged),true);
assert.ok(futureReview.weeks.every(w=>w.regionChanges.length===0&&w.frequencyChanges.length===0));
assert.ok(remaining.weeks.every(w=>Array.isArray(w.regionChanges)&&Array.isArray(w.frequencyChanges)));
console.log('PASS current-version no-op and explicit version-only upgrade detection');

{
    // A saved catalog is part of the training request, not an optimizer
    // preference that can change between review and apply.
    const {EXERCISE_MAP}=await import('../modules/next-engine/exercise-db.js');
    const base=EXERCISE_MAP.get('db_curl');
    assert.ok(base);
    const definition={...structuredClone(base),id:'authored-refresh-curl',name:'Authored refresh curl'};
    const source=structuredClone(futureSource),candidate=structuredClone(futureCandidate);
    source.nextEngine.request.customExercises=[definition];
    candidate.nextEngine.request.customExercises=[structuredClone(definition)];
    const input={...futureInput,source,candidate};
    const review=reviewRemainingProgramRefresh(input);
    assert.deepEqual(review.candidate.nextEngine.request.customExercises,[definition]);
    assert.deepEqual(stageRemainingRefreshRevision(review,input).nextEngine.request.customExercises,[definition]);
    for(const customExercises of [[],[{...definition,name:'Different physical lift'}]]){
        const altered=structuredClone(candidate);
        altered.nextEngine.request.customExercises=customExercises;
        assert.throws(()=>reviewRemainingProgramRefresh({...input,candidate:altered}),/saved training preferences/);
    }
    console.log('PASS saved custom catalog definition equality and changed definition refusal');

    // A real, separately identified custom movement must retain its own
    // week projection and issued receipt, even when its name resembles a
    // built-in lift. Use an actual audited fixture's exercise metadata.
    const {shellDayForWeek,snapshotIssuedShellRoster,resolveNextShellExerciseId}=await import('../modules/next-engine/shell-projection.js');
    const {validIssuedRoster,nextWorkoutSuggestionForShell}=await import('../modules/next-engine/workout-history-adapter.js');
    const {captureShellVolumeSnapshot,EX_BY_ID}=await import('../modules/engine-api.js');
    const program=structuredClone(original);
    const day=program.days[0],slot=0,key=day.id+':'+slot,oldId=day.exercises[slot];
    const canonical=program.overrides[key].nextExerciseId,def=EXERCISE_MAP.get(canonical);
    const customId='authored-physical-lift';
    const customDef={...structuredClone(def),id:customId};
    const customLegacy={...structuredClone(EX_BY_ID[oldId]),id:customId,custom:true};
    const catalog=[...EXERCISES,customLegacy],byId={...EX_BY_ID,[customId]:customLegacy};
    program.nextEngine.request.customExercises=[customDef];
    day.exercises[slot]=customId;
    program.overrides[key]={...program.overrides[key],legacyExerciseId:customId,nextExerciseId:customId};
    for(const cell of Object.values(program.nextWeekPrescriptions[key]))
        cell.rosterIdentity={schemaVersion:1,legacyId:customId,exerciseId:customId};
    const projected=shellDayForWeek(program,day,1);
    assert.equal(projected.exercises[slot],customId);
    assert.equal(resolveNextShellExerciseId(program,projected,slot,customLegacy,1),customId);
    const snap=captureShellVolumeSnapshot(program,1,catalog);
    assert.equal(snap.missing,false);
    assert.equal(snap.sessions[0].exercises[slot].exerciseId,customId);
    const receipt=snapshotIssuedShellRoster(program,day,1,byId);
    assert.equal(receipt.slots[slot].prescription.exerciseId,customId);
    const observed=completedHistory(original)[0],prior=observed.perf[oldId];
    const entry={...observed,programId:program.id,dayId:day.id,issuedRoster:receipt,
        perf:{...observed.perf,[customId]:{...prior,prescription:receipt.slots[slot].prescription}}};
    delete entry.perf[oldId];
    assert.equal(validIssuedRoster(program,entry,day.id),true);
    const cold=JSON.parse(JSON.stringify(program));
    const suggestion=nextWorkoutSuggestionForShell(cold,[entry],catalog,cold.days[0],slot,1,'lb');
    assert.ok(suggestion?.weight>0&&suggestion.last,'Custom exercise history must reach the actual suggestion authority');
    const removed=structuredClone(cold);
    removed.nextEngine.request.customExercises=[];
    assert.equal(validIssuedRoster(removed,entry,day.id),false);
    assert.equal(resolveNextShellExerciseId(removed,shellDayForWeek(removed,removed.days[0],1),slot,customLegacy,1),null);
    const forged=structuredClone(entry);forged.issuedRoster.slots[slot].legacyId=oldId;
    assert.equal(validIssuedRoster(cold,forged,day.id),false);
    console.log('PASS exact saved custom movement projection, issued receipt, cold physical history and unknown identity refusal');

    const {savedCustomCatalogBlockReason}=await import('../modules/program-review.js');
    const {reviewCompatibleProgramOptimization}=await import('../modules/next-engine/program-refresh-review.js');
    // Names are not identity. This fixture may have an alias name in the
    // built-in engine catalog; an exact custom shell definition must agree.
    const registered={...customLegacy,name:customDef.name};
    const registeredCatalog=[...EXERCISES,registered];
    assert.equal(savedCustomCatalogBlockReason(cold,registeredCatalog),'');
    assert.ok(savedCustomCatalogBlockReason(cold,EXERCISES));
    assert.ok(savedCustomCatalogBlockReason(cold,[...EXERCISES,{...registered,name:'Changed catalog name'}]));
    const replacement={...structuredClone(original),id:'custom-roster-optimization-candidate'};
    replacement.nextEngine.request.customExercises=[customDef];
    const requestInput={source:cold,candidate:replacement,firstWeek:1,history:[],
        issuance:{firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false},legacyExercises:registeredCatalog};
    assert.throws(()=>reviewRemainingProgramRefresh(requestInput),error=>
        error.code==='NEXT_REFRESH_REVIEW_UNAVAILABLE'&&error.refreshConstraint==='custom_identity');
    const protectedOptimization=reviewCompatibleProgramOptimization(requestInput);
    assert.equal(protectedOptimization.layoutConstrained,true);
    assert.equal(protectedOptimization.constraint,'custom_identity');
    for(let week=1;week<=cold.config.weeks;week++)
        assert.equal(shellDayForWeek(protectedOptimization.staged,protectedOptimization.staged.days[0],week).exercises[slot],customId);
    assert.deepEqual(protectedOptimization.staged.nextEngine.request.customExercises,[customDef]);
    console.log('PASS exact registered catalog eligibility and layout-constrained optimization retains actual custom movement');

    const complete=completedHistory(original);
    for(const log of complete.filter(h=>h.dayId===day.id)){
        const roster=snapshotIssuedShellRoster(cold,cold.days[0],log.weekIndex,{...EX_BY_ID,[customId]:registered});
        log.issuedRoster=roster;
        log.perf[customId]={...log.perf[oldId],prescription:roster.slots[slot].prescription};
        delete log.perf[oldId];
    }
    const completed={history:complete,cycles:[],saved:[cold],drafts:{},inProgress:false};
    assert.equal(completedOptimizationCopyBlockReason(cold,completed,registeredCatalog),'');
    assert.ok(completedOptimizationCopyBlockReason(cold,completed,EXERCISES));
    const reused=reviewCompletedOptimizationCopy(cold,{...structuredClone(replacement),id:'completed-custom-copy'},completed,registeredCatalog);
    const copy=JSON.parse(JSON.stringify(reused.candidate));
    const reference=copy.optimizedCopyOf.startingReferences.find(r=>r.legacyId===customId);
    assert.ok(reference?.customDefinitionEvidence);
    const copyDay=copy.days.find(d=>d.id===reference.dayId),copySlot=shellDayForWeek(copy,copyDay,1).exercises.indexOf(customId);
    assert.ok(copySlot>=0);
    const target=getNextShellCell(copy,copyDay,copySlot,1);
    const history=structuredClone(complete);
    const sourceEntry=history.find(h=>h.id===reference.historyEntryId);
    const reps=Number(String(target.reps).match(/\d+/)[0]),rir=Number(String(target.rir).match(/\d+/)[0]);
    sourceEntry.perf[customId].sets.forEach(row=>Object.assign(row,{w:100,r:reps,rir,rirReported:true}));
    const start=nextWorkoutSuggestionForShell(copy,history,registeredCatalog,copyDay,copySlot,1,'lb');
    const freeWeight=registered.equip.some(e=>['barbell','dumbbell','kettlebell','ezbar','trapbar'].includes(e))&&
        !registered.equip.some(e=>['smith','cable','machine','band','bands'].includes(e));
    assert.equal(start.reasonCode,freeWeight?'optimized_copy_reference':'optimized_copy_reference_review');
    if(freeWeight)assert.equal(start.weight,100);
    const changed=structuredClone(copy);
    changed.nextEngine.request.customExercises[0].name='Changed physical movement';
    assert.equal(nextWorkoutSuggestionForShell(changed,history,registeredCatalog,copyDay,copySlot,1,'lb').weight,null);
    const absentReceipt=structuredClone(history);
    delete absentReceipt.find(h=>h.id===reference.historyEntryId).issuedRoster;
    assert.equal(nextWorkoutSuggestionForShell(copy,absentReceipt,registeredCatalog,copyDay,copySlot,1,'lb').weight,null);
    console.log('PASS completed custom catalog copy preserves movement and exact reviewed physical reference evidence');



}


const {legacyOptimizationCopyBlockReason,reviewLegacyOptimizationCopy,reviewLegacyOptimizationSettings}=await import('../modules/program-review.js');
{
    // Synthetic legacy authored first block, modeled on the mixed-epoch
    // storage shape only. No real account IDs, loads or workout records.
    const labels=['Upper','Lower','Push','Pull','Legs'];
    const source={id:'old-custom',custom:true,engineV:4,weeks:10,
        config:{name:'Synthetic custom',days:1,split:'custom',weeks:10,session:'s90',
            goal:'both',experience:'intermediate',equipment:['barbell','dumbbell'],deload:true},
        days:labels.map((label,i)=>({id:'day-'+i,label,type:'custom',exercises:['bb-bench'],primaryIndex:0})),
        cycleId:'mixed-cycle',cycleIndex:0,progStyle:{'bb-bench':'dynamic'},progStyleLifter:{'bb-bench':true},
        slotBias:{'day-0:0':1},nextWeekPrescriptions:{'day-0:0':{9:{sets:3,reps:[8,12]}}}};
    const cycle={id:'mixed-cycle',blockIds:[source.id,'future'],activeBlock:0,
        blockMeta:[{id:source.id,label:'Hypertrophy',phase:'hypertrophy_accumulation',weeks:6,legacyCurrent:true},
            {id:'future',label:'Strength',phase:'strength_accumulation',weeks:5,preview:true}],
        nextEngineCycle:{legacyFirstBlock:true,legacyFirstBlockId:source.id,
            plannedBlocks:[{phase:'hypertrophy_accumulation',weeks:6},{phase:'strength_accumulation',weeks:5}]}};
    const context={cycles:[cycle],saved:[source],history:[],drafts:{},inProgress:false};
    const before=JSON.stringify(context);
    const recovery=reviewLegacyOptimizationSettings(source,context);
    assert.equal(recovery.reason,'');
    assert.equal(recovery.config.days,5);
    assert.equal(recovery.config.split,'ulppl');
    // The exact authored order distinguishes PPLUL from ULPPL. Neither
    // the standalone conversion nor migration may collapse them together.
    const pplul={...structuredClone(source),days:[...source.days.slice(2),...source.days.slice(0,2)]};
    const pplulBefore=JSON.stringify(pplul);
    const pplulRecovery=reviewLegacyOptimizationSettings(pplul,context);
    assert.equal(pplulRecovery.reason,'');
    assert.equal(pplulRecovery.config.split,'pplul');
    const {cycleConfigForStandaloneProgram}=await import('../modules/training-domain/programs.js');
    assert.equal(cycleConfigForStandaloneProgram(pplul).split,'pplul');
    assert.equal(cycleConfigForStandaloneProgram(source).split,'ulppl');
    assert.equal(JSON.stringify(pplul),pplulBefore);
    assert.equal(recovery.config.weeks,10);
    assert.equal(recovery.config.goal,'both');
    assert.equal(recovery.phase,'hypertrophy_accumulation');
    assert.equal(recovery.cycle.blockMeta[0].weeks,10);
    assert.equal(recovery.cycle.blockMeta[0].deload,true);
    assert.equal(recovery.cycle.nextEngineCycle.plannedBlocks[0].weeks,10);
    assert.deepEqual(recovery.cycle.blockMeta[1],cycle.blockMeta[1]);
    assert.deepEqual(recovery.cycle.nextEngineCycle.plannedBlocks[1],cycle.nextEngineCycle.plannedBlocks[1]);
    assert.match(legacyOptimizationCopyBlockReason(source,context),/Recovered 5 training days.*protected migration/);
    assert.equal(JSON.stringify(context),before);
    assert.ok(reviewLegacyOptimizationSettings({...source,days:source.days.map(d=>({...d,label:'Custom workout'}))},context).reason);
    assert.ok(reviewLegacyOptimizationSettings({...source,days:[source.days[0],source.days[0]]},context).reason);
    assert.ok(reviewLegacyOptimizationSettings({...source,weeks:8},context).reason);
    assert.ok(reviewLegacyOptimizationSettings(source,{cycles:[{...cycle,blockIds:['wrong','future']}]}).reason);
    assert.ok(reviewLegacyOptimizationSettings(source,{cycles:[{...cycle,nextEngineCycle:{...cycle.nextEngineCycle,
        plannedBlocks:[{phase:'peak',weeks:6},cycle.nextEngineCycle.plannedBlocks[1]]}}]}).reason);
    console.log('PASS legacy custom settings recovery from saved roster and cycle, immutable source and future blocks, explicit unresolved metadata fences');
}

const archived={id:'unstarted-archive',name:'Saved older program',engineV:32,config:structuredClone(original.config),
    weeks:original.weeks,days:structuredClone(original.days),schedule:structuredClone(original.schedule)};
const archiveContext={history:[],saved:[archived],drafts:{},inProgress:false};
const archiveBefore=JSON.stringify(archived);
assert.equal(legacyOptimizationCopyBlockReason(archived,archiveContext),'');
const archiveReview=reviewLegacyOptimizationCopy(archived,original,archiveContext);
assert.equal(JSON.stringify(archived),archiveBefore);
assert.equal(archiveReview.candidate.id,original.id);
assert.equal(archiveReview.candidate.optimizedCopyOf.sourceId,archived.id);
assert.deepEqual(archiveReview.candidate.config,archived.config);
assert.ok(legacyOptimizationCopyBlockReason(archived,{...archiveContext,saved:[archived,archiveReview.candidate]}));
assert.ok(legacyOptimizationCopyBlockReason(archived,{...archiveContext,history:[{programId:archived.id}]}));
assert.ok(legacyOptimizationCopyBlockReason({...archived,overrides:{'day:0':{sets:5}}},archiveContext));
assert.ok(legacyOptimizationCopyBlockReason({...archived,custom:true,days:archived.days.map((d,i)=>i?d:{...d,exercises:['unmapped-custom-exercise']})},archiveContext));
assert.ok(legacyOptimizationCopyBlockReason(archived,{...archiveContext,inProgress:true}));
assert.throws(()=>reviewLegacyOptimizationCopy(archived,{...original,id:archived.id},archiveContext));
console.log('PASS unstarted archive optimized copy, original identity, duplicate and manual migration fences');

// Started archived generated programs keep their original ID/history and
// any representable explicit manual values. Their new copy gets references
// to actual same-day working sets, never migrated progression credit.
const legacyDay=archived.days[0],legacyKey=legacyDay.id+':0';
const originalRest=getNextShellCell(original,original.days[0],0,1).rest;
const startedArchive={...structuredClone(archived),id:'started-archive',overrides:{[legacyKey]:{rest:originalRest}}};
const archivedHistory=completedHistory(original).filter(h=>h.weekIndex===1).map(h=>({...h,programId:startedArchive.id}));
const startedContext={...archiveContext,saved:[startedArchive],history:archivedHistory};
const startedBefore=JSON.stringify(startedContext);
assert.equal(legacyOptimizationCopyBlockReason(startedArchive,startedContext),'');
const startedReview=reviewLegacyOptimizationCopy(startedArchive,{...structuredClone(original),id:'started-archive-copy'},startedContext);
assert.equal(startedReview.candidate.id,'started-archive-copy');
assert.equal(startedReview.candidate.optimizedCopyOf.sourceId,startedArchive.id);
assert.ok(startedReview.loadReferences.length>0);
for(const row of startedReview.loadReferences){
    const historical=archivedHistory.find(h=>h.id===row.historyEntryId);
    assert.equal(row.sourceDayId,historical.dayId);
    assert.equal(row.unit,historical.unit);
    assert.deepEqual(row.sets,historical.perf[row.legacyId].sets.map(set=>({weight:set.w,reps:set.r})));
}
for(let week=1;week<=original.config.weeks;week++){
    const cell=getNextShellCell(startedReview.candidate,startedReview.candidate.days[0],0,week);
    assert.equal(cell.rest,originalRest);
    assert.equal(cell.ownership.rest,'user');
}
assert.equal(JSON.stringify(startedContext),startedBefore);
assert.ok(legacyOptimizationCopyBlockReason(startedArchive,{...startedContext,history:archivedHistory.map((h,i)=>i?h:{...h,unit:null})}));
assert.throws(()=>reviewLegacyOptimizationCopy(startedArchive,{...original,id:'removed-authored',days:original.days.map((d,i)=>i?d:{...d,exercises:d.exercises.slice(1)})},startedContext),/manually configured/);
console.log('PASS started archive copy with actual same-day physical load references and protected manual ownership');

{
    const {nextWorkoutSuggestionForShell}=await import('../modules/next-engine/workout-history-adapter.js');
    const {sessionSuggestion,prescribeSets}=await import('../modules/training-domain/prescriptions.js');
    const copy=JSON.parse(JSON.stringify(startedReview.candidate));
    const seed=copy.optimizedCopyOf.startingReferences.find(row=>{
        const ex=EXERCISES.find(e=>e.id===row.legacyId);
        return ex?.equip.some(e=>['barbell','dumbbell','kettlebell','ezbar','trapbar'].includes(e))&&
            !ex.equip.some(e=>['smith','cable','machine','band','bands'].includes(e));
    });
    assert.ok(seed,'An actual reviewed free-weight exposure is required');
    const day=copy.days.find(d=>d.id===seed.dayId),slot=day.exercises.indexOf(seed.legacyId);
    const ex=EXERCISES.find(e=>e.id===seed.legacyId);
    const input=structuredClone(archivedHistory), before=JSON.stringify(input);
    const originalEntry=input.find(h=>h.id===seed.historyEntryId), originalPerf=originalEntry.perf[seed.legacyId];
    const read=h=>nextWorkoutSuggestionForShell(copy,h,EXERCISES,day,slot,1,'lb');
    const suggested=read(input);
    assert.equal(suggested.reasonCode,'optimized_copy_reference');
    assert.equal(suggested.sourceEntryId,seed.historyEntryId);
    assert.equal(suggested.weight,originalPerf.sets[0].w);
    assert.equal(suggested.referenceOnly,true);
    assert.equal(suggested.action,'initial');
    const shellSuggestion=sessionSuggestion(copy,day,slot,{},'lb',1,input);
    const issued=prescribeSets(copy,day,ex,slot,1,'lb',shellSuggestion,{}, {},input,false).filter(row=>!row.warm);
    assert.ok(issued.length>0&&issued.every(row=>Number(row.weight)>0&&Number(row.weight)<=suggested.weight));
    assert.ok(issued.every(row=>row.target?.decisionTrace?.evaluation?.reasonCode==='optimized_copy_reference'));
    assert.equal(JSON.stringify(input),before);
    const edited=structuredClone(input);
    const updated=edited.find(h=>h.id===seed.historyEntryId);
    updated.perf[seed.legacyId].sets.forEach(set=>set.w=80);
    assert.equal(read(edited).weight,80);
    const missing=input.filter(h=>h.id!==seed.historyEntryId);
    assert.equal(read(missing).weight,null);
    assert.equal(read(missing).referenceOnly,true);
    const mixed=structuredClone(input);
    mixed.find(h=>h.id===seed.historyEntryId).perf[seed.legacyId].sets[0].w=90;
    if(originalPerf.sets.length>1)assert.equal(read(mixed).weight,null);
    const wrongMachine=structuredClone(input);
    wrongMachine.find(h=>h.id===seed.historyEntryId).perf[seed.legacyId].sets.forEach(set=>set.machineInstanceId='different-machine');
    assert.equal(read(wrongMachine).weight,null);
    const own=completedHistory(copy).filter(h=>h.weekIndex===1&&h.dayId===day.id);
    assert.notEqual(read([...input,...own])?.reasonCode,'optimized_copy_reference');
    console.log('PASS optimized copy cold load issuance, live correction, missing/mixed/machine fences and independent new progression');
}


// A schedule is a weekday mapping, not a serialization order.
const reorderedArchive={...startedArchive,schedule:Object.fromEntries(Object.entries(startedArchive.schedule).reverse())};
assert.deepEqual(reviewLegacyOptimizationCopy(reorderedArchive,{...structuredClone(original),id:'reordered-schedule-copy'},
    {...startedContext,saved:[reorderedArchive]}).candidate.schedule,original.schedule);
// Corrupt boolean loads must never masquerade as a physical 1 lb reference.
const malformedLoads=structuredClone(archivedHistory);
for(const h of malformedLoads)for(const perf of Object.values(h.perf??{}))for(const set of perf.sets??[])set.w=true;
const malformedReview=reviewLegacyOptimizationCopy(startedArchive,{...structuredClone(original),id:'invalid-load-copy'},
    {...startedContext,history:malformedLoads});
assert.deepEqual(malformedReview.loadReferences,[]);
console.log('PASS legacy optimization compares weekday mappings and excludes malformed physical loads');


// Actual generated, one-week compatible authored routine. Every executable
// value is carried through the independent audit, not silently regenerated.
const customCandidate=generateNextProgramForShell({...options,config:{...config,weeks:1,noSupersets:true},makeId:ids('authored-copy')}).program;
const customSource={id:'authored-started',custom:true,name:'Authored training',engineV:33,config:structuredClone(customCandidate.config),
    weeks:1,days:structuredClone(customCandidate.days),schedule:structuredClone(customCandidate.schedule),overrides:{}};
for(const day of customCandidate.days)for(let slot=0;slot<day.exercises.length;slot++){
    const cell=getNextShellCell(customCandidate,day,slot,1);
    customSource.overrides[day.id+':'+slot]={sets:cell.sets,reps:cell.reps,rir:cell.rir,rest:cell.rest,techOverride:cell.tech??null,progressionStyle:cell.progressionStyle};
}
const customHistory=completedHistory(customCandidate).map(h=>({...h,programId:customSource.id}));
const customContext={...archiveContext,saved:[customSource],history:customHistory};
const customCopy=reviewLegacyOptimizationCopy(customSource,customCandidate,customContext);
assert.equal(customCopy.candidate.optimizedCopyOf.sourceId,customSource.id);
assert.deepEqual(customCopy.candidate.days.map(d=>d.exercises),customSource.days.map(d=>d.exercises));
for(const day of customCandidate.days)for(let slot=0;slot<day.exercises.length;slot++){
    const cell=getNextShellCell(customCopy.candidate,day,slot,1),prior=customSource.overrides[day.id+':'+slot];
    assert.equal(cell.sets,prior.sets);
    assert.equal(cell.reps,prior.reps);
    assert.equal(cell.rir,prior.rir);
    assert.equal(cell.rest,prior.rest);
    assert.equal(cell.tech,prior.techOverride);
    assert.equal(cell.progressionStyle,prior.progressionStyle);
    assert.ok(['sets','reps','rir','rest','tech','progressionStyle'].every(field=>cell.ownership[field]==='user'));
}
assert.ok(customCopy.loadReferences.length>0);
console.log('PASS compatible started custom routine migration retains all authored targets, exact roster and physical load references');

{
    const {reviewAuthoredOptimizationContinuation}=await import('../modules/program-review.js');
    const {nextSessionCursor}=await import('../modules/training-domain/programs.js');
    const {nextWorkoutSuggestionForShell}=await import('../modules/next-engine/workout-history-adapter.js');
    const source=structuredClone(customSource);
    const dayIds=new Map(source.days.map((d,i)=>[d.id,'authored-day-'+i]));
    source.days=source.days.map(d=>({...d,id:dayIds.get(d.id)}));
    source.schedule=Object.fromEntries(Object.entries(source.schedule).map(([k,id])=>[k,dayIds.get(id)]));
    source.overrides=Object.fromEntries(Object.entries(source.overrides).map(([k,v])=>{
        const old=[...dayIds.keys()].find(id=>k.startsWith(id+':'));
        return [dayIds.get(old)+k.slice(old.length),v];
    }));
    const history=customHistory.slice(0,1).map(h=>({...h,dayId:dayIds.get(h.dayId)}));
    const context={...customContext,saved:[source],history};
    const before=JSON.stringify(context);
    const review=reviewAuthoredOptimizationContinuation(source,customCandidate,context);
    const staged=JSON.parse(JSON.stringify(review.candidate));
    assert.equal(review.inPlace,true);
    assert.equal(staged.id,source.id);
    assert.equal(staged.engineSource,'pursuit-next');
    assert.equal(staged.optimizedCopyOf,undefined);
    assert.deepEqual(staged.days,source.days);
    assert.deepEqual(staged.schedule,source.schedule);
    assert.deepEqual(staged.layoutHistory[0].program,source);
    assert.deepEqual(nextSessionCursor(staged,history),nextSessionCursor(source,history));
    assert.equal(JSON.stringify(context),before);
    const day=staged.days.find(d=>d.id===history[0].dayId);
    const suggestion=nextWorkoutSuggestionForShell(staged,history,EXERCISES,day,0,1,'lb');
    assert.ok(suggestion?.weight>0&&suggestion.last);
    const noReceipt=structuredClone(history);
    delete noReceipt[0].perf[day.exercises[0]].prescription;
    assert.throws(()=>reviewAuthoredOptimizationContinuation(source,customCandidate,{...context,history:noReceipt}),/compatible prescription receipt/);
    assert.throws(()=>reviewAuthoredOptimizationContinuation({...source,exLoadInc:{[day.exercises[0]]:2.5}},customCandidate,context),/Additional saved settings/);
    assert.throws(()=>reviewAuthoredOptimizationContinuation(source,customCandidate,{...context,inProgress:true}),/Finish or discard/);
    assert.throws(()=>reviewAuthoredOptimizationContinuation(customSource,customCandidate,customContext),/Completed training/);
    console.log('PASS receipt-backed in-place authored continuation, original day IDs, cold cursor, physical evidence and refusal fences');

    const {snapshotIssuedShellRoster}=await import('../modules/next-engine/shell-projection.js');
    const {EX_BY_ID}=await import('../modules/engine-api.js');
    const retired={...structuredClone(source),id:'receipt-backed-generated-archive',engineV:32};
    delete retired.custom;retired.overrides={};
    // Retired generated prescriptions are unavailable. A complete issued
    // roster is the actual historical authority, not the current generator.
    const issuedDay=history[0].dayId,oldDay=customCandidate.days[0];
    const archivedReceipt=snapshotIssuedShellRoster(customCandidate,oldDay,1,EX_BY_ID);
    archivedReceipt.programId=retired.id;archivedReceipt.dayId=issuedDay;
    const measured=[{...structuredClone(history[0]),programId:retired.id,issuedRoster:archivedReceipt}];
    const retiredContext={...context,saved:[retired],history:measured};
    const unchanged=JSON.stringify(retiredContext);
    const continued=reviewAuthoredOptimizationContinuation(retired,customCandidate,retiredContext);
    assert.equal(continued.inPlace,true);
    assert.equal(continued.candidate.id,retired.id);
    assert.equal(continued.candidate.custom,undefined);
    assert.deepEqual(continued.candidate.days,retired.days);
    assert.deepEqual(nextSessionCursor(continued.candidate,measured),nextSessionCursor(retired,measured));
    const nextDay=continued.candidate.days.find(d=>d.id===issuedDay);
    const savedReceipt=snapshotIssuedShellRoster(continued.candidate,nextDay,1,EX_BY_ID);
    assert.deepEqual(savedReceipt.slots.map(r=>[r.legacyId,r.prescription.exerciseId,r.prescription.sets,r.prescription.reps,r.prescription.rir,r.prescription.rest]),archivedReceipt.slots.map(r=>[r.legacyId,r.prescription.exerciseId,r.prescription.sets,r.prescription.reps,r.prescription.rir,r.prescription.rest]));
    assert.equal(JSON.stringify(retiredContext),unchanged);
    const incomplete=structuredClone(measured);incomplete[0].issuedRoster.slots.pop();
    assert.throws(()=>reviewAuthoredOptimizationContinuation(retired,customCandidate,{...retiredContext,history:incomplete}),/complete, unique issued workout receipt/);
    const missing=structuredClone(measured);delete missing[0].issuedRoster;
    assert.throws(()=>reviewAuthoredOptimizationContinuation(retired,customCandidate,{...retiredContext,history:missing}),/complete, unique issued workout receipt/);
    console.log('PASS generated archive in-place continuation from complete issued receipts and missing receipt refusal');

}


{
const waveCandidate=generateNextProgramForShell({...options,config:{...config,weeks:2,noSupersets:true},makeId:ids('authored-wave')}).program;
const waveSource={id:'authored-wave-source',custom:true,name:'Authored wave',engineV:33,config:structuredClone(waveCandidate.config),
    weeks:2,days:structuredClone(waveCandidate.days),schedule:structuredClone(waveCandidate.schedule),overrides:{}};
for(const day of waveCandidate.days)for(let slot=0;slot<day.exercises.length;slot++){
    const cell=getNextShellCell(waveCandidate,day,slot,1);
    waveSource.overrides[day.id+':'+slot]={sets:cell.sets,reps:cell.reps,rir:cell.rir,rest:cell.rest,techOverride:cell.tech??null,progressionStyle:cell.progressionStyle};
}
const waveHistory=completedHistory(waveCandidate).filter(h=>h.weekIndex===1).map(h=>({...h,programId:waveSource.id}));
let waveProof=false;
outer:for(const day of waveCandidate.days)for(let slot=0;slot<day.exercises.length;slot++){
    const cell=getNextShellCell(waveCandidate,day,slot,1);
    if(cell.role!=='hypertrophy_isolation'||cell.tech)continue;
    for(const delta of [-1,1]){
        const count=cell.sets+delta;
        if(count<1||count>20)continue;
        const authored=structuredClone(waveSource);
        authored.overrides[day.id+':'+slot].sets=[cell.sets,count];
        const context={...archiveContext,saved:[authored],history:waveHistory};
        const evidence=JSON.stringify(context);
        let result;
        try{result=reviewLegacyOptimizationCopy(authored,waveCandidate,context);}
        catch(err){if(!String(err.message).includes('do not pass the programming audit'))throw err;continue;}
        for(let week=1;week<=2;week++){
            const projected=getNextShellCell(result.candidate,result.candidate.days.find(d=>d.id===day.id),slot,week);
            assert.equal(projected.sets,week===1?cell.sets:count);
            assert.equal(projected.ownership.sets,'user');
        }
        assert.equal(JSON.stringify(context),evidence);
        waveProof=true;break outer;
    }
}
assert.ok(waveProof,'A passing authored week-varying accessory target is required');
console.log('PASS protected authored week-varying set ownership with unchanged historical source');
}




const endlessConfig={...config,endless:true,weeks:5,deload:true};
const endlessSource=generateNextProgramForShell({...options,config:endlessConfig,makeId:ids('endless-refresh')}).program;
const endlessCandidate=generateNextProgramForShell({...options,config:endlessSource.config,refreshSource:endlessSource,seed:endlessSource.seed,makeId:ids('endless-candidate')}).program;
const endlessInput={source:endlessSource,candidate:endlessCandidate,firstWeek:1,history:[],issuance:{firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false},legacyExercises:EXERCISES};
const endlessReview=reviewRemainingProgramRefresh(endlessInput);
const endlessStaged=stageRemainingRefreshRevision(endlessReview,endlessInput);
assert.equal(endlessStaged.id,endlessSource.id);
assert.equal(endlessStaged.config.endless,true);
assert.equal(endlessStaged.config.deload,true);
assert.equal(endlessReview.preservedDeloadWeek,6);
for(const slot of Object.keys(endlessSource.nextWeekPrescriptions))
    assert.deepEqual(endlessStaged.nextWeekPrescriptions[slot][6],endlessSource.nextWeekPrescriptions[slot][6]);
assert.throws(()=>reviewRemainingProgramRefresh({...endlessInput,history:[{programId:endlessSource.id,weekIndex:1,dayId:endlessSource.days[0].id}]}),/wave-aware migration/);
assert.throws(()=>reviewRemainingProgramRefresh({...endlessInput,candidate:{...endlessCandidate,config:{...endlessCandidate.config,endless:false}}}),/saved training preferences/);
assert.equal(refreshUndoAllowed(endlessStaged,refreshUndoBoundary(endlessReview),[{programId:endlessSource.id,weekIndex:1,dayId:endlessSource.days[0].id}],false),false);
console.log('PASS unstarted continuous review, recovery preservation and refusal of issued waves');

const {endlessWaveBoundary}=await import('../modules/next-engine/program-refresh-review.js');
const {snapshotIssuedShellRoster:waveRoster}=await import('../modules/next-engine/shell-projection.js');
const {EX_BY_ID:waveCatalog}=await import('../modules/engine-api.js');
const waveHistory=completedHistory({...endlessSource,config:{...endlessSource.config,weeks:6}}).map(h=>({
    ...h,issuedRoster:waveRoster(endlessSource,endlessSource.days.find(d=>d.id===h.dayId),h.weekIndex,waveCatalog)
}));
const wave=endlessWaveBoundary(endlessSource,waveHistory);
assert.ok(wave,'A full recovery rotation with all chronological receipts is eligible');
assert.equal(endlessWaveBoundary(endlessSource,waveHistory.slice(0,-1)),null);
assert.equal(endlessWaveBoundary(endlessSource,waveHistory.map((h,i)=>i===0?{...h,issuedRoster:null}:h)),null);
const waveInput={...endlessInput,candidate:{...structuredClone(endlessSource),id:'next-wave-candidate'},history:waveHistory,issuance:{...endlessInput.issuance,endlessWave:wave}};
const waveReview=reviewRemainingProgramRefresh(waveInput);
assert.ok(waveReview.weeks.length===5);
assert.throws(()=>reviewRemainingProgramRefresh({...waveInput,issuance:{...waveInput.issuance,endlessWave:{...wave,historyKeys:[]}}}),/wave-aware migration/);
const waveUndo=refreshUndoBoundary(waveReview);
assert.equal(refreshUndoAllowed(endlessSource,waveUndo,waveHistory,false),true);
assert.equal(refreshUndoAllowed(endlessSource,waveUndo,[...waveHistory,{...waveHistory[0],id:'new-wave-workout'}],false),false);
assert.equal(refreshUndoAllowed(endlessSource,waveUndo,waveHistory,true),false);
assert.deepEqual(combineRefreshUndoBoundaries([waveUndo,waveUndo]),waveUndo);
console.log('PASS chronological recovery rotation, verified receipts, stale-wave refusal and chronological undo');

// Actually stage the next wave, then prove a changed future prescription
// does not rewrite historical sets, targets, exercise/day IDs or load evidence.
const waveApi=await import('../modules/engine-api.js');
const waveBefore=JSON.stringify(waveInput);
const stagedWave=stageRemainingRefreshRevision(waveReview,waveInput);
assert.equal(stagedWave.id,endlessSource.id);
assert.equal(JSON.stringify(waveInput),waveBefore);
const previousWave=waveApi.analyzeShellHistoryForNextEngine(endlessSource,waveHistory,EXERCISES);
assert.equal(previousWave.workouts.length,waveHistory.length);
assert.deepEqual(waveApi.analyzeShellHistoryForNextEngine(stagedWave,waveHistory,EXERCISES).workouts,previousWave.workouts);
let changedWave, changedWaveReview, changedWaveInput, waveFailure;
waveSearch:for(const day of endlessSource.days)for(let slot=0;slot<day.exercises.length;slot++){
    const key=day.id+':'+slot, raw=endlessSource.nextWeekPrescriptions[key][1];
    if(!raw||!['hypertrophy_isolation','hypertrophy_compound'].includes(raw.role))continue;
    for(const delta of [-5,5,-10,10]){
        if(!Number.isFinite(raw.rest)||raw.rest+delta<30)continue;
        const proposed=structuredClone(waveInput.candidate);
        proposed.nextWeekPrescriptions[key][1].rest=raw.rest+delta;
        const input={...waveInput,candidate:proposed};
        try{
            const review=reviewRemainingProgramRefresh(input);
            if(!review.weeks.some(w=>w.changes.length))continue;
            changedWave=stageRemainingRefreshRevision(review,input);
            changedWaveReview=review;changedWaveInput=input;break waveSearch;
        }catch(e){waveFailure=e.message;}
    }
}
assert.ok(changedWave,'A real audited same-roster continuous change must be stageable: '+waveFailure);
const coldWave=JSON.parse(JSON.stringify(changedWave));
assert.equal(coldWave.config.endless,true);
assert.deepEqual(coldWave.days,endlessSource.days);
assert.deepEqual(waveApi.analyzeShellHistoryForNextEngine(coldWave,waveHistory,EXERCISES).workouts,previousWave.workouts);
assert.deepEqual(changedWaveReview.weeks.map(w=>w.before.week),[1,2,3,4,5]);
for(const day of endlessSource.days)for(let slot=0;slot<day.exercises.length;slot++){
    const before=waveApi.nextWorkoutSuggestionForShell(endlessSource,waveHistory,EXERCISES,day,slot,1,'lb');
    const after=waveApi.nextWorkoutSuggestionForShell(coldWave,waveHistory,EXERCISES,day,slot,1,'lb');
    assert.deepEqual(after,before,'Rest-only optimization cannot alter physical load advice');
}
assert.throws(()=>stageRemainingRefreshRevision(changedWaveReview,{...changedWaveInput,history:[...waveHistory,{...waveHistory[0],id:'later-wave-workout'}]}),/stale/);
console.log('PASS real ongoing Endless staging, changed prescription, cold historical and next-load replay');








// Find an audited, user-edited accessory slot in the existing generated
// active block. A refresh back to the independently generated roster must
// keep its completed occurrence and the issued day of the partial week.
const {EX_BY_ID,nextExerciseIdForShellExercise,captureShellVolumeSnapshot,repairShellVolume,parseStoredData,STORE_VERSION,computeCell}=await import('../modules/engine-api.js');
const {shellDayForWeek,hasExplicitWeekRoster,weekRosterEditAllowed}=await import('../modules/next-engine/shell-projection.js');
const {editedSource,changedDay,changedSlot,oldId,newId}=auditedAccessoryEdit(activeSource);
const editedHistory=completedHistory(editedSource).filter(h=>h.weekIndex===1||h.weekIndex===2&&h.dayId===changedDay.id);
const editedIssuance={issuedWeeks:[1],issuedSessions:[{weekIndex:2,dayId:changedDay.id}],inProgress:false,cycle:built.cycle};
const rosterInput={source:editedSource,candidate:activeCandidate,firstWeek:2,history:editedHistory,issuance:editedIssuance,legacyExercises:EXERCISES};
const editedBefore=JSON.stringify(rosterInput);
const rosterReview=reviewRemainingProgramRefresh(rosterInput);
const rosterStage=stageRemainingRefreshRevision(rosterReview,rosterInput);
assert.equal(JSON.stringify(rosterInput),editedBefore);
assert.equal(rosterStage.id,editedSource.id);assert.equal(rosterStage.cycleId,built.cycle.id);
assert.deepEqual(rosterStage.days,editedSource.days);
assert.deepEqual(rosterStage.overrides,editedSource.overrides);
assert.deepEqual(rosterStage.nextEngine,editedSource.nextEngine);
assert.ok(hasExplicitWeekRoster(rosterStage));
assert.equal(shellDayForWeek(rosterStage,changedDay,1).exercises[changedSlot],oldId);
assert.equal(shellDayForWeek(rosterStage,changedDay,2).exercises[changedSlot],oldId);
assert.equal(shellDayForWeek(rosterStage,changedDay,3).exercises[changedSlot],newId);
assert.equal(computeCell(rosterStage,changedDay,newId,changedSlot,3).sets,
    getNextShellCell(activeCandidate,activeCandidate.days.find(d=>d.id===changedDay.id),changedSlot,3).sets);
const restored=parseStoredData(JSON.stringify({v:STORE_VERSION,saved:[rosterStage,...built.blocks.slice(1)],cycles:[built.cycle],history:editedHistory,pinnedId:rosterStage.id}));
const coldRoster=restored.saved.find(p=>p.id===rosterStage.id);
assert.equal(shellDayForWeek(coldRoster,changedDay,1).exercises[changedSlot],oldId);
assert.equal(shellDayForWeek(coldRoster,changedDay,3).exercises[changedSlot],newId);
assert.deepEqual(restored.history,editedHistory);
assert.equal(repairShellVolume(coldRoster,EXERCISES).changed,false);
assert.equal(weekRosterEditAllowed(coldRoster,{...coldRoster,name:'Renamed'}),true);
assert.equal(weekRosterEditAllowed(coldRoster,{...coldRoster,days:activeCandidate.days}),false);
// These two application adapter checks require the app's session-tools
// module, which is intentionally outside the canonical engine export.
// The standalone runner supplies this explicit flag; full-repo contracts
// must always import the adapter and execute both assertions.
if(!process.argv.includes('--standalone-engine-export')){
    const {beginWorkoutProgramSwap,withWorkoutProgramReview}=await import('../modules/session-tools.js');
    assert.equal(beginWorkoutProgramSwap(coldRoster,restored.saved,changedDay.id,oldId,newId),null);
    assert.throws(()=>withWorkoutProgramReview(coldRoster,{programId:coldRoster.id}),/week-specific/);
    console.log('PASS application workout-edit fencing for revised roster');
}else{
    console.log('Standalone engine: application adapter assertions are covered by full-repository integration contracts.');
}
console.log('PASS started active-cycle fixed-slot roster refresh, partial-week protection, cold reload and edit/repair fencing');


// Explicitly edit only a future, unissued week of a revised active block.
// Select a safe rep/set adjustment by the same independent audit.
const {reviewWeekPrescriptionEdit}=await import('../modules/engine-api.js');
const weekEditIssuance={...editedIssuance,firstWeek:2};
const weekEditBefore=JSON.stringify(coldRoster);
let manualReview,manualInput;
outer:for(const day of coldRoster.days)for(let slot=0;slot<day.exercises.length;slot++){
    const week=3,legacyId=shellDayForWeek(coldRoster,day,week).exercises[slot],cell=getNextShellCell(coldRoster,day,slot,week);
    if(!cell||cell.role!=='hypertrophy_isolation')continue;
    const repPair=String(cell.reps).match(/\d+/g).map(Number);
    for(const sets of [cell.sets-1,cell.sets+1]){
        const edit={dayId:day.id,slot,week,legacyId,sets,reps:repPair};
        const input={source:coldRoster,history:editedHistory,issuance:weekEditIssuance,legacyExercises:EXERCISES,edit};
        try{manualReview=reviewWeekPrescriptionEdit(input);manualInput=input;break outer;}catch{}
    }
}
assert.ok(manualReview,'fixture requires an audited single-week manual target adjustment');
const manualStage=stageRemainingRefreshRevision(manualReview,manualInput),edit=manualInput.edit;
const manualKey=edit.dayId+':'+edit.slot;
assert.equal(JSON.stringify(coldRoster),weekEditBefore);
assert.equal(getNextShellCell(manualStage,manualStage.days.find(d=>d.id===edit.dayId),edit.slot,edit.week).sets,edit.sets);
assert.equal(getNextShellCell(manualStage,manualStage.days.find(d=>d.id===edit.dayId),edit.slot,edit.week).ownership.sets,'user');
for(const [key,weeks] of Object.entries(coldRoster.nextWeekPrescriptions))for(const week of Object.keys(weeks))
    if(key!==manualKey||Number(week)!==edit.week)assert.deepEqual(manualStage.nextWeekPrescriptions[key][week],weeks[week]);
const manualCold=JSON.parse(JSON.stringify(manualStage));
assert.equal(getNextShellCell(manualCold,manualCold.days.find(d=>d.id===edit.dayId),edit.slot,edit.week).ownership.sets,'user');
assert.throws(()=>reviewWeekPrescriptionEdit({...manualInput,edit:{...edit,week:1}}),/unissued/);
assert.throws(()=>reviewWeekPrescriptionEdit({...manualInput,edit:{...edit,dayId:changedDay.id,week:2}}),/unissued/);
assert.throws(()=>stageRemainingRefreshRevision(manualReview,{...manualInput,issuance:{...weekEditIssuance,inProgress:true}}),/stale/);
const followUp=reviewRemainingProgramRefresh({...rosterInput,source:manualStage,issuance:weekEditIssuance});
const followStage=stageRemainingRefreshRevision(followUp,{source:manualStage,history:editedHistory,issuance:weekEditIssuance,legacyExercises:EXERCISES});
assert.equal(getNextShellCell(followStage,followStage.days.find(d=>d.id===edit.dayId),edit.slot,edit.week).sets,edit.sets);
assert.equal(getNextShellCell(followStage,followStage.days.find(d=>d.id===edit.dayId),edit.slot,edit.week).ownership.sets,'user');
console.log('PASS audited week-specific manual target edit, issuance refusal, cold ownership and subsequent optimization protection');

const {stageWorkoutSetReview}=await import('../modules/engine-api.js');
const workoutSetHistory=editedHistory.find(h=>h.dayId===changedDay.id&&h.weekIndex===2);
assert.ok(workoutSetHistory,'revised partial-week fixture must include a completed workout');
const workoutSetOrigin=coldRoster.days.find(d=>d.id===workoutSetHistory.dayId);
let reviewedSetUpdate,reviewedSetChange;
for(let slot=0;slot<shellDayForWeek(coldRoster,workoutSetOrigin,2).exercises.length&&!reviewedSetUpdate;slot++){
    const exerciseId=shellDayForWeek(coldRoster,workoutSetOrigin,2).exercises[slot];
    const cell=getNextShellCell(coldRoster,workoutSetOrigin,slot,2);
    if(!cell||cell.role!=='hypertrophy_isolation')continue;
    for(const sets of [cell.sets+1,cell.sets-1]){
        const change={exerciseId,slot,weekIndex:2,previousSets:cell.sets,sets};
        const input={source:coldRoster,review:{...workoutSetHistory,programExerciseChanges:[change]},
            history:editedHistory,issuance:weekEditIssuance,legacyExercises:EXERCISES};
        try{reviewedSetUpdate=stageWorkoutSetReview(input);reviewedSetChange=input;break;}catch{}
    }
}
assert.ok(reviewedSetUpdate,'fixture requires a capacity-audited post-workout future set update');
assert.equal(JSON.stringify(coldRoster),weekEditBefore);
assert.equal(reviewedSetUpdate.id,coldRoster.id);
for(const [key,weeks] of Object.entries(coldRoster.nextWeekPrescriptions))for(const week of Object.keys(weeks))
    if(Number(week)<=2)assert.deepEqual(reviewedSetUpdate.nextWeekPrescriptions[key][week],weeks[week]);
assert.notDeepEqual(reviewedSetUpdate.nextWeekPrescriptions,coldRoster.nextWeekPrescriptions,'an actual future cell changes');
assert.throws(()=>stageWorkoutSetReview({...reviewedSetChange,issuance:{...weekEditIssuance,inProgress:true}}),/Finish/);
assert.throws(()=>stageWorkoutSetReview({...reviewedSetChange,review:{...reviewedSetChange.review,programExerciseChanges:[{...reviewedSetChange.review.programExerciseChanges[0],previousSets:99}]}}),/original workout prescription/);
console.log('PASS protected post-workout future set update on revised roster');


// End-to-end revision staging for a longer executable roster followed by
// contraction. Use a real generated program and independently audited
// candidate, not a stubbed audit or fabricated successful result.
const {snapshotIssuedShellRoster,weekRosterSlotCount}=await import('../modules/next-engine/shell-projection.js');
const {sessionPrescriptionRows,summarizeSession,nextWorkoutSuggestionForShell,analyzeShellHistoryForNextEngine}=await import('../modules/engine-api.js');
const resizedSource=generateNextProgramForShell({...options,config:{...config,noSupersets:true},makeId:ids('resize-source')}).program;
const resizeHistory=completedHistory(resizedSource);
let resizeInput,resizeReview,resizeDay,resizeAdded;
let lastResizeError;
resizeSearch:for(const day of resizedSource.days){
    if(['ss','pairs','rounds','slotBias','autoBias','weekOff','progStyle'].some(f=>Object.keys(resizedSource[f]??{}).some(k=>k===day.id||k.startsWith(day.id+':'))))continue;
    for(let slot=0;slot<day.exercises.length;slot++){
        const old=EX_BY_ID[day.exercises[slot]],base=getNextShellCell(resizedSource,day,slot,1);
        if(!old||base.role!=='hypertrophy_isolation'||base.tech)continue;
        for(const alt of EXERCISES.filter(e=>e.part===old.part&&e.type===old.type&&!day.exercises.includes(e.id)).slice(0,20)){
            const canonical=nextExerciseIdForShellExercise(alt);
            if(!canonical||canonical===resizedSource.overrides[day.id+':'+slot]?.nextExerciseId)continue;
            const candidate={...structuredClone(resizedSource),id:'resize-candidate'};
            const n=day.exercises.length,addedKey=day.id+':'+n;
            let valid=true;
            for(let week=1;week<=candidate.config.weeks;week++){
                const snap=captureShellVolumeSnapshot(resizedSource,week,EXERCISES,day.id);
                const rows=snap?.sessions[0]?.exercises;
                const raw=candidate.nextWeekPrescriptions[day.id+':'+slot][week];
                if(!rows||rows.length!==n||raw.sets<2){valid=false;break;}
                for(const row of rows){
                    const c=candidate.nextWeekPrescriptions[day.id+':'+row.shellSlot][week];
                    c.rosterIdentity={schemaVersion:1,legacyId:row.shellId,exerciseId:row.exerciseId};
                    if(row.shellSlot===0)c.rosterLength=n+1;
                }
                raw.sets--;
                const extra={...structuredClone(raw),sets:1,rosterIdentity:{schemaVersion:1,legacyId:alt.id,exerciseId:canonical}};
                delete extra.rosterLength;
                candidate.nextWeekPrescriptions[addedKey]={...candidate.nextWeekPrescriptions[addedKey],[week]:extra};
            }
            if(!valid)continue;
            const history=resizeHistory.filter(h=>h.weekIndex===1||h.weekIndex===2&&h.dayId===day.id);
            const issuance={issuedWeeks:[1],issuedSessions:[{weekIndex:2,dayId:day.id}],inProgress:false};
            const input={source:resizedSource,candidate,firstWeek:2,history,issuance,legacyExercises:EXERCISES};
            try{resizeReview=reviewRemainingProgramRefresh(input);resizeInput=input;resizeDay=day;resizeAdded=alt.id;break resizeSearch;}
            catch(e){lastResizeError=e.message;}
        }
    }
}
assert.ok(resizeReview,'Requires an audited variable-length candidate: '+lastResizeError);
const resizeBefore=JSON.stringify(resizeInput);
const expanded=stageRemainingRefreshRevision(resizeReview,resizeInput);
assert.equal(JSON.stringify(resizeInput),resizeBefore);
assert.deepEqual(expanded.days,resizedSource.days);
assert.deepEqual(expanded.nextEngine,resizedSource.nextEngine);
const oldLength=resizeDay.exercises.length;
for(const week of [1,2]){
    assert.equal(shellDayForWeek(expanded,resizeDay,week).exercises.length,oldLength);
    for(let slot=0;slot<oldLength;slot++)assert.deepEqual(expanded.nextWeekPrescriptions[resizeDay.id+':'+slot][week],resizedSource.nextWeekPrescriptions[resizeDay.id+':'+slot][week]);
}
const coldExpanded=JSON.parse(JSON.stringify(expanded));
assert.equal(weekRosterSlotCount(coldExpanded,resizeDay,3),oldLength+1);
assert.equal(shellDayForWeek(coldExpanded,resizeDay,3).exercises.at(-1),resizeAdded);
assert.equal(sessionPrescriptionRows(coldExpanded,resizeDay,3).at(-1).id,resizeAdded);
assert.equal(summarizeSession(coldExpanded,resizeDay,3).exCount,oldLength+1);
const projectedExpanded=shellDayForWeek(coldExpanded,resizeDay,3);
assert.deepEqual(shellDayForWeek(coldExpanded,projectedExpanded,1).exercises,resizeDay.exercises);
assert.equal(sessionPrescriptionRows(coldExpanded,projectedExpanded,1).length,oldLength);
const duplicateRoster=structuredClone(coldExpanded);
const duplicateKey=resizeDay.id+':'+oldLength;
duplicateRoster.nextWeekPrescriptions[duplicateKey][3].rosterIdentity=structuredClone(duplicateRoster.nextWeekPrescriptions[resizeDay.id+':0'][3].rosterIdentity);
assert.equal(weekRosterSlotCount(duplicateRoster,resizeDay,3),null);
assert.equal(snapshotIssuedShellRoster(duplicateRoster,resizeDay,3,EX_BY_ID),undefined);

const expandedReceipt=snapshotIssuedShellRoster(coldExpanded,resizeDay,3,EX_BY_ID);
assert.equal(expandedReceipt.slots.length,oldLength+1);
assert.equal(expandedReceipt.slots.at(-1).legacyId,resizeAdded);
// A real saved workout of the expanded session must remain replayable
// after contraction; the later plan cannot borrow or erase that exposure.
const extendedHistory=resizeHistory.filter(h=>h.weekIndex<=2);
const perf=Object.fromEntries(expandedReceipt.slots.map(row=>{
    const target=row.prescription, reps=Math.max(...String(target.reps).match(/\d+/g).map(Number));
    return [row.legacyId,{weight:100,reps,prescription:target,sets:Array.from({length:target.sets},()=>({w:100,r:reps,rir:3,rirReported:true,done:true}))}];
}));
const entry={id:'expanded-workout',programId:coldExpanded.id,dayId:resizeDay.id,weekIndex:3,date:Date.now()-86400000,unit:'lb',perf,issuedRoster:expandedReceipt};
extendedHistory.push(entry);
const contraction={source:coldExpanded,candidate:{...structuredClone(resizedSource),id:'contract-candidate'},firstWeek:4,history:extendedHistory,
    issuance:{issuedWeeks:[1,2,3],issuedSessions:[],inProgress:false},legacyExercises:EXERCISES};
// Protect an explicit manual target on the appended row. A later
// optimization cannot erase its identity merely to recover the old length.
const addedCell=getNextShellCell(coldExpanded,resizeDay,oldLength,4);
const bounds=String(addedCell.reps).match(/\d+/g).map(Number);
const [lo,hi=lo]=bounds;
let appendedManual;
const manualIssuance={...contraction.issuance,firstWeek:4};
const manualBase={source:coldExpanded,history:extendedHistory,issuance:manualIssuance,legacyExercises:EXERCISES};
for(const reps of [[lo,Math.max(lo,hi-1)],[lo+1,Math.max(lo+1,hi)],[lo,hi+1]]){
    const edit={dayId:resizeDay.id,slot:oldLength,week:4,legacyId:resizeAdded,sets:addedCell.sets,reps};
    try{const review=reviewWeekPrescriptionEdit({...manualBase,edit});appendedManual=stageRemainingRefreshRevision(review,manualBase);break;}catch{}
}
assert.ok(appendedManual,'A resized appended exercise must support a valid manual target edit');
assert.equal(getNextShellCell(appendedManual,resizeDay,oldLength,4).ownership.reps,'user');
assert.throws(()=>reviewRemainingProgramRefresh({...contraction,source:appendedManual}),/removes a manually customized exercise/);
assert.equal(shellDayForWeek(appendedManual,resizeDay,4).exercises.at(-1),resizeAdded);
const contracted=stageRemainingRefreshRevision(reviewRemainingProgramRefresh(contraction),contraction);
assert.equal(weekRosterSlotCount(contracted,resizeDay,4),oldLength);
assert.equal(getNextShellCell(contracted,resizeDay,oldLength,4),null);
assert.equal(shellDayForWeek(contracted,resizeDay,3).exercises.at(-1),resizeAdded);
assert.deepEqual(snapshotIssuedShellRoster(contracted,resizeDay,3,EX_BY_ID),expandedReceipt);
assert.equal(snapshotIssuedShellRoster(contracted,resizeDay,4,EX_BY_ID).slots.length,oldLength);
const replay=analyzeShellHistoryForNextEngine(contracted,[entry],EXERCISES);
assert.equal(replay.workouts.length,1);
assert.ok(replay.workouts[0].performedSets.some(r=>r.exerciseId===expandedReceipt.slots.at(-1).prescription.exerciseId));
assert.equal(nextWorkoutSuggestionForShell(contracted,[entry],EXERCISES,resizeDay,oldLength,3,'lb')?.last,entry.perf[resizeAdded]);
console.log('PASS audited variable-length application, partial-week preservation, cold expansion, contraction and historical receipt/load replay');

// Linked older authored blocks can be reused without silently changing the
// original owner, issued schedule, manual prescriptions or historical facts.
{
    const linked={...structuredClone(customSource),cycleId:'legacy-owner',cycleIndex:0};
    const owner={id:'legacy-owner',activeBlock:0,blockIds:[linked.id],done:false};
    const context={...customContext,saved:[linked],cycles:[owner]};
    assert.equal(legacyOptimizationCopyBlockReason(linked,context),'');
    const before=JSON.stringify({linked,owner,history:context.history});
    const reviewed=reviewLegacyOptimizationCopy(linked,{...structuredClone(customCandidate),id:'linked-custom-copy'},context);
    assert.equal(reviewed.candidate.cycleId,undefined);
    assert.equal(reviewed.candidate.cycleIndex,undefined);
    assert.equal(reviewed.candidate.optimizedCopyOf.sourceId,linked.id);
    assert.equal(reviewed.ownerEvidence,JSON.stringify(owner));
    assert.deepEqual(reviewed.candidate.days.map(d=>d.exercises),linked.days.map(d=>d.exercises));
    assert.equal(JSON.stringify({linked,owner,history:context.history}),before);
    assert.match(legacyOptimizationCopyBlockReason(linked,{...context,cycles:[]}),/cycle and block identity/);
    assert.match(legacyOptimizationCopyBlockReason({...linked,cycleIndex:1},context),/cycle and block identity/);
    const {reviewAuthoredOptimizationContinuation}=await import('../modules/program-review.js');
    assert.throws(()=>reviewAuthoredOptimizationContinuation(linked,customCandidate,context),/linked block is protected/);
    console.log('PASS legacy linked authored block reviewed as independent protected copy');
}

// Older standalone Endless plans may be reused as independently identified
// continuous copies. Never reinterpret repeated week numbers as finite issued
// weeks or transfer completed workouts into a new progression record.
{
    const legacy={id:'legacy-endless-copy-source',name:'Earlier continuous plan',engineV:33,config:structuredClone(endlessSource.config),weeks:endlessSource.weeks,days:structuredClone(endlessSource.days),schedule:structuredClone(endlessSource.schedule)};
    const history=waveHistory.map(h=>({...h,programId:legacy.id}));
    const context={...archiveContext,saved:[legacy],history};
    const generated=generateNextProgramForShell({...options,config:legacy.config,seed:endlessSource.seed,makeId:ids('legacy-endless-copy')}).program;
    const before=JSON.stringify(context);
    assert.equal(legacyOptimizationCopyBlockReason(legacy,context),'');
    assert.equal(legacyOptimizationCopyBlockReason(legacy,{...context,history:[]}), '');
    const review=reviewLegacyOptimizationCopy(legacy,generated,context);
    assert.notEqual(review.candidate.id,legacy.id);
    assert.equal(review.candidate.config.endless,true);
    assert.equal(review.candidate.config.deload,true);
    assert.equal(review.candidate.optimizedCopyOf.sourceId,legacy.id);
    assert.equal(JSON.stringify(context),before);
    assert.match(legacyOptimizationCopyBlockReason({...legacy,config:{...legacy.config,deload:false}},context),/recovery rotation/);
    assert.match(legacyOptimizationCopyBlockReason({...legacy,cycleId:'other'},context),/standalone/);
    assert.match(legacyOptimizationCopyBlockReason(legacy,{...context,saved:[legacy,review.candidate]}),/already exists/);
    const {reviewAuthoredOptimizationContinuation}=await import('../modules/program-review.js');
    assert.throws(()=>reviewAuthoredOptimizationContinuation(legacy,generated,context),/continuous waves remain/);
    assert.throws(()=>reviewLegacyOptimizationCopy(legacy,{...generated,config:{...generated.config,endless:false}},context),/saved settings/);
}
// Notes on an exact authored day survive review; changes in the identity of
// a noted day must refuse rather than silently attaching notes elsewhere.
{
    const noted=structuredClone(customSource);
    noted.days[0].note='Use the original bench setup.';
    const context={...customContext,saved:[noted]};
    assert.equal(legacyOptimizationCopyBlockReason(noted,context),'');
    const review=reviewLegacyOptimizationCopy(noted,customCandidate,context);
    assert.equal(review.candidate.days[0].note,noted.days[0].note);
    const changed=structuredClone(customCandidate);changed.days[0].label='Different training day';
    assert.throws(()=>reviewLegacyOptimizationCopy(noted,changed,context),/saved day note/);
    assert.ok(legacyOptimizationCopyBlockReason({...noted,days:noted.days.map((d,i)=>i?d:{...d,note:{unknown:true}})},context));
}
console.log('PASS independent legacy Endless copies, recovery and immutable wave protection, exact authored day note retention');

// Legacy continuous migration uses the same chronological wave boundary as
// current-engine refresh. Preserve old receipts and physical evidence, and
// fence undo against any later occurrence even when week numbers repeat.
{
    const waveBase=generateNextProgramForShell({...options,config:{...endlessConfig,noSupersets:true},makeId:ids('legacy-wave-base')}).program;
    const waveRows=completedHistory({...waveBase,config:{...waveBase.config,weeks:6}}).map(h=>({...h,issuedRoster:waveRoster(waveBase,waveBase.days.find(d=>d.id===h.dayId),h.weekIndex,waveCatalog)}));
    const legacy={id:'legacy-wave-in-place',name:'Receipt backed Endless',engineV:33,config:structuredClone(waveBase.config),weeks:waveBase.weeks,days:structuredClone(waveBase.days),schedule:structuredClone(waveBase.schedule)};
    const history=waveRows.map(h=>({...structuredClone(h),programId:legacy.id,issuedRoster:{...structuredClone(h.issuedRoster),programId:legacy.id}}));
    const context={...archiveContext,saved:[legacy],history};
    const generated={...structuredClone(waveBase),id:'legacy-wave-new-candidate'};
    const before=JSON.stringify(context);
    const {reviewAuthoredOptimizationContinuation}=await import('../modules/program-review.js');
    const {nextSessionCursor}=await import('../modules/training-domain/programs.js');
    const result=reviewAuthoredOptimizationContinuation(legacy,generated,context);
    const staged=JSON.parse(JSON.stringify(result.candidate));
    assert.equal(result.inPlace,true);
    assert.equal(staged.id,legacy.id);
    assert.equal(staged.engineSource,'pursuit-next');
    assert.deepEqual(staged.days,legacy.days);
    assert.deepEqual(nextSessionCursor(staged,history),nextSessionCursor(legacy,history));
    assert.equal(JSON.stringify(context),before);
    assert.deepEqual(staged.layoutHistory[0].refreshBoundary.waveHistoryKeys,endlessWaveBoundary(legacy,history).historyKeys);
    assert.equal(refreshUndoAllowed(staged,staged.layoutHistory[0].refreshBoundary,history,false),true);
    assert.equal(refreshUndoAllowed(staged,staged.layoutHistory[0].refreshBoundary,[...history,{...history[0],id:'later-wave'}],false),false);
    const originalReplay=waveApi.analyzeShellHistoryForNextEngine({...waveBase,id:legacy.id},history,EXERCISES);
    assert.equal(originalReplay.workouts.length,history.length);
    assert.deepEqual(waveApi.analyzeShellHistoryForNextEngine(staged,history,EXERCISES).workouts,originalReplay.workouts);
    assert.throws(()=>reviewAuthoredOptimizationContinuation(legacy,generated,{...context,history:history.slice(0,-1)}),/complete recovery rotation/);
    const invalid=structuredClone(history);invalid[0].issuedRoster.slots.pop();
    assert.throws(()=>reviewAuthoredOptimizationContinuation(legacy,generated,{...context,history:invalid}),/complete issued workout roster/);
    const altered=structuredClone(generated);altered.nextWeekPrescriptions[legacy.days[0].id+':0'][6].rest+=10;
    assert.throws(()=>reviewAuthoredOptimizationContinuation(legacy,altered,context),/verified recovery prescription/);
    console.log('PASS legacy chronological in-place wave migration, exact receipts, replay, recovery and undo fencing');
}

// Upgrade discovery is version-aware and does not claim migration eligibility.
{
    const {programmingUpgradeAvailable}=await import('../modules/program-review.js');
    const {ENGINE_VERSION}=await import('../modules/next-engine/config.js');
    const source={id:'engine-upgrade-hint',engineSource:'pursuit-next',engineSourceVersion:'0.65.9'};
    assert.equal(programmingUpgradeAvailable(source),true);
    assert.equal(programmingUpgradeAvailable({...source,engineSourceVersion:ENGINE_VERSION}),false);
    assert.equal(programmingUpgradeAvailable({...source,programmingRefresh:{targetVersion:ENGINE_VERSION}}),false);
    assert.equal(programmingUpgradeAvailable({...source,engineSourceVersion:'999.0.0'}),false);
    assert.equal(programmingUpgradeAvailable({...source,engineSourceVersion:'unknown'}),false);
    assert.equal(programmingUpgradeAvailable({...source,quick:true}),false);
    const legacy={id:'legacy-hint',engineV:32};
    assert.equal(programmingUpgradeAvailable(legacy),true);
    assert.equal(programmingUpgradeAvailable(legacy,[{optimizedCopyOf:{sourceId:legacy.id}}]),false);
    assert.equal(programmingUpgradeAvailable(null),false);
    const {programmingReviewAvailable,cycleProgrammingReviewAvailable}=await import('../modules/program-review.js');
    assert.equal(original.engineSourceVersion,ENGINE_VERSION);
    assert.equal(original.programmingRefresh,undefined);
    assert.equal(programmingReviewAvailable(original),false,'New standalone uses current programming without a refresh receipt');
    assert.ok(built.blocks.every(p=>p.engineSourceVersion===ENGINE_VERSION&&!programmingReviewAvailable(p,built.blocks)),
        'Fresh generated cycle blocks must all be current');
    assert.equal(cycleProgrammingReviewAvailable(built.cycle,built.blocks),false);
    const applied={...source,programmingRefresh:{targetVersion:ENGINE_VERSION}};
    assert.equal(programmingReviewAvailable(applied),false);
    assert.equal(programmingReviewAvailable(source),true);
    assert.equal(programmingReviewAvailable({...source,engineSourceVersion:ENGINE_VERSION}),false);
    assert.equal(programmingReviewAvailable({...source,engineSourceVersion:'unknown'}),true);
    assert.equal(programmingReviewAvailable(legacy,[{optimizedCopyOf:{sourceId:legacy.id}}]),false);
    const cycle={blockIds:['past','current','future'],activeBlock:1};
    const rows=[{...source,id:'past'},{...applied,id:'current'},{...applied,id:'future'}];
    assert.equal(cycleProgrammingReviewAvailable(cycle,rows),false,'historical blocks must not keep the upgrade prompt alive');
    assert.equal(cycleProgrammingReviewAvailable(cycle,rows.map(p=>p.id==='future'?{...source,id:p.id}:p)),true);

    console.log('PASS programming upgrade discovery, numeric version ordering, applied version, legacy copy and freestyle fences');
}

// Independently exercised migrated-history contract. The fixture is entirely
// synthetic; no real backup data, personal history or load is committed.
{
    const {legacyMeasuredHistoryBoundary,isLegacyMeasuredHistory}=await import('../modules/next-engine/history-contract.js');
    const {nextWorkoutSuggestionForShell,analyzeShellHistoryForNextEngine}=await import('../modules/next-engine/workout-history-adapter.js');
    const source={...structuredClone(customSource),id:'legacy-measured-synthetic'};
    const migrated={...structuredClone(customCandidate),id:source.id};
    const day=migrated.days.find(d=>d.exercises.some(id=>{
        const ex=EXERCISES.find(e=>e.id===id);
        return ex?.equip.some(e=>['barbell','dumbbell','ezbar','trapbar','kettlebell'].includes(e))&&
            !ex.equip.some(e=>['smith','cable','machine','band','bands'].includes(e));
    }));
    assert.ok(day);
    const slot=day.exercises.findIndex(id=>{
        const ex=EXERCISES.find(e=>e.id===id);
        return ex?.equip.some(e=>['barbell','dumbbell','ezbar','trapbar','kettlebell'].includes(e))&&
            !ex.equip.some(e=>['smith','cable','machine','band','bands'].includes(e));
    });
    const id=day.exercises[slot];
    const history=[{id:'older-observation',programId:source.id,dayId:day.id,dayLabel:day.label,
        weekIndex:1,date:1700000000000,unit:'lb',perf:{[id]:{prescription:{schemaVersion:1,custom:true,exerciseId:id},
            sets:[{w:100,r:10,rir:2,rirReported:true},{w:100,r:10,rir:2,rirReported:true}]}}}];
    const before=JSON.stringify(history);
    const boundary=legacyMeasuredHistoryBoundary(source,history,{weekIndex:1});
    assert.ok(boundary);
    migrated.nextEngine.legacyMeasuredHistory=boundary;
    const cold=JSON.parse(JSON.stringify(migrated));
    assert.equal(isLegacyMeasuredHistory(cold,history[0]),true);
    assert.equal(analyzeShellHistoryForNextEngine(cold,history,EXERCISES).workouts.length,0);
    const read=h=>nextWorkoutSuggestionForShell(cold,h,EXERCISES,day,slot,1,'lb');
    const suggestion=read(history);
    assert.equal(suggestion.reasonCode,'legacy_measured_reference');
    assert.equal(suggestion.weight,100);
    assert.equal(suggestion.dir,'hold');
    assert.equal(suggestion.referenceOnly,true);
    const edited=structuredClone(history);edited[0].perf[id].sets.forEach(set=>set.w=105);
    assert.equal(read(edited).weight,105);
    edited[0].perf[id].sets[1].w=110;
    assert.equal(read(edited).weight,null);
    const wrong=structuredClone(history);wrong[0].perf[id].sets.forEach(set=>set.machineInstanceId='unverified-other-machine');
    assert.equal(read(wrong).weight,null);
    assert.equal(JSON.stringify(history),before);
    assert.equal(legacyMeasuredHistoryBoundary(source,[...history,{...history[0],id:'duplicate-day'}],{weekIndex:1}),null);
    assert.equal(legacyMeasuredHistoryBoundary(source,history,{weekIndex:2}),null);
    console.log('PASS durable measured-only migration fence, cold same-day load reference, correction, mixed/machine refusal and no fabricated progression');
}

// Compatible active linked custom fixture: actual generated roster, older
// measured history and a stale saved day count. It retains source identity
// and cycle owner while repairing only the remaining programming.
{
    const {reviewLinkedLegacyOptimization,linkedLegacyOptimization,stageLinkedCycleRevisionRestore}=await import('../modules/program-review.js');
    const {nextSessionCursor}=await import('../modules/training-domain/programs.js');
    const source={...structuredClone(customSource),id:'linked-migration-fixture',cycleId:'linked-migration-owner',cycleIndex:0};
    source.config.days=1;
    source.progStyle={};source.progStyleLifter={};
    const phase=customCandidate.nextEngine.program.phase;
    const owner={id:source.cycleId,engineSource:'pursuit-next',activeBlock:0,done:false,
        blockIds:[source.id,'next-forecast'],blockMeta:[{id:source.id,phase,weeks:6,preview:false,legacyCurrent:true},
            {id:'next-forecast',phase:'strength_accumulation',weeks:4,preview:true}],
        nextEngineCycle:{legacyFirstBlock:true,legacyFirstBlockId:source.id,plannedBlocks:[{phase,weeks:6},{phase:'strength_accumulation',weeks:4}]}};
    // The fixture is derived from a known generated roster. Retain the
    // actual canonical slot metadata from that synthetic producer, not a
    // reverse-name guess that might identify a different muscle function.
    for(const day of source.days)for(let slot=0;slot<day.exercises.length;slot++){
        const key=day.id+':'+slot,meta=customCandidate.overrides[key];
        source.overrides[key]={...source.overrides[key],legacyExerciseId:meta.legacyExerciseId,nextExerciseId:meta.nextExerciseId};
    }
    const history=customHistory.slice(0,1).map(row=>({...structuredClone(row),programId:source.id}));
    for(const row of history){delete row.issuedRoster;for(const [id,perf] of Object.entries(row.perf??{})){
        delete perf.prescription;}}
    const ctx={...customContext,saved:[source],cycles:[owner],history};
    const before=JSON.stringify(ctx);
    assert.equal(linkedLegacyOptimization(source,ctx),true);
    assert.equal(legacyOptimizationCopyBlockReason(source,ctx),'');
    const candidate={...structuredClone(customCandidate),id:'linked-reviewed-new',config:{...source.config,days:source.days.length}};
    const review=reviewLinkedLegacyOptimization(source,candidate,ctx);
    assert.equal(review.inPlace,true);assert.equal(review.candidate.id,source.id);
    assert.equal(review.candidate.cycleId,owner.id);assert.equal(review.candidate.cycleIndex,0);
    assert.equal(review.cycleCandidate.blockMeta[0].weeks,source.weeks);
    assert.deepEqual(review.cycleCandidate.blockMeta[1],owner.blockMeta[1]);
    assert.deepEqual(nextSessionCursor(review.candidate,history),nextSessionCursor(source,history));
    assert.equal(review.candidate.nextEngine.legacyMeasuredHistory.occurrences.length,1);
    assert.equal(JSON.stringify(ctx),before);
    assert.equal(review.candidate.layoutHistory[0].program.engineV,source.engineV);
    assert.throws(()=>reviewLinkedLegacyOptimization(source,candidate,{...ctx,inProgress:true}));
    const revision=review.candidate.layoutHistory[0];
    assert.deepEqual(revision.cycleRevision.before,owner);
    assert.deepEqual(revision.cycleRevision.after,review.cycleCandidate);
    const other={id:'unrelated-owner'};
    const undo=stageLinkedCycleRevisionRestore(review.candidate,[revision],[review.cycleCandidate,other]);
    assert.deepEqual(undo.cycles,[owner,other]);
    assert.deepEqual(stageLinkedCycleRevisionRestore(source,[{cycleRevision:undo.redo}],undo.cycles).cycles,[review.cycleCandidate,other]);
    assert.throws(()=>stageLinkedCycleRevisionRestore(review.candidate,[revision],[{...review.cycleCandidate,name:'edited after review'}]),/changed/);
    assert.throws(()=>stageLinkedCycleRevisionRestore(review.candidate,[revision],[{...review.cycleCandidate,activeBlock:1}]),/changed or advanced/);
    assert.equal(refreshUndoAllowed(review.candidate,revision.refreshBoundary,history,false),true);
    assert.equal(refreshUndoAllowed(review.candidate,revision.refreshBoundary,[...history,{programId:source.id,weekIndex:1,dayId:source.days[1].id}],false),false);
    const wrongIdentity=structuredClone(source),firstKey=source.days[0].id+':0';
    wrongIdentity.overrides[firstKey].nextExerciseId='nonexistent-movement';
    assert.match(legacyOptimizationCopyBlockReason(wrongIdentity,{...ctx,saved:[wrongIdentity]}),/unverified current-engine exercise identity/);
    const missingManual=structuredClone(source);
    delete missingManual.overrides[firstKey].rest;
    missingManual.overrides[firstKey].prescriptionOwners={rest:'user'};
    assert.match(legacyOptimizationCopyBlockReason(missingManual,{...ctx,saved:[missingManual]}),/manually owned target has no explicit saved value/);
    console.log('PASS compatible linked legacy migration review, same owner/calendar, actual remaining audit, measured history fence and atomic owner undo/redo');
}


// Full synthetic reproduction of the reported mixed-epoch shape: actual
// five-day topology, stale 1-day/6-week metadata, 41 old measurements, a
// partial ninth week, explicit manual vs engine ownership, and later slots.
{
    const {legacyCustomCycleFixture}=await import('./legacy-custom-cycle-fixture.mjs');
    const {reviewLinkedLegacyOptimization,stageLinkedCycleRevisionRestore}=await import('../modules/program-review.js');
    const {computeCell,nextSessionCursor}=await import('../modules/engine-api.js');
    const {source,owner,future,history,candidate,manual,automatic}=legacyCustomCycleFixture();
    const ctx={saved:[source,...future],cycles:[owner],history,drafts:{},inProgress:false};
    const frozen=JSON.stringify(ctx);
    assert.equal(legacyOptimizationCopyBlockReason(source,ctx),'');
    const reviewed=reviewLinkedLegacyOptimization(source,candidate,ctx),migrated=JSON.parse(JSON.stringify(reviewed.candidate));
    assert.equal(migrated.config.days,5);assert.equal(migrated.config.split,'ulppl');
    assert.equal(migrated.config.weeks,10);assert.equal(reviewed.cycleCandidate.blockMeta[0].weeks,10);
    assert.equal(reviewed.cycleCandidate.nextEngineCycle.plannedBlocks[0].weeks,10);
    assert.deepEqual(migrated.days,source.days);assert.deepEqual(migrated.schedule,source.schedule);
    assert.deepEqual(migrated.exLoadInc,source.exLoadInc);
    assert.equal(migrated.nextEngine.legacyMeasuredHistory.occurrences.length,41);
    assert.deepEqual(nextSessionCursor(migrated,history),nextSessionCursor(source,history));
    const get=(p,key,w)=>{const [id,slot]=key.split(':');const day=p.days.find(d=>d.id===id);return computeCell(p,day,day.exercises[Number(slot)],Number(slot),w);};
    for(const week of [1,8,9,10]){
        assert.equal(get(migrated,manual.key,week).sets,get(source,manual.key,week).sets);
        assert.equal(get(migrated,manual.key,week).ownership.sets,'user');
        assert.equal(get(migrated,manual.key,week).ownership.rest,'user');
        assert.equal(get(migrated,automatic.key,week).ownership.sets,'engine');
    }
    assert.deepEqual(reviewed.cycleCandidate.blockMeta.slice(1),owner.blockMeta.slice(1));
    assert.deepEqual(stageLinkedCycleRevisionRestore(migrated,migrated.layoutHistory,[reviewed.cycleCandidate]).cycles,[owner]);
    assert.equal(JSON.stringify(ctx),frozen);
    console.log('PASS synthetic 10-week five-day linked legacy cycle, 41 measured occurrences, ownership, duration repair and protected cycle undo');
}

// The previous clean synthetic fixture could never reproduce the actual
// locked-layout refusal. This intentionally malformed legacy layout must
// preserve completed week-nine Upper and actually repair future sessions.
{
    const {defectiveLegacyCycleFixture}=await import('./legacy-custom-cycle-fixture.mjs');
    const {reviewLinkedLegacyOptimization}=await import('../modules/program-review.js');
    const {shellDayForWeek}=await import('../modules/next-engine/shell-projection.js');
    const {computeCell,captureShellVolumeSnapshot}=await import('../modules/engine-api.js');
    const {source,owner,future,history,candidate}=defectiveLegacyCycleFixture();
    const context={saved:[source,...future],cycles:[owner],history,drafts:{},inProgress:false};
    const frozen=JSON.stringify(context);
    assert.equal(legacyOptimizationCopyBlockReason(source,context),'');
    // A previous detached copy is not a migration of the current cycle.
    const priorCopy={...candidate,id:'prior-detached-copy',optimizedCopyOf:{sourceId:source.id}};
    const copiedContext={...context,saved:[...context.saved,priorCopy]};
    const {programmingUpgradeAvailable,cycleProgrammingReviewAvailable}=await import('../modules/program-review.js');
    assert.equal(programmingUpgradeAvailable(source,copiedContext.saved),true);
    assert.equal(cycleProgrammingReviewAvailable(owner,copiedContext.saved),true);
    assert.equal(legacyOptimizationCopyBlockReason(source,copiedContext),'');
    const review=reviewLinkedLegacyOptimization(source,candidate,context),migrated=review.candidate;
    const upper=source.days[0],pull=source.days[3];
    assert.equal(migrated.id,source.id);
    assert.deepEqual(shellDayForWeek(migrated,upper,9).exercises,upper.exercises);
    for(let slot=0;slot<upper.exercises.length;slot++){
        const old=computeCell(source,upper,upper.exercises[slot],slot,9);
        const next=getNextShellCell(migrated,upper,slot,9);
        assert.equal(next.sets,old.sets);
        assert.deepEqual(next.tech??null,old.tech??null);
    }
    const pull9=shellDayForWeek(migrated,pull,9);
    assert.ok(pull9.exercises.includes('reverse-curl'));
    assert.ok(pull9.exercises.includes('hammer')&&pull9.exercises.at(-1)==='reverse-curl','Keep the authored neutral/pronated finisher');
    const reverse=getNextShellCell(migrated,pull,pull9.exercises.indexOf('reverse-curl'),9);
    assert.equal(reverse.ownership.sets,'user');assert.equal(reverse.sets,3);
    const upper10=shellDayForWeek(migrated,upper,10);
    assert.ok(upper10.exercises.indexOf('chest-row')<upper10.exercises.indexOf('inc-curl'));
    assert.equal(upper10.exercises.filter(id=>['cable-lat-raise','seated-db-lat-raise'].includes(id)).length,1);
    assert.deepEqual(shellDayForWeek(migrated,upper,11).exercises,upper.exercises);
    assert.ok([9,10].every(w=>captureShellVolumeSnapshot(migrated,w,EXERCISES).missing===false));
    assert.equal(migrated.nextEngine.legacyMeasuredHistory.occurrences.length,41);
    assert.deepEqual(migrated.exLoadInc,source.exLoadInc);
    assert.equal(JSON.stringify(context),frozen);
    assert.ok(review.changes.config.some(r=>r.label.includes('Week 9')));
    const {reviewContinuationChanges}=await import('../modules/program-review.js');
    const presentation=reviewContinuationChanges(review);
    assert.equal(presentation.firstWeek,9);
    assert.equal(presentation.lastWeek,10);
    assert.equal(presentation.historicalOccurrences,41);
    assert.ok(!presentation.weeks.find(w=>w.week===9)?.days.some(d=>d.id===upper.id),'Completed Upper is excluded from remaining changes');
    const pullReview=presentation.weeks.find(w=>w.week===9).days.find(d=>d.id===pull.id);
    assert.ok(!pullReview.rows.some(row=>row.before?.id==='hammer'&&row.after===null),'Intentional Hammer Curl is retained');
    assert.deepEqual(presentation.retainedFinishers.find(x=>x.day==='Pull')?.weeks,[9,10]);
    const {authoredCurlFinisher,redundantExercisePairs}=await import('../modules/next-engine/exercise-economy.js');
    const {EXERCISE_MAP}=await import('../modules/next-engine/exercise-db.js');
    const pair=[{exerciseId:'hammer',role:'hypertrophy_isolation'},{exerciseId:'reverse-curl',role:'hypertrophy_isolation'}];
    assert.ok(authoredCurlFinisher(pair,EXERCISE_MAP));
    assert.equal(redundantExercisePairs(pair,EXERCISE_MAP,()=> 'normal').length,1,'Generic generation still consolidates');
    assert.equal(authoredCurlFinisher([...pair].reverse(),EXERCISE_MAP),null);
    assert.equal(authoredCurlFinisher([pair[0],{exerciseId:'cross-hammer',role:'hypertrophy_isolation'},pair[1]],EXERCISE_MAP),null);
    const keep=id=>JSON.stringify([upper.id,id]);
    const kept=reviewLinkedLegacyOptimization(source,candidate,{...context,retainedExerciseKeys:[keep('seated-db-lat-raise')]});
    const keptUpper=shellDayForWeek(kept.candidate,upper,10);
    assert.ok(keptUpper.exercises.includes('seated-db-lat-raise')&&!keptUpper.exercises.includes('cable-lat-raise'),'Selected accessory stays; alternative consolidates');
    assert.deepEqual(kept.retainedExerciseKeys,[keep('seated-db-lat-raise')]);
    assert.throws(()=>reviewLinkedLegacyOptimization(source,candidate,{...context,retainedExerciseKeys:[keep('cable-lat-raise'),keep('seated-db-lat-raise')]}),/programming adjustment|cannot|could not/i);
    assert.throws(()=>reviewLinkedLegacyOptimization(source,candidate,{...context,retainedExerciseKeys:[keep('unknown')]}),/no longer belongs/);
    assert.equal(JSON.stringify(context),frozen,'Retention review does not mutate source');
    for(const week of presentation.weeks)for(const day of week.days)for(const row of day.rows)
        assert.ok(!row.before||!row.after||row.before.id===row.after.id,'Every paired prescription has the same exercise identity');

    console.log('PASS actual defective legacy roster: historical quality findings remain historical; future redundancy, order, manual targets and recovery preserved');
}

// Fresh migrated custom cycles must exercise the real migration and
// canonical successor generators, not detach an older historical week.
{
    const {legacyCustomCycleFixture,defectiveLegacyCycleFixture}=await import('./legacy-custom-cycle-fixture.mjs');
    const {reviewLinkedLegacyOptimization,generateFreshCycleRestartCandidate,reviewFreshCycleRestart,stageFreshCycleRestart,reviewFreshCycleRestartSource}=await import('../modules/program-review.js');
    const {convertProgramToNextCycleForShell}=await import('../modules/next-engine/cycle-runtime-adapter.js');
    const {shellDayForWeek}=await import('../modules/next-engine/shell-projection.js');
    for(const [name,fixture] of [['mixed',legacyCustomCycleFixture],['defective',defectiveLegacyCycleFixture]]){
        const {source,owner,future,history,candidate}=fixture();
        const ctx={saved:[source,...future],cycles:[owner],history,drafts:{},inProgress:false};
        const migration=reviewLinkedLegacyOptimization(source,candidate,ctx);
        const migrated=migration.candidate,cycle=migration.cycleCandidate;
        const copyContext={...ctx,saved:[migrated,...future],cycles:[cycle]};
        const before=JSON.stringify(copyContext);
        assert.equal(reviewFreshCycleRestartSource(cycle,copyContext,EXERCISES).migratedEntry,true);
        const retained=name==='defective'?{[source.id]:[JSON.stringify([source.days[0].id,'seated-db-lat-raise'])]}:{};
        const runGeneration=async(op,input)=>{
            if(op==='program')return generateNextProgramForShell(input);
            if(op==='convert_cycle')return convertProgramToNextCycleForShell(input);
            throw new Error('Unexpected fresh migration generation operation: '+op);
        };
        let built;
        try {
            built=await generateFreshCycleRestartCandidate(cycle,copyContext,EXERCISES,retained,runGeneration,[],ids('migrated-restart-'+name));
        } catch(error) {
            // Synthetic fixture only: print complete structured evidence rather
            // than Node's depth-limited nested error inspection.
            console.error('MIGRATED_STRENGTH_RESTART_FAILURE '+JSON.stringify({fixture:name,code:error.code,message:error.message,detail:error.recovery??null}));
            throw error;
        }
        const review=reviewFreshCycleRestart(cycle,built,copyContext,EXERCISES,retained);
        const staged=stageFreshCycleRestart(review,cycle,copyContext,EXERCISES,retained);
        assert.equal(staged.cycle.activeBlock,0);
        assert.equal(staged.cycle.startedAt,null);
        assert.equal(staged.cycle.optimizedCopyOf.sourceId,cycle.id);
        assert.deepEqual(staged.cycle.blockMeta.map(x=>[x.phase,x.weeks]),cycle.blockMeta.map(x=>[x.phase,x.weeks]));
        assert.equal(staged.blocks[0].config.weeks,10);
        assert.ok(staged.blocks.every((p,i)=>p.id!==cycle.blockIds[i]&&p.cycleId===staged.cycle.id&&p.optimizedCopyOf.sourceId===cycle.blockIds[i]));
        assert.ok(staged.blocks.every(p=>!p.nextEngine.legacyMeasuredHistory&&!p.layoutHistory));
        assert.ok(review.reviews[0].loadReferences.length>0);
        assert.equal(JSON.stringify(copyContext),before);
        assert.throws(()=>stageFreshCycleRestart(review,cycle,{...copyContext,history:history.slice(1)},EXERCISES,retained));
        assert.throws(()=>reviewFreshCycleRestartSource(cycle,{...copyContext,saved:[{...migrated,layoutHistory:[]},...future]},EXERCISES),/migration revision/);
        if(name==='defective'){
            const entry=staged.blocks[0];
            for(let w=1;w<=10;w++){
                const upper=shellDayForWeek(entry,entry.days[0],w),pull=shellDayForWeek(entry,entry.days[3],w);
                assert.ok(upper.exercises.includes('seated-db-lat-raise')&&!upper.exercises.includes('cable-lat-raise'));
                assert.ok(upper.exercises.indexOf('chest-row')<upper.exercises.indexOf('inc-curl'));
                assert.ok(pull.exercises.includes('hammer')&&pull.exercises.at(-1)==='reverse-curl');
                const cell=getNextShellCell(entry,pull,pull.exercises.indexOf('reverse-curl'),w);
                assert.equal(cell.ownership.sets,'user');assert.equal(cell.sets,3);
            }
        }
        // Independently verify the staged saved weeks, not just the generator's
        // preliminary safety review. Log actual dose for the synthetic fixture.
        const {strengthEntryMinimumSets}=await import('../modules/next-engine/volume-repair.js');
        const predecessor=staged.blocks[0],strengthBlock=staged.blocks[1];
        const exit=captureShellVolumeSnapshot(predecessor,predecessor.config.weeks,EXERCISES);
        assert.ok(exit&&!exit.missing);
        const count=view=>view.sessions.reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0);
        const exitSets=count(exit),floor=strengthEntryMinimumSets(exitSets,strengthBlock.nextEngine.request);
        const workingWeeks=Array.from({length:strengthBlock.config.weeks},(_,i)=>{
            const view=captureShellVolumeSnapshot(strengthBlock,i+1,EXERCISES);
            assert.ok(view&&!view.missing&&view.sessions.every(s=>s.estimatedMinutes<=s.maxMinutes));
            assert.ok(count(view)>=floor,'Staged strength week '+(i+1)+' must retain its continuity floor');
            return {week:i+1,sets:count(view),regions:view.regions,minutes:view.sessions.map(s=>s.estimatedMinutes)};
        });
        console.log('MIGRATED_STRENGTH_RESTART_DOSE '+JSON.stringify({fixture:name,exitSets,floor,workingWeeks}));
        console.log('PASS verified migrated custom cycle restart from Week 1, original measured history unchanged: '+name);
    }
}

// Reproduce generator rotation changing day IDs even though the athlete's
// available weekdays, goal, split, time and equipment have not changed.
{
    const {alignRefreshCandidateCalendar,reviewCompatibleProgramOptimization}=await import('../modules/next-engine/program-refresh-review.js');
    const {legacyCustomCycleFixture}=await import('./legacy-custom-cycle-fixture.mjs');
    const source=legacyCustomCycleFixture().candidate;
    const rotated=structuredClone(source);rotated.id='rotated-current-engine-candidate';
    const sessions=rotated.nextEngine.program.sessions;
    const weekdays=sessions.map(s=>s.day);
    const ids=new Map();
    for(let i=0;i<rotated.days.length;i++){
        const day=rotated.days[i];sessions[i].day=weekdays[(i+1)%weekdays.length];
        const replacement='next-'+(i+1)+'-'+sessions[i].day;
        ids.set(day.id,replacement);day.id=replacement;
    }
    const js=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
    rotated.schedule=Object.fromEntries(sessions.map((s,i)=>[js.indexOf(s.day),rotated.days[i].id]));
    rotated.scheduleBase=structuredClone(rotated.schedule);
    rotated.weekPlan=Array.from({length:7},(_,i)=>rotated.days.findIndex(d=>d.id===rotated.schedule[i])).map(i=>i<0?null:i);
    for(const field of ['overrides','nextWeekPrescriptions','ss']){
        rotated[field]=Object.fromEntries(Object.entries(rotated[field]??{}).map(([key,value])=>{
            const old=[...ids.keys()].find(id=>key.startsWith(id+':'));
            return [old?ids.get(old)+key.slice(old.length):key,value];
        }));
    }
    assert.notDeepEqual(rotated.schedule,source.schedule);
    const before=JSON.stringify(source);
    const aligned=alignRefreshCandidateCalendar(source,rotated);
    assert.deepEqual(aligned.schedule,source.schedule);
    assert.deepEqual(aligned.days,source.days);
    assert.deepEqual(aligned.nextWeekPrescriptions,source.nextWeekPrescriptions);
    assert.equal(JSON.stringify(source),before);
    // A user-edited schedule can explicitly store rest days as null. Its
    // effective training assignments must survive an audited refresh exactly.
    const explicitRest=structuredClone(source);
    const restKeys=js.map((_,i)=>String(i)).filter(key=>!(key in explicitRest.schedule));
    assert.ok(restKeys.length>0);
    for(const key of restKeys)explicitRest.schedule[key]=null;
    const restFrozen=JSON.stringify(explicitRest);
    const restAligned=alignRefreshCandidateCalendar(explicitRest,rotated);
    assert.deepEqual(restAligned.schedule,explicitRest.schedule);
    assert.deepEqual(restAligned.days,explicitRest.days);
    assert.deepEqual(restAligned.nextWeekPrescriptions,explicitRest.nextWeekPrescriptions);
    assert.equal(JSON.stringify(explicitRest),restFrozen);
    const candidateRest=structuredClone(rotated);
    for(const key of restKeys)candidateRest.schedule[key]=null;
    assert.deepEqual(alignRefreshCandidateCalendar(source,candidateRest).schedule,source.schedule);
    // Neither malformed schedules nor real weekday changes may be accepted.
    const malformed=structuredClone(explicitRest);
    malformed.schedule[restKeys[0]]='unresolved-day-id';
    assert.throws(()=>alignRefreshCandidateCalendar(malformed,rotated),/mapping cannot be verified/);
    const duplicate=structuredClone(explicitRest);
    duplicate.schedule[restKeys[0]]=source.days[0].id;
    assert.throws(()=>alignRefreshCandidateCalendar(duplicate,rotated),/mapping cannot be verified/);
    const moved=structuredClone(explicitRest);
    const assignedKey=Object.keys(source.schedule)[0];
    moved.schedule[restKeys[0]]=moved.schedule[assignedKey];
    moved.schedule[assignedKey]=null;
    assert.throws(()=>alignRefreshCandidateCalendar(moved,rotated),/changes the saved training weekdays.*Saved:.*proposed:/);
    // A fresh generation can honor the athlete's new calendar even when the
    // old engine request still records the previous weekday.
    const rebuilt=generateNextProgramForShell({refreshSource:moved,config:moved.config,
        legacyExercises:EXERCISES,seed:moved.seed,makeId:()=> 'calendar-rebuild'}).program;
    const movedRefresh=alignRefreshCandidateCalendar(moved,rebuilt);
    assert.deepEqual(movedRefresh.schedule,moved.schedule);
    assert.equal(movedRefresh.nextEngine.program.sessions.find((s,i)=>movedRefresh.days[i].id===moved.schedule[restKeys[0]])?.day,js[Number(restKeys[0])]);
    assert.throws(()=>alignRefreshCandidateCalendar(source,{...rotated,config:{...rotated.config,barbellCap:0}}),/barbellCap/);
    const changed=structuredClone(rotated);
    changed.nextEngine.request.schedule.days[0].maxMinutes++;
    assert.throws(()=>alignRefreshCandidateCalendar(source,changed),/weekday limits/);
    // A genuinely unstarted linked block may now apply a complete audited
    // roster change. It must keep its owner, phase and preview status.
    const active=built.blocks[0],edit=auditedAccessoryEdit(active);
    const replacement={...edit.editedSource,id:'unissued-linked-replacement'};
    const issuance={firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false,cycle:built.cycle};
    const reviewed=reviewCompatibleProgramOptimization({source:active,candidate:replacement,firstWeek:1,
        issuance,history:[],legacyExercises:EXERCISES});
    // auditedAccessoryEdit names the edited replacement oldId; newId is the original saved identity here.
    const keepKey=JSON.stringify([edit.changedDay.id,edit.newId]);
    const retained=reviewCompatibleProgramOptimization({source:active,candidate:replacement,firstWeek:1,issuance,history:[],legacyExercises:EXERCISES,retainedExerciseKeys:[keepKey]});
    assert.deepEqual(retained.refresh.retainedExerciseKeys,[keepKey]);
    assert.ok(retained.refresh.weeks.every(w=>w.after.sessions.some(d=>d.exercises.some(e=>e.shellDayId===edit.changedDay.id&&e.legacyId===edit.newId))));
    assert.throws(()=>reviewCompatibleProgramOptimization({source:active,candidate:replacement,firstWeek:1,issuance,history:[],legacyExercises:EXERCISES,retainedExerciseKeys:['unknown']}),/selected exercise no longer belongs/);
    assert.equal(reviewed.prescriptionChanged,true);
    assert.equal(reviewed.outcome,'prescription_changed');
    assert.equal(reviewed.staged.id,active.id);
    assert.equal(reviewed.staged.cycleId,active.cycleId);
    assert.deepEqual(reviewed.staged.nextEngine.cycleTemplate,active.nextEngine.cycleTemplate);
    assert.deepEqual(reviewed.staged.schedule,active.schedule);
    assert.ok(reviewed.staged.days.find(d=>d.id===edit.changedDay.id).exercises.includes(edit.oldId));
    assert.throws(()=>reviewCompatibleProgramOptimization({source:active,candidate:replacement,firstWeek:1,
        issuance:{...issuance,cycle:{...built.cycle,activeBlock:1}},history:[],legacyExercises:EXERCISES}));
    console.log('PASS current-engine refresh reconciles regenerated calendar rotation and unissued linked roster while retaining exact restrictions and owner');
}

{
    const {rotatedGeneratedCycleFixture}=await import('./legacy-custom-cycle-fixture.mjs');
    const {source,owner,programs,history}=rotatedGeneratedCycleFixture();
    const frozen=JSON.stringify({source,owner,programs,history});
    const items=[];
    for(const p of programs){
        const issuance={firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false,cycle:owner,
            futurePreview:p.id!==source.id};
        const candidate=generateNextProgramForShell({config:{...p.config,
            ...(p.nextEngine.request.equipment?.loading?{loadingInventory:p.nextEngine.request.equipment.loading}:{})},
            refreshSource:p,legacyExercises:EXERCISES,seed:p.seed,makeId:ids('rotated-cycle-upgrade-'+p.id)}).program;
        const {refresh,staged}=reviewCompatibleProgramOptimization({source:p,candidate,firstWeek:1,
            issuance,history,legacyExercises:EXERCISES});
        assert.equal(staged.id,p.id);
        assert.deepEqual(staged.schedule,p.schedule);
        assert.deepEqual(staged.nextEngine.cycleTemplate,p.nextEngine.cycleTemplate);
        assert.deepEqual(staged.nextEngine.cycleState,p.nextEngine.cycleState);
        assert.deepEqual(staged.config,p.config);
        items.push({id:p.id,name:p.name,reason:'',review:{remainingRefresh:refresh}});
    }
    assert.equal(cycleOptimizationGroupReason(owner,items,{reviewed:true}),'');
    assert.equal(JSON.stringify({source,owner,programs,history}),frozen);
    console.log('PASS advanced older generated powerbuilding cycle: actual independent regeneration on saved rotated weekdays for every block');
}

// The saved defective case has a 10-week authored predecessor and a
// previously contracted forecast. Run the actual generation and protected
// revision authority, not just a comparison of invented exercise counts.
{
    const {defectiveLegacyCycleFixture,contractedForecastFixture}=await import('./legacy-custom-cycle-fixture.mjs');
    const {reviewLinkedLegacyOptimization}=await import('../modules/program-review.js');
    const {generateForecastRefreshForShell,assertForecastPredecessorContinuity}=await import('../modules/next-engine/cycle-runtime-adapter.js');
    const {reviewCompatibleProgramOptimization}=await import('../modules/next-engine/program-refresh-review.js');
    const {source,owner,future,history,candidate}=contractedForecastFixture(defectiveLegacyCycleFixture());
    const context={saved:[source,...future],cycles:[owner],history,drafts:{},inProgress:false};
    const frozen=JSON.stringify(context);
    const migration=reviewLinkedLegacyOptimization(source,candidate,context);
    let predecessor=migration.candidate;
    const cycle=migration.cycleCandidate;
    for(const forecast of future){
        const allocate=ids('repair-'+forecast.id);
        let allocatedIds=0;
        const generated=generateForecastRefreshForShell({refreshSource:forecast,forecastPredecessor:predecessor,
            legacyExercises:EXERCISES,seed:forecast.seed,makeId:()=>{allocatedIds++;return allocate();}}).program;
        assert.equal(allocatedIds,1,'Candidate comparison and taper refinement must not allocate persistent identities for rejected alternatives');
        assert.equal(generated.nextEngine.program.split.family,forecast.nextEngine.program.split.family);
        assert.deepEqual(generated.nextEngine.baseRequest,forecast.nextEngine.baseRequest??forecast.nextEngine.request);
        if(['strength_accumulation','intensification','peak'].includes(forecast.nextEngine.program.phase)){
            const {captureShellVolumeSnapshot}=await import('../modules/next-engine/volume-repair.js');
            const replay=generateForecastRefreshForShell({refreshSource:forecast,forecastPredecessor:predecessor,
                legacyExercises:EXERCISES,seed:forecast.seed,makeId:ids('replay-'+forecast.id)}).program;
            assert.deepEqual(replay.nextWeekPrescriptions,generated.nextWeekPrescriptions,
                'Equivalent forecast review inputs must produce identical actual weekly prescriptions');
            const reopened=JSON.parse(JSON.stringify(generated));
            const freshVolumes=[];
            for(let w=1;w<=generated.config.weeks;w++){
                const view=captureShellVolumeSnapshot(generated,w,EXERCISES);
                assert.deepEqual(captureShellVolumeSnapshot(replay,w,EXERCISES),view,
                    'Independent replay preserves all projected work, not just set counts');
                assert.deepEqual(captureShellVolumeSnapshot(reopened,w,EXERCISES),view,
                    'Persisted candidate must not depend on transaction-local snapshot reuse');
                freshVolumes.push(view.sessions.reduce((n,d)=>n+d.exercises.reduce((m,e)=>m+e.sets,0),0));
            }
            assert.deepEqual(assertForecastPredecessorContinuity(predecessor,reopened,EXERCISES),freshVolumes,
                'Public continuity audit independently recaptures every persisted week');
        }
        const issuance={firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false,cycle,futurePreview:true};
        const {staged}=reviewCompatibleProgramOptimization({source:forecast,candidate:generated,firstWeek:1,
            history,issuance,legacyExercises:EXERCISES,retainedExerciseKeys:[]});
        const volumes=assertForecastPredecessorContinuity(predecessor,staged,EXERCISES);
        assert.equal(staged.id,forecast.id);assert.equal(staged.cycleId,forecast.cycleId);
        assert.deepEqual(staged.schedule,forecast.schedule);
        assert.equal(volumes.length,forecast.config.weeks);
        if(forecast.nextEngine.program.phase==='strength_accumulation'){
            const contracted=forecast.days.find(d=>d.exercises.length===2&&/push/i.test(d.label))
                ??forecast.days.find(d=>d.exercises.length===2);
            assert.ok(contracted,'The fixture must actually contain a two-exercise day');
            const restored=staged.days.find(d=>d.id===contracted.id);
            assert.ok(restored.exercises.length>=3,'Recover the contracted strength day, not merely its base audit');
        }
        const {captureShellVolumeSnapshot}=await import('../modules/next-engine/volume-repair.js');
        const quality=[];
        for(let w=1;w<=staged.config.weeks;w++){
            const snapshot=captureShellVolumeSnapshot(staged,w,EXERCISES);
            assert.ok(snapshot&&!snapshot.missing);
            const days=snapshot.sessions.map(session=>{
                const accessories=session.exercises.filter(e=>!['primary_strength','secondary_strength'].includes(e.role)&&e.sets>0);
                assert.ok(session.estimatedMinutes<=session.maxMinutes);
                return {day:session.intent,minutes:session.estimatedMinutes,limit:session.maxMinutes,
                    exercises:session.exercises.map(e=>({id:e.exerciseId,role:e.role,sets:e.sets})),
                    singleSetAccessories:accessories.filter(e=>e.sets===1).length,
                    multiSetAccessories:accessories.filter(e=>e.sets>=2).length};
            });
            quality.push({week:w,sets:volumes[w-1],days,muscles:snapshot.muscleLedger,regions:snapshot.regions});
        }
        if(forecast.nextEngine.program.phase==='peak'&&quality.length>=2){
            assert.ok(quality.every((w,i)=>!i||w.sets<=quality[i-1].sets),'Peak should taper progressively');
            const opening=quality[0].days.reduce((a,d)=>[a[0]+d.singleSetAccessories,a[1]+d.multiSetAccessories],[0,0]);
            assert.ok(opening[1]>=opening[0],'The high-volume fixture should not open peak with predominantly one-set accessories: '+JSON.stringify(opening));
            const final=quality.at(-1).days.reduce((a,d)=>[a[0]+d.singleSetAccessories,a[1]+d.multiSetAccessories],[0,0]);
            assert.ok(final[1]>=Math.ceil((final[0]+final[1])/3),'Final peak week should retain purposeful multi-set accessories, not merely an isolated exception: '+JSON.stringify(final));
            assert.ok(quality.at(-1).sets<quality[0].sets,'A multi-week peak must still taper');
        }
        console.log('FORECAST_EXECUTABLE_QUALITY '+JSON.stringify({phase:forecast.nextEngine.program.phase,weeks:quality}));
        console.log('PREDECESSOR_FORECAST '+JSON.stringify({phase:forecast.nextEngine.program.phase,volumes,dayCounts:staged.days.map(d=>[d.label,d.exercises.length])}));
        predecessor=staged;
    }
    assert.equal(JSON.stringify(context),frozen);
    console.log('PASS predecessor-aware protected recovery of contracted strength and peak forecasts');
}

{
    const {forecastStrengthCoverageDeficit,forecastPeakCoverageDeficit,phaseSessionUnderfill}=await import('../modules/next-engine/cycle-runtime-adapter.js');
    const day=(intent,n,maxMinutes=90)=>({intent,maxMinutes,exercises:Array.from({length:n},(_,i)=>({exerciseId:intent+i,sets:2}))});
    const prior={sessions:[day('upper',6),day('lower',5)]};
    const collapsed=[day('lower',3),day('upper',3)];
    assert.equal(forecastStrengthCoverageDeficit(prior,collapsed,{preferences:{volumeApproach:'balanced'}}),2);
    assert.equal(forecastStrengthCoverageDeficit(prior,[day('lower',4),day('upper',4)],{preferences:{volumeApproach:'balanced'}}),0);
    assert.equal(forecastStrengthCoverageDeficit(prior,collapsed,{preferences:{volumeApproach:'minimalist'}}),0);
    assert.equal(forecastStrengthCoverageDeficit(prior,collapsed.map(s=>({...s,maxMinutes:40})),{preferences:{volumeApproach:'balanced'}}),0);
    assert.equal(forecastPeakCoverageDeficit(prior,collapsed,{preferences:{volumeApproach:'balanced'}}),2);
    assert.equal(forecastPeakCoverageDeficit(prior,collapsed,{preferences:{volumeApproach:'minimalist'}}),0);
    const sparse=collapsed.map(s=>({...s,estimatedMinutes:35}));
    assert.equal(phaseSessionUnderfill(sparse,{preferences:{volumeApproach:'balanced'}},'peak'),2);
    assert.equal(phaseSessionUnderfill(sparse,{preferences:{volumeApproach:'balanced'}},'strength_accumulation'),2);
    assert.equal(phaseSessionUnderfill(sparse,{preferences:{volumeApproach:'minimalist'}},'peak'),0);
}


// SekuFit-shaped sequential journey: preserve the actual old entry shape,
 // repair the whole mixed-split roadmap in place, then create a distinct
 // optimized copy from Week 1. No athlete backup data is stored in this test.
{
    const {defectiveLegacyCycleFixture,contractedForecastFixture}=await import('./legacy-custom-cycle-fixture.mjs');
    const {reviewLinkedLegacyOptimization,generateFreshCycleRestartCandidate,reviewFreshCycleRestart,stageFreshCycleRestart}=await import('../modules/program-review.js');
    const {generateForecastRefreshForShell,assertForecastPredecessorContinuity,convertProgramToNextCycleForShell}=await import('../modules/next-engine/cycle-runtime-adapter.js');
    const {reviewCompatibleProgramOptimization}=await import('../modules/next-engine/program-refresh-review.js');
    const {captureShellVolumeSnapshot,nextSessionCursor}=await import('../modules/engine-api.js');
    const {source,owner,future,history,candidate}=contractedForecastFixture(defectiveLegacyCycleFixture({sekufitShape:true}));
    const context={saved:[source,...future],cycles:[owner],history,drafts:{},inProgress:false};
    const before=JSON.stringify(context);
    assert.equal(source.config.days,1);
    assert.equal(source.days.length,5);
    assert.equal(source.schedule,undefined);
    assert.equal(history.length,41);
    assert.deepEqual(future.map(p=>[p.config.split,p.config.weeks]),[['pplul',5],['full_body',3]]);
    const migration=reviewLinkedLegacyOptimization(source,candidate,context);
    const cycle=migration.cycleCandidate;
    const optimized=[migration.candidate];
    assert.equal(optimized[0].id,source.id);
    assert.equal(optimized[0].config.weeks,10);
    assert.equal(nextSessionCursor(optimized[0],history).weekIndex,9);
    // A later engine upgrade sees a migrated Pursuit Next source, not the
    // original legacy entry. Its authored sequential schedule is still absent.
    const {alignRefreshCandidateCalendar}=await import('../modules/next-engine/program-refresh-review.js');
    const migrated=optimized[0];
    const regenerated=generateNextProgramForShell({config:migrated.config,refreshSource:migrated,
        legacyExercises:EXERCISES,seed:migrated.seed,makeId:ids('sekufit-migrated-refresh')}).program;
    assert.equal(migrated.schedule,undefined);
    assert.ok(regenerated.schedule);
    const sourceEvidence=JSON.stringify(migrated),candidateEvidence=JSON.stringify(regenerated);
    const aligned=alignRefreshCandidateCalendar(migrated,regenerated);
    assert.equal(aligned.schedule,undefined);
    assert.equal(aligned.scheduleBase,undefined);
    assert.deepEqual(aligned.days.map(d=>d.id),migrated.days.map(d=>d.id));
    assert.deepEqual(aligned.nextEngine.program.sessions.map(s=>[s.day,s.intent]),migrated.nextEngine.program.sessions.map(s=>[s.day,s.intent]));
    assert.equal(aligned.nextEngine.program.audit.result,'pass');
    assert.equal(JSON.stringify(migrated),sourceEvidence);
    assert.equal(JSON.stringify(regenerated),candidateEvidence);
    const unverified=structuredClone(migrated);
    delete unverified.layoutHistory;
    assert.throws(()=>alignRefreshCandidateCalendar(unverified,regenerated),/training-day mapping/);
    const corrupted=structuredClone(migrated);
    corrupted.schedule={0:corrupted.days[0].id};
    assert.throws(()=>alignRefreshCandidateCalendar(corrupted,regenerated),/training-day mapping/);
    console.log('PASS verified migrated custom sequential layout can align without assigning invented weekdays');
    const migratedIssuance={firstWeek:9,issuedWeeks:[1,2,3,4,5,6,7,8],issuedSessions:[{weekIndex:9,dayId:migrated.days[0].id}],inProgress:false,cycle};
    const reoptimized=reviewCompatibleProgramOptimization({source:migrated,candidate:regenerated,firstWeek:9,history,issuance:migratedIssuance,legacyExercises:EXERCISES,retainedExerciseKeys:[]});
    assert.equal(reoptimized.staged.id,migrated.id);
    assert.equal(reoptimized.staged.schedule,undefined);
    assert.deepEqual(reoptimized.staged.nextEngine.legacyMeasuredHistory,migrated.nextEngine.legacyMeasuredHistory);
    assert.deepEqual(nextSessionCursor(reoptimized.staged,history),nextSessionCursor(migrated,history));
    assert.equal(JSON.stringify(migrated),sourceEvidence);
    const curlSets=(program,week)=>captureShellVolumeSnapshot(program,week,EXERCISES).sessions
        .flatMap(day=>day.exercises.filter(ex=>ex.exerciseId==='seated_leg_curl').map(ex=>ex.sets));
    const savedCurlDose=week=>source.days.flatMap(day=>day.exercises.flatMap((id,slot)=>
        id==='seated-curl'?[computeCell(source,day,id,slot,week).sets]:[]));
    for(const week of [9,10]){
        assert.deepEqual(curlSets(migrated,week),savedCurlDose(week));
        assert.deepEqual(curlSets(reoptimized.staged,week),savedCurlDose(week));
    }
    const contracted=structuredClone(migrated);
    for(const week of [9,10]){
        const snapshot=captureShellVolumeSnapshot(contracted,week,EXERCISES);
        for(const curl of snapshot.sessions.flatMap(day=>day.exercises).filter(ex=>ex.exerciseId==='seated_leg_curl')){
            contracted.nextWeekPrescriptions[curl.shellKey][week].sets=2;
        }
    }
    const repaired=reviewCompatibleProgramOptimization({source:contracted,candidate:regenerated,firstWeek:9,history,
        issuance:migratedIssuance,legacyExercises:EXERCISES}).staged;
    for(const week of [9,10]){
        assert.deepEqual(curlSets(contracted,week),[2,2]);
        assert.deepEqual(curlSets(repaired,week),savedCurlDose(week));
        assert.ok(captureShellVolumeSnapshot(repaired,week,EXERCISES).sessions.every(day=>day.estimatedMinutes<=day.maxMinutes));
    }
    for(const week of [8,11]){
        assert.deepEqual(captureShellVolumeSnapshot(repaired,week,EXERCISES),captureShellVolumeSnapshot(contracted,week,EXERCISES));
    }
    const directWork = new Set(['wrist-curl','reverse-wrist-curl','smith-shrug','bb-shrug']);
    const accessoryRows=(program,week)=>captureShellVolumeSnapshot(program,week,EXERCISES).sessions
        .flatMap(day=>day.exercises.filter(ex=>directWork.has(ex.shellId)));
    for(const row of accessoryRows(contracted,10))contracted.nextWeekPrescriptions[row.shellKey][10].sets=2;
    const restoredAccessories=reviewCompatibleProgramOptimization({source:contracted,candidate:regenerated,firstWeek:9,history,
        issuance:migratedIssuance,legacyExercises:EXERCISES}).staged;
    const savedAccessories=source.days.flatMap(day=>day.exercises.flatMap((id,slot)=>
        directWork.has(id)?[[id,computeCell(source,day,id,slot,10).sets]]:[]));
    assert.deepEqual(accessoryRows(restoredAccessories,10).map(row=>[row.shellId,row.sets]),savedAccessories);
    assert.ok(captureShellVolumeSnapshot(restoredAccessories,10,EXERCISES).sessions.every(day=>day.estimatedMinutes<=day.maxMinutes));
    assert.deepEqual(captureShellVolumeSnapshot(restoredAccessories,8,EXERCISES),captureShellVolumeSnapshot(contracted,8,EXERCISES));
    console.log('PASS repeated Optimize review of an already-migrated sequential first block');
    for(const forecast of future){
        const previous=optimized.at(-1);
        const generated=generateForecastRefreshForShell({refreshSource:forecast,forecastPredecessor:previous,
            legacyExercises:EXERCISES,seed:forecast.seed,makeId:ids('sekufit-forecast-'+forecast.id)}).program;
        const issuance={firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false,cycle,futurePreview:true};
        const {staged}=reviewCompatibleProgramOptimization({source:forecast,candidate:generated,firstWeek:1,
            history,issuance,legacyExercises:EXERCISES,retainedExerciseKeys:[]});
        assert.equal(staged.id,forecast.id);
        assert.deepEqual(staged.schedule,forecast.schedule);
        assert.equal(staged.config.split,forecast.config.split);
        assert.equal(staged.config.weeks,forecast.config.weeks);
        assertForecastPredecessorContinuity(previous,staged,EXERCISES);
        const phaseDose=Array.from({length:staged.config.weeks},(_,i)=>{
            const view=captureShellVolumeSnapshot(staged,i+1,EXERCISES);
            return {week:i+1,sets:view.sessions.reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0),
                days:view.sessions.map(s=>({intent:s.intent,minutes:s.estimatedMinutes,maxMinutes:s.maxMinutes,
                    sets:s.exercises.reduce((n,e)=>n+e.sets,0),
                    singleSetAccessories:s.exercises.filter(e=>!['primary_strength','secondary_strength','strength_support'].includes(e.role)&&e.sets===1).length,
                    multiSetAccessories:s.exercises.filter(e=>!['primary_strength','secondary_strength','strength_support'].includes(e.role)&&e.sets>=2).length,
                    rows:s.exercises.map(e=>({id:e.exerciseId,role:e.role,sets:e.sets}))})),
                muscles:view.muscleLedger};
        });
        console.log('SEKUFIT_PHASE_EXECUTABLE_DOSE '+JSON.stringify({phase:staged.nextEngine.program.phase,weeks:phaseDose}));
        assert.ok(phaseDose.every(w=>w.days.every(d=>d.minutes<=d.maxMinutes)));
        if(staged.nextEngine.program.phase==='peak')
            assert.ok(phaseDose.slice(1).every((w,i)=>w.sets<=phaseDose[i].sets),'peak must retain its progressive taper');
        optimized.push(staged);
    }
    const {refreshAdaptiveCyclePreviews}=await import('../modules/next-engine/adaptive-cycle-upgrade.js');
    const refreshed=refreshAdaptiveCyclePreviews({cycle,saved:[migrated,...future],history,
        equipment:migrated.config.equipment,legacyExercises:EXERCISES,makeId:ids('sekufit-gym-refresh'),preserveSavedSplits:true});
    assert.deepEqual(refreshed.blocks.map(p=>[p.id,p.config.split]),future.map(p=>[p.id,p.config.split]));
    const workingSets=(p,w)=>captureShellVolumeSnapshot(p,w,EXERCISES).sessions.reduce((n,day)=>
        n+day.exercises.reduce((sum,ex)=>sum+ex.sets,0),0);
    const oldStrength=workingSets(future[0],1);
    assert.ok(workingSets(refreshed.blocks[0],1)>oldStrength*1.3,'Gym Refresh rebuilds the contracted strength forecast');
    assertForecastPredecessorContinuity(migrated,refreshed.blocks[0],EXERCISES);
    assertForecastPredecessorContinuity(refreshed.blocks[0],refreshed.blocks[1],EXERCISES);
    assert.equal(JSON.stringify(context),before,'Reviewing the gym refresh leaves the input cycle and data intact');
    const {withProgramRevision}=await import('../modules/program-review.js');
    const {legacyMigrationRevisionFor}=await import('../modules/next-engine/program-refresh-review.js');
    // Actually retain the reoptimized first block rather than restart the
    // original first migration. Advance the bounded undo list beyond its
    // original migration record and verify restart after the record ages out.
    const initialRevision=legacyMigrationRevisionFor(migrated);
    let revised=withProgramRevision(migrated,reoptimized.staged,'Before programming refresh',1);
    assert.deepEqual(legacyMigrationRevisionFor(revised),initialRevision);
    for(let n=2;n<=4;n++)revised=withProgramRevision(revised,revised,'Before programming refresh',n);
    assert.ok(revised.layoutHistory.length<=3);
    assert.ok(!revised.layoutHistory.some(r=>r.label===initialRevision.label));
    assert.deepEqual(revised.nextEngine.legacyMigrationRevision,initialRevision);
    revised=JSON.parse(JSON.stringify(revised));
    assert.deepEqual(legacyMigrationRevisionFor(revised),initialRevision);
    optimized[0]=revised;
    const copyContext={...context,saved:optimized,cycles:[cycle]};
    assert.equal(reviewFreshCycleRestartSource(cycle,copyContext,EXERCISES).migratedEntry,true);
    const damaged=structuredClone(revised);
    damaged.nextEngine.legacyMigrationRevision.cycleRevision.after.id='foreign-cycle';
    assert.throws(()=>reviewFreshCycleRestartSource(cycle,{...copyContext,saved:[damaged,...optimized.slice(1)]},EXERCISES),/migration revision/);
    const optimizedBefore=JSON.stringify(copyContext);
    const runGeneration=async(op,input)=>{
        if(op==='program')return generateNextProgramForShell(input);
        if(op==='convert_cycle')return convertProgramToNextCycleForShell(input);
        throw new Error('Unexpected SekuFit restart generation operation: '+op);
    };
    const retained={[source.id]:[JSON.stringify([source.days[0].id,'seated-db-lat-raise'])]};
    const built=await generateFreshCycleRestartCandidate(cycle,copyContext,EXERCISES,retained,runGeneration,[],ids('sekufit-week-one'));
    const review=reviewFreshCycleRestart(cycle,built,copyContext,EXERCISES,retained);
    const restarted=stageFreshCycleRestart(review,cycle,copyContext,EXERCISES,retained);
    assert.equal(restarted.cycle.activeBlock,0);
    assert.equal(restarted.cycle.startedAt,null);
    assert.notEqual(restarted.cycle.id,cycle.id);
    assert.deepEqual(restarted.blocks.map(p=>p.config.weeks),[10,5,3]);
    assert.deepEqual(restarted.blocks.slice(1).map(p=>p.config.split),['pplul','full_body']);
    assert.equal(nextSessionCursor(restarted.blocks[0],history).weekIndex,1);
    for(const [i,p] of restarted.blocks.entries()){
        assert.equal(p.cycleId,restarted.cycle.id);
        assert.equal(p.optimizedCopyOf.sourceId,optimized[i].id);
        assert.ok(!cycle.blockIds.includes(p.id));
        assert.ok(!p.layoutHistory&&!p.nextEngine.legacyMeasuredHistory);
        for(let w=1;w<=p.config.weeks;w++){
            const snap=captureShellVolumeSnapshot(p,w,EXERCISES);
            assert.ok(snap&&!snap.missing);
            assert.ok(snap.sessions.every(d=>d.estimatedMinutes<=d.maxMinutes));
        }
    }
    assert.equal(JSON.stringify(context),before);
    assert.equal(JSON.stringify(copyContext),optimizedBefore);
    console.log('PASS SekuFit-shaped 10/5/3 mixed-split cycle: protected Optimize followed by separate audited Week 1 restart');
}

// Same-ID future-cycle previews share the standalone executable prescription diff.
{
    const { compareExecutableWeekPrescriptions } = await import('../modules/next-engine/program-refresh-review.js');
    const row = { key:'day/curl/1', slot:0, legacyId:'curl', sets:3, reps:[8,12], rir:[1,2], restSeconds:90,
        progressionStyle:'double', technique:null, rawTechnique:null, role:'hypertrophy_isolation', effortProfile:null, linked:false, userOwnedFields:[] };
    const view = ex => ({ sessions:[{ exercises:[ex] }] });
    assert.deepEqual(compareExecutableWeekPrescriptions(view(row),view({...row})),[]);
    for (const [field,value] of [['technique','myoreps'],['rawTechnique',{type:'myoreps'}],['linked',true],['progressionStyle','dynamic'],['effortProfile',{mode:'percentage'}]]) {
        const changes=compareExecutableWeekPrescriptions(view(row),view({...row,[field]:value}));
        assert.equal(changes.length,1);
        assert.deepEqual(changes[0].changedFields,[field]);
    }
}

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EXERCISES, EX_BY_ID } from '../modules/training-domain/catalog.js';
import { generateNextCycleForShell, convertProgramToNextCycleForShell, reviewConvertedStrengthExerciseCoverage } from '../modules/next-engine/cycle-runtime-adapter.js';
import { nextExerciseIdForShellExercise } from '../modules/next-engine/shell-projection.js';
import { refreshAdaptiveCyclePreviews, authoredCycleExitSnapshot, upgradeExistingCycleToAdaptive, futureFixedSplitOptions } from '../modules/next-engine/adaptive-cycle-upgrade.js';
import { captureShellVolumeSnapshot } from '../modules/next-engine/volume-repair.js';
import { shellExercisePerformableFor } from '../modules/next-engine/shell-equipment.js';
import { advanceLegacyFirstCycleBlock } from '../modules/training-domain/programs.js';
import { config as cfg } from './m265-generation-fixture.mjs';
export const equipment=['barbell','dumbbell','bench','rack','pullup','ezbar','bands','dip'];
let serial=0;const id=()=>`m326-${++serial}`;
const built=generateNextCycleForShell({templateId:'custom',config:{...cfg,days:3,split:'full_body',goal:'both'},
 blocks:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:4},{phase:'peak',weeks:2}],
 legacyExercises:EXERCISES,seed:326,makeId:id});
export const legacy={id:'m326-custom',custom:true,engineV:70,name:'Custom hypertrophy',weeks:4,
 config:{...cfg,days:3,split:'custom',goal:'hypertrophy',weeks:4,progression:'manual',deload:false},
 days:Array.from({length:3},(_,i)=>({id:`authored-${i}`,label:`Full Body ${i+1}`,primaryIndex:0,
 exercises:['bb-bench','bb-row','back-squat','db-rdl','lat-raise','inc-curl']})),
 overrides:Object.fromEntries(Array.from({length:3},(_,i)=>Array.from({length:6},(_,slot)=>[ `authored-${i}:${slot}`,{sets:5,reps:'8-12',rir:'2',rest:90}])).flat())};
const originalIds=[legacy.id,...built.cycle.blockIds.slice(1)];
export const cycle={...built.cycle,blockIds:originalIds,blockMeta:built.cycle.blockMeta.map((m,i)=>({...m,id:originalIds[i]})),
 nextEngineCycle:{...built.cycle.nextEngineCycle,legacyFirstBlockId:legacy.id,legacyFirstBlock:true}};
legacy.cycleId=cycle.id;
export const saved=[legacy,...built.blocks.slice(1)];
saved[1].icon="bolt";saved[1].iconColor="purple";saved[1].folder="My cycle";
const history=[{id:'past',programId:legacy.id,dayId:legacy.days[0].id,date:1700000000000,updatedAt:1700000000000,weekIndex:1,perf:{}}];
const before=JSON.stringify({cycle,saved,history});
assert.equal(authoredCycleExitSnapshot(legacy,EXERCISES).sessions.reduce((n,d)=>n+d.exercises.reduce((s,e)=>s+e.sets,0),0),90);
const options={cycle,saved,history,legacyExercises:EXERCISES,equipment,makeId:id,now:326000};
const result=refreshAdaptiveCyclePreviews(options);
assert.equal(JSON.stringify({cycle,saved,history}),before);
assert.deepEqual(result.cycle.blockIds,cycle.blockIds);
for(const key of ["icon","iconColor","folder","createdAt"]) assert.equal(result.blocks[0][key],saved[1][key],`Refresh preserves block ${key}`);
assert.deepEqual(result.cycle.nextEngineCycle.plannedBlocks,cycle.nextEngineCycle.plannedBlocks);
assert.equal(result.cycle.activeBlock,0);
assert.equal(result.cycle.adaptiveUpgrade.awaitingBoundary,false);
assert.deepEqual(result.cycle.nextEngineCycle.baseConfig.equipment,equipment);
const performable=shellExercisePerformableFor({equipment});
for(const p of result.blocks){
 assert.equal(p.cycleId,cycle.id);assert.equal(p.id,cycle.blockIds[p.cycleIndex]);
 assert.ok(p.days.flatMap(d=>d.exercises).every(id=>performable(EX_BY_ID[id])),'Every preview exercise is available in the selected gym');
 assert.equal(p.nextEngine.program.audit.result,'pass');
 if(p.nextEngine.program.phase==='strength_accumulation')for(let week=1;week<=4;week++){
  const view=captureShellVolumeSnapshot(p,week,EXERCISES);
  const sets=view.sessions.reduce((n,d)=>n+d.exercises.reduce((s,e)=>s+e.sets,0),0);
  assert.ok(sets>=45,`Strength week ${week} must preserve the actual 90-set custom exit continuity floor, got ${sets}`);
  assert.ok(view.sessions.every(d=>d.estimatedMinutes<=d.maxMinutes+.01));
 }
}
const refreshedSaved=saved.map(p=>result.blocks.find(b=>b.id===p.id)||p);
assert.equal(refreshedSaved[0],legacy);
const activated=advanceLegacyFirstCycleBlock(result.cycle,refreshedSaved);
assert.deepEqual(activated.nextProgram,result.blocks[0],'Legacy bridge activates the refreshed saved strength block');
assert.throws(()=>refreshAdaptiveCyclePreviews({...options,history:[...history,{programId:saved[1].id}]}),/recorded workouts/);
assert.throws(()=>refreshAdaptiveCyclePreviews({...options,saved:saved.map((p,i)=>i===1?{...p,edited:true}:p)}),/manual edits/);
 // Explicit week-cell ownership must be protected independently of the
 // block's edited flag and legacy shared overrides.
 for (const [field,value] of [['sets',3],['reps',[8,12]]]) {
    const protectedSaved=structuredClone(saved);
    const future=protectedSaved[1];
    const key=Object.keys(future.nextWeekPrescriptions)[0];
    const cell=future.nextWeekPrescriptions[key][1];
    assert.ok(cell,'Fixture requires an executable future prescription');
    const day=future.days.find(d=>key.startsWith(d.id+':'));
    const slot=Number(key.slice(day.id.length+1));
    cell.rosterIdentity={schemaVersion:1,legacyId:day.exercises[slot],
        exerciseId:nextExerciseIdForShellExercise(EX_BY_ID[day.exercises[slot]])};
    assert.ok(cell.rosterIdentity.exerciseId);
    cell.weekOverride={[field]:value};
    const frozen=JSON.stringify(protectedSaved);
    for (const choice of [{preserveSavedSplits:true},{},{fixedSplit:'full_body'}])
        assert.throws(()=>refreshAdaptiveCyclePreviews({...options,...choice,saved:protectedSaved}),/manual edits/,
            'Future week-specific '+field+' must survive every refresh entry point');
    assert.equal(JSON.stringify(protectedSaved),frozen,'Refused refresh leaves saved edits unchanged');
 }

// Explicit progression and calendar ownership must not be erased by any
// whole-future-block replacement. Engine mirrors and null rest days are
// not treated as user edits.
{
 const target=saved[1], exId=target.days[0].exercises[0];
 const key=target.days[0].id+':0';
 const generatedStyle=target.nextWeekPrescriptions[key][1].progressionStyle;
 const manualStyle=generatedStyle==='double'?'dynamic':'double';
 const authoredProgression={...target,progStyle:{...target.progStyle,[exId]:manualStyle},
     progStyleLifter:{...target.progStyleLifter,[exId]:true}};
 const explicitSameStyle={...target,progStyle:{...target.progStyle,[exId]:generatedStyle==='auto'?'double':generatedStyle},
     progStyleLifter:{...target.progStyleLifter,[exId]:true}};
 const movedSchedule={...target.schedule};
 const assigned=Object.keys(movedSchedule).filter(k=>movedSchedule[k]!=null);
 const rest=['0','1','2','3','4','5','6'].find(k=>movedSchedule[k]==null);
 assert.ok(assigned.length&&rest!==undefined,'Fixture requires a training and rest day');
 movedSchedule[rest]=movedSchedule[assigned[0]];delete movedSchedule[assigned[0]];
 for(const [protectedBlock,reason] of [[authoredProgression,/manual edits/],[explicitSameStyle,/manual edits/],
     [{...target,schedule:movedSchedule},/manually edited training schedule/],
     [{...target,scheduleEdited:true},/manually edited training schedule/]]){
    const proposedSaved=[saved[0],protectedBlock,...saved.slice(2)];
    const frozen=JSON.stringify(proposedSaved);
    for(const choice of [{preserveSavedSplits:true},{},{fixedSplit:'full_body'}])
        assert.throws(()=>refreshAdaptiveCyclePreviews({...options,...choice,saved:proposedSaved}),reason);
    assert.equal(JSON.stringify(proposedSaved),frozen);
 }
}
const flagged=upgradeExistingCycleToAdaptive(cycle,saved,history).cycle;
const repeated=refreshAdaptiveCyclePreviews({...options,cycle:flagged});
assert.equal(repeated.blocks.length,2,'Already-upgraded cycles can replace stale previews');
const preserved=refreshAdaptiveCyclePreviews({...options,preserveSavedSplits:true});
assert.deepEqual(preserved.blocks.map(p=>p.config.split),saved.slice(1).map(p=>p.config.split));
assert.equal(preserved.cycle.adaptTrainingSplit,cycle.adaptTrainingSplit);
const fixed=refreshAdaptiveCyclePreviews({...options,fixedSplit:'full_body'});
assert.equal(fixed.cycle.adaptTrainingSplit,false);
assert.equal(fixed.cycle.nextEngineCycle.adaptTrainingSplit,false);
assert.equal(fixed.cycle.nextEngineCycle.baseConfig.split,'full_body');
assert.equal(fixed.cycle.adaptiveUpgrade.fixedSplit,'full_body');
assert.ok(fixed.blocks.every(p=>p.config.split==='full_body'&&p.nextEngine.program.audit.result==='pass'));
assert.deepEqual(fixed.cycle.blockIds,cycle.blockIds);
assert.deepEqual(fixed.cycle.nextEngineCycle.plannedBlocks,cycle.nextEngineCycle.plannedBlocks);
assert.ok(futureFixedSplitOptions(cycle).includes('full_body'));
assert.throws(()=>refreshAdaptiveCyclePreviews({...options,fixedSplit:'ulppl'}),/conflicts/);
assert.equal(JSON.stringify({cycle,saved,history}),before,'Fixed preference cannot mutate existing training');
// The athlete's concrete bug: an authored eight-movement custom day was
// converted into a cycle; its OLD strength preview had three movements.
const priorSession={exercises:Array.from({length:8},(_,i)=>({
    exerciseId:'fixture-'+i,sets:3
}))};
const threeSession={intent:'full_body',exercises:priorSession.exercises.slice(0,3)};
const fourSession={intent:'full_body',exercises:priorSession.exercises.slice(0,4)};
const sourceProof={sessions:[priorSession,priorSession,priorSession]};
const oldStrength={sessions:[threeSession,threeSession,threeSession]};
const inputProof=JSON.stringify({sourceProof,oldStrength});
assert.equal(reviewConvertedStrengthExerciseCoverage(sourceProof,oldStrength,
    Array.from({length:3},(_,i)=>({label:'Full Body '+(i+1)}))).code,
    'SOURCE_EXERCISE_WEEKLY_COLLAPSE',
    'Three movements must not be disguised as a healthy custom→strength entry');
assert.equal(reviewConvertedStrengthExerciseCoverage(sourceProof,
    {sessions:[fourSession,fourSession,fourSession]},
    Array.from({length:3},(_,i)=>({label:'Full Body '+(i+1)}))),null,
    'Four meaningful movements may fit a stronger lift/rest program; eight is not a fixed quota');
assert.equal(JSON.stringify({sourceProof,oldStrength}),inputProof,
    'The source-based check must remain pure and preserve saved programs');

// Full end-to-end refresh of a real eight-exercise authored program.
// Distinct mapped movements must still be available in the chosen gym.
const canPerform=shellExercisePerformableFor({equipment});
const sourceExerciseIds=new Set(legacy.days[0].exercises);
const extras=EXERCISES.filter(ex=>!sourceExerciseIds.has(ex.id) && canPerform(ex)
    && nextExerciseIdForShellExercise(ex)).slice(0,2).map(ex=>ex.id);
assert.equal(extras.length,2,'Fixture needs two additional available mapped movements');
const highVariety=structuredClone(legacy);
for(const day of highVariety.days){
    day.exercises.push(...extras);
    for(let slot=0;slot<day.exercises.length;slot++)
        highVariety.overrides[`${day.id}:${slot}`]={
            ...(highVariety.overrides[`${day.id}:${slot}`]??{}),
            sets:3,reps:'8-12',rir:'2',rest:90
        };
    assert.equal(new Set(day.exercises).size,8);
}
const highSaved=[highVariety,...saved.slice(1)];
const highFrozen=JSON.stringify({highSaved,cycle,history});
const highRefresh=refreshAdaptiveCyclePreviews({
    ...options,saved:highSaved,now:326001
});
const highStrength=highRefresh.blocks[0];
const highCounts=highStrength.days.map(day=>new Set(day.exercises).size);
console.log('M326 converted eight-exercise custom→strength refreshed exercise counts:',
    JSON.stringify({prior:highVariety.days.map(day=>day.exercises.length),
        generated:highCounts,split:highStrength.config.split}));
assert.ok(highCounts.reduce((n,v)=>n+v,0)>=12,
    'An eight-exercise custom source cannot regenerate a three-exercise-per-day strength future');
assert.ok(highStrength.days.every((day,i)=>day.exercises.every(id=>canPerform(EX_BY_ID[id]))),
    'Refreshed strength roster must remain compatible with selected equipment');
assert.equal(JSON.stringify({highSaved,cycle,history}),highFrozen,
    'Refreshing may not mutate source custom program, future saved plans or workout history');
assert.equal(highRefresh.blocks[0].id,cycle.blockIds[1]);
assert.equal(highRefresh.blocks[1].id,cycle.blockIds[2]);
assert.equal(highRefresh.cycle.blockIds[0],highVariety.id);
assert.equal(highRefresh.blocks[0].nextEngine.program.audit.result,'pass');

// The upgrade must remain reachable from the existing saved-cycle UI,
// not become a headless generator change with no way to refresh real data.
const webUi=fs.readFileSync(new URL('../modules/App.js',import.meta.url),'utf8');
const transport=fs.readFileSync(new URL('../modules/generation-worker.js',import.meta.url),'utf8');
const splitUi=fs.readFileSync(new URL('../modules/auto-coach-surfaces.js',import.meta.url),'utf8');
assert.match(splitUi,/Refresh future blocks for this gym/);
assert.match(splitUi,/Review adaptive future blocks/);
assert.match(splitUi,/Review fixed split for future blocks/);
assert.match(webUi,/onUpgradeAdaptive\(cycle\.id,split\)/,
    'The selected future split and cycle ID reach the existing guarded refresh authority');
assert.match(transport,/refresh_cycle:\s*refreshAdaptiveCyclePreviews/,
    'Refresh requests continue to reach the canonical engine through the worker');
console.log('PASS M326: actual custom exit continuity across all strength weeks, selected-gym previews, saved-ID/phase preservation, safe legacy activation and repeat refresh.');

// Specific machines remain unavailable even when another machine makes the
// engine's broad machine category available during native custom conversion.
const native={...built.blocks[0],cycleId:undefined,custom:true};
const partialGym=[...equipment,'machine','legpress','legcurl'];
const converted=convertProgramToNextCycleForShell({program:native,templateId:'custom',blocks:[{phase:'strength_accumulation',weeks:4}],
 equipment:partialGym,legacyExercises:EXERCISES,adaptBetweenBlocks:true,adaptTrainingSplit:true,makeId:id,seed:3261});
const allowedInPartialGym=shellExercisePerformableFor({equipment:partialGym});
assert.ok(converted.blocks.flatMap(p=>p.days.flatMap(d=>d.exercises)).every(id=>allowedInPartialGym(EX_BY_ID[id])),
 'Specific unavailable machines are filtered during native conversion, not only refresh');
assert.deepEqual(converted.currentProgram.days,native.days);
console.log('PASS M326 native conversion: selected gym filters specific unavailable machines while preserving current training.');

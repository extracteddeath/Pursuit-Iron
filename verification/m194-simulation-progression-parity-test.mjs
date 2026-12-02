import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateProgram } from '../modules/next-engine/generate.js';
import { strengthEntryMinimumSets } from '../modules/next-engine/volume-repair.js';
import { blocksForCycleTemplate, prescriptionForSimulationWeek, runPowerbuildingSimulation } from '../modules/next-engine/simulation.js';
import { EXERCISES, captureShellVolumeSnapshot, generateNextProgramForShell } from '../modules/engine-api.js';
import { reviewCompatibleProgramOptimization } from '../modules/next-engine/program-refresh-review.js';
import { completedHistory, config } from './m265-generation-fixture.mjs';

const equipment=['barbell','rack','bench','dumbbell','cable','machine','smith','leg_press','pullup_bar','bodyweight'];
const loading={
  unit:'lb',
  barbell:{barWeight:45,platePairs:[{weight:45,pairs:8},{weight:25,pairs:4},{weight:10,pairs:4},{weight:5,pairs:4},{weight:2.5,pairs:4}]},
  dumbbells:{availablePerHand:[5,10,15,20,25,30,35,40,45,50,55,60,65,70,75,80,85,90,95,100]},
  machine:{minimum:5,increment:5,maximum:500}, cable:{minimum:5,increment:5,maximum:300}, smith:{minimum:5,increment:5,maximum:500}, exerciseOverrides:{}
};
const request={
  athlete:{experience:'advanced',trainingAgeMonths:72},
  goal:{type:'strength',musclePriorities:{},liftPriorities:{bench_press:'high',back_squat:'high',deadlift:'high'}},
  schedule:{days:['monday','wednesday','friday','sunday'].map(day=>({day,minMinutes:60,maxMinutes:90,targetExercises:6}))},
  equipment:{available:equipment,bodyweight:'allow',loading},
  restrictions:{maxBarbellMovementsPerDay:3,allowSupersets:true},
  preferences:{preferredSplit:'upper_lower',lockedSplit:'upper_lower',avoidedExercises:[],progressionStyle:'auto'},
  customExercises:[],seed:19401
};
const strengthPeak=blocksForCycleTemplate('strength_peak');

// The torture simulator must now make the same block-length decision as the real M193 cycle runtime.
const adaptive=runPowerbuildingSimulation({request,blocks:strengthPeak,adaptBetweenBlocks:true,responseProfile:'mixed'});
assert.equal(adaptive.blocks.length,3,'strength-peak simulation should contain all three blocks');
assert.deepEqual(adaptive.blocks.map(b=>b.spec.weeks),[4,4,2],'simulation should retain the real cycle durations');
const intensify=adaptive.blocks[1];
assert.equal(intensify.program.phase,'intensification');
const intensifyPrimary=intensify.program.sessions.flatMap(s=>s.exercises).filter(ex=>ex.role==='primary_strength');
assert.ok(intensifyPrimary.length>0,'intensification simulation needs primary strength work');
for (const ex of intensifyPrimary)
  assert.notEqual(ex.progressionStyle,'wave',`4-week simulated intensification must not choose a 5+ week wave for ${ex.name}`);

// Synthetic workout history must be explicit enough to exercise M189's adaptive selector rather than
// relying on progression-style defaults. Every trained lift should have comparable exposure data.
const firstEvidence=adaptive.blocks[0].response.progressionEvidenceByExercise;
assert.ok(firstEvidence && Object.keys(firstEvidence).length>0,'simulated block response must expose per-exercise progression evidence');
for (const [id,row] of Object.entries(firstEvidence)) {
  assert.ok(row.comparableExposures>0,`${id} should have comparable synthetic exposures`);
  assert.equal(row.styleExposures,row.comparableExposures,`${id} style exposure count should match comparable block exposures`);
  assert.equal(row.rirCoverage,1,`${id} synthetic RIR coverage should reflect the actual performed-set generator`);
  assert.ok(Number.isFinite(row.e1rmSamples),`${id} should report explicit e1RM sample count`);
}
const retainedAdaptive=intensify.program.sessions.flatMap(s=>s.exercises).filter(ex=>ex.progressionSelection?.previousStyle);
assert.ok(retainedAdaptive.length>0,'adaptive simulated transition should retain before/after progression metadata');
assert.ok(retainedAdaptive.some(ex=>['adaptive','adaptive_hold','manual'].includes(ex.progressionSelection.source)),'retained simulated lifts should be re-reviewed through the adaptive selector');

// Adapt Between Blocks OFF uses the same selector contract now; it must not merely change the instruction
// string while leaving a stale progressionStyle from the previous block.
const locked=runPowerbuildingSimulation({request:{...request,seed:19402},blocks:strengthPeak,adaptBetweenBlocks:false,responseProfile:'steady'});
const lockedIntensify=locked.blocks[1];
const lockedReviewed=lockedIntensify.program.sessions.flatMap(s=>s.exercises).filter(ex=>ex.progressionSelection?.previousStyle);
assert.ok(lockedReviewed.length>0,'static simulated retarget should carry real progression review metadata');
for (const ex of lockedReviewed) {
  assert.equal(ex.progressionSelection.changed,ex.progressionSelection.previousStyle!==ex.progressionStyle,`${ex.name} static changed flag must match the actual styles`);
  if (ex.role==='primary_strength') assert.notEqual(ex.progressionStyle,'wave',`static 4-week intensification must also reject a too-long wave for ${ex.name}`);
}

// Manual method ownership must survive BOTH block generation and the weekly prescription function used
// by the actual shell. Previously a manual double choice could silently turn into wave/e1RM mid-block.
const manualRequest={...request,seed:19403,preferences:{...request.preferences,progressionStyle:'double'}};
const manualProgram=generateProgram(manualRequest,{phase:'strength_accumulation',blockWeeks:6,progressionStyle:'double'}).program;
assert.equal(manualProgram.audit.result,'pass','manual progression parity fixture must generate');
const manualPrimarySession=manualProgram.sessions.find(s=>s.exercises.some(ex=>ex.role==='primary_strength'));
assert.ok(manualPrimarySession,'manual fixture should contain a primary strength session');
for (let week=1;week<=6;week++) {
  const weekly=prescriptionForSimulationWeek(manualPrimarySession,'strength_accumulation',week,6);
  for (const ex of weekly.exercises.filter(ex=>ex.role==='primary_strength'))
    assert.equal(ex.progressionStyle,'double',`manual double must remain double in week ${week} for ${ex.name}`);
}
const manualSim=runPowerbuildingSimulation({request:manualRequest,blocks:strengthPeak,adaptBetweenBlocks:false,responseProfile:'steady'});
for (const [blockIndex,block] of manualSim.blocks.entries())
  for (const ex of block.program.sessions.flatMap(s=>s.exercises)) {
    assert.equal(ex.progressionStyle,'double',`manual double must own simulated block ${blockIndex+1}: ${ex.name}`);
    assert.equal(ex.progressionSelection?.source,'manual',`manual source must remain explicit in simulated block ${blockIndex+1}: ${ex.name}`);
  }

// Auto's established within-accumulation schedule remains intentional and separately tested. M194 only
// prevents that schedule from overriding explicit manual ownership.
const autoProgram=generateProgram({...request,seed:19404},{phase:'strength_accumulation',blockWeeks:6}).program;
const autoPrimarySession=autoProgram.sessions.find(s=>s.exercises.some(ex=>ex.role==='primary_strength' && ex.progressionStyle!=='linear'));
assert.ok(autoPrimarySession,'auto fixture should contain eligible primary strength work');
const autoWeek3=prescriptionForSimulationWeek(autoPrimarySession,'strength_accumulation',3,6);
assert.ok(autoWeek3.exercises.filter(ex=>ex.role==='primary_strength').some(ex=>ex.progressionStyle==='wave'),'Auto should retain the tested within-block strength schedule when it was not manually overridden');

const simulationSource=fs.readFileSync(new URL('../modules/next-engine/simulation.js',import.meta.url),'utf8');
assert.match(simulationSource,/nextBlockWeeks: spec\.weeks/,'adaptive simulation transitions must receive the actual target block duration');
assert.match(simulationSource,/progressionEvidenceByExercise: priorResponse\?\.progressionEvidenceByExercise/,'adaptive simulator must feed its per-lift evidence into phase transition');
assert.match(simulationSource,/retargetProgramWithoutStructuralAdaptation\(priorProgram, normalized, spec\.phase, spec\.weeks\)/,'static simulation transitions must receive target block duration');

const hypertrophy = { phase: 'hypertrophy_accumulation', label: 'Hypertrophy', weeks: 6 };
const recovery = { phase: 'recovery', label: 'Recovery', weeks: 1 };
const simulatedRecovery = runPowerbuildingSimulation({
    request: { ...request, goal: { type: 'hypertrophy', musclePriorities: {}, liftPriorities: {} } },
    blocks: [hypertrophy, recovery], adaptBetweenBlocks: true
});
assert.equal(simulatedRecovery.blocks[1].spec.phase, recovery.phase);
const simulatedWork = simulatedRecovery.blocks[0].weeks.map(row => row.prescription.weeklySets);
assert.ok(simulatedWork.at(-1) >= simulatedWork.at(-2), 'a separate recovery block should own the reduction');

for (const weeks of [5, 6, 10]) {
    const generate = deload => generateNextProgramForShell({
        config: { ...config, goal: 'hypertrophy', split: 'ulppl', days: 5, weeks, deload },
        legacyExercises: EXERCISES, seed: 265265
    }).program;
    const workSets = (program, week) => {
        const snapshot = captureShellVolumeSnapshot(program, week, EXERCISES);
        assert.ok(snapshot && !snapshot.missing);
        assert.ok(snapshot.sessions.every(session => session.estimatedMinutes <= session.maxMinutes));
        return snapshot.sessions.flatMap(session => session.exercises).reduce((sets, exercise) => sets + exercise.sets, 0);
    };
    const scheduled = generate(true);
    const standalone = generate(false);
    const scheduledVolume = Array.from({ length: weeks + 1 }, (_, i) => workSets(scheduled, i + 1));
    const standaloneVolume = Array.from({ length: weeks }, (_, i) => workSets(standalone, i + 1));
    assert.deepEqual(scheduledVolume.slice(0, weeks - 1), standaloneVolume.slice(0, -1));
    assert.ok(standaloneVolume.at(-1) < standaloneVolume.at(-2), `week ${weeks} should consolidate without separate recovery`);
    assert.ok(scheduledVolume.at(-2) >= scheduledVolume.at(-3), `week ${weeks} should remain a productive work week`);
    assert.ok(scheduledVolume.at(-1) < scheduledVolume.at(-2), `week ${weeks + 1} should be the explicit deload`);

    if (weeks === 10) {
        const source = structuredClone(scheduled);
        delete source.nextEngine.scheduledRecoveryDose;
        for (const [key, cells] of Object.entries(standalone.nextWeekPrescriptions)) {
            source.nextWeekPrescriptions[key][weeks] = cells[weeks];
        }
        const history = completedHistory(source).filter(row => row.weekIndex === 1);
        const before = structuredClone({ source, history });
        const candidate = generateNextProgramForShell({
            config: source.config, refreshSource: source, legacyExercises: EXERCISES, seed: source.seed
        }).program;
        const { staged } = reviewCompatibleProgramOptimization({
            source, candidate, history, firstWeek: 2, legacyExercises: EXERCISES,
            issuance: { issuedWeeks: [1], issuedSessions: [], inProgress: false, cycle: null }
        });
        assert.equal(workSets(staged, weeks), scheduledVolume.at(-2));
        for (const [key, cells] of Object.entries(staged.nextWeekPrescriptions)) {
            assert.deepEqual(cells[1], source.nextWeekPrescriptions[key][1]);
            assert.deepEqual(cells[weeks + 1], source.nextWeekPrescriptions[key][weeks + 1]);
        }
        assert.deepEqual(staged.schedule, source.schedule);
        assert.deepEqual({ source, history }, before);
    }
}

console.log(`PASS M194: simulator progression now mirrors production block context, carries per-lift evidence, preserves manual methods through weekly prescriptions, and keeps Auto's tested within-block schedule.`);
console.log('PASS separate recovery owns the volume reduction in simulation and in 5-, 6- and 10-week executable hypertrophy plans');


// S1 rule ledger W01–W13/T01/V01. Independent numeric fixtures use
// deliberately simple homogeneous sessions to isolate the phase factor
// from candidate selection and later volume repairs.
const phaseRules=[
 ['foundation',[.82,.91,1],[.82,.91,1],[0,0,0],[1,0,0],[1,0,0]],
 ['hypertrophy_accumulation',[.9,.99,1.08],[.9,.99,1.08],[0,0,-1],[1,1,0],[1,1,0]],
 ['mixed_accumulation',[1,.98,.96],[.92,.88,.84],[0,0,-1],[1,0,0],[1,0,0]],
 ['strength_accumulation',[1,.96,.92],[.92,.82,.72],[0,-1,-2],[1,0,0],[1,0,0]],
 ['intensification',[.95,.89,.83],[.78,.64,.50],[0,-1,-1],[0,0,0],[1,1,1]],
 ['peak',[1,.86,.72],[.9,.86,.82],[0,-1,-1],[0,0,0],[1,1,1]],
 ['maintenance',[.9,.9,.9],[.9,.9,.9],[0,0,0],[1,1,1],[1,1,1]],
 ['recovery',[.7,.7,.7],[.7,.7,.7],[0,0,0],[2,2,2],[2,2,2]]
];
const simpleRow=(role,sets=10,cap=undefined)=>({exerciseId:role==='primary_strength'?'barbell_bench':'cable_triceps',
 role,sets,workingSetCap:cap,progressionStyle:'double',progressionSelection:{source:'manual'},
 prescription:{reps:[4,8],rir:[1,2],restSeconds:role==='primary_strength'?240:90}});
let numericChecks=0;
for(const [phase,strengthFactors,accessoryFactors,repShifts,strengthRir,accessoryRir] of phaseRules){
 for(const [role,factors,rir] of [['primary_strength',strengthFactors,strengthRir],['hypertrophy_isolation',accessoryFactors,accessoryRir]]){
  const row=simpleRow(role),session={exercises:[row],maxMinutes:120};
  const frozen=JSON.stringify(session);
  for(const [i,week] of [1,2,3].entries()){
   const projected=prescriptionForSimulationWeek(session,phase,week,3);
   const actual=projected.exercises[0],strength=role==='primary_strength';
   const expectedSets=Math.max(strength?2:1,Math.round(10*factors[i]));
   assert.equal(actual.sets,expectedSets,phase+' '+role+' week '+week+' set factor');
   assert.deepEqual(actual.prescription.reps,[4,8].map(n=>n+(strength?repShifts[i]:0)));
   assert.deepEqual(actual.prescription.rir,[1,2].map(n=>n+rir[i]));
   assert.equal(actual.progressionStyle,'double');
   const clock=Math.round((420+45+35*expectedSets+(expectedSets-1)*row.prescription.restSeconds+(strength?360:0))/60);
   assert.equal(projected.estimatedMinutes,clock);
   numericChecks++;
  }
  assert.equal(JSON.stringify(session),frozen,'Numeric projection cannot mutate source rows');
 }
}
const finalHypertrophy={exercises:[simpleRow('hypertrophy_isolation')],maxMinutes:120};
assert.equal(prescriptionForSimulationWeek(finalHypertrophy,'hypertrophy_accumulation',5,5).exercises[0].sets,8);
assert.equal(prescriptionForSimulationWeek(finalHypertrophy,'hypertrophy_accumulation',5,5,{scheduledRecovery:true}).exercises[0].sets,11);
assert.equal(prescriptionForSimulationWeek({exercises:[simpleRow('primary_strength',1)],maxMinutes:120},'recovery',1,1).exercises[0].sets,2);
assert.equal(prescriptionForSimulationWeek({exercises:[simpleRow('hypertrophy_isolation',10,3)],maxMinutes:120},'foundation',1,1).exercises[0].sets,3);
const novice=prescriptionForSimulationWeek({exercises:[simpleRow('primary_strength',3)],maxMinutes:120},'peak',1,1,{experience:'novice'}).exercises[0];
assert.deepEqual(novice.prescription.rir,[2,3],'Novice compound effort floor survives projection');
const pair={exercises:[{...simpleRow('hypertrophy_isolation',3),supersetGroup:'pair'},
 {...simpleRow('hypertrophy_isolation',3),exerciseId:'cable_lateral_raise',supersetGroup:'pair'}],maxMinutes:120};
const pairView=prescriptionForSimulationWeek(pair,'maintenance',1,1);
const seconds=420+pairView.exercises.reduce((n,e)=>n+45+35*e.sets+(e.sets-1)*90,0)
 -Math.round(.75*Math.min(...pairView.exercises.map(e=>(e.sets-1)*90)));
assert.equal(pairView.estimatedMinutes,Math.round(seconds/60),'Paired time overlap is charged once');
console.log('PASS S1 independent numeric rule fixtures: '+numericChecks+' phase/role/week projections, ownership, clock, scheduled recovery and caps.');

const capacity=(days,minutes,volumeApproach='standard',responseCapacityScale=1)=>({
 schedule:{days:Array.from({length:days},()=>({maxMinutes:minutes}))},
 preferences:{volumeApproach,responseCapacityScale}});
for(const [prior,request,expected] of [
 [NaN,null,0],[15,null,0],[16,null,12],[67,null,47],[68,null,47],[94,null,47],[95,null,48],
 [129,capacity(5,90),65],[130,capacity(5,90),78],[137,capacity(5,90),83],
 [137,capacity(5,60),76],[137,capacity(4,90),69],[137,capacity(5,59),69],
 [137,capacity(5,90,'minimalist'),69],[137,capacity(5,90,'standard',.899),69],
 [137,capacity(5,90,'standard',.9),83]
])assert.equal(strengthEntryMinimumSets(prior,request),expected,'Continuity guard boundary: '+prior+' '+JSON.stringify(request));
console.log('PASS V01 continuity guard boundary, capacity, recovery and minimalist cases');

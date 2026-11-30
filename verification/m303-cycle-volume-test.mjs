import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EXERCISES } from '../modules/engine-api.js';

import { generateNextCycleForShell, convertProgramToNextCycleForShell, strengthEntryMinimumSets, phaseSessionUnderfill } from '../modules/next-engine/cycle-runtime-adapter.js';
import { generateNextProgramForShell } from '../modules/next-engine/app-shell-adapter.js';
import { captureShellVolumeSnapshot } from '../modules/next-engine/volume-repair.js';
import { auditProgram } from '../modules/next-engine/arbiter.js';
import { normalizeRequest } from '../modules/next-engine/prescription.js';
import { createExerciseMap } from '../modules/next-engine/exercise-db.js';
import { publicMevLedger, PUBLIC_MEV_REGIONS } from '../modules/next-engine/public-mev.js';

// M303: check executed weekly sets and each public muscle region, not only
// prescription metadata. These are stable seeded gym configurations previously
// represented in the generation parity oracle.
const fixtures=JSON.parse(fs.readFileSync(new URL('./m205-generation-parity-results.json',import.meta.url),'utf8')).rows;
const cases=[
  {row:2,seed:30342,label:'Upper/Lower 4 days'},
  {row:3,seed:30353,label:'ULPPL 5 days'},
  {row:12,seed:30362,label:'Prioritized 5-day muscles'}
];
const sets=p=>p.sessions.reduce((sum,day)=>sum+day.exercises.reduce((n,ex)=>n+ex.sets,0),0);
const round=n=>Math.round(n*10)/10;
const matrix=[];
for(const probe of cases){
  const config={...fixtures[probe.row].config,name:'M303 phase-dose audit',goal:'hypertrophy'};
  const authored=[
    {phase:'hypertrophy_accumulation',weeks:5},
    {phase:'strength_accumulation',weeks:5},
    {phase:'peak',weeks:probe.row===12?3:2}
  ];
  let id=0;
  const baseline=JSON.stringify({config,authored});
  const result=generateNextCycleForShell({
    templateId:'custom',config,blocks:authored,legacyExercises:EXERCISES,
    seed:probe.seed,makeId:()=>`m303-${probe.row}-${++id}`,
    adaptBetweenBlocks:true,adaptTrainingSplit:true
  });
  assert.equal(JSON.stringify({config,authored}),baseline,'Generation preserves authored data');
  const previous=result.blocks[0].nextEngine.program;
  const current=result.blocks[1].nextEngine.program;
  const before=sets(previous),after=sets(current);
  const decision=result.cycle.blockMeta[1].splitDecision;
  const exerciseMap=createExerciseMap(result.blocks[1].nextEngine.request.customExercises);
  const prior=publicMevLedger(previous.sessions,exerciseMap);
  const next=publicMevLedger(current.sessions,exerciseMap);
  assert.equal(previous.audit.result,'pass');
  assert.equal(current.audit.result,'pass');
  assert.equal(current.sessions.length,config.days,'Cycle preserves the athlete\'s weekly frequency');
  assert.equal(result.blocks[1].config.split,decision.selectedSplit);
  if(before>=16) assert.ok(after>=strengthEntryMinimumSets(before),
    `${probe.label}: strength must not cliff from ${before} to ${after} sets`);
  assert.ok(Number.isInteger(decision.regionalCarryoverPercent));
  assert.ok(decision.regionalCarryoverPercent>=0&&decision.regionalCarryoverPercent<=100);
  assert.ok(Array.isArray(decision.regionalRiskRegions));
  assert.ok(decision.regionalRiskRegions.every(r=>PUBLIC_MEV_REGIONS.includes(r)));
  const losses=PUBLIC_MEV_REGIONS.filter(region=>prior[region]>=2&&next[region]<prior[region]*.4)
    .map(region=>`${region}:${round(prior[region])}→${round(next[region])}`);
  const executable=[];
  for(const block of result.blocks.slice(1)){
    const request=normalizeRequest(block.nextEngine.request);
    const phase=block.nextEngine.program.phase;
    const weeks=[];
    const priorBlock=result.blocks[result.blocks.indexOf(block)-1];
    const exit=captureShellVolumeSnapshot(priorBlock,priorBlock.config.weeks,EXERCISES);
    assert.ok(exit&&!exit.missing,'Actual preceding phase exit must be available');
    for(let week=1;week<=block.config.weeks;week++){
      const snap=captureShellVolumeSnapshot(block,week,EXERCISES);
      assert.ok(snap&&!snap.missing,probe.label+' '+phase+' missing week '+week);
      assert.ok(snap.sessions.every(s=>s.estimatedMinutes<=s.maxMinutes),probe.label+' '+phase+' time limit');
      assert.equal(auditProgram({...block.nextEngine.program,sessions:snap.sessions,events:snap.events,muscleLedger:snap.muscleLedger},request,{skipRecoveryRealization:true}).result,'pass',probe.label+' '+phase+' week '+week+' executable audit');
      const accessories=snap.sessions.flatMap(s=>s.exercises.filter(e=>!['primary_strength','secondary_strength'].includes(e.role)));
      const practice={};
      for(const session of snap.sessions){
        const lifts=new Set(session.exercises.filter(e=>['primary_strength','secondary_strength'].includes(e.role)).flatMap(e=>Object.entries(exerciseMap.get(e.exerciseId)?.liftSpecificity??{}).filter(([,v])=>v>.45).map(([k])=>k)));
        for(const lift of lifts)practice[lift]=(practice[lift]??0)+1;
      }
      weeks.push({week,underfilledSlots:phaseSessionUnderfill(snap.sessions,request,phase),sets:sets(snap),single:accessories.filter(e=>e.sets===1).length,multi:accessories.filter(e=>e.sets>=2).length,practice,muscles:snap.muscleLedger,regions:snap.regions,days:snap.sessions.map(s=>({day:s.intent,minutes:s.estimatedMinutes,maxMinutes:s.maxMinutes,distinctExercises:new Set(s.exercises.filter(e=>e.sets>0).map(e=>e.exerciseId)).size,workingSets:s.exercises.reduce((n,e)=>n+e.sets,0),singleAccessory:s.exercises.filter(e=>!['primary_strength','secondary_strength'].includes(e.role)&&e.sets===1).length,multiAccessory:s.exercises.filter(e=>!['primary_strength','secondary_strength'].includes(e.role)&&e.sets>=2).length,exercises:s.exercises.map(e=>[e.exerciseId,e.sets,e.role])}))});
    }
    executable.push({phase,precedingExit:exit.sessions.map(s=>({day:s.intent,minutes:s.estimatedMinutes,exercises:s.exercises.map(e=>[e.exerciseId,e.sets,e.role])})),weeks});
  }
  console.log('FRESH_CYCLE_EXECUTABLE_DOSE '+JSON.stringify({case:probe.label,focus:config.focus,executable}));
  matrix.push({
    case:probe.label,hypertrophySets:before,strengthSets:after,
    retainedPct:Math.round(after/before*100),
    hypertrophySplit:previous.split.family,strengthSplit:current.split.family,
    regionalCarryoverPct:decision.regionalCarryoverPercent,
    atRisk:decision.regionalRiskRegions,largeRegionalReductions:losses,
    liftPractice:decision.liftFrequencies
  });
}
console.log('M303 generated cycle dose matrix: '+JSON.stringify(matrix,null,2));
console.log('PASS M303: longitudinal split adaptation respects working-set safety and exposes actual regional doses.');

// Conversion is a separate engine entrypoint. Check the actual preexisting
// executable roster rather than treating a newly generated hypertrophy block
// as equivalent to converting an active, possibly customized program.
{
  const cfg={...fixtures[3].config,name:'M303 converted program',goal:'hypertrophy',weeks:8};
  let id=0;
  const original=generateNextProgramForShell({
    config:cfg,legacyExercises:EXERCISES,seed:30373,
    makeId:()=>`m303-standalone-${++id}`
  }).program;
  const originalSnapshot=JSON.stringify(original);
  const converted=convertProgramToNextCycleForShell({
    program:original,templateId:'custom',
    blocks:[{phase:'strength_accumulation',weeks:5}],
    legacyExercises:EXERCISES,seed:30374,
    makeId:()=>`m303-converted-${++id}`,
    adaptBetweenBlocks:true,adaptTrainingSplit:true
  });
  assert.equal(JSON.stringify(original),originalSnapshot,
    'Converted cycle cannot mutate the active standalone program');
  assert.deepEqual(converted.currentProgram.days,original.days,
    'Converting cannot rewrite the existing exercise roster');
  const base=converted.currentProgram.nextEngine.program;
  const strength=converted.blocks[0].nextEngine.program;
  const before=sets(base),after=sets(strength);
  if(before>=16) assert.ok(after>=strengthEntryMinimumSets(before),
    `Converted strength entry cannot fall from ${before} to ${after} sets`);
  assert.equal(strength.audit.result,'pass');
  assert.equal(strength.sessions.length,base.sessions.length);
  const splitDecision=converted.cycle.blockMeta[1].splitDecision;
  assert.equal(converted.blocks[0].config.split,splitDecision.selectedSplit);
  const byDay=p=>p.sessions.map(day=>day.exercises.reduce((n,e)=>n+e.sets,0));
  console.log('M303 converted custom hypertrophy-to-strength audit: '+JSON.stringify({
    hypertrophySets:before,strengthSets:after,retainedPct:Math.round(after/before*100),
    hypertrophyDaySets:byDay(base),strengthDaySets:byDay(strength),
    sourceSplit:base.split.family,selectedSplit:strength.split.family,
    regionalTargetCoveragePct:splitDecision.regionalCarryoverPercent,
    regionalAtRisk:splitDecision.regionalRiskRegions,
    liftPractice:splitDecision.liftFrequencies
  }));
}
console.log('PASS M303: conversion preserves original roster and rejects extreme weekly volume cliffs.');

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { EXERCISES } from '../modules/engine-api.js';

import { generateNextProgramForShell, nextProgramToShellProgram } from '../modules/next-engine/app-shell-adapter.js';
import { canonicalShellSetCount, range } from '../modules/next-engine/shell-projection.js';
import { prescriptionForSimulationWeek } from '../modules/next-engine/simulation.js';
import { captureShellVolumeSnapshot, projectSingleSetCountChange, projectSetCountChanges } from '../modules/next-engine/volume-repair.js';

// M317: deterministic old-loop vs shared-session weekly projection coverage.
// Device speed varies, so only call-count/parity is a hard gate; timing is a
// diagnostic, not a fabricated phone benchmark or a flaky speed threshold.
const config=JSON.parse(fs.readFileSync(new URL('./m205-generation-parity-results.json',import.meta.url))).rows[3].config;
const built=generateNextProgramForShell({
 config:{...config,name:'M317 weekly projection cost',weeks:5},
 legacyExercises:EXERCISES,seed:31731,makeId:()=> 'm317-source'
});
const engine=built.nextProgram;
assert.equal(engine.audit.result,'pass');
const experience=config.experience==='none'||config.experience==='beginner'?'novice'
 :config.experience==='advanced'?'advanced':'intermediate';
const projection={experience};
const totalSlots=engine.sessions.reduce((n,s)=>n+s.exercises.length,0);
assert.ok(totalSlots>engine.sessions.length*2,'Measure real multi-exercise sessions');
const summaries=[];
for(const {weeks,deload,manual} of [
 {weeks:5,deload:false,manual:false},
 {weeks:10,deload:true,manual:false},
 {weeks:24,deload:true,manual:true}
]){
 const cfg={...built.program.config,weeks,deload,progression:manual?'manual':'auto'};
 const t0=performance.now();
 const result=nextProgramToShellProgram(engine,cfg,EXERCISES,()=> 'm317-'+weeks);
 const realMs=performance.now()-t0;
 let oldCalls=0, sharedCalls=0, oldChecksum=0, sharedChecksum=0;
 const oldStart=performance.now();
 for(const session of engine.sessions)for(let slot=0;slot<session.exercises.length;slot++){
  for(let week=1;week<=weeks;week++){
   const cell=prescriptionForSimulationWeek(session,engine.phase,week,weeks,projection).exercises[slot];
   oldCalls++;oldChecksum+=canonicalShellSetCount(cell.sets);
  }
  if(deload){
   const cell=prescriptionForSimulationWeek(session,'recovery',1,1,projection).exercises[slot];
   oldCalls++;oldChecksum+=canonicalShellSetCount(cell.sets);
  }
 }
 const oldMs=performance.now()-oldStart;
 const batchedStart=performance.now();
 for(const [dayIndex,session] of engine.sessions.entries()){
  const dayId=`next-${dayIndex+1}-${session.day}`;
  for(let week=1;week<=weeks+(deload?1:0);week++){
   const cellList=week>weeks
    ?prescriptionForSimulationWeek(session,'recovery',1,1,projection).exercises
    :prescriptionForSimulationWeek(session,engine.phase,week,weeks,projection).exercises;
   sharedCalls++;
   assert.equal(cellList.length,session.exercises.length);
   for(let slot=0;slot<cellList.length;slot++){
    const cell=cellList[slot],key=`${dayId}:${slot}`,saved=result.nextWeekPrescriptions[key][week];
    assert.ok(saved,`Missing executable week ${week}, day ${dayId}, slot ${slot}`);
    assert.equal(saved.sets,canonicalShellSetCount(cell.sets));
    assert.equal(saved.reps,range(cell.prescription.reps));
    assert.equal(saved.rir,range(cell.prescription.rir));
    assert.equal(saved.rest,cell.prescription.restSeconds);
    assert.equal(saved.role,cell.role);
    assert.equal(saved.tech,week>weeks?null:saved.tech,'Recovery must not retain intensity techniques');
    sharedChecksum+=saved.sets;
   }
  }
 }
 const sharedMs=performance.now()-batchedStart;
 assert.equal(sharedChecksum,oldChecksum,'Batched and per-exercise simulation must produce exactly the same sets');
 assert.equal(oldCalls,totalSlots*(weeks+(deload?1:0)));
 assert.equal(sharedCalls,engine.sessions.length*(weeks+(deload?1:0)));
 assert.ok(oldCalls>sharedCalls*2,'M317 projection must eliminate duplicate session-level simulation calls');
 assert.equal(Object.keys(result.nextWeekPrescriptions).length,totalSlots);
 if(manual)assert.ok(Object.values(result.overrides).every(o=>o.prescriptionOwners?.sets==='user'),
  'Manual set/reps/RIR ownership stays intact');
 else assert.ok(Object.values(result.overrides).every(o=>!o.prescriptionOwners),
  'Automatic prescription ownership stays with the weekly engine');
 summaries.push({weeks,deload,manual,days:engine.sessions.length,slots:totalSlots,
  naiveSimulationCalls:oldCalls,sharedSimulationCalls:sharedCalls,
  fewerSimulationsPercent:Math.round((1-sharedCalls/oldCalls)*1000)/10,
  oldLoopMs:Math.round(oldMs*10)/10,sharedLoopMs:Math.round(sharedMs*10)/10,
  fullShellProjectionMs:Math.round(realMs*10)/10});
}
console.log('M317 projection benchmark, Node CI reference (NOT actual phone): '+JSON.stringify(summaries));
console.log('PASS M317: 5-, 10- and 24-week, recovery and manual/auto projection parity with fewer simulations.');

// Prove the incremental projection has identical observable results to the
// complete projection for each day and week, including paired rows and
// ownership. Only reuse an actual transaction-local before snapshot.
const current=built.program,immutable=JSON.stringify(current);
let projectionTrials=0;
let capacityRefusals=0,capacityPasses=0;
for(let week=1;week<=current.config.weeks;week++){
 const before=captureShellVolumeSnapshot(current,week,EXERCISES);
 assert.ok(before&&!before.missing);
 for(const day of before.sessions)for(const row of day.exercises){
  for(const sets of [row.sets+1,Math.max(1,row.sets-1)]){
   const proposal=projectSingleSetCountChange(current,week,EXERCISES,day.shellDayId,row.shellSlot,sets,before);
   assert.ok(proposal,'Generated auto row is engine owned');
   assert.deepEqual(proposal.after,captureShellVolumeSnapshot(proposal.candidate,week,EXERCISES),
      'Incremental projection must match every complete weekly ledger and session');
   const guarded=projectSingleSetCountChange(current,week,EXERCISES,day.shellDayId,row.shellSlot,sets,before,null,true);
   if(proposal.after.sessions.some(s=>s.estimatedMinutes>s.maxMinutes+.001)){
    assert.equal(guarded,null,'Capacity preflight must reject exactly the original clock condition');
    capacityRefusals++;
   }else{
    assert.deepEqual(guarded,proposal,'Capacity preflight cannot change a legal full projection');
    capacityPasses++;
   }
   projectionTrials++;
  }
 }
}
assert.equal(JSON.stringify(current),immutable,'Speculative projections must preserve the source');
const manualShell=nextProgramToShellProgram(engine,{...current.config,progression:'manual'},EXERCISES,()=> 'm317-manual-edit');
// The low-level shell converter omits the normalized request and canonical program; production
// generation attaches it before calling any volume projection authority.
const manual={...manualShell,nextEngine:{...manualShell.nextEngine,request:structuredClone(current.nextEngine.request),program:structuredClone(engine)}};
const manualBefore=captureShellVolumeSnapshot(manual,1,EXERCISES);
assert.ok(manualBefore&&!manualBefore.missing,'Manual fixture must have a complete executable snapshot');
assert.equal(manual.overrides[`${manual.days[0].id}:0`]?.prescriptionOwners?.sets,'user');
assert.equal(projectSingleSetCountChange(manual,1,EXERCISES,manual.days[0].id,0,3,manualBefore),null,'Manual set ownership cannot be changed by the engine');
console.log('PASS S2 incremental set projection: '+projectionTrials+' exact full-ledger comparisons and manual ownership.');

let tradeTrials=0;
for(let week=1;week<=current.config.weeks;week++){
 const before=captureShellVolumeSnapshot(current,week,EXERCISES);
 assert.ok(before&&!before.missing);
 const positions=before.sessions.flatMap(day=>day.exercises.map(row=>({dayId:day.shellDayId,slot:row.shellSlot,sets:row.sets})));
 for(const receiver of positions){
  // Exercise both same-session and cross-session transfers, including
  // paired rows, and verify complete ordered events and all ledgers.
  const donors=[
    positions.find(d=>d.dayId===receiver.dayId&&d.slot!==receiver.slot&&d.sets>1),
    positions.find(d=>d.dayId!==receiver.dayId&&d.sets>1)
  ].filter(Boolean);
  for(const donor of donors){
   const proposal=projectSetCountChanges(current,week,EXERCISES,[
    {...receiver,sets:receiver.sets+1},{...donor,sets:donor.sets-1}
   ],before);
   assert.ok(proposal);
   assert.deepEqual(proposal.after,captureShellVolumeSnapshot(proposal.candidate,week,EXERCISES),
    'Multi-cell projection must match full ordered weekly evidence');
   assert.equal(proposal.after.events.length,before.events.length);
   const otherWeek=week===1?2:1;
   assert.deepEqual(captureShellVolumeSnapshot(proposal.candidate,otherWeek,EXERCISES),
    captureShellVolumeSnapshot(current,otherWeek,EXERCISES),'A set trade may not affect another week');
   tradeTrials++;
  }
 }
}
assert.ok(tradeTrials>=current.config.weeks*2,'Exercise both trade paths');
assert.equal(JSON.stringify(current),immutable,'Multi-cell trials cannot mutate their source');
assert.equal(projectSetCountChanges(manual,1,EXERCISES,[{dayId:manual.days[0].id,slot:0,sets:2}],manualBefore),null);
const duplicate={dayId:current.days[0].id,slot:0,sets:2};
assert.equal(projectSetCountChanges(current,1,EXERCISES,[duplicate,duplicate]),null,'Duplicate cell writes must refuse');
assert.equal(projectSetCountChanges(current,1,EXERCISES,[{...duplicate,sets:0}]),null,'Invalid set count must refuse');
console.log('PASS S2 multi-cell dose trades: '+tradeTrials+' full-ledger comparisons, isolated weeks, source immutability and invalid-write refusal.');

// Explicit over-capacity control: the clock must be enforced from the
// real projected session, not an approximation based on set count.
const capacityBefore=captureShellVolumeSnapshot(current,1,EXERCISES);
const capacityDay=capacityBefore.sessions[0],capacityRow=capacityDay.exercises[0];
const huge=projectSingleSetCountChange(current,1,EXERCISES,capacityDay.shellDayId,capacityRow.shellSlot,100,capacityBefore);
assert.ok(huge&&huge.after.sessions.some(s=>s.estimatedMinutes>s.maxMinutes+.001));
assert.equal(projectSingleSetCountChange(current,1,EXERCISES,capacityDay.shellDayId,capacityRow.shellSlot,100,capacityBefore,null,true),null);
assert.ok(capacityPasses>0);
console.log('PASS exact capacity preflight: '+capacityPasses+' legal trials, '+(capacityRefusals+1)+' refusals.');

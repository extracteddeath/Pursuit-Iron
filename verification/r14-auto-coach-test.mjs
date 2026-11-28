import assert from 'node:assert/strict';
import {generateNextCycleForShell,advanceNextCycleForShell,EXERCISES} from '../modules/engine-api.js';
import {auditProgram} from '../modules/next-engine/arbiter.js';
import {normalizeRequest} from '../modules/next-engine/prescription.js';
import {captureShellVolumeSnapshot,auditShellVolume} from '../modules/next-engine/volume-repair.js';
import {config,ids,completedHistory} from './m265-generation-fixture.mjs';
const clone=x=>JSON.parse(JSON.stringify(x));
const opts={legacyExercises:EXERCISES,seed:14001};
const check=built=>{
 const c=built.cycle;assert.equal(c.onComplete,'loop');assert.equal(c.nextEngineCycle.autoCoach.version,1);assert.equal(c.adaptExercises,true);
 assert.deepEqual(c.blockIds,built.blocks.map(p=>p.id));assert.equal(c.blockMeta.length,built.blocks.length);
 for(const [index,p] of built.blocks.entries()){
  assert.equal(p.cycleId,c.id);assert.equal(p.cycleIndex,index);assert.equal(p.days.length,c.nextEngineCycle.baseConfig.days);
  if(!c.adaptTrainingSplit)assert.equal(p.config.split,c.nextEngineCycle.baseConfig.split);
  const req=normalizeRequest(p.nextEngine.request);
  for(let week=1;week<=p.config.weeks;week++){
   const v=captureShellVolumeSnapshot(p,week,EXERCISES);assert.ok(!v.missing&&v.sessions.every(s=>s.estimatedMinutes<=s.maxMinutes));
   const audit=auditProgram({...p.nextEngine.program,sessions:v.sessions,events:v.events,muscleLedger:v.muscleLedger},req);assert.equal(audit.result,'pass',JSON.stringify({phase:p.nextEngine.program.phase,week,findings:audit.findings}));
  }
  assert.equal(auditShellVolume(p,EXERCISES).issues.length,0);
 }
};
const base={...config,name:'Auto Coach verification',session:'s90'};
const source={...base,goal:'hypertrophy',split:'auto',days:4,experience:'intermediate'};
const before=JSON.stringify(source);
const first=generateNextCycleForShell({...opts,templateId:'auto_coach',config:source,makeId:ids('r14-auto')});check(first);assert.equal(JSON.stringify(source),before);
assert.ok(first.blocks.every(p=>p.nextEngine.program.phase==='hypertrophy_accumulation'));
assert.equal(first.cycle.adaptTrainingSplit,false);assert.ok(first.cycle.nextEngineCycle.baseConfig.split!=='auto');
console.log('PASS entry: goal-based plan, auto-selected compatible split, stable across phases, immutable athlete settings');
let c=first.cycle,active=first.blocks[0],history=[];
const log=p=>{const start=Date.UTC(2025,0,1)+history.length*86400000;history.push(...completedHistory(p).map((e,i)=>({...e,date:start+i*86400000,updatedAt:start+i*86400000})));};
assert.throws(()=>advanceNextCycleForShell({cycle:c,activeProgram:active,history,legacyExercises:EXERCISES,makeId:ids('not-ready')}),e=>e.code==='NEXT_CYCLE_NOT_READY');
log(active);let advanced=advanceNextCycleForShell({cycle:c,activeProgram:active,history,legacyExercises:EXERCISES,makeId:ids('r14-next')});assert.equal(advanced.done,false);assert.equal(advanced.nextProgram.id,first.blocks[1].id);c=advanced.cycle;active=advanced.nextProgram;log(active);
const frozen=JSON.stringify({c,active,history});
advanced=advanceNextCycleForShell({cycle:c,activeProgram:active,history,legacyExercises:EXERCISES,makeId:ids('r14-round2')});assert.equal(advanced.done,true);assert.equal(advanced.cycle.done,true);assert.equal(JSON.stringify({c,active,history}),frozen);
const second=advanced.continuation;assert.ok(second);check(second);assert.equal(second.cycle.continuedFrom,c.id);assert.equal(second.cycle.nextEngineCycle.autoCoach.round,2);assert.equal(second.cycle.nextEngineCycle.baseConfig.split,c.nextEngineCycle.baseConfig.split);assert.equal(second.blocks[0].nextEngine.priorBlock.programId,active.id);assert.equal(second.blocks[0].nextEngine.priorBlock.workouts,completedHistory(active).length);assert.equal(second.blocks[0].nextEngine.cycleTemplate.adaptedFrom,active.id);assert.equal(second.blocks[0].nextEngine.cycleTemplate.preview,false);
assert.throws(()=>advanceNextCycleForShell({cycle:advanced.cycle,activeProgram:active,history,legacyExercises:EXERCISES,makeId:ids('r14-duplicate')}),e=>e.code==='NEXT_AUTO_COACH_ALREADY_COMPLETE');
assert.throws(()=>advanceNextCycleForShell({cycle:c,activeProgram:active,history,legacyExercises:EXERCISES,makeId:()=>c.id}),e=>e.code==='NEXT_CYCLE_INCOMPLETE');
console.log('PASS rollover: real completed prescriptions, original block IDs reserved within round, new round IDs distinct, history-conditioned first block, no mutation or duplicate roll');
const strength=generateNextCycleForShell({...opts,templateId:'auto_coach',config:{...base,goal:'strength',experience:'beginner',days:3,split:'full_body'},makeId:ids('r14-novice')});check(strength);assert.ok(strength.blocks.every(p=>p.nextEngine.program.phase==='strength_accumulation'));console.log('PASS novice strength: no automatic peak, fixed split');
const both=generateNextCycleForShell({...opts,seed:34410,templateId:'auto_coach',config:{...base,goal:'both',experience:'advanced',days:5,split:'ulppl',session:'s120',equipment:[...new Set([...base.equipment,'inclinebench'])],strengthPreferences:{bench_press:{priority:'primary',frequency:2,secondaryExerciseId:'paused_bench'},back_squat:{priority:'primary',frequency:2},deadlift:{priority:'excluded'}}},makeId:ids('r14-both')});check(both);assert.deepEqual(both.blocks.map(p=>p.nextEngine.program.phase),['hypertrophy_accumulation','strength_accumulation','peak']);assert.ok(both.blocks.every(p=>p.nextEngine.request.goal.liftPriorities.deadlift==='maintenance'));console.log('PASS advanced mixed goal: explicit lift preferences and excluded deadlift, stable ULPPL');
// A fatigued terminal block cannot leap directly into another round.
const tired=completedHistory(active).slice(0,5).map((_,i)=>{
 const e=clone(completedHistory(active)[0]);e.id='r14-fatigue-'+i;e.date=Date.UTC(2025,7,i+1);e.updatedAt=e.date;
 for(const lift of Object.values(e.perf)){lift.weight=140-i*10;lift.reps=1;for(const set of lift.sets){set.w=lift.weight;set.r=1;set.rir=0;set.rirReported=true;}}
 return e;
});
const inserted=advanceNextCycleForShell({cycle:c,activeProgram:active,history:tired,legacyExercises:EXERCISES,makeId:ids('r14-recovery')});
assert.equal(inserted.insertedRecovery,true);assert.equal(inserted.done,false);assert.equal(inserted.continuation,undefined);assert.equal(inserted.cycle.blockMeta[inserted.cycle.activeBlock].resumePlannedIndex,c.nextEngineCycle.plannedBlocks.length);
assert.throws(()=>advanceNextCycleForShell({cycle:inserted.cycle,activeProgram:inserted.nextProgram,history:[...tired,...completedHistory(inserted.nextProgram).slice(0,1)],legacyExercises:EXERCISES,makeId:ids('r14-premature')}),e=>['NEXT_CYCLE_NOT_READY','NEXT_CYCLE_RECOVERY_NOT_READY'].includes(e.code));
console.log('PASS terminal fatigue: existing recovery inserted before rollover, premature recovery exit rejected');

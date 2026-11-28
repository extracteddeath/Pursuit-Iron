import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateNextProgramForShell, shell } from '../modules/engine-api.js';
import { normalizeRequest } from '../modules/next-engine/prescription.js';
import { captureShellVolumeSnapshot, auditShellVolume } from '../modules/next-engine/volume-repair.js';
import { createExerciseMap } from '../modules/next-engine/exercise-db.js';
import { auditProgram, needsMixedStrengthPractice } from '../modules/next-engine/arbiter.js';
import { assessWeeklyRecovery } from '../modules/next-engine/weekly-recovery.js';
const config=JSON.parse(fs.readFileSync(new URL('./m205-generation-parity-results.json',import.meta.url))).rows[0].config;
const fixtures=[
 {split:'bro',days:6,goal:'hypertrophy',session:'s90',seed:900123,upperBack:10},
 {split:'glute_focus',days:3,goal:'both',session:'s60',seed:900128,upperBack:3,anchors:{back_squat:4,barbell_bench:3,barbell_ohp:3,conventional_deadlift:4}},
 {split:'upper_lower',days:2,goal:'both',session:'s20',seed:900030,upperBack:1,anchors:{back_squat:2}},
 {split:'phul',days:4,goal:'both',session:'s20',seed:900210,upperBack:1},
 {split:'upper_lower_alt',days:3,goal:'both',session:'s20',seed:900282,upperBack:1},
 {split:'ppl',days:6,goal:'both',session:'s20',seed:900084,upperBack:1}
];
for(const f of fixtures) {
 const {seed,upperBack,anchors,...overrides}=f;
 const input={...structuredClone(config),experience:'advanced',...overrides}; const before=JSON.stringify(input);
 const result=generateNextProgramForShell({config:input,legacyExercises:shell.EXERCISES,seed,makeId:()=>`r10-${seed}`});
 assert.equal(JSON.stringify(input),before);assert.equal(result.nextProgram.split.family,f.split);
 const req=normalizeRequest(result.request),defs=createExerciseMap(req.customExercises);
 const regional=auditShellVolume(result.program,shell.EXERCISES);
 if(upperBack!=null)assert.equal(regional.issues.length,0,JSON.stringify(regional.issues));
 for(let w=1;w<=input.weeks;w++) {
  const view=captureShellVolumeSnapshot(result.program,w,shell.EXERCISES);
  assert.ok(view&&!view.missing); assert.equal(view.sessions.length,f.days);
  assert.ok(view.sessions.every(s=>s.estimatedMinutes<=s.maxMinutes&&new Set(s.exercises.map(e=>e.exerciseId)).size===s.exercises.length));
  const p={...result.nextProgram,sessions:view.sessions,events:view.events,muscleLedger:view.muscleLedger};
  assert.equal(auditProgram(p,req).result,'pass');
  if(upperBack!=null)assert.ok(view.regions.upper_back>=upperBack-.001);
  assert.equal(needsMixedStrengthPractice(p,req,defs),false);
  const strength=view.sessions.flatMap(s=>s.exercises).filter(e=>['primary_strength','secondary_strength'].includes(e.role));
  if(anchors)assert.deepEqual(Object.fromEntries(strength.map(e=>[e.exerciseId,e.sets])),anchors);
  if(f.goal==='both')assert.ok(strength.length>0&&strength.every(e=>e.sets>=2&&e.prescription.restSeconds>=180&&!e.advancedTechnique));
  assert.equal(assessWeeklyRecovery(view.sessions,req).hardCollisions,0);
 }
 console.log('PASS',f.split,f.session,seed,'regional issues',regional.issues.map(i=>`${i.region}:${i.need}`));
}

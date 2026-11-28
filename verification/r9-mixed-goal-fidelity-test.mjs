import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateNextProgramForShell, shell } from '../modules/engine-api.js';
import { normalizeRequest } from '../modules/next-engine/prescription.js';
import { createExerciseMap } from '../modules/next-engine/exercise-db.js';
import { captureShellVolumeSnapshot } from '../modules/next-engine/volume-repair.js';
import { auditProgram, needsMixedStrengthPractice } from '../modules/next-engine/arbiter.js';
import { buildGenerationRecoveryPlan } from '../modules/next-engine/generation-recovery.js';
const fixture=JSON.parse(fs.readFileSync(new URL('./m205-generation-parity-results.json',import.meta.url))).rows[0].config;
const config={...structuredClone(fixture),split:'ppl',days:6,experience:'advanced',goal:'both',session:'s20'};
const before=JSON.stringify(config);
const result=generateNextProgramForShell({config,legacyExercises:shell.EXERCISES,seed:900084,makeId:()=> 'r9-mixed-fidelity'});
assert.equal(JSON.stringify(config),before);
const req=normalizeRequest(result.request),defs=createExerciseMap(req.customExercises);
assert.equal(result.nextProgram.split.family,'ppl');
for(let w=1;w<=config.weeks;w++){
 const v=captureShellVolumeSnapshot(result.program,w,shell.EXERCISES);
 assert.ok(v&&!v.missing);
 const program={...result.nextProgram,sessions:v.sessions,events:v.events,muscleLedger:v.muscleLedger};
 assert.equal(needsMixedStrengthPractice(program,req,defs),false);
 assert.equal(auditProgram(program,req).result,'pass');
 const strength=v.sessions.flatMap(s=>s.exercises).filter(e=>['primary_strength','secondary_strength'].includes(e.role));
 assert.ok(strength.length>0&&strength.every(e=>e.sets>=2&&e.prescription.restSeconds>=180&&!e.advancedTechnique));
 assert.ok(v.sessions.every(s=>s.estimatedMinutes<=20));
 // Ordinary assistance is not an authorized strength prescription.
 const without={...program,sessions:program.sessions.map(s=>({...s,exercises:s.exercises.map(e=>['primary_strength','secondary_strength'].includes(e.role)?{...e,role:'hypertrophy_compound'}:e)}))};
 assert.equal(needsMixedStrengthPractice(without,req,defs),true);
 const findings=auditProgram(without,req).findings;
 assert.ok(findings.some(f=>f.code==='MIXED_STRENGTH_PRACTICE_MISSING'&&f.severity==='major'));
 const recovery=buildGenerationRecoveryPlan({findings},req);
 assert.ok(recovery.suggestions.some(s=>s.code==='increase_time'));
 assert.equal(needsMixedStrengthPractice({...without,phase:'hypertrophy_accumulation'},req,defs),false,'hypertrophy block in a cycle is not a mixed block');
 const insufficient={...program,sessions:program.sessions.map(s=>({...s,exercises:s.exercises.map(e=>({...e,sets:1}))}))};
 assert.equal(needsMixedStrengthPractice(insufficient,req,defs),true,'single-set placeholder cannot satisfy mixed goal');
}
console.log('PASS R9: six actual compact mixed work weeks, goal fidelity, preserved split, time/rest, invalid strength-role and recovery suggestions.');

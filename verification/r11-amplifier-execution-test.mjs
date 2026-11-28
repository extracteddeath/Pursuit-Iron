import assert from 'node:assert/strict';
import fs from 'node:fs';
import {generateNextProgramForShell,EXERCISES} from '../modules/engine-api.js';
import {captureShellVolumeSnapshot} from '../modules/next-engine/volume-repair.js';
import {generatedTechniqueEligible} from '../modules/next-engine/techniques.js';
import {createExerciseMap} from '../modules/next-engine/exercise-db.js';
import {phasePolicyFor} from '../modules/next-engine/phase-policy.js';
const fixtures=JSON.parse(fs.readFileSync(new URL('./m205-generation-parity-results.json',import.meta.url))).rows;
let checked=0,amp=0;
for(const i of [7,12]) {
 const f=fixtures[i];const r=generateNextProgramForShell({config:f.config,legacyExercises:EXERCISES,seed:f.seed,makeId:()=>`r11-amp-${i}`});
 const defs=createExerciseMap(r.request.customExercises),phase=r.nextProgram.phase,budget=phasePolicyFor(phase).advancedTechniqueBudget;
 const sessions=[r.nextProgram.sessions,...Array.from({length:f.config.weeks},(_,j)=>captureShellVolumeSnapshot(r.program,j+1,EXERCISES).sessions)];
 for(const week of sessions){let n=0;for(const day of week)for(const [j,e] of day.exercises.entries())if(e.advancedTechnique){assert.ok(generatedTechniqueEligible(day.exercises,j,defs,r.request.athlete.experience),`${i} ${day.name} ${e.exerciseId}`);n++;}assert.ok(n<=budget);amp+=n;checked++;}
}
assert.ok(amp>0,'Positive amplifier fixture required');
console.log(`PASS R11: ${checked} real generated base/executable week schedules, ${amp} permitted amplifier occurrences, no excess local overlap.`);

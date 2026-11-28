import assert from 'node:assert/strict';
import {prescriptionForSimulationWeek} from '../modules/next-engine/simulation.js';
const session={exercises:[{exerciseId:'barbell_bench',role:'primary_strength',sets:4,prescription:{reps:[4,6],rir:[2,3],restSeconds:240}},{exerciseId:'db_curl',role:'hypertrophy_isolation',sets:1,prescription:{reps:[10,12],rir:[1,2],restSeconds:90}}]};
const before=JSON.stringify(session);
for(const phase of ['strength_accumulation','mixed_accumulation'])for(let week=1;week<=6;week++){
 const projected=prescriptionForSimulationWeek(session,phase,week,6);
 assert.equal(projected.exercises[0].sets,4,`${phase} week ${week} lost strength anchor sets to rounding`);
 assert.equal(projected.exercises[0].prescription.restSeconds,240);
 assert.equal(projected.exercises[1].sets,1);
}
assert.equal(JSON.stringify(session),before,'Projection mutated base prescription');
const peakSets=prescriptionForSimulationWeek(session,'peak',6,6).exercises[0].sets;
assert.ok(peakSets>=2&&peakSets<4,'Peak remains intentionally tapered');
console.log('PASS R7: independent strength set rounding protects accumulation anchors without disabling peak taper');

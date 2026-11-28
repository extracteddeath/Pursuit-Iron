import assert from 'node:assert/strict';
import { EXERCISES, generateNextProgramForShell, generateNextCycleForShell, queueAutoCoachNextRoundSettings,
    autoCoachNextRoundSettings, cycleRoadmapForReview, compareProgramRefresh, previewStandaloneProgramRefresh,
    markUserPrescriptionOverride } from '../modules/engine-api.js';
import { config, ids } from './m265-generation-fixture.mjs';
const options = { config, legacyExercises: EXERCISES, seed: 265265 };
const original = generateNextProgramForShell({...options, makeId: ids('refresh-original')}).program;
const key = original.days[0].id + ':0';
const source = {...original, overrides:{...original.overrides,
    [key]: markUserPrescriptionOverride(original.overrides[key], 'sets', 1)}};
const frozen = JSON.stringify(source);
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

import assert from 'node:assert/strict';
import { EXERCISES, generateNextProgramForShell, generateNextCycleForShell, queueAutoCoachNextRoundSettings,
    autoCoachNextRoundSettings, cycleRoadmapForReview, compareProgramRefresh, previewStandaloneProgramRefresh,
    markUserPrescriptionOverride, getNextShellCell, reviewRemainingProgramRefresh, remainingRefreshIsCurrent, stageRemainingRefreshRevision } from '../modules/engine-api.js';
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

const issued = {issuedWeeks:[1,2],inProgress:false};
const history = [{id:'logged-week-2',programId:original.id,weekIndex:2}];
const manual = {...original,overrides:{...original.overrides,
    [key]:markUserPrescriptionOverride(original.overrides[key],'rest',
        getNextShellCell(original,original.days[0],0,3).rest)}};
const candidateBefore = JSON.stringify(candidate);
const remaining = reviewRemainingProgramRefresh({source:manual,candidate,firstWeek:3,
    history,issuance:issued,legacyExercises:EXERCISES});
assert.equal(remaining.scope,'remaining');
assert.equal(remaining.protectManual,true);
assert.deepEqual(remaining.weeks.map(w=>w.before.week),[3,4,5,6]);
assert.equal(JSON.stringify(candidate),candidateBefore);
assert.ok(remaining.weeks.every(w=>!w.changesUserOwnedFields));
assert.ok(remaining.weeks.every(w=>w.after.sessions[0].exercises[0].userOwnedFields.includes('rest')));
assert.equal(remainingRefreshIsCurrent(remaining,{source:manual,history,issuance:issued}),true);
assert.equal(remainingRefreshIsCurrent(remaining,{source:manual,history:[...history,{id:'later',programId:manual.id,weekIndex:3}],issuance:issued}),false);
assert.equal(remainingRefreshIsCurrent(remaining,{source:manual,history,issuance:{...issued,inProgress:true}}),false);
for (const input of [
    {firstWeek:2},
    {issuance:{...issued,inProgress:true}},
    {issuance:{...issued,issuedWeeks:[1,2,3]}},
    {history:[...history,{programId:manual.id,weekIndex:3}]},
    {history:[{programId:manual.id}]}
]) assert.throws(()=>reviewRemainingProgramRefresh({source:manual,candidate,firstWeek:3,history,
    issuance:issued,legacyExercises:EXERCISES,...input}));
console.log('PASS remaining refresh protection and freshness');

const stage = stageRemainingRefreshRevision(remaining,{source:manual,history,issuance:issued,legacyExercises:EXERCISES});
assert.equal(stage.id,manual.id);
assert.deepEqual(stage.days,manual.days);
assert.deepEqual(stage.overrides,manual.overrides);
assert.deepEqual(stage.nextEngine,manual.nextEngine);
for (const slot of Object.keys(manual.nextWeekPrescriptions))
    for (const week of [1,2]) assert.deepEqual(stage.nextWeekPrescriptions[slot][week],manual.nextWeekPrescriptions[slot][week]);
assert.throws(()=>stageRemainingRefreshRevision(remaining,{source:manual,history,issuance:{...issued,inProgress:true},legacyExercises:EXERCISES}));
const tampered = {...remaining,candidate:{...remaining.candidate,name:'unreviewed change'}};
assert.equal(remainingRefreshIsCurrent(tampered,{source:manual,history,issuance:issued}),false);
assert.throws(()=>stageRemainingRefreshRevision(tampered,{source:manual,history,issuance:issued,legacyExercises:EXERCISES}));
console.log('PASS same-roster revision staging, earlier weeks and candidate integrity');

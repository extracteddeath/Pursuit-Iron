import assert from 'node:assert/strict';
import { EXERCISES, generateNextCycleForShell, normalizeHistoryEntries, autoCoachAdvanceSource, analyzeShellHistoryForNextEngine } from '../modules/engine-api.js';
import { config, ids, completedHistory } from './m265-generation-fixture.mjs';
// A correction's save timestamp does not turn an older training exposure into
// the most recent performed exposure. The existing canonical History owner must
// resolve duplicate revisions before chronological coaching analysis.
const {cycle,blocks}=generateNextCycleForShell({templateId:'auto_coach',config:{...config,goal:'hypertrophy',experience:'beginner',days:2,split:'full_body',session:'s90'},seed:14001,legacyExercises:EXERCISES,makeId:ids('r19-chrono')});
const current=blocks[0],history=completedHistory(current);
const early=history[0],last=history.at(-1),revised=structuredClone(early);
revised.updatedAt=last.date+86400000;
const perf=Object.values(revised.perf)[0];perf.sets[0].r+=1;
const lateBackfill=structuredClone(history[1]);lateBackfill.id="r19-late-backfill";lateBackfill.date=last.date+86400000*2;lateBackfill.updatedAt=lateBackfill.date;
const corrected=[...history,revised,lateBackfill];
const normal=normalizeHistoryEntries(corrected,current.id);
assert.equal(normal.entries.length,history.length+1);
assert.deepEqual(normal.entries[0],revised,'a late-saved correction stays in performed-date order');
assert.deepEqual(normal.entries.at(-1),lateBackfill,'a later-performed backfill is the latest actual exposure');
const analysis=analyzeShellHistoryForNextEngine(current,corrected,EXERCISES);
assert.equal(analysis.workoutCount,history.length+1);
assert.equal(analysis.workouts[0].historyId,revised.id);
assert.equal(analysis.workouts.at(-1).historyId,lateBackfill.id);
assert.ok(analysis.workouts.every((w,i,a)=>i===0||w.completedAt>=a[i-1].completedAt));
assert.equal(analysis.excludedHistoryEntries.filter(e=>e.reason==='duplicate_identity').length,1);
assert.notEqual(autoCoachAdvanceSource(cycle,blocks,history),autoCoachAdvanceSource(cycle,blocks,corrected),'a correction or backfill invalidates previously reviewed transitions');
assert.equal(autoCoachAdvanceSource(cycle,blocks,corrected),autoCoachAdvanceSource(structuredClone(cycle),structuredClone(blocks),structuredClone(corrected)),'review source deterministic across a cold copy');
console.log('PASS corrected history revisions and later-performed backfill stay in factual chronology; Auto Coach stale review source changes.');

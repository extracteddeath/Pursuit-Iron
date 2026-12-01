import assert from 'node:assert/strict';
import { mergeStandaloneIntoGeneratedCycle, cycleProgress, planOverview, computeCell, volumeAudit, weeklyVolume } from '../modules/engine-api.js';
import { combineRefreshUndoBoundaries, refreshUndoAllowed, reviewScheduledDeloadRemoval, stageScheduledDeloadRemoval } from '../modules/next-engine/program-refresh-review.js';

import { currentProgram, generatedCycle, savedPrograms, staleCycle } from './m215-cycle-duration-fixture.mjs';
import { programWorkingWeeks, cycleBlockMetadata } from '../modules/program-duration.js';

const before = structuredClone({ currentProgram, generatedCycle, savedPrograms, staleCycle });
const merged = mergeStandaloneIntoGeneratedCycle(currentProgram, structuredClone(generatedCycle));
assert.deepEqual(merged.cycle.blockMeta.map(m => m.weeks), [10, 5, 3],
    'converting an existing ten-week custom program must not advertise the template entry length of six');
assert.deepEqual(merged.cycle.nextEngineCycle.plannedBlocks.map(m => m.weeks), [10, 5, 3]);
assert.equal(merged.currentProgram.config.weeks, 10);
assert.deepEqual(merged.currentProgram.days, currentProgram.days);
assert.deepEqual(merged.currentProgram.overrides, currentProgram.overrides);
assert.equal(computeCell(merged.currentProgram, merged.currentProgram.days[0], 'lat-raise', 2, 8).tech,
    computeCell(currentProgram, currentProgram.days[0], 'lat-raise', 2, 8).tech,
    'duration repair must retain the actual ten-week intensifier schedule');

const progress = cycleProgress(staleCycle, savedPrograms, [], {
    cycle: staleCycle, weekIndex: 8, isDeload: false
});
assert.deepEqual(progress.blocks.map(b => b.weeks), [10, 5, 3]);
assert.deepEqual(progress.blocks.map(b => b.range), [[1, 11], [12, 16], [17, 19]], 'deload is a separate calendar week');
assert.equal(progress.totalWeeks, 19);
assert.equal(progress.curWeek, 8);
assert.match(progress.blocks[0].note, /10 weeks/);
assert.equal(cycleProgress(staleCycle, [], []).blocks[0].weeks, 6, 'metadata remains the fallback for an unavailable program');
assert.equal(programWorkingWeeks({ weeks: 6, config: { weeks: '10' } }), 10);
assert.equal(programWorkingWeeks({ weeks: 5, config: { weeks: 0 } }), 5);
for (const weeks of [1, 2, 3, 7, 9, 12]) assert.equal(programWorkingWeeks({ weeks }), weeks, `existing ${weeks}-week plans must retain their duration`);
assert.deepEqual(cycleBlockMetadata(staleCycle, [...savedPrograms].reverse()).map(b => b.weeks), [10, 5, 3], 'lookup must follow ids rather than program list order');

const overview = planOverview(savedPrograms[0], 8, staleCycle, [], savedPrograms);
assert.deepEqual(overview.phases.map(p => p.weeks), [10, 5, 3]);
assert.deepEqual(overview.phases.map(p => [p.weekFrom, p.weekTo]), [[1, 11], [12, 16], [17, 19]]);
assert.deepEqual({ currentProgram, generatedCycle, savedPrograms, staleCycle }, before, 'all duration reads and conversion must leave inputs unchanged');

const owner={...staleCycle,done:false,startedAt:1791388800000};
const source={...savedPrograms[0],nextWeekPrescriptions:{'upper-duration:0':{10:{sets:4},11:{sets:2}}}};
const saved=[source,...savedPrograms.slice(1)];
const history=[{programId:source.id,weekIndex:9,dayId:source.days[0].id}];
const context={programId:source.id,saved,cycles:[owner],history,drafts:{},inProgress:false,legacyExercises:[]};
const evidence=structuredClone(context);
const review=reviewScheduledDeloadRemoval(context);
assert.deepEqual([review.recoveryWeek,review.beforeWeeks,review.afterWeeks],[11,11,10]);
const staged=stageScheduledDeloadRemoval(review,context);
const nextSaved=[staged.program,...saved.slice(1)];
const previous=cycleProgress(owner,saved), next=cycleProgress(staged.cycle,nextSaved);
assert.deepEqual(next.blocks.map(block=>block.range),[[1,10],[11,15],[16,18]]);
assert.deepEqual(review.successor,{programId:saved[1].id,beforeWeek:12,afterWeek:11,
    beforeDate:previous.blocks[1].dates[0],afterDate:next.blocks[1].dates[0]});
assert.deepEqual(staged.program.nextWeekPrescriptions,{'upper-duration:0':{10:{sets:4}}});
assert.deepEqual(staged.program.days,source.days);
assert.deepEqual(context,evidence);
const onDisk=JSON.parse(JSON.stringify(staged));
assert.equal(cycleProgress(onDisk.cycle,[onDisk.program,...saved.slice(1)]).totalWeeks,18);
assert.ok(refreshUndoAllowed(staged.program,onDisk.undoBoundary,history,false));
assert.ok(refreshUndoAllowed(staged.program,combineRefreshUndoBoundaries([onDisk.undoBoundary]),history,false));
assert.equal(refreshUndoAllowed(staged.program,onDisk.undoBoundary,[...history,{...history[0],id:'new',weekIndex:1}],false),false,
    'logging the start of another pass blocks restoring the old calendar');
assert.equal(refreshUndoAllowed(staged.program,onDisk.undoBoundary,[...history,{programId:saved[1].id,id:'next'}],false),false,
    'issuing the next phase blocks restoring its old start');
const standalone={...source,cycleId:null};
assert.equal(reviewScheduledDeloadRemoval({...context,saved:[standalone],cycles:[]}).successor,null);
assert.throws(()=>stageScheduledDeloadRemoval(review,{...context,history:[...history,{...history[0],weekIndex:10}]}),/changed/);
assert.throws(()=>stageScheduledDeloadRemoval(review,{...context,history:[...history,{...history[0],weekIndex:11}]}),/has started/);
assert.throws(()=>stageScheduledDeloadRemoval(review,{...context,history:[{...history[0],dayId:'unresolved'}]}),/cannot be verified/);
assert.throws(()=>stageScheduledDeloadRemoval(review,{...context,inProgress:true}),/active workout/);
assert.throws(()=>stageScheduledDeloadRemoval(review,{...context,drafts:{[source.id]:{}}}),/program draft/);
assert.throws(()=>stageScheduledDeloadRemoval(review,{...context,saved:[{...source,config:{...source.config,endless:true}},...saved.slice(1)]}),/adaptive programming/);
assert.throws(()=>stageScheduledDeloadRemoval(review,{...context,cycles:[{...owner,nextEngineCycle:{...owner.nextEngineCycle,autoCoach:{version:1}}}]}),/adaptive programming/);
assert.throws(()=>stageScheduledDeloadRemoval(review,{...context,history:[...history,{programId:saved[1].id,weekIndex:1}]}),/upcoming block/);
console.log('PASS protected fixed-program deload removal and cycle calendar staging');
console.log('PASS M215 cycle duration: ten-week standalone conversion, stale saved metadata, calendar/deload/phase ranges, future 5/3-week blocks and custom intensifier schedule agree.');

// A selected-week check is not a peak-week repair, and a scheduled deload has no normal work-week floor.
for (const week of [1, 9, 10]) {
    const audit = volumeAudit(currentProgram, week), volume = weeklyVolume(currentProgram, week);
    for (const issue of audit.issues) assert.equal(issue.v, volume[issue.part] || 0);
}
assert.deepEqual(volumeAudit(currentProgram, 11), { issues: [], volBias: {}, recovery: true });
assert.deepEqual(volumeAudit(currentProgram, 10), volumeAudit(currentProgram));
console.log('PASS selected-week volume check and intentional deload scope');

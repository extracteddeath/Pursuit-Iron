import assert from 'node:assert/strict';
import fs from 'node:fs';
import { historyNumber, normalizeHistoryEntries, normalizeHistoryRevisions, progressionExposureContext, resolveHistoryDayIndex, historyExerciseMatches } from '../modules/next-engine/history-contract.js';
import { deriveTieredLinearState } from '../modules/next-engine/percentage-protocols.js';
import { evaluateWorkoutProgression } from '../modules/next-engine/performance.js';
import { EXERCISES, EX_BY_ID, prescribeSets, sessionSuggestion, loggedWorkoutPerformance, dayPerfFor, lastDayPerf, snapshotNextShellPrescription } from '../modules/engine-api.js';

import { generateNextProgramForShell } from '../modules/next-engine/app-shell-adapter.js';
import { analyzeShellHistoryForNextEngine, nextWorkoutSuggestionForShell } from '../modules/next-engine/workout-history-adapter.js';
import { progressionHistoryForProgram, customExerciseHistory, customExerciseReferenceHistory, muscleRecoveryUncached } from '../modules/training-domain/prescriptions.js';
import { buildLifterModel, computeLevel, computeMilestones, deloadAdvice, exRecords, exerciseSeries, exerciseTrends, filterWorkoutHistory, groupSessionsByCycle, groupSessionsByMonth } from '../modules/training-domain/analytics.js';

for (const value of [true, false, [], [15], {}, { valueOf: () => 15 }, Symbol('load')])
    assert.equal(historyNumber(value), null);
for (const value of [0, 15, '15', ' 15 ']) assert.equal(historyNumber(value), Number(value));
const old = { id: 'same', programId: 'p', date: 1, updatedAt: 'invalid', perf: {} };
const edited = { ...old, date: 2, updatedAt: NaN, perf: { lift: { sets: [] } } };
for (const entries of [[old, edited], [edited, old]])
    assert.equal(normalizeHistoryEntries(entries, 'p').entries[0], edited);
assert.equal(normalizeHistoryEntries([{ ...old, updatedAt: 3 }, edited], 'p').entries[0].date, 1);

const shellHistoryAdapterSource = fs.readFileSync(new URL('../modules/next-engine/workout-history-adapter.js', import.meta.url), 'utf8');
assert.match(shellHistoryAdapterSource, /function latestShellEntries\(/,
    'shell progression/reference lookup must share one canonical normalized-history pass');
assert.doesNotMatch(shellHistoryAdapterSource, /latestComparableShellEntry|latestShellReferenceEntry/,
    'separate comparable/reference normalization paths must not return');
assert.match(shellHistoryAdapterSource, /function latestShellEntries\(history, program, legacyId, day, normalizedHistory = null, nextId\)/,
    'shell latest/reference selection must accept an already-normalized history context');
assert.match(shellHistoryAdapterSource, /const normalizedHistory = normalizeHistoryEntries\(comparableHistory, program\.id\)/,
    'machine-scoped and legacy suggestions must normalize the SAME history set used for progression');
assert.match(shellHistoryAdapterSource, /analyzeShellHistoryForNextEngine\(program, comparableHistory, legacyExercises, \{ normalizedHistory, unit: evaluationUnit, machineScoped:!!machineScoped \}\)/,
    'one suggestion must pass its same machine-scoped normalized history into full engine analysis');
assert.match(shellHistoryAdapterSource, /historyForMachineRecommendation\(history,/,
    'physical machine progression cannot borrow sets from a different stack or gym');
assert.match(shellHistoryAdapterSource, /options\.normalizedHistory \?\? normalizeHistoryEntries\(history, program\.id\)/,
    'full history analysis must reuse supplied canonical normalization and retain standalone fallback');
assert.match(shellHistoryAdapterSource, /semanticStartingReferenceForShell\(program, history, day, nextId, cell, \{ normalizedHistory, unit: evaluationUnit \}\)/,
    'semantic starting-reference fallback must reuse the suggestion canonical history');
assert.match(shellHistoryAdapterSource, /\(options\.normalizedHistory \?\? normalizeHistoryEntries\(history, program\.id\)\)\.entries\.filter/,
    'semantic starting-reference lookup must retain standalone normalization fallback');
const prescriptionHistorySource = fs.readFileSync(new URL('../modules/training-domain/prescriptions.js', import.meta.url), 'utf8');
assert.match(prescriptionHistorySource, /function customExerciseHistoryRefs\(/,
    'custom comparable/reference history must share one canonical same-program revision pass');
assert.match(prescriptionHistorySource, /function customExerciseHistory\(program, day, id, history\) \{\s*return customExerciseHistoryRefs\(program, day, id, history\)\.comparable;\s*\}/,
    'custom comparable compatibility export must delegate to the canonical lookup');
assert.match(prescriptionHistorySource, /function customExerciseReferenceHistory\(program, id, history\) \{\s*return customExerciseHistoryRefs\(program, null, id, history\)\.reference;\s*\}/,
    'custom reference compatibility export must delegate to the canonical lookup');
assert.match(prescriptionHistorySource, /function adaptiveProgressionContext\(/,
    'adaptive style selection must build one scoped history/stall context per decision');
assert.match(prescriptionHistorySource, /plateauSessions\(history, ex\.id, dayId, STALL_WINDOW, program, scopedHistory\)/,
    'stall detection must reuse an already-normalized program history when supplied');
assert.match(prescriptionHistorySource, /styleOverride\(program, ex, isPrimary, weekIndex, perf, history, dayId, adaptiveN\)/,
    'next-engine style override must reuse the precomputed adaptive context');
assert.match(prescriptionHistorySource, /styleOverride\(program, ex, isPrimary, weekIndex, perf, history, dayId, adaptive\)/,
    'legacy/custom style override must reuse the precomputed adaptive context');
assert.match(prescriptionHistorySource, /effortCalibration\(canonicalHistory, \{ normalizedHistory: canonicalHistory \}\)/,
    'recovery effort calibration must reuse the already-normalized revision set');
assert.match(prescriptionHistorySource, /personalRecoveryHours\(canonicalHistory, part, clockHours, \{ normalizedHistory: canonicalHistory \}\)/,
    'per-muscle recovery fitting must reuse the same normalized revision set');
assert.match(prescriptionHistorySource, /options\.normalizedHistory \?\? normalizeHistoryRevisions\(history\)\.entries/,
    'recovery helpers must retain standalone canonicalization fallback');
const duplicateDays = [
    { id: 'a', label: 'Repeat', exercises: ['lift'] },
    { id: 'b', label: 'Repeat', exercises: ['lift'] }
];
assert.equal(resolveHistoryDayIndex(duplicateDays, { dayId: 'b', dayLabel: 'Repeat', perf: { lift: {} } }), 1,
    'an exact persisted day id always wins');
assert.equal(resolveHistoryDayIndex(duplicateDays, { dayId: 'retired', dayLabel: 'Repeat', perf: { lift: {} } }), -1,
    'a stale id plus duplicate label must not guess between identical day occurrences');
const distinguishableDays = [
    { id: 'a', label: 'Repeat', exercises: ['lift', 'row'] },
    { id: 'b', label: 'Repeat', exercises: ['press'] }
];
assert.equal(resolveHistoryDayIndex(distinguishableDays, { dayId: 'retired', dayLabel: 'Repeat', perf: { row: {} } }), 0,
    'legacy label fallback may reattach when the logged roster uniquely identifies one duplicate-label day');
assert.equal(resolveHistoryDayIndex(distinguishableDays, { perf: { press: {} } }), 1,
    'pre-label legacy history may reattach only when its complete logged roster identifies exactly one day');
assert.equal(resolveHistoryDayIndex(duplicateDays, { perf: { lift: {} } }), -1,
    'pre-label history with a movement repeated across days remains unresolved');

const revisionDay = { id: 'revision-day', label: 'Revision', exercises: ['lift'] };
const revisionProgram = { id: 'revision-program', days: [revisionDay] };
const staleRevision = { id: 'revision-workout', programId: revisionProgram.id, dayId: revisionDay.id,
    date: 1000, updatedAt: 1100, unit: 'lb', perf: { lift: { weight: 100, reps: 10, sets: [{ w: 100, r: 10 }] } } };
const editedRevision = { ...staleRevision, updatedAt: 1200,
    perf: { lift: { weight: 80, reps: 8, sets: [{ w: 80, r: 8 }] } } };
for (const revisions of [[staleRevision, editedRevision], [editedRevision, staleRevision]]) {
    const scoped = progressionHistoryForProgram(revisionProgram, revisions);
    assert.equal(scoped.length, 1, 'adaptive progression must count one persisted workout identity once');
    assert.equal(scoped[0].perf.lift.weight, 80, 'adaptive progression must use the newest workout revision');
    assert.equal(customExerciseHistory({ ...revisionProgram, custom: true }, revisionDay, 'lift', revisions)?.perf?.lift?.weight, 80,
        'custom comparable history must use the newest same-program revision');
    assert.equal(customExerciseReferenceHistory({ ...revisionProgram, custom: true }, 'lift', revisions)?.perf?.lift?.weight, 80,
        'custom starting reference must prefer the newest canonical same-program revision');
}

const crossProgramRevision = { ...editedRevision, programId: 'other-program' };
assert.equal(normalizeHistoryRevisions([staleRevision, editedRevision, crossProgramRevision]).entries.length, 2,
    'global revision normalization must keep identical row ids from different programs independent');

for (const revisions of [[staleRevision, editedRevision], [editedRevision, staleRevision]]) {
    const records = exRecords(revisions, 'lift', 'lb');
    assert.equal(records.maxWeight?.w, 80,
        'exercise records must ignore a stale heavier revision after the persisted workout was edited');
    const series = exerciseSeries(revisions, 'lift', 'e1rm', 'all', 2_000_000);
    assert.equal(series.sessions, 1,
        'exercise series must render one point per canonical persisted workout revision');
    assert.equal(series.points[0]?.top, 80,
        'exercise series must reflect the newest edited workout revision, not stale values');
}

const canonicalMilestones = computeMilestones([editedRevision], { unit: 'lb' });
for (const revisions of [[staleRevision, editedRevision], [editedRevision, staleRevision]]) {
    const milestones = computeMilestones(revisions, { unit: 'lb' });
    assert.deepEqual(milestones, canonicalMilestones,
        'milestones must not count a superseded revision as another workout, PR opportunity, set, rep or volume exposure');
    assert.deepEqual(computeLevel(revisions, milestones), computeLevel([editedRevision], canonicalMilestones),
        'level XP must count one canonical persisted workout rather than every stale revision');
}

for (const revisions of [[staleRevision, editedRevision], [editedRevision, staleRevision]]) {
    const filtered = filterWorkoutHistory(revisions, [], '', 'all', 'all', 2_000_000);
    assert.equal(filtered.length, 1,
        'Log search must show one canonical row for one persisted workout identity');
    assert.equal(filtered[0].perf.lift.weight, 80,
        'Log search must show the newest edited revision');
    const byCycle = groupSessionsByCycle(revisions, [], [], 'lb');
    assert.equal(byCycle.length, 1);
    assert.equal(byCycle[0].count, 1,
        'cycle/program Log grouping must not inflate session counts with stale revisions');
    assert.equal(byCycle[0].items[0].perf.lift.weight, 80,
        'cycle/program Log grouping must retain the newest revision');
    const byMonth = groupSessionsByMonth(revisions, 'lb');
    assert.equal(byMonth.length, 1);
    assert.equal(byMonth[0].count, 1,
        'monthly Log grouping must not inflate session counts with stale revisions');
}

const recoveryExercise = EXERCISES.find(ex => ex?.id && ['chest','lats','upper_back','shoulders','biceps','triceps','quads','hamstrings','glutes','lower_back','adductors','abductors','calves','abs','traps','forearms','neck'].includes(ex.part));
assert.ok(recoveryExercise, 'recovery revision regression needs one catalog exercise with a canonical muscle part');
const fixedNow = 10_000_000;
const recoveryDate = fixedNow - 3_600_000;
const recoveryBase = { id: 'recovery-revision', programId: 'recovery-program', dayId: 'recovery-day',
    date: recoveryDate, unit: 'lb' };
const recoveryStale = { ...recoveryBase, updatedAt: recoveryDate + 1,
    perf: { [recoveryExercise.id]: { sets: [{ w: 50, r: 10, rir: 4, tr: 2 }] } } };
const recoveryEdited = { ...recoveryBase, updatedAt: recoveryDate + 2,
    perf: { [recoveryExercise.id]: { sets: Array.from({ length: 8 }, () => ({ w: 50, r: 10, rir: 0, tr: 2 })) } } };
const originalNow = Date.now;
try {
    Date.now = () => fixedNow;
    const forward = muscleRecoveryUncached([recoveryStale, recoveryEdited]);
    const reverse = muscleRecoveryUncached([recoveryEdited, recoveryStale]);
    assert.deepEqual(forward, reverse,
        'recovery/readiness must be independent of stale-vs-edited revision array order');
    const row = forward.find(item => item.part === recoveryExercise.part);
    assert.ok(row && row.sets > 6,
        'recovery/readiness must reflect the newest hard edited exposure, not the stale easy revision');
} finally {
    Date.now = originalNow;
}

const decisionExercises = EXERCISES.filter(ex => ex?.id && EX_BY_ID[ex.id]).slice(0, 2);
assert.equal(decisionExercises.length, 2, 'decision revision regression needs two catalog exercises');
const decisionHistory = [];
for (let i = 2; i >= 0; i--) {
    const date = 2_000_000 + i * 86_400_000;
    const currentReps = 8 + (2 - i) * 2;
    const perf = Object.fromEntries(decisionExercises.map(ex => [ex.id, {
        weight: 50, reps: currentReps, sets: [{ w: 50, r: currentReps, rir: 1, tr: 2 }]
    }]));
    const current = { id: `decision-${i}`, programId: 'decision-program', dayId: 'decision-day',
        date, updatedAt: date + 2, unit: 'lb', perf };
    const stalePerf = Object.fromEntries(decisionExercises.map(ex => [ex.id, {
        weight: 50, reps: currentReps + 1, sets: [{ w: 50, r: currentReps + 1, rir: 1, tr: 2 }]
    }]));
    const stale = { ...current, updatedAt: date + 1, perf: stalePerf };
    decisionHistory.push(current, stale);
}
const decisionTrends = exerciseTrends(decisionHistory);
for (const ex of decisionExercises) {
    const trend = decisionTrends.find(row => row.id === ex.id);
    assert.equal(trend?.sessionsCount, 3,
        'decision trends must count three persisted workouts, not six stale/current revisions');
}
const decisionModel = buildLifterModel(decisionHistory, null, null);
for (const ex of decisionExercises)
    assert.equal(decisionModel.lifts?.[ex.id]?.sessions, 3,
        'lifter model plateau evidence must count each persisted workout identity once');
assert.equal(deloadAdvice(decisionHistory), null,
    'three actual sessions with edited revisions must not satisfy the deload evidence floors');

// Correcting observed-effort provenance must invalidate coaching even when
// every weight/rep/RIR number stays the same. Time also changes recovery.
{
    const clock = Date.now, fixed = Date.UTC(2026, 9, 26, 12), id = decisionExercises[0].id;
    try {
        Date.now = () => fixed;
        const evidence = Array.from({ length: 8 }, (_, index) => ({
            id: 'coach-cache-' + index, programId: 'coach-cache', dayId: 'coach-day', unit: 'lb',
            date: fixed - (index + 1) * 86400000, updatedAt: fixed - index, perf: { [id]: {
                weight: 100, reps: 8, sets: [
                    { w: 100, r: 8, rir: 0, tr: 0, amrap: true, done: true, rirReported: true },
                    { w: 90, r: 8, rir: 3, tr: 2, done: true, rirReported: true },
                    { w: 90, r: 8, rir: 3, tr: 2, done: true, rirReported: true }
                ]
            } }
        }));
        const observed = buildLifterModel(evidence, null, null);
        assert.equal(buildLifterModel(evidence, null, null), observed, 'Unchanged evidence within the recovery window reuses the model');
        const corrected = structuredClone(evidence);
        corrected.forEach(entry => { entry.updatedAt = fixed; entry.perf[id].sets.forEach(set => { set.rirReported = false; }); });
        const revised = buildLifterModel(corrected, null, null);
        buildLifterModel([], null, null);
        const fresh = buildLifterModel(corrected, null, null);
        assert.notDeepEqual(observed.effort, fresh.effort, 'The fixture changes observed-effort evidence');
        assert.deepEqual(revised, fresh, 'Coaching must not reuse superseded observed-effort provenance');
        const program = { id: 'coach-cache', weeks: 1, config: { unit: 'lb' }, days: [] };
        const pounds = buildLifterModel(corrected, null, program);
        program.config.unit = 'kg';
        const kilograms = buildLifterModel(corrected, null, program);
        buildLifterModel([], null, null);
        assert.deepEqual(kilograms, buildLifterModel(corrected, null, program),
            'An in-place program unit correction must reach coaching without an updatedAt change');
        assert.notEqual(kilograms.lifts[id].e1rm, pounds.lifts[id].e1rm,
            'The same logged load has different numeric estimates in pounds and kilograms');
        Date.now = () => fixed + 2 * 86400000;
        const later = buildLifterModel(corrected, null, null);
        assert.equal(later.builtAt, Date.now(), 'Recovery coaching refreshes as time passes without new training');
        Date.now = () => fixed;
        assert.equal(buildLifterModel(corrected, null, null).builtAt, fixed,
            'A corrected system clock cannot retain a model built in the future');
    } finally { Date.now = clock; }
}

const exercise = { exerciseId: 'lift', name: 'Lift', sets: 2, progressionStyle: 'double',
    prescription: { reps: [10, 15], rir: [2, 2] } };
const performed = () => Array.from({ length: 2 }, (_, setIndex) => ({ exerciseId: 'lift', setIndex, load: 50, reps: 15, rir: 2 }));
const gzEntry = () => ({ id: 'gz', programId: 'p', date: 1, unit: 'lb', perf: { lift: {
    sets: Array.from({ length: 2 }, () => ({ w: 50, r: 3 })), prescription: { sets: 2,
        protocol: { scheme: 'gzclp', tier: 't1', stage: 0 }, setTargets: [{ weight: 50, reps: 3 }, { weight: 50, reps: 3 }] }
} } });
const replay = entries => deriveTieredLinearState({ programId: 'p', exerciseId: 'lift', tier: 't1', initialLoad: 50,
    unit: 'lb', entries, nextLoad: w => w + 5, resetLoad: w => w * .85 });
assert.deepEqual(replay([gzEntry()]), { stage: 0, weight: 55 });
const flags = [
    [{ readinessDisrupted: true }, 'context_limited'], [{ recoveryLimited: true }, 'context_limited'],
    [{ readiness: 'recover' }, 'context_limited'], [{ readinessStatus: ' LOW ' }, 'context_limited'],
    [{ readiness: { status: 'Very Low' } }, 'context_limited'], [{ workoutInterrupted: true }, 'interrupted'],
    [{ manualPrescriptionOverride: true }, 'non_comparable'], [{ exerciseSubstituted: true }, 'non_comparable'],
    [{ wasEdited: true }, 'non_comparable']
];
let checks = 0;
for (const [flag, outcome] of flags) for (const scope of ['session', 'exercise', 'set']) {
    const entry = gzEntry();
    Object.assign(scope === 'session' ? entry : scope === 'exercise' ? entry.perf.lift : entry.perf.lift.sets[0], flag);
    const before = JSON.stringify(entry);
    assert.deepEqual(replay([entry]), { stage: 0, weight: 50 });
    assert.equal(JSON.stringify(entry), before);
    const actual = performed(), context = scope === 'session' ? flag : {};
    if (outcome === 'interrupted') actual.pop();
    if (scope !== 'session') Object.assign(actual[0], flag);
    assert.equal(evaluateWorkoutProgression({ exercises: [exercise] }, actual, context)[0].outcome, outcome);
    checks++;
}
assert.equal(progressionExposureContext([{ recoveryLimited: false }], { recoveryLimited: true }).badDay, true);

// Prove provenance survives the same serializer and history adapters used by Workout.
const equipment = ['barbell','rack','bench','dumbbell','cable','machine','smith','pullup','dip','legpress','hacksquat','legext','legcurl','calfmachine'];
const config = { name: 'Provenance', unit: 'lb', goal: 'both', experience: 'intermediate', split: 'upper_lower',
    days: 4, session: 's60', weeks: 6, progression: 'double', deload: false, equipment, focus: {}, reduce: [],
    barbellCap: 3, noBodyweight: false, noSupersets: false };
const generated = generateNextProgramForShell({ config, legacyExercises: EXERCISES, seed: 225, makeId: () => 'generated' }).program;
const day = generated.days[0], slot = 0, id = day.exercises[slot], ex = EX_BY_ID[id];
for (const cell of Object.values(generated.nextWeekPrescriptions[`${day.id}:${slot}`]))
    Object.assign(cell, { sets: 2, reps: '10-15', rir: '2', progressionStyle: 'double' });

const shellRevisionBase = { id: 'shell-revision', programId: generated.id, dayId: day.id, date: 2_000_000, unit: 'lb' };
const shellStale = { ...shellRevisionBase, updatedAt: 2_000_001,
    perf: { [id]: { weight: 100, reps: 15, sets: [{ w: 100, r: 15, rir: 2, tr: 2 }, { w: 100, r: 15, rir: 2, tr: 2 }] } } };
const shellEdited = { ...shellRevisionBase, updatedAt: 2_000_002,
    perf: { [id]: { weight: 80, reps: 10, sets: [{ w: 80, r: 10, rir: 2, tr: 2 }, { w: 80, r: 10, rir: 2, tr: 2 }] } } };
const shellExpected = nextWorkoutSuggestionForShell(generated, [shellEdited], EXERCISES, day, slot, 1);
for (const revisions of [[shellStale, shellEdited], [shellEdited, shellStale]])
    assert.deepEqual(nextWorkoutSuggestionForShell(generated, revisions, EXERCISES, day, slot, 1), shellExpected,
        'shell latest/reference progression must use only the newest persisted workout revision');
const custom = { id: 'custom', custom: true, weeks: 6, config, days: [{ id: 'custom-day', label: 'Push', primaryIndex: -1, exercises: [id] }],
    overrides: { 'custom-day:0': { sets: 2, reps: '10-15', rir: '2', progressionStyle: 'double' } } };
for (const program of [generated, custom]) for (const [flag, outcome] of flags) for (const scope of ['exercise', 'set']) {
    const d = program.days[0];
    const sets = prescribeSets(program, d, ex, 0, 1, 'lb', { weight: 50 }, null, {}, [], false)
        .filter(r => !r.warm && !r.sub).map(r => ({ ...r, done: true, reps: '15', actualRIR: 2 }));
    const data = { id, slot: 0, note: '', sets };
    if (outcome === 'interrupted') sets[1].done = false;
    Object.assign(scope === 'exercise' ? data : sets[0], flag);
    const perf = loggedWorkoutPerformance(program, d, [data], 1, 'lb', {}, []);
    const saved = scope === 'exercise' ? perf[id] : perf[id].sets[0];
    for (const [key, value] of Object.entries(flag)) assert.deepEqual(saved[key], value);
    const history = [{ id: 'actual-log', programId: program.id, dayId: d.id, weekIndex: 1, date: 1, unit: 'lb', perf }];
    const advice = sessionSuggestion(program, d, 0, null, 'lb', 1, history);
    assert.notEqual(advice.action, 'increase_load');
    if (program.nextEngine) assert.equal(analyzeShellHistoryForNextEngine(program, history, EXERCISES).workouts[0].progression[0].outcome, outcome);
    checks++;
}
console.log(`PASS M225: malformed numeric/revision evidence, canonical adaptive/recovery/decision/shell revision ownership, ${checks} context/provenance routes, additive flags, actual generated/custom log roundtrips and immutable tiered replay.`);


// A retained legacy display ID is not proof of a retained canonical lift.
const currentReceipt=snapshotNextShellPrescription(generated,day,slot,ex,1);
const differentId=generated.nextEngine.program.sessions.flatMap(s=>s.exercises).find(e=>e.exerciseId!==currentReceipt.exerciseId).exerciseId;
const matching={...shellEdited,weekIndex:1,perf:{[id]:{...shellEdited.perf[id],prescription:currentReceipt}}};
const mismatched={...shellStale,id:'different-canonical-lift',date:3_000_000,updatedAt:3_000_001,weekIndex:1,perf:{[id]:{...shellStale.perf[id],prescription:{...currentReceipt,exerciseId:differentId}}}};
assert.equal(historyExerciseMatches(matching.perf[id],currentReceipt.exerciseId),true);
assert.equal(historyExerciseMatches(mismatched.perf[id],currentReceipt.exerciseId),false);
assert.equal(historyExerciseMatches(shellEdited.perf[id],currentReceipt.exerciseId),true);
const evidenceBefore=JSON.stringify([matching,mismatched]);
const scopedAdvice=nextWorkoutSuggestionForShell(generated,[matching,mismatched],EXERCISES,day,slot,1,'lb');
assert.equal(scopedAdvice.last,matching.perf[id]);
assert.equal(lastDayPerf(day,{},[matching,mismatched],generated)[id],matching.perf[id]);
assert.equal(dayPerfFor(day,{},[matching,mismatched],generated)[id],matching.perf[id]);
assert.equal(lastDayPerf(day,mismatched.perf,[mismatched],generated)[id],undefined);
const mismatchAnalysis=analyzeShellHistoryForNextEngine(generated,[mismatched],EXERCISES);
assert.equal(mismatchAnalysis.workouts.length,0,'Different canonical identity must not count as progression or recovery evidence for the new lift');
assert.equal(JSON.stringify([matching,mismatched]),evidenceBefore);
console.log('PASS receipt-backed canonical identity guard across progression, history anchors and Last');

// Week-specific roster parity: alternating exercises must be logged and
// audited under their actual identity, not the odd-week slot's identity.
const {shellDayForWeek}=await import('../modules/next-engine/shell-projection.js');
const {captureShellVolumeSnapshot}=await import('../modules/next-engine/volume-repair.js');
const paired=structuredClone(generated), pairedDay=paired.days[0];
const alternate=paired.days.slice(1).flatMap(d=>d.exercises).find(other=>!pairedDay.exercises.includes(other)&&EX_BY_ID[other]);
assert.ok(alternate);
paired.pairs={[`${pairedDay.id}:0`]:alternate};
assert.equal(shellDayForWeek(paired,pairedDay,1),pairedDay);
assert.equal(shellDayForWeek(paired,pairedDay,2).exercises[0],alternate);
const oddReceipt=snapshotNextShellPrescription(paired,pairedDay,0,EX_BY_ID[id],1);
const evenReceipt=snapshotNextShellPrescription(paired,pairedDay,0,EX_BY_ID[alternate],2);
assert.ok(oddReceipt&&evenReceipt);
assert.notEqual(oddReceipt.exerciseId,evenReceipt.exerciseId);
const projected=captureShellVolumeSnapshot(paired,2,EXERCISES,pairedDay.id);
assert.ok(!projected.missing);
assert.equal(projected.sessions[0].exercises[0].shellId,alternate);
assert.equal(projected.sessions[0].exercises[0].exerciseId,evenReceipt.exerciseId);
const pairedEntry={id:'paired-week-2',programId:paired.id,dayId:pairedDay.id,weekIndex:2,date:2_000_000,unit:'lb',perf:{[alternate]:{weight:80,reps:10,prescription:evenReceipt,sets:[{w:80,r:10,rir:2,done:true}]}}};
const pairedAnalysis=analyzeShellHistoryForNextEngine(paired,[pairedEntry],EXERCISES);
assert.equal(pairedAnalysis.workouts.length,1);
assert.equal(pairedAnalysis.workouts[0].performedSets[0].exerciseId,evenReceipt.exerciseId);
assert.equal(nextWorkoutSuggestionForShell(paired,[pairedEntry],EXERCISES,pairedDay,0,2,'lb').last,pairedEntry.perf[alternate]);
assert.equal(pairedDay.exercises[0],id);
console.log('PASS week-specific alternating roster across projection, receipt, volume, history and suggestion');

// A saved issued roster outlives the ordinary program revision journal.
const {snapshotIssuedShellRoster}=await import('../modules/next-engine/shell-projection.js');
const issuedRoster=snapshotIssuedShellRoster(paired,pairedDay,2,EX_BY_ID);
assert.equal(issuedRoster.slots[0].legacyId,alternate);
const revised=structuredClone(paired);
delete revised.pairs;
const archivedEntry=JSON.parse(JSON.stringify({...pairedEntry,issuedRoster}));
const archiveBefore=JSON.stringify(archivedEntry);
const replayed=analyzeShellHistoryForNextEngine(revised,[archivedEntry],EXERCISES);
assert.equal(replayed.workouts.length,1);
assert.equal(replayed.workouts[0].performedSets[0].exerciseId,evenReceipt.exerciseId);
assert.equal(JSON.stringify(archivedEntry),archiveBefore);
assert.equal(analyzeShellHistoryForNextEngine(revised,[{...archivedEntry,issuedRoster:{...issuedRoster,weekIndex:3}}],EXERCISES).workouts.length,0);
assert.equal(analyzeShellHistoryForNextEngine(revised,[pairedEntry],EXERCISES).workouts.length,0);
console.log('PASS durable issued roster reconstruction after a saved roster revision and cold JSON reload');

// A corrupt issued target must not be repaired using the current program or
// a valid per-exercise receipt: the authoritative roster itself is invalid.
for (const bad of [{rir:'-1'}, {rir:'2-bad'}, {rir:'3-1'}, {rir:'11'},
    {rir:[0,2,3]}, {rir:[null,2]}, {rest:-1}, {rest:''}, {rest:false}]) {
    const corrupt=structuredClone(archivedEntry);
    Object.assign(corrupt.issuedRoster.slots[0].prescription,bad);
    const before=JSON.stringify(corrupt);
    assert.equal(analyzeShellHistoryForNextEngine(revised,[corrupt],EXERCISES).workouts.length,0,
        'reject malformed issued prescription: '+JSON.stringify(bad));
    assert.equal(JSON.stringify(corrupt),before);
}
console.log('PASS malformed issued-roster effort and rest fail closed without changing archived evidence');

// The archived movement no longer appears in the current opening roster.
// Narrow the current roster deliberately to isolate the historical-only
// identity: unperformed archived slots must not become coaching diagnoses.
const archiveOnly=structuredClone(revised);
archiveOnly.days=[{...archiveOnly.days[0],exercises:[id]}];
const archivedDiagnosis=analyzeShellHistoryForNextEngine(archiveOnly,[archivedEntry],EXERCISES);
assert.equal(archivedDiagnosis.workouts.length,1);
assert.deepEqual(new Set(archivedDiagnosis.diagnoses.map(d=>d.exerciseId)),
    new Set([oddReceipt.exerciseId,evenReceipt.exerciseId]));
assert.equal(JSON.stringify(archivedEntry),archiveBefore);
assert.deepEqual(analyzeShellHistoryForNextEngine(archiveOnly,[pairedEntry],EXERCISES).diagnoses.map(d=>d.exerciseId),
    [oddReceipt.exerciseId]);
console.log('PASS historical-only completed roster identity contributes to coaching diagnosis without phantom exposures');

// The same provenance boundary protects numerical suggestions, including
// receipt-free performance data with an explicit issued-roster identity.
const validLoad=structuredClone(archivedEntry);
delete validLoad.perf[alternate].prescription;
assert.equal(nextWorkoutSuggestionForShell(paired,[validLoad],EXERCISES,pairedDay,0,2,'lb').last,validLoad.perf[alternate]);
const wrongIdentity=structuredClone(validLoad);
wrongIdentity.issuedRoster.slots[0].prescription.exerciseId=oddReceipt.exerciseId;
assert.equal(nextWorkoutSuggestionForShell(paired,[wrongIdentity],EXERCISES,pairedDay,0,2,'lb'),null);
const invalidLoad=structuredClone(archivedEntry);
invalidLoad.issuedRoster.slots[0].prescription.rest=-1;
assert.equal(nextWorkoutSuggestionForShell(paired,[invalidLoad],EXERCISES,pairedDay,0,2,'lb'),null);
const wrongWeek=structuredClone(archivedEntry);
wrongWeek.issuedRoster.weekIndex=3;
assert.equal(nextWorkoutSuggestionForShell(paired,[wrongWeek],EXERCISES,pairedDay,0,2,'lb'),null);
invalidLoad.id='corrupt-newer';invalidLoad.date+=86400000;
assert.equal(nextWorkoutSuggestionForShell(paired,[validLoad,invalidLoad],EXERCISES,pairedDay,0,2,'lb').last,validLoad.perf[alternate],
    'a corrupt newer workout must not mask the last verified load');
console.log('PASS issued roster validates load-reference identity and rejects invalid fallback weights');

// The visible Last and the anchor cache must respect the same issued roster
// boundary as engine recommendations, including cached malformed evidence.
const evenDay=shellDayForWeek(paired,pairedDay,2);
assert.equal(lastDayPerf(evenDay,{},[validLoad,invalidLoad],paired)[alternate],validLoad.perf[alternate]);
assert.equal(dayPerfFor(evenDay,{},[validLoad,invalidLoad],paired)[alternate],validLoad.perf[alternate]);
assert.equal(lastDayPerf(evenDay,invalidLoad.perf,[invalidLoad],paired)[alternate],undefined);
assert.equal(dayPerfFor(evenDay,invalidLoad.perf,[invalidLoad],paired)[alternate],undefined);
assert.equal(lastDayPerf(evenDay,wrongIdentity.perf,[wrongIdentity],paired)[alternate],undefined);
assert.equal(dayPerfFor(evenDay,wrongIdentity.perf,[wrongIdentity],paired)[alternate],undefined);
console.log('PASS visible Last and historical anchors reject invalid issued-roster cache evidence');

// Durable week identity is stored in the existing prescription cell, not in
// the bounded layout undo journal or the alternating-pair map.
const explicitWeek=structuredClone(revised);
const explicitSlot=explicitWeek.days[0].id+':0';
explicitWeek.nextWeekPrescriptions[explicitSlot][2].rosterIdentity={schemaVersion:1,legacyId:alternate,exerciseId:evenReceipt.exerciseId};
const explicitDay=shellDayForWeek(explicitWeek,explicitWeek.days[0],2);
assert.equal(explicitDay.exercises[0],alternate);
assert.equal(shellDayForWeek(explicitWeek,explicitWeek.days[0],1).exercises[0],id);
assert.equal(snapshotNextShellPrescription(explicitWeek,explicitWeek.days[0],0,EX_BY_ID[alternate],2).exerciseId,evenReceipt.exerciseId);
const explicitView=captureShellVolumeSnapshot(explicitWeek,2,EXERCISES,explicitWeek.days[0].id);
assert.equal(explicitView.sessions[0].exercises[0].exerciseId,evenReceipt.exerciseId);
assert.equal(explicitView.sessions[0].exercises[0].shellId,alternate);
const explicitReload=JSON.parse(JSON.stringify(explicitWeek));
assert.equal(shellDayForWeek(explicitReload,explicitReload.days[0],2).exercises[0],alternate);
assert.equal(analyzeShellHistoryForNextEngine(explicitReload,[pairedEntry],EXERCISES).workouts[0].performedSets[0].exerciseId,evenReceipt.exerciseId);
const corruptIdentity=structuredClone(explicitReload);
corruptIdentity.nextWeekPrescriptions[explicitSlot][2].rosterIdentity.exerciseId='not-in-catalog';
assert.equal(snapshotNextShellPrescription(corruptIdentity,corruptIdentity.days[0],0,EX_BY_ID[alternate],2),null);
assert.equal(captureShellVolumeSnapshot(corruptIdentity,2,EXERCISES,corruptIdentity.days[0].id).missing,true);
console.log('PASS durable explicit week-cell identity across cold projection, receipt, volume and historical replay');


// Variable-length projection foundation: an explicitly longer or shorter
// week uses the same executable cells as summary, receipt and volume. The
// authored day remains immutable. Refresh application is separately fenced
// until all write-side layout and grouping rules are implemented.
const {sessionPrescriptionRows,summarizeSession,daysInWeek,programPrescriptionIssues}=await import('../modules/engine-api.js');
const {weekRosterSlotCount,getNextShellCell}=await import('../modules/next-engine/shell-projection.js');
const resized=structuredClone(explicitReload),rd=resized.days[0];
// Isolate a one-slot authored session deliberately; the generated fixture
// above contains multiple exercises. Leave the original fixture intact.
const generatedRoster=explicitReload.days[0].exercises.slice();
assert.ok(generatedRoster.length>1);
assert.equal(generatedRoster[0],id);
rd.exercises=[id];
rd.primaryIndex=0;
const authoredBefore=JSON.stringify(resized.days);
resized.nextWeekPrescriptions[explicitSlot][2].rosterLength=2;
const appendedKey=rd.id+':1';
const addedCell=structuredClone(resized.nextWeekPrescriptions[explicitSlot][2]);
delete addedCell.rosterLength;
addedCell.rosterIdentity={schemaVersion:1,legacyId:id,exerciseId:oddReceipt.exerciseId};
resized.nextWeekPrescriptions[appendedKey]={...resized.nextWeekPrescriptions[appendedKey],2:addedCell};
const coldResized=JSON.parse(JSON.stringify(resized));
assert.equal(weekRosterSlotCount(coldResized,rd,2),2);
assert.deepEqual(shellDayForWeek(coldResized,rd,2).exercises,[alternate,id]);
assert.deepEqual(shellDayForWeek(coldResized,rd,1).exercises,[id]);
assert.deepEqual(sessionPrescriptionRows(coldResized,rd,2).map(r=>r.id),[alternate,id]);
assert.equal(summarizeSession(coldResized,rd,2).exCount,2);
assert.equal(daysInWeek(coldResized,2).find(d=>d.id===rd.id).exercises.length,2);
assert.equal(snapshotIssuedShellRoster(coldResized,rd,2,EX_BY_ID).slots.length,2);
assert.equal(captureShellVolumeSnapshot(coldResized,2,EXERCISES,rd.id).sessions[0].exercises.length,2);
coldResized.nextWeekPrescriptions[explicitSlot][2].rosterLength=1;
assert.equal(shellDayForWeek(coldResized,rd,2).exercises.length,1);
assert.equal(snapshotIssuedShellRoster(coldResized,rd,2,EX_BY_ID).slots.length,1);
assert.equal(getNextShellCell(coldResized,rd,1,2),null);
coldResized.nextWeekPrescriptions[explicitSlot][2].rosterLength=3;
assert.equal(weekRosterSlotCount(coldResized,rd,2),null);
assert.equal(snapshotIssuedShellRoster(coldResized,rd,2,EX_BY_ID),undefined);
assert.equal(captureShellVolumeSnapshot(coldResized,2,EXERCISES,rd.id).missing,true);
assert.equal(programPrescriptionIssues(coldResized,rd,2)[0].code,'invalid_roster');
assert.equal(JSON.stringify(coldResized.days),authoredBefore);
assert.deepEqual(explicitReload.days[0].exercises,generatedRoster);
console.log('PASS variable-length weekly projection across summary, calendar, receipt and volume; incomplete roster fails closed');

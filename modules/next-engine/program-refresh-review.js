// Read-only presentation of audited cycle/program data. Never issues a workout
// or rewrites an authored program, active cycle, or training history.
import { captureShellVolumeSnapshot } from './volume-repair.js';
import { getNextShellCell, NextShellAdapterError } from './shell-projection.js';
import { generateNextProgramForShell } from './app-shell-adapter.js';
import { autoCoachNextRoundSettings } from './cycle-runtime-adapter.js';
const clone = value => JSON.parse(JSON.stringify(value));
const refuse = message => { throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE', message); };

export function cycleRoadmapForReview(cycle, saved) {
    if (!cycle || !Array.isArray(cycle.blockIds) || !Array.isArray(cycle.blockMeta)
        || cycle.blockIds.length !== cycle.blockMeta.length || !cycle.blockIds.length
        || !Number.isInteger(cycle.activeBlock) || cycle.activeBlock < 0
        || cycle.activeBlock >= cycle.blockIds.length)
        refuse('The saved cycle roadmap is incomplete.');
    const snap = cycle.nextEngineCycle;
    const auto = snap?.autoCoach?.version === 1;
    const blocks = cycle.blockIds.map((id, index) => {
        const meta = cycle.blockMeta[index], program = saved.find(p => p.id === id);
        if (!program || meta?.id !== id || program.cycleId !== cycle.id || program.cycleIndex !== index)
            refuse('A saved cycle block is missing or no longer matches its roadmap.');
        const status = cycle.done || index < cycle.activeBlock ? 'completed' : index === cycle.activeBlock ? 'current' : 'preview';
        return { id, index, label: meta.label, phase: meta.phase, weeks: meta.weeks, status,
            split: program.nextEngine?.split?.displayName ?? program.nextEngine?.program?.split?.displayName ?? null,
            days: program.days.length, preview: status === 'preview' };
    });
    return { id: cycle.id, name: cycle.name, mode: auto ? 'auto_coach' : 'custom_or_fixed',
        round: auto ? snap.autoCoach.round : null, repeats: cycle.onComplete === 'loop',
        activeBlock: cycle.done ? null : cycle.activeBlock, blocks,
        nextRoundSettings: auto && !cycle.done ? autoCoachNextRoundSettings(cycle) : null,
        hasPendingPreferences: auto && !!snap.pendingPreferences };
}

function reviewWeek(program, week, legacyExercises) {
    const max = Number(program?.config?.weeks ?? program?.weeks) + (program?.config?.deload ? 1 : 0);
    if (!Number.isInteger(week) || week < 1 || week > max)
        refuse('Choose an existing training week to compare.');
    const snap = captureShellVolumeSnapshot(program, week, legacyExercises);
    if (!snap || snap.missing) refuse('The selected week has unresolved exercise prescriptions.');
    const sessions = snap.sessions.map(s => {
        const day = program.days.find(d => d.id === s.shellDayId);
        if (!day) refuse('A training day is missing.');
        const occurrences = new Map();
        const exercises = s.exercises.map(ex => {
            const count = (occurrences.get(ex.exerciseId) ?? 0) + 1;
            occurrences.set(ex.exerciseId, count);
            const cell = getNextShellCell(program, day, ex.shellSlot, week);
            return { key: JSON.stringify([s.day, ex.exerciseId, count]), exerciseId: ex.exerciseId,
                name: ex.name, sets: ex.sets, reps: ex.prescription.reps, rir: ex.prescription.rir,
                restSeconds: ex.prescription.restSeconds, progressionStyle: ex.progressionStyle ?? null,
                technique: ex.advancedTechnique?.type ?? null,
                userOwnedFields: Object.entries(cell.ownership ?? {}).filter(([, owner]) => owner === 'user').map(([field]) => field) };
        });
        return { day: s.day, label: day.label, estimatedMinutes: s.estimatedMinutes,
            sets: exercises.reduce((sum, ex) => sum + ex.sets, 0), exercises };
    });
    return { week, sessions, sets: sessions.reduce((sum, day) => sum + day.sets, 0), regions: snap.regions };
}

// Compare exact executable weeks, not base snapshots or a guessed per-muscle
// set count. Identity is weekday + canonical exercise + occurrence; moved
// exercises are explicitly shown as removal/addition rather than false matches.
export function compareProgramRefresh({ source, candidate, sourceWeek, candidateWeek = 1, legacyExercises }) {
    if (!source?.id || !candidate?.id || candidate.id === source.id || candidate.nextEngine?.program?.audit?.result !== 'pass')
        refuse('Review needs a separate, passing generation candidate.');
    const before = reviewWeek(source, sourceWeek, legacyExercises);
    const after = reviewWeek(candidate, candidateWeek, legacyExercises);
    const old = new Map(before.sessions.flatMap(d => d.exercises.map(e => [e.key, e])));
    const next = new Map(after.sessions.flatMap(d => d.exercises.map(e => [e.key, e])));
    const fields = ['sets','reps','rir','restSeconds','progressionStyle','technique'];
    const changes = [];
    for (const [key, ex] of old) {
        const newer = next.get(key);
        if (!newer) changes.push({ kind: 'removed', before: ex, after: null, affectsUserOwned: ex.userOwnedFields.length > 0 });
        else {
            const changedFields = fields.filter(f => JSON.stringify(ex[f]) !== JSON.stringify(newer[f]));
            if (changedFields.length) changes.push({ kind: 'changed', before: ex, after: newer, changedFields,
                affectsUserOwned: changedFields.some(f => ex.userOwnedFields.includes(f === 'restSeconds' ? 'rest' : f === 'technique' ? 'tech' : f)) });
        }
    }
    for (const [key, ex] of next) if (!old.has(key)) changes.push({ kind: 'added', before: null, after: ex, affectsUserOwned: false });
    return { sourceId: source.id, candidateId: candidate.id, before, after, changes,
        changesUserOwnedFields: changes.some(c => c.affectsUserOwned), reviewOnly: true };
}

// First entry point for a standalone, engine-backed program. A linked cycle
// must use its existing transition authority instead of creating a detached
// active block. A candidate is deliberately never saved by this function.
export function previewStandaloneProgramRefresh({ source, sourceWeek, legacyExercises, banned = [], seed, makeId }) {
    if (!source?.config || source.engineSource !== 'pursuit-next' || source.cycleId || source.config.endless)
        refuse('Use a fixed, standalone Pursuit program for this refresh preview.');
    const request = source.nextEngine?.baseRequest ?? source.nextEngine?.request;
    if (!request || Object.keys(request.customExercises ?? {}).length)
        refuse('This program has no supported refresh request or contains custom catalog entries.');
    const config = clone(source.config);
    if (request.equipment?.loading) config.loadingInventory = clone(request.equipment.loading);
    const result = generateNextProgramForShell({ config, legacyExercises, seed, makeId,
        banned: [...new Set([...banned, ...(request.preferences?.avoidedExercises ?? [])])] });
    return { candidate: result.program, review: compareProgramRefresh({ source, candidate: result.program,
        sourceWeek, legacyExercises }) };
}

// Shared boundary rules for imported history and app-authored workout logs.
// Targets are not observations; missing numbers never become zero.
export function historyNumber(value) {
    if (!['number', 'string'].includes(typeof value) || (typeof value === 'string' && !value.trim())) return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}
export function convertHistoryLoad(value, fromUnit, toUnit) {
    const n = historyNumber(value);
    if (n === null) return null;
    const from = String(fromUnit || toUnit || 'lb').trim().toLowerCase();
    const to = String(toUnit || from).trim().toLowerCase();
    if (from === to) return n;
    if (from === 'kg' && to === 'lb') return n * 2.2046226218487757;
    if (from === 'lb' && to === 'kg') return n / 2.2046226218487757;
    return n;
}
export function observedHistoryRIR(set) {
    const rir = historyNumber(set?.rir), target = historyNumber(set?.tr);
    const reported = set?.rirReported != null ? set.rirReported === true
        : target === null || (rir !== null && Math.abs(rir - target) > .001);
    return rir !== null && reported ? Math.max(0, Math.min(10, rir)) : null;
}
export function completedHistorySets(perf) {
    return (Array.isArray(perf?.sets) ? perf.sets : []).filter(s => s && !s.sub && !s.warm
        && s.done !== false && historyNumber(s.r) > 0);
}
// All previous-workout surfaces use the same raw working-set position. A missing fourth
// set has no counterpart; it must never borrow the third. Summary-only legacy saves are
// explicitly lift references, and planned effort is never displayed as a reported result.
// A current receipt explicitly identifies the performed engine exercise.
// Legacy logs without a receipt retain their existing same-day fallback.
// Never reinterpret an explicit different canonical identity as the new lift.
export function historyExerciseMatches(perf, expectedId) {
    const receipt=perf?.prescription;
    return receipt?.schemaVersion !== 1 || (typeof expectedId === 'string' && receipt.exerciseId === expectedId);
}
export function previousWorkoutSet(perf, index) {
    if (!Number.isInteger(index) || index < 0) return null;
    const hasRows = Array.isArray(perf?.sets) && perf.sets.length > 0;
    // Newly logged history records the ORIGINAL working-set position even if
    // an earlier set was skipped. Never compress set 3 into the display for set 2.
    const completed = hasRows ? completedHistorySets(perf) : [];
    const positioned = completed.some(set => Number.isInteger(set.workingSetIndex) && set.workingSetIndex >= 0);
    // Pre-index legacy snapshots sometimes retain an unfinished working row.
    // Preserve its original working ordinal rather than compressing the completed
    // list and displaying set 3 as LAST for skipped set 2. Malformed null rows
    // still do not occupy working ordinals; completed-only history is unchanged.
    const rawWorking = hasRows ? perf.sets.filter(set => set && !set.warm && !set.sub) : [];
    const row = hasRows ? positioned
        ? completed.find(set => set.workingSetIndex === index) : rawWorking[index]
        : perf ? { w: perf.weight, r: perf.reps, summary: true } : null;
    if (!row || row.done === false) return null;
    const w = historyNumber(row.w), r = historyNumber(row.r);
    if (!(w > 0) || !(r > 0 || row.summary && r === null)) return null;
    return { ...row, w, r, rir: observedHistoryRIR(row) };
}
export function attemptedHistorySets(perf) {
    return (Array.isArray(perf?.sets) ? perf.sets : []).filter(s => s && !s.sub && !s.warm
        && s.done !== false && (historyNumber(s.r) > 0 || (historyNumber(s.r) === 0 && s.failedAttempt === true)));
}
export function historyExposureContext(value) {
    const keys = ['readinessStatus', 'readiness', 'badDay', 'readinessDisrupted', 'recoveryLimited',
        'interrupted', 'sessionInterrupted', 'workoutInterrupted', 'prescriptionEdited', 'exerciseEdited',
        'substitutionOccurred', 'exerciseSubstituted', 'manualPrescriptionOverride',
        'substituted', 'wasEdited', 'manualOverride', 'timeLimited'];
    return Object.fromEntries(keys.filter(k => value?.[k] !== undefined).map(k => [k, value[k]]));
}
// Flags are additive across session, exercise and set provenance. A false flag at
// a narrower level cannot clear a limitation recorded by the enclosing exposure.
export function progressionExposureContext(actual = [], context = {}) {
    const sources = [context, ...actual];
    const anyFlag = keys => sources.some(source => keys.some(key => source?.[key] === true));
    const readinessValues = sources.map(source => source?.readinessStatus ?? source?.readiness?.status
        ?? (typeof source?.readiness === 'string' ? source.readiness : null))
        .map(value => String(value ?? '').trim().toLowerCase().replace(/\s+/g, '_'));
    const limited = ['low', 'very_low', 'poor', 'bad', 'watch', 'recover', 'recovery', 'deload_recommended'];
    const readiness = readinessValues.find(value => limited.includes(value)) || readinessValues.find(Boolean) || '';
    return {
        nonComparable: anyFlag(['prescriptionEdited', 'exerciseEdited', 'substitutionOccurred',
            'exerciseSubstituted', 'manualPrescriptionOverride', 'substituted', 'wasEdited', 'manualOverride', 'timeLimited']),
        interrupted: anyFlag(['interrupted', 'sessionInterrupted', 'workoutInterrupted']),
        badDay: anyFlag(['badDay', 'readinessDisrupted', 'recoveryLimited']) || limited.includes(readiness),
        readiness
    };
}
export function validHistoryDate(entry) {
    const date = historyNumber(entry?.date);
    return date !== null && Math.abs(date) <= 8640000000000000;
}
// Newest revision wins for an identity. Records without an ID are independent legacy exposures.
// Global consumers must include program ownership in the identity key so two programs that happen to
// reuse the same persisted row id cannot erase one another.
export function normalizeHistoryRevisions(history) {
    const identities = new Map(), entries = [], excluded = [];
    const revisionDate = entry => validHistoryDate({ date: entry?.updatedAt })
        ? historyNumber(entry.updatedAt) : historyNumber(entry?.date);
    const identityKey = row => `${typeof row?.programId}:${String(row?.programId)}\u0000${String(row.id)}`;
    for (const row of Array.isArray(history) ? history : []) {
        if (!validHistoryDate(row)) { excluded.push({ id: row?.id ?? null, reason: 'invalid_date' }); continue; }
        if (!row.id) { entries.push(row); continue; }
        const key = identityKey(row), prior = identities.get(key);
        if (prior) excluded.push({ id: row.id, reason: 'duplicate_identity' });
        if (!prior || revisionDate(row) >= revisionDate(prior)) identities.set(key, row);
    }
    return { entries: [...entries, ...identities.values()].sort((a, b) => Number(a.date) - Number(b.date)), excluded };
}

export function normalizeHistoryEntries(history, programId) {
    return normalizeHistoryRevisions((Array.isArray(history) ? history : []).filter(row => row?.programId === programId));
}

// Resolve a persisted workout to one authored program day without guessing. Exact IDs win.
// Legacy/stale IDs may fall back to a label only when that label is unique, or when the logged
// exercise roster uniquely identifies one of the same-label days. Ambiguity stays unresolved.
export function resolveHistoryDayIndex(days, entry) {
    const roster = Array.isArray(days) ? days : [];
    if (!entry) return -1;
    const dayId = entry.dayId == null ? '' : String(entry.dayId);
    if (dayId) {
        const byId = roster.findIndex(day => String(day?.id ?? '') === dayId);
        if (byId >= 0) return byId;
    }
    const label = String(entry.dayLabel ?? '').trim();
    const all = roster.map((day, index) => ({ day, index }));
    const candidates = label ? all.filter(({ day }) => String(day?.label ?? '').trim() === label) : all;
    if (label && candidates.length === 1) return candidates[0].index;
    if (!candidates.length) return -1;
    const loggedIds = Object.keys(entry.perf ?? {}).filter(id => entry.perf?.[id] != null);
    if (!loggedIds.length) return -1;
    // With an ambiguous/missing label, reattach only when the recorded exercise roster is fully
    // contained by exactly one authored day. Partial-overlap scoring would still be a guess.
    const rosterMatches = candidates.filter(({ day }) => loggedIds.every(id => (day?.exercises ?? []).includes(id)));
    return rosterMatches.length === 1 ? rosterMatches[0].index : -1;
}

export function historyLoadReason(reason, unit) {
    return typeof reason === 'string' ? reason.replace(/\b(\d+(?:\.\d+)?)\s*(lb|kg)\b/g,
        (_, value, from) => `${Math.round(convertHistoryLoad(value, from, unit) * 100) / 100} ${unit}`) : reason;
}

// A converted authored block may have years of real working sets but no
// canonical issued-roster receipts. Keep measured occurrences separate from
// target-based progression; do not reconstruct a receipt from a new plan.
export function legacyMeasuredHistoryBoundary(source,history,cursor) {
    const normalized=normalizeHistoryEntries(history,source?.id);
    const days=new Set((source?.days??[]).map(d=>d.id));
    const firstWeek=cursor?.weekIndex;
    if(!source?.id||source.custom!==true||source.engineSource==='pursuit-next'||
        source.config?.endless||!Number.isInteger(firstWeek)||firstWeek<1||
        firstWeek>Number(source.config?.weeks??source.weeks)||normalized.excluded.length||
        !normalized.entries.length||!days.size)return null;
    const seen=new Set(),occurrences=[];
    for(const row of normalized.entries){
        const key=JSON.stringify([row.weekIndex,row.dayId]);
        if(typeof row.id!=='string'||!row.id||!days.has(row.dayId)||
            !Number.isInteger(row.weekIndex)||row.weekIndex<1||row.weekIndex>firstWeek||
            !['lb','kg'].includes(row.unit)||seen.has(key)||
            !Object.values(row.perf??{}).some(perf=>completedHistorySets(perf).length))return null;
        seen.add(key);
        occurrences.push({id:row.id,dayId:row.dayId,weekIndex:row.weekIndex,date:Number(row.date)});
    }
    // A missing earlier occurrence is not proof of a completed week.
    for(let week=1;week<firstWeek;week++)for(const day of days)
        if(!seen.has(JSON.stringify([week,day])))return null;
    const protectedDayIds=[...days].filter(day=>seen.has(JSON.stringify([firstWeek,day])));
    if(protectedDayIds.length===days.size)return null;
    return {schemaVersion:1,programId:source.id,firstWeek,protectedDayIds,occurrences};
}

// The boundary is durable engine metadata, not a bounded undo snapshot.
// Even a subsequently imported or corrected earlier row may not acquire
// earned progression from a newly generated target.
export function isLegacyMeasuredHistory(program,entry) {
    const boundary=program?.nextEngine?.legacyMeasuredHistory;
    if(boundary==null||!entry||entry.programId!==program.id)return false;
    // An invalid migration fence cannot authorize target-based replay.
    if(boundary.schemaVersion!==1||boundary.programId!==program.id||
        !Number.isInteger(boundary.firstWeek)||boundary.firstWeek<1||
        !Array.isArray(boundary.protectedDayIds)||!Array.isArray(boundary.occurrences))return true;
    return boundary.occurrences.some(row=>row.id===entry.id)||
        !Number.isInteger(entry.weekIndex)||entry.weekIndex<boundary.firstWeek||
        (entry.weekIndex===boundary.firstWeek&&boundary.protectedDayIds.includes(entry.dayId));
}

export function legacyMeasuredOccurrenceMatches(program,entry) {
    const boundary=program?.nextEngine?.legacyMeasuredHistory;
    if(!isLegacyMeasuredHistory(program,entry)||!Array.isArray(boundary?.occurrences)||
        boundary.schemaVersion!==1||boundary.programId!==program.id)return false;
    return boundary.occurrences.filter(row=>row.id===entry.id&&row.dayId===entry.dayId&&
        row.weekIndex===entry.weekIndex&&row.date===Number(entry.date)).length===1;
}

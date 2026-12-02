import { createExerciseMap } from './exercise-db.js';
import { progressionInstruction } from './progression-style.js';
import { hasExplicitWeekRoster, shellDayForWeek, shellSupersetLinked, getNextShellCell, nextExerciseIdForShellExercise, resolveNextShellExerciseId, resolveLegacyExercise, shellPrescriptionFieldOwner, NextShellAdapterError } from './shell-projection.js';
import { advancedTechniqueFromCell } from './workout-runtime.js';
import { normalizeRequest, createMusclePrescriptions, focusedDirectWorkPolicyApplies, strengthContinuityDose } from './prescription.js';
import { PUBLIC_MEV_REGIONS, PUBLIC_REGION_MUSCLE, publicRegionMinimum, publicMevInternalSafetyCeiling, publicRegionContribution, publicMevLedger, strengthRegionalCarryoverTarget } from './public-mev.js';
import { createTrainingSetEvents } from './events.js';
import { deriveMuscleLedger } from './ledgers.js';
import { deriveArmCoverage } from './arm-coverage.js';
import { createEngineContext } from './engine-context.js';
import { auditProgram, createProgramAuditor } from './arbiter.js';
import { assessWeeklyRecovery } from './weekly-recovery.js';
import { buildProgramExplainability } from './explainability.js';
import { estimateSessionMinutes, finalizePlannedSession, repsForPhase, rirForPhase, restForExercise, progressionForExercise, progressionStyleForExercise } from './realizer.js';
import { prescriptionForSimulationWeek } from './simulation.js';
import { phasePolicyFor } from './phase-policy.js';
import { pruneGeneratedTechniques } from './techniques.js';
import { avoidableExerciseOverlap } from './exercise-economy.js';
import { INTENT_MUSCLES } from './topology.js';
import { makePlanned } from './realizer-prescriptions.js';
import { primaryMuscle, floorSpilloverAllowed } from './realizer-ranking.js';
import { requestedSoftMinimumForDay } from './capacity-policy.js';

const EPS = .001;
const STRENGTH = new Set(['primary_strength', 'secondary_strength', 'strength_support']);
// Repair may reduce an existing over-cap slot, but must not create a new over-cap dose.
const repairSetCap = (request, exercise) => Math.min(request.preferences.volumeApproach === 'minimalist' ? 3 : 5,
    Number.isFinite(exercise?.workingSetCap) ? exercise.workingSetCap : Infinity);
const LABELS = { upper_back: 'Upper back', lats: 'Lats', side_delts: 'Side delts', rear_delts: 'Rear delts', core: 'Core' };
const label = id => LABELS[id] || id.charAt(0).toUpperCase() + id.slice(1).replaceAll('_', ' ');
const fmt = n => Number(n.toFixed(1)).toString();
const workWeeks = p => Math.max(1, Number(p.config?.weeks ?? p.weeks) || 4);
const phaseOf = p => p.nextEngine.program.phase;
const requestOf = p => normalizeRequest(p.nextEngine.request);
const keyOf = (d, slot) => `${d.id}:${slot}`;
const sessionForDay = (p, d, index) => p.nextEngine.program.sessions.find((s, i) => d.id === `next-${i + 1}-${s.day}`) ?? p.nextEngine.program.sessions[index];
const engineRange = (value, fallback) => {
    const numbers = (Array.isArray(value) ? value : String(value ?? '').match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
    return numbers.length && numbers.every(Number.isFinite) ? [numbers[0], numbers[1] ?? numbers[0]] : fallback;
};
const snapshotContext = (program, legacyExercises) => {
    const request = requestOf(program);
    return { request, exerciseMap: createExerciseMap(request.customExercises),
        legacyMap: new Map(legacyExercises.map(e => [e.id, e])) };
};

// Resolve the live roster and exact prescribed cells once. The engine's
// volume audit and the displayed duration must not maintain different rest,
// technique, or superset calculations.
function projectShellSession(program, day, di, week, context) {
    day=shellDayForWeek(program,day,week);
    const { exerciseMap, legacyMap } = context;
    let missing = false;
    const source = sessionForDay(program, day, di);
    if (!source) return { session: null, missing: true };
    const exercises = day.exercises.map((id, slot) => {
        const key = keyOf(day, slot);
        const exerciseId = resolveNextShellExerciseId(program, day, slot, legacyMap.get(id));
        const def = exerciseMap.get(exerciseId);
        const cell = getNextShellCell(program, day, slot, week);
        if (!def || !cell || !Number.isFinite(cell.sets)) { missing = true; return null; }
        const canonical = source.exercises.find(e => e.exerciseId === exerciseId);
        const original = canonical ?? (day.executableWeekIndex == null ? source.exercises[slot] : undefined);
        return { ...original, exerciseId, name: def.name, sets: cell.sets, role: cell.role,
            progression: day.executableWeekIndex != null || !original?.progression
                ? progressionInstruction(cell.progressionStyle) : original.progression,
            progressionStyle: cell.progressionStyle,
            progressionSelection: cell.ownership.progressionStyle === 'user'
                ? { ...original?.progressionSelection, source: 'manual', confidence: 'high', reason: 'You selected this progression method.' }
                : original?.progressionSelection,
            prescription: { ...original?.prescription,
                reps: engineRange(cell.reps, original?.prescription?.reps),
                rir: engineRange(cell.rir, original?.prescription?.rir),
                effortProfile: cell.effortProfile,
                restSeconds: cell.rest != null && cell.rest !== '' && Number.isFinite(Number(cell.rest)) && Number(cell.rest) >= 0 ? Number(cell.rest) : 90 },
            advancedTechnique: advancedTechniqueFromCell(cell, original?.advancedTechnique),
            supersetGroup: undefined,
            shellKey: key, shellId: id, shellSlot: slot };
    }).filter(Boolean);
    for (let slot = 0; slot < exercises.length - 1; slot++) {
        if (shellSupersetLinked(program,day,slot,week) && !exercises[slot].supersetGroup && !exercises[slot + 1].supersetGroup) {
            exercises[slot].supersetGroup = `${day.id}:pair:${slot}`;
            exercises[slot + 1].supersetGroup = `${day.id}:pair:${slot}`;
        }
    }
    return { session: { ...source, shellDayId: day.id, exercises,
        estimatedMinutes: estimateSessionMinutes(exercises) }, missing };
}

// Read the same executable clock without building a muscle ledger for each
// Plan/Home day. A missing projection is not a verified duration.
export function estimateShellDayMinutes(program, day, week, legacyExercises = []) {
    if (program?.engineSource !== 'pursuit-next' || !program.nextEngine?.program
        || !program.nextEngine.request || !Array.isArray(program.days) || !day) return null;
    const di = program.days.findIndex(d => d.id === day.id);
    if (di < 0) return null;
    const projected = projectShellSession(program, day, di, week, snapshotContext(program, legacyExercises));
    return projected.missing ? null : projected.session?.estimatedMinutes ?? null;
}

// Read the live shell roster and the exact cells used by Program/Home/Workout. Neither the
// immutable generation snapshot nor legacy slotBias is a substitute for a current prescription.
export function captureShellVolumeSnapshot(program, week, legacyExercises = [], dayId = null, sharedContext = null) {
    if (!program?.nextEngine?.program || !program.nextEngine.request || !Array.isArray(program.days))
        return null;
    const context = sharedContext ?? snapshotContext(program, legacyExercises);
    const sessions = [];
    let missing = false;
    program.days.forEach((day, di) => {
        if (dayId && day.id !== dayId) return;
        const projected = projectShellSession(program, day, di, week, context);
        if (projected.missing) missing = true;
        if (projected.session) sessions.push(projected.session);
    });
    return summarizeProjectedShellSessions(sessions,missing,context);
}

function summarizeProjectedShellSessions(sessions,missing,context,projectedEvents=null){
    const {request,exerciseMap}=context;
    const events = projectedEvents ?? createTrainingSetEvents(sessions, request.customExercises, exerciseMap);
    const muscleLedger = deriveMuscleLedger(events);
    const regions = publicMevLedger(sessions, exerciseMap);
    const volume = Object.fromEntries(Object.entries(muscleLedger).map(([m, v]) => [m === 'core' ? 'abs' : m, v.fractionalSets]));
    delete volume.back;
    volume.lats = regions.lats;
    volume.upper_back = regions.upper_back;
    volume.shoulders = volume.front_delts + volume.side_delts + volume.rear_delts;
    delete volume.front_delts; delete volume.side_delts; delete volume.rear_delts;
    const subVolume = Object.fromEntries(['front_delts', 'side_delts', 'rear_delts'].map(m => [m, muscleLedger[m].fractionalSets]));
    return { sessions, events, muscleLedger, regions, volume, subVolume, armCoverage: deriveArmCoverage(sessions, exerciseMap), missing };
}

// Only week-local set changes may use this projection. Callers construct
// candidate by changing those cells alone, retaining the exact request,
// roster, ownership and all other weeks. Base belongs to current and week.
function projectChangedSetDays(current,candidate,week,legacyExercises,changedDayIds,base,context,requireCapacity=false){
    const overTime=s=>s.estimatedMinutes>s.maxMinutes+EPS;
    const full=()=>{
        const view=captureShellVolumeSnapshot(candidate,week,legacyExercises,null,context);
        return requireCapacity&&view?.sessions.some(overTime)?null:view;
    };
    if(!base||base.missing||base.sessions.length!==current.days.length||
        base.sessions.some((session,index)=>session.shellDayId!==current.days[index].id))
        return full();
    const sessions=[];
    const changed=new Set(changedDayIds);
    if(!changed.size||[...changed].some(id=>!current.days.some(day=>day.id===id)))return full();
    for(const [di,day] of current.days.entries()){
        if(!changed.has(day.id)){sessions.push(base.sessions[di]);continue;}
        const projection=projectShellSession(candidate,day,di,week,context);
        if(projection.missing||!projection.session)return full();
        sessions.push(projection.session);
    }
    // The caller already refuses over-capacity proposals. When explicitly
    // requested, reject from the exact same projected clock before rebuilding
    // any events or weekly ledgers. The ordinary public projection is unchanged.
    if(requireCapacity&&sessions.some(overTime))return null;
    // Reuse unchanged event segments by ordinal, not potentially repeated IDs.
    // Recompute all aggregate ledgers from the complete ordered event stream.
    const counts=base.sessions.map(session=>session.exercises.reduce((n,row)=>
        n+(context.exerciseMap.has(row.exerciseId)?Math.max(0,Math.ceil(row.sets)):0),0));
    const total=counts.reduce((n,x)=>n+x,0);
    let events=null;
    if(counts.every(Number.isSafeInteger)&&Array.isArray(base.events)&&base.events.length===total){
        events=[];
        let offset=0;
        for(const [di,session] of sessions.entries()){
            const segment=changed.has(current.days[di].id)
                ?createTrainingSetEvents([session],context.request.customExercises,context.exerciseMap)
                :base.events.slice(offset,offset+counts[di]);
            events.push(...segment);
            offset+=counts[di];
        }
    }
    return summarizeProjectedShellSessions(sessions,false,context,events);
}

// Construct only an engine-owned, positive-integer set-cell transaction.
// No roster, history, or manual prescription can be changed by this API.
export function projectSetCountChanges(current,week,legacyExercises,operations,before=null,sharedContext=null,requireCapacity=false){
    if(!current?.nextEngine?.program||!current.nextEngine.request||!Array.isArray(current.days)||
        !Number.isSafeInteger(week)||week<1||!Array.isArray(operations)||!operations.length)return null;
    const context=sharedContext??snapshotContext(current,legacyExercises);
    const cells={...current.nextWeekPrescriptions},seen=new Set(),changedDayIds=new Set();
    for(const {dayId,slot,sets} of operations){
        const day=current.days.find(d=>d.id===dayId);
        if(!day||!Number.isSafeInteger(slot)||slot<0||!Number.isSafeInteger(sets)||sets<1)return null;
        const key=keyOf(day,slot),cell=current.nextWeekPrescriptions?.[key]?.[week];
        if(seen.has(key)||!cell||!Number.isFinite(cell.sets)||
            getNextShellCell(current,day,slot,week)?.ownership?.sets!=='engine')return null;
        seen.add(key);changedDayIds.add(dayId);
        cells[key]={...cells[key],[week]:{...cell,sets}};
    }
    const candidate={...current,nextWeekPrescriptions:cells};
    const base=before??captureShellVolumeSnapshot(current,week,legacyExercises,null,context);
    const after=projectChangedSetDays(current,candidate,week,legacyExercises,changedDayIds,base,context,requireCapacity);
    return requireCapacity&&!after?null:{candidate,after};
}

export function projectSingleSetCountChange(current,week,legacyExercises,dayId,slot,sets,before=null,sharedContext=null,requireCapacity=false){
    return projectSetCountChanges(current,week,legacyExercises,[{dayId,slot,sets}],before,sharedContext,requireCapacity);
}

// Normal floors come from the same experience/phase/priority/capacity prescriptions as the
// allocator and arbiter. The explicit 5-day accumulation contract retains its public region MEVs.
export function shellVolumeTargets(program, normalizedRequest = null) {
    const request = normalizedRequest ?? requestOf(program), phase = phaseOf(program);
    const prescriptions = createMusclePrescriptions(request, phase);
    return PUBLIC_MEV_REGIONS.map(region => {
        const p = prescriptions.find(p => p.muscle === PUBLIC_REGION_MUSCLE[region]);
        const splitBack = p.muscle === 'back' ? .5 : 1;
        const mev = publicRegionMinimum(request, phase, region, p);
        const mav = Math.max(mev, p.preferred * splitBack);
        const mrv = Math.max(mav, publicMevInternalSafetyCeiling(request, phase, p.muscle, p.upper) * 1.2);
        return { part: region === 'core' ? 'abs' : region, region, muscle: p.muscle, label: label(region), mev, mav, mrv, priority: p.priority };
    });
}

export function shellDayMuscleBreakdown(program, day, week, legacyExercises = []) {
    const snapshot = captureShellVolumeSnapshot(program, week, legacyExercises, day.id);
    if (!snapshot) return null;
    const exerciseMap = createExerciseMap(requestOf(program).customExercises), map = {};
    for (const session of snapshot.sessions) for (const e of session.exercises) {
        const def = exerciseMap.get(e.exerciseId), credits = {};
        for (const [muscle, c] of Object.entries(def.muscles)) {
            if (muscle === 'back') continue;
            const part = ['front_delts', 'side_delts', 'rear_delts'].includes(muscle) ? 'shoulders' : muscle === 'core' ? 'abs' : muscle;
            credits[part] = (credits[part] || 0) + c.credit;
        }
        credits.lats = publicRegionContribution(def, 'lats');
        credits.upper_back = publicRegionContribution(def, 'upper_back');
        for (const [part, factor] of Object.entries(credits)) {
            if (factor <= 0) continue;
            const row = map[part] ?? (map[part] = { part, sets: 0, from: [] });
            row.sets += e.sets * factor;
            row.from.push({ id: e.shellId, name: e.name, slot: e.shellSlot, sets: e.sets, contrib: e.sets * factor, direct: factor >= .999, factor });
        }
    }
    return Object.values(map).filter(r => r.sets >= .5).map(r => ({ ...r, from: r.from.sort((a, b) => b.contrib - a.contrib) })).sort((a, b) => b.sets - a.sets);
}

export function auditShellVolume(program, legacyExercises = [], selectedWeek = null, sharedContext = null) {
    if (!program?.nextEngine?.program || !program.nextEngine.request)
        return { issues: [], volBias: {}, missing: true, targets: [] };
    const context = sharedContext??snapshotContext(program, legacyExercises);
    const targets = shellVolumeTargets(program, context.request);
    const count = workWeeks(program);
    if (selectedWeek != null && (!Number.isInteger(selectedWeek) || selectedWeek < 1 || selectedWeek > count))
        return { issues: [], volBias: {}, targets, weeks: [], timeIssues: [], missing: !(program.config?.deload && selectedWeek === count + 1), recovery: !!program.config?.deload && selectedWeek === count + 1 };
    const firstWeek = selectedWeek ?? 1;
    const weeks = Array.from({ length: selectedWeek == null ? count : 1 }, (_, i) =>
        captureShellVolumeSnapshot(program, i + firstWeek, legacyExercises, null, context)
        ?? { sessions: [], regions: Object.fromEntries(PUBLIC_MEV_REGIONS.map(r => [r, 0])), missing: true });
    if (selectedWeek != null && weeks[0].missing)
        return { issues: [], volBias: {}, targets, weeks, timeIssues: [], missing: true };
    const issues = [];
    for (const target of targets) {
        const values = weeks.map(s => s.regions[target.region]);
        const lo = Math.min(...values), hi = Math.max(...values);
        const status = lo + EPS < target.mev ? 'under' : hi > target.mrv + EPS ? 'over' : null;
        if (!status) continue;
        const v = status === 'under' ? lo : hi;
        const need = status === 'under' ? target.mev - v : v - target.mrv;
        issues.push({ ...target, v, status, need, fits: false,
            week: values.findIndex(n => Math.abs(n - v) < EPS) + firstWeek,
            fix: status === 'under' ? 'Add useful sets to existing movements first; rebalance other work if the session is full.' : 'Reduce accessory sets while protecting the rest of the plan.' });
    }
    issues.sort((a, b) => (a.status === 'under' ? 0 : 1) - (b.status === 'under' ? 0 : 1) || b.need - a.need);
    const timeIssues = weeks.flatMap((w, wi) => w.sessions.filter(s => s.estimatedMinutes > s.maxMinutes)
        .map(s => ({ week: wi + firstWeek, dayId: s.shellDayId, minutes: s.estimatedMinutes, maximum: s.maxMinutes })));
    return { issues, volBias: Object.fromEntries(issues.map(i => [i.part, i.status === 'under' ? Math.ceil(i.need) : -Math.ceil(i.need)])),
        targets, weeks, timeIssues, missing: weeks.some(w => w.missing) };
}

function baseSessions(program, legacyExercises, snapshot = null) {
    const live = snapshot ?? captureShellVolumeSnapshot(program, 1, legacyExercises);
    return live.sessions.map((s, di) => {
        const original = sessionForDay(program, program.days[di], di);
        const exercises = s.exercises.map(e => {
            const override = program.overrides?.[e.shellKey] ?? {};
            const userSets = shellPrescriptionFieldOwner(program, override, 'sets') === 'user' ? Number(override.sets) : null;
            return { ...e, sets: (Number.isFinite(userSets) && userSets > 0 ? userSets : null)
                ?? original.exercises.find(x => x.exerciseId === e.exerciseId)?.sets ?? e.sets };
        });
        return { ...s, exercises, estimatedMinutes: estimateSessionMinutes(exercises) };
    });
}

// Block transitions read a temporary live base view, not stale generation identities. Keep base
// set allocation for ordinary slots, honor explicit edits, and recalculate events/clock/audit for
// the current roster. The immutable source and executable week cells remain separate and untouched.
export function captureShellBaseProgram(program, legacyExercises = []) {
    if (!program?.nextEngine?.program || !program.nextEngine.request) return null;
    const context = snapshotContext(program, legacyExercises);
    // A revised block transitions from its final actual work roster, not
    // the now-historical opening roster. Ordinary programs retain base dose.
    const revised=hasExplicitWeekRoster(program);
    const live = captureShellVolumeSnapshot(program, revised?workWeeks(program):1, legacyExercises, null, context);
    if (!live || live.missing) return null;
    const sessions = revised?live.sessions:baseSessions(program, legacyExercises, live);
    const request = context.request;
    const events = createTrainingSetEvents(sessions, request.customExercises);
    const projected = { ...program.nextEngine.program, sessions, events, muscleLedger: deriveMuscleLedger(events) };
    projected.audit = auditProgram(projected, request);
    return projected;
}

function rebuild(program, changes, legacyExercises, addition = null, options = {}) {
    const preserveRoster = !!options.preserveRoster;
    const request = options.request??requestOf(program);
    // A repair step enumerates edits against one fixed base. Clone the
    // mutable session/row containers for each trial; nested prescription
    // data is read-only here. Do not share any trial's mutations.
    const sessions = options.baseSessions
        ?options.baseSessions.map(s=>({...s,exercises:s.exercises.map(e=>({...e}))}))
        :baseSessions(program, legacyExercises);
    const next = { ...program, days: program.days.map(d => ({ ...d, exercises: [...d.exercises] })),
        overrides: { ...program.overrides }, nextWeekPrescriptions: { ...program.nextWeekPrescriptions }, nextEngine: { ...program.nextEngine } };
    const setChanges = new Map();
    for (const change of changes) {
        const s = sessions.find(s => s.shellDayId === change.dayId), e = s?.exercises[change.slot];
        if (!e) return null;
        const key = e.shellKey;
        // Removing an exercise also removes its prescription. Ownership protection must run
        // before either kind of mutation, including consolidation of a redundant movement.
        if (shellPrescriptionFieldOwner(next, next.overrides?.[key] ?? {}, 'sets') === 'user')
            return null;
        if (change.remove) {
            if (preserveRoster) return null;
            if (['reps', 'rir', 'rest', 'tech', 'role', 'progressionStyle'].some(field =>
                shellPrescriptionFieldOwner(next, next.overrides?.[key] ?? {}, field) === 'user')) return null;
            const di = next.days.findIndex(d => d.id === change.dayId), day = next.days[di];
            day.exercises.splice(change.slot, 1);
            day.primaryIndex = Math.max(0, day.primaryIndex - (change.slot < day.primaryIndex ? 1 : 0));
            for (const field of ['overrides', 'nextWeekPrescriptions', 'progStyle', 'ss', 'slotBias', 'autoBias', 'rounds', 'weekOff', 'pairs']) {
                if (!next[field]) continue;
                const map = {};
                for (const [key, value] of Object.entries(next[field])) {
                    const prefix = `${day.id}:`;
                    if (!key.startsWith(prefix)) { map[key] = value; continue; }
                    const match = key.slice(prefix.length).match(/^(\d+)(.*)$/);
                    if (!match) { map[key] = value; continue; }
                    const index = Number(match[1]);
                    if (index === change.slot || (field === 'ss' && index === change.slot - 1)) continue;
                    map[`${prefix}${index > change.slot ? index - 1 : index}${match[2]}`] = value;
                }
                next[field] = map;
            }
            s.exercises.splice(change.slot, 1);
            s.exercises.forEach((ex, slot) => {
                ex.shellSlot = slot; ex.shellKey = keyOf(day, slot);
                if (ex.supersetGroup && ex.supersetGroup === e.supersetGroup) ex.supersetGroup = undefined;
            });
            continue;
        }
        // A user-owned manual set prescription is not raw material for Auto-fix. Earlier repair code
        // changed both the engine snapshot and the override mirror, which made one value have two
        // writers and could silently rewrite a lifter's deliberate edit. Fail this proposal instead
        // and let the search choose another engine-owned slot.
        e.sets += change.delta;
        if (change.delta > 0 && e.sets > repairSetCap(request, e)) return null;
        if (e.sets < (preserveRoster ? 1 : 2)) return null; // locked cycles may retain a one-set accessory instead of changing the roster
        setChanges.set(e, (setChanges.get(e) ?? 0) + change.delta);
        // Do not mirror generated set counts back into overrides. nextWeekPrescriptions is the
        // executable projection; nextEngine.program is the audited engine source. Overrides are only
        // for explicit user ownership plus identity metadata.
    }
    if (addition) {
        if (preserveRoster) return null;
        const di = next.days.findIndex(d => d.id === addition.dayId), day = next.days[di], s = sessions[di];
        const map = options.exerciseMap??createExerciseMap(request.customExercises);
        const firstIsolation = s.exercises.findIndex(e => !STRENGTH.has(e.role) && !map.get(e.exerciseId)?.flags.compound);
        const slot = firstIsolation < 0 ? day.exercises.length : firstIsolation, key = keyOf(day, slot);
        day.exercises.splice(slot, 0, addition.legacy.id);
        if (slot <= day.primaryIndex) day.primaryIndex++;
        for (const field of ['overrides', 'nextWeekPrescriptions', 'progStyle', 'ss', 'slotBias', 'autoBias', 'rounds', 'weekOff', 'pairs']) {
            if (!next[field]) continue;
            const shifted = {};
            for (const [oldKey, value] of Object.entries(next[field])) {
                const prefix = `${day.id}:`, match = oldKey.startsWith(prefix) ? oldKey.slice(prefix.length).match(/^(\d+)(.*)$/) : null;
                if (!match) { shifted[oldKey] = value; continue; }
                const index = Number(match[1]);
                if (field === 'ss' && index === slot - 1) continue;
                shifted[`${prefix}${index >= slot ? index + 1 : index}${match[2]}`] = value;
            }
            next[field] = shifted;
        }
        const e = { ...addition.exercise, shellKey: key, shellSlot: slot, shellId: addition.legacy.id };
        s.exercises.splice(slot, 0, e);
        s.exercises.forEach((ex, index) => { ex.shellSlot = index; ex.shellKey = keyOf(day, index); });
        // Generated slot identity lives here; its prescription/role/style live only in the regenerated
        // week cells and audited engine program. Do not create a second prescription owner in overrides.
        next.overrides[key] = { nextEngine: true, nextExerciseId: e.exerciseId, legacyExerciseId: addition.legacy.id };
        next.nextEngine.progressionPlan = [...(next.nextEngine.progressionPlan ?? []), {
            exerciseId: e.exerciseId, exerciseName: e.name, style: e.progressionStyle, source: 'auto',
            reason: 'This movement fills a weekly volume gap. Build reps within its target range before increasing the load.'
        }];
    }
    for (const session of sessions) {
        session.estimatedMinutes = estimateSessionMinutes(session.exercises);
        for (const [slot, exercise] of session.exercises.entries()) {
            const key = exercise.shellKey;
            const saved = next.nextWeekPrescriptions[key];
            if (saved) {
                const delta = setChanges.get(exercise);
                if (!delta) continue;
                const cells = { ...saved };
                // Apply the explicit change to the existing weekly curve.
                // Reprojecting the session reallocates rounding across other
                // exercises and overwrites prior week-specific engine repairs.
                for (let week = 1; week <= workWeeks(next); week++) {
                    const prior = saved[week];
                    if (!Number.isFinite(prior?.sets)) return null;
                    const sets = Math.max(1, prior.sets + delta);
                    if (sets > Math.max(prior.sets, repairSetCap(request, exercise))) return null;
                    cells[week] = { ...prior, sets };
                }
                next.nextWeekPrescriptions[key] = cells;
                continue;
            }
            // Only an inserted movement needs a new weekly projection.
            const cells = {};
            for (let week = 1; week <= workWeeks(next) + (next.config.deload ? 1 : 0); week++) {
                const deload = week > workWeeks(next);
                const generated = prescriptionForSimulationWeek(session, deload ? 'recovery' : phaseOf(next), deload ? 1 : week, deload ? 1 : workWeeks(next), {
                    experience: request.athlete.experience, scheduledRecovery: next.nextEngine.scheduledRecoveryDose === true
                }).exercises[slot];
                cells[week] = { sets: generated.sets, reps: generated.prescription.reps.join('-'),
                    rir: generated.prescription.rir.join('-'), rest: generated.prescription.restSeconds,
                    role: generated.role, progressionStyle: generated.progressionStyle, tech: null };
            }
            next.nextWeekPrescriptions[key] = cells;
        }
    }
    const events = createTrainingSetEvents(sessions, request.customExercises);
    const engine = { ...program.nextEngine.program, sessions, events, muscleLedger: deriveMuscleLedger(events) };
    engine.audit = options.evaluateAudit?options.evaluateAudit(engine):auditProgram(engine, request);
    next.nextEngine.program = engine;
    next.nextEngine.audit = engine.audit;
    return next;
}

const auditCounts = audit => {
    const counts = {};
    for (const f of audit.findings ?? []) {
        if (!['critical', 'major'].includes(f.severity)) continue;
        const key = `${f.code}:${f.sessionId ?? ''}:${f.severity}`;
        counts[key] = (counts[key] || 0) + 1;
    }
    return counts;
};
const deficit = a => a.issues.reduce((sum, i) => sum + i.need, 0);

function safeImprovement(before, after, candidate, baselineEngineAudit, changedKeys, request=null) {
    if (!candidate || after.missing || deficit(after) >= deficit(before) - EPS) return false;
    const setCap = (request??requestOf(candidate)).preferences.volumeApproach === 'minimalist' ? 3 : 5;
    for (let w = 0; w < after.weeks.length; w++) {
        const b = before.weeks[w], a = after.weeks[w];
        for (const t of before.targets) {
            const lo = Math.min(t.mev, b.regions[t.region]), hi = Math.max(t.mrv, b.regions[t.region]);
            if (a.regions[t.region] + EPS < lo || a.regions[t.region] > hi + EPS) return false;
        }
        for (let di = 0; di < a.sessions.length; di++) {
            const s = a.sessions[di];
            if (s.estimatedMinutes > Math.max(s.maxMinutes, b.sessions[di].estimatedMinutes)) return false;
            for (const e of s.exercises)
                if (changedKeys.has(e.shellKey) && e.sets > Math.max(
                    setCap,
                    b.sessions[di].exercises.find(x => x.shellKey === e.shellKey)?.sets ?? 0)) return false;
        }
    }
    const oldCounts = auditCounts(baselineEngineAudit), newCounts = auditCounts(candidate.nextEngine.audit);
    return Object.entries(newCounts).every(([key, n]) => n <= (oldCounts[key] || 0));
}

/** Static locked-cycle finishing pass. Base-set repair must finish first because rebuilding a
 * session regenerates all of its work-week cells. This pass touches generated work-week set counts
 * only, preserves exercise identity and strength roles, and never allows another region or the
 * session clock to leave its prior safe envelope. Tied worst weeks may require several individually
 * non-worsening trims before the block-wide maximum falls. */
export function reconcileLockedCycleWeekOverflows(program, legacyExercises = []) {
    let current = program, audit = auditShellVolume(program, legacyExercises), changed = false;
    const context = createEngineContext(requestOf(program));
    const safeCell = (before, after, issue) => {
        if (after.missing || deficit(after) > deficit(before) + EPS) return false;
        const bw = before.weeks[issue.week - 1], aw = after.weeks[issue.week - 1];
        if (!bw || !aw || aw.regions[issue.region] >= bw.regions[issue.region] - EPS) return false;
        for (let wi = 0; wi < after.weeks.length; wi++) {
            const b = before.weeks[wi], a = after.weeks[wi];
            for (const target of before.targets) {
                const lo = Math.min(target.mev, b.regions[target.region]);
                const hi = Math.max(target.mrv, b.regions[target.region]);
                if (a.regions[target.region] + EPS < lo || a.regions[target.region] > hi + EPS) return false;
            }
            for (let di = 0; di < a.sessions.length; di++)
                if (a.sessions[di].estimatedMinutes > Math.max(a.sessions[di].maxMinutes, b.sessions[di].estimatedMinutes)) return false;
        }
        return true;
    };
    for (let guard = 0; guard < 96; guard++) {
        const issue = audit.issues.find(x => x.status === 'over');
        if (!issue) break;
        const week = audit.weeks[issue.week - 1];
        const candidates = week.sessions.flatMap(session => session.exercises.map(exercise => ({ session, exercise,
            def: context.exerciseById(exercise.exerciseId) })))
            .filter(x => x.def && !STRENGTH.has(x.exercise.role) && x.exercise.sets > 1 && publicRegionContribution(x.def, issue.region) > 0)
            .sort((a, b) => (a.def.flags.compound ? 1 : 0) - (b.def.flags.compound ? 1 : 0) ||
                publicRegionContribution(b.def, issue.region) - publicRegionContribution(a.def, issue.region) ||
                b.exercise.sets - a.exercise.sets || a.exercise.shellKey.localeCompare(b.exercise.shellKey));
        let best = null;
        for (const x of candidates) {
            const key = x.exercise.shellKey, cells = current.nextWeekPrescriptions?.[key], prior = cells?.[issue.week];
            if (!prior || !Number.isFinite(prior.sets) || prior.sets <= 1) continue;
            const candidate = { ...current, nextWeekPrescriptions: { ...current.nextWeekPrescriptions,
                [key]: { ...cells, [issue.week]: { ...prior, sets: prior.sets - 1 } } } };
            const after = auditShellVolume(candidate, legacyExercises);
            if (!safeCell(audit, after, issue)) continue;
            const score = deficit(audit) - deficit(after);
            if (!best || score > best.score + EPS) best = { candidate, after, score };
        }
        if (!best) break;
        current = best.candidate;
        audit = best.after;
        changed = true;
    }
    return { program: current, after: audit, changed,
        status: audit.issues.some(x => x.status === 'over') ? (changed ? 'partial' : 'unable') : changed ? 'success' : 'unchanged' };
}

/** Finalize exact executable weeks, rather than increasing the entire base block to repair one
 * rounded week. Moves keep the roster, protected strength work, explicit edits, phase methods,
 * regional and focused-muscle envelopes, and session clock. Lookup context is shared for the pass. */
export function reconcileShellWeekDose(program, legacyExercises = [], options = {}) {
    if(hasExplicitWeekRoster(program)&&options.repairExplicitRemaining!==true)return {program,after:auditShellVolume(program,legacyExercises),
        timeIssues:[],changes:[],changed:false,status:'unable'};
    if (!program?.nextEngine?.program || !program.nextEngine.request || !Array.isArray(program.days))
        return { program, after: auditShellVolume(program, legacyExercises), timeIssues: [],
            changes: [], changed: false, status: 'unable' };
    const context = snapshotContext(program, legacyExercises), { request } = context;
    const targets = shellVolumeTargets(program, request);
    const prescriptions = createMusclePrescriptions(request, phaseOf(program));
    const floorObjective = snapshot => targets.reduce((sum, t) => sum + Math.max(0, t.mev - snapshot.regions[t.region])
        + Math.max(0, snapshot.regions[t.region] - t.mrv), 0)
        + prescriptions.reduce((sum,p)=>sum + (p.muscle==='front_delts'?0:Math.max(0,p.minimum*.85-snapshot.muscleLedger[p.muscle].fractionalSets))*4,0)
        + snapshot.sessions.reduce((sum, s) => sum + Math.max(0, s.estimatedMinutes - s.maxMinutes) * 4, 0);
    const evaluateAudit=createProgramAuditor(request,phaseOf(program));
    const weekAudit = snapshot => evaluateAudit({ ...program.nextEngine.program,
        sessions: snapshot.sessions, events: snapshot.events, muscleLedger: snapshot.muscleLedger });
    let current = program;
    const changes = [];
    for (let week = options.firstWeek ?? 1; week <= workWeeks(program); week++) {
        let before = captureShellVolumeSnapshot(current, week, legacyExercises, null, context);
        if (!before || before.missing) continue;
        const restore=options.restoreRoundedProductiveAccessories===true;
        if(restore&&week!==1)break; // retain the authored week-to-week taper
        const base=program.nextEngine.program;
        const phase=phaseOf(program);
        // A session can have four or more movements and still be underdosed.
        // In fresh entry weeks, recover audited base accessory work lost to
        // integer rounding; do not treat the exercise count as a dose proxy.
        const productiveEntry=restore&&['strength_accumulation','peak'].includes(phase)&&
            (phase!=='peak'||workWeeks(program)>1)&&request.preferences.volumeApproach!=='minimalist'&&
            (request.preferences.responseCapacityScale??1)>=.9;
        const baseRow=(s,e)=>base.sessions.find(d=>d.id===s.id)?.exercises.find(x=>x.exerciseId===e.exerciseId&&x.role===e.role);
        const entrySlots=new Set();
        if(productiveEntry)for(const session of before.sessions){
            const limit=request.schedule.days.find(d=>d.day===session.day);
            const singles=session.exercises.filter(e=>!STRENGTH.has(e.role)&&e.sets===1);
            if(session.maxMinutes<60||session.estimatedMinutes+8>session.maxMinutes||
                !(session.estimatedMinutes<(limit?.minMinutes??0)||singles.length>=2))continue;
            for(const e of singles){
                const d=context.exerciseMap.get(e.exerciseId);
                if(d&&!d.flags.barbell&&d.fatigue.systemic<=2&&d.fatigue.axial<=1&&
                    !e.advancedTechnique&&!e.supersetGroup&&((baseRow(session,e)?.sets??0)>=2||phase==='peak'&&(baseRow(session,e)?.sets??0)===1)&&
                    prescriptions.some(p=>p.priority!=='maintenance'&&p.preferred>0&&(d.muscles[p.muscle]?.credit??0)>=1)&&
                    getNextShellCell(current,current.days.find(day=>day.id===session.shellDayId),e.shellSlot,week)?.ownership.sets==='engine')
                    entrySlots.add(e.shellKey);
            }
        }
        const sparseIntents=new Set(before.sessions.filter(s=>phaseSessionUnderfill([s],request,phase)>0||
            s.exercises.some(e=>entrySlots.has(e.shellKey))).map(s=>s.intent));
        const restoreTargets=restore&&['strength_accumulation','peak'].includes(phase)&&base.muscleLedger?prescriptions.filter(p=>
            p.priority!=='maintenance'&&[...sparseIntents].some(intent=>INTENT_MUSCLES[intent]?.includes(p.muscle))).map(p=>({...p,
            fractionalFloor:phase==='strength_accumulation'?Math.min(p.preferred,base.muscleLedger[p.muscle].fractionalSets):0,
            directFloor:Math.min(p.directPreferred,base.muscleLedger[p.muscle].directSets)})):[];
        const objective=restore?snapshot=>restoreTargets.reduce((n,p)=>n+
            Math.max(0,p.fractionalFloor-snapshot.muscleLedger[p.muscle].fractionalSets)+
            Math.max(0,p.directFloor-snapshot.muscleLedger[p.muscle].directSets),0)+
            snapshot.sessions.reduce((n,s)=>n+s.exercises.filter(e=>entrySlots.has(e.shellKey)&&e.sets===1).length,0):floorObjective;
        for (let guard = 0; guard < 32 && objective(before) > EPS; guard++) {
            const allSlots = before.sessions.flatMap(s => s.exercises.map(e => ({ s, e,
                def: context.exerciseMap.get(e.exerciseId) }))).filter(x => x.def
                && (options.repairExplicitRemaining===true
                    ? getNextShellCell(current,current.days.find(d=>d.id===x.s.shellDayId),x.e.shellSlot,week)?.ownership.sets==='engine'
                    : shellPrescriptionFieldOwner(current,current.overrides?.[x.e.shellKey]??{},'sets')!=='user')
                && !options.isLockedSet?.(x.e.shellKey, week));
            const slots = allSlots.filter(x=>!STRENGTH.has(x.e.role));
            // Fresh accumulation only: if the final rounding cut an existing
            // strength anchor below its audited base and that is the only
            // source of a missing muscle floor, restore the lost set, never
            // exceed the base. No authored work, intensification or peak change.
            const anchorRestorations = options.restoreRoundedAnchors && phaseOf(program)==='hypertrophy_accumulation'
                ? allSlots.filter(x=>STRENGTH.has(x.e.role) && x.e.sets < (program.nextEngine.program.sessions.find(s=>s.id===x.s.id)?.exercises.find(e=>e.exerciseId===x.e.exerciseId)?.sets??0)) : [];
            const proposals = [];
            const slotsByKey=new Map(allSlots.map(x=>[x.e.shellKey,x]));
            const beforeObjective=objective(before),beforeFloor=restore?floorObjective(before):0;
            let recoveryBefore=null;
            const propose = operations => {
                const cells = { ...current.nextWeekPrescriptions },changedDayIds=new Set();
                for (const { key, delta } of operations) {
                    const prior = cells[key]?.[week];
                    const slot = slotsByKey.get(key);
                    if (!slot || !prior || !Number.isFinite(prior.sets) || prior.sets + delta < 1
                        || (delta > 0 && prior.sets + delta > repairSetCap(request, slot.e))) return;
                    if (STRENGTH.has(slot.e.role) && (delta!==1 || !anchorRestorations.includes(slot))) return;
                    cells[key] = { ...cells[key], [week]: { ...prior, sets: prior.sets + delta } };
                    changedDayIds.add(slot.s.shellDayId);
                }
                const candidate = { ...current, nextWeekPrescriptions: cells };
                const after = projectChangedSetDays(current,candidate,week,legacyExercises,changedDayIds,before,context);
                if (!after||after.missing) return;
                const afterObjective=objective(after);
                if(afterObjective>=beforeObjective-EPS)return;
                if(restore&&(floorObjective(after)>beforeFloor+EPS||
                    assessWeeklyRecovery(after.sessions,request).hardCollisions>(recoveryBefore??=assessWeeklyRecovery(before.sessions,request).hardCollisions)||
                    prescriptions.some(p=>after.muscleLedger[p.muscle].fractionalSets>Math.max(p.upper,before.muscleLedger[p.muscle].fractionalSets)+EPS)))return;
                for (const target of targets) {
                    const lo = Math.min(target.mev, before.regions[target.region]);
                    const hi = Math.max(target.mrv, before.regions[target.region]);
                    if (after.regions[target.region] < lo - EPS || after.regions[target.region] > hi + EPS) return;
                }
                for (const p of prescriptions) {
                    const b = before.muscleLedger[p.muscle].fractionalSets;
                    const a = after.muscleLedger[p.muscle].fractionalSets;
                    const hi = publicMevInternalSafetyCeiling(request, phaseOf(program), p.muscle, p.upper) * 1.2;
                    if (a < Math.min(p.minimum * .85, b) - EPS || a > Math.max(hi, b) + EPS) return;
                }
                if (after.sessions.some((s, i) => s.estimatedMinutes > Math.max(s.maxMinutes, before.sessions[i].estimatedMinutes))) return;
                // On equally productive repairs, prefer fewer sets on the receiving slot,
                // then the less loaded session. Dose and full audit remain the primary gates.
                const receiver = slots.find(x => operations.some(op => op.delta > 0 && op.key === x.e.shellKey));
                proposals.push({ candidate, after, operations, score: beforeObjective - afterObjective,
                    receiverSets: receiver?.e.sets ?? 0,
                    receiverSessionSets: receiver?.s.exercises.reduce((sum, e) => sum + e.sets, 0) ?? 0 });
            };
            const under = targets.filter(t => before.regions[t.region] < t.mev - EPS);
            const donors = slots.filter(x => x.e.sets > 1);
            const internalUnder=prescriptions.filter(p=>p.muscle!=='front_delts' && before.muscleLedger[p.muscle].fractionalSets+EPS<p.minimum*.85);
            const recipients = slots.filter(x => x.e.sets < repairSetCap(request, x.e) && (restore?
                x.s.maxMinutes>=60&&x.s.estimatedMinutes+8<=x.s.maxMinutes&&!x.def.flags.barbell&&x.def.fatigue.systemic<=2&&x.def.fatigue.axial<=1&&!x.e.advancedTechnique&&!x.e.supersetGroup&&
                getNextShellCell(current,current.days.find(d=>d.id===x.s.shellDayId),x.e.shellSlot,week)?.ownership.sets==='engine'&&
                x.e.sets<(base.sessions.find(s=>s.id===x.s.id)?.exercises.find(e=>e.exerciseId===x.e.exerciseId&&e.role===x.e.role)?.sets??0)&&
                (entrySlots.has(x.e.shellKey)&&x.e.sets===1||restoreTargets.some(p=>(x.def.muscles[p.muscle]?.credit??0)>0)):
                (under.some(t => publicRegionContribution(x.def, t.region) > 0) || internalUnder.some(p=>(x.def.muscles[p.muscle]?.credit??0)>0))));
            for (const x of recipients) propose([{ key: x.e.shellKey, delta: 1 }]);
            if(!restore)for (const x of donors) propose([{ key: x.e.shellKey, delta: -1 }]);
            const baselineCounts = auditCounts(weekAudit(before));
            const selectBest = () => proposals.sort((a, b) => b.score - a.score || a.receiverSets - b.receiverSets
                || a.receiverSessionSets - b.receiverSessionSets).find(p => {
                const counts = auditCounts(weekAudit(p.after));
                return Object.entries(counts).every(([key, n]) => n <= (baselineCounts[key] || 0));
            });
            let best = selectBest();
            // Try trades when no fully audited single move survives. A numerically promising
            // single move may fail a recovery/coverage guard; it must not suppress the trade search.
            if (!best&&!restore) {
                for (const r of recipients) for (const d of donors)
                    if (r.s.shellDayId === d.s.shellDayId && r.e.shellKey !== d.e.shellKey)
                        for (let n = 1; n <= Math.min(2, d.e.sets - 1); n++)
                            propose([{ key: r.e.shellKey, delta: 1 }, { key: d.e.shellKey, delta: -n }]);
                best = selectBest();
            }
            if (!best&&productiveEntry&&phase==='peak') {
                // When a peak row has only one base set, restore a useful pair
                // by reallocating a set, not increasing peak entry volume.
                // Donors retain at least two sets, so fragmentation cannot
                // merely move elsewhere. Preserve focused useful muscle dose.
                const engineOwned=x=>getNextShellCell(current,current.days.find(d=>d.id===x.s.shellDayId),x.e.shellSlot,week)?.ownership.sets==='engine';
                const receivers=slots.filter(x=>entrySlots.has(x.e.shellKey)&&x.e.sets===1&&engineOwned(x));
                const transferable=slots.filter(x=>x.e.sets>=3&&engineOwned(x)&&!x.e.advancedTechnique&&!x.e.supersetGroup&&
                    !x.def.flags.barbell&&x.def.fatigue.systemic<=2&&x.def.fatigue.axial<=1);
                for(const r of receivers)for(const d of transferable){
                    if(r.e.shellKey===d.e.shellKey)continue;
                    if(r.s.shellDayId!==d.s.shellDayId&&primaryMuscle(r.def)!==primaryMuscle(d.def))continue;
                    propose([{key:r.e.shellKey,delta:1},{key:d.e.shellKey,delta:-1}]);
                }
                best=proposals.filter(p=>p.operations.length===2&&prescriptions.every(t=>{
                    const beforeDose=before.muscleLedger[t.muscle],afterDose=p.after.muscleLedger[t.muscle];
                    const focused=['primary','specialization','high'].includes(t.priority);
                    return afterDose.fractionalSets+EPS>=Math.min(beforeDose.fractionalSets,focused?t.preferred:t.minimum)&&
                        afterDose.directSets+EPS>=Math.min(beforeDose.directSets,focused?t.directPreferred:t.directMinimum);
                })).sort((a,b)=>b.score-a.score||a.receiverSessionSets-b.receiverSessionSets).find(p=>
                    Object.entries(auditCounts(weekAudit(p.after))).every(([key,n])=>n<=(baselineCounts[key]||0)));
            }
            if (!best&&!restore) {
                // Only restore a rounded anchor for a genuine floor shortfall.
                for (const x of anchorRestorations) if (internalUnder.some(p=>(x.def.muscles[p.muscle]?.credit??0)>0))
                    propose([{key:x.e.shellKey,delta:1}]);
                best=selectBest();
            }
            if (!best) break;
            current = best.candidate; before = best.after;
            changes.push({ week, sets: best.operations,...(restore?{reason:'rounded_productive_entry_dose'}:{}) });
        }
    }
    const after = auditShellVolume(current, legacyExercises);
    const timeIssues = after.timeIssues ?? [];
    return { program: current, after, timeIssues, changes, changed: current !== program,
        status: !after.missing && !after.issues.length && !timeIssues.length ? (changes.length ? 'success' : 'unchanged')
            : changes.length ? 'partial' : 'unable' };
}

// Capacity is a hard constraint. Volume floors are guidance when the schedule cannot fit them.
// Trim only engine-owned accessory sets; never shorten prescribed strength rest or overwrite edits.
export function enforceShellWeekCapacity(program, legacyExercises = [], options = {}) {
    if(hasExplicitWeekRoster(program)&&options.repairExplicitRemaining!==true)return {program,changes:[]};
    let current = program;
    const changes = [];
    const context = snapshotContext(program, legacyExercises);
    const targets = shellVolumeTargets(program, context.request);
    const prescriptions = createMusclePrescriptions(context.request, phaseOf(program));
    // Hard capacity still wins when all options are costly. Prefer trims
    // that lose no additional necessary stimulus; consider both the public
    // regional ledger and the internal muscle ledger, not only clock time.
    const increasedGap = (before, after, floor) =>
        Math.max(0, Math.max(0, floor - after) - Math.max(0, floor - before));
    // Protect direct dose as well as fractional coverage; do not exchange an
    // explicitly targeted isolation for incidental compound credit when trimming.
    const priorityWeight = priority => ({primary:3,specialization:2.6,high:1.9,normal:1,maintenance:.12}[priority] ?? 1);
    const loss = (before, after) => ({
        minimum: targets.reduce((n, t) => n + increasedGap(before.regions[t.region], after.regions[t.region], t.mev), 0)
            + prescriptions.reduce((n, p) => n + increasedGap(before.muscleLedger[p.muscle].fractionalSets,
                after.muscleLedger[p.muscle].fractionalSets, p.minimum)
                + increasedGap(before.muscleLedger[p.muscle].directSets,
                    after.muscleLedger[p.muscle].directSets, p.directMinimum), 0),
        preferred: targets.reduce((n, t) => n + priorityWeight(t.priority) * increasedGap(before.regions[t.region], after.regions[t.region], t.mav), 0)
            + prescriptions.reduce((n, p) => n + priorityWeight(p.priority) * (
                increasedGap(before.muscleLedger[p.muscle].fractionalSets, after.muscleLedger[p.muscle].fractionalSets, p.preferred)
                + increasedGap(before.muscleLedger[p.muscle].directSets, after.muscleLedger[p.muscle].directSets, p.directPreferred)), 0)
    });
    for (let week = options.firstWeek ?? 1; week <= workWeeks(program); week++) {
        for (let guard = 0; guard < 400; guard++) {
            const before = captureShellVolumeSnapshot(current, week, legacyExercises);
            if (!before || before.missing) break;
            const over = before.sessions.filter(s => s.estimatedMinutes > s.maxMinutes);
            if (!over.length) break;
            const proposals = [];
            for (const session of over) for (const exercise of session.exercises) {
                const key = exercise.shellKey, prior = current.nextWeekPrescriptions?.[key]?.[week];
                if (STRENGTH.has(exercise.role) || exercise.sets <= 1 || !prior
                    || (options.repairExplicitRemaining===true
                        ? getNextShellCell(current,current.days.find(d=>d.id===session.shellDayId),exercise.shellSlot,week)?.ownership.sets!=='engine'
                        : shellPrescriptionFieldOwner(current,current.overrides?.[key]??{},'sets')==='user')
                    || options.isLockedSet?.(key, week)) continue;
                const candidate = { ...current, nextWeekPrescriptions: { ...current.nextWeekPrescriptions,
                    [key]: { ...current.nextWeekPrescriptions[key], [week]: { ...prior, sets: exercise.sets - 1 } } } };
                const after = captureShellVolumeSnapshot(candidate, week, legacyExercises, null, context);
                if (!after || after.missing) continue;
                const next = after.sessions.find(s => s.shellDayId === session.shellDayId);
                if (!next) continue;
                const saved = session.estimatedMinutes - next.estimatedMinutes;
                if (saved >= 0) proposals.push({ candidate, key, saved: saved || .01,
                    dayId: session.shellDayId, ...loss(before, after) });
            }
            const best = proposals.sort((a, b) => a.minimum - b.minimum || a.preferred - b.preferred
                || b.saved - a.saved || a.key.localeCompare(b.key))[0];
            if (!best) {
                const error = new NextShellAdapterError('NEXT_WEEK_CAPACITY_EXCEEDED', 'The final weekly prescription cannot fit the session limit while preserving strength work and user-owned sets. Increase session time or reduce the requested work.',
                    { suggestions: [{ code: 'increase_time', title: 'Choose a longer session' }, { code: 'reduce_work', title: 'Reduce requested work' }] });
                error.details = { week, sessions: over.map(s => ({ dayId: s.shellDayId, minutes: s.estimatedMinutes, maximum: s.maxMinutes })) };
                throw error;
            }
            current = best.candidate;
            changes.push({ week, sets: [{ key: best.key, delta: -1 }], reason: 'session_capacity' });
        }
    }
    // The bounded trim loop cannot certify an unfinished or incomplete week.
    const final = auditShellVolume(current, legacyExercises);
    if (final.missing || final.timeIssues.some(issue => issue.week >= (options.firstWeek ?? 1) || issue.week == null)) {
        const error = new NextShellAdapterError('NEXT_WEEK_CAPACITY_EXCEEDED',
            'The final weekly prescription could not be verified within the session limit. Review the requested work before accepting this program.');
        error.details = { sessions: final.timeIssues };
        throw error;
    }
    return { program: current, changes };
}

/**
 * M309: Retain feasible focused regional work at a hypertrophy -> strength
 * boundary. This is a set *reallocation* over the generated executable cells:
 * never alter exercises, strength anchors, repetitions, progression or user
 * edits. Accept moves only when every work-week is capacity-safe, public
 * regional bounds are preserved and complete engine audits do not regress.
 */
export function rebalanceFocusedStrengthEntry(previous, program, legacyExercises = [], priorSnapshot = null) {
    if ((!priorSnapshot && previous?.nextEngine?.program?.phase !== 'hypertrophy_accumulation')
        || program?.nextEngine?.program?.phase !== 'strength_accumulation')
        return program;
    const context = snapshotContext(program, legacyExercises);
    if (context.request.preferences.volumeApproach === 'minimalist') return program;
    const prior = priorSnapshot ?? captureShellVolumeSnapshot(previous, workWeeks(previous), legacyExercises);
    if (!prior || prior.missing) return program;
    const targets = shellVolumeTargets(program, context.request);
    const prescriptions = createMusclePrescriptions(context.request, 'strength_accumulation');
    const evaluateAudit=createProgramAuditor(context.request,'strength_accumulation');
    const focus = PUBLIC_MEV_REGIONS.filter(region => {
        const priority = context.request.goal.musclePriorities[PUBLIC_REGION_MUSCLE[region]];
        return ['high', 'specialization', 'primary'].includes(priority)
            && (prior.regions[region] || 0) >= 4;
    });
    if (!focus.length) return program;
    const preferred = Object.fromEntries(prescriptions.map(p => [p.muscle, p.preferred]));
    const desired = Object.fromEntries(focus.map(region => {
        const muscle = PUBLIC_REGION_MUSCLE[region];
        // Half of the actual last hypertrophy week, but capped against the
        // strength phase's useful preference. Back width and thickness are
        // separate; neither may consume the other's entire preference.
        const phaseAllowance = (Number(preferred[muscle]) || 0)
            * (muscle === 'back' ? .65 : 1.1);
        const upper = targets.find(t => t.region === region)?.mrv ?? 0;
        return [region, Math.min(prior.regions[region] * .5, phaseAllowance, upper)];
    }));
    let current = program;
    const changes = [];
    const weekCount = workWeeks(program);
    // Project and audit only potentially winning proposals. A rejected
    // candidate cannot affect another candidate or the stable tie rule.
    const permitted = (before, projectWeek, baselineAudits) => {
        if (before.weeks.length !== weekCount) return false;
        for (let wi = 0; wi < weekCount; wi++) {
            const bw = before.weeks[wi], aw = projectWeek(wi);
            if (!aw || aw.missing) return false;
            for (const target of targets) {
                const region = target.region;
                const lower = focus.includes(region)
                    ? bw.regions[region] - EPS
                    : Math.min(target.mev, bw.regions[region]) - EPS;
                if (aw.regions[region] < lower
                    || aw.regions[region] > Math.max(target.mrv, bw.regions[region]) + EPS)
                    return false;
            }
            for (const s of aw.sessions)
                if (s.estimatedMinutes > s.maxMinutes + EPS) return false;
            const nextAudit = evaluateAudit({ ...program.nextEngine.program,
                sessions: aw.sessions, events: aw.events, muscleLedger: aw.muscleLedger });
            const oldCounts = baselineAudits[wi];
            if (Object.entries(auditCounts(nextAudit)).some(([key, n]) => n > (oldCounts[key] || 0)))
                return false;
        }
        return true;
    };
    for (let step = 0; step < 3; step++) {
        const before = auditShellVolume(current, legacyExercises);
        if (before.missing) break;
        const first = before.weeks[0];
        const outstanding = focus
            .filter(region => desired[region] > first.regions[region] + .05)
            .sort((a, b) => (desired[b] - first.regions[b]) - (desired[a] - first.regions[a]));
        if (!outstanding.length) break;
        const baselineAudits = before.weeks.map(week => auditCounts(evaluateAudit({
            ...current.nextEngine.program, sessions: week.sessions, events: week.events,
            muscleLedger: week.muscleLedger })));
        let best = null;
        for (const region of outstanding) {
            const slots = first.sessions.flatMap(session => session.exercises.map(ex => ({
                session, ex, def: context.exerciseMap.get(ex.exerciseId)
            })));
            const editable = slot => !STRENGTH.has(slot.ex.role)
                && shellPrescriptionFieldOwner(current,
                    current.overrides?.[slot.ex.shellKey] ?? {}, 'sets') !== 'user';
            const recipients = slots.filter(slot => slot.def && editable(slot)
                && publicRegionContribution(slot.def, region) >= .4
                && Array.from({ length: weekCount }, (_, i) =>
                    current.nextWeekPrescriptions?.[slot.ex.shellKey]?.[i + 1]?.sets)
                    .every(sets => Number.isFinite(sets) && sets < 5))
                .sort((a, b) => publicRegionContribution(b.def, region)
                    - publicRegionContribution(a.def, region)
                    || a.ex.shellKey.localeCompare(b.ex.shellKey)).slice(0, 6);
            for (const recipient of recipients) {
                // A zero-donor candidate is preferred when genuine session
                // capacity remains. Otherwise search only same-day trades,
                // never strip prioritized work or strength-specific practice.
                const donors = slots.filter(slot => slot.session.shellDayId === recipient.session.shellDayId
                    && slot.ex.shellKey !== recipient.ex.shellKey && slot.def && editable(slot)
                    && focus.every(f => publicRegionContribution(slot.def, f) <= EPS)
                    && Array.from({ length: weekCount }, (_, i) =>
                        current.nextWeekPrescriptions?.[slot.ex.shellKey]?.[i + 1]?.sets)
                        .every(sets => Number.isFinite(sets) && sets > 1))
                    .sort((a, b) => a.ex.shellKey.localeCompare(b.ex.shellKey)).slice(0, 6);
                for (const donor of [null, ...donors]) {
                    const ops = [{ key: recipient.ex.shellKey, delta: 1 },
                        ...(donor ? [{ key: donor.ex.shellKey, delta: -1 }] : [])];
                    const cells = { ...current.nextWeekPrescriptions };
                    for (const op of ops) {
                        const existing = cells[op.key];
                        cells[op.key] = { ...existing };
                        for (let w = 1; w <= weekCount; w++)
                            cells[op.key][w] = { ...existing[w], sets: existing[w].sets + op.delta };
                    }
                    const candidate = { ...current, nextWeekPrescriptions: cells };
                    // Every op is on this same day, in each work week.
                    // The first-week regional gain is the complete ranking
                    // objective. A non-improving score cannot win, regardless
                    // of later audit outcomes. Audit all weeks for any winner.
                    const project=wi=>projectChangedSetDays(current,candidate,wi+1,legacyExercises,
                        [recipient.session.shellDayId],before.weeks[wi],context);
                    const firstAfter=project(0);
                    if(!firstAfter||firstAfter.missing)continue;
                    const gain = Math.min(desired[region], firstAfter.regions[region] ?? 0)
                        - Math.min(desired[region], first.regions[region]);
                    const score = gain - (donor ? .025 : 0);
                    if(gain<=.05||best&&score<=best.score+EPS)continue;
                    if(!permitted(before,wi=>wi===0?firstAfter:project(wi),baselineAudits))continue;
                    best = { candidate, region, ops, gain, score };
                }
            }
        }
        if (!best) break;
        current = best.candidate;
        changes.push({ region: best.region, creditedSetsGained: Math.round(best.gain * 10) / 10,
            operations: best.ops, weeks: weekCount });
    }
    const after = captureShellVolumeSnapshot(current, 1, legacyExercises);
    const unresolved = focus.filter(region => after && after.regions[region] + .05 < desired[region]);
    return { ...current, nextEngine: { ...current.nextEngine,
        focusedStrengthDose: { status: unresolved.length ? 'limited' : changes.length ? 'improved' : 'unchanged',
            changes, unresolved, target: desired, sourceWeek: workWeeks(previous),
            comparison: 'last_hypertrophy_week_to_first_strength_week' } } };
}

// Strength accumulation retains productive work; it is not a peak/taper. An
// already-large hypertrophy week may reduce fatigue, but never silently lose
// half its working sets. Return a typed refusal when the approved session
// duration/equipment constraints cannot safely support this continuity.
export function strengthEntryMinimumSets(previousSets, request = null) {
    if (!Number.isFinite(previousSets) || previousSets < 16) return 0;
    if (previousSets >= 130 && request?.schedule?.days?.length >= 5 &&
        request.schedule.days.every(day => day.maxMinutes >= 60) &&
        request.preferences?.volumeApproach !== 'minimalist' &&
        (request.preferences?.responseCapacityScale ?? 1) >= .9)
        return Math.ceil(previousSets * (request.schedule.days.every(day => day.maxMinutes >= 90) ? .60 : .55));
    // Monotone envelope of the prior thresholds. This is a review floor,
    // not authority to add nonproductive sets or override recovery/time caps.
    return previousSets < 68 ? Math.ceil(previousSets * .7)
        : Math.max(Math.ceil(67 * .7), Math.ceil(previousSets * .5));
}
// Preserve executable strength-week continuity using spare accessory capacity.
// Only engine-owned cells are eligible. Each single-set addition must preserve
// regional/muscle ceilings, session time and the complete engine audit vector.
export function preserveStrengthWeekContinuity(previous, program, legacyExercises = [], priorSnapshot = null) {
    if ((!priorSnapshot && previous?.nextEngine?.program?.phase !== 'hypertrophy_accumulation')
        || program?.nextEngine?.program?.phase !== 'strength_accumulation') return program;
    const prior = priorSnapshot ?? captureShellVolumeSnapshot(previous, workWeeks(previous), legacyExercises);
    if (!prior || prior.missing) return program;
    const count = view => view.sessions.reduce((n, s) => n + s.exercises.reduce((m, e) => m + e.sets, 0), 0);
    const context = snapshotContext(program, legacyExercises);
    const previousSets = count(prior), floor = strengthEntryMinimumSets(previousSets, context.request);
    const largeCarryover = floor > strengthEntryMinimumSets(previousSets);
    if (!floor) return program;
    const carryoverTarget = context.request.preferences.volumeApproach !== 'minimalist'
        && (context.request.preferences.responseCapacityScale ?? 1) >= .9
        ? Math.max(floor, Math.ceil(previousSets * .7)) : floor;
    const targets = shellVolumeTargets(program, context.request);
    const wantedMinutes = day => requestedSoftMinimumForDay(context.request, program.nextEngine.baseRequest, day);
    // Legacy authored exits supply the real roster and regional ledger, but
    // may predate internal muscle snapshots. Derive missing evidence from
    // that same roster rather than treating prior productive dose as zero.
    const priorMuscleLedger = prior.muscleLedger ?? deriveMuscleLedger(createTrainingSetEvents(prior.sessions, context.request.customExercises));
    const prescriptions = createMusclePrescriptions(context.request, 'strength_accumulation').map(p => ({...p,
        ...strengthContinuityDose(p, priorMuscleLedger[p.muscle], context.request.preferences)}));
    const continuityRegionTargets = Object.fromEntries(targets.map(t=>{
        const p=prescriptions.find(p=>p.muscle===t.muscle);
        const ordinary=strengthRegionalCarryoverTarget(t.region,prior.regions[t.region],p,t.priority);
        // Large established rosters need independent width/thickness targets.
        // Keep each within its share of the existing combined muscle ceiling.
        const established=largeCarryover&&t.muscle==='back'&&p.priority!=='maintenance'&&
            (context.request.preferences.athleteResponse?.muscles?.back?.doseScale??1)>=1
            ? Math.min((prior.regions[t.region]??0)*.5,p.upper*.5):0;
        return [t.region,Math.max(ordinary,established)];
    }));
    const regionTargets = Object.fromEntries(targets.map(t=>{
        const p=prescriptions.find(p=>p.muscle===t.muscle);
        return [t.region, Math.max(t.mav, continuityRegionTargets[t.region], Math.min((prior.regions[t.region]??0)*.65, (p?.target??0)*(t.muscle==='back'?.5:1)))];
    }));
    const evaluateAudit=createProgramAuditor(context.request,'strength_accumulation');
    const focusedPrescriptions=prescriptions.filter(p=>['high','specialization','primary'].includes(p.priority));
    const internalCeilings=Object.fromEntries(prescriptions.map(p=>[p.muscle,publicMevInternalSafetyCeiling(context.request,'strength_accumulation',p.muscle,p.upper)*1.2]));
    const priorityWeight = priority => ({primary:3,specialization:2.6,high:1.9,normal:1,maintenance:.12}[priority] ?? 1);
    const gain = (before, after, target) => Math.max(0, Math.min(after,target)-Math.min(before,target));
    const audit = view => auditCounts(evaluateAudit({ ...program.nextEngine.program,
        sessions: view.sessions, events: view.events, muscleLedger: view.muscleLedger }));
    let current = program;
    const changes = [];
    for (let week = 1; week <= workWeeks(program); week++) {
        let before = captureShellVolumeSnapshot(current, week, legacyExercises, null, context);
        if (!before || before.missing) continue;
        // Restore regional continuity even when the aggregate floor is met. Only
        // independently productive work may fill a set-count shortfall.
        const stepLimit=Math.max(0,carryoverTarget-count(before))+targets.length*3+before.sessions.reduce((n,s)=>n+s.exercises.length,0);
        let directFallback=false;
        // Cache only the actual current snapshot's evidence, within this
        // week. An accepted candidate has already calculated both values.
        let baselineCounts=null,baselineRecovery=null;
        for (let step=0; step<stepLimit; step++) {
            const belowFloor = count(before)<floor;
            const underTime = new Set(before.sessions.filter(s =>
                s.estimatedMinutes < wantedMinutes(s.day)
            ).map(s => s.shellDayId));
            const restoreCarryover = count(before)<carryoverTarget && underTime.size>0;
            const regionShortfall = targets.some(t => before.regions[t.region]+EPS<continuityRegionTargets[t.region]);
            const focusedShortfall=prescriptions.some(p=>['high','specialization','primary'].includes(p.priority)
                && (before.muscleLedger[p.muscle].fractionalSets+EPS<p.target || before.muscleLedger[p.muscle].directSets+EPS<p.directTarget));
            // On longer, non-minimalist strength sessions, a majority of single-set
            // accessories or an underfilled session with a single-set row is a
            // cue to look for useful second sets, not to inflate volume automatically.
            // Continue only while an audited productive second set exists. This
            // converges on the actual prescription, not a per-call budget.
            const fragmented = new Set(context.request.preferences.volumeApproach==='minimalist' ||
                (context.request.preferences.responseCapacityScale??1)<.9 ? [] :
                before.sessions.filter(s=>s.maxMinutes>=60&&s.estimatedMinutes+8<=s.maxMinutes).filter(s=>{
                    const accessories=s.exercises.filter(e=>!STRENGTH.has(e.role));
                    const singles=accessories.filter(e=>e.sets===1).length;
                    // A short day with one or two productive single-set rows
                    // need not be majority-single to warrant consolidation.
                    // The same muscle-gain, ownership, time and audit gates below
                    // still decide whether any second set is justified.
                    return accessories.length>=3&&(singles*2>accessories.length||
                        (singles>0&&underTime.has(s.shellDayId)));
                }).map(s=>s.shellDayId));
            const fragmentationOnly=!belowFloor&&!regionShortfall&&!focusedShortfall&&!restoreCarryover;
            // Only after the normal continuity/fragmentation work has
            // converged, look for independent direct-work shortfalls.
            // Do not let a low-direct-dose predecessor cap this preference.
            // Restrict this fallback to productive small-muscle isolation
            // on underfilled long sessions; ordinary split scoring is unchanged
            // unless an explicit focused direct deficit can actually be repaired.
            // An unresolved regional or fragmentation objective can have no
            // legal recipient. Convergence means exhausting legal proposals,
            // not requiring every soft objective to have reached its target.
            // Switch only after the ordinary scan fails or has no objective.
            const directOnly=directFallback||(fragmentationOnly&&!fragmented.size);
            const directNeeds=directOnly?prescriptions.filter(p=>
                ['biceps','triceps','side_delts','rear_delts','calves','traps','forearms'].includes(p.muscle)
                && focusedDirectWorkPolicyApplies(context.request,'strength_accumulation',p.muscle)
                && before.muscleLedger[p.muscle].directSets+EPS<Math.max(p.directPreferred,p.directTarget)):[];
            if(directOnly&&!directNeeds.length)break;
            // Projected exercise rows own shellKey/shellSlot, but the
            // session owns shellDayId. Resolve the actual parent rather
            // than testing an absent row-level field (which rejects every
            // direct fallback proposal even on a short workout).
            const directEligible=e=>{
                if(e.role!=='hypertrophy_isolation'||e.advancedTechnique)return false;
                const session=before.sessions.find(s=>s.exercises.includes(e));
                if(!session||!underTime.has(session.shellDayId))return false;
                if(wantedMinutes(session.day)<60)return false;
                const def=context.exerciseMap.get(e.exerciseId);
                if(!def||def.flags.barbell||def.fatigue.systemic>2||def.fatigue.axial>1||
                    !directNeeds.some(p=>(def.muscles[p.muscle]?.credit??0)>=1))return false;
                // A compatible generated superset need not lose useful
                // direct volume. Keep the link and partner prescription
                // unchanged: a remaining unpaired round is ordinary work.
                // Never extend a user-owned or locally interfering pair.
                if(e.supersetGroup){
                    const pair=session.exercises.filter(x=>x.supersetGroup===e.supersetGroup);
                    const partner=pair.find(x=>x!==e);
                    const other=partner&&context.exerciseMap.get(partner.exerciseId);
                    const day=current.days.find(d=>d.id===session.shellDayId);
                    if(pair.length!==2||!other||partner.advancedTechnique||STRENGTH.has(partner.role)||
                        Math.abs(e.sets+1-partner.sets)>1||
                        pair.some(x=>getNextShellCell(current,day,x.shellSlot,week)?.ownership.sets!=='engine')||
                        Object.keys(def.muscles).some(m=>(def.muscles[m]?.credit??0)>=.5&&(other.muscles[m]?.credit??0)>=.5))return false;
                }
                return true;
            };
            let accepted = null;
            const parentDayByRow=new Map(before.sessions.flatMap(s=>s.exercises.map(e=>[e,s.shellDayId])));
            const slots = before.sessions.flatMap(s => s.exercises)
                .filter(e => !STRENGTH.has(e.role) && e.sets < repairSetCap(context.request, e)
                    && shellPrescriptionFieldOwner(current, current.overrides?.[e.shellKey] ?? {}, 'sets') !== 'user'
                    && (directOnly || !restoreCarryover || belowFloor || regionShortfall || focusedShortfall || underTime.has(parentDayByRow.get(e)))
                    && (!directOnly||directEligible(e))
                    && (!fragmentationOnly || directOnly || e.sets===1 && before.sessions.some(s=>fragmented.has(s.shellDayId)&&s.exercises.includes(e))
                        && !e.advancedTechnique && !e.supersetGroup
                        && prescriptions.some(p=>p.priority!=='maintenance'&&p.preferred>0&&
                            (context.exerciseMap.get(e.exerciseId)?.muscles[p.muscle]?.credit??0)>=1&&
                            (context.request.preferences.athleteResponse?.muscles?.[p.muscle]?.doseScale??1)>=1))
                    && getNextShellCell(current,current.days.find(d=>e.shellKey===keyOf(d,e.shellSlot)),e.shellSlot,week)?.ownership.sets==='engine')
                .sort((a, b) => a.sets - b.sets || a.shellKey.localeCompare(b.shellKey));
            for (const exercise of slots) {
                const key = exercise.shellKey, cell = current.nextWeekPrescriptions?.[key]?.[week];
                if (!cell || !Number.isFinite(cell.sets)) continue;
                const proposal=projectSingleSetCountChange(current,week,legacyExercises,parentDayByRow.get(exercise),exercise.shellSlot,cell.sets+1,before,context,true);
                if(!proposal)continue;
                const {candidate,after}=proposal;
                if (!after || after.missing || count(after) !== count(before) + 1
                    || after.sessions.some(s => s.estimatedMinutes > s.maxMinutes + EPS)) continue;
                if (targets.some(t => after.regions[t.region] > Math.max(t.mrv, before.regions[t.region]) + EPS)) continue;
                if (prescriptions.some(p => after.muscleLedger[p.muscle].fractionalSets > Math.max(
                    internalCeilings[p.muscle],
                    before.muscleLedger[p.muscle].fractionalSets) + EPS)) continue;
                const regionalGain = targets.reduce((n,t)=>n+priorityWeight(t.priority)*gain(before.regions[t.region],after.regions[t.region],continuityRegionTargets[t.region]),0);
                const focusedGain=focusedPrescriptions.reduce((n,p)=>n+
                    gain(before.muscleLedger[p.muscle].fractionalSets,after.muscleLedger[p.muscle].fractionalSets,p.target)
                    +gain(before.muscleLedger[p.muscle].directSets,after.muscleLedger[p.muscle].directSets,p.directTarget),0);
                if(!directOnly&&!fragmentationOnly && !belowFloor && !restoreCarryover && regionalGain<=EPS && focusedGain<=EPS)continue;
                const minimumGain = targets.reduce((n,t)=>n+gain(before.regions[t.region],after.regions[t.region],t.mev),0)
                    + prescriptions.reduce((n,p)=>n+gain(before.muscleLedger[p.muscle].fractionalSets,after.muscleLedger[p.muscle].fractionalSets,p.minimum)
                        + gain(before.muscleLedger[p.muscle].directSets,after.muscleLedger[p.muscle].directSets,p.directMinimum),0);
                // Large established blocks may need more than the generic
                // strength preference to clear the continuity review. Credit
                // only established muscle work within the phase ceiling.
                const carryoverPreference = (p, field, preferred) => belowFloor && largeCarryover &&
                    p.priority!=='maintenance' && p.preferred>0 &&
                    (context.request.preferences.athleteResponse?.muscles?.[p.muscle]?.doseScale??1)>=1
                    ? Math.max(preferred,Math.min(p.upper,priorMuscleLedger[p.muscle][field]*.75)) : preferred;
                const preferredGain = targets.reduce((n,t)=>n+priorityWeight(t.priority)*gain(before.regions[t.region],after.regions[t.region],regionTargets[t.region]),0)
                    + prescriptions.reduce((n,p)=>n+priorityWeight(p.priority)*(
                        gain(before.muscleLedger[p.muscle].fractionalSets,after.muscleLedger[p.muscle].fractionalSets,carryoverPreference(p,'fractionalSets',Math.max(p.preferred,p.target)))
                        + gain(before.muscleLedger[p.muscle].directSets,after.muscleLedger[p.muscle].directSets,carryoverPreference(p,'directSets',Math.max(p.directPreferred,p.directTarget)))),0);
                // This fallback must independently improve focused direct
                // dose without crossing that muscle's combined upper bound.
                if(directOnly&&!directNeeds.some(p=>
                    gain(before.muscleLedger[p.muscle].directSets,after.muscleLedger[p.muscle].directSets,Math.max(p.directPreferred,p.directTarget))>EPS
                    && after.muscleLedger[p.muscle].fractionalSets<=p.upper+EPS))continue;
                // Rank productive additions; a continuity floor is not a license for filler.
                if (minimumGain <= EPS && preferredGain <= EPS) continue;
                if (!accepted || minimumGain > accepted.minimumGain + EPS
                    || (Math.abs(minimumGain-accepted.minimumGain)<=EPS && preferredGain>accepted.preferredGain+EPS)) {
                    baselineRecovery??=assessWeeklyRecovery(before.sessions,context.request).hardCollisions;
                    const afterRecovery=assessWeeklyRecovery(after.sessions,context.request).hardCollisions;
                    if(afterRecovery>baselineRecovery)continue;
                    baselineCounts??=audit(before);
                    const afterCounts=audit(after);
                    if(Object.entries(afterCounts).some(([key,n])=>n>(baselineCounts[key]||0)))continue;
                    accepted = { candidate, after, key, minimumGain, preferredGain, afterRecovery, afterCounts };
                }
            }
            if (!accepted) {
                // A blocked ordinary objective must not prevent a feasible
                // independent direct-work proposal from being evaluated.
                if(!directOnly){directFallback=true;continue;}
                break;
            }
            current = accepted.candidate;
            before = accepted.after;
            baselineRecovery=accepted.afterRecovery;
            baselineCounts=accepted.afterCounts;
            changes.push({ week, key: accepted.key, delta: 1 });
            if(directOnly)directFallback=true;
        }
    }
    const paired=consolidateGeneratedAccessoryPairs(current,legacyExercises,{strengthDirectOnly:true});
    if (!changes.length&&!paired.changes.length) return program;
    current = { ...paired.program, nextEngine: { ...paired.program.nextEngine,
        strengthWeekContinuity: { previousSets, minimumWeeklySets: floor, changes } } };
    return attachRegionalDose(current, legacyExercises, [
        ...(program.nextEngine.regionalDose?.changes ?? []),
        ...changes.map(({ week, key, delta }) => ({ week, sets: [{ key, delta }], reason: 'strength_week_continuity' })),
        ...paired.changes
    ]);
}

// Prefer ordinary accessory pairs in fresh, unissued work weeks. This
// operates on the actual saved week cells, not on the ranked base plan.
// Budget-neutral trades are tried first; extra sets are considered only
// for an independently productive accumulation shortfall. Never force a
// second set through recovery, a manual prescription, or a hard constraint.
export function consolidateGeneratedAccessoryPairs(program, legacyExercises = [], {strengthDirectOnly=false,reviewBoundary=null} = {}) {
    // Generated candidates may repair every work week. A protected review
    // explicitly authorizes only its unissued weeks and sessions. In that
    // case canonical week identities already own each cell and no roster
    // metadata is written by this set-only transaction.
    if(!program?.nextEngine?.program||hasExplicitWeekRoster(program)&&!reviewBoundary)return {program,changes:[]};
    if(reviewBoundary&&(!strengthDirectOnly||!Number.isInteger(reviewBoundary.firstWeek)||
        reviewBoundary.firstWeek<1||reviewBoundary.firstWeek>workWeeks(program)||
        typeof reviewBoundary.isIssued!=='function'||program.config?.percentScheme||
        program.config?.progression==='manual'))return {program,changes:[]};
    const context=snapshotContext(program,legacyExercises), {request}=context,phase=phaseOf(program);
    if(strengthDirectOnly&&phase!=='strength_accumulation')return {program,changes:[]};
    if(phase==='recovery'||request.preferences.volumeApproach==='minimalist'||
        (request.preferences.responseCapacityScale??1)<.9)return {program,changes:[]};
    const prescriptions=createMusclePrescriptions(request,phase),targets=shellVolumeTargets(program,request);
    const evaluateAudit=createProgramAuditor(request,phase);
    const accumulation=['hypertrophy_accumulation','strength_accumulation','mixed_accumulation'].includes(phase);
    const focus=p=>['primary','specialization','high'].includes(p.priority);
    const useful=(ledger,p)=>Math.min(ledger[p.muscle].fractionalSets,p.preferred)+Math.min(ledger[p.muscle].directSets,p.directPreferred);
    const count=v=>v.sessions.reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0);
    let current=program;
    const changes=[];
    for(let week=reviewBoundary?.firstWeek??1;week<=workWeeks(program);week++){
        let before=captureShellVolumeSnapshot(current,week,legacyExercises,null,context);
        if(!before||before.missing)continue;
        const audit=v=>evaluateAudit({...program.nextEngine.program,sessions:v.sessions,events:v.events,muscleLedger:v.muscleLedger});
        if(audit(before).result!=='pass')continue;
        const originalCount=count(before);
        const previous=week>1?captureShellVolumeSnapshot(current,week-1,legacyExercises,null,context):null;
        for(let pass=0;pass<12;pass++){
            const rows=before.sessions.flatMap(s=>s.exercises.map(e=>({s,e,def:context.exerciseMap.get(e.exerciseId)})))
                .filter(({s,e,def})=>def&&['hypertrophy_isolation','hypertrophy_compound'].includes(e.role)&&
                    (!reviewBoundary||!reviewBoundary.isIssued(s.shellDayId,week))&&
                    !e.advancedTechnique&&(!e.supersetGroup||strengthDirectOnly)&&s.maxMinutes>=60&&
                    getNextShellCell(current,current.days.find(d=>d.id===s.shellDayId),e.shellSlot,week)?.ownership.sets==='engine'&&
                    (request.preferences.athleteResponse?.muscles?.[primaryMuscle(def)]?.doseScale??1)>=1);
            // The same direct-work policy applies to every eligible focused
            // muscle, not just triceps. A compound can be direct for its primary muscle.
            const focusedDirect=x=>prescriptions.filter(p=>focusedDirectWorkPolicyApplies(request,phase,p.muscle)&&
                (x.def.muscles[p.muscle]?.credit??0)>=1&&
                before.muscleLedger[p.muscle].directSets+EPS<p.directPreferred);
            // A weekly direct target can be satisfied by an uneven 5+1
            // distribution. Treat the single-set slot as a separate quality
            // problem, not as evidence that the whole muscle needs more sets.
            const wantedMinutes=day=>requestedSoftMinimumForDay(request,program.nextEngine.baseRequest,day);
            const directTargetsFor=x=>prescriptions.filter(p=>p.priority!=='maintenance'&&p.preferred>0&&
                (x.def.muscles[p.muscle]?.credit??0)>=1&&
                (request.preferences.athleteResponse?.muscles?.[p.muscle]?.doseScale??1)>=1);
            const directSlot=x=>x.e.role==='hypertrophy_isolation'&&!x.def.flags.barbell&&
                x.def.fatigue.systemic<=2&&x.def.fatigue.axial<=1&&
                wantedMinutes(x.s.day)>=40&&directTargetsFor(x).length>0;
            // Other productive direct isolation work deserves the same chance
            // to pair, but only a real deficit or dose-neutral trade justifies
            // an ordinary nonfocused second set.
            const structuralDirect=x=>directSlot(x)&&directTargetsFor(x).some(p=>
                p.muscle==='triceps'||focusedDirectWorkPolicyApplies(request,phase,p.muscle));
            const receivers=rows.filter(x=>x.e.sets===1&&repairSetCap(request,x.e)>=2&&(!strengthDirectOnly||directSlot(x)));
            const donors=rows.filter(x=>x.e.sets>=3);
            if(!receivers.length)break;
            const recovery=assessWeeklyRecovery(before.sessions,request);
            let best=null;
            for(const r of receivers){
                const deficit=prescriptions.some(p=>p.priority!=='maintenance'&&(r.def.muscles[p.muscle]?.credit??0)>=1&&
                    (before.muscleLedger[p.muscle].fractionalSets+EPS<p.preferred||before.muscleLedger[p.muscle].directSets+EPS<p.directPreferred));
                const directNeeds=focusedDirect(r);
                const directPair=directNeeds.length>0;
                const structuralPair=strengthDirectOnly&&structuralDirect(r);
                const canAdd=accumulation&&(deficit||directPair||structuralPair)&&!r.def.flags.barbell&&r.def.fatigue.systemic<=2&&r.def.fatigue.axial<=1&&
                    r.s.estimatedMinutes+8<=r.s.maxMinutes&&
                    // Shorter or capacity-relaxed strength days may trade sets,
                    // but do not gain sets under the structural pairing policy.
                    (!structuralPair||(wantedMinutes(r.s.day)>=60&&
                        r.s.estimatedMinutes<wantedMinutes(r.s.day)))&&
                    (week<workWeeks(program)||program.nextEngine.scheduledRecoveryDose===true||directPair||structuralPair||
                        (strengthDirectOnly&&directSlot(r)&&deficit));
                // Prefer the same muscle, then compatible work in the same session.
                const options=[...donors.filter(d=>primaryMuscle(d.def)===primaryMuscle(r.def)||(!strengthDirectOnly&&d.s.shellDayId===r.s.shellDayId)),
                    ...(canAdd?[null]:[])];
                for(const d of options){
                    const operations=[{key:r.e.shellKey,delta:1},...(d?[{key:d.e.shellKey,delta:-1}]:[])];
                    const cells={...current.nextWeekPrescriptions};
                    let valid=true;
                    for(const {key,delta} of operations){
                        const old=cells[key]?.[week];
                        if(!old||!Number.isFinite(old.sets)){valid=false;break;}
                        cells[key]={...cells[key],[week]:{...old,sets:old.sets+delta}};
                    }
                    if(!valid)continue;
                    const candidate={...current,nextWeekPrescriptions:cells};
                    const after=projectChangedSetDays(current,candidate,week,legacyExercises,
                        d?[r.s.shellDayId,d.s.shellDayId]:[r.s.shellDayId],before,context,true);
                    if(!after||after.missing||count(after)!==count(before)+(d?0:1)||
                        after.sessions.some(s=>s.estimatedMinutes>s.maxMinutes+EPS))continue;
                    if(phase==='peak'&&(count(after)>originalCount||previous&&count(after)>count(previous)))continue;
                    if(strengthDirectOnly){
                        // Keep each generated superset intact. Both partners
                        // must be engine-owned; no worsening of an already
                        // unequal pair beyond the existing two-set tolerance.
                        const validPair=x=>{
                            if(!x.e.supersetGroup)return true;
                            const pair=x.s.exercises.filter(e=>e.supersetGroup===x.e.supersetGroup);
                            const day=current.days.find(day=>day.id===x.s.shellDayId);
                            const next=after.sessions.find(day=>day.shellDayId===x.s.shellDayId);
                            if(pair.length!==2||!next||pair.some(e=>STRENGTH.has(e.role)||e.advancedTechnique||
                                getNextShellCell(current,day,e.shellSlot,week)?.ownership.sets!=='engine'))return false;
                            const updated=pair.map(e=>next.exercises.find(n=>n.shellKey===e.shellKey));
                            return updated.every(e=>e?.supersetGroup===x.e.supersetGroup)&&
                                Math.abs(updated[0].sets-updated[1].sets)<=Math.max(2,Math.abs(pair[0].sets-pair[1].sets));
                        };
                        if(!validPair(r)||d&&!validPair(d))continue;
                        // A dose-neutral trade must not reduce actual direct
                        // work for the receiving muscle, even above preference.
                        if(prescriptions.some(p=>(r.def.muscles[p.muscle]?.credit??0)>=1&&
                            after.muscleLedger[p.muscle].directSets+EPS<before.muscleLedger[p.muscle].directSets))continue;
                    }
                    if(targets.some(t=>after.regions[t.region]+EPS<Math.min(before.regions[t.region],t.mev)||
                        after.regions[t.region]>Math.max(before.regions[t.region],t.mrv)+EPS))continue;
                    if(prescriptions.some(p=>{
                        const b=before.muscleLedger[p.muscle],a=after.muscleLedger[p.muscle];
                        return a.fractionalSets+EPS<Math.min(b.fractionalSets,focus(p)?p.preferred:p.minimum)||
                            a.directSets+EPS<Math.min(b.directSets,focus(p)?p.directPreferred:p.directMinimum)||
                            a.fractionalSets>Math.max(b.fractionalSets,p.upper)+EPS;
                    }))continue;
                    const gain=prescriptions.reduce((n,p)=>n+(focus(p)?3:1)*(useful(after.muscleLedger,p)-useful(before.muscleLedger,p)),0);
                    const pairGain=directNeeds.reduce((n,p)=>n+Math.max(0,
                        Math.min(p.directPreferred,after.muscleLedger[p.muscle].directSets)-
                        Math.min(p.directPreferred,before.muscleLedger[p.muscle].directSets)),0);
                    // Prefer purposeful direct accessory pairs over filler.
                    if(gain< -EPS||!d&&gain<=EPS&&!pairGain&&!structuralPair)continue;
                    const score=(d?1000:0)+gain+pairGain*10;
                    if(best&&score<=best.score+EPS)continue;
                    if(audit(after).result!=='pass'||assessWeeklyRecovery(after.sessions,request).hardCollisions>recovery.hardCollisions)continue;
                    best={candidate,after,operations,score};
                }
            }
            if(!best)break;
            current=best.candidate;before=best.after;
            changes.push({week,sets:best.operations,reason:strengthDirectOnly?'strength_direct_accessory_pair':'productive_accessory_pair'});
        }
    }
    return {program:current,changes};
}

export function finalizeGeneratedShellVolume(program, legacyExercises = [], options = {}) {
    return finalizeGeneratedShellVolumeWithAudit(program,legacyExercises,options).program;
}
function finalizeGeneratedShellVolumeWithAudit(program, legacyExercises, options) {
    if (!program?.nextEngine?.program || !program.nextEngine.request)
        return {program,audit:null};
    program = pruneGeneratedShellTechniques(program, legacyExercises);
    const result = reconcileShellWeekDose(program, legacyExercises, {...options,restoreRoundedProductiveAccessories:false});
    const capacity = enforceShellWeekCapacity(result.program, legacyExercises);
    // This second pass is explicitly limited to unissued/rebuildable entry.
    // Recover only previously audited accessory sets lost in integer projection.
    // The rounded-entry objective is nonzero only in strength accumulation
    // or peak: all other phases have no restore targets and no entry slots.
    // Skip that provably empty transaction (including its full-week audit).
    const rounded=options.restoreRoundedProductiveAccessories&&['strength_accumulation','peak'].includes(phaseOf(program))
        ?reconcileShellWeekDose(capacity.program,legacyExercises,{...options,restoreRoundedProductiveAccessories:true})
        :{program:capacity.program,changes:[]};
    const paired=options.restoreRoundedProductiveAccessories&&program.nextEngine.cycleTemplate&&['strength_accumulation','intensification','peak'].includes(phaseOf(program))
        ?consolidateGeneratedAccessoryPairs(rounded.program,legacyExercises):{program:rounded.program,changes:[]};
    const changes = [...result.changes, ...capacity.changes,...rounded.changes,...paired.changes];
    return attachRegionalDoseWithAudit(paired.program, legacyExercises, changes);
}
// A new standalone program may still repair its roster before it is issued.
// Once issued, the normal user-owned repair path remains separate.
export function finalizeFreshGeneratedProgram(program, legacyExercises = [],diagnostics=null) {
    let started=diagnostics?performance.now():0;
    const mark=name=>{if(diagnostics){const end=performance.now();diagnostics[name]=Math.round(end-started);started=end;}};
    const initial = finalizeGeneratedShellVolumeWithAudit(program, legacyExercises, {restoreRoundedAnchors:true,restoreRoundedProductiveAccessories:true});
    mark('initialVolumeFinalizeMs');
    let current = initial.program;
    const context = snapshotContext(current, legacyExercises);
    const initiallyFinalized = current;
    // Regional metadata already audited these exact pruned cells.
    // Reuse the evidence only inside this immutable finalization transaction.
    const before = initial.audit??auditShellVolume(current, legacyExercises);
    const strengthFingerprint = view => JSON.stringify(view.sessions.flatMap(s=>s.exercises.filter(e=>STRENGTH.has(e.role))
        .map(e=>[s.id,e.exerciseId,e.role,e.sets,e.prescription.reps,e.prescription.rir,e.prescription.restSeconds,e.progressionStyle])));
    const evaluateAudit=createProgramAuditor(context.request,phaseOf(current));
    const auditWeek = (candidate, view) => evaluateAudit({...candidate.nextEngine.program,sessions:view.sessions,
        events:view.events,muscleLedger:view.muscleLedger},{skipRecoveryRealization:true});
    mark('initialReadbackMs');
    if(diagnostics)diagnostics.initialRegionalIssues=before.issues.length;
    if (!before.missing && before.issues.length) {
        const repaired = repairShellVolume(current, legacyExercises, {freshGeneration:true});
        mark('wholeBlockRepairMs');
        if(diagnostics)diagnostics.wholeBlockRepairChanged=repaired.changed;
        if(repaired.changed) {
            const proposed=pruneGeneratedShellTechniques(repaired.program,legacyExercises);
            const after=auditShellVolume(proposed,legacyExercises);
            if(!after.missing && deficit(after)<deficit(before)-EPS && !after.timeIssues.length && after.weeks.every((w,i)=>
                before.targets.every(t=>w.regions[t.region]>=Math.min(t.mev,before.weeks[i].regions[t.region])-EPS && w.regions[t.region]<=Math.max(t.mrv,before.weeks[i].regions[t.region])+EPS) &&
                auditWeek(proposed,w).result==='pass' && strengthFingerprint(w)===strengthFingerprint(before.weeks[i]) &&
                assessWeeklyRecovery(w.sessions,context.request).hardCollisions<=assessWeeklyRecovery(before.weeks[i].sessions,context.request).hardCollisions)) {
                current=attachRegionalDose(proposed,legacyExercises,[...(current.nextEngine.regionalDose?.changes??[]),...repaired.program.nextEngine.volumeRepair.changes]);
            }
        }
    }
    mark('repairAcceptanceMs');
    const paired=consolidateGeneratedAccessoryPairs(current,legacyExercises,{strengthDirectOnly:true});
    if(paired.changes.length)current=attachRegionalDose(paired.program,legacyExercises,[...(current.nextEngine.regionalDose?.changes??[]),...paired.changes]);
    // All accepted repair/pair operations return a new candidate. If none
    // was accepted, reuse the already captured executable weeks. The full
    // engine audit below still runs independently for every saved week.
    mark('directPairRepairMs');
    const final=current===initiallyFinalized?before:auditShellVolume(current,legacyExercises);
    if(final.missing)throw new NextShellAdapterError('NEXT_GENERATED_WEEK_MISSING','The generated program has incomplete saved work-week prescriptions.');
    for(const [i,w] of final.weeks.entries()) {
        const audit=auditWeek(current,w);
        if(audit.result!=='pass'){
            const error=new NextShellAdapterError('NEXT_GENERATED_WEEK_REJECTED',`Saved week ${i+1} cannot meet the training requirements within the selected constraints.`,
                {suggestions:[{code:'increase_time',title:'Choose a longer session'},{code:'reduce_work',title:'Review the requested training work'}]});
            error.details={week:i+1,findings:audit.findings.filter(f=>f.severity==='critical'||f.severity==='major')};
            throw error;
        }
    }
    mark('finalExecutableAuditMs');
    return current;
}
function pruneGeneratedShellTechniques(program, legacyExercises) {
    const context=snapshotContext(program,legacyExercises), policy=phasePolicyFor(phaseOf(program));
    let cells=program.nextWeekPrescriptions;
    const suppressed=[];
    for(let week=1;week<=workWeeks(program);week++) {
        const view=captureShellVolumeSnapshot(program,week,legacyExercises,null,context);
        if (!view || view.missing) continue; // existing audit rejects missing cells
        const owned=ex=>shellPrescriptionFieldOwner(program,program.overrides?.[ex.shellKey]??{},'tech')==='user';
        let remaining=Math.max(0,policy.advancedTechniqueBudget-view.sessions.flatMap(s=>s.exercises).filter(ex=>ex.advancedTechnique&&owned(ex)).length);
        for(const session of view.sessions) {
            const protectedCount=session.exercises.filter(ex=>ex.advancedTechnique&&owned(ex)).length;
            const checked=pruneGeneratedTechniques(session.exercises,context.exerciseMap,context.request.athlete.experience,remaining+protectedCount,owned);
            remaining-=checked.filter(ex=>ex.advancedTechnique&&!owned(ex)).length;
            session.exercises.forEach((ex,i)=>{
                if(!ex.advancedTechnique || checked[i].advancedTechnique || owned(ex))return;
                const key=ex.shellKey,cell=cells?.[key]?.[week];
                if(cell){
                    cells={...cells,[key]:{...cells[key],[week]:{...cell,tech:null}}};
                    suppressed.push({week,key,exerciseId:ex.exerciseId,type:ex.advancedTechnique.type,reason:'generated_amplifier_review'});
                }
            });
        }
    }
    return cells===program.nextWeekPrescriptions?program:{...program,nextWeekPrescriptions:cells,nextEngine:{...program.nextEngine,
        generatedTechniqueReview:[...(program.nextEngine.generatedTechniqueReview??[]),...suppressed]}};
}
function attachRegionalDose(program, legacyExercises, changes) {
    return attachRegionalDoseWithAudit(program,legacyExercises,changes).program;
}
function attachRegionalDoseWithAudit(program, legacyExercises, changes) {
    program=pruneGeneratedShellTechniques(program,legacyExercises);
    const after = auditShellVolume(program, legacyExercises);
    const annotated = { ...program, nextEngine: { ...program.nextEngine,
        regionalDose: { status: after.missing || after.issues.length || after.timeIssues.length
                ? 'partial' : changes.length ? 'success' : 'unchanged',
            changed: changes.length > 0, changes,
            remaining: after.issues.map(i => ({ region: i.region, status: i.status, actual: i.v,
                minimum: i.mev, upper: i.mrv, week: i.week })), timeIssues: after.timeIssues } } };
    return {program:annotated,audit:after};
}

/** Verified transaction: existing set allocation, then reallocation, then one compatible new
 * movement. Every proposal uses the same public region ledger and complete engine safety audit.
 * Failed proposals are discarded; a partial repair is reported as partial, never as success. */
export function repairShellVolume(program, legacyExercises = [], options = {}) {
    const preserveRoster = !!options.preserveRoster;
    const before = auditShellVolume(program, legacyExercises);
    if(hasExplicitWeekRoster(program))
        return {program,status:'unable',changed:false,before,after:before,
            message:'Use Refresh remaining programming to protect the completed weeks of this revised plan.'};
    if (before.missing) return { program, status: 'unable', changed: false, before, after: before, message: 'Prescription data is incomplete. Rebuild this plan before fixing its volume.' };
    if (!before.issues.length && before.weeks.every(w => w.sessions.every(s => s.estimatedMinutes <= s.maxMinutes)))
        return { program, status: 'unchanged', changed: false, before, after: before, message: 'Weekly volume is already in range for this block.' };
    // Repair a rounded week before changing the base sets for the entire block. The same exact-week
    // transaction handles fresh generation and the user's saved-plan Auto-fix action.
    const completed = (options.history ?? []).filter(row => row.programId === program.id);
    const issued = new Set(completed.map(row => `${row.dayId}:${row.weekIndex}`));
    const firstWeek = completed.reduce((latest, row) =>
        Number.isInteger(row.weekIndex) ? Math.max(latest, row.weekIndex) : latest, 1);
    const weekly = reconcileShellWeekDose(program, legacyExercises, {
        firstWeek,
        isLockedSet: (key, week) => issued.has(`${key.slice(0, key.lastIndexOf(':'))}:${week}`)
    });
    let current = weekly.program, audit = weekly.after;
    const changes = [...weekly.changes];
    const request = requestOf(program), context = createEngineContext(request), phase = phaseOf(program);
    const projectionContext={request,exerciseMap:context.exerciseMap,legacyMap:new Map(legacyExercises.map(e=>[e.id,e]))};
    const evaluateAudit=createProgramAuditor(request,phase);
    const initialSessions = baseSessions(program, legacyExercises);
    const initialEvents = createTrainingSetEvents(initialSessions, request.customExercises);
    const initialEngineAudit = auditProgram({ ...program.nextEngine.program, sessions: initialSessions,
        events: initialEvents, muscleLedger: deriveMuscleLedger(initialEvents) }, request);
    // Base repairs can change the shared exercise layout or doses in every
    // week. Once training starts, use the exact unissued cell repair above.
    for (let guard = 0; !issued.size && guard < 48 && audit.issues.length; guard++) {
        const sessions = baseSessions(current, legacyExercises, audit.weeks[0]);
        const slots = sessions.flatMap(s => s.exercises.map((e, slot) => ({ dayId: s.shellDayId, slot, e, def: context.exerciseById(e.exerciseId), s })));
        let best = null;
        // Multiple regional deficits can propose the identical edit. The
        // current program and all acceptance inputs are fixed for this step.
        const seenEdits=new Set();
        let baselineRecovery=null;
        const beforeDeficit=deficit(audit);
        const consider = (ops, addition = null) => {
            const editKey=JSON.stringify([ops,addition]);
            if(seenEdits.has(editKey))return;
            seenEdits.add(editKey);
            const candidate = rebuild(current, ops, legacyExercises, addition, {
                preserveRoster,request,baseSessions:sessions,exerciseMap:context.exerciseMap,evaluateAudit
            });
            if (!candidate) return;
            const after = auditShellVolume(candidate, legacyExercises,null,projectionContext);
            const score=beforeDeficit-deficit(after);
            // A worse/equal score cannot replace an accepted lawful
            // incumbent under the original strict-EPS selection rule.
            if(best&&score<=best.score+EPS)return;
            const keys = new Set(ops.map(op => `${op.dayId}:${op.slot}`));
            if (addition) keys.add(`${addition.dayId}:${current.days.find(d => d.id === addition.dayId).exercises.length}`);
            if (!safeImprovement(audit, after, candidate, initialEngineAudit, keys,request)) return;
            if(options.freshGeneration){
                baselineRecovery??=audit.weeks.map(w=>assessWeeklyRecovery(w.sessions,request).hardCollisions);
                if(after.weeks.some((w,i)=>assessWeeklyRecovery(w.sessions,request).hardCollisions>baselineRecovery[i]))return;
            }
            if (!best || score > best.score + EPS) best = { candidate, after, ops, addition, score };
        };
        const donors = slots.filter(x => !STRENGTH.has(x.e.role) && x.e.sets > 2)
            .sort((a, b) => (a.def?.flags.compound ? 1 : 0) - (b.def?.flags.compound ? 1 : 0) || b.e.sets - a.e.sets);
        const redundant = slots.filter(x => x.def && !STRENGTH.has(x.e.role) && x.s.exercises.length > 3 &&
            avoidableExerciseOverlap(x.def, x.e.role, x.s.exercises.filter(e => e.shellKey !== x.e.shellKey).map(e => ({ def: context.exerciseById(e.exerciseId), role: e.role })).filter(x => x.def)));
        for (const issue of audit.issues) {
            const recipients = slots.filter(x => x.def && !STRENGTH.has(x.e.role) && publicRegionContribution(x.def, issue.region) > 0)
                .sort((a, b) => publicRegionContribution(b.def, issue.region) - publicRegionContribution(a.def, issue.region) || a.e.sets - b.e.sets);
            for (const r of recipients) {
                consider([{ dayId: r.dayId, slot: r.slot, delta: issue.status === 'under' ? 1 : -1 }]);
                // Whole-week rounding can absorb a single base set without increasing the lowest
                // week. Test a bounded two-set step before interpreting that as exhausted headroom.
                if (issue.status === 'under' && r.e.sets <= 3)
                    consider([{ dayId: r.dayId, slot: r.slot, delta: 2 }]);
            }
        }
        // Any legal increase on existing work wins before trades or a new setup are considered.
        if (!best) for (const issue of audit.issues.filter(i => i.status === 'under')) {
            const recipients = slots.filter(x => x.def && !STRENGTH.has(x.e.role) && x.e.sets < 5 && publicRegionContribution(x.def, issue.region) > 0);
            for (const r of recipients) for (const d of donors.filter(d => d.dayId === r.dayId && d.slot !== r.slot)) {
                for (let gain = 1; gain <= Math.min(2, 5 - r.e.sets); gain++)
                    for (let n = 1; n <= Math.min(3, d.e.sets - 2); n++) consider([{ dayId: r.dayId, slot: r.slot, delta: gain }, { dayId: d.dayId, slot: d.slot, delta: -n }]);
            }
            // Consolidate an avoidable extra setup before adding another movement. Full-body
            // identity, dose floors, explicit focus, and all shifted shell keys are re-audited.
            for (const r of recipients) for (const d of redundant.filter(d => d.dayId === r.dayId && d.slot !== r.slot))
                consider([{ dayId: r.dayId, slot: r.slot, delta: 1 }, { dayId: d.dayId, slot: d.slot, remove: true }]);
        }
        if (!best) for (const issue of audit.issues.filter(i => i.status === 'under')) {
            for (const s of sessions) {
                if (!(INTENT_MUSCLES[s.intent] ?? INTENT_MUSCLES.full).includes(issue.muscle)) continue;
                const candidates = context.candidatesForMuscle(issue.muscle).filter(def => publicRegionContribution(def, issue.region) >= .999 && context.equipmentEligible(def, s.day) &&
                    !avoidableExerciseOverlap(def, def.flags.compound ? 'hypertrophy_compound' : 'hypertrophy_isolation', s.exercises.map(e => ({ def: context.exerciseById(e.exerciseId), role: e.role })).filter(x => x.def), { priority: issue.priority }))
                    .sort((a, b) => (a.flags.bodyweight ? 1 : 0) - (b.flags.bodyweight ? 1 : 0) || (a.fatigue?.systemic ?? 0) - (b.fatigue?.systemic ?? 0) || (a.setupCost ?? 0) - (b.setupCost ?? 0) || a.id.localeCompare(b.id)).slice(0, 6);
                for (const def of candidates) {
                    const legacy = resolveLegacyExercise({ exerciseId: def.id, name: def.name }, legacyExercises);
                    // Do not let a UI compatibility sibling silently change the selected movement's stimulus.
                    if (!legacy || nextExerciseIdForShellExercise(legacy) !== def.id) continue;
                    const role = def.flags.compound ? 'hypertrophy_compound' : 'hypertrophy_isolation', policy = phasePolicyFor(phase);
                    // Try the smallest useful dose as well as the normal accessory visit.
                    // A 0.5–1 set regional gap should not require three extra sets or a long session.
                    for (const sets of (options.freshGeneration ? [2, 1, 3] : [3])) {
                    const exercise = { exerciseId: def.id, name: def.name, role, sets,
                        ...(request.preferences.volumeApproach === 'minimalist' ? { workingSetCap: 3 } : {}), prescription: {
                        reps: repsForPhase(def, role, policy), rir: rirForPhase(role, policy), restSeconds: restForExercise(role, def) },
                        progression: progressionForExercise(def, role, policy, request.athlete.experience), progressionStyle: progressionStyleForExercise(def, role, policy, request.athlete.experience) };
                    const addition = { dayId: s.shellDayId, legacy, exercise };
                    consider([], addition);
                    if (!best) for (const d of redundant.filter(d => d.dayId === s.shellDayId))
                        consider([{ dayId: d.dayId, slot: d.slot, remove: true }], addition);
                    if (!best) for (const d of donors.filter(d => d.dayId === s.shellDayId))
                        for (let n = 1; n <= Math.min(3, d.e.sets - 2); n++) consider([{ dayId: d.dayId, slot: d.slot, delta: -n }], addition);
                    }
                }
            }
        }
        if (!best) break;
        current = best.candidate; audit = best.after;
        changes.push({ sets: best.ops, addedExercise: best.addition?.exercise.name });
    }
    // A base repair regenerates cells in a touched session. Finish exact-week reconciliation only
    // after base repair stops so those projections cannot undo a successful earlier correction.
    const finishing = current !== weekly.program ? reconcileShellWeekDose(current, legacyExercises) : weekly;
    current = finishing.program;
    if (finishing !== weekly) changes.push(...finishing.changes);
    const changed = current !== program;
    // Re-read the returned artifact, including all work-week rounding, before describing success.
    const after = changed ? auditShellVolume(current, legacyExercises) : before;
    const fits = after.weeks.every(w => w.sessions.every(s => s.estimatedMinutes <= s.maxMinutes));
    const status = !after.issues.length && fits && current.nextEngine.audit.result === 'pass' ? 'success' : changed ? 'partial' : 'unable';
    const summaries = before.issues.filter(i => i.status === 'under').map(i => {
        const actual = Math.min(...after.weeks.map(w => w.regions[i.region]));
        return actual > i.v + EPS ? `${i.label} increased from ${fmt(i.v)} to ${fmt(actual)} weekly effective sets.` : null;
    }).filter(Boolean);
    if (changed) {
        const explainability = buildProgramExplainability(current.nextEngine.program, request);
        current = { ...current, nextEngine: { ...current.nextEngine, explainability, program: { ...current.nextEngine.program, explainability },
            volumeRepair: { status, changes, before: before.issues, remaining: after.issues } } };
    }
    const remaining = after.issues.map(i => i.label.toLowerCase()).join(', ');
    const message = status === 'success' ? (summaries.join(' ') || 'Accessory volume reduced; weekly volume is now in range.')
        : `${summaries.join(' ')}${summaries.length ? ' ' : ''}Couldn’t fully repair ${remaining || 'this plan'} within its time, set, and recovery limits. Try a longer session or swap redundant work.`;
    return { program: current, status, changed, before, after, message };
}

// Shared pre-issuance coverage repair. Keep the phase dose landmarks and
// measured recovery constraints authoritative; spare time is not a dose target.
export function phaseSessionUnderfill(sessions,request,phase){
    if(!['strength_accumulation','intensification','peak'].includes(phase)||
        request?.preferences?.volumeApproach==='minimalist'||(request?.preferences?.responseCapacityScale??1)<.9)return 0;
    return sessions.reduce((n,s)=>{
        const distinct=new Set(s.exercises.filter(e=>e.sets>0).map(e=>e.exerciseId)).size;
        return n+(s.maxMinutes>=60&&s.estimatedMinutes+12<=s.maxMinutes?Math.max(0,4-distinct):0);
    },0);
}

export function repairProductivePhaseCoverage(program, request, weeks, previous=null, snapshot=null) {
    const normalized=normalizeRequest(request), phase=program.phase;
    if(program.audit.result!=='pass'||!['strength_accumulation','intensification','peak'].includes(phase)||
        normalized.preferences.volumeApproach==='minimalist'||(normalized.preferences.responseCapacityScale??1)<.9)return program;
    const sparse=p=>phaseSessionUnderfill(p.sessions,normalized,phase);
    const context=createEngineContext(normalized);
    const evaluateAudit=createProgramAuditor(normalized,phase);
    const priorSessions=snapshot?.sessions??previous?.sessions??[];
    const hasPredecessor=priorSessions.length>0&&(snapshot!=null||previous?.phase!==phase);
    const priorLedger=hasPredecessor?(snapshot?.muscleLedger??deriveMuscleLedger(createTrainingSetEvents(priorSessions,normalized.customExercises,context.exerciseMap))):null;
    const carryover=hasPredecessor&&(phase==='strength_accumulation'||phase==='peak'&&weeks>1);
    // Actual preceding muscle dose is a soft target, not a clock quota.
    // A topology change must not erase established dose merely because no
    // same-intent predecessor day exists. Keep phase upper bounds and the
    // measured recovery response authoritative.
    const targets=createMusclePrescriptions(normalized,phase).map(p=>{
        if(!carryover||p.priority==='maintenance'||p.preferred<=0||
            (normalized.preferences.athleteResponse?.muscles?.[p.muscle]?.doseScale??1)<1)return p;
        const old=priorLedger[p.muscle];
        if(!old)return p;
        const focused=['primary','specialization','high'].includes(p.priority);
        const target=phase==='strength_accumulation'?strengthContinuityDose(p,old,normalized.preferences):
            {target:Math.min(p.upper,old.fractionalSets*(focused?.65:.55)),
                directTarget:Math.min(p.upper,old.directSets*(focused?.60:.50))};
        return {...p,preferred:Math.min(p.upper,Math.max(p.preferred,target.target)),
            directPreferred:Math.min(p.upper,Math.max(p.directPreferred,target.directTarget))};
    });
    const policy={...phasePolicyFor(phase),blockWeeks:weeks,requestedProgressionStyle:normalized.preferences.progressionStyle};
    const useful=(ledger,p)=>Math.min(ledger[p.muscle].fractionalSets,p.preferred)+Math.min(ledger[p.muscle].directSets,p.directPreferred);
    const longSession=s=>s.maxMinutes>=60&&s.estimatedMinutes+8<=s.maxMinutes;
    // These eligibility targets and ranked catalog lists are invariant inside
    // this repair transaction. Roster membership still changes every step.
    const intendedByIntent=new Map();
    const intendedFor=s=>{
        if(!intendedByIntent.has(s.intent))intendedByIntent.set(s.intent,
            targets.filter(p=>p.priority!=='maintenance'&&p.preferred>0&&INTENT_MUSCLES[s.intent]?.includes(p.muscle)));
        return intendedByIntent.get(s.intent);
    };
    const isolationByMuscle=new Map();
    const rankedIsolation=muscle=>{
        if(!isolationByMuscle.has(muscle))isolationByMuscle.set(muscle,
            context.candidatesForMuscle(muscle).filter(d=>!d.flags.compound&&d.stability>=4&&(d.muscles[muscle]?.credit??0)>=1)
                .sort((a,b)=>a.fatigue.systemic-b.fatigue.systemic||b.stability-a.stability||a.id.localeCompare(b.id)));
        return isolationByMuscle.get(muscle);
    };
    // Fix the target set at the initial feasible time band so a proposal
    // cannot appear to repair dose simply by consuming the last free minutes.
    const directTargets=targets.filter(t=>t.directPreferred>0&&program.sessions.some(s=>longSession(s)&&intendedFor(s).includes(t)));
    const directGap=p=>directTargets.reduce((n,t)=>n+Math.max(0,t.directPreferred-p.muscleLedger[t.muscle].directSets),0);
    // Accumulation may have a real fractional-dose gap even when its direct
    // preference is already satisfied. Keep this target list fixed to initially
    // eligible sessions so time consumption cannot erase a deficit. Expanded
    // carryover applies only when a preceding roster exists. Independent
    // strength generation retains its certified sparse-session repair policy.
    // Only a multi-week peak with an actual predecessor can use entry
    // carryover. Intensification and independent generation retain their
    // existing policy, and the final taper remains a separate projection.
    // Prefer the existing eligible work over additional setup cost in longer
    // strength/peak sessions. The budget is a soft objective, never a reason
    // to discard an explicit strength claim or leave required dose unmet.
    const complexityTarget=s=>phase==='peak'?5:6;
    const crowded=s=>s.maxMinutes>=60&&s.maxMinutes<=90&&s.exercises.length>=complexityTarget(s);
    const accumulationTargets=phase==='strength_accumulation'||(phase==='peak'&&carryover)?targets.filter(t=>
        program.sessions.some(s=>(hasPredecessor?longSession(s):phaseSessionUnderfill([s],normalized,phase)>0)&&intendedFor(s).includes(t))):[];
    const accumulationGap=p=>accumulationTargets.reduce((n,t)=>n+Math.max(0,t.preferred-p.muscleLedger[t.muscle].fractionalSets),0);
    const hasDoseGap=(p,t)=>p.muscleLedger[t.muscle].directSets+EPS<t.directPreferred||
        (accumulationTargets.includes(t)&&p.muscleLedger[t.muscle].fractionalSets+EPS<t.preferred);
    // Missing stimulus matters even on an already varied session. Coverage
    // remains secondary to useful muscle dose; neither is a time quota.
    const deficit=p=>sparse(p)+2*directGap(p)+accumulationGap(p);
    const dose=rows=>rows.reduce((n,d)=>n+d.exercises.reduce((m,e)=>m+e.sets,0),0);
    const peakCap=phase==='peak'&&priorSessions.length?Math.max(dose(program.sessions),dose(priorSessions)):Infinity;
    const losesUsefulDose=(before,after)=>targets.some(p=>
        Math.min(after[p.muscle].fractionalSets,p.preferred)+EPS<Math.min(before[p.muscle].fractionalSets,p.preferred)||
        Math.min(after[p.muscle].directSets,p.directPreferred)+EPS<Math.min(before[p.muscle].directSets,p.directPreferred)||
        after[p.muscle].fractionalSets>Math.max(p.upper,before[p.muscle].fractionalSets)+EPS);
    let current=program;
    for(let step=0;step<current.sessions.length*(carryover?3:2)&&deficit(current)>EPS;step++){
        const baseline=deficit(current), recovery=assessWeeklyRecovery(current.sessions,normalized);
        let best=null;
        for(const [i,session] of current.sessions.entries()){
            if(!longSession(session))continue;
            const intended=intendedFor(session);
            if(!phaseSessionUnderfill([session],normalized,phase)&&
                !intended.some(p=>hasDoseGap(current,p)))continue;
            const ordinal=current.sessions.slice(0,i).filter(s=>s.intent===session.intent).length;
            const prior=priorSessions.filter(s=>s.intent===session.intent)[ordinal];
            // Across split changes, established low-fatigue isolation work is
            // still eligible on a compatible destination; do not invent a
            // new movement just because the former day intent disappeared.
            const established=(prior?.exercises??(carryover?priorSessions.flatMap(s=>s.exercises):[]))
                .filter(e=>['hypertrophy_compound','hypertrophy_isolation'].includes(e.role));
            const chosen=session.exercises.map(e=>({def:context.exerciseMap.get(e.exerciseId),role:e.role})).filter(e=>e.def);
            const eligible=d=>d&&!d.flags.barbell&&d.fatigue.systemic<=2&&d.fatigue.axial<=1&&context.equipmentEligible(d,session.day)&&!context.isAvoided(d.id)&&!session.exercises.some(e=>e.exerciseId===d.id)&&intended.some(p=>(d.muscles[p.muscle]?.credit??0)>=1);
            // A real direct-dose deficit can be resolved without inventing a
            // fourth movement. Deepen an existing small isolation dose when it is
            // useful, low-fatigue, and compatible with the existing taper.
            for(const row of session.exercises){
                if(row.role!=='hypertrophy_isolation'||row.sets>=Math.min(phase==='strength_accumulation'&&hasPredecessor?4:3,repairSetCap(normalized,row))||row.advancedTechnique||row.supersetGroup)continue;
                const def=context.exerciseMap.get(row.exerciseId);
                if(!def||def.flags.barbell||def.fatigue.systemic>2||def.fatigue.axial>1||
                    !context.equipmentEligible(def,session.day)||context.isAvoided(def.id))continue;
                const shortfalls=intended.filter(p=>(def.muscles[p.muscle]?.credit??0)>=1&&hasDoseGap(current,p));
                if(!shortfalls.length)continue;
                const updated=finalizePlannedSession({...session,exercises:session.exercises.map(e=>e===row?{...e,sets:e.sets+1}:e)},normalized);
                if(updated.estimatedMinutes>session.maxMinutes)continue;
                const sessions=current.sessions.map((d,j)=>i===j?updated:d);
                const events=createTrainingSetEvents(sessions,normalized.customExercises,context.exerciseMap);
                const next={...current,sessions,events,muscleLedger:deriveMuscleLedger(events)};
                if(!shortfalls.some(p=>useful(next.muscleLedger,p)>useful(current.muscleLedger,p)+EPS)||
                    losesUsefulDose(current.muscleLedger,next.muscleLedger)||dose(sessions)>peakCap)continue;
                const remaining=deficit(next);
                if(remaining>=baseline-EPS)continue;
                const score=remaining*10000+Math.max(0,updated.estimatedMinutes-session.estimatedMinutes);
                if(best&&score>=best.score)continue;
                next.audit=evaluateAudit(next);
                if(next.audit.result==='pass'&&assessWeeklyRecovery(sessions,normalized).hardCollisions<=recovery.hardCollisions)best={next,score};
            }
            // Carryover is a soft preference: do not expand a longer session
            // that is already two movements beyond its phase complexity target.
            // Existing-row dose repairs above remain eligible, as do compatible
            // less crowded destinations. Required work and existing rows are
            // never removed by this admission rule.
            if(carryover&&crowded(session)&&session.exercises.length>=complexityTarget(session)+2)continue;
            const candidates=[...established,...intended.flatMap(p=>rankedIsolation(p.muscle).filter(eligible).slice(0,4).map(d=>({exerciseId:d.id,role:'hypertrophy_isolation'})))];
            const seen=new Set();
            const donors=[null,...session.exercises.filter(e=>['hypertrophy_compound','hypertrophy_isolation'].includes(e.role)&&e.sets>=4&&!e.advancedTechnique&&!e.supersetGroup)];
            const crowdPenalty=crowded(session)?250:0;
            for(const old of candidates){
                if(seen.has(old.exerciseId))continue;seen.add(old.exerciseId);
                const def=context.exerciseMap.get(old.exerciseId);
                if(!eligible(def)||avoidableExerciseOverlap(def,old.role,chosen))continue;
                const addition=makePlanned(def,old.role,2,policy,normalized.athlete.experience);
                for(const donor of donors){
                    const exercises=session.exercises.map(e=>e===donor?{...e,sets:e.sets-2}:e);
                    const updated=finalizePlannedSession({...session,exercises:[...exercises,addition]},normalized);
                    if(updated.estimatedMinutes>session.maxMinutes)continue;
                    const sessions=current.sessions.map((s,j)=>i===j?updated:s);
                    const events=createTrainingSetEvents(sessions,normalized.customExercises,context.exerciseMap);
                    const next={...current,sessions,events,muscleLedger:deriveMuscleLedger(events)};
                    const gain=intended.some(p=>(def.muscles[p.muscle]?.credit??0)>=1&&useful(next.muscleLedger,p)>useful(current.muscleLedger,p)+EPS);
                    if(!gain||losesUsefulDose(current.muscleLedger,next.muscleLedger)||dose(sessions)>peakCap)continue;
                    const remaining=deficit(next);
                    if(remaining>=baseline-EPS)continue;
                    const score=remaining*10000+Math.max(0,updated.estimatedMinutes-session.estimatedMinutes)+(donor?5:0)+crowdPenalty;
                    if(best&&score>=best.score)continue;
                    next.audit=evaluateAudit(next);
                    if(next.audit.result==='pass'&&assessWeeklyRecovery(sessions,normalized).hardCollisions<=recovery.hardCollisions)best={next,score};
                }
            }
        }
        if(!best)break;
        current=best.next;
    }
    // A high-focus pull day can inherit nearly the entire accessory roster
    // while the other four workouts are sparse. Redistribute whole, unpaired
    // isolation prescriptions before shell slot identities are materialized.
    // Exact weekly sets and exercise IDs remain unchanged; no fabricated dose.
    if(previous?.phase===phase)return current;
    const targetCount=phase==='peak'?5:6;
    const eligibleBand=s=>s.maxMinutes>=60&&s.maxMinutes<=90;
    const excess=s=>eligibleBand(s)?Math.max(0,s.exercises.length-targetCount):0;
    const imbalance=rows=>rows.reduce((n,s)=>n+excess(s)**2,0);
    const preferred=new Set([...(normalized.preferences.preferredExercises??[]),normalized.preferences.preferredPressingExercise]);
    for(let pass=0;pass<current.sessions.length&&imbalance(current.sessions)>0;pass++){
        const before=imbalance(current.sessions), recovery=assessWeeklyRecovery(current.sessions,normalized);
        const baselineUnderfill=phaseSessionUnderfill(current.sessions,normalized,phase), baselineLedger=JSON.stringify(current.muscleLedger);
        let best=null;
        for(const [i,source] of current.sessions.entries()){
            if(!excess(source))continue;
            for(const row of source.exercises){
                if(row.role!=='hypertrophy_isolation'||row.advancedTechnique||row.supersetGroup||preferred.has(row.exerciseId))continue;
                const def=context.exerciseMap.get(row.exerciseId), muscle=def&&primaryMuscle(def);
                if(!muscle||def.flags.compound||def.flags.barbell||def.fatigue.systemic>2||def.fatigue.axial>1||context.isAvoided(def.id))continue;
                for(const [j,destination] of current.sessions.entries()){
                    if(i===j||!eligibleBand(destination)||destination.exercises.length>=targetCount||
                        !context.equipmentEligible(def,destination.day)||destination.exercises.some(e=>e.exerciseId===row.exerciseId))continue;
                    if(!INTENT_MUSCLES[destination.intent]?.includes(muscle)&&!floorSpilloverAllowed(destination.intent,muscle,normalized))continue;
                    const chosen=destination.exercises.map(e=>({def:context.exerciseMap.get(e.exerciseId),role:e.role})).filter(e=>e.def);
                    if(avoidableExerciseOverlap(def,row.role,chosen,{priority:normalized.goal.musclePriorities[muscle]}))continue;
                    const from=finalizePlannedSession({...source,exercises:source.exercises.filter(e=>e!==row)},normalized);
                    const to=finalizePlannedSession({...destination,exercises:[...destination.exercises,row]},normalized);
                    if(from.estimatedMinutes>from.maxMinutes||to.estimatedMinutes>to.maxMinutes)continue;
                    const sessions=current.sessions.map((s,k)=>k===i?from:k===j?to:s);
                    const complexity=imbalance(sessions);
                    if(complexity>=before||phaseSessionUnderfill(sessions,normalized,phase)>baselineUnderfill)continue;
                    const events=createTrainingSetEvents(sessions,normalized.customExercises,context.exerciseMap), muscleLedger=deriveMuscleLedger(events);
                    if(JSON.stringify(muscleLedger)!==baselineLedger)continue;
                    const next={...current,sessions,events,muscleLedger};
                    const after=assessWeeklyRecovery(sessions,normalized);
                    if(after.hardCollisions>recovery.hardCollisions||after.score>recovery.score+EPS)continue;
                    const score=complexity*10000+after.score+Math.abs(from.estimatedMinutes-to.estimatedMinutes)*.01;
                    if(best&&score>=best.score)continue;
                    next.audit=evaluateAudit(next);
                    if(next.audit.result==='pass')best={next,score};
                }
            }
        }
        if(!best)break;
        current=best.next;
    }
    return current;
}

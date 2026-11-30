import { prescribedWorkingSetRir, validateMixedLoadReceipt, mixedLoadReceiptPreview, mixedLoadTraceMatches } from './realizer-prescriptions.js';
import { canonicalRepRange, shellDayForWeek, savedExerciseIdentity } from './shell-projection.js';
import { machineIdOfSet, historyForMachineRecommendation, LEGACY_MACHINE_ID, UNKNOWN_GYM_ID } from './machine-instances.js';
import { historyNumber as numberOf, convertHistoryLoad as convertLoad, observedHistoryRIR, completedHistorySets, historyExposureContext, progressionExposureContext, normalizeHistoryEntries, validHistoryDate, resolveHistoryDayIndex, historyLoadReason, historyExerciseMatches, isLegacyMeasuredHistory, legacyMeasuredOccurrenceMatches } from './history-contract.js';
import { advanceCycleState, createInitialCycleState, startPhase } from './cycles.js';
import { evaluateWorkoutProgression } from './performance.js';
import { assessRecovery, recoverySignalForDecision } from './recovery.js';
import { diagnoseExerciseResponse } from './response.js';
import { deriveAthleteResponse, requestWithAthleteResponse } from './athlete-response.js';
import { createSemanticExerciseGraph, transferExerciseStartingReference } from './semantic-exercise-graph.js';
import { EXERCISE_MAP } from './exercise-db.js';
import { estimate1RM } from './history.js';
import { availableLoadAtOrBelow, loadingInventoryWithExerciseSteps, nextAvailableLoad } from './loading.js';
import { normalizeRequest } from './prescription.js';
import { transitionProgramPhase } from './phase-transition.js';
import { nextProgramToShellProgram, getNextShellCell, resolveNextShellExerciseId, NextShellAdapterError } from './app-shell-adapter.js';
import { advancedTechniqueFromCell } from './workout-runtime.js';
import { finalizeGeneratedShellVolume, captureShellBaseProgram } from './volume-repair.js';

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function intOf(value) {
    const n = numberOf(value);
    return n === null ? null : Math.round(n);
}
function rangeOf(value, fallback) {
    if (Array.isArray(value) && value.length >= 2) {
        const a = numberOf(value[0]), b = numberOf(value[1]);
        if (a !== null && b !== null)
            return [Math.min(a, b), Math.max(a, b)];
    }
    if (typeof value === 'number' && Number.isFinite(value))
        return [value, value];
    const raw = String(value ?? '').trim();
    if (!raw)
        return fallback;
    const parts = raw.split(/[-–—]/).map(x => Number(x.trim())).filter(Number.isFinite);
    if (parts.length >= 2)
        return [Math.min(parts[0], parts[1]), Math.max(parts[0], parts[1])];
    if (parts.length === 1)
        return [parts[0], parts[0]];
    return fallback;
}
function legacyExerciseById(legacyExercises) {
    return new Map(legacyExercises.map(ex => [ex.id, ex]));
}
function programUnit(program, unit, loggedUnit) {
    return [program?.config?.unit, unit, loggedUnit].find(v => v === 'kg' || v === 'lb') ?? 'lb';
}
function sourceSnapshot(program, unit) {
    const stored = program?.nextEngine?.request;
    const loadingUnit = ['lb', 'kg'].includes(unit) ? unit : program?.config?.unit ?? stored?.equipment?.loading?.unit ?? 'lb';
    const loading = loadingInventoryWithExerciseSteps(stored?.equipment?.loading, loadingUnit, program?.exLoadInc,
        { nativeDefaults: !program?.config?.loadingInventory });
    const request = loading === stored?.equipment?.loading ? stored : { ...stored, equipment: { ...stored?.equipment, loading } };
    const next = program?.nextEngine?.program;
    if (!request || !next || !Array.isArray(next.sessions))
        return null;
    const cycle = program?.nextEngine?.cycleState
        ?? createInitialCycleState(request.goal.type, request.schedule.days.length);
    /* Loads are counted for the setup the lifter is SHOWN (app-shell-adapter displayedLoadingMode); a lifter's own override wins. */
    const shown = program?.nextEngine?.displayLoadingModes;
    if (shown && Object.keys(shown).length) {
        const loading = request.equipment?.loading ?? {};
        const ov = { ...(loading.exerciseOverrides ?? {}) };
        for (const [id, mode] of Object.entries(shown))
            if (!ov[id]?.mode)
                ov[id] = { ...(ov[id] ?? {}), mode };
        return { request: { ...request, equipment: { ...request.equipment, loading: { ...loading, exerciseOverrides: ov } } }, program: next, cycleState: cycle };
    }
    return { request, program: next, cycleState: cycle };
}
function resolveDay(program, entry) {
    const days = Array.isArray(program?.days) ? program.days : [];
    const index = resolveHistoryDayIndex(days, entry);
    if (index < 0)
        return null;
    return { day: days[index], dayIndex: index };
}
function resolveNextExerciseId(program, day, slot, sourceSession, legacyMap) {
    const legacy = legacyMap.get(String(day.exercises[slot]));
    const current = resolveNextShellExerciseId(program, day, slot, legacy);
    if (current || day?.executableWeekIndex!=null || legacy?.custom===true) return current;
    const nameKey = norm(legacy?.name || '');
    const exact = sourceSession.exercises.find(ex => norm(ex.name) === nameKey);
    if (exact)
        return exact.exerciseId;
    // User swaps can point at a movement that did not exist in the original session. Search the full
    // immutable source program by name before dropping the exposure from adaptation evidence.
    const all = (program?.nextEngine?.program?.sessions ?? []).flatMap((s) => s.exercises ?? []);
    const global = all.find(ex => norm(ex.name) === nameKey);
    if (global)
        return global.exerciseId;
    const catalog = [...EXERCISE_MAP.values()].find(def => norm(def.name) === nameKey);
    return catalog?.id ?? null;
}
function historicalShellCell(program, day, slot, week, perf, exerciseId, issuedCell = null) {
    const current = issuedCell ?? getNextShellCell(program, day, slot, week);
    const saved = perf?.prescription;
    if (!historyExerciseMatches(perf,exerciseId)) return null;
    if (!current || saved?.schemaVersion !== 1)
        return current?.effortProfile ? {...current,effortProfile:undefined} : current;
    const reps = canonicalRepRange(saved.reps), rir = rangeOf(saved.rir, null);
    if (!Number.isInteger(saved.sets) || saved.sets < 1 || saved.sets > 20
        || !reps || reps[0] <= 0 || !rir || rir[0] < 0 || rir[1] > 10
        || saved.rest == null || saved.rest === '' || !Number.isFinite(Number(saved.rest)) || Number(saved.rest) < 0)
        return current?.effortProfile ? {...current,effortProfile:undefined} : current;
    const textRange = pair => pair[0] === pair[1] ? String(pair[0]) : pair.join('-');
    return { ...current, sets: saved.sets, reps: textRange(reps), rir: textRange(rir), rest: Number(saved.rest),
        role: saved.role ?? current.role, progressionStyle: saved.progressionStyle ?? current.progressionStyle,
        tech: saved.tech ?? null,
        effortProfile: saved.effortProfile === 'progressive_rir_v1' && !saved.setTargets ? saved.effortProfile : undefined,
        setTargets: Array.isArray(saved.setTargets) && saved.setTargets.length === saved.sets
            && saved.setTargets.every(t => numberOf(t.reps) > 0 && numberOf(t.weight) >= 0)
            ? saved.setTargets : undefined };
}
// Explicit issued evidence is authoritative; reject malformed ranges rather than
// allowing the permissive legacy parser to turn a negative or partial target
// into a valid recovery/progression observation.
function validIssuedRir(value) {
    const numeric = v => {
        if (typeof v === 'number') return Number.isFinite(v) ? v : null;
        if (typeof v !== 'string' || !/^\d+(?:\.\d+)?$/.test(v.trim())) return null;
        return numberOf(v);
    };
    let bounds;
    if (Array.isArray(value)) {
        if (value.length !== 2) return false;
        bounds = value.map(numeric);
    } else if (typeof value === 'string') {
        const match = value.trim().match(/^(\d+(?:\.\d+)?)(?:\s*[-–—]\s*(\d+(?:\.\d+)?))?$/);
        if (!match) return false;
        bounds = [numeric(match[1]), numeric(match[2] ?? match[1])];
    } else {
        bounds = [numeric(value), numeric(value)];
    }
    return bounds.every(n => n !== null && n >= 0 && n <= 10) && bounds[0] <= bounds[1];
}
// Use exactly the same archived-roster boundary for analysis and load
// references. A rejected history entry must not supply a fallback weight.
export function validIssuedRoster(program, entry, dayId) {
    const issued=entry.issuedRoster;
    return !!issued && issued.schemaVersion===1 && issued.programId===program.id &&
        entry.programId===program.id && issued.dayId===dayId &&
        Number.isInteger(issued.weekIndex) && issued.weekIndex>=1 &&
        issued.weekIndex===entry.weekIndex && Array.isArray(issued.slots) &&
        issued.slots.length>0 && issued.slots.every(row=>
            typeof row?.legacyId==='string' && row.legacyId.length>0 &&
            row.prescription?.schemaVersion===1 &&
            savedExerciseIdentity(program,row.prescription.exerciseId) &&
            (EXERCISE_MAP.has(row.prescription.exerciseId)||row.legacyId===row.prescription.exerciseId) &&
            !!canonicalRepRange(row.prescription.reps) &&
            Number.isInteger(row.prescription.sets) && row.prescription.sets>=1 && row.prescription.sets<=20 &&
            validIssuedRir(row.prescription.rir) && numberOf(row.prescription.rest)!==null &&
            numberOf(row.prescription.rest)>=0);
}
function issuedCellForExercise(entry, legacyId, nextId) {
    const matches=entry.issuedRoster?.slots?.filter(row=>row.legacyId===legacyId) ?? [];
    return matches.length===1 && matches[0].prescription.exerciseId===nextId
        ? matches[0].prescription : null;
}
export function eligibleHistoryReference(program, entry, legacyId, nextId) {
    if(isLegacyMeasuredHistory(program,entry)){
        const perf=entry?.perf?.[legacyId],receipt=perf?.prescription;
        // Old custom receipts identify the shell movement, not the current
        // canonical engine alias. Never accept a substituted explicit ID.
        return legacyMeasuredOccurrenceMatches(program,entry)&&!!perf&&
            (receipt==null || (receipt.schemaVersion===1&&
                (receipt.exerciseId===nextId||receipt.custom===true&&receipt.exerciseId===legacyId)))&&
            (entry.issuedRoster==null||validIssuedRoster(program,entry,entry.dayId)&&!!issuedCellForExercise(entry,legacyId,nextId));
    }
    if (!historyExerciseMatches(entry?.perf?.[legacyId],nextId)) return false;
    if (entry.issuedRoster==null) return true;
    const found=resolveDay(program,entry);
    return !!found && validIssuedRoster(program,entry,found.day.id) &&
        !!issuedCellForExercise(entry,legacyId,nextId);
}
function plannedSessionForEntry(program, entry, legacyExercises, unit, context) {
    const snap = context ? context.planSnap : sourceSnapshot(program);
    if (!snap)
        return null;
    const found = resolveDay(program, entry);
    if (!found)
        return null;
    const { dayIndex } = found;
    const week = Math.max(1, Math.round(Number(entry.weekIndex) || 1));
    const issued=entry.issuedRoster;
    // Invalid explicit provenance never falls back to the current roster.
    if(issued!=null&&!validIssuedRoster(program,entry,found.day.id))return null;
    const day = issued ? {...found.day,exercises:issued.slots.map(row=>row.legacyId)} : shellDayForWeek(program,found.day,week);
    const sourceSession = snap.program.sessions[dayIndex];
    if (!sourceSession)
        return null;
    const legacyMap = context?.legacyMap ?? legacyExerciseById(legacyExercises);
    const exercises = [];
    const legacyIds = [];
    for (let slot = 0; slot < (day.exercises ?? []).length; slot++) {
        const legacyId = String(day.exercises[slot] ?? '');
        if (entry.sessionLengthPlan?.programId === program.id && entry.sessionLengthPlan.dayId === day.id
            && entry.sessionLengthPlan.weekIndex === week && entry.sessionLengthPlan.slots?.[slot]?.sets === 0
            && !entry.perf?.[legacyId]) continue;
        if (!legacyId)
            continue;
        const issuedCell=issued?.slots[slot]?.prescription??null;
        const nextId = issuedCell?.exerciseId ?? resolveNextExerciseId(program, day, slot, sourceSession, legacyMap);
        if (!nextId)
            continue;
        const fallbackWeek = Math.max(...Object.keys(program?.nextWeekPrescriptions?.[`${day.id}:${slot}`] ?? {}).map(Number).filter(Number.isFinite), 1);
        const cell = historicalShellCell(program, day, slot, week, entry.perf?.[legacyId], nextId,issuedCell)
            ?? (issued ? null : historicalShellCell(program, day, slot, fallbackWeek, entry.perf?.[legacyId], nextId));
        const repBounds = canonicalRepRange(cell?.reps);
        if (!cell || !repBounds)
            continue;
        const sourceEx = sourceSession.exercises.find(ex => ex.exerciseId === nextId) ?? (issued ? undefined : sourceSession.exercises[slot]);
        const legacy = legacyMap.get(legacyId);
        // The persisted map is keyed by exercise ID: repeated planned slots cannot
        // consume its single performance entry more than once during adaptation.
        if (legacyIds.includes(legacyId))
            continue;
        const role = (cell.role ?? sourceEx?.role ?? 'hypertrophy_isolation');
        const perf=entry.perf?.[legacyId];
        const saved=perf?.prescription;
        const mixed=!!saved?.mixedLoadStatus||!!saved?.mixedLoadReceipt||perf?.sets?.some?.(r=>r?.decisionTrace?.mixedLoad);
        let mixedLoad=null;
        if(mixed){
            const receipt=saved?.mixedLoadReceipt;
            const scope={programId:String(program.id),dayId:String(day.id),exerciseId:legacyId,slot,weekIndex:week,
                unit:entry.unit,gymId:entry.gymId||UNKNOWN_GYM_ID,occurrenceId:entry.id==null?null:String(entry.id),
                machineInstanceId:machineIdOfSet(completedHistorySets(perf)[0],perf),loadingMode:receipt?.loadingMode};
            const preview=mixedLoadReceiptPreview(receipt);
            const verified=validateMixedLoadReceipt({scope,receipt,preview});
            if(verified&&saved.mixedLoadStatus==='issued'&&saved.exerciseId===nextId&&receipt.targets.length===saved.sets
                &&receipt.restSeconds===Number(saved.rest)&&receipt.restSeconds>=180&&saved.role==='primary_strength'
                &&saved.progressionStyle===receipt.progressionStyle
                &&JSON.stringify(receipt.baseReps)===JSON.stringify(canonicalRepRange(saved.reps))
                &&JSON.stringify(receipt.baseRir)===JSON.stringify(rangeOf(saved.rir,null))
                &&entry.unit===unit) mixedLoad={scope,receipt,preview};
        }
        exercises.push({
            exerciseId: nextId,
            name: sourceEx?.exerciseId === nextId ? sourceEx.name : legacy?.name ?? legacyId,
            role,
            sets: Math.max(1, Math.round(Number(cell.sets) || sourceEx?.sets || 1)),
            prescription: {
                reps: repBounds,
                rir: rangeOf(cell.rir, sourceEx?.prescription.rir ?? [1, 3]),
                ...(cell.effortProfile ? {effortProfile:cell.effortProfile} : {}),
                ...(mixed?{mixedLoad}:{}),
                ...(cell.setTargets ? { setTargets: cell.setTargets.map(t => ({ ...t, weight: convertLoad(t.weight, t.unit || entry.unit, programUnit(program, unit, entry.unit)) })) } : {}),
                restSeconds: cell.rest != null && cell.rest !== '' && Number.isFinite(Number(cell.rest)) && Number(cell.rest) >= 0
                    ? Math.round(Number(cell.rest)) : sourceEx?.prescription.restSeconds ?? 90
            },
            progression: String(sourceEx?.progression ?? cell.progressionStyle ?? 'auto'),
            progressionStyle: (cell.progressionStyle ?? sourceEx?.progressionStyle ?? 'auto'),
            advancedTechnique: advancedTechniqueFromCell(cell, sourceEx?.advancedTechnique)
        });
        legacyIds.push(legacyId);
    }
    if (!exercises.length)
        return null;
    return { session: { ...sourceSession, id: String(day.id), name: String(day.label || sourceSession.name), intent: String(day.focus || day.type || sourceSession.intent), exercises }, legacyIds, dayExercises:day.exercises };
}
function workoutFromEntry(program, entry, legacyExercises, unit, context) {
    if (!validHistoryDate(entry)||isLegacyMeasuredHistory(program,entry)) return null;
    const targetUnit = programUnit(program, unit, entry.unit);
    const planned = plannedSessionForEntry(program, entry, legacyExercises, targetUnit, context);
    if (!planned)
        return null;
    const found = resolveDay(program, entry);
    if (!found)
        return null;
    const performed = [];
    const ignored = [];
    const repeatedIds = new Set(planned.dayExercises.filter((id, index, all) => all.indexOf(id) !== index));
    planned.legacyIds.forEach((legacyId, slot) => {
        const ex = planned.session.exercises[slot];
        const perf = entry.perf?.[legacyId];
        if (!ex || !perf?.sets?.length)
            return;
        let legacyIndex = 0;
        const physicalMachineIds = new Set(completedHistorySets(perf)
            .map(set => machineIdOfSet(set, perf)));
        // A machine swap is not a strength collapse. An unscoped legacy
        // analysis must never compute a load progression from tagged A/B
        // sets; only a caller explicitly scoped to one gym+machine may.
        const machineEvidenceUnscoped = !context?.machineScoped &&
            [...physicalMachineIds].some(id => id !== LEGACY_MACHINE_ID);
        const mixedPhysicalMachines = physicalMachineIds.size > 1;
        for (const raw of completedHistorySets(perf)) {
            // Historical logs without ordinals remain sequential; current logs
            // preserve skipped middle sets and must never be compacted here.
            const index = Number.isInteger(raw.workingSetIndex) && raw.workingSetIndex >= 0
                ? raw.workingSetIndex : legacyIndex;
            legacyIndex++;
            const reps = intOf(raw.r), load0 = numberOf(raw.w);
            const observedRir = observedHistoryRIR(raw);
            const exposure = progressionExposureContext([perf, raw]);
            const mixed=ex.prescription.mixedLoad;
            const t=mixed?.receipt.targets[index];
            const trace=raw.decisionTrace;
            const validMixed=!!t&&mixedLoadTraceMatches(trace,mixed.scope,t,mixed.receipt.targets.length)
                &&machineIdOfSet(raw,perf)===mixed.scope.machineInstanceId
                &&['prescription','user'].includes(trace.applied?.owner)&&trace.applied.load===load0&&trace.applied.reps===reps
                &&!trace.applied.liveReasonCode;
            performed.push({
                ...(validMixed?{...mixed.scope,legacyExerciseId:mixed.scope.exerciseId,completed:true,kind:'work',group:t.group,mixedTraceVerified:true,
                    weightOwner:raw.weightOwner,repsOwner:raw.repsOwner}:{}),
                ...historyExposureContext(raw), exerciseId: ex.exerciseId, machineInstanceId: machineIdOfSet(raw, perf), setIndex: index, load: convertLoad(load0, entry.unit, targetUnit), reps,
                badDay: exposure.badDay, interrupted: exposure.interrupted,
                prescriptionEdited: exposure.nonComparable || repeatedIds.has(legacyId) || machineEvidenceUnscoped || mixedPhysicalMachines,
                rir: observedRir, painFlag: raw.painFlag === true, techniqueQuality: raw.techniqueQuality,
                advancedTechnique: ex.advancedTechnique?.type
            });
        }
    });
    for (const legacyId of Object.keys(entry.perf ?? {}))
        if (!planned.legacyIds.includes(legacyId))
            ignored.push(legacyId);
    const source = context?.snap ?? sourceSnapshot(program, targetUnit);
    const progression = evaluateWorkoutProgression(planned.session, performed, { ...historyExposureContext(entry), percentageLoading: !!program.config?.percentScheme, loadingInventory: source?.request.equipment.loading, equipmentAvailable: source?.request.equipment.available });
    return {
        programId: String(program.id), unit: targetUnit,
        ...historyExposureContext(entry),
        historyId: String(entry.id ?? `${entry.date ?? 0}-${entry.dayId ?? entry.dayLabel ?? 'session'}`),
        completedAt: new Date(Number(entry.date) || 0).toISOString(),
        dayId: String(found.day.id), dayLabel: String(found.day.label || entry.dayLabel || planned.session.name),
        weekIndex: Math.max(1, Math.round(Number(entry.weekIndex) || 1)), session: planned.session, performedSets: performed, progression,
        ignoredLegacyExerciseIds: ignored
    };
}
function subjectiveUnderRecovery(entries) {
    return entries.slice(-5).filter(entry => Object.values(entry.feedbackRaw ?? {}).some(v => v?.sore === 'sore')).length;
}
function classify(recovery, positive, negative, diagnoses, workouts) {
    if (workouts < 2)
        return 'insufficient';
    const fatigue = diagnoses.filter(d => d.state === 'fatigue_limited' && d.confidence !== 'low').length;
    if (recovery.status === 'deload_recommended' || fatigue >= 2)
        return 'fatigue_limited';
    if (positive > negative * 1.5 && positive >= 2)
        return 'productive';
    return 'mixed';
}
function latestShellEntries(history, program, legacyId, day, normalizedHistory = null, nextId) {
    const targetIndex = (program?.days ?? []).findIndex(candidate => candidate?.id === day?.id);
    const entries = (normalizedHistory ?? normalizeHistoryEntries(history, program?.id)).entries
        .filter(h => eligibleHistoryReference(program,h,legacyId,nextId) && completedHistorySets(h?.perf?.[legacyId]).length)
        .sort((a, b) => (Number(b.date) || 0) - (Number(a.date) || 0));
    return {
        comparable: targetIndex < 0 ? null : entries.find(entry => resolveHistoryDayIndex(program.days, entry) === targetIndex) ?? null,
        reference: entries[0] ?? null
    };
}
function representativeShellLoad(perf) {
    if (!perf)
        return null;
    const direct = numberOf(perf.weight);
    if (direct !== null && direct > 0)
        return direct;
    const loads = (perf.sets ?? []).filter(s => !s?.sub).map(s => numberOf(s?.w)).filter((n) => n !== null && n > 0);
    return loads.length ? Math.max(...loads) : null;
}
export function deriveLongitudinalExerciseEvidence(diagnoses, latestDecisions = [], sourceExercises = []) {
    const successful = new Set();
    const protectedIds = new Set(sourceExercises.filter(ex => ex.role === 'primary_strength').map(ex => ex.exerciseId));
    const replaceExerciseIds = new Set();
    const techniqueLimitedExerciseIds = new Set();
    const fatigueLimitedExerciseIds = new Set();
    const diagnosisById = new Map((diagnoses ?? []).map(d => [d.exerciseId, d]));
    for (const diagnosis of diagnoses ?? []) {
        if (diagnosis.state === 'poor_fit') replaceExerciseIds.add(diagnosis.exerciseId);
        else if (diagnosis.state === 'technique_limited') { techniqueLimitedExerciseIds.add(diagnosis.exerciseId); protectedIds.add(diagnosis.exerciseId); }
        else if (diagnosis.state === 'fatigue_limited') { fatigueLimitedExerciseIds.add(diagnosis.exerciseId); protectedIds.add(diagnosis.exerciseId); }
        else if (['progressing', 'underloaded', 'possibly_understimulated'].includes(diagnosis.state) && diagnosis.confidence !== 'low') successful.add(diagnosis.exerciseId);
    }
    for (const decision of latestDecisions ?? []) {
        const diagnosis = diagnosisById.get(decision.exerciseId);
        if (recoverySignalForDecision(decision) > 0 && (!diagnosis || diagnosis.state === 'uncertain') && !replaceExerciseIds.has(decision.exerciseId))
            successful.add(decision.exerciseId);
    }
    for (const id of replaceExerciseIds) { successful.delete(id); protectedIds.delete(id); }
    return {
        successfulExerciseIds: [...successful], protectedExerciseIds: [...protectedIds], replaceExerciseIds: [...replaceExerciseIds],
        techniqueLimitedExerciseIds: [...techniqueLimitedExerciseIds], fatigueLimitedExerciseIds: [...fatigueLimitedExerciseIds]
    };
}

// A reviewed optimized copy can start from its original day's measured
// physical load, without moving logs or granting progression in the copy.
// Re-resolve the approved exposure after cold reload or history correction.
function optimizedCopyStartingReference(program,history,legacyExercise,day,nextId,cell,unit,machineSelection){
    const origin=program.optimizedCopyOf;
    if(!origin?.sourceId||origin.sourceId===program.id||!Array.isArray(origin.startingReferences))return null;
    const matches=origin.startingReferences.filter(row=>row.dayId===day.id&&row.legacyId===legacyExercise?.id&&row.exerciseId===nextId);
    if(!matches.length)return null;
    const reps=String(cell?.reps??'');
    const blocked=()=>({unit,weight:null,dir:'hold',reps,action:'initial',referenceOnly:true,
        reasonCode:'optimized_copy_reference_review',reason:'Review the original working load before training this optimized copy.'});
    if(matches.length!==1||program.config?.percentScheme)return blocked();
    const ref=matches[0], scoped=machineSelection?.gymId&&machineSelection?.machineInstanceId;
    const isCustom=!EXERCISE_MAP.has(nextId);
    if(isCustom){
        const def=program.nextEngine?.request?.customExercises?.find(d=>d.id===nextId);
        if(legacyExercise?.custom!==true||nextId!==ref.legacyId||!def||!ref.customDefinitionEvidence||
            JSON.stringify(def)!==ref.customDefinitionEvidence)return blocked();
    }else if(ref.customDefinitionEvidence)return blocked();
    const eq=legacyExercise?.equip??[];
    // Unscoped stacks, assisted and machine loads cannot be moved across
    // physical equipment. Only external free weights are safe unscoped.
    if(!scoped&&(!eq.some(e=>['barbell','dumbbell','kettlebell','ezbar','trapbar'].includes(e))||
        eq.some(e=>['smith','cable','machine','band','bands'].includes(e))))return blocked();
    const entry=normalizeHistoryEntries(history,origin.sourceId).entries.find(h=>h.id===ref.historyEntryId&&h.dayId===ref.sourceDayId);
    if(!entry||!['lb','kg'].includes(entry.unit)||Number(entry.date)>Date.now()||
        (isCustom&&!entry.issuedRoster)||
        !eligibleHistoryReference({id:origin.sourceId,days:[{id:ref.sourceDayId}],nextEngine:program.nextEngine},entry,ref.legacyId,nextId))return blocked();
    const perf=entry.perf?.[ref.legacyId], sets=completedHistorySets(perf);
    if(!sets.length||(!scoped&&sets.some(s=>machineIdOfSet(s,perf)!==LEGACY_MACHINE_ID))||
        (scoped&&((entry.gymId??UNKNOWN_GYM_ID)!==machineSelection.gymId||
            sets.some(s=>machineIdOfSet(s,perf)!==machineSelection.machineInstanceId))))return blocked();
    if(perf?.prescription?.mixedLoadStatus||perf?.prescription?.mixedLoadReceipt||sets.some(s=>s?.decisionTrace?.mixedLoad))return blocked();
    const flags=progressionExposureContext([entry,perf,...sets]);
    const range=canonicalRepRange(cell?.reps), effort=rangeOf(cell?.rir,null);
    const weights=sets.map(s=>numberOf(s.w));
    // Don't collapse a pyramid or infer that an observed weight suits a
    // harder rep/effort target. Require a uniform completed exposure.
    if(flags.interrupted||flags.nonComparable||flags.badDay||!range||!effort||
        weights.some(w=>!(w>0)||w!==weights[0])||
        sets.some(s=>numberOf(s.r)<range[0]||observedHistoryRIR(s)===null||observedHistoryRIR(s)<effort[0]||s.painFlag===true))return blocked();
    const weight=convertLoad(weights[0],entry.unit,unit);
    if(!(weight>0))return blocked();
    return {unit,weight,dir:'hold',reps,target:range[0],last:perf,lastUnit:entry.unit,
        sourceEntryId:entry.id,action:'initial',referenceOnly:true,confidence:'low',
        reasonCode:'optimized_copy_reference',reason:'Start from the reviewed original day’s completed working load. This is a reference, not earned progression in the new program.'};
}

/** Runtime bridge only: asks Pursuit Engine's own performance evaluator what the next exposure should do. */
export function nextWorkoutSuggestionForShell(program, history, legacyExercises, day, slot, weekIndex, unit, machineSelection = null) {
    if (program?.engineSource !== 'pursuit-next')
        return null;
    day=shellDayForWeek(program,day,weekIndex);
    const machineScoped = machineSelection?.gymId && machineSelection?.machineInstanceId;
    const comparableHistory = machineScoped
        ? historyForMachineRecommendation(history,
            String(day?.exercises?.[slot] ?? ''), machineSelection.machineInstanceId,
            machineSelection.gymId)
        : history;
    const normalizedHistory = normalizeHistoryEntries(comparableHistory, program.id);
    const evaluationUnit = programUnit(program, unit, normalizedHistory.entries.at(-1)?.unit);
    const snap = sourceSnapshot(program, evaluationUnit);
    if (!snap)
        return null;
    const dayIndex = (program?.days ?? []).findIndex((d) => d?.id === day?.id);
    if (dayIndex < 0)
        return null;
    const sourceSession = snap.program.sessions[dayIndex];
    if (!sourceSession)
        return null;
    const legacyId = String(day?.exercises?.[slot] ?? '');
    if (!legacyId)
        return null;
    const nextId = resolveNextExerciseId(program, day, slot, sourceSession, legacyExerciseById(legacyExercises));
    if (!nextId)
        return null;
    const cell = getNextShellCell(program, day, slot, weekIndex);
    if (cell?.prescriptionInvalid) return null;
    const reps = String(cell?.reps ?? cell?.range ?? '');
    const latest = latestShellEntries(history, program, legacyId, day, normalizedHistory, nextId);
    const lastEntry = latest.comparable;
    const referenceEntry = lastEntry ?? latest.reference;
    if(referenceEntry&&isLegacyMeasuredHistory(program,referenceEntry)){
        const perf=referenceEntry.perf?.[legacyId],sets=completedHistorySets(perf);
        const eq=legacyExerciseById(legacyExercises).get(legacyId)?.equip??[];
        const scoped=!!machineScoped&&referenceEntry.gymId===machineSelection.gymId&&
            sets.every(set=>machineIdOfSet(set,perf)===machineSelection.machineInstanceId);
        const freeWeight=!machineScoped&&eq.some(e=>['barbell','dumbbell','kettlebell','ezbar','trapbar'].includes(e))&&
            !eq.some(e=>['smith','cable','machine','band','bands'].includes(e))&&
            sets.every(set=>machineIdOfSet(set,perf)===LEGACY_MACHINE_ID);
        const weights=sets.map(set=>numberOf(set.w));
        const flags=progressionExposureContext([referenceEntry,perf,...sets]);
        const verified=!!lastEntry&&lastEntry.dayId===day.id&&(scoped||freeWeight)&&
            ['lb','kg'].includes(referenceEntry.unit)&&sets.length>0&&
            weights.every(weight=>weight>0&&weight===weights[0])&&
            !flags.interrupted&&!flags.nonComparable&&!flags.badDay&&!sets.some(set=>set.painFlag===true)&&
            !perf?.prescription?.mixedLoadReceipt&&!perf?.prescription?.mixedLoadStatus&&
            !sets.some(set=>set.decisionTrace?.mixedLoad);
        return {unit:evaluationUnit,weight:verified?convertLoad(weights[0],referenceEntry.unit,evaluationUnit):null,
            dir:'hold',reps,last:perf,lastUnit:referenceEntry.unit,sourceEntryId:referenceEntry.id,
            action:'initial',referenceOnly:true,reasonCode:'legacy_measured_reference',
            reason:verified?'Hold the verified original-day working load for a new comparable exposure. Older measurements do not establish progression against new targets.':'Review the original working load before starting. Older measurements lack comparable day, equipment or uniform-load evidence.'};
    }
    if(!referenceEntry){
        const copyReference=optimizedCopyStartingReference(program,comparableHistory,legacyExerciseById(legacyExercises).get(legacyId),day,nextId,cell,evaluationUnit,machineSelection);
        if(copyReference)return copyReference;
    }
    const rawLast = lastEntry?.perf?.[legacyId] ?? null;
    const last = rawLast;
    const lastLoad = convertLoad(representativeShellLoad(last), lastEntry?.unit, evaluationUnit);
    const mixedHistory=!!last?.prescription?.mixedLoadStatus||!!last?.prescription?.mixedLoadReceipt||last?.sets?.some?.(r=>r?.decisionTrace?.mixedLoad);
    const mixedUnverified=()=>({unit:evaluationUnit,weight:null,dir:'hold',reason:'Review the mixed-load exposure before assigning new working loads.',reps,last,lastUnit:lastEntry?.unit||evaluationUnit,action:'review',reasonCode:'mixed_load_unverified',mixedLoadReview:true,referenceOnly:true});
    let analysis;
    try {
        analysis = analyzeShellHistoryForNextEngine(program, comparableHistory, legacyExercises, { normalizedHistory, unit: evaluationUnit, machineScoped:!!machineScoped });
    }
    catch {
        if (mixedHistory) return mixedUnverified();
        if (last) return { unit: evaluationUnit, weight: lastLoad, dir: 'hold', reason: 'Hold the last logged load until the new engine has comparable completed-set evidence.', reps, last, lastUnit: lastEntry?.unit || evaluationUnit, action: 'initial' };
        const reference = referenceEntry?.perf?.[legacyId] ?? null;
        const referenceLoad = convertLoad(representativeShellLoad(reference), referenceEntry?.unit, evaluationUnit);
        return reference && referenceLoad !== null ? { unit: evaluationUnit, weight: referenceLoad, dir: 'hold', reason: 'Use the other day only as a starting reference. This program day has no comparable completed history yet.', reps, last: reference, lastUnit: referenceEntry?.unit || evaluationUnit, action: 'initial', referenceOnly: true } : null;
    }
    // The decision and displayed Last must use the SAME exposure. A newer
    // workout can have other completed lifts but no valid sets for this one.
    // Its unobserved decision must not mask the last real working-set history.
    const sourceHistoryId = lastEntry
        ? String(lastEntry.id ?? `${lastEntry.date ?? 0}-${lastEntry.dayId ?? lastEntry.dayLabel ?? 'session'}`)
        : null;
    const decision = sourceHistoryId === null ? undefined : analysis.workouts
        .find(workout => workout.historyId === sourceHistoryId && workout.dayId === String(day.id))
        ?.progression.find(d => d.exerciseId === nextId && d.outcome !== 'unobserved');
    if (!decision) {
        if (mixedHistory) return mixedUnverified();
        if (last) return { unit: evaluationUnit, weight: lastLoad, dir: 'hold', reason: 'Hold the last logged load until the new engine has comparable completed-set evidence.', reps, last, lastUnit: lastEntry?.unit || evaluationUnit, action: 'initial' };
        const reference = referenceEntry?.perf?.[legacyId] ?? null;
        const referenceLoad = convertLoad(representativeShellLoad(reference), referenceEntry?.unit, evaluationUnit);
        if (reference && referenceLoad !== null) return { unit: evaluationUnit, weight: referenceLoad, dir: 'hold',
            reason: 'Use the other day only as a starting reference. This program day has no comparable completed history yet.',
            reps, last: reference, lastUnit: referenceEntry?.unit || evaluationUnit, action: 'initial', referenceOnly: true };
        // Never guess a new machine's baseline from a different press stack.
        if (machineScoped) return null;
        return semanticStartingReferenceForShell(program, history, day, nextId, cell, { normalizedHistory, unit: evaluationUnit });
    }
    if (decision.mixedLoadReview) {
        const targets=decision.setTargets;
        const scoped=lastEntry?.unit===evaluationUnit && Array.isArray(targets) && targets.length===Number(cell?.sets)
            && targets.every(t=>Number.isFinite(t.weight)&&t.weight>0);
        return {unit:evaluationUnit,weight:scoped?targets[0].weight:null,dir:'hold',reason:decision.reason,reps,
            last,lastUnit:lastEntry?.unit||evaluationUnit,sourceEntryId:lastEntry?.id??null,action:'review',
            reasonCode:decision.reasonCode,mixedLoadReview:true,referenceOnly:!scoped,
            setTargets:scoped?targets:undefined,mixedLoadSource:scoped?last.prescription?.mixedLoadReceipt:undefined,confidence:decision.confidence};
    }
    if (mixedHistory) return mixedUnverified();
    const current = decision.currentLoad ?? lastLoad;
    /* ⚠ SUGGEST FOR THIS WEEK, NOT FOR THE WEEK THE LAST WORKOUT WAS LOGGED IN. `decision` was made when the last workout was
       analysed, against THAT workout's prescription; this function then only relabelled the rep range. Measured on a 6-week
       strength block: week 5 prescribes 1–3 reps, but the suggestion kept the week-1 load and "target 5". When this week's
       prescription (reps, reps in reserve, or progression style) differs from the one the last workout was trained under,
       re-set the load from the lifter's estimated max so the new range lands mid-range, rounded DOWN to a load they can make.
       Same prescription -> the engine's decision stands (that is where add-reps / add-load double progression lives). */

    const lastCell = historicalShellCell(program, day, slot, Number(lastEntry?.weekIndex) || 1,
        lastEntry?.perf?.[legacyId], nextId, lastEntry?.issuedRoster ? issuedCellForExercise(lastEntry,legacyId,nextId) : null);
    // Changed effort profiles need a fresh comparable exposure; old effort
    // targets cannot authorize a progression increase in the new protocol.
    if(cell && lastCell && cell.effortProfile !== lastCell.effortProfile) {
        const observed = completedHistorySets(rawLast);
        const byIndex = new Map(observed.map((s,i)=>[Number.isInteger(s.workingSetIndex)?s.workingSetIndex:i,s]));
        return {unit:evaluationUnit,weight:current,dir:'hold',reason:'Effort prescription changed; retain each known set load for a comparable exposure.',reps,last,lastUnit:lastEntry?.unit||evaluationUnit,action:'hold',reasonCode:'changed_effort_profile',confidence:'moderate',setTargets:Array.from({length:Number(cell.sets)},(_,i)=>({weight:convertLoad(byIndex.get(i)?.w,lastEntry?.unit,evaluationUnit),reps:pairOf(cell.reps)?.[0]??null}))};
    }
    const changed = !!cell && !!lastCell && (String(cell.reps) !== String(lastCell.reps) || String(cell.rir) !== String(lastCell.rir) || cell.progressionStyle !== lastCell.progressionStyle);
    if (changed && !['unobserved', 'non_comparable', 'context_limited', 'interrupted', 'incomplete'].includes(decision.outcome)) {
        const shifted = represcribeForWeek(nextId, cell, lastCell, rawLast, snap?.request, lastEntry?.unit, evaluationUnit);
        if (shifted)
            return { unit: evaluationUnit, weight: shifted.weight, dir: current != null && shifted.weight > current ? 'up' : current != null && shifted.weight < current ? 'down' : 'hold',
                reason: shifted.reason, reps, target: shifted.target, last, lastUnit: lastEntry?.unit || evaluationUnit, action: 'represcribe', confidence: decision.confidence };
    }
    const weight = decision.suggestedLoad ?? current ?? null;
    return {
        unit: evaluationUnit, weight,
        dir: decision.action === 'increase_load' ? 'up' : decision.action === 'decrease_load' ? 'down' : (decision.suggestedLoad != null && current != null && decision.suggestedLoad < current ? 'down' : 'hold'),
        reason: decision.reason,
        reps,
        target: decision.suggestedReps,
        setTargets: decision.setTargets,
        last, lastUnit: lastEntry?.unit || evaluationUnit,
        sourceEntryId: lastEntry?.id ?? null, action: decision.action, reasonCode: decision.reasonCode,
        confidence: decision.confidence
    };
}
function pairOf(v) {
    const m = String(v ?? '').trim().match(/^(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?$/);
    if (!m)
        return null;
    const a = Number(m[1]), b = m[2] != null ? Number(m[2]) : a;
    return Number.isFinite(a) && Number.isFinite(b) && b >= a ? [a, b] : null;
}
/* Load for a changed prescription, from the lifter's estimated max. The estimate uses each logged set's reps-in-reserve; where
   none was logged it assumes the LOWER bound of the RIR prescribed for the week that set was trained in — the conservative end
   of what the lifter was told to do. (Assuming failure instead would underestimate the max and cancel out the heavier week.) */
export function represcribeForWeek(exerciseId, cell, lastCell, last, request, fromUnit, toUnit) {
    const reps = pairOf(cell?.reps ?? cell?.range), rir = pairOf(cell?.rir), lastRir = pairOf(lastCell?.rir);
    if (!reps || !last)
        return null;
    const assumedRir = lastRir ? lastRir[0] : null;
    let e1 = null;
    for (const set of completedHistorySets(last)) {
        const w = convertLoad(set?.w, fromUnit, toUnit), r = numberOf(set?.r), reported = observedHistoryRIR(set);
        const historicalRir = lastCell?.effortProfile && lastRir
            ? prescribedWorkingSetRir({role:lastCell.role,sets:lastCell.sets,prescription:{rir:lastRir,effortProfile:lastCell.effortProfile}}, set.workingSetIndex)[0]
            : assumedRir;
        const est = estimate1RM(w, r ?? 0, reported ?? historicalRir);
        if (est !== null && (e1 === null || est > e1))
            e1 = est;
    }
    if (e1 === null)
        e1 = estimate1RM(convertLoad(last.weight, fromUnit, toUnit), numberOf(last.reps) ?? 0, assumedRir);
    if (e1 === null)
        return null;
    const repsMid = Math.round((reps[0] + reps[1]) / 2), rirMid = rir ? (rir[0] + rir[1]) / 2 : 2;
    const inventory = request?.equipment?.loading, available = request?.equipment?.available;
    // A new week's reps/RIR change is an estimate, not a failed exposure.
    // Use the nearest equipment-loadable weight (ties down), rather than repeatedly
    // flooring and slowly walking an on-target lifter down through the rack.
    const ideal = e1 / (1 + (repsMid + rirMid) / 30);
    let recommended = availableLoadAtOrBelow(exerciseId, ideal, inventory, available);
    const above = nextAvailableLoad(exerciseId, recommended ?? 0, inventory, available);
    if (above != null && above > ideal && (recommended === null || above - ideal < ideal - recommended))
        recommended = above;
    if (recommended === null)
        return null;
    // A week-to-week rep/RIR change is not evidence of failure. Avoid a phantom
    // 50 -> 49.5 lb "deload" when a fractional inventory step puts the estimate
    // just below the same load every completed set already used successfully.
    // This guard is ONLY for re-prescription: failed-set corrections, explicit
    // deloads and earned microplate increases remain owned by progression.
    const observed = completedHistorySets(last).map(set => ({
        weight: convertLoad(set?.w, fromUnit, toUnit), reps: numberOf(set?.r)
    }));
    const sameLoad = observed.length > 0 && observed.every(set =>
        Number.isFinite(set.weight) && set.weight > 0 && set.reps >= reps[0]
        && Math.abs(set.weight - observed[0].weight) < 1e-6);
    const lastLoad = sameLoad ? observed[0].weight : null;
    const selectableLast = lastLoad === null ? null : availableLoadAtOrBelow(exerciseId, lastLoad, inventory, available);
    const tinyDifference = lastLoad === null ? false : lastLoad > recommended
        && lastLoad - recommended <= Math.min(toUnit === 'kg' ? 0.25 : 0.5, lastLoad * 0.02) + 1e-6;
    const retainLast = tinyDifference && selectableLast !== null && Math.abs(selectableLast - lastLoad) < 1e-6;
    const weight = retainLast ? lastLoad : recommended;
    const range = reps[0] === reps[1] ? String(reps[0]) : `${reps[0]}–${reps[1]}`, reserve = rir ? (rir[0] === rir[1] ? String(rir[0]) : `${rir[0]}–${rir[1]}`) : null;
    return { weight, target: repsMid, reason: `This week's prescription changes to ${range} reps${reserve ? ` with ${reserve} in reserve` : ''}, so the load is re-set from your estimated max (about ${Math.round(e1)} ${toUnit || request?.equipment?.loading?.unit || 'lb'}) to land mid-range.${retainLast ? ' The tiny estimated decrease is below a meaningful change, so keep the last successfully completed load.' : ''}` };
}
export function nextWorkoutSuggestionFromPerformedShell(program, legacyExercises, day, slot, weekIndex, perf, unit, occurrence = {}) {
    if (program?.engineSource !== 'pursuit-next')
        return null;
    const legacyId = String(day?.exercises?.[slot] ?? '');
    if (!legacyId)
        return null;
    const evaluationUnit = programUnit(program, unit);
    const workout = workoutFromEntry(program, { ...occurrence, programId: String(program.id), dayId: String(day.id), weekIndex, date: Date.now(), unit, perf }, legacyExercises, evaluationUnit);
    if (!workout)
        return null;
    const snap = sourceSnapshot(program, evaluationUnit);
    if (!snap)
        return null;
    const dayIndex = (program?.days ?? []).findIndex((d) => d?.id === day?.id);
    if (dayIndex < 0)
        return null;
    const sourceSession = snap.program.sessions[dayIndex];
    if (!sourceSession)
        return null;
    const nextId = resolveNextExerciseId(program, day, slot, sourceSession, legacyExerciseById(legacyExercises));
    if (!nextId)
        return null;
    const decision = workout.progression.find(d => d.exerciseId === nextId);
    if (!decision)
        return null;
    const last = perf?.[legacyId] ?? null;
    const cell = getNextShellCell(program, day, slot, weekIndex);
    const convert = value => convertLoad(value, evaluationUnit, unit);
    if(decision.mixedLoadReview)return {weight:null,dir:'hold',reason:decision.reason,reps:String(cell?.reps??''),last,action:'review',reasonCode:decision.reasonCode,mixedLoadReview:true,confidence:decision.confidence};
    return {
        weight: convert(decision.suggestedLoad ?? decision.currentLoad) ?? representativeShellLoad(last),
        dir: decision.action === 'increase_load' ? 'up' : decision.action === 'decrease_load' ? 'down' : (decision.suggestedLoad != null && decision.currentLoad != null && decision.suggestedLoad < decision.currentLoad ? 'down' : 'hold'),
        reason: historyLoadReason(decision.reason, unit),
        reps: String(cell?.reps ?? cell?.range ?? ''),
        target: decision.suggestedReps,
        setTargets: decision.setTargets?.map(t => ({ ...t, weight: convert(t.weight) })),
        last,
        action: decision.action, reasonCode: decision.reasonCode,
        confidence: decision.confidence
    };
}
export function semanticStartingReferenceForShell(program, history, day, nextId, cell, options = {}) {
    const targetUnit = programUnit(program, options.unit, program?.nextEngine?.request?.equipment?.loading?.unit);
    const request = sourceSnapshot(program, targetUnit)?.request;
    if (!request || program.config?.percentScheme) return null;
    const asOf = options.asOf ?? Date.now();
    const targetIndex = (program?.days ?? []).findIndex(candidate => candidate?.id === day?.id);
    if (targetIndex < 0) return null;
    const entries = (options.normalizedHistory ?? normalizeHistoryEntries(history, program.id)).entries.filter(entry => resolveHistoryDayIndex(program.days, entry) === targetIndex
        && Number(entry.date) <= asOf && asOf - Number(entry.date) <= 90 * 86400000
        && Object.values(entry.perf ?? {}).some(perf => perf?.prescription?.exerciseId && perf.prescription.exerciseId !== nextId));
    if (!entries.length) return null;
    const graph = createSemanticExerciseGraph(request.customExercises);
    const scheduledDay = program.nextEngine.program.sessions[program.days.findIndex(d => d.id === day.id)]?.day;
    const available = request.schedule.days.find(d => d.day === scheduledDay)?.equipmentOverride ?? request.equipment.available;
    for (const entry of [...entries].reverse()) for (const [legacyId,perf] of Object.entries(entry.perf ?? {})) {
        const fromId = perf?.prescription?.exerciseId;
        if (!fromId || fromId === nextId || !graph.node(fromId) || !eligibleHistoryReference(program,entry,legacyId,fromId)) continue;
        const sets = completedHistorySets(perf).map(raw => ({ ...historyExposureContext(raw), done: true,
            load: numberOf(raw.w), reps: intOf(raw.r), rir: observedHistoryRIR(raw), painFlag: raw.painFlag === true, techniqueQuality: raw.techniqueQuality }));
        const flags = progressionExposureContext([entry, perf, ...sets]);
        const transfer = transferExerciseStartingReference({ graph, fromId, toId: nextId, sets,
            sourceUnit: entry.unit ?? targetUnit, targetUnit,
            context: { interrupted: flags.interrupted, prescriptionEdited: flags.nonComparable, recoveryLimited: flags.badDay,
                role: cell?.role, request, day: scheduledDay },
            snapLoad: load => { const inventoryUnit = request.equipment.loading?.unit ?? targetUnit;
                return convertLoad(availableLoadAtOrBelow(nextId, convertLoad(load, targetUnit, inventoryUnit), request.equipment.loading, available), inventoryUnit, targetUnit); } });
        if (transfer.load !== null) return { unit: targetUnit, weight: transfer.load, dir: 'hold', reps: String(cell?.reps ?? ''), action: 'initial', referenceOnly: true,
            confidence: 'low', reason: `Conservative starting reference from ${graph.node(fromId).name}. This is not earned progression for the new exercise.`, transfer };
    }
    return null;
}

export function deriveProgressionSelectionEvidence(workouts = []) {
    const rows = new Map();
    const excluded = new Set(['unobserved', 'non_comparable', 'context_limited', 'interrupted', 'incomplete']);
    const ensure = id => {
        const existing = rows.get(id);
        if (existing) return existing;
        const row = { comparableExposures: 0, styleExposures: 0, failureCount: 0, stallCount: 0,
            loadingBlockedCount: 0, rirReportedSets: 0, rirEligibleSets: 0, e1rmSamples: 0,
            lastStyle: null, lastFlatSignature: null, flatStreak: 0, failureStreak: 0 };
        rows.set(id, row);
        return row;
    };
    for (const workout of workouts ?? []) {
        for (const decision of workout?.progression ?? []) {
            const id = decision?.exerciseId;
            if (!id) continue;
            const planned = (workout?.session?.exercises ?? []).find(ex => ex.exerciseId === id);
            const style = planned?.progressionStyle ?? 'unknown';
            const row = ensure(id);
            // An athlete can change methods during a block. Old linear failures
            // cannot be silently counted as exposures of newly selected dynamic.
            if (row.lastStyle !== null && style !== row.lastStyle) {
                Object.assign(row, { comparableExposures: 0, styleExposures: 0,
                    failureCount: 0, stallCount: 0, loadingBlockedCount: 0,
                    rirReportedSets: 0, rirEligibleSets: 0, e1rmSamples: 0,
                    lastFlatSignature: null, flatStreak: 0, failureStreak: 0 });
            }
            row.lastStyle = style;
            const sets = (workout?.performedSets ?? []).filter(set => set.exerciseId === id)
                .sort((a, b) => a.setIndex - b.setIndex);
            const comparable = !excluded.has(decision.outcome);
            if (!comparable) {
                row.lastFlatSignature = null;
                row.flatStreak = 0;
                row.failureStreak = 0;
                row.stallCount = 0;
                continue;
            }
            row.comparableExposures += 1;
            row.styleExposures += 1;
            if (decision.outcome === 'failure') row.failureCount++;
            row.failureStreak = decision.outcome === 'failure' ? row.failureStreak + 1 : 0;
            if (decision.outcome === 'success_blocked') row.loadingBlockedCount += 1;
            if (numberOf(decision.estimated1RM) > 0) row.e1rmSamples += 1;
            for (const set of sets) {
                row.rirEligibleSets += 1;
                if (numberOf(set.rir) !== null) row.rirReportedSets += 1;
            }
            // Repeated unchanged work is a plateau only with full comparable
            // prescriptions and actual effort evidence. Improved reps, changing
            // RIR, edited plans, partial sessions or missing effort reset the
            // streak. Never confuse two ordinary holds with a proven stall.
            const complete = Number.isInteger(planned?.sets) && planned.sets > 0
                && sets.length === planned.sets;
            const measured = complete && sets.every(set =>
                numberOf(set.load) > 0 && numberOf(set.reps) > 0
                && numberOf(set.rir) !== null);
            const unchanged = decision.reasonCode === 'normal_progression' && measured;
            const signature = unchanged ? JSON.stringify({
                style, role: planned.role, prescription: planned.prescription,
                sets: sets.map(set => [numberOf(set.load), numberOf(set.reps), numberOf(set.rir)])
            }) : null;
            row.flatStreak = signature && signature === row.lastFlatSignature
                ? row.flatStreak + 1 : signature ? 1 : 0;
            row.lastFlatSignature = signature;
            // Count the CURRENT unresolved streak, not every past plateau.
            // A successful progression must erase stale stagnation pressure.
            row.stallCount = Math.max(row.failureStreak, Math.max(0, row.flatStreak - 2));
        }
    }
    return Object.fromEntries([...rows.entries()].map(([id, row]) => [id, {
        comparableExposures: row.comparableExposures,
        styleExposures: row.styleExposures,
        failureCount: row.failureCount,
        stallCount: row.stallCount,
        loadingBlockedCount: row.loadingBlockedCount,
        rirCoverage: row.rirEligibleSets ? row.rirReportedSets / row.rirEligibleSets : 0,
        e1rmSamples: row.e1rmSamples
    }]));
}

export function analyzeShellHistoryForNextEngine(program, history, legacyExercises, options = {}) {
    const normalized = options.normalizedHistory ?? normalizeHistoryEntries(history, program.id);
    const evaluationUnit = programUnit(program, options.unit, normalized.entries.at(-1)?.unit);
    const snap = sourceSnapshot(program, evaluationUnit);
    if (!snap)
        throw new NextShellAdapterError('NEXT_HISTORY_SNAPSHOT_MISSING', 'This saved program lacks the engine snapshot required for history adaptation. Rebuild it before adapting the next block.');
    const { entries } = normalized;
    // One synchronous analysis owns one current catalog lookup and unit-adjusted
    // snapshot. Rebuild them on the next call so in-place/custom/history edits
    // remain fresh; no cross-call cache or second history authority is needed.
    const context = { snap, planSnap: sourceSnapshot(program), legacyMap: legacyExerciseById(legacyExercises), machineScoped:options.machineScoped === true };
    const workouts = entries.map(entry => ({ entry, workout: workoutFromEntry(program, entry, legacyExercises, evaluationUnit, context) }))
        .filter(({ entry, workout }) => {
            if (workout && workout.performedSets.length) return true;
            normalized.excluded.push({ id: workout?.historyId ?? entry?.id ?? null,
                reason: isLegacyMeasuredHistory(program,entry)?'legacy_measured_reference_only':workout ? 'no_completed_working_sets' : 'unresolved_session' });
            return false;
        }).map(({ workout }) => workout);
    let cycleState = { ...snap.cycleState };
    // Fixed-length cycle blocks can be shorter than the open-ended four-week
    // review window. Apply this while reading history so existing saved cycles
    // benefit too; retain minimum exposure and the separate recovery exit rules.
    const plannedWeeks = Number(program?.nextEngine?.cycleTemplate?.weeks);
    if (program?.cycleId && cycleState.phase !== 'recovery' && Number.isInteger(plannedWeeks) && plannedWeeks > 0) {
        const days = snap.program.sessions.length;
        const plannedWorkouts = plannedWeeks * days;
        const phaseState = startPhase(createInitialCycleState(snap.request.goal.type, days), cycleState.phase, snap.request.goal.type, days);
        // Explicit fixed blocks may be one week, or change the number of training days.
        // Re-read their actual schedule so older saved previews receive the correction too.
        // Causal performance/recovery evidence still decides eligibility below.
        cycleState.minimumWorkouts = Math.min(phaseState.minimumWorkouts, plannedWorkouts);
        cycleState.reviewAfterWorkouts = Math.max(cycleState.minimumWorkouts, Math.min(phaseState.reviewAfterWorkouts, plannedWorkouts));
    }
    const recent = [];
    const exposures = new Map();
    let recovery = { status: 'normal', confidence: 'low', evidenceCount: 0, rationale: 'Not enough completed workout evidence to assess recovery.' };
    for (const workout of workouts) {
        recent.push(workout.progression);
        if (recent.length > 5)
            recent.shift();
        recovery = assessRecovery(recent);
        cycleState = advanceCycleState(cycleState, workout.progression, false, recovery, snap.request.goal.type);
        for (const ex of workout.session.exercises) {
            const sets = workout.performedSets.filter(s => s.exerciseId === ex.exerciseId);
            const progression = workout.progression.find(d => d.exerciseId === ex.exerciseId);
            // Cross-machine load trends are not an athlete-level plateau.
            // Scoped suggestions still receive matching A/B evidence.
            if (!sets.length || (!options.machineScoped &&
                sets.some(s => s.machineInstanceId !== LEGACY_MACHINE_ID)))
                continue;
            const list = exposures.get(ex.exerciseId) ?? [];
            list.push({ completedAt: workout.completedAt, sets, progression,
                plannedExercise: ex });
            exposures.set(ex.exerciseId, list);
        }
    }
    // The opening roster still protects current prescribed strength work. Add
    // canonical exercises from the completed, machine-comparable exposure
    // stream, including alternates and archived issued rosters. Never diagnose
    // an unperformed historical slot merely because it appears in a receipt.
    const sourceExercises = (program.days ?? []).flatMap(day => plannedSessionForEntry(program,
        { dayId: day.id, weekIndex: 1 }, legacyExercises, evaluationUnit, context)?.session.exercises ?? []);
    const unique = new Map(sourceExercises.map(ex => [ex.exerciseId, ex]));
    for (const [exerciseId, history] of exposures) {
        const latest = history.at(-1)?.plannedExercise;
        if (!latest) continue;
        // Retain current primary-strength role protection; each exposure
        // already carries its own historical prescription for diagnosis.
        if (!unique.has(exerciseId)) {
            unique.set(exerciseId, latest);
            sourceExercises.push(latest);
        }
    }
    const diagnoses = [...unique.values()].map(ex => diagnoseExerciseResponse(ex, exposures.get(ex.exerciseId) ?? [], recovery));
    let positive = 0, negative = 0;
    const latest = new Map();
    for (const workout of workouts)
        for (const decision of workout.progression) {
            latest.set(decision.exerciseId, decision);
            const signal = recoverySignalForDecision(decision);
            if (signal > 0) positive++;
            else if (signal < 0) negative++;
        }
    const evidence = deriveLongitudinalExerciseEvidence(diagnoses, [...latest.values()], sourceExercises);
    // M189 keeps progression-method evidence separate from volume/response diagnosis. Method changes
    // need repeated comparable exposures, actual failure counts, effort coverage and loading constraints.
    const progressionEvidenceByExercise = deriveProgressionSelectionEvidence(workouts);
    const successful = evidence.successfulExerciseIds;
    const protectedIds = evidence.protectedExerciseIds;
    const subjective = subjectiveUnderRecovery(entries);
    if (subjective >= 3 && recovery.status === 'normal')
        recovery = { ...recovery, status: 'watch', confidence: 'moderate', rationale: `${recovery.rationale} Subjective soreness also remained unresolved in ${subjective} of the last five logged sessions.` };
    const classification = classify(recovery, positive, negative, diagnoses, workouts.length);
    // Fixed cycle blocks need evidence from their whole authored week. Extra
    // repeats of one day remain valid performance evidence, but cannot stand in
    // for untrained days when requesting a normal phase transition. Recovery
    // retains its separate causal entry/exit rules, including early entry.
    let plannedDayCoverage;
    if (program?.cycleId && cycleState.phase !== 'recovery'
        && Number.isInteger(plannedWeeks) && plannedWeeks > 0) {
        const observed = new Set(workouts.map(workout => workout.session.id));
        const missingDayIds = program.days.filter(day => !observed.has(String(day.id))).map(day => day.id);
        plannedDayCoverage = { requiredDays: program.days.length,
            observedDays: program.days.length - missingDayIds.length, missingDayIds };
        if (missingDayIds.length && cycleState.recommendedNextPhase
            && cycleState.recommendedNextPhase !== 'recovery' && classification !== 'fatigue_limited') {
            cycleState = { ...cycleState, status: 'building', recommendedNextPhase: undefined,
                rationale: `Logged working sets cover ${plannedDayCoverage.observedDays} of ${plannedDayCoverage.requiredDays} planned training days. Train the remaining days before a normal phase change; extra repeats do not replace missing days.` };
        }
    }
    const ignoredIds = [...new Set(workouts.flatMap(w => w.ignoredLegacyExerciseIds))];
    const athleteResponse = deriveAthleteResponse({ programId: String(program.id), workouts,
        customExercises: snap.request.customExercises, unit: snap.request.equipment?.loading?.unit ?? program.config?.unit ?? 'lb',
        asOf: options.asOf ?? Date.now() });
    return {
        athleteResponse,
        excludedHistoryEntries: normalized.excluded, workouts, workoutCount: workouts.length, performedSetCount: workouts.reduce((n, w) => n + w.performedSets.length, 0),
        ignoredSetCount: entries.reduce((n, e) => n + Object.entries(e.perf ?? {}).filter(([id]) => ignoredIds.includes(id)).reduce((m, [, p]) => m + (p.sets?.filter(s => !s.sub).length ?? 0), 0), 0),
        ignoredLegacyExerciseIds: ignoredIds, recovery, cycleState, classification,
        ...(plannedDayCoverage ? { plannedDayCoverage } : {}),
        successfulExerciseIds: successful, protectedExerciseIds: [...new Set(protectedIds)], replaceExerciseIds: evidence.replaceExerciseIds,
        techniqueLimitedExerciseIds: evidence.techniqueLimitedExerciseIds, fatigueLimitedExerciseIds: evidence.fatigueLimitedExerciseIds,
        progressionEvidenceByExercise, diagnoses,
        positiveDecisionCount: positive, negativeDecisionCount: negative, subjectiveUnderRecoverySignals: subjective,
        readyForNextBlock: !!cycleState.recommendedNextPhase, recommendedNextPhase: cycleState.recommendedNextPhase
    };
}
export function carryForwardAvoidedExercises(baseRequest, currentRequest, analysis) {
    // Prior pressing-choice exclusions are policy-owned, not permanent athlete bans.
    // Keep independent avoidances and measured replacement evidence when the next
    // round explicitly changes pressing preference.
    const oldPolicyAvoided=new Set(currentRequest?.preferences?.pressingAvoidedExercises??[]);
    const changedPress=baseRequest?.preferences?.preferredPressingExercise!==currentRequest?.preferences?.preferredPressingExercise;
    const avoided = [...new Set([
        ...(baseRequest?.preferences?.avoidedExercises ?? []),
        ...(currentRequest?.preferences?.avoidedExercises ?? []).filter(id=>!changedPress||!oldPolicyAvoided.has(id)),
        ...(analysis?.replaceExerciseIds ?? [])
    ])];
    if (!avoided.length)
        return baseRequest;
    return {
        ...baseRequest,
        preferences: { ...(baseRequest.preferences ?? {}), avoidedExercises: avoided }
    };
}
function requestAdaptedFromHistory(request, currentRequest, analysis) {
    const adapted = requestWithAthleteResponse(carryForwardAvoidedExercises(request, currentRequest, analysis), analysis.athleteResponse);
    if (analysis.classification !== 'fatigue_limited' && analysis.recovery.status !== 'deload_recommended')
        return adapted;
    return {
        ...adapted,
        schedule: { days: adapted.schedule.days.map(day => ({
                ...day,
                targetExercises: day.targetExercises === undefined ? undefined : Math.max(2, day.targetExercises - Math.max(1, Math.ceil(day.targetExercises * .2)))
            })) }
    };
}
export function generateNextBlockFromShellHistory(options) {
    const current = options.program;
    if (current?.engineSource !== 'pursuit-next')
        throw new NextShellAdapterError('NOT_NEXT_ENGINE_PROGRAM', 'Next-block history adaptation requires an engine-generated program.');
    const snap = sourceSnapshot(current);
    if (!snap)
        throw new NextShellAdapterError('NEXT_HISTORY_SNAPSHOT_MISSING', 'This saved program lacks the engine snapshot required for history adaptation. Rebuild it before adapting the next block.');
    const analysis = analyzeShellHistoryForNextEngine(current, options.history, options.legacyExercises);
    const phase = analysis.cycleState.recommendedNextPhase;
    if (!phase)
        throw new NextShellAdapterError('NEXT_BLOCK_NOT_READY', `The new engine needs more comparable completed workouts before changing phase. ${analysis.cycleState.rationale}`, {
            workouts: analysis.workoutCount, minimumWorkouts: analysis.cycleState.minimumWorkouts, reviewAfterWorkouts: analysis.cycleState.reviewAfterWorkouts, recovery: analysis.recovery
        });
    const baseRequest = current?.nextEngine?.baseRequest ?? snap.request;
    const adaptedRequest = requestAdaptedFromHistory(baseRequest, snap.request, analysis);
    const normalized = normalizeRequest(adaptedRequest);
    const nextBlockWeeks = Math.max(1, Math.round(Number(
        options.nextBlockWeeks
        ?? current?.nextEngine?.nextBlock?.weeks
        ?? current?.config?.weeks
        ?? current?.nextEngine?.cycleTemplate?.weeks
        ?? 4
    ) || 4));
    const source = captureShellBaseProgram(current, options.legacyExercises);
    if (!source)
        throw new NextShellAdapterError('NEXT_HISTORY_SNAPSHOT_MISSING', 'This plan has incomplete current prescriptions. Rebuild it before adapting the next block.');
    const transitioned = transitionProgramPhase(source, normalized, phase, {
        successfulExerciseIds: analysis.successfulExerciseIds,
        protectedExerciseIds: analysis.protectedExerciseIds,
        replaceExerciseIds: analysis.replaceExerciseIds,
        techniqueLimitedExerciseIds: analysis.techniqueLimitedExerciseIds,
        fatigueLimitedExerciseIds: analysis.fatigueLimitedExerciseIds,
        progressionEvidenceByExercise: analysis.progressionEvidenceByExercise,
        nextBlockWeeks,
        capacityConfig: current.config
    });
    if (transitioned.program.audit.result !== 'pass')
        throw new NextShellAdapterError('NEXT_BLOCK_REJECTED', `Pursuit Engine ${transitioned.program.engineVersion} could not produce a safe adapted ${phase} block.`);
    const nextConfig = { ...current.config, weeks: nextBlockWeeks };
    const legacy = nextProgramToShellProgram(transitioned.program, nextConfig, options.legacyExercises, options.makeId);
    const nextCycle = startPhase(analysis.cycleState, phase, snap.request.goal.type, snap.request.schedule.days.length);
    legacy.nextEngine = {
        ...legacy.nextEngine, request: JSON.parse(JSON.stringify(adaptedRequest)), baseRequest: JSON.parse(JSON.stringify(baseRequest)), program: JSON.parse(JSON.stringify(transitioned.program)), cycleState: JSON.parse(JSON.stringify(nextCycle)), historySchemaVersion: 1,
        priorBlock: { programId: current.id, phase: snap.program.phase, workouts: analysis.workoutCount, classification: analysis.classification, recovery: analysis.recovery.status },
        continuity: transitioned.continuity,
        historySummary: { positive: analysis.positiveDecisionCount, negative: analysis.negativeDecisionCount, successfulExercises: analysis.successfulExerciseIds.length, ignoredLegacyExerciseIds: analysis.ignoredLegacyExerciseIds }
    };
    const finalized = finalizeGeneratedShellVolume(legacy, options.legacyExercises);
    return { program: finalized, nextProgram: finalized.nextEngine.program, request: adaptedRequest, analysis, continuity: transitioned.continuity };
}

import { ENGINE_VERSION } from './config.js';
import { loadingInventoryInUnit } from './loading.js';
import { sequenceSessionExercises } from './realizer-sequence.js';
import { auditProgram, createProgramAuditor } from './arbiter.js';
import { SUPPORTED_SPLIT_FAMILIES, splitSupportsTrainingDays } from './topology.js';
import { createExerciseMap } from './exercise-db.js';
import { createInitialCycleState, startPhase } from './cycles.js';
import { createEngineContext, createTransactionalEvaluator, auditVector, compareCandidateQuality } from './engine-context.js';
import { createTrainingSetEvents } from './events.js';
import { deriveMuscleLedger } from './ledgers.js';
import { phasePolicyFor, phaseLabel } from './phase-policy.js';
import { normalizeRequest, createMusclePrescriptions, createStrengthClaims, selectStrengthClaimsForCapacity } from './prescription.js';
import { estimateSessionMinutes, finalizePlannedSession, repsForPhase, restForExercise, rirForPhase } from './realizer.js';
import { progressionInstruction, selectProgressionStyle, continuationProgressionStyle } from './progression-style.js';
import { blocksForCycleTemplate, cycleTemplates, goalForCycleTemplate } from './simulation.js';
import { transitionProgramPhase } from './phase-transition.js';
import { historyDecision, withProgramExplainability } from './explainability.js';
import { analyzeShellHistoryForNextEngine, carryForwardAvoidedExercises } from './workout-history-adapter.js';
import { requestWithAthleteResponse } from './athlete-response.js';
import { effectiveRefreshRequest, shellConfigToNextRequest, nextProgramToShellProgram, NextShellAdapterError, muscleId } from './app-shell-adapter.js';
import { getNextShellCell, hasExplicitWeekRoster } from './shell-projection.js';
import { shellVolumeTargets } from './volume-repair.js';
import { createStrengthConstructionContract } from './strength-construction-contract.js';
import { repairShellVolume, reconcileLockedCycleWeekOverflows, finalizeGeneratedShellVolume, finalizeFreshGeneratedProgram, captureShellBaseProgram, captureShellVolumeSnapshot, projectSingleSetCountChange, projectSetCountChanges, rebalanceFocusedStrengthEntry, preserveStrengthWeekContinuity, strengthEntryMinimumSets, phaseSessionUnderfill, repairProductivePhaseCoverage } from './volume-repair.js';
import { firstPassingCapacityProgram } from './capacity-generation.js';
import { requestedSoftMinimumForDay } from './capacity-policy.js';
import { makePlanned } from './realizer-prescriptions.js';
import { avoidableExerciseOverlap } from './exercise-economy.js';
import { assessWeeklyRecovery } from './weekly-recovery.js';
import { PUBLIC_MEV_REGIONS, PUBLIC_REGION_MUSCLE, publicMevLedger, strengthRegionalCarryoverTarget } from './public-mev.js';
const phaseGoal = (phase) => phase === 'hypertrophy_accumulation' ? 'hypertrophy' :
    (phase === 'strength_accumulation' || phase === 'intensification' || phase === 'peak') ? 'strength' : 'both';
const clone = (value) => JSON.parse(JSON.stringify(value));
function retargetStatic(previous, request, target, blockWeeks = 6, forecastPeak=false) {
    const normalized = normalizeRequest(request);
    const sourcePolicy = phasePolicyFor(previous.phase);
    const targetPolicy = phasePolicyFor(target);
    const context = createEngineContext(normalized);
    const exerciseMap = context.exerciseMap;
    // Locked movement identities do not lock training roles.
    const promotions = new Map();
    const claims = selectStrengthClaimsForCapacity(normalized, createStrengthClaims(normalized, target));
    for (const lift of new Set(claims.map(c=>c.lift))) {
        const required=claims.filter(c=>c.lift===lift && c.required).length;
        const counts=session=>session.exercises.some(ex=>['primary_strength','secondary_strength'].includes(ex.role) && (exerciseMap.get(ex.exerciseId)?.liftSpecificity?.[lift]??0)>.45);
        let remaining=required-previous.sessions.filter(counts).length;
        if (remaining<=0) continue;
        const candidates=previous.sessions.filter(session=>!counts(session)).flatMap(session=>session.exercises.map((ex,index)=>({session,ex,index,def:exerciseMap.get(ex.exerciseId)})))
            .filter(({session,ex,index,def})=>!['primary_strength','secondary_strength','specialization'].includes(ex.role) && !promotions.has(`${session.id}:${index}`) && (def?.liftSpecificity?.[lift]??0)>.45)
            .sort((a,b)=> (b.def.liftSpecificity[lift]-a.def.liftSpecificity[lift]) || a.session.estimatedMinutes-b.session.estimatedMinutes);
        const used=new Set();
        for (const candidate of candidates) {
            if(remaining<=0) break;
            if(used.has(candidate.session.id)) continue;
            used.add(candidate.session.id);
            promotions.set(`${candidate.session.id}:${candidate.index}`,required===remaining?'primary_strength':'secondary_strength');
            remaining--;
        }
    }
    const sessions = previous.sessions.map(session => {
        const exercises = session.exercises.map((original,index) => {
            const role=promotions.get(`${session.id}:${index}`);
            const ex=role?{...original,role,advancedTechnique:undefined}:original;
            const def = exerciseMap.get(ex.exerciseId);
            if (!def)
                throw new NextShellAdapterError('NEXT_CYCLE_STATIC_UNKNOWN_EXERCISE', `Cannot retarget unknown exercise ${ex.exerciseId}.`);
            const strength = ex.role === 'primary_strength' || ex.role === 'secondary_strength';
            const sourceScale = strength ? sourcePolicy.strengthVolumeMultiplier : sourcePolicy.volumeMultiplier;
            const targetScale = strength ? targetPolicy.strengthVolumeMultiplier : targetPolicy.volumeMultiplier;
            // On hypertrophy -> strength ACCUMULATION, keep most authored
            // working sets on the same exercise skeleton. Higher strength
            // rest and lower reps remain independently prescribed; this is
            // NOT the separate Peak taper. Ordinary strength-only program
            // generation keeps its established audited phase policy.
            const ratio = sourceScale > 0 ? targetScale / sourceScale : 1;
            const ordinaryRatio = previous.phase === 'hypertrophy_accumulation' &&
                target === 'strength_accumulation' ? Math.max(.9, ratio) :
                forecastPeak && target==='peak' && !strength ? Math.max(.8,ratio) : ratio;
            // The predecessor is already an executable exit, not an
            // untapered base. Preserve its accessory allocation here and
            // apply the progressive peak projection once. The existing
            // entry cap, complete audit and recovery-limited policy
            // remain authoritative.
            const retainedRatio = forecastPeak && target==='peak' && !strength &&
                // Long-session continuity does not replace the established
                // compact-session peak dose. Keep its original taper ratio.
                normalized.schedule.days.every(d=>d.maxMinutes>=90) &&
                normalized.preferences.volumeApproach!=='minimalist' &&
                (normalized.preferences.responseCapacityScale??1)>=.9 &&
                Object.keys(def.muscles).every(m=>(normalized.preferences.athleteResponse?.muscles?.[m]?.doseScale??1)>=1)
                ? 1 : ordinaryRatio;
            const prescription = {
                reps: repsForPhase(def, ex.role, targetPolicy),
                rir: rirForPhase(ex.role, targetPolicy),
                restSeconds: restForExercise(ex.role, def)
            };
            const progressionSelection = selectProgressionStyle(def, ex.role, {
                phase: target,
                experience: normalized.athlete.experience,
                blockWeeks: Math.max(1, Number(blockWeeks) || 6),
                requestedStyle: continuationProgressionStyle(normalized.preferences?.progressionStyle, ex),
                prescription
            });
            const previousStyle = ex.progressionStyle ?? null;
            const workingSetCap = normalized.preferences.volumeApproach === 'minimalist' ? 3 : ex.workingSetCap;
            return {
                ...ex,
                ...(workingSetCap !== undefined ? { workingSetCap } : {}),
                sets: Math.min(workingSetCap ?? Infinity, Math.max(1, Math.round(ex.sets * retainedRatio))),
                prescription,
                progressionStyle: progressionSelection.style,
                progression: progressionInstruction(progressionSelection.style),
                progressionSelection: {
                    source: progressionSelection.source,
                    confidence: progressionSelection.confidence,
                    reason: progressionSelection.reason,
                    previousStyle,
                    changed: previousStyle !== null ? previousStyle !== progressionSelection.style : false
                },
                advancedTechnique: targetPolicy.advancedTechniqueBudget > 0 ? ex.advancedTechnique : undefined
            };
        });
        return { ...session, exercises, estimatedMinutes: estimateSessionMinutes(exercises) };
    });
    const events = createTrainingSetEvents(sessions, normalized.customExercises);
    const muscleLedger = deriveMuscleLedger(events);
    const base = { ...previous, phase: target, sessions, events, muscleLedger, rationale: [...previous.rationale, `Next Cycle structure lock: preserved the exercise skeleton while applying the ${phaseLabel(target).toLowerCase()} prescription.`] };
    const evaluateAudit=createProgramAuditor(normalized,target);
    const transaction = createTransactionalEvaluator(candidateSessions => {
        const events = createTrainingSetEvents(candidateSessions, normalized.customExercises);
        const muscleLedger = deriveMuscleLedger(events);
        const prepared = { ...base, sessions: candidateSessions, events, muscleLedger };
        const { audit: _audit, ...auditable } = prepared;
        void _audit;
        return { ...prepared, audit: evaluateAudit(auditable) };
    });
    const reaudited = (candidate) => {
        const checked = transaction.evaluate(candidate.sessions);
        return { ...candidate, events: checked.events, muscleLedger: checked.muscleLedger, audit: checked.audit };
    };
    let repaired = reaudited(base);
    // This search changes only positive set counts and derived session time.
    // A hard identity, equipment, topology, or lift-exposure conflict cannot
    // be resolved by any of its legal moves. Refuse before the quadratic
    // trade search, leaving roster-changing alternatives to their owner.
    if(repaired.audit.findings.some(f=>f.severity==='critical'&&
        ['LOCKED_SPLIT_MISMATCH','BARBELL_LIMIT','FULL_BODY_INCOMPLETE',
            'UNKNOWN_EXERCISE','UNAVAILABLE_EQUIPMENT','BODYWEIGHT_EXCLUDED',
            'MISSING_PROGRESSION','LIFT_EXPOSURE_MISSING','STRENGTH_VARIANT_MISSING',
            'PRESSING_PREFERENCE_MISSING','PRESSING_REPLACEMENT_CONFLICT'].includes(f.code)))
        throw new NextShellAdapterError('NEXT_CYCLE_STATIC_REJECTED', `The locked exercise skeleton could not safely support ${phaseLabel(target)}.`, repaired.audit);
    // Structure-locked cycles may need a small dose top-up when a low-volume Foundation skeleton
    // enters Hypertrophy. Repair dose only; never change exercise identity. Every proposed set is
    // independently re-audited, so time/recovery/volume ceilings can veto the top-up.
    for (let step = 0; step < 24 && repaired.audit.result !== 'pass'; step++) {
        const currentQuality = auditVector(repaired.audit);
        let best;
        let bestQuality = currentQuality;
        for (let si = 0; si < repaired.sessions.length; si++)
            for (let ei = 0; ei < repaired.sessions[si].exercises.length; ei++) {
                const currentSets = repaired.sessions[si].exercises[ei].sets;
                // Static phase retargeting changes rest periods as well as reps/RIR. A skeleton that fit during
                // hypertrophy can therefore become 1-5 minutes too long in Strength even with identical exercise
                // identities. M69 only searched upward for volume-floor repairs, so a TIME_LIMIT rejection was
                // detectable but literally unrepairable. Search both directions transactionally: trim a few sets
                // when time/recovery is the problem, or add a few when a muscle floor is the problem. We keep at
                // least one set per exercise, re-audit every proposal, and only accept a strictly lower total
                // audit severity. Intermediate proposals may still be reject states when several sessions are
                // over the limit; they are never returned unless the final audit reaches pass.
                const deltas = [-1, -2, -3, 1, 2, 3].filter(delta => currentSets + delta >= 1);
                for (const delta of deltas) {
                    const sessions = repaired.sessions.map((session, sidx) => sidx !== si ? session : { ...session, exercises: session.exercises.map((ex, eidx) => eidx !== ei ? ex : { ...ex, sets: ex.sets + delta }) });
                    sessions[si] = { ...sessions[si], estimatedMinutes: estimateSessionMinutes(sessions[si].exercises) };
                    const proposal = reaudited({ ...repaired, sessions });
                    const magnitude = Math.abs(delta);
                    const proposalQuality = auditVector(proposal.audit, magnitude);
                    if (compareCandidateQuality(proposalQuality, currentQuality) < 0 && compareCandidateQuality(proposalQuality, bestQuality) < 0) {
                        best = proposal;
                        bestQuality = proposalQuality;
                    }
                }
            }
        // If a single-set move cannot improve the audit, try an atomic budget-neutral swap. This is
        // essential for short locked-structure phases: adding the missing 0.5-1.0 muscle set can breach
        // the session clock, while trimming room first does not change the under-min finding. Neither
        // half is independently "better", but the pair is. Prefer trimming accessories before secondary
        // strength work, and primary strength only as a last resort; the arbiter still vetoes any unsafe
        // trade.
        if (!best) {
            for (let dsi = 0; dsi < repaired.sessions.length; dsi++)
                for (let dei = 0; dei < repaired.sessions[dsi].exercises.length; dei++) {
                    const donor = repaired.sessions[dsi].exercises[dei];
                    if (donor.sets <= 1)
                        continue;
                    const donorPenalty = donor.role === 'primary_strength' ? 20 : donor.role === 'secondary_strength' ? 8 : 0;
                    for (let rsi = 0; rsi < repaired.sessions.length; rsi++)
                        for (let rei = 0; rei < repaired.sessions[rsi].exercises.length; rei++) {
                            if (dsi === rsi && dei === rei)
                                continue;
                            for (const amount of [1, 2]) {
                                if (donor.sets - amount < 1)
                                    continue;
                                const sessions = repaired.sessions.map(session => ({ ...session, exercises: session.exercises.map(ex => ({ ...ex })) }));
                                sessions[dsi].exercises[dei].sets -= amount;
                                sessions[rsi].exercises[rei].sets += amount;
                                sessions[dsi] = { ...sessions[dsi], estimatedMinutes: estimateSessionMinutes(sessions[dsi].exercises) };
                                if (rsi !== dsi)
                                    sessions[rsi] = { ...sessions[rsi], estimatedMinutes: estimateSessionMinutes(sessions[rsi].exercises) };
                                const proposal = reaudited({ ...repaired, sessions });
                                const penalty = donorPenalty + amount;
                                const proposalQuality = auditVector(proposal.audit, penalty);
                                if (compareCandidateQuality(proposalQuality, currentQuality) < 0 && compareCandidateQuality(proposalQuality, bestQuality) < 0) {
                                    best = proposal;
                                    bestQuality = proposalQuality;
                                }
                            }
                        }
                }
        }
        if (!best)
            break;
        repaired = best;
    }
    if (repaired.audit.result !== 'pass')
        throw new NextShellAdapterError('NEXT_CYCLE_STATIC_REJECTED', `The locked exercise skeleton could not safely support ${phaseLabel(target)}.`, repaired.audit);
    return withProgramExplainability(repaired, normalized, [historyDecision('Cycle block prescription', `${phaseLabel(previous.phase)} → ${phaseLabel(target)}`, `The exercise skeleton stayed locked while sets, reps, RIR, rest and progression were retargeted for ${phaseLabel(target).toLowerCase()}.`, { fromPhase: previous.phase, toPhase: target, exerciseIdentityLocked: true }, ['Every retargeted session was re-audited', 'Dose top-ups were accepted only when they reduced audit severity'])]);
}
function blockRequest(baseRequest) {
    return { ...clone(baseRequest), goal: { ...clone(baseRequest.goal), type: baseRequest.goal.type } };
}
const BLOCK_LIFTS = new Set(['bench_press', 'back_squat', 'deadlift', 'overhead_press']);
function changesWeek(spec) {
    return Boolean(spec?.split || spec?.days || spec?.priorityLift);
}
function requiresExerciseRebuild(previous, spec, adaptExercises, baseConfig) {
    if (adaptExercises || spec?.priorityLift) return true;
    // An omitted block override means the cycle's baseline schedule, not the
    // preceding block's override. A locked-roster retarget cannot change that
    // schedule, so regenerate when the effective topology differs.
    const desired = blockConfigForSpec(baseConfig, spec);
    return desired.split !== previous?.split?.family
        || Number(desired.days) !== previous?.sessions?.length;
}
function blockConfigForSpec(config, spec) {
    return { ...config, ...(spec?.split ? { split: spec.split } : {}),
        ...(spec?.days ? { days: spec.days } : {}) };
}
export function requestForBlock(baseRequest, baseConfig, spec, legacyExercises = []) {
    const request = blockRequest(baseRequest);
    // The phase owns its training goal even when the split, days and exercises stay
    // fixed. Otherwise a strength block can inherit hypertrophy/mixed priorities,
    // capacity rules and lift claims from the immutable cycle-entry request.
    const prescribedGoal = phaseGoal(spec.phase);
    // A mixed-style base is not necessarily a mixed-goal cycle: Strength Peak
    // deliberately develops its strength base with mixed accumulation methods.
    // Preserve explicit strength intent there while letting hypertrophy/strength
    // accumulation phases override stale entry goals in all topology paths.
    const goalType = prescribedGoal === 'both'
        ? (baseRequest.goal.type === 'strength' ? 'strength' : 'mixed')
        : prescribedGoal;
    request.goal = { ...request.goal, type: goalType };
    // A "Both" program's inferred NORMAL one-off S/B/D priorities are not
    // sufficient practice for its later strength/peak blocks. An expressly
    // selected frequency is always honored. On five-day hybrid splits, the
    // two pressing and two squat-capable days permit a heavy + secondary
    // exposure, with a single hinge exposure kept for fatigue management.
    // Only propose these where the original equipment-qualified lift exists.
    // Static cycles still preserve their authored roster; no issued workout
    // or saved custom block is rewritten by this request.
    const effectiveBlock = blockConfigForSpec(baseConfig, spec);
    const fiveDayHybrid = effectiveBlock.split ??
        request.preferences?.lockedSplit ?? request.preferences?.preferredSplit;
    const effectiveDays = Number(effectiveBlock.days ?? request.schedule.days.length);
    const powerbuildingPhase = ['strength_accumulation', 'intensification', 'peak']
        .includes(spec.phase);
    const isBothCycle = baseConfig?.goal === 'both' ||
        (baseConfig?.goal == null && baseRequest.goal.type === 'mixed');
    if (isBothCycle && powerbuildingPhase &&
        effectiveDays === 5 &&
        ['ulppl', 'pplul'].includes(fiveDayHybrid) && !spec?.priorityLift) {
        const available = request.goal.liftPriorities ?? {};
        const explicit = request.goal.liftFrequency ?? {};
        const targets = { bench_press: 2, back_squat: 2, deadlift: 1 };
        const practice = Object.fromEntries(Object.entries(targets)
            .filter(([lift]) => available[lift] != null && available[lift] !== 'maintenance')
            .map(([lift, frequency]) => [lift, explicit[lift] ?? frequency]));
        request.goal.liftFrequency = { ...explicit, ...practice };
        request.preferences = { ...request.preferences,
            // Candidate ranking uses this only for an unpinned secondary
            // bench slot on Push. Explicit athlete exercise preferences win.
            powerbuildingInclineVolume: true };
    }
    if (!changesWeek(spec))
        return request;
    const cfg = blockConfigForSpec(baseConfig, spec);
    if (!splitSupportsTrainingDays(cfg.split, Number(cfg.days)))
        throw new NextShellAdapterError('NEXT_CYCLE_SPLIT_DAYS_INCOMPATIBLE',
            `The ${String(cfg.split).replaceAll('_', ' ')} split cannot be scheduled for ${cfg.days} training days. Change this block's split or training-day count.`);
    if (spec.days)
        request.schedule = shellConfigToNextRequest(cfg, [], legacyExercises, request.seed).schedule;
    request.preferences = { ...request.preferences,
        ...(spec.split ? { lockedSplit: spec.split, preferredSplit: spec.split } : {}) };
    if (spec.priorityLift) {
        if (request.goal.explicitStrengthSelection === true &&
            (!request.goal.liftPriorities?.[spec.priorityLift] || request.goal.liftPriorities[spec.priorityLift] === 'maintenance'))
            throw new NextShellAdapterError('NEXT_CYCLE_EXCLUDED_LIFT', 'This block requests an excluded strength lift. Change the athlete strength preferences or the block focus.');
        request.goal.liftPriorities = { ...(request.goal.liftPriorities ?? {}), [spec.priorityLift]: 'primary' };
        request.goal.liftFrequency = { ...(request.goal.liftFrequency ?? {}), [spec.priorityLift]: spec.frequency };
    } else if (!Object.keys(request.goal.liftFrequency ?? {}).length) {
        // This request is cloned from the cycle's original athlete input, not
        // the previous phase. Retain explicit athlete lift-frequency choices;
        // only omit an empty inferred frequency map.
        delete request.goal.liftFrequency;
    }
    return request;
}
// Existing generated programs can predate the inferred two-exposure hybrid
// defaults. If the athlete expressly locks that existing roster, distinguish
// an inferred recommendation from a literal requested frequency. Preserve at
// least one exposure for each selected lift; explicitly selected practice is
// never lowered. Newly generated locked rosters use entry reservation instead.
function requestForLockedConversion(request, baseRequest, previous, spec) {
    if (spec?.priorityLift || baseRequest.goal?.explicitStrengthSelection || !request.preferences?.powerbuildingInclineVolume) return request;
    const catalog=createExerciseMap(request.customExercises);
    const frequency={...request.goal.liftFrequency}, limits=[];
    for (const [lift, desired] of Object.entries(frequency)) {
        if (baseRequest.goal?.liftFrequency?.[lift]!=null) continue;
        const available=previous.sessions.filter(s=>s.exercises.some(e=>(catalog.get(e.exerciseId)?.liftSpecificity?.[lift]??0)>.45)).length;
        if (available>0 && available<desired) {
            frequency[lift]=available;
            limits.push({lift,recommended:desired,lockedRoster:available,reason:'existing_exercise_roster_locked'});
        }
    }
    return limits.length?{...request,goal:{...request.goal,liftFrequency:frequency,lockedRosterPracticeLimits:limits}}:request;
}
function checkRequestedPractice(program, spec, request) {
    if (!spec?.priorityLift) return;
    const catalog = createExerciseMap(request.customExercises);
    const actual = program.sessions.filter(session => session.exercises.some(ex =>
        ['primary_strength','secondary_strength'].includes(ex.role)
        && (catalog.get(ex.exerciseId)?.liftSpecificity?.[spec.priorityLift] ?? 0) > .45)).length;
    if (actual < spec.frequency)
        throw new NextShellAdapterError('NEXT_CYCLE_LIFT_FREQUENCY_UNMET',
            `Cannot fit ${spec.frequency} weekly ${spec.priorityLift.replaceAll('_', ' ')} exposures into this block's days, time, split and recovery constraints (planned ${actual}). Choose fewer exposures, more training days or another split.`);
}
const totalSets = program => program.sessions.reduce((n, session) =>
    n + session.exercises.reduce((sets, ex) => sets + (Number(ex.sets) || 0), 0), 0);
// Compatibility export; the same policy now owns repair and verification.
export { strengthEntryMinimumSets } from './volume-repair.js';
// Split search adds a concrete split to every candidate, including the original split.
// That is not itself a structural change. A roster-locked volume rescue is valid
// when the executable schedule still matches and no new lift-frequency intent was
// requested; changes to either must go through the normal generation/audit path.
export function canRetargetStrengthEntryRoster(previous, request, spec) {
    if (spec?.priorityLift || !previous?.sessions?.length) return false;
    const desiredSplit = request?.preferences?.lockedSplit ?? request?.preferences?.preferredSplit;
    return desiredSplit === previous?.split?.family
        && request?.schedule?.days?.length === previous.sessions.length;
}
// An exercise count is not a scientific training dose. Still, a >50%
// UNREQUESTED loss of distinct movements on the SAME scheduled strength day
// (e.g. eight upper-body exercises becoming three) demands an explicit
// feasibility decision, not a seemingly healthy weekly set total packed
// into three heavy lifts. Changes of split/day topology are not compared
// slot-for-slot. Peak is a separate short taper and never uses this guard.
// The fraction is an engineering review trigger, not a universal minimum
// number of exercises or hypertrophy dose recommendation.
export function unexplainedStrengthExerciseCollapse(previous, next, spec, request) {
    if (previous?.phase !== 'hypertrophy_accumulation'
        || spec?.phase !== 'strength_accumulation'
        || next?.phase !== 'strength_accumulation'
        || request?.preferences?.volumeApproach === 'minimalist'
        || previous.split?.family !== next.split?.family
        || previous.sessions?.length !== next.sessions?.length) return null;
    for (let index=0; index<next.sessions.length; index++) {
        const before=previous.sessions[index], after=next.sessions[index];
        if (before.intent !== after.intent) continue;
        const priorDistinct=new Set(before.exercises.map(ex=>ex.exerciseId)).size;
        const nextDistinct=new Set(after.exercises.map(ex=>ex.exerciseId)).size;
        if (priorDistinct >= 6 && nextDistinct < Math.ceil(priorDistinct * .5))
            return { day:after.intent, previousExercises:priorDistinct,
                strengthExercises:nextDistinct, sessionIndex:index };
    }
    return null;
}
/**
 * A converted custom program becomes the immutable FIRST prior block of a
 * refreshed cycle. The regular transition guard only sees block[0] after
 * creation, so it missed the exact saved custom-source -> future Strength
 * boundary. Count ACTUAL distinct working exercises, not set totals (which
 * are audited separately). Compare named days only when their training
 * identity is supported; changing the split can redistribute movements.
 *
 * The 50% threshold is an engineering "review required" boundary, NOT a
 * physiological exercise-count prescription or an eight-lift quota.
 */
export function reviewConvertedStrengthExerciseCoverage(sourceSnapshot, generated, sourceDays = []) {
    if (!Array.isArray(sourceSnapshot?.sessions) || !Array.isArray(generated?.sessions)
        || !sourceSnapshot.sessions.length || !generated.sessions.length)
        return { code: 'SOURCE_EXERCISE_ROSTER_UNVERIFIED' };
    const distinct = session => new Set((session?.exercises ?? [])
        .filter(ex => Number(ex?.sets) > 0 && typeof ex.exerciseId === 'string')
        .map(ex => ex.exerciseId)).size;
    const original = sourceSnapshot.sessions.map(distinct);
    const future = generated.sessions.map(distinct);
    const totalOriginal = original.reduce((n, c) => n + c, 0);
    const totalFuture = future.reduce((n, c) => n + c, 0);
    if (original.some(n => n >= 6) && totalFuture * 2 < totalOriginal)
        return { code: 'SOURCE_EXERCISE_WEEKLY_COLLAPSE',
            sourceExercises: totalOriginal, strengthExercises: totalFuture };
    // Only treat a saved day as a positional counterpart if its actual
    // authored label identifies the same kind of workout. In a custom
    // Full Body -> generated Full Body refresh, a single 8 -> 3 day must
    // not hide inside a healthy weekly count. A changed split is allowed
    // to distribute exercises differently and uses the weekly check above.
    if (sourceDays.length === sourceSnapshot.sessions.length &&
        sourceDays.length === generated.sessions.length) {
        const identity = label => {
            const v = String(label || '').toLowerCase().replace(/[_-]/g, ' ');
            if (/full\s*body/.test(v)) return 'full_body';
            if (/\bupper\b/.test(v)) return 'upper';
            if (/\blower\b/.test(v)) return 'lower';
            if (/\bpush\b/.test(v)) return 'push';
            if (/\bpull\b/.test(v)) return 'pull';
            if (/\blegs?\b/.test(v)) return 'legs';
            return null;
        };
        for (let i = 0; i < sourceDays.length; i++) {
            const from = identity(sourceDays[i]?.label);
            const to = identity(generated.sessions[i]?.intent);
            if (from && from === to && original[i] >= 6 &&
                future[i] * 2 < original[i])
                return { code: 'SOURCE_EXERCISE_DAY_COLLAPSE',
                    day: sourceDays[i].label, sourceExercises: original[i],
                    strengthExercises: future[i] };
        }
    }
    return null;
}
function protectStrengthEntry(previous, next, spec, request, priorSnapshot=null, compareRetarget=true) {
    if (previous?.phase !== 'hypertrophy_accumulation' || spec.phase !== 'strength_accumulation')
        return next;
    // Base metadata can differ from the last executable accumulation week.
    // Use the same verified exit that the final continuity gate will review.
    const evidence=priorSnapshot&&!priorSnapshot.missing?priorSnapshot:null;
    const before = totalSets(evidence??previous), floor = strengthEntryMinimumSets(before, normalizeRequest(request));
    const lostVariety = unexplainedStrengthExerciseCollapse(previous, next, spec, request);
    if (lostVariety) {
        // Restore compatible predecessor work before falling back to a
        // wholesale static retarget. Direct-priority allocation must not
        // sacrifice an established leg/upper-body movement pattern.
        const normalized=normalizeRequest(request);
        const events=createTrainingSetEvents(previous.sessions,normalized.customExercises);
        const source=evidence??{sessions:previous.sessions,muscleLedger:deriveMuscleLedger(events),
            regions:publicMevLedger(previous.sessions,createExerciseMap(normalized.customExercises))};
        const restored=repairAuthoredStrengthCoverage(next,normalized,spec,previous,source,[],true);
        if(restored.audit.result==='pass'&&(!compareRetarget||totalSets(restored)>=floor)&&
            !unexplainedStrengthExerciseCollapse(previous,restored,spec,normalized))
            return restored;
        // Prefer a source-preserving, fully-audited retarget when athlete
        // constraints can fit it. Do not silently force eight lifts in a
        // shorter or heavier session: when this fails, give a typed refusal.
        if (compareRetarget && canRetargetStrengthEntryRoster(previous, request, spec)) {
            try {
                const preserved = retargetStatic(previous, request, spec.phase, spec.weeks);
                if (preserved.audit.result === 'pass'
                    && totalSets(preserved) >= floor
                    && !unexplainedStrengthExerciseCollapse(previous,preserved,spec,request))
                    return preserved;
            } catch { /* Return a concrete safe refusal rather than altering the workout. */ }
        }
        throw new NextShellAdapterError('NEXT_CYCLE_STRENGTH_EXERCISE_COLLAPSE',
            `Strength ${lostVariety.day} would drop from ${lostVariety.previousExercises} distinct exercises to ${lostVariety.strengthExercises}, despite the same weekly split. Working-set totals alone cannot justify abandoning that much movement coverage. Keep more useful accessory work, increase allowed session time, or choose another split; deliberate volume tapering belongs in Peak.`);
    }
    // Explicit alternatives must retain their own roster until executable-week
    // repair and scoring. The final volume gate remains mandatory.
    if (!compareRetarget || before < 16 || totalSets(next) >= floor) return next;
    // A converted custom roster can be more faithful than a newly generated strength skeleton.
    // Try the audited same-roster prescription before refusing an extreme volume cliff.
    if (compareRetarget && canRetargetStrengthEntryRoster(previous, request, spec)) {
        try {
            const locked = retargetStatic(previous, request, spec.phase, spec.weeks);
            if (locked.audit.result === 'pass' && totalSets(locked) >= floor)
                return locked;
        } catch { /* The normal refusal below gives a useful adjustment route. */ }
    }
    // The engine-base set count is only an estimate. The actual work-week
    // continuity check must run after shell projection and dose repair, also
    // for fixed splits. Never certify this provisional candidate here.
    return next;
}
// Automatic cycle topology is separate from exercise adaptation. Preserve explicit
// block overrides, training days, session limits, equipment and athlete restrictions.
// A bounded, deterministic candidate search only compares fully audited programs.
const PHASE_SPLIT_CANDIDATES = Object.freeze({
    hypertrophy_accumulation: ['ulppl','pplul','upper_lower','full_body','ppl','full_body_patterns','torso_limbs'],
    strength_accumulation: ['upper_lower','sbd_power','full_body','ulppl','pplul','strength_fb','full_body_patterns','phul'],
    intensification: ['upper_lower','sbd_power','full_body','ulppl','strength_fb','phul','full_body_patterns'],
    peak: ['sbd_power','upper_lower','full_body','strength_fb','full_body_patterns','ulppl'],
    mixed_accumulation: ['ulppl','pplul','phul','upper_lower','full_body','full_body_patterns','sbd_power'],
    foundation: ['full_body','upper_lower','ulppl','pplul','full_body_patterns']
});
export function cycleSplitCandidates(spec, config, enabled) {
    const days = Number(spec.days || config.days);
    if (!enabled || spec.split)
        return [{ ...spec }];
    const preferred = [config.split, ...(PHASE_SPLIT_CANDIDATES[spec.phase] || ['full_body','upper_lower'])];
    const seen = new Set();
    return preferred.filter(split => split && !seen.has(split) && (seen.add(split), splitSupportsTrainingDays(split, days)))
        .slice(0, 6).map(split => ({ ...spec, split }));
}
// A strength-accumulation block should not discard productive regional work
// merely because its new aggregate dose targets are lower. This is a bounded
// *ranking* preference, not a hard volume floor: every candidate must still
// independently pass time, equipment, frequency and weekly recovery audits.
export function scoreRegionalCarryover(prior, current, musclePriorities, prescriptions) {
    const byMuscle = new Map(prescriptions.map(p => [p.muscle, p]));
    let earned = 0, possible = 0;
    let weakestFocusedQuality = 1;
    let weakestSupportingQuality = 1;
    const atRiskRegions = [];
    for (const region of PUBLIC_MEV_REGIONS) {
        const muscle = PUBLIC_REGION_MUSCLE[region];
        const priority = musclePriorities[muscle] ?? 'normal';
        if (priority === 'maintenance') continue;
        const before = Number(prior?.[region]) || 0;
        if (before < 2) continue; // no meaningful prior dose to preserve
        const focused = ['primary','specialization','high'].includes(priority);
        const prescription = byMuscle.get(muscle);
        // Width and thickness each receive half of the aggregate back target by
        // default. For *explicitly prioritized* back training, allow a modest
        // soft preference above that 50/50 split so a low-lat candidate cannot
        // score perfect carryover solely by meeting reduced strength targets.
        // This is ranking-only, still bounded by previous productive dose and
        // never a hard requirement to add sets beyond session/recovery limits.
        const target = strengthRegionalCarryoverTarget(region, before, prescription, priority);
        if (target <= 0) continue;
        const weight = priority === 'primary' ? 3 : priority === 'specialization' ? 2.6
            : priority === 'high' ? 1.9 : 1;
        const actual = Math.max(0, Number(current?.[region]) || 0);
        const regionalQuality = Math.min(1, actual / target);
        earned += weight * regionalQuality;
        possible += weight;
        // An average can hide a sharp drop in one explicitly prioritized
        // region (e.g. lats beneath otherwise adequate upper-back coverage).
        // A separate weakest-focus score nudges the optimizer toward a more
        // balanced audited option; its ceiling remains phase-target bounded.
        if (focused) weakestFocusedQuality = Math.min(weakestFocusedQuality, regionalQuality);
        // Averages can also hide a near-abandoned *ordinary* muscle. This is
        // softer than explicit focus, but it prevents a candidate that neglects
        // one supporting region from winning solely on well-covered regions.
        // Ignore trivial prior doses; all targets are bounded by strength goals.
        else if (before >= 4) weakestSupportingQuality = Math.min(weakestSupportingQuality, regionalQuality);
        if (actual + .05 < target) atRiskRegions.push(region);
    }
    const quality = possible ? earned / possible : 1;
    return { quality, percent: Math.round(quality * 100), atRiskRegions,
        weakestFocusedQuality, weakestFocusedPercent: Math.round(weakestFocusedQuality * 100),
        weakestSupportingQuality, weakestSupportingPercent: Math.round(weakestSupportingQuality * 100) };
}
// Rank strength-specific weekly practice by actual athlete priority. Previously
// four equally weighted lifts could mask a lost primary bench exposure behind
// optional overhead practice. Frequency remains a hard contract wherever the
// request explicitly supplies it; this metric only compares audited candidates.
export function scoreLiftPractice(frequencies, priorities = {}, requestedFrequency = {}, phase = 'strength_accumulation') {
    const defaultFrequency = phase === 'peak' || phase === 'mixed_accumulation' ? 1 : 2;
    const weights = { primary: 3, specialization: 2.6, high: 2, normal: .75 };
    let earned = 0, possible = 0, weakestPriority = 1;
    const shortfalls = [], targets = {};
    for (const [lift, priority] of Object.entries(priorities)) {
        const weight = weights[priority];
        if (!weight) continue;
        const target = requestedFrequency[lift] ?? defaultFrequency;
        const actual = Math.max(0, Number(frequencies[lift]) || 0);
        const quality = Math.min(1, actual / target);
        earned += weight * quality;
        possible += weight;
        targets[lift] = target;
        if (priority !== 'normal') weakestPriority = Math.min(weakestPriority, quality);
        if (actual < target) shortfalls.push(lift);
    }
    return { quality: possible ? earned / possible : 0,
        percent: Math.round((possible ? earned / possible : 0) * 100),
        weakestPriorityQuality: weakestPriority,
        weakestPriorityPercent: Math.round(weakestPriority * 100),
        shortfalls, targets };
}
function scoreMuscleTargetCoverage(ledger, prescriptions, priorities) {
    let received = 0, possible = 0;
    for (const p of prescriptions) {
        const priority = priorities[p.muscle];
        // One source for base-ranking and executable-week coverage.
        const weight = priority === 'primary' ? 3 : priority === 'specialization' ? 2.6
            : priority === 'high' ? 1.9 : priority === 'normal' ? 1 : .12;
        const target = Math.max(.25, Number(p.preferred) || 0);
        received += weight * Math.min(1, (ledger?.[p.muscle]?.fractionalSets || 0) / target);
        possible += weight;
    }
    return { quality: possible ? received / possible : 0,
        percent: Math.round(100 * (possible ? received / possible : 0)) };
}
function countSpecificLiftPractice(sessions, catalog) {
    return Object.fromEntries([...BLOCK_LIFTS].map(lift => [lift, sessions.filter(session =>
        session.exercises.some(ex => ['primary_strength','secondary_strength'].includes(ex.role)
            && (catalog.get(ex.exerciseId)?.liftSpecificity?.[lift] || 0) > .45)).length]));
}
// Long non-minimalist sessions with spare capacity are ranked against
// the same audited alternatives; this is a soft preference, not a quota.
// A late peak, a genuinely limited schedule or an intentional minimalist
// prescription may still have fewer exercises.
export { phaseSessionUnderfill, repairProductivePhaseCoverage } from './volume-repair.js';
function cycleProgramScore(program, request, phase, previous, startingSplit) {
    const normalized = normalizeRequest(request);
    const prescriptions = createMusclePrescriptions(normalized, phase);
    const coverage = scoreMuscleTargetCoverage(program.muscleLedger, prescriptions, normalized.goal.musclePriorities);
    const catalog = createExerciseMap(normalized.customExercises);
    const liftFrequencies = countSpecificLiftPractice(program.sessions, catalog);
    const focusStrength = ['strength_accumulation','intensification','peak','mixed_accumulation'].includes(phase);
    const liftPractice = scoreLiftPractice(liftFrequencies,
        normalized.goal.liftPriorities, normalized.goal.liftFrequency, phase);
    const sets = totalSets(program);
    const totalMinutes = program.sessions.reduce((n,session)=>n+session.estimatedMinutes,0);
    const capacity = program.sessions.reduce((n,session)=>n+session.maxMinutes,0) || 1;
    const usefulDensity = Math.min(1, totalMinutes / (capacity * .72));
    const continuity = startingSplit && program.split?.family === startingSplit ? 1 : 0;
    const carryover = previous?.phase === 'hypertrophy_accumulation' && phase === 'strength_accumulation'
        ? scoreRegionalCarryover(
            publicMevLedger(previous.sessions, catalog), publicMevLedger(program.sessions, catalog),
            normalized.goal.musclePriorities, prescriptions)
        : null;
    // Muscle and goal coverage dominate. Strength gets specific practice reward;
    // hypertrophy rewards adequate productive volume, not filling time indiscriminately.
    const underfilled=phaseSessionUnderfill(program.sessions,normalized,phase);
    const goalScore = 100 * coverage.quality
        + (focusStrength ? 22 * liftPractice.quality : 0)
        + (phase === 'hypertrophy_accumulation' ? 8 * usefulDensity : 3 * usefulDensity)
        + 2 * continuity
        - (carryover ? 15 * (1 - carryover.quality)
            + 12 * (1 - carryover.weakestFocusedQuality)
            + 5 * (1 - carryover.weakestSupportingQuality) : 0)
        - (focusStrength ? 7 * (1 - liftPractice.weakestPriorityQuality) : 0)
        - 6 * underfilled;
    return { score: Math.round(goalScore * 100) / 100, weeklySets: sets,
        muscleTargetCoverage: coverage.percent,
        liftFrequencies,
        liftPracticePercent: liftPractice.percent,
        weakestPriorityLiftPracticePercent: liftPractice.weakestPriorityPercent,
        liftPracticeShortfalls: liftPractice.shortfalls,
        liftPracticeTargets: liftPractice.targets,
        ...(carryover ? { regionalCarryoverPercent: carryover.percent,
            weakestFocusedRegionCoveragePercent: carryover.weakestFocusedPercent,
            weakestSupportingRegionCoveragePercent: carryover.weakestSupportingPercent,
            regionalRiskRegions: carryover.atRiskRegions } : {}) };
}
// The split scorer evaluates immutable engine-base sessions. The executable
// projection can then change during week simulation, regional dose repair and
// focus rebalancing. Keep both views, so a high base score is not presented as
// proof that every saved workout has that same coverage or practice frequency.
export function describeRealizedCycleQuality(program, legacyExercises = [], selected = null) {
    return describeRealizedQuality(program,legacyExercises,selected);
}

// Internal callers may reuse the exact immutable snapshots already audited
// in this transaction. Public callers always capture current saved cells.
function describeRealizedQuality(program,legacyExercises,selected,reviewedViews=null) {
    if (!program?.nextEngine?.program || !program.nextEngine.request) return null;
    const request = normalizeRequest(program.nextEngine.request);
    const phase = program.nextEngine.program.phase;
    const prescriptions = createMusclePrescriptions(request, phase);
    const catalog = createExerciseMap(request.customExercises);
    // M317: reuse the normalized request, exercise catalog and legacy lookup
    // across all weeks. A fresh snapshot otherwise rebuilt these each week.
    const snapshotContext = { request, exerciseMap: catalog,
        legacyMap: new Map(legacyExercises.map(ex => [ex.id, ex])) };
    const weeks = Math.max(1, Math.round(Number(program.config?.weeks ?? program.weeks) || 1));
    if(reviewedViews!==null&&reviewedViews.length!==weeks)
        throw new NextShellAdapterError('NEXT_CYCLE_REALIZED_WEEKS_MISSING','The audited candidate week count does not match the saved block.');
    const round = value => Math.round(value * 10) / 10;
    const rows = [];
    for (let week = 1; week <= weeks; week++) {
        const snapshot = reviewedViews===null
            ? captureShellVolumeSnapshot(program, week, legacyExercises, null, snapshotContext)
            : reviewedViews[week-1];
        if (!snapshot || snapshot.missing)
            throw new NextShellAdapterError('NEXT_CYCLE_REALIZED_WEEK_MISSING',
                `The saved cycle has incomplete executable prescriptions in week ${week}.`);
        const practice = countSpecificLiftPractice(snapshot.sessions, catalog);
        const missingPractice = ['strength_accumulation','intensification','peak','mixed_accumulation'].includes(phase)
            ? Object.entries(request.goal.liftFrequency ?? {}).filter(([lift,n]) => (practice[lift] ?? 0) < n) : [];
        if (missingPractice.length)
            throw new NextShellAdapterError('NEXT_CYCLE_REALIZED_LIFT_FREQUENCY',
                'Saved week ' + week + ' misses requested strength practice: ' + missingPractice.map(([lift,n])=>lift+' '+(practice[lift]??0)+'/'+n).join(', '));
        const liftQuality = scoreLiftPractice(practice, request.goal.liftPriorities,
            request.goal.liftFrequency, phase);
        const coverage = scoreMuscleTargetCoverage(snapshot.muscleLedger,
            prescriptions, request.goal.musclePriorities);
        rows.push({
            week,
            weeklySets: snapshot.sessions.reduce((sum, day) =>
                sum + day.exercises.reduce((n, ex) => n + ex.sets, 0), 0),
            muscleTargetCoveragePercent: coverage.percent,
            liftFrequencies: practice,
            liftPracticePercent: liftQuality.percent,
            weakestPriorityLiftPracticePercent: liftQuality.weakestPriorityPercent,
            regionalSets: Object.fromEntries(PUBLIC_MEV_REGIONS.map(region =>
                [region, round(Math.max(0, Number(snapshot.regions[region]) || 0))])),
            underfilledExerciseSlots:phaseSessionUnderfill(snapshot.sessions,request,phase),
            usefulTimePercent:Math.round(100*Math.min(1,snapshot.sessions.reduce((n,d)=>n+d.estimatedMinutes,0)/
                Math.max(1,snapshot.sessions.reduce((n,d)=>n+d.maxMinutes,0)*.72))),
            overCapacityDays: snapshot.sessions.filter(day =>
                day.estimatedMinutes > day.maxMinutes + .001).map(day => day.day)
        });
    }
    const base = selected ?? {};
    return {
        comparison: 'ranked_engine_base_to_saved_executable_weeks',
        basis: 'creation_or_adaptation_snapshot',
        rankedBase: {
            weeklySets: base.weeklySets ?? totalSets(program.nextEngine.program),
            muscleTargetCoveragePercent: base.muscleTargetCoverage
                ?? scoreMuscleTargetCoverage(program.nextEngine.program.muscleLedger,
                    prescriptions, request.goal.musclePriorities).percent,
            liftFrequencies: base.liftFrequencies
                ?? countSpecificLiftPractice(program.nextEngine.program.sessions, catalog),
            liftPracticePercent: base.liftPracticePercent
                ?? scoreLiftPractice(countSpecificLiftPractice(program.nextEngine.program.sessions, catalog),
                    request.goal.liftPriorities, request.goal.liftFrequency, phase).percent
        },
        weeks: rows,
        firstWeekSetDelta: rows[0].weeklySets
            - (base.weeklySets ?? totalSets(program.nextEngine.program)),
        firstWeekCoverageDelta: rows[0].muscleTargetCoveragePercent
            - (base.muscleTargetCoverage ?? scoreMuscleTargetCoverage(
                program.nextEngine.program.muscleLedger, prescriptions,
                request.goal.musclePriorities).percent)
    };
}
function attachRealizedCycleQuality(program, decision, legacyExercises) {
    if (!decision) return;
    const realized = describeRealizedCycleQuality(program, legacyExercises, decision);
    if (!realized) return;
    decision.realizedQuality = realized;
    if (program.nextEngine?.cycleTemplate)
        program.nextEngine.cycleTemplate.splitDecision = { ...decision };
}
// Read the exact executable projection at the boundary of two authored blocks.
// This is separate from the phase-adjusted regional target coverage score.
// A strength block may satisfy 100% of its new target while receiving fewer
// absolute working sets for a given region.
export function describeRegionalWorkingWeekChange(previousProgram, currentProgram, legacyExercises = []) {
    const previousWeeks = Math.max(1, Math.round(Number(previousProgram?.config?.weeks ?? previousProgram?.weeks) || 1));
    const before = captureShellVolumeSnapshot(previousProgram, previousWeeks, legacyExercises);
    const after = captureShellVolumeSnapshot(currentProgram, 1, legacyExercises);
    if (!before || !after || before.missing || after.missing) return null;
    const round = value => Math.round(value * 10) / 10;
    const percentChange = (oldValue, newValue) => oldValue > 0
        ? Math.round((newValue - oldValue) / oldValue * 100) : null;
    const total = view => view.sessions.reduce((n, day) =>
        n + day.exercises.reduce((sets, ex) => sets + ex.sets, 0), 0);
    const previousWeeklySets = total(before), currentWeeklySets = total(after);
    const regions = PUBLIC_MEV_REGIONS.map(region => {
        const previousSets = round(Math.max(0, Number(before.regions[region]) || 0));
        const currentSets = round(Math.max(0, Number(after.regions[region]) || 0));
        return { region, previousSets, currentSets, changeSets: round(currentSets - previousSets),
            percentChange: percentChange(previousSets, currentSets) };
    }).filter(region => region.previousSets > 0 || region.currentSets > 0);
    // The optimizer's coverage percentage is measured against new phase
    // targets. Keep a separate, executable-week signal when an *explicitly*
    // prioritized region loses over half its previous dose. This flags an
    // intentional strength tradeoff for review without adding unsafe sets.
    const priorities = currentProgram?.nextEngine?.request?.goal?.musclePriorities ?? {};
    const focusedVolumeReductions = regions.filter(({ region, previousSets, currentSets }) =>
        previousSets >= 4 && currentSets < previousSets * .5
        && ['high', 'specialization', 'primary'].includes(priorities[PUBLIC_REGION_MUSCLE[region]])).map(r => r.region);
    return { comparison: 'previous_final_week_to_next_first_week', previousWeek: previousWeeks,
        currentWeek: 1, previousWeeklySets, currentWeeklySets,
        weeklyPercentChange: percentChange(previousWeeklySets, currentWeeklySets), regions,
        focusedVolumeReductions };
}
function finalizeStrengthContinuity(previous, program, legacyExercises, priorSnapshot = null, diagnostics=null) {
    if (program?.nextEngine?.program?.phase !== 'strength_accumulation'
        || (!priorSnapshot && previous?.nextEngine?.program?.phase !== 'hypertrophy_accumulation')) return program;
    const before = priorSnapshot ?? captureShellVolumeSnapshot(previous,
        Math.max(1, Number(previous.config?.weeks ?? previous.weeks) || 1), legacyExercises);
    if (!before || before.missing) throw new NextShellAdapterError('NEXT_CYCLE_REALIZED_PRIOR_MISSING',
        'The preceding block has incomplete executable prescriptions.');
    const previousSets = before.sessions.reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0);
    const started=diagnostics?performance.now():0;
    const repaired = preserveStrengthWeekContinuity(previous, program, legacyExercises, before);
    if(diagnostics)diagnostics.weekContinuityMs=Math.round(performance.now()-started);
    const verifyStarted=diagnostics?performance.now():0;
    const actual = describeRealizedCycleQuality(repaired, legacyExercises);
    if(diagnostics)diagnostics.continuityReadbackMs=Math.round(performance.now()-verifyStarted);
    const cliff = findStrengthVolumeCliff(previousSets, actual.weeks, normalizeRequest(repaired.nextEngine.request));
    if (cliff) {
        const request=normalizeRequest(repaired.nextEngine.request);
        const view=captureShellVolumeSnapshot(repaired,cliff.week,legacyExercises);
        const targets=createMusclePrescriptions(request,'strength_accumulation');
        const dose=Object.fromEntries(targets.map(p=>[p.muscle,{previous:before.muscleLedger?.[p.muscle]??null,
            actual:view?.muscleLedger?.[p.muscle]??null,preferred:p.preferred,directPreferred:p.directPreferred,upper:p.upper}]));
        throw new NextShellAdapterError('NEXT_CYCLE_REALIZED_VOLUME_CLIFF',
            `Finalized strength week ${cliff.week} would fall from ${previousSets} to ${cliff.weeklySets} weekly sets.`,
            {previousSets,floor:strengthEntryMinimumSets(previousSets,request),week:cliff.week,weeklySets:actual.weeks.map(w=>w.weeklySets),
                dose,regions:shellVolumeTargets(repaired,request).map(t=>({region:t.region,prior:before.regions[t.region],actual:view?.regions[t.region],mev:t.mev,mav:t.mav,mrv:t.mrv})),days:view?.sessions.map(day=>({intent:day.intent,minutes:day.estimatedMinutes,maxMinutes:day.maxMinutes,
                    rows:day.exercises.map(e=>({id:e.exerciseId,sets:e.sets,role:e.role,cap:e.workingSetCap??null}))}))??[]});
    }
    return repaired;
}
// The finalizer owns executable volume realization for all ordinary cycle
// paths. A locked roster and an issued predecessor are explicit inputs, not
// reasons to duplicate or change the repair sequence.
function finalizeCycleBlockVolume(program, legacyExercises, canReviewRoster, previous = null, priorSnapshot = null, diagnostics=null) {
    let started=diagnostics?performance.now():0;
    const mark=name=>{if(diagnostics){const end=performance.now();diagnostics[name]=Math.round(end-started);started=end;}};
    let current = canReviewRoster
        ? finalizeFreshGeneratedProgram(program, legacyExercises, diagnostics)
        : finalizeGeneratedShellVolume(program, legacyExercises);
    mark('freshFinalizeMs');
    if (previous) current = rebalanceFocusedStrengthEntry(previous, current, legacyExercises, priorSnapshot);
    mark('focusedRebalanceMs');
    if (previous || priorSnapshot) current = finalizeStrengthContinuity(previous, current, legacyExercises, priorSnapshot,diagnostics);
    mark('strengthContinuityMs');
    return current;
}
function attachWorkingWeekTransition(previousProgram, currentProgram, decision, legacyExercises) {
    if (previousProgram?.nextEngine?.program?.phase !== 'hypertrophy_accumulation'
        || currentProgram?.nextEngine?.program?.phase !== 'strength_accumulation'
        || !decision) return;
    const actual = describeRegionalWorkingWeekChange(previousProgram, currentProgram, legacyExercises);
    if (!actual) return;
    decision.workingWeekVolumeChange = actual;
    if (currentProgram.nextEngine?.cycleTemplate)
        currentProgram.nextEngine.cycleTemplate.splitDecision = { ...decision };
}
// M316: choose a strength transition by the *saved* executable weeks rather
// than trusting only engine-base ledgers. Shortlist at most two audited candidates;
// use throwaway IDs and never consume the app's makeId sequence or mutate history.
// Reuse the same shell materializer, capacity/dose reconciliation, and focused
// region repair that the winner will undergo in the actual program.
// M321: a finalist is only as strong as its weakest executable work week.
// Phase progressions can change reps, sets and frequency between the endpoints.
// Consume M315's already-projected week data; no additional generation or
// session simulation is necessary.
export function summarizeStrengthWorkWeeks(weeks) {
    if (!Array.isArray(weeks) || !weeks.length)
        throw new NextShellAdapterError('NEXT_CYCLE_REALIZED_WEEKS_MISSING',
            'The strength candidate has no executable work weeks to compare.');
    const worst = key => weeks.reduce((chosen, week) =>
        week[key] < chosen[key] ? week : chosen);
    const coverage = worst('muscleTargetCoveragePercent');
    const practice = worst('liftPracticePercent');
    const priority = worst('weakestPriorityLiftPracticePercent');
    return {
        executableCoverage: coverage.muscleTargetCoveragePercent,
        executableCoverageWeek: coverage.week,
        executableLiftPractice: practice.liftPracticePercent,
        executableLiftPracticeWeek: practice.week,
        executableWeakestPriorityLift: priority.weakestPriorityLiftPracticePercent,
        executableWeakestPriorityLiftWeek: priority.week,
        executableLiftFrequencies: Object.fromEntries([...BLOCK_LIFTS].map(lift =>
            [lift, Math.min(...weeks.map(week => week.liftFrequencies[lift] ?? 0))]))
    };
}
// Preserve the same transition safety floor throughout strength accumulation,
// not only at entry. This does not apply to deliberate peak/recovery tapers.
export function findStrengthVolumeCliff(previousSets, weeks, request = null) {
    const floor = strengthEntryMinimumSets(previousSets, request);
    return floor>0 && Array.isArray(weeks)
        ? weeks.find(week => week.weeklySets < floor) ?? null
        : null;
}
export function scoreRealizedStrengthFinalist(candidate, previousShell, config, legacyExercises = [], priorSnapshot = null, baseRequest = candidate.request) {
    const { next, request, spec, quality } = candidate;
    const cfg = legacyBlockConfig(blockConfigForSpec(config, spec),
        next.phase, spec.weeks, 'Candidate strength block');
    const shell = nextProgramToShellProgram(next, cfg, legacyExercises, () => 'm316-evaluation-only');
    // Evaluate with the same original athlete intent and volume realization
    // as the saved winner, rather than treating relaxed capacity as intent.
    attachBlockContext(shell, next, request, baseRequest, { phase: next.phase, weeks: spec.weeks, label: spec.label });
    const finished = finalizeCycleBlockVolume(shell, legacyExercises, candidate.rosterReviewed === true, previousShell, priorSnapshot);
    if(candidate.rosterReviewed===true)assertRebuildableCycleWeeks(finished,legacyExercises);
    return scoreFinalizedStrengthCandidate(finished, previousShell, config, legacyExercises, priorSnapshot, quality);
}

// Score exactly the executable candidate that is eligible for persistence.
// Forecast review and fresh cycle selection must not invent separate scoring
// formulas or materialize a second, potentially different set prescription.
function scoreFinalizedStrengthCandidate(finished, previousShell, config, legacyExercises, priorSnapshot, quality, reviewedViews=null) {
    const {program:next, request} = finished.nextEngine;
    const realized = describeRealizedQuality(finished, legacyExercises, quality, reviewedViews);
    if (!realized?.weeks?.length || realized.weeks.some(w => w.overCapacityDays.length))
        throw new NextShellAdapterError('NEXT_CYCLE_REALIZED_CAPACITY',
            'The candidate has an incomplete or over-capacity executable week.');
    const first = realized.weeks[0], last = realized.weeks[realized.weeks.length - 1];
    const worst = summarizeStrengthWorkWeeks(realized.weeks);
    // Score the finalized work weeks directly; do not carry the pre-repair base score into the winner.
    const preceding = priorSnapshot ?? captureShellVolumeSnapshot(previousShell,
        Math.max(1, Number(previousShell.config?.weeks ?? previousShell.weeks) || 1), legacyExercises);
    if (!preceding || preceding.missing)
        throw new NextShellAdapterError('NEXT_CYCLE_REALIZED_PRIOR_MISSING',
            'The preceding cycle has incomplete executable training history.');
    const previousSets = preceding.sessions.reduce((sum, day) =>
        sum + day.exercises.reduce((n, ex) => n + ex.sets, 0), 0);
    // M322: an apparent safe entry week is not sufficient when subsequent
    // strength weeks silently halve executable work. Apply the same continuity
    // floor to every saved work week; recovery/peak phases are not scored here.
    const normalized = normalizeRequest(request);
    const cliff = findStrengthVolumeCliff(previousSets, realized.weeks, normalized);
    if (cliff)
        throw new NextShellAdapterError('NEXT_CYCLE_REALIZED_VOLUME_CLIFF',
            `Finalized strength week ${cliff.week} would fall from ${previousSets} to ${cliff.weeklySets} weekly sets.`);
    const prescriptions=createMusclePrescriptions(normalized,next.phase);
    const carryovers = realized.weeks.map(week=>({week:week.week,...scoreRegionalCarryover(preceding.regions, week.regionalSets,
        normalized.goal.musclePriorities, prescriptions)}));
    const carryover = carryovers.reduce((a,b)=>b.percent<a.percent?b:a);
    const weakestFocused = Math.min(...carryovers.map(c=>c.weakestFocusedPercent));
    const weakestSupporting = Math.min(...carryovers.map(c=>c.weakestSupportingPercent));
    const worstUnderfill=Math.max(...realized.weeks.map(w=>w.underfilledExerciseSlots??0));
    // The existing regional floor can saturate for two materially different
    // programs. Also compare useful retained dose above that floor, bounded by
    // real predecessor work and the phase ceiling. This is a ranking signal,
    // never a required set target. Recovery-limited and minimalist athletes
    // must not be pressured toward the ordinary high-volume preference.
    const preserveProductiveDose=normalized.preferences.volumeApproach!=='minimalist'&&
        (normalized.preferences.responseCapacityScale??1)>=.9;
    const continuityTargets=Object.fromEntries(PUBLIC_MEV_REGIONS.map(region=>{
        const muscle=PUBLIC_REGION_MUSCLE[region],p=prescriptions.find(t=>t.muscle===muscle);
        const before=preceding.regions[region]??0;
        const focused=['high','specialization','primary'].includes(p?.priority);
        const maxUseful=(p?.upper??0)*(muscle==='back'?.5:1);
        const limited=!preserveProductiveDose||(normalized.preferences.athleteResponse?.muscles?.[muscle]?.doseScale??1)<1;
        return [region,limited||p?.priority==='maintenance'||before<4?0:Math.min(before*(focused?.75:.65),maxUseful)];
    }));
    const productiveRetention=realized.weeks.map(w=>{
        const scores=Object.entries(continuityTargets).filter(([,t])=>t>0).map(([region,t])=>{
            const priority=normalized.goal.musclePriorities[PUBLIC_REGION_MUSCLE[region]]??'normal';
            const weight=({primary:3,specialization:2.6,high:1.9,normal:1})[priority]??1;
            return [Math.min(1,(w.regionalSets[region]??0)/t),weight];
        });
        return {week:w.week,quality:scores.length?scores.reduce((n,[value,weight])=>n+value*weight,0)/scores.reduce((n,[,weight])=>n+weight,0):1};
    });
    const weakestRetention=productiveRetention.reduce((a,b)=>b.quality<a.quality?b:a);
    // Coverage and specific lift practice remain the primary objective.
    // A sparse but productive session should not lose six points per
    // missing optional exercise. Use a secondary setup/variety signal and
    // measured regional continuity instead. No base-score deltas.
    const actualScore=worst.executableCoverage+.22*worst.executableLiftPractice+.07*(worst.executableWeakestPriorityLift-100)
        +.03*Math.min(...realized.weeks.map(w=>w.usefulTimePercent))+(next.split.family===config.split?2:0)
        -15*(1-carryover.percent/100)-12*(1-weakestFocused/100)-5*(1-weakestSupporting/100)
        -.5*worstUnderfill+20*weakestRetention.quality;
    const finalScore=Math.round(actualScore*100)/100;
    return { score: finalScore, baseScore: quality.score,
        ...worst, executableCarryover: carryover.percent, executableCarryoverWeek: carryover.week,
        executableProductiveRetention:Math.round(weakestRetention.quality*1000)/10,
        executableProductiveRetentionWeek:weakestRetention.week,
        executableUnderfilledSlots:worstUnderfill,
        firstWeekSets: first.weeklySets, lastWeekSets: last.weeklySets };
}
// The reference is the best initial lawful candidate when it survived
// realization. Optional improvements cannot sacrifice its prioritized lift
// exposures. Stable ordering resolves exact score ties.
export function selectRealizedStrengthCandidate(evaluated, reference, priorityLifts) {
    if (!evaluated.length) return null;
    const eligible = reference ? evaluated.filter(item => priorityLifts.every(lift =>
        item.realized.executableLiftFrequencies[lift] >= reference.realized.executableLiftFrequencies[lift])) : evaluated;
    let best = eligible[0];
    for (const item of eligible.slice(1))
        if (item.realized.score > best.realized.score + .0001) best = item;
    return best;
}
function chooseOptimizedCycleBlock(spec, config, enabled, buildCandidate, realizedContext = null) {
    const candidates = cycleSplitCandidates(spec, config, enabled);
    let winner = null, firstError = null, passing = 0;
    const ranked = [];
    for (const candidateSpec of candidates) {
        try {
            // A fixed topology may still have more than one lawful roster.
            // Treat each generated alternative as a candidate under the same
            // selection authority, without widening the permitted split.
            const outputs = [buildCandidate(candidateSpec)].flat();
            for(const output of outputs){
                if (output.next?.audit?.result !== 'pass') continue;
                passing++;
                const score = cycleProgramScore(output.next, output.request, spec.phase, output.previous, config.split);
                const value = { ...output, spec: candidateSpec, quality: score };
                ranked.push(value);
                if (!winner || value.quality.score > winner.quality.score + .0001)
                    winner = value;
            }
        } catch (error) {
            firstError ||= error;
        }
    }
    if (!winner)
        throw firstError || new NextShellAdapterError('NEXT_CYCLE_SPLIT_SEARCH_REJECTED',
            'No safe weekly structure was found for this block. Try more time, fewer lift exposures or another split.');
    const automatic = enabled && !spec.split;
    let realizedSelection = null;
    if ((automatic || ranked.length>1) && spec.phase === 'strength_accumulation'
        && (realizedContext?.previousVolumeSnapshot || realizedContext?.previousShell?.nextEngine?.program?.phase === 'hypertrophy_accumulation')) {
        // Stable tie ordering follows the original candidate order. Bounded to
        // two finalists to avoid multiplying already-expensive phase generation.
        const finalists = ranked.map((candidate, index) => ({ candidate, index }))
            .sort((a, b) => b.candidate.quality.score - a.candidate.quality.score || a.index - b.index)
            .slice(0, automatic ? 2 : ranked.length);
        const baseWinner = winner;
        const evaluated = [];
        let firstFinalError = null;
        const rejectedFinalists=[];
        // The predecessor is immutable throughout this candidate search.
        // Capture the actual exit once and give every finalist the same evidence.
        const preceding=realizedContext.previousVolumeSnapshot??captureShellVolumeSnapshot(realizedContext.previousShell,
            Math.max(1,Number(realizedContext.previousShell.config?.weeks??realizedContext.previousShell.weeks)||1),realizedContext.legacyExercises);
        for (const { candidate } of finalists) {
            try {
                // Materialize the same roster the actual winner will save.
                // Previously post-selection repair could alter the winning
                // score, weakest week, sets and exercise distribution.
                const reviewedNext=reviewRebuildableCycleBlock(candidate.next,candidate.request,
                    candidate.previous??realizedContext.previousShell?.nextEngine?.program,spec.weeks,preceding,!candidate.explicitRosterAlternatives);
                if(reviewedNext.audit.result!=='pass')continue;
                const reviewedCandidate={...candidate,next:reviewedNext,rosterReviewed:true};
                const realized = scoreRealizedStrengthFinalist(reviewedCandidate,
                    realizedContext.previousShell, config, realizedContext.legacyExercises, preceding, realizedContext.baseRequest);
                evaluated.push({ candidate, reviewedCandidate, realized });
            } catch (error) {
                firstFinalError ||= error;
                rejectedFinalists.push({split:candidate.next.split.family,baseSets:totalSets(candidate.next),
                    code:error.code??error.name,message:error.message,detail:error.recovery??null});
            }
        }
        if (!evaluated.length) {
            if(firstFinalError instanceof NextShellAdapterError)firstFinalError.recovery={
                ...(firstFinalError.recovery??{}),rejectedFinalists};
            throw firstFinalError || new NextShellAdapterError('NEXT_CYCLE_REALIZED_SEARCH_REJECTED',
                'No finalist produced a safe executable strength week.',{rejectedFinalists});
        }
        // Do not buy a small dose gain by undoing the original audited winner's
        // high-priority strength practice. Compare the *actual* first/final
        // executable weeks, not engine-base exposure labels. If the base winner
        // itself could not be materialized, safely choose a passing finalist.
        const baseRealized = evaluated.find(item => item.candidate === baseWinner);
        const priorityLifts = Object.entries(normalizeRequest(baseWinner.request).goal.liftPriorities)
            .filter(([, priority]) => ['primary','specialization','high'].includes(priority))
            .map(([lift]) => lift);
        const best = selectRealizedStrengthCandidate(evaluated, baseRealized, priorityLifts);
        // Selection above deliberately uses the original ranked score and
        // the audited executable finalist. Report base metrics for the actual
        // reviewed roster, not the now-obsolete pre-repair candidate.
        winner = {...best.reviewedCandidate, quality:cycleProgramScore(best.reviewedCandidate.next,
            best.reviewedCandidate.request,spec.phase,best.reviewedCandidate.previous??realizedContext.previousShell?.nextEngine?.program,config.split)};
        realizedSelection = { mode: 'finalized_strength_top_two',
            evaluatedFinalists: finalists.length, selectedFromBaseWinner: best.candidate === baseWinner,
            protectedPriorityLiftFrequencies: priorityLifts,
            ...best.realized };
    }
    winner.decision = {
        mode: automatic ? 'goal_optimized' : 'fixed',
        selectedSplit: winner.next.split.family,
        candidateCount: candidates.length,
        passingCandidates: passing,
        ...winner.quality,
        ...(realizedSelection ? { realizedSelection } : {}),
        reason: automatic
            ? realizedSelection
                ? `Compared ${candidates.length} compatible weekly structures for ${phaseLabel(spec.phase).toLowerCase()}, retained ${passing} audited plans, then compared ${realizedSelection.evaluatedFinalists} finalists using the weakest executable work week. Prioritized strength-lift practice, muscle coverage, regional continuity, training time and the applicable strength-entry weekly set-volume floor were protected.`
                : `Compared ${candidates.length} compatible weekly structures for ${phaseLabel(spec.phase).toLowerCase()}, retained ${passing} audited plans, and ranked their initial muscle coverage, relevant lift practice and training capacity. Planned prescriptions can still change at the block transition.`
            : 'Kept the selected weekly structure and verified it against the training constraints.'
    };
    return winner;
}
function legacyBlockConfig(base, phase, weeks, name) {
    return { ...base, name, goal: phaseGoal(phase), weeks, deload: false, percentScheme: null, cyclePeriodization: true, endless: false };
}
function stateForPhase(goal, days, phase) {
    return startPhase(createInitialCycleState(goal, days), phase, goal, days);
}
function attachBlockContext(legacy, next, request, baseRequest, ctx) {
    legacy.engineSource = 'pursuit-next';
    legacy.engineSourceVersion = next.engineVersion;
    legacy.nextEngine = {
        ...legacy.nextEngine,
        request: clone(request), baseRequest: clone(baseRequest), program: clone(next),
        cycleState: clone(stateForPhase(baseRequest.goal.type, next.sessions.length, next.phase)), historySchemaVersion: 1,
        cycleTemplate: clone(ctx)
    };
    legacy.blockLabel = ctx.label;
    const limits=request.goal?.lockedRosterPracticeLimits??[];
    legacy.blockNote = [ctx.note, ...limits.map(x=>`${x.lift.replaceAll('_',' ')}: ${x.lockedRoster} weekly exposure(s) with your locked exercise roster; ${x.recommended} recommended. Enable exercise adaptation to add practice.`)].filter(Boolean).join(' ');
    legacy.cycleIndex = ctx.blockIndex;
    return legacy;
}
export function nextCycleTemplatesForShell() {
    return cycleTemplates().map(t => ({
        id: t.id, name: t.name, goal: t.goal === 'mixed' ? 'both' : t.goal,
        tag: t.id === 'powerbuilding' ? 'Size → strength → peak' : t.id === 'strength_peak' ? 'Accumulate → intensify → realize' : t.id === 'foundation' ? 'Learn → grow → strengthen' : 'Two muscle-building waves',
        blurb: t.id === 'powerbuilding' ? 'Build muscle, convert it to strength, then express it with phase-specific sets, reps and effort targets.' :
            t.id === 'strength_peak' ? 'Build a strength base, intensify, then realize it with lower-volume high-specificity work.' :
                t.id === 'foundation' ? 'Build technique and tolerance first, then muscle, then a mixed strength block.' :
                    'Run two hypertrophy waves with the second block informed by actual performance in the first.',
        blocks: t.blocks.map(b => ({ label: b.label, weeks: b.weeks, phase: b.phase, note: `${phaseLabel(b.phase)} · ${b.weeks} weeks` }))
    }));
}
/* B893: Custom cycles are real, independently realized phase blocks, not a renamed preset.
   Keep the permitted phase keys narrow, ordered and validated before ANY generation or state write. */
export const CUSTOM_CYCLE_PHASES = Object.freeze([
    { phase: 'hypertrophy_accumulation', label: 'Hypertrophy' },
    { phase: 'strength_accumulation', label: 'Strength' },
    { phase: 'mixed_accumulation', label: 'Powerbuilding' },
    { phase: 'intensification', label: 'Intensification' },
    { phase: 'peak', label: 'Peak' },
    { phase: 'foundation', label: 'Foundation' }
]);
export function customCycleSpecs(blocks, { minBlocks = 2, maxBlocks = 8, maxWeeks = 104 } = {}) {
    if (!Array.isArray(blocks) || blocks.length < minBlocks || blocks.length > maxBlocks)
        throw new NextShellAdapterError('NEXT_CYCLE_CUSTOM_BLOCK_COUNT', `Choose between ${minBlocks} and ${maxBlocks} cycle blocks.`);
    const valid = new Set(CUSTOM_CYCLE_PHASES.map(x => x.phase));
    const planned = blocks.map((block, i) => {
        const phase = typeof block?.phase === 'string' ? block.phase : '';
        const weeks = Number(block?.weeks);
        if (!valid.has(phase))
            throw new NextShellAdapterError('NEXT_CYCLE_CUSTOM_PHASE_INVALID', `Block ${i + 1} has an unsupported training phase.`);
        if (!Number.isSafeInteger(weeks) || weeks < 1 || weeks > 24)
            throw new NextShellAdapterError('NEXT_CYCLE_CUSTOM_WEEKS_INVALID', `Block ${i + 1} must run 1–24 whole weeks.`);
        const phaseName = CUSTOM_CYCLE_PHASES.find(x => x.phase === phase).label;
        const label = typeof block?.label === 'string' && block.label.trim() ? block.label.trim().slice(0, 40) : phaseName;
        const split = block?.split == null || block.split === '' ? undefined : block.split;
        if (split !== undefined && !SUPPORTED_SPLIT_FAMILIES.includes(split))
            throw new NextShellAdapterError('NEXT_CYCLE_CUSTOM_SPLIT_INVALID', `Block ${i + 1} has an unsupported weekly split.`);
        const days = block?.days == null || block.days === '' ? undefined : Number(block.days);
        if (days !== undefined && (!Number.isInteger(days) || days < 2 || days > 6))
            throw new NextShellAdapterError('NEXT_CYCLE_CUSTOM_DAYS_INVALID', `Block ${i + 1} must use 2–6 training days.`);
        const priorityLift = block?.priorityLift || undefined;
        if (priorityLift !== undefined && !BLOCK_LIFTS.has(priorityLift))
            throw new NextShellAdapterError('NEXT_CYCLE_CUSTOM_LIFT_INVALID', `Block ${i + 1} has an unsupported priority lift.`);
        const frequency = priorityLift ? Number(block.frequency) : undefined;
        if (priorityLift && (!Number.isInteger(frequency) || frequency < 1 || frequency > 3 || (days && frequency > days)))
            throw new NextShellAdapterError('NEXT_CYCLE_CUSTOM_FREQUENCY_INVALID', `Block ${i + 1} needs 1–3 lift exposures, no more than its training days.`);
        return { phase, weeks, label, ...(split ? { split } : {}), ...(days ? { days } : {}),
            ...(priorityLift ? { priorityLift, frequency } : {}) };
    });
    if (planned.reduce((sum, block) => sum + block.weeks, 0) > maxWeeks)
        throw new NextShellAdapterError('NEXT_CYCLE_CUSTOM_LENGTH_INVALID', `These blocks must total at most ${maxWeeks} weeks; the whole cycle can run at most 104 weeks.`);
    return planned;
}
export function customFutureCycleSpecs(blocks, currentWeeks) {
    if (!Number.isSafeInteger(currentWeeks) || currentWeeks < 1 || currentWeeks >= 104)
        throw new NextShellAdapterError('NEXT_CYCLE_CUSTOM_LENGTH_INVALID', 'The existing block needs a valid fixed duration within the 104-week cycle limit.');
    return customCycleSpecs(blocks, { minBlocks: 1, maxBlocks: 7, maxWeeks: 104 - currentWeeks });
}
// Repeat the authored plan, not the previews (which may include inserted recovery blocks).
// Keep this projection shared by the UI and worker inputs so custom phases and both
// independent adaptation choices survive completion and serialized saves.
export function repeatCycleOptions(cycle) {
    const snapshot = cycle?.nextEngineCycle;
    if (!snapshot?.baseConfig)
        throw new NextShellAdapterError('NEXT_CYCLE_REQUEST_MISSING', 'This cycle is missing the settings needed to repeat it.');
    return {
        templateId: cycle.templateId,
        ...(cycle.templateId === 'custom' ? { blocks: clone(snapshot.plannedBlocks) } : {}),
        config: { ...clone(snapshot.baseConfig), name: cycle.name },
        adaptBetweenBlocks: !!(snapshot.adaptBetweenBlocks ?? cycle.adaptExercises),
        adaptTrainingSplit: !!(snapshot.adaptTrainingSplit ?? cycle.adaptTrainingSplit)
    };
}
// A running round has immutable authored settings. Edits are explicit, next-round
// preferences, never mutations of issued programs, previews or historical records.
export function autoCoachNextRoundSettings(cycle) {
    const snap = cycle?.nextEngineCycle;
    if (snap?.autoCoach?.version !== 1 || !snap.baseConfig)
        throw new NextShellAdapterError('NEXT_AUTO_COACH_SETTINGS','This is not an Auto Coach cycle.');
    const cfg = snap.baseConfig;
    return clone(snap.pendingPreferences ?? {
        goal:cfg.goal, days:Number(cfg.days), split:snap.autoCoach.splitPreference ?? cfg.split, session:cfg.session,
        focus:cfg.focus ?? (cfg.focusList ?? []).reduce((out,k)=>({...out,[k]:(out[k]??0)+1}),{}), reduce:cfg.reduce ?? [], strengthPreferences:cfg.strengthPreferences ?? null,
        ...(cfg.pressingPreference ? {pressingPreference:cfg.pressingPreference} : {}),
        adaptTrainingSplit:!!snap.adaptTrainingSplit
    });
}
function autoCoachEditedRequest(cycle, input, legacyExercises) {
    const snap=cycle.nextEngineCycle;
    const invalid=message=>{throw new NextShellAdapterError('NEXT_AUTO_COACH_SETTINGS',message);};
    if (!input || typeof input!=='object' || Array.isArray(input)) invalid('Choose valid next-round settings.');
    const {goal,days,split,session,focus,reduce,strengthPreferences,adaptTrainingSplit}=input;
    if (!['hypertrophy','strength','both'].includes(goal) || !Number.isInteger(days) || days<2 || days>6
        || (split!=='auto' && (!SUPPORTED_SPLIT_FAMILIES.includes(split) || !splitSupportsTrainingDays(split,days)))
        || !['s20','s40','s60','s90','s120','s120p'].includes(session) || typeof adaptTrainingSplit!=='boolean')
        invalid('Choose a compatible goal, weekly split, training frequency and session length.');
    if (!focus || typeof focus!=='object' || Array.isArray(focus) || Object.entries(focus).some(([k,v])=>!muscleId(k)||!Number.isInteger(v)||v<0||v>2)
        || Object.values(focus).reduce((a,b)=>a+b,0)>5 || !Array.isArray(reduce) || reduce.some(k=>!muscleId(k)))
        invalid('Use at most five valid muscle focus points.');
    const strengths=goal==='hypertrophy'?null:strengthPreferences ?? null;
    if (strengths!==null && (typeof strengths!=='object'||Array.isArray(strengths)||!Object.values(strengths).some(row=>row?.priority && row.priority!=='excluded')))
        invalid('Select at least one strength target or let Auto Coach choose.');
    const pressing = Object.hasOwn(input,'pressingPreference') ? input.pressingPreference : snap.baseConfig.pressingPreference;
    if (pressing!=null && !['barbell_ohp','inc-bb-bench','barbell_bench'].includes(pressing)) invalid('Choose a valid pressing preference.');
    const settings=clone({goal,days,split,session,focus,reduce:[...new Set(reduce)].filter(k=>!focus[k]),strengthPreferences:strengths,adaptTrainingSplit,
        ...(pressing!=null || Object.hasOwn(input,'pressingPreference') ? {pressingPreference:pressing??null} : {})});
    const config={...snap.baseConfig,...settings,focusList:Object.entries(settings.focus).flatMap(([k,v])=>Array(v).fill(k)),cycleAdaptSplit:adaptTrainingSplit};
    delete config.adaptTrainingSplit;
    if(!strengths) delete config.strengthPreferences;
    // Automatic topology is a next-round choice, not a valid concrete
    // engine split. Use the same feasible entry seed as fresh Auto Coach;
    // the existing optimizer resolves it before any block is committed.
    const generated=shellConfigToNextRequest(split==='auto'?{...config,split:'full_body'}:config,[],legacyExercises,snap.baseRequest.seed);
    // Reuse the saved physical equipment and all previous avoidance restrictions.
    // Only fields owned by the preference editor change; no load recalibration.
    const previousPreferences=snap.baseRequest.preferences??{};
    const preferences={...previousPreferences,...generated.preferences};
    if(!generated.preferences.preferredStrengthVariants) delete preferences.preferredStrengthVariants;
    if(!generated.preferences.preferredPressingExercise){delete preferences.preferredPressingExercise;delete preferences.pressingAvoidedExercises;}
    const oldPolicyAvoided=new Set(previousPreferences.pressingAvoidedExercises??[]);
    const preservedAvoided=(previousPreferences.avoidedExercises??[]).filter(id=>!oldPolicyAvoided.has(id));
    preferences.avoidedExercises=[...new Set([...preservedAvoided,...(generated.preferences.avoidedExercises??[])])];
    if(preferences.pressingAvoidedExercises) preferences.pressingAvoidedExercises=preferences.pressingAvoidedExercises.filter(id=>!preservedAvoided.includes(id));
    preferences.preferredExercises=[...new Set([...(previousPreferences.preferredExercises??[]).filter(id=>id!==previousPreferences.preferredPressingExercise),...(generated.preferences.preferredExercises??[])])];
    const request={...snap.baseRequest,goal:generated.goal,schedule:generated.schedule,preferences};
    normalizeRequest(request);
    return {settings,config,request};
}
// Read-only migration adapter: the exact existing next-round authority
// owns normalization, equipment, exclusions and queued preference intent.
// The incumbent uses baseRequest unchanged when no edit is queued.
// Expose that exact authority without synthesizing a pending edit.
export function reviewAutoCoachUnchangedRequest(cycle) {
    const snap=cycle?.nextEngineCycle;
    if(snap?.autoCoach?.version!==1||cycle.done||cycle.onComplete!=='loop'||
        snap.pendingPreferences!==undefined||!snap.baseRequest||!snap.baseConfig)
        throw new NextShellAdapterError('NEXT_AUTO_COACH_SETTINGS','An unchanged active round is required.');
    return clone({settings:autoCoachNextRoundSettings(cycle),request:normalizeRequest(snap.baseRequest)});
}
export function reviewAutoCoachQueuedRequest(cycle,legacyExercises) {
    if(cycle?.nextEngineCycle?.autoCoach?.version!==1||cycle.done||cycle.onComplete!=='loop'||
        cycle.nextEngineCycle.pendingPreferences===undefined)
        throw new NextShellAdapterError('NEXT_AUTO_COACH_SETTINGS','An active reviewed queued edit is required.');
    const reviewed=autoCoachEditedRequest(cycle,cycle.nextEngineCycle.pendingPreferences,legacyExercises);
    return clone({...reviewed,request:normalizeRequest(reviewed.request)});
}
export function queueAutoCoachNextRoundSettings(cycle,input,legacyExercises) {
    if(cycle?.nextEngineCycle?.autoCoach?.version!==1 || cycle.done || cycle.onComplete!=='loop')
        throw new NextShellAdapterError('NEXT_AUTO_COACH_SETTINGS','Only a running Auto Coach round can be edited.');
    const snap=cycle.nextEngineCycle;
    // null clears the explicitly queued edit; preserve the original baseline.
    if(input===null) {const {pendingPreferences,...rest}=snap;return {...cycle,nextEngineCycle:rest};}
    const {settings}=autoCoachEditedRequest(cycle,input,legacyExercises);
    return {...cycle,nextEngineCycle:{...snap,pendingPreferences:settings}};
}
// Auto Coach is a mode of the existing cycle engine, not an alternate
// generator. Each round keeps a finite preview and archives its completed
// predecessor. Only the requested goal and training age select the plan.
function autoCoachPlan(config, round) {
    if (!['hypertrophy','strength','both'].includes(config?.goal))
        throw new NextShellAdapterError('NEXT_AUTO_COACH_GOAL', 'Choose a training goal before starting Auto Coach.');
    const novice = ['none','beginner'].includes(config.experience);
    if (config.goal === 'hypertrophy') return { templateId:'hypertrophy_spec' };
    if (config.goal === 'strength') return novice ? { templateId:'custom', blocks:[
        {phase:'strength_accumulation',weeks:4,label:'Strength Base'},
        {phase:'strength_accumulation',weeks:4,label:'Strength Progress'}
    ] } : { templateId:'strength_peak' };
    if (novice) return { templateId:'custom', blocks:[
        {phase:round===1?'foundation':'hypertrophy_accumulation',weeks:4},
        {phase:'mixed_accumulation',weeks:4}
    ] };
    return { templateId:'powerbuilding' };
}
// A one-set accessory in the base plan can become two sets in a later
// executable week. Sequence fresh or explicitly rebuildable cycle blocks before assigning shell
// slot identities, then audit the actual saved weeks after all dose repairs.
function reviewRebuildableCycleBlock(program, request, previous=null, weeks=1, snapshot=null, compareRetarget=true) {
    const normalized = normalizeRequest(request);
    program=repairProductivePhaseCoverage(program,normalized,weeks,previous,snapshot);
    // Optimize already demonstrated that a complete, compatible predecessor
    // skeleton can outperform a freshly contracted forecast. Consider that
    // same retargeted candidate for any rebuildable cycle transition, retaining
    // the measured generator's exact strength rows and explicit avoidances.
    if(compareRetarget&&previous&&phaseSessionUnderfill(program.sessions,normalized,program.phase)>0&&
        ['mixed_accumulation','hypertrophy_accumulation','strength_accumulation','intensification','peak'].includes(previous.phase)){
        const priorSessions=snapshot?.sessions??previous.sessions;
        const targets=createMusclePrescriptions(normalized,program.phase);
        const dose=rows=>rows.reduce((n,d)=>n+d.exercises.reduce((m,e)=>m+e.sets,0),0);
        const preservesDose=candidate=>targets.every(t=>
            Math.min(candidate.muscleLedger[t.muscle].fractionalSets,t.preferred)+.001>=Math.min(program.muscleLedger[t.muscle].fractionalSets,t.preferred)&&
            Math.min(candidate.muscleLedger[t.muscle].directSets,t.directPreferred)+.001>=Math.min(program.muscleLedger[t.muscle].directSets,t.directPreferred));
        // Optimize's existing predecessor-coverage authority can restore a
        // useful, established accessory without replacing measured lift work.
        // Accept only a genuine coverage improvement within the peak budget.
        if(program.phase==='peak'&&snapshot&&!snapshot.missing&&['strength_accumulation','intensification'].includes(previous.phase)){
            const restored=repairAuthoredStrengthCoverage(program,normalized,{phase:program.phase,weeks},previous,snapshot,[],true);
            if(restored.audit.result==='pass'&&preservesDose(restored)&&
                dose(restored.sessions)<=Math.max(dose(priorSessions),dose(program.sessions))&&
                phaseSessionUnderfill(restored.sessions,normalized,program.phase)<phaseSessionUnderfill(program.sessions,normalized,program.phase))
                program=restored;
        }
        const alternative=retargetMatchedPhase(program,previous,priorSessions,normalized,program.phase,weeks);
        if(alternative){
            const context=createEngineContext(normalized);
            const isStrength=e=>['primary_strength','secondary_strength','strength_support'].includes(e.role);
            const sessions=alternative.sessions.map((day,i)=>{
                const generated=program.sessions[i],anchors=generated.exercises.filter(isStrength);
                const anchorIds=new Set(anchors.map(e=>e.exerciseId));
                const accessories=day.exercises.filter(e=>!isStrength(e)&&!anchorIds.has(e.exerciseId));
                // Keep the measured generator's prescriptions for shared
                // accessories where possible, rather than replacing their
                // history-conditioned method selection with a static method.
                const rows=accessories.map(e=>{
                    const original=generated.exercises.find(g=>g.exerciseId===e.exerciseId&&g.role===e.role);
                    return original?{...e,progression:original.progression,progressionStyle:original.progressionStyle,progressionSelection:original.progressionSelection}:e;
                });
                return finalizePlannedSession({...generated,exercises:[...anchors,...rows]},normalized);
            });
            const events=createTrainingSetEvents(sessions,normalized.customExercises);
            const candidate={...program,sessions,events,muscleLedger:deriveMuscleLedger(events)};
            candidate.audit=auditProgram(candidate,normalized);
            const dose=rows=>rows.reduce((n,d)=>n+d.exercises.reduce((m,e)=>m+e.sets,0),0);
            const multi=rows=>rows.reduce((n,d)=>n+d.exercises.filter(e=>!isStrength(e)&&e.sets>=2).length,0);
            const recovery=assessWeeklyRecovery(program.sessions,normalized);
            if(sessions.every(d=>d.exercises.every(e=>context.exerciseMap.has(e.exerciseId)&&!context.isAvoided(e.exerciseId)&&context.equipmentEligible(context.exerciseMap.get(e.exerciseId),d.day)))&&
                candidate.audit.result==='pass'&&preservesDose(candidate)&&phaseSessionUnderfill(sessions,normalized,program.phase)<phaseSessionUnderfill(program.sessions,normalized,program.phase)&&
                multi(sessions)>=multi(program.sessions)&&
                (program.phase!=='peak'||dose(sessions)<=Math.max(dose(priorSessions),dose(program.sessions)))&&
                assessWeeklyRecovery(sessions,normalized).hardCollisions<=recovery.hardCollisions)
                program=candidate;
        }
    }
    const map = createExerciseMap(normalized.customExercises);
    const sessions = program.sessions.map(s => sequenceSessionExercises(s, map));
    const events = createTrainingSetEvents(sessions, normalized.customExercises);
    const next = {...program,sessions,events,muscleLedger:deriveMuscleLedger(events)};
    next.audit = auditProgram(next,normalized);
    return next;
}
function assertRebuildableCycleWeeks(program, legacyExercises) {
    const request=normalizeRequest(program.nextEngine.request);
    for(let week=1;week<=program.config.weeks;week++) {
        const view=captureShellVolumeSnapshot(program,week,legacyExercises);
        if(!view||view.missing)throw new NextShellAdapterError('NEXT_GENERATED_WEEK_MISSING','Cycle has incomplete saved work-week prescriptions.');
        const audit=auditProgram({...program.nextEngine.program,sessions:view.sessions,events:view.events,muscleLedger:view.muscleLedger},request);
        if(audit.result!=='pass')throw new NextShellAdapterError('NEXT_GENERATED_WEEK_REJECTED',`Cycle week ${week} cannot meet the selected training requirements.`,{week,findings:audit.findings});
    }
    return program;
}
function buildAutoCoachCycle(options, continuation = null) {
    const round = continuation ? continuation.cycle.nextEngineCycle.autoCoach.round + 1 : 1;
    const plan = autoCoachPlan(options.config, round);
    const config = {...options.config};
    const days = Number(config.days);
    if (!Number.isInteger(days) || days<2 || days>6)
        throw new NextShellAdapterError('NEXT_AUTO_COACH_DAYS','Auto Coach needs 2–6 weekly training days.');
    const selectEntrySplit = !config.split || config.split==='auto';
    if (selectEntrySplit) config.split='full_body'; // existing bounded topology optimizer ranks compatible candidates
    if (!splitSupportsTrainingDays(config.split,days))
        throw new NextShellAdapterError('NEXT_CYCLE_SPLIT_DAYS_INCOMPATIBLE','The selected split cannot be scheduled on those days.');
    const built = generateCycleCore({...options,...plan,config,adaptBetweenBlocks:true,
        adaptTrainingSplit:options.adaptTrainingSplit===true,selectEntrySplit,autoCoachMode:true},continuation);
    built.cycle.onComplete='loop';
    // The realized split remains concrete in baseConfig and every issued
    // block. Preserve the athlete's entry-split preference separately so
    // another round can optimize again without changing a live schedule.
    built.cycle.nextEngineCycle.autoCoach={version:1,round,goal:config.goal,splitPreference:selectEntrySplit?'auto':config.split};
    if(continuation) built.cycle.continuedFrom=continuation.cycle.id;
    return built;
}
export function generateNextCycleForShell(options) {
    return options.templateId==='auto_coach' ? buildAutoCoachCycle(options) : generateCycleCore(options);
}
// Shared authored-entry capacity authority for future-only generation and
// conversion of a freshly audited custom restart. The same coverage refusal
// applies; no change to time, split permission or required lift practice.
// Match equal day intents by their ordinal rather than weekday position.
// A ULPPL -> PPLUL rotation must not hide a collapsed Push or Pull day.
function matchingForecastDay(sessions,targets,index){
    const intent=targets[index]?.intent;
    const ordinal=targets.slice(0,index).filter(s=>s.intent===intent).length;
    return sessions.filter(s=>s.intent===intent)[ordinal];
}
// Preserve the established roster on ordinary longer sessions. The old
// half-roster boundary explicitly allowed 5–6 exercises to collapse to
// three. This is a source-relative review threshold, not a universal
// movement quota; short, minimalist and unmatched days retain the old
// guard, and the full muscle/time/recovery audit still owns feasibility.
export function forecastStrengthCoverageDeficit(snapshot,sessions,request){
    const count=s=>new Set((s?.exercises??[]).filter(e=>e.sets>0).map(e=>e.exerciseId)).size;
    return sessions.reduce((n,s,i)=>{
        const old=count(matchingForecastDay(snapshot.sessions,sessions,i));
        const longer=s.maxMinutes>=60&&request?.preferences?.volumeApproach!=='minimalist';
        const floor=old>=5?Math.max(Math.ceil(old/2),longer?4:0):0;
        return n+Math.max(0,floor-count(s));
    },Math.max(0,Math.ceil(snapshot.sessions.reduce((n,s)=>n+count(s),0)/2)-sessions.reduce((n,s)=>n+count(s),0)));
}
export function forecastPeakCoverageDeficit(snapshot,sessions,request){
    if(request?.preferences?.volumeApproach==='minimalist')return 0;
    const count=s=>new Set((s?.exercises??[]).filter(e=>e.sets>0).map(e=>e.exerciseId)).size;
    return sessions.reduce((n,s,i)=>{
        const old=count(matchingForecastDay(snapshot.sessions,sessions,i));
        return n+(s.maxMinutes>=60&&old>=5?Math.max(0,4-count(s)):0);
    },0);
}
function repairAuthoredStrengthCoverage(program,request,spec,prior,sourceSnapshot,sourceDays,strictForecast=false,authoredRequest=request){
    const peak=spec.phase==='peak';
    const normalized=normalizeRequest(request),context=createEngineContext(normalized);
    const policy={...phasePolicyFor(spec.phase),blockWeeks:spec.weeks,requestedProgressionStyle:normalized.preferences.progressionStyle};
    const deficit=p=>{
        if(peak)return forecastPeakCoverageDeficit(sourceSnapshot,p.sessions,normalized);
        if(strictForecast)return forecastStrengthCoverageDeficit(sourceSnapshot,p.sessions,normalized);
        const count=s=>new Set(s.exercises.filter(e=>e.sets>0).map(e=>e.exerciseId)).size;
        const weekly=Math.max(0,Math.ceil(sourceSnapshot.sessions.reduce((n,s)=>n+count(s),0)/2)-p.sessions.reduce((n,s)=>n+count(s),0));
        const days=p.sessions.reduce((n,s,i)=>{
            const before=matchingForecastDay(sourceSnapshot.sessions,p.sessions,i);
            return n+(before?.intent===s.intent&&count(before)>=6?Math.max(0,Math.ceil(count(before)/2)-count(s)):0);
        },0);
        return weekly+days;
    };
    const covered=p=>peak?deficit(p)===0:!reviewConvertedStrengthExerciseCoverage(sourceSnapshot,p,sourceDays)&&
        !unexplainedStrengthExerciseCollapse(prior,p,spec,request)&&(!strictForecast||forecastStrengthCoverageDeficit(sourceSnapshot,p.sessions,normalized)===0);
    // A passed minimum-coverage audit can still leave an experienced lifter's
    // longer strength day short of established low-fatigue accessory work.
    const preferredCoverage = s => {
        if (peak || normalized.preferences.volumeApproach === 'minimalist' ||
            (normalized.preferences.responseCapacityScale ?? 1) < .9) return 0;
        return s.sessions.reduce((total, day, index) => {
            const previous = matchingForecastDay(sourceSnapshot.sessions, s.sessions, index);
            const limit = normalized.schedule.days.find(row => row.day === day.day);
            if (!previous || !limit || requestedSoftMinimumForDay(normalized,authoredRequest,day.day) < 60) return total;
            // A capacity fallback must not become a new exercise-coverage preference.
            // Restore the authored soft hint only with the same hard time limit.
            const authored=authoredRequest.schedule?.days?.find(row=>row.day===day.day);
            const originalTarget=authored?.maxMinutes===limit.maxMinutes ? authored.targetExercises??0 : 0;
            const target = Math.min(previous.exercises.length, Math.max(limit.targetExercises??0,originalTarget));
            return total + Math.max(0, target - day.exercises.length);
        }, 0);
    };
    const scoreDeficit = p => deficit(p) * 100 + preferredCoverage(p);
    let current=program;
    for(let step=0;step<current.sessions.length*2;step++){
        if (covered(current) && !preferredCoverage(current)) break;
        const baseDeficit=scoreDeficit(current),recovery=assessWeeklyRecovery(current.sessions,normalized);
        let best=null;
        for(const [i,session] of current.sessions.entries()){
            // All roster repair paths must use the reviewed executable exit,
            // not the engine-base exercise list that may predate retention edits.
            const previous=matchingForecastDay(sourceSnapshot.sessions,current.sessions,i);
            if(!previous)continue;
            for(const old of previous.exercises){
                const def=context.exerciseMap.get(old.exerciseId);
                if(!def||def.flags.barbell||def.fatigue.systemic>2||def.fatigue.axial>1||
                    !context.equipmentEligible(def,session.day)||context.isAvoided(def.id)||session.exercises.some(e=>e.exerciseId===def.id)||
                    !['hypertrophy_compound','hypertrophy_isolation'].includes(old.role)||
                    avoidableExerciseOverlap(def,old.role,session.exercises.map(e=>({def:context.exerciseMap.get(e.exerciseId),role:e.role})).filter(e=>e.def)))continue;
                const addition=makePlanned(def,old.role,covered(current) ? Math.max(2,Math.min(3,old.sets)) : 2,policy,normalized.athlete.experience);
                // Try a small useful dose with spare time; alternatively
                // redistribute two sets from existing non-strength work.
                const donors=[null,...session.exercises.filter(e=>['hypertrophy_compound','hypertrophy_isolation'].includes(e.role)&&e.sets>=3&&!e.advancedTechnique&&!e.supersetGroup)];
                for(const donor of donors){
                    const rows=session.exercises.map(e=>e===donor?{...e,sets:e.sets-2}:e);
                    const updated=finalizePlannedSession({...session,exercises:[...rows,addition]},normalized);
                    if(updated.estimatedMinutes>session.maxMinutes)continue;
                    const sessions=current.sessions.map((s,j)=>i===j?updated:s);
                    const events=createTrainingSetEvents(sessions,normalized.customExercises);
                    const next={...current,sessions,events,muscleLedger:deriveMuscleLedger(events)};
                    const loss=scoreDeficit(next);
                    if(loss>=baseDeficit)continue;
                    const score=loss*10000+Math.max(0,updated.estimatedMinutes-session.estimatedMinutes)+(donor?5:0);
                    if(best&&score>=best.score)continue;
                    next.audit=auditProgram(next,normalized);
                    if(next.audit.result==='pass'&&assessWeeklyRecovery(sessions,normalized).hardCollisions<=recovery.hardCollisions)best={next,score};
                }
            }
        }
        if(!best)break;
        current=best.next;
    }
    return current;
}

// A review threshold, not a prescribed number of sets. The final staged
// program must still pass all phase-specific muscle, time and lift audits.
// A longer peak must not become an entire premature final-week taper.
export function assertForecastPredecessorContinuity(previous,forecast,legacyExercises=[]){
    return reviewForecastExecutableWeeks(previous,forecast,legacyExercises)?.volumes;
}

// Read and validate each executable week once. Generation and protected
// staging use the same evidence; no second pass can reinterpret the dose.
function reviewForecastExecutableWeeks(previous,forecast,legacyExercises,priorSnapshot=null){
    const phase=forecast?.nextEngine?.program?.phase;
    const priorPhase=previous?.nextEngine?.program?.phase;
    if(!['strength_accumulation','intensification','peak'].includes(phase))return;
    if(!previous||previous.cycleId!==forecast.cycleId||previous.cycleIndex!==forecast.cycleIndex-1)
        throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','The staged forecast predecessor identity is unverified.');
    const prior=priorSnapshot??captureShellVolumeSnapshot(previous,Math.max(1,Number(previous.config?.weeks??previous.weeks)||1),legacyExercises);
    const request=normalizeRequest(forecast.nextEngine.request);
    const projectionContext={request,exerciseMap:createExerciseMap(request.customExercises),
        legacyMap:new Map(legacyExercises.map(ex=>[ex.id,ex]))};
    const evaluateAudit=createProgramAuditor(request,phase);
    const weeks=Number(forecast.config?.weeks??forecast.weeks);
    if(!prior||prior.missing||!Number.isSafeInteger(weeks)||weeks<1)
        throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','The preceding work week cannot be verified.');
    const count=sessions=>sessions.reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0);
    const priorSets=count(prior.sessions), volumes=[], views=[];
    for(let week=1;week<=weeks;week++){
        const view=captureShellVolumeSnapshot(forecast,week,legacyExercises,null,projectionContext);
        if(!view||view.missing||view.sessions.some(s=>s.estimatedMinutes>s.maxMinutes)||
            evaluateAudit({...forecast.nextEngine.program,sessions:view.sessions,events:view.events,muscleLedger:view.muscleLedger},{skipRecoveryRealization:true}).result!=='pass')
            throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','The staged '+phaseLabel(phase)+' week '+week+' cannot pass the executable training audit.');
        views.push(view);
        volumes.push(count(view.sessions));
        if(phase==='peak'&&['strength_accumulation','intensification'].includes(priorPhase)&&forecastPeakCoverageDeficit(prior,view.sessions,request)>0)
            throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','The staged peak week '+week+' loses useful exercise coverage on an established longer session.');
        if(phase==='strength_accumulation'&&priorPhase==='hypertrophy_accumulation'&&
            request.preferences.volumeApproach!=='minimalist'&&
            (volumes.at(-1)<strengthEntryMinimumSets(priorSets,request)||forecastStrengthCoverageDeficit(prior,view.sessions,request)>0))
            throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','The staged strength week '+week+' loses too much preceding productive dose or exercise coverage.');
    }
    if(phase==='peak'&&['strength_accumulation','intensification'].includes(priorPhase)&&weeks>=2&&
        request.preferences.volumeApproach!=='minimalist'&&priorSets>=40&&
        request.schedule.days.every(d=>d.maxMinutes>=60)){
        if(volumes[0]<Math.ceil(priorSets*.4))
            throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','Peak week 1 is already excessively tapered relative to the preceding strength block.');
        // Integer rounding can hold adjacent weeks level, but a multi-week
        // taper needs a lower final dose than its own opening week.
        const workIncreases=volumes[0]>priorSets||volumes.some((sets,i)=>i>0&&sets>volumes[i-1]);
        if(workIncreases||volumes.at(-1)>=volumes[0])
            throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','The peak does not reduce working sets from the preceding strength block through its final week.');
    }
    return {volumes,views,prior,request};
}

// Forecast optimization uses the saved phase request and the actual reviewed
// preceding block. It is not a measured activation and creates no receipt.
// Restore only the soft complexity hint from the authored time band: an
// earlier capacity fallback must not compound on every optimization.
// Shared source-relative retargeting candidate; use target calendar identities,
// never predecessor weekday positions. No invented performance evidence.
function retargetMatchedPhase(targetProgram,prior,priorSessions,request,phase,weeks){
    const targetSessions=targetProgram.sessions;
    const matched=targetSessions.map((day,index)=>matchingForecastDay(priorSessions,targetSessions,index));
    if(targetSessions.length!==request.schedule.days.length||!matched.every(Boolean))return null;
    try{
        const sessions=targetSessions.map((day,index)=>({
            ...day,exercises:matched[index].exercises.map(ex=>{
                const {shellKey,shellId,shellSlot,...planned}=ex;
                // The last executable strength week already trimmed accessories.
                // Preserve a trained pair when constructing a multi-week peak
                // so the weekly taper is applied just once to that pair.
                const baseline = prior.sessions.find(s=>s.id===matched[index].id)?.exercises
                    .find(e=>e.exerciseId===planned.exerciseId && e.role===planned.role);
                if (phase==='peak' && weeks>1 && planned.sets===1 && baseline?.sets>=2 &&
                    ['hypertrophy_compound','hypertrophy_isolation'].includes(planned.role))
                    return {...planned,sets:2};
                return planned;
            }),estimatedMinutes:matched[index].estimatedMinutes
        }));
        const events=createTrainingSetEvents(sessions,request.customExercises);
        const exit={...targetProgram,phase:prior.phase,engineVersion:ENGINE_VERSION,
            sessions,events,muscleLedger:deriveMuscleLedger(events),rationale:[...prior.rationale]};
        const retargeted=retargetStatic(exit,request,phase,weeks,phase==='peak'&&weeks>=2);
        if(retargeted.audit.result==='pass')return retargeted;
    }catch(error){if(!(error instanceof NextShellAdapterError))throw error;}
    return null;
}
// A forecast peak inherits the predecessor roster so useful movements are kept.
// The taper must then come from SETS, not exercises: cap peak week 1 below the
// last executable predecessor week, trimming accessory sets one at a time
// (never below one set, never a strength lift) and re-auditing every trim.
// Without this the retained roster lands at or above the predecessor and the
// continuity review refuses the whole cycle group.
export const FORECAST_PEAK_ENTRY_FRACTION=.85;
function trimForecastPeakSets(program,request,excess){
    const normalized=normalizeRequest(request);
    const evaluate=sessions=>{
        const events=createTrainingSetEvents(sessions,normalized.customExercises);
        const muscleLedger=deriveMuscleLedger(events);
        const {audit:_audit,...rest}={...program,sessions,events,muscleLedger};void _audit;
        return {...rest,audit:auditProgram(rest,normalized)};
    };
    let current=program,removed=0;
    while(removed<excess){
        const options=[];
        current.sessions.forEach((session,si)=>session.exercises.forEach((ex,ei)=>{
            if(ex.sets>1&&!['primary_strength','secondary_strength'].includes(ex.role))
                options.push({si,ei,sets:ex.sets,iso:ex.role==='hypertrophy_isolation'?1:0,minutes:session.estimatedMinutes??0});
        }));
        options.sort((a,b)=>b.sets-a.sets||b.iso-a.iso||b.minutes-a.minutes||a.si-b.si||a.ei-b.ei);
        let next=null;
        for(const o of options){
            const sessions=current.sessions.map((session,si)=>{
                if(si!==o.si)return session;
                const exercises=session.exercises.map((ex,ei)=>ei===o.ei?{...ex,sets:ex.sets-1}:ex);
                return {...session,exercises,estimatedMinutes:estimateSessionMinutes(exercises)};
            });
            const candidate=evaluate(sessions);
            if(candidate.audit.result==='pass'){next=candidate;break;}
        }
        if(!next)break;
        current=next;removed++;
    }
    return current;
}
// Consolidate only generated surplus roster entries in a future peak.
// Do not remove any exercise in the saved forecast's executable roster:
// it may be a manual target, a custom movement, or a retention choice.
// Preserve the established strength rows and check the projected work
// weeks, not just the base allocation, before accepting a consolidation.
function consolidateForecastPeakPairs(program,candidate,source,snapshot,request,weeks,cap,legacyExercises,buildCandidate){
    const normalized=normalizeRequest(request);
    if(weeks<2||normalized.preferences.volumeApproach==='minimalist'||
        (normalized.preferences.responseCapacityScale??1)<.9)return {program,candidate};
    const context=createEngineContext(normalized), prescriptions=createMusclePrescriptions(normalized,'peak');
    const protectedRows=new Set();
    const rowKey=(day,id)=>JSON.stringify([day,id]);
    for(let w=1;w<=weeks;w++){
        const saved=captureShellVolumeSnapshot(source,w,legacyExercises);
        if(!saved||saved.missing)return {program,candidate};
        for(const s of saved.sessions)for(const e of s.exercises)protectedRows.add(rowKey(s.day,e.exerciseId));
    }
    const views=p=>Array.from({length:weeks},(_,i)=>captureShellVolumeSnapshot(p,i+1,legacyExercises));
    const total=v=>v.sessions.reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0);
    const roster=v=>v.sessions.reduce((n,s)=>n+s.exercises.length,0);
    const single=v=>v.sessions.reduce((n,s)=>n+s.exercises.filter(e=>e.sets===1&&['hypertrophy_isolation','hypertrophy_compound'].includes(e.role)).length,0);
    const anchors=v=>JSON.stringify(v.sessions.map(s=>[s.day,s.exercises.filter(e=>['primary_strength','secondary_strength','strength_support'].includes(e.role)).map(e=>[e.exerciseId,e.role,e.sets,e.prescription,e.progressionStyle])]));
    const ordinary=e=>['hypertrophy_isolation','hypertrophy_compound'].includes(e.role)&&!e.advancedTechnique&&!e.supersetGroup;
    const signature=d=>JSON.stringify(Object.entries(d.muscles).sort(([a],[b])=>a.localeCompare(b)).map(([m,v])=>[m,v.credit]));
    const saved=views(source);
    let before=views(candidate);
    if([...before,...saved].some(v=>!v||v.missing))return {program,candidate};
    const originalSingle=before.reduce((n,v)=>n+single(v),0);
    for(let round=0;round<3;round++){
        const slots=program.sessions.flatMap((s,si)=>s.exercises.map((e,ei)=>({s,si,e,ei,def:context.exerciseMap.get(e.exerciseId)})))
            .filter(x=>x.def&&ordinary(x.e)&&!x.def.flags.barbell&&x.def.fatigue.systemic<=2&&x.def.fatigue.axial<=1);
        const singleWeeks=x=>before.filter(v=>v.sessions.find(s=>s.day===x.s.day)?.exercises.some(e=>e.exerciseId===x.e.exerciseId&&e.sets===1)).length;
        const sources=slots.filter(x=>singleWeeks(x)>0&&!protectedRows.has(rowKey(x.s.day,x.e.exerciseId))&&x.s.exercises.length>4)
            .sort((a,b)=>singleWeeks(b)-singleWeeks(a)||a.e.sets-b.e.sets||a.si-b.si||a.ei-b.ei);
        let accepted=null, attempts=0;
        outer:for(const a of sources){
            const dests=slots.filter(b=>a!==b&&a.e.role===b.e.role&&
                a.def.flags.compound===b.def.flags.compound&&signature(a.def)===signature(b.def)&&
                a.e.sets+b.e.sets<=Math.min(5,b.e.workingSetCap??5))
                .sort((x,y)=>singleWeeks(y)-singleWeeks(x)||Number(y.si===a.si)-Number(x.si===a.si));
            for(const b of dests){
                if(++attempts>12)break outer;
                const sessions=program.sessions.map((s,i)=>{
                    if(i!==a.si&&i!==b.si)return s;
                    const exercises=s.exercises.flatMap((e,j)=>i===a.si&&j===a.ei?[]:
                        [i===b.si&&j===b.ei?{...e,sets:e.sets+a.e.sets}:e]);
                    return {...s,exercises,estimatedMinutes:estimateSessionMinutes(exercises)};
                });
                if(sessions.some(s=>s.estimatedMinutes>s.maxMinutes))continue;
                const events=createTrainingSetEvents(sessions,normalized.customExercises);
                const next={...program,sessions,events,muscleLedger:deriveMuscleLedger(events)};
                next.audit=auditProgram(next,normalized);
                if(next.audit.result!=='pass')continue;
                let built;
                try{built=buildCandidate(next)}catch(error){if(!(error instanceof NextShellAdapterError))throw error;continue;}
                const after=views(built);
                if(after.some(v=>!v||v.missing)||total(after[0])>cap||
                    after.reduce((n,v)=>n+single(v),0)>=before.reduce((n,v)=>n+single(v),0))continue;
                if(after.some((v,i)=>single(v)>single(before[i])||roster(v)<roster(saved[i])||
                    total(v)>total(before[i])||(i>0&&total(v)>total(after[i-1]))||
                    anchors(v)!==anchors(before[i])||
                    v.sessions.some(s=>s.estimatedMinutes>s.maxMinutes)||
                    forecastPeakCoverageDeficit(snapshot,v.sessions,normalized)>0||
                    prescriptions.some(p=>{
                        const old=before[i].muscleLedger[p.muscle],now=v.muscleLedger[p.muscle];
                        const focused=['primary','specialization','high'].includes(p.priority);
                        return now.fractionalSets+.001<Math.min(old.fractionalSets,focused?p.preferred:p.minimum)||
                            now.directSets+.001<Math.min(old.directSets,focused?p.directPreferred:p.directMinimum);
                    })||
                    auditProgram({...next,sessions:v.sessions,events:v.events,muscleLedger:v.muscleLedger},normalized).result!=='pass'||
                    assessWeeklyRecovery(v.sessions,normalized).hardCollisions>assessWeeklyRecovery(before[i].sessions,normalized).hardCollisions))continue;
                accepted={next,built,after};break outer;
            }
        }
        if(!accepted)break;
        program=accepted.next;candidate=accepted.built;before=accepted.after;
    }
    const finalSingle=before.reduce((n,v)=>n+single(v),0);
    if(finalSingle<originalSingle)candidate={...candidate,nextEngine:{...candidate.nextEngine,
        peakAccessoryConsolidation:{before:originalSingle,after:finalSingle}}};
    return {program,candidate};
}
// A taper should remove a redundant setup before fragmenting productive
// work. Use the existing week-local roster identity format; never change
// the base roster, earlier weeks, explicit recovery or issued work.
// This initial authority accepts only independent, unissued forecasts.
export function consolidateExecutablePeakAccessories(candidate,source,predecessor,legacyExercises=[],retainedExerciseKeys=[]){
    const request=normalizeRequest(candidate.nextEngine.request);
    const weeks=Number(candidate.config.weeks??candidate.weeks);
    if(candidate.nextEngine.program.phase!=='peak'||weeks<2||source.nextEngine?.cycleTemplate?.preview!==true||
        source.config?.deload||candidate.config?.deload||candidate.config?.percentScheme||
        candidate.config?.progression==='manual'||request.preferences.volumeApproach==='minimalist'||
        (request.preferences.responseCapacityScale??1)<.9||hasExplicitWeekRoster(source))return candidate;
    const context=createEngineContext(request),prescriptions=createMusclePrescriptions(request,'peak');
    const targets=shellVolumeTargets(candidate,request);
    const projectionContext={request,exerciseMap:context.exerciseMap,legacyMap:new Map(legacyExercises.map(e=>[e.id,e]))};
    const evaluateAudit=createProgramAuditor(request,'peak');
    const custom=new Set(request.customExercises.map(e=>e.id));
    const retained=new Set([...(source.optimizedCopyOf?.retainedExerciseKeys??[]),...retainedExerciseKeys]);
    const positional=['pairs','rounds','slotBias','autoBias','weekOff','progStyle'];
    const hasPositional=(p,id)=>positional.some(field=>Object.keys(p[field]??{}).some(key=>key===id||key.startsWith(id+':')));
    const ordinary=e=>['hypertrophy_isolation','hypertrophy_compound'].includes(e.role)&&!e.advancedTechnique;
    const count=v=>v.sessions.reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0);
    const singles=v=>v.sessions.reduce((n,s)=>n+s.exercises.filter(e=>ordinary(e)&&e.sets===1).length,0);
    const snapshot=(p,w)=>captureShellVolumeSnapshot(p,w,legacyExercises,null,p===source?null:projectionContext);
    const anchors=v=>JSON.stringify(v.sessions.map(s=>[s.day,s.exercises.filter(e=>['primary_strength','secondary_strength','strength_support'].includes(e.role)).map(e=>[e.exerciseId,e.role,e.sets,e.prescription,e.progressionStyle])]));
    const equivalent=(a,b)=>Object.keys({...a.muscles,...b.muscles}).every(m=>(a.muscles[m]?.credit??0)===(b.muscles[m]?.credit??0));
    const primary=d=>Object.entries(d.muscles).filter(([,v])=>v.credit>=1).map(([m])=>m);
    const focused=new Set(prescriptions.filter(p=>['primary','specialization','high'].includes(p.priority)).map(p=>p.muscle));
    let current=candidate;
    const changes=[],redistributions=[],surplusConsolidations=[];
    for(let week=2;week<=weeks;week++){
        let before=snapshot(current,week);
        const old=snapshot(source,week);
        if(!before||before.missing||!old||old.missing)continue;
        const safeDay=s=>{
            const day=current.days.find(d=>d.id===s.shellDayId);
            const previous=old.sessions.find(d=>d.day===s.day);
            if(!day||!previous)return false;
            const allEngine=(p,d,w)=>d.exercises.every(e=>{
                const cell=getNextShellCell(p,p.days.find(x=>x.id===d.shellDayId),e.shellSlot,w);
                return !!cell&&!cell.missing&&Object.values(cell.ownership??{}).every(owner=>owner!=='user');
            });
            return allEngine(current,s,week)&&allEngine(source,previous,week);
        };
        const mergeAccessories=(surplusOnly=false)=>{for(let pass=0;pass<(surplusOnly?1:6);pass++){
            const rows=before.sessions.filter(s=>s.maxMinutes>=60&&safeDay(s)).flatMap(s=>s.exercises.map(e=>({s,e,def:context.exerciseMap.get(e.exerciseId)})))
                .filter(x=>x.def&&ordinary(x.e)&&!custom.has(x.e.exerciseId)&&!x.def.flags.barbell&&x.def.fatigue.systemic<=2&&x.def.fatigue.axial<=1);
            const isFocusedSingle=x=>x.e.sets===1&&primary(x.def).some(m=>focused.has(m));
            const fragmented=singles(before)>=4;
            // Final-week surplus consolidation follows all dose-neutral repair.
            // Only a newly introduced isolation setup can be retired in favor
            // of its established exact-credit movement above the phase preference.
            const surplusEligible=surplusOnly&&week===weeks&&surplusConsolidations.length===0;
            const isNewSurplus=x=>surplusEligible&&x.e.sets===2&&x.e.role==='hypertrophy_isolation'&&
                primary(x.def).some(m=>focused.has(m))&&
                !old.sessions.some(d=>d.exercises.some(e=>e.exerciseId===x.e.exerciseId))&&
                !source.days.some(d=>d.exercises?.includes(x.e.shellId));
            if(!fragmented&&!rows.some(isFocusedSingle)&&!rows.some(isNewSurplus))break;
            const removable=rows.filter(x=>{
                const prior=old.sessions.find(s=>s.day===x.s.day),day=current.days.find(d=>d.id===x.s.shellDayId);
                const priorRow=prior.exercises.find(e=>e.exerciseId===x.e.exerciseId);
                // Unpaired removals can keep shared slots if they shift no
                // pair. A paired removal needs an explicit week layout.
                const shiftsSuperset=x.s.exercises.some(row=>row.supersetGroup&&row.shellSlot>=x.e.shellSlot);
                return (!shiftsSuperset||x.e.supersetGroup)&&!priorRow?.supersetGroup&&
                    !hasPositional(current,day.id)&&!hasPositional(source,prior.shellDayId)&&
                    (x.e.sets===1||isNewSurplus(x))&&x.s.exercises.length>Math.max(4,Math.ceil(prior.exercises.length/2))&&
                    x.e.shellSlot>(day.primaryIndex??0)&&(!priorRow||!retained.has(JSON.stringify([prior.shellDayId,priorRow.shellId])));
            });
            const pairs=[];
            for(const a of removable)for(const b of rows){
                if(a===b||a.e.role!==b.e.role||b.e.sets>=Math.min(3,b.e.workingSetCap??3)||a.def.flags.compound!==b.def.flags.compound)continue;
                const exact=equivalent(a.def,b.def);
                const surplus=isNewSurplus(a)&&a.s===b.s&&b.e.sets===2&&exact&&
                    a.def.movementFamily===b.def.movementFamily&&
                    old.sessions.some(d=>d.shellDayId===b.s.shellDayId&&d.exercises.some(e=>e.exerciseId===b.e.exerciseId));
                if((surplusOnly&&!surplus)||(!surplusOnly&&a.e.sets!==1))continue;
                if(!surplus&&!fragmented&&!isFocusedSingle(a)&&!isFocusedSingle(b))continue;
                // Only merge a focused single into established work with
                // identical muscle credits when retiring its existing pair.
                if(a.e.supersetGroup&&(!exact||(!isFocusedSingle(a)&&!surplus)||b.e.sets<2))continue;
                if(!exact&&!primary(a.def).some(m=>primary(b.def).includes(m)))continue;
                pairs.push({a,b,surplus,score:(b.e.sets===1?100:0)+(exact?20:0)+(a.s===b.s?5:0)});
            }
            pairs.sort((a,b)=>b.score-a.score);
            let accepted=null;
            const recoveryBefore=assessWeeklyRecovery(before.sessions,request);
            for(const {a,b,surplus} of pairs.slice(0,surplusOnly?12:24)){
                const cells={...current.nextWeekPrescriptions};
                const remaining=a.s.exercises.filter(e=>e!==a.e);
                const supersetLinks=remaining.flatMap((e,slot)=>
                    e.supersetGroup&&e.supersetGroup===remaining[slot+1]?.supersetGroup?[slot]:[]);
                const explicitLinks=!!a.e.supersetGroup||Array.isArray(cells[a.s.shellDayId+':0']?.[week]?.supersetLinks);
                for(const [slot,e] of remaining.entries()){
                    const prior=current.nextWeekPrescriptions[e.shellKey]?.[week];
                    if(!prior)throw new Error('Missing generated week prescription');
                    const raw={...prior,sets:e.sets+(e===b.e?1:0),
                        rosterIdentity:{schemaVersion:1,legacyId:e.shellId,exerciseId:e.exerciseId}};
                    if(slot===0){
                        raw.rosterLength=remaining.length;
                        if(explicitLinks)raw.supersetLinks=supersetLinks;
                    }else{
                        delete raw.rosterLength;
                        delete raw.supersetLinks;
                    }
                    const key=a.s.shellDayId+':'+slot;
                    cells[key]={...cells[key],[week]:raw};
                }
                // The receiving session keeps its roster and positional metadata.
                // Only the receiving exercise's generated set count changes.
                if(a.s!==b.s){
                    const key=b.e.shellKey, prior=current.nextWeekPrescriptions[key]?.[week];
                    if(!prior)throw new Error('Missing generated week prescription');
                    cells[key]={...cells[key],[week]:{...prior,sets:b.e.sets+1}};
                }
                const proposed={...current,nextWeekPrescriptions:cells};
                const after=snapshot(proposed,week);
                if(!after||after.missing||count(after)!==count(before)-(surplus?1:0)||(surplus?singles(after)>singles(before):singles(after)>=singles(before))||
                    anchors(after)!==anchors(before)||after.sessions.some(s=>s.estimatedMinutes>s.maxMinutes)||
                    forecastPeakCoverageDeficit(predecessor,after.sessions,request)>0)continue;
                if(surplus){
                    const next=after.sessions.find(d=>d.shellDayId===a.s.shellDayId);
                    const expected=a.s.exercises.filter(e=>e!==a.e);
                    if(!next||next.exercises.length!==expected.length||next.exercises.some((e,i)=>
                        e.shellId!==expected[i].shellId||e.exerciseId!==expected[i].exerciseId||e.sets!==expected[i].sets+(expected[i]===b.e?1:0)))continue;
                    const pairsFor=session=>session.exercises.flatMap((e,i)=>e.supersetGroup&&e.supersetGroup===session.exercises[i+1]?.supersetGroup?
                        [[e.shellId,session.exercises[i+1].shellId]]:[]);
                    const expectedPairs=pairsFor(a.s).filter(pair=>!pair.includes(a.e.shellId));
                    if(JSON.stringify(pairsFor(next))!==JSON.stringify(expectedPairs))continue;
                    if(expectedPairs.some(pair=>{
                        const oldRows=a.s.exercises.filter(e=>pair.includes(e.shellId)),newRows=next.exercises.filter(e=>pair.includes(e.shellId));
                        return Math.abs(newRows[0].sets-newRows[1].sets)>Math.max(1,Math.abs(oldRows[0].sets-oldRows[1].sets));
                    }))continue;
                    if(!prescriptions.some(p=>focused.has(p.muscle)&&primary(a.def).includes(p.muscle)&&
                        before.muscleLedger[p.muscle].directSets>p.directPreferred&&after.muscleLedger[p.muscle].directSets>=p.directPreferred))continue;
                }
                if(targets.some(t=>after.regions[t.region]+.001<Math.min(before.regions[t.region],t.mev)||
                    after.regions[t.region]>Math.max(before.regions[t.region],t.mrv)+.001))continue;
                if(prescriptions.some(p=>{
                    const x=before.muscleLedger[p.muscle],y=after.muscleLedger[p.muscle];
                    const focused=['primary','specialization','high'].includes(p.priority);
                    return y.fractionalSets+.001<(focused?(surplus?Math.min(x.fractionalSets,p.preferred):x.fractionalSets):Math.min(x.fractionalSets,p.minimum))||
                        y.directSets+.001<(focused?(surplus?Math.min(x.directSets,p.directPreferred):x.directSets):Math.min(x.directSets,p.directMinimum))||
                        y.fractionalSets>Math.max(x.fractionalSets,p.upper)+.001;
                }))continue;
                if(evaluateAudit({...candidate.nextEngine.program,sessions:after.sessions,events:after.events,muscleLedger:after.muscleLedger},{skipRecoveryRealization:true}).result!=='pass'||
                    assessWeeklyRecovery(after.sessions,request).hardCollisions>recoveryBefore.hardCollisions)continue;
                accepted={proposed,after,surplus,change:{week,removed:a.e.exerciseId,removedDay:a.s.shellDayId,receiver:b.e.exerciseId,receiverDay:b.s.shellDayId,before:singles(before),after:singles(after),weeklySetsBefore:count(before),weeklySetsAfter:count(after),
                    ...(surplus?{reason:'final_peak_exact_credit_surplus',removedSets:a.e.sets,receiverBefore:b.e.sets,receiverAfter:b.e.sets+1}:{})}};
                break;
            }
            if(!accepted)break;
            current=accepted.proposed;before=accepted.after;(accepted.surplus?surplusConsolidations:changes).push(accepted.change);
        }
        };
        mergeAccessories();
        // If a focused single cannot be retired lawfully (saved pairing,
        // explicit retention, roster floor, or a capped receiver), first
        // try a dose-neutral 3+1 -> 2+2 redistribution. This is not a
        // license to reduce weekly dose, break a pair, or change a roster.
        // Work only with exact-credit, low-fatigue isolation equivalents
        // in the same session and preserve every original set owner.
        for(let pass=0;pass<6;pass++){
            let accepted=null;
            const recoveryBefore=assessWeeklyRecovery(before.sessions,request);
            outer:for(const session of before.sessions){
                if(session.maxMinutes<60||!safeDay(session))continue;
                const rows=session.exercises.map(e=>({e,def:context.exerciseMap.get(e.exerciseId)}))
                    .filter(x=>x.def&&x.e.role==='hypertrophy_isolation'&&ordinary(x.e)&&
                        !custom.has(x.e.exerciseId)&&!x.def.flags.barbell&&
                        x.def.fatigue.systemic<=2&&x.def.fatigue.axial<=1);
                for(const a of rows.filter(x=>x.e.sets===1&&primary(x.def).some(m=>focused.has(m)))){
                    for(const b of rows.filter(x=>x.e.sets>=3&&equivalent(a.def,x.def))){
                        if((a.e.workingSetCap??3)<2)continue;
                        const proposal=projectSetCountChanges(current,week,legacyExercises,[
                            {dayId:session.shellDayId,slot:a.e.shellSlot,sets:2},
                            {dayId:session.shellDayId,slot:b.e.shellSlot,sets:b.e.sets-1}
                        ],before,projectionContext);
                        if(!proposal)continue;
                        const {candidate:proposed,after}=proposal;
                        if(!after||after.missing||count(after)!==count(before)||singles(after)>=singles(before)||
                            anchors(after)!==anchors(before)||after.sessions.some(d=>d.estimatedMinutes>d.maxMinutes)||
                            forecastPeakCoverageDeficit(predecessor,after.sessions,request)>0)continue;
                        const next=after.sessions.find(d=>d.shellDayId===session.shellDayId);
                        if(!next||next.exercises.length!==session.exercises.length||
                            next.exercises.some((e,i)=>e.exerciseId!==session.exercises[i].exerciseId||
                                e.shellId!==session.exercises[i].shellId||e.supersetGroup!==session.exercises[i].supersetGroup))continue;
                        const validPair=x=>{
                            if(!x.e.supersetGroup)return true;
                            const pair=session.exercises.filter(e=>e.supersetGroup===x.e.supersetGroup);
                            const shellDay=current.days.find(d=>d.id===session.shellDayId);
                            const updated=next.exercises.filter(e=>e.supersetGroup===x.e.supersetGroup);
                            return pair.length===2&&updated.length===2&&pair.every(e=>ordinary(e)&&
                                getNextShellCell(current,shellDay,e.shellSlot,week)?.ownership?.sets==='engine')&&
                                Math.abs(updated[0].sets-updated[1].sets)<=Math.max(1,Math.abs(pair[0].sets-pair[1].sets));
                        };
                        if(!validPair(a)||!validPair(b))continue;
                        // Exact direct/fractional and regional equality rather
                        // than a tolerance-based preference. No dose is lost.
                        if(JSON.stringify(after.muscleLedger)!==JSON.stringify(before.muscleLedger)||
                            JSON.stringify(after.regions)!==JSON.stringify(before.regions))continue;
                        if(evaluateAudit({...candidate.nextEngine.program,sessions:after.sessions,events:after.events,muscleLedger:after.muscleLedger},{skipRecoveryRealization:true}).result!=='pass'||
                            assessWeeklyRecovery(after.sessions,request).hardCollisions>recoveryBefore.hardCollisions)continue;
                        accepted={proposed,after,change:{week,day:session.shellDayId,
                            receiver:a.e.exerciseId,donor:b.e.exerciseId,receiverBefore:1,receiverAfter:2,
                            donorBefore:b.e.sets,donorAfter:b.e.sets-1,weeklySetsBefore:count(before),weeklySetsAfter:count(after)}};
                        break outer;
                    }
                }
            }
            if(!accepted)break;
            current=accepted.proposed;before=accepted.after;redistributions.push(accepted.change);
        }
        if(week===weeks)mergeAccessories(true);
    }
    if(!changes.length&&!redistributions.length&&!surplusConsolidations.length)return candidate;
    return {...current,nextEngine:{...current.nextEngine,
        ...(changes.length?{executablePeakAccessoryConsolidation:changes}:{}),
        ...(surplusConsolidations.length?{executablePeakSurplusConsolidation:surplusConsolidations}:{}),
        ...(redistributions.length?{executablePeakAccessoryRedistribution:redistributions}:{})}};
}
export function generateForecastRefreshForShell({refreshSource:source,forecastPredecessor:previous,legacyExercises=[],banned=[],seed,makeId,retainedExerciseKeys=[],equipment=null,includeReviewDiagnostics=false}){
    const phase=source?.nextEngine?.program?.phase;
    if(!source?.cycleId||source.nextEngine?.cycleTemplate?.preview!==true||
        previous?.cycleId!==source.cycleId||previous.cycleIndex!==source.cycleIndex-1||
        !['strength_accumulation','intensification','peak'].includes(phase))
        throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','The saved forecast predecessor cannot be verified.');
    const prior=captureShellBaseProgram(previous,legacyExercises);
    const snapshot=captureShellVolumeSnapshot(previous,Math.max(1,Number(previous.config?.weeks??previous.weeks)||1),legacyExercises);
    if(!prior||!snapshot||snapshot.missing)
        throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','The preceding phase has incomplete executable prescriptions.');
    const config=equipment ? {...source.config,equipment} : source.config,requested=clone(effectiveRefreshRequest(source));
    const savedSplit=source.nextEngine.program.split?.family;
    if(!SUPPORTED_SPLIT_FAMILIES.includes(savedSplit))
        throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','The saved forecast training split cannot be verified.');
    const authored=shellConfigToNextRequest(config,banned,legacyExercises,seed??source.seed);
    const request={...requested,seed:seed??source.seed,
        ...(equipment ? {equipment:{...requested.equipment,available:authored.equipment.available}} : {}),
        preferences:{...requested.preferences,
        lockedSplit:savedSplit,preferredSplit:savedSplit,
        avoidedExercises:[...new Set([...(requested.preferences?.avoidedExercises??[]),...(authored.preferences?.avoidedExercises??[])])],
        preferredExercises:[...new Set([...(requested.preferences?.preferredExercises??[]),...snapshot.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId))])]},
        schedule:{...requested.schedule,days:requested.schedule.days.map(d=>{
            const original=authored.schedule.days.find(a=>a.day===d.day);
            return {...d,minMinutes:requestedSoftMinimumForDay(requested,authored,d.day),
                targetExercises:Math.max(d.targetExercises??0,original?.targetExercises??0)||undefined};
        })}};
    const spec={phase,weeks:Number(config.weeks??source.weeks)};
    const context={source,previous,prior,snapshot,request,config,spec,savedSplit,legacyExercises,makeId,retainedExerciseKeys,includeReviewDiagnostics};
    // Fixed split is a constraint on the same phase generator and executable
    // quality evaluator used by fresh cycles. Authored-roster construction
    // remains a competing candidate until legacy parity is established.
    if(phase==='strength_accumulation'&&prior.phase==='hypertrophy_accumulation')
        return selectStrengthForecast(context);
    return selectLatePhaseForecast(context);
}

// The phase generator receives only planned continuity, not invented
// completed workouts or measured athlete-response observations.
function generateCanonicalForecast(context) {
    const {prior,snapshot,request,spec,savedSplit,config}=context;
    // Use the reviewed executable exit for planned continuity. Keep measured
    // success empty: a forecast is not a completed training block.
    const plannedPrior={...prior,sessions:snapshot.sessions,events:snapshot.events,muscleLedger:snapshot.muscleLedger};
    return buildCyclePhaseTransition(plannedPrior,request,{...spec,split:savedSplit},config,true,{
        successfulExerciseIds:[],
        plannedContinuityExerciseIds:plannedPrior.sessions.flatMap(day=>day.exercises.map(ex=>ex.exerciseId)),
        protectedExerciseIds:plannedPrior.sessions.flatMap(day=>day.exercises
            .filter(ex=>['primary_strength','secondary_strength'].includes(ex.role)).map(ex=>ex.exerciseId))
    });
}

// An existing compatible roster is a candidate, not the only lawful
// solution. Retarget from actual preceding sessions on the saved calendar.
function generateRetargetedForecast(context) {
    const {source,prior,snapshot,request,spec,config}=context;
    const program=retargetMatchedPhase(source.nextEngine.program,prior,snapshot.sessions,request,spec.phase,spec.weeks);
    if(program)return {program,request};
    const attempt=firstPassingCapacityProgram(request,config,{phase:spec.phase,blockWeeks:spec.weeks,
        progressionStyle:request.preferences.progressionStyle});
    return {program:attempt.result.program,request:attempt.request};
}

// Opening volume already reflects the entry cap. Later weeks may have
// rounded back above a useful taper envelope. Reduce only surplus, engine-
// owned accessory work, with the same executable audit as forecast staging.
// This is an upper preference, never a reason to force an unsafe cut.
function trimForecastPeakWeekOverhang(candidate,source,predecessor,legacyExercises,entryCap){
    const request=normalizeRequest(candidate.nextEngine.request),weeks=Number(candidate.config.weeks??candidate.weeks);
    if(weeks<2||source.nextEngine?.cycleTemplate?.preview!==true||source.config?.deload||
        source.config?.percentScheme||source.config?.progression==='manual'||hasExplicitWeekRoster(source)||
        request.preferences.volumeApproach==='minimalist'||(request.preferences.responseCapacityScale??1)<.9||
        request.schedule.days.some(d=>d.maxMinutes<60))return candidate;
    const prescriptions=createMusclePrescriptions(request,'peak'),targets=shellVolumeTargets(candidate,request);
    const exerciseMap=createExerciseMap(request.customExercises);
    const focused=new Set(prescriptions.filter(p=>['primary','specialization','high'].includes(p.priority)).map(p=>p.muscle));
    // Reuse request-local static inputs and unchanged day projections.
    // Each proposal still rebuilds the full weekly ledger and audit.
    const projectionContext={request,exerciseMap,legacyMap:new Map(legacyExercises.map(e=>[e.id,e]))};
    const evaluateAudit=createProgramAuditor(request,'peak');
    const count=v=>totalSets(v),snapshot=(p,w)=>captureShellVolumeSnapshot(p,w,legacyExercises,null,projectionContext);
    let current=candidate;
    const changes=[];
    const opening=snapshot(current,1);
    if(!opening||opening.missing)return candidate;
    // The entry cap is a limit, not an issued prescription. A candidate
    // starting below it must taper relative to its own executable opening.
    const realizedEntry=Math.min(entryCap,count(opening));
    for(let week=2;week<=weeks;week++){
        let before=snapshot(current,week);
        const priorWeek=snapshot(current,week-1);
        if(!before||before.missing||!priorWeek||priorWeek.missing)continue;
        const ceiling=Math.min(count(priorWeek),Math.floor(realizedEntry*(1-.18*(week-1)/(weeks-1))+.0001));
        const limit=Math.max(0,count(before)-ceiling);
        for(let step=0;step<limit;step++){
            const recovery=assessWeeklyRecovery(before.sessions,request);
            let best=null;
            const rows=before.sessions.flatMap(day=>day.exercises.map(e=>({day,e})))
                .filter(({day,e})=>{
                    if(!['hypertrophy_compound','hypertrophy_isolation'].includes(e.role)||e.sets<=1||e.advancedTechnique)return false;
                    const shellDay=current.days.find(d=>d.id===day.shellDayId);
                    const owned=row=>getNextShellCell(current,shellDay,row.shellSlot,week)?.ownership?.sets==='engine';
                    if(!owned(e))return false;
                    // If every ordinary trim is exhausted, a genuine later
                    // peak can intentionally taper a non-focused accessory
                    // to one set. Do not fragment focused direct work or
                    // an existing pair. The dose and recovery audits below
                    // still veto a cut that loses useful minimum stimulus.
                    if(e.sets===2){
                        const def=exerciseMap.get(e.exerciseId);
                        return !e.supersetGroup&&!!def&&Object.keys(def.muscles).every(m=>!focused.has(m)||(def.muscles[m]?.credit??0)<1);
                    }
                    if(!e.supersetGroup)return true;
                    // An already generated pair remains intact when removing
                    // surplus work from its longer member (or equal rounds).
                    // Never alter a manual partner or create an unbalanced pair.
                    const pair=day.exercises.filter(row=>row.supersetGroup===e.supersetGroup);
                    const partner=pair.find(row=>row!==e);
                    return pair.length===2&&partner&&!partner.advancedTechnique&&owned(partner)&&
                        Math.abs(e.sets-1-partner.sets)<=1;
                })
                .sort((a,b)=>b.e.sets-a.e.sets||a.e.shellKey.localeCompare(b.e.shellKey));
            for(const {day,e} of rows){
                const cell=current.nextWeekPrescriptions?.[e.shellKey]?.[week];
                if(!cell||!Number.isFinite(cell.sets))continue;
                const proposal=projectSingleSetCountChange(current,week,legacyExercises,day.shellDayId,e.shellSlot,cell.sets-1,before,projectionContext);
                if(!proposal)continue;
                const {candidate:proposed,after}=proposal;
                if(!after||after.missing||count(after)!==count(before)-1||after.sessions.some(d=>d.estimatedMinutes>d.maxMinutes)||
                    forecastPeakCoverageDeficit(predecessor,after.sessions,request)>0||
                    targets.some(t=>after.regions[t.region]+.001<Math.min(before.regions[t.region],t.mev)))continue;
                if(prescriptions.some(p=>{
                    const x=before.muscleLedger[p.muscle],y=after.muscleLedger[p.muscle],focused=['primary','specialization','high'].includes(p.priority);
                    return y.fractionalSets+.001<Math.min(x.fractionalSets,focused?p.preferred:p.minimum)||
                        y.directSets+.001<Math.min(x.directSets,focused?p.directPreferred:p.directMinimum);
                }))continue;
                if(evaluateAudit({...candidate.nextEngine.program,sessions:after.sessions,events:after.events,muscleLedger:after.muscleLedger},{skipRecoveryRealization:true}).result!=='pass'||
                    assessWeeklyRecovery(after.sessions,request).hardCollisions>recovery.hardCollisions)continue;
                const loss=prescriptions.reduce((n,p)=>{
                    const a=before.muscleLedger[p.muscle],b=after.muscleLedger[p.muscle],w=['primary','specialization','high'].includes(p.priority)?3:1;
                    return n+w*(Math.min(a.fractionalSets,p.preferred)-Math.min(b.fractionalSets,p.preferred)+Math.min(a.directSets,p.directPreferred)-Math.min(b.directSets,p.directPreferred));
                },0);
                const fragmentation=e.sets===2?1:0;
                if(!best||fragmentation<best.fragmentation||
                    (fragmentation===best.fragmentation&&loss<best.loss-.001))best={proposed,after,loss,key:e.shellKey,fragmentation};
            }
            if(!best)break;
            changes.push({week,key:best.key,delta:-1,reason:best.fragmentation?'intentional_nonfocused_peak_taper':'surplus_peak_accessory_dose'});
            current=best.proposed;before=best.after;
        }
    }
    return changes.length?{...current,nextEngine:{...current.nextEngine,forecastPeakTaperRepair:changes}}:candidate;
}

function realizeLatePhaseForecast(context,transition,allocateId) {
    const {source,previous,prior,snapshot,spec,legacyExercises,retainedExerciseKeys}=context;
    const phase=spec.phase,effectiveRequest=transition.request;
    let program=transition.program;
    if(phase==='peak'&&['strength_accumulation','intensification'].includes(prior.phase)&&program.audit.result==='pass')
        program=repairAuthoredStrengthCoverage(program,effectiveRequest,spec,prior,snapshot,previous.days,true);
    program=repairProductivePhaseCoverage(program,effectiveRequest,spec.weeks,prior,snapshot);
    if(program.audit.result!=='pass')
        throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','The predecessor-aware phase could not pass the training audit.');
    checkRequestedPractice(program,spec,effectiveRequest);
    const buildCandidate=next=>materializeForecastCandidate(context,next,effectiveRequest,allocateId);
    let candidate=buildCandidate(program);
    if(phase==='peak'&&['strength_accumulation','intensification'].includes(prior.phase)){
        const weekSets=(p,w)=>captureShellVolumeSnapshot(p,w,legacyExercises)?.sessions?.reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0)??0;
        const baseSets=p=>p.sessions.reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0);
        const priorSets=snapshot.sessions.reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0);
        const cap=Math.floor(priorSets*FORECAST_PEAK_ENTRY_FRACTION);
        for(let round=0;round<4;round++){
            const entry=weekSets(candidate,1);
            if(entry<=cap)break;
            const excess=Math.max(1,Math.ceil((entry-cap)*baseSets(program)/Math.max(1,entry)));
            const trimmed=trimForecastPeakSets(program,effectiveRequest,excess);
            if(trimmed===program)break;
            program=trimmed;candidate=buildCandidate(program);
        }
        ({program,candidate}=consolidateForecastPeakPairs(program,candidate,source,snapshot,effectiveRequest,spec.weeks,cap,legacyExercises,buildCandidate));
        candidate=trimForecastPeakWeekOverhang(candidate,source,snapshot,legacyExercises,cap);
        candidate=consolidateExecutablePeakAccessories(candidate,source,snapshot,legacyExercises,retainedExerciseKeys);
    }
    const reviewed=reviewForecastExecutableWeeks(previous,candidate,legacyExercises,snapshot);
    for(const actual of reviewed.views)
        checkRequestedPractice({sessions:actual.sessions},spec,reviewed.request);
    return {candidate,reviewed};
}

// Evaluate the phase's own goal score on actual executable work, not on
// its pre-projection base. A tapered week is still subject to the independent
// taper audit; no strength-entry volume floor is applied to peak.
function scoreLatePhaseForecast(candidate,reviewed,context) {
    const {program:next,request}=candidate.nextEngine;
    const quality=describeRealizedQuality(candidate,context.legacyExercises,null,reviewed.views);
    const scores=reviewed.views.map(view=>cycleProgramScore({...next,sessions:view.sessions,
        muscleLedger:view.muscleLedger},request,next.phase,context.prior,context.savedSplit).score);
    return {score:Math.min(...scores),...summarizeStrengthWorkWeeks(quality.weeks)};
}

function selectLatePhaseForecast(context) {
    // Preserve the currently supported retarget as the reference until
    // executable parity is established, and compare the shared generator.
    return selectForecastCandidates(context,[generateRetargetedForecast,generateCanonicalForecast],
        (transition,index)=>{
            const {candidate,reviewed}=realizeLatePhaseForecast(context,transition,()=>`forecast-evaluation-${index}`);
            // Late phases must compare the same audited work-week evidence
            // as strength. A composite score cannot hide a focused dose loss
            // against the lawful predecessor-retaining taper.
            return {candidate,realized:scoreLatePhaseForecast(candidate,reviewed,context),
                reviewedViews:reviewed.views};
        });
}

// One forecast materializer owns phase identity, original athlete intent,
// effective generation settings and the executable volume finalizer.
function materializeForecastCandidate(context,next,effectiveRequest,allocateId,diagnostics=null) {
    const {source,previous,prior,snapshot,request,config,savedSplit,legacyExercises}=context;
    if(next.audit.result!=='pass'||next.split?.family!==savedSplit)
        throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','The refreshed forecast cannot meet the saved training constraints.');
    const started=diagnostics?performance.now():0;
    const shell=nextProgramToShellProgram(next,config,legacyExercises,allocateId);
    const built={...shell,cycleId:source.cycleId,cycleIndex:source.cycleIndex,
        nextEngine:{...shell.nextEngine,program:clone(next),request:clone(effectiveRequest),
            baseRequest:clone(source.nextEngine.baseRequest??source.nextEngine.request??request),
            cycleTemplate:clone(source.nextEngine.cycleTemplate),
            ...(source.nextEngine.cycleState?{cycleState:clone(source.nextEngine.cycleState)}:{})}};
    if(diagnostics)diagnostics.shellConversionMs=Math.round(performance.now()-started);
    return next.phase==='strength_accumulation'&&prior.phase==='hypertrophy_accumulation'
        ? finalizeCycleBlockVolume(built,legacyExercises,true,previous,snapshot,diagnostics)
        : finalizeCycleBlockVolume(built,legacyExercises,true,null,null,diagnostics);
}

// Candidate generation is separate from review/commit. Both candidates are
// projected once with identical saved topology and predecessor constraints;
// only the selected, already-audited prescription receives a persistent ID.
function selectStrengthForecast(context) {
    const {previous,prior,snapshot,request,config,spec,savedSplit,legacyExercises}=context;
    // Transaction-local only: equivalent post-repair programs with the
    // same effective request have exactly the same executable authority.
    // Include the entire program/request, not a lossy roster fingerprint.
    const realizedByInput=new Map();
    const result=selectForecastCandidates(context,[
        () => {
            const attempt=authoredStrengthCapacityAttempt(request,config,spec,snapshot,previous.days,prior,true);
            return {program:attempt.result.program,request:attempt.request};
        },
        generateCanonicalForecast,
        () => {
            // The same compatible-roster authority used by late forecasts
            // is a lawful strength candidate too, not a second dose repair.
            const program=retargetMatchedPhase(context.source.nextEngine.program,prior,snapshot.sessions,request,spec.phase,spec.weeks);
            if(!program)throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','The predecessor roster cannot be retargeted to the saved strength topology.');
            return {program,request};
        }
    ],(transition,index)=>{
        const effectiveRequest=transition.request;
        const now=()=>globalThis.performance?.now?.()??Date.now();
        let started=context.includeReviewDiagnostics?now():0;
        const stages={};
        const mark=name=>{if(context.includeReviewDiagnostics){const end=now();stages[name]=Math.round(end-started);started=end;}};
        let next=protectStrengthEntry(prior,transition.program,spec,effectiveRequest,snapshot,false);
        mark('protectEntryMs');
        // The roster-preserving retarget is an explicit peer candidate.
        // Do not silently replace the authored/canonical candidate inside
        // coverage repair before all lawful realized options can be ranked.
        next=repairProductivePhaseCoverage(next,effectiveRequest,spec.weeks,prior,snapshot);
        checkRequestedPractice(next,spec,effectiveRequest);
        mark('productiveCoverageMs');
        const key=JSON.stringify([next,effectiveRequest]);
        mark('fingerprintMs');
        if(realizedByInput.has(key))return {...realizedByInput.get(key),stageTimings:{...stages,reused:true}};
        const candidate=materializeForecastCandidate(context,next,effectiveRequest,()=>`forecast-evaluation-${index}`,context.includeReviewDiagnostics?stages:null);
        mark('materializeMs');
        const reviewed=reviewForecastExecutableWeeks(previous,candidate,legacyExercises,snapshot);
        for(const actual of reviewed.views){
            if(forecastStrengthCoverageDeficit(reviewed.prior,actual.sessions,reviewed.request)||
                reviewConvertedStrengthExerciseCoverage(reviewed.prior,{sessions:actual.sessions},previous.days))
                throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','The refreshed strength week loses too much established exercise coverage.');
            checkRequestedPractice({sessions:actual.sessions},spec,reviewed.request);
        }
        mark('executableReviewMs');
        const quality=cycleProgramScore(next,effectiveRequest,spec.phase,prior,savedSplit);
        const evaluated={candidate,realized:scoreFinalizedStrengthCandidate(candidate,previous,config,legacyExercises,reviewed.prior,quality,reviewed.views),
            reviewedViews:reviewed.views};
        mark('scoreMs');
        realizedByInput.set(key,evaluated);
        return {...evaluated,stageTimings:stages};
    });
    return result;
}

// Compare explicit focused targets against the same original athlete
// request. A higher composite score must not hide loss of productive direct
// or fractional work that another equally lawful candidate already delivers.
function preservesFocusedForecastDose(candidate,reference,request,phase){
    if(!reference?.reviewedViews||!candidate.reviewedViews)return true;
    const targets=createMusclePrescriptions(normalizeRequest(request),phase)
        .filter(p=>['primary','specialization','high'].includes(p.priority));
    return candidate.reviewedViews.every((view,index)=>targets.every(p=>{
        const before=reference.reviewedViews[index]?.muscleLedger[p.muscle],after=view.muscleLedger[p.muscle];
        return !!before&&!!after&&after.directSets+.001>=Math.min(before.directSets,p.directPreferred)&&
            after.fractionalSets+.001>=Math.min(before.fractionalSets,p.preferred);
    }));
}

function selectForecastCandidates(context,builds,evaluate) {
    const {request,makeId}=context;
    const evaluated=[], rejected=[], timings=[];
    let firstError=null;
    for(const [index,build] of builds.entries()){
        const now=()=>globalThis.performance?.now?.()??Date.now();
        const started=context.includeReviewDiagnostics?now():0;
        let builtAt=started;
        try{
            const transition=build(context);
            builtAt=context.includeReviewDiagnostics?now():0;
            evaluated.push({index,...evaluate(transition,index)});
        }catch(error){
            if(!(error instanceof NextShellAdapterError))throw error;
            firstError??=error;
            if(context.includeReviewDiagnostics)rejected.push({index,code:error.code,message:error.message,detail:error.recovery??null});
        }finally{
            if(context.includeReviewDiagnostics)timings.push({index,buildMs:Math.round(builtAt-started),reviewMs:Math.round(now()-builtAt)});
        }
    }
    const priorityLifts=Object.entries(normalizeRequest(request).goal.liftPriorities)
        .filter(([,priority])=>['primary','specialization','high'].includes(priority)).map(([lift])=>lift);
    const reference=evaluated.find(item=>item.index===0);
    const eligible=evaluated.filter(item=>preservesFocusedForecastDose(item,reference,request,context.spec.phase));
    const best=selectRealizedStrengthCandidate(eligible,reference,priorityLifts);
    if(!best)throw firstError??new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','No executable phase candidate satisfies the saved constraints.');
    const candidate={...best.candidate,id:makeId?makeId():`next-${Math.random().toString(36).slice(2,10)}`};
    return {program:candidate,nextProgram:candidate.nextEngine.program,request:candidate.nextEngine.request,
        ...(context.includeReviewDiagnostics?{reviewDiagnostics:{selectedIndex:best.index,rejected,timings,
            candidates:evaluated.map(item=>({index:item.index,eligible:eligible.includes(item),realized:item.realized,
                ...(item.stageTimings?{stageTimings:item.stageTimings}:{}),
                weeklySets:item.reviewedViews?.map(view=>totalSets(view)),
                finalMuscleLedger:item.reviewedViews?.at(-1)?.muscleLedger??null,
                peakRows:context.spec.phase==='peak'?item.reviewedViews?.map(v=>v.sessions.map(d=>({intent:d.intent,minutes:d.estimatedMinutes,rows:d.exercises.map(e=>({id:e.exerciseId,sets:e.sets,role:e.role,pair:e.supersetGroup??null}))}))):undefined}))}}:{})};
}

function authoredStrengthCapacityAttempt(request,config,spec,sourceSnapshot,sourceDays,priorProgram=null,strictForecast=false){
    const sourceContinuity=!!sourceSnapshot;
    const exerciseMap = sourceContinuity ? createExerciseMap(request.customExercises) : null;
    // Keep actual successful, available custom movements in preference
    // order. The existing strength anchors, equipment bans, muscle-dose
    // audit and session clock remain authoritative.
    const priorPreferred = sourceContinuity ? [...new Set(
        sourceSnapshot.sessions.flatMap(day => day.exercises.map(ex => ex.exerciseId))
    )].filter(id => exerciseMap.has(id) &&
        !(request.preferences?.avoidedExercises ?? []).includes(id)) : [];
    let sourcedRequest = priorPreferred.length ? {
        ...request, preferences: { ...request.preferences, preferredExercises: [
            ...new Set([...(request.preferences?.preferredExercises ?? []), ...priorPreferred])
        ] }
    } : request;
    const priorSets = sourceContinuity ? totalSets({sessions:sourceSnapshot.sessions}) : 0;
    const normalizedSourceRequest=normalizeRequest(sourcedRequest);
    // Establish dose intent before creating any candidate. Capacity layout
    // uses the same floor classification as the final executable review.
    const construction=spec.phase==='strength_accumulation'&&sourceContinuity
        ?createStrengthConstructionContract(normalizedSourceRequest,sourceSnapshot):null;
    if (construction?.largeCarryover??(strengthEntryMinimumSets(priorSets,normalizedSourceRequest)>strengthEntryMinimumSets(priorSets))) {
        // Consider one additional exercise per session inside the original
        // time ceiling. The capacity generator and complete audits still
        // decide which layout is feasible.
        sourcedRequest = { ...sourcedRequest, schedule:{...sourcedRequest.schedule,
            days:sourcedRequest.schedule.days.map(day=>day.targetExercises
                ? {...day,targetExercises:day.targetExercises+1} : day) } };
    }
    const generationOptions={
        phase: spec.phase, blockWeeks: spec.weeks,
        progressionStyle: sourcedRequest.preferences?.progressionStyle,
        preservePriorExerciseVariety: sourceContinuity
    };
    let attempt = firstPassingCapacityProgram(sourcedRequest, blockConfigForSpec(config, spec), generationOptions);
    // Retain useful source accessories on their corresponding days rather
    // than repeatedly generating the same narrow strength skeleton. Each
    // candidate must satisfy the full audit, equipment and recovery rules.
    const coveragePrior = priorProgram ?? (sourceSnapshot?.sessions.some(day=>day.intent) ? sourceSnapshot : null);
    if(coveragePrior&&attempt.result.program.audit?.result==='pass'){
        const repaired=repairAuthoredStrengthCoverage(attempt.result.program,attempt.request,spec,coveragePrior,sourceSnapshot,sourceDays,strictForecast,sourcedRequest);
        attempt={...attempt,result:{...attempt.result,program:repaired}};
    }
    checkRequestedPractice(attempt.result.program, spec, attempt.request);
    if (sourceContinuity && attempt.result.program.audit.result === 'pass') {
        const drop = reviewConvertedStrengthExerciseCoverage(
            sourceSnapshot, attempt.result.program, sourceDays);
        if (drop)
            throw new NextShellAdapterError('NEXT_CYCLE_CONVERTED_STRENGTH_EXERCISE_CLIFF',
                drop.code === 'SOURCE_EXERCISE_ROSTER_UNVERIFIED'
                    ? 'Cannot verify the saved custom-program exercise roster. No upcoming block was changed.'
                    : `Rebuilt strength ${drop.day ?? 'week'} would reduce distinct exercises from ${drop.sourceExercises} to ${drop.strengthExercises}. A strength block may reduce sets and use longer rests, but cannot silently discard this much established movement coverage. Change your time, split, or gym settings and rebuild again.`);
    }

    return attempt;
}

// Shared phase transition for fresh, converted and measured cycles. Only
// observations and explicit permission to rebuild the roster vary by caller.
function buildCyclePhaseTransition(previous, request, spec, config, adapt, evidence = null, phase = spec.phase, weeks = spec.weeks) {
    const normalized = normalizeRequest(request);
    if (!requiresExerciseRebuild(previous, spec, adapt, config))
        return { program: retargetStatic(previous, request, phase, weeks), request };
    const observations = evidence ?? {
        successfulExerciseIds: previous.sessions.flatMap(session => session.exercises.map(ex => ex.exerciseId)),
        protectedExerciseIds: previous.sessions.flatMap(session => session.exercises
            .filter(ex => ex.role === 'primary_strength' || ex.role === 'secondary_strength').map(ex => ex.exerciseId))
    };
    return transitionProgramPhase(previous, normalized, phase, {
        ...observations,
        nextBlockWeeks: weeks,
        capacityConfig: blockConfigForSpec(config, spec)
    });
}

function generateCycleCore(options, continuation = null) {
    const templateId = options.templateId;
    const isCustom = templateId === 'custom';
    const template = isCustom ? { id: 'custom', name: 'Custom cycle' } : cycleTemplates().find(t => t.id === templateId);
    if (!template)
        throw new NextShellAdapterError('NEXT_CYCLE_TEMPLATE_INVALID', 'Choose a supported training cycle before building.');
    // Legacy conversions generate only their future blocks; the shell then prepends the
    // untouched existing program. No disposable generated block stands in for that program.
    const specs = isCustom
        ? (options.existingBlockWeeks != null ? customFutureCycleSpecs(options.blocks, options.existingBlockWeeks) : customCycleSpecs(options.blocks))
        : blocksForCycleTemplate(templateId);
    const goal = isCustom
        ? (options.config?.goal === 'strength' ? 'strength' : options.config?.goal === 'hypertrophy' ? 'hypertrophy' : 'mixed')
        : goalForCycleTemplate(templateId);
    const seed = (options.seed ?? Math.max(1, Math.floor(Date.now() % 2147483647))) >>> 0;
    const cid = (options.makeId ?? (() => `next-cycle-${Math.random().toString(36).slice(2, 10)}`))();
    let baseRequest = continuation
        ? {...clone(continuation.cycle.nextEngineCycle.baseRequest),seed}
        : shellConfigToNextRequest({ ...options.config, goal: goal === 'mixed' ? 'both' : goal }, options.banned ?? [], options.legacyExercises, seed);
    baseRequest.goal = { ...baseRequest.goal, type: goal };

    // An existing custom program is a REAL source for the very first
    // rebuilt future block. It is not an empty cycle starting at Strength.
    // Preserve its exercise-variety capacity and favor its feasible movements
    // before scoring alternative splits; do not force a number of exercises
    // or promise that a heavy/long session always fits the previous roster.
    const priorIsHypertrophy = options.previousShell &&
        (options.previousPhase === 'hypertrophy_accumulation' ||
            options.previousShell.nextEngine?.program?.phase === 'hypertrophy_accumulation');
    const priorSourceSnapshot = priorIsHypertrophy
        ? options.previousVolumeSnapshot ??
            captureShellVolumeSnapshot(options.previousShell,
                Math.max(1, Number(options.previousShell.config?.weeks ?? options.previousShell.weeks) || 1),
                options.legacyExercises)
        : null;
    const sourceHasVariety = !!priorSourceSnapshot && !priorSourceSnapshot.missing &&
        priorSourceSnapshot.sessions?.some(session =>
            new Set(session.exercises.filter(ex=>ex.sets>0).map(ex=>ex.exerciseId)).size >= 6);

    // Program creation and cycle creation must share the same feasibility contract. The wizard
    // already proves buildability with capacity-aware generation; bypassing it here made valid
    // 60–90 minute Full Body cycles fail even though the equivalent single program passed.
    const entrySpec = specs[0];
    // Carry the actual completed block through the normal history-driven
    // transition at rollover. Its issued prescriptions and historical identity
    // remain immutable; the new entry receives a new program ID.
    let adaptedEntry = null;
    if (continuation) {
        const sourceCycle={...continuation.cycle,nextEngineCycle:{...continuation.cycle.nextEngineCycle,baseRequest,baseConfig:options.config,
            // Selecting an automatic entry split grants permission for this
            // entry optimization only; later blocks retain the user's toggle.
            adaptTrainingSplit:!!(options.adaptTrainingSplit||options.selectEntrySplit)}};
        adaptedEntry=buildAdaptedBlock(continuation.current,sourceCycle,entrySpec.phase,entrySpec.weeks,entrySpec.label,continuation.analysis,options.legacyExercises,options.makeId,undefined,entrySpec);
    }
    const entrySelection = adaptedEntry ? {
        next:adaptedEntry.nextEngine.program,request:adaptedEntry.nextEngine.request,
        spec:{...entrySpec,split:adaptedEntry.config.split},decision:adaptedEntry.nextEngine.cycleTemplate.splitDecision,
        entryAttempt:{adjusted:false}
    } : chooseOptimizedCycleBlock(entrySpec, options.config, !!(options.adaptTrainingSplit || options.selectEntrySplit), candidateSpec => {
        const request = requestForBlock(baseRequest, options.config, candidateSpec, options.legacyExercises);
        // Reserve later required lift slots before locking a new roster.
        if (!options.adaptBetweenBlocks && !options.adaptTrainingSplit) {
            const frequency={...request.goal.liftFrequency};
            const priorities={...request.goal.liftPriorities};
            for (const future of specs.slice(1)) {
                if (changesWeek(future)) break;
                const later=normalizeRequest(requestForBlock(baseRequest,options.config,future,options.legacyExercises));
                const claims=selectStrengthClaimsForCapacity(later,createStrengthClaims(later,future.phase));
                for (const lift of new Set(claims.filter(c=>c.required).map(c=>c.lift))) {
                    if (request.goal.explicitStrengthSelection===true && (!priorities[lift] || priorities[lift]==='maintenance')) continue;
                    frequency[lift]=Math.max(frequency[lift]??0,claims.filter(c=>c.required&&c.lift===lift).length);
                    if(!priorities[lift]) priorities[lift]='normal';
                }
            }
            if(Object.keys(frequency).length) request.goal={...request.goal,liftFrequency:frequency,liftPriorities:priorities};
        }
        const sourceContinuity = sourceHasVariety &&
            candidateSpec.phase === 'strength_accumulation';
        const attempt=authoredStrengthCapacityAttempt(request,options.config,candidateSpec,
            sourceContinuity?priorSourceSnapshot:null,options.previousShell?.days??[]);
        return { next: attempt.result.program, request: attempt.request, previous: null, entryAttempt: attempt };
    }, options.previousShell ? { previousShell: options.previousShell, previousVolumeSnapshot: options.previousVolumeSnapshot, legacyExercises: options.legacyExercises } : null);
    const entryAttempt = entrySelection.entryAttempt;
    // An automatically selected entry split becomes the immutable baseline for
    // later blocks. Only an explicit between-block split-adaptation choice may
    // change it, never alternating weekly structures.
    if (options.selectEntrySplit) {
        const split=entrySelection.next.split.family;
        options={...options,config:{...options.config,split}};
        baseRequest={...baseRequest,preferences:{...baseRequest.preferences,lockedSplit:split,preferredSplit:split}};
    }
    const blocks = [], selectedSpecs = [], splitDecisions = [];
    let previous;
    for (let i = 0; i < specs.length; i++) {
        const spec = specs[i];
        const chosen = i === 0 ? entrySelection : chooseOptimizedCycleBlock(spec, options.config, !!options.adaptTrainingSplit, candidateSpec => {
            const requested = requestForBlock(baseRequest, options.config, candidateSpec, options.legacyExercises);
            const transition = buildCyclePhaseTransition(previous, requested, candidateSpec, options.config, !!options.adaptBetweenBlocks);
            const request = transition.request;
            let next = transition.program;
            next = protectStrengthEntry(previous, next, candidateSpec, request);
            checkRequestedPractice(next, candidateSpec, request);
            return { next, request, previous };
        }, options.adaptBetweenBlocks ? { previousShell: i === 1 && options.replaceEntryWithPreviousShell ? options.previousShell : blocks[i - 1],
            previousVolumeSnapshot: i === 1 && options.replaceEntryWithPreviousShell ? options.previousVolumeSnapshot : null,
            legacyExercises: options.legacyExercises, baseRequest } : null);
        let { next, request: targetRequest, spec: selectedSpec, decision } = chosen;
        const canReviewRoster=i===0||requiresExerciseRebuild(previous,selectedSpec,!!options.adaptBetweenBlocks,options.config);
        if(canReviewRoster && !chosen.rosterReviewed && !(i===0 && adaptedEntry))next=reviewRebuildableCycleBlock(next,targetRequest,previous,spec.weeks,i>0?captureShellVolumeSnapshot(blocks[i-1],Math.max(1,Number(blocks[i-1].config?.weeks??blocks[i-1].weeks)||1),options.legacyExercises):null);
        selectedSpecs.push(selectedSpec);
        splitDecisions.push(decision);
        if (next.audit.result !== 'pass')
            throw new NextShellAdapterError('NEXT_CYCLE_BLOCK_REJECTED', `Pursuit Engine ${next.engineVersion} rejected ${spec.label}.`, next.audit);
        const cfg = legacyBlockConfig(blockConfigForSpec(options.config, selectedSpec), spec.phase, spec.weeks, `${options.config.name || cycleTemplates().find(t => t.id === templateId)?.name || 'Training Cycle'} · ${spec.label}`);
        let legacy = i===0 && adaptedEntry ? adaptedEntry : nextProgramToShellProgram(next, cfg, options.legacyExercises, options.makeId);
        legacy.cycleId = cid;
        attachBlockContext(legacy, next, targetRequest, baseRequest, { templateId, plannedIndex: i, blockIndex: i, label: spec.label, weeks: spec.weeks, phase: spec.phase, preview: i > 0, adaptBetweenBlocks: !!(options.adaptBetweenBlocks || changesWeek(selectedSpec)), splitDecision: decision,
            ...(i===0 && continuation ? {adaptedFrom:continuation.current.id} : {}) });
        if(i===0 && adaptedEntry) {
            // Already finalized and audited by buildAdaptedBlock; no second
            // projection/repair can replace the history-conditioned first block.
            if(canReviewRoster)assertRebuildableCycleWeeks(legacy,options.legacyExercises);
            blocks.push(legacy); previous=legacy.nextEngine.program; continue;
        }
        // Static cycles lock exercise identity across blocks, but phase retargeting is complete
        // before the shell expands base sets into exact work-week cells. Reconcile those exact public
        // regional doses after materialization without adding, removing, or swapping any movement.
        if (!options.adaptBetweenBlocks && !changesWeek(selectedSpec) && i > 0) {
            const rosterBefore = legacy.days.map(day => [...day.exercises]);
            const baseRepair = repairShellVolume(legacy, options.legacyExercises, { preserveRoster: true });
            const weeklyRepair = reconcileLockedCycleWeekOverflows(baseRepair.program, options.legacyExercises);
            legacy = weeklyRepair.program;
            const rosterAfter = legacy.days.map(day => [...day.exercises]);
            if (JSON.stringify(rosterAfter) !== JSON.stringify(rosterBefore))
                throw new NextShellAdapterError('NEXT_CYCLE_STATIC_ROSTER_CHANGED', 'Locked cycle volume repair changed the exercise roster.');
            const beforeOver = baseRepair.before.issues.filter(issue => issue.status === 'over');
            const afterOver = weeklyRepair.after.issues.filter(issue => issue.status === 'over');
            if (afterOver.length)
                throw new NextShellAdapterError('NEXT_CYCLE_STATIC_VOLUME_REJECTED', `The locked exercise skeleton could not safely fit the ${phaseLabel(spec.phase).toLowerCase()} accessory-volume ceiling.`, afterOver);
            next = legacy.nextEngine.program;
            legacy.nextEngine.lockedCycleVolumeRepair = {
                status: baseRepair.changed || weeklyRepair.changed ? 'success' : 'unchanged',
                changed: baseRepair.changed || weeklyRepair.changed,
                rosterPreserved: true,
                beforeOver: beforeOver.map(issue => ({ region: issue.region, actual: issue.v, ceiling: issue.mrv })),
                afterOver: []
            };
        }
        const usesAuthoredExit = i === 0 || i === 1 && options.replaceEntryWithPreviousShell;
        const precedingShell = usesAuthoredExit ? options.previousShell : blocks[i - 1];
        const precedingSnapshot = usesAuthoredExit ? options.previousVolumeSnapshot : null;
        legacy = finalizeCycleBlockVolume(legacy, options.legacyExercises, canReviewRoster, precedingShell, precedingSnapshot);
        if (i > 0) attachWorkingWeekTransition(blocks[i - 1], legacy, decision, options.legacyExercises);
        attachRealizedCycleQuality(legacy, decision, options.legacyExercises);
        if(canReviewRoster)assertRebuildableCycleWeeks(legacy,options.legacyExercises);
        blocks.push(legacy);
        previous = legacy.nextEngine.program;
    }
    const cycle = {
        id: cid, name: options.config.name || template.name, templateId, createdAt: Date.now(), seed, engineV: 33,
        engineSource: 'pursuit-next', engineSourceVersion: blocks[0]?.engineSourceVersion || '0.62.0', adaptExercises: !!options.adaptBetweenBlocks, adaptTrainingSplit: !!options.adaptTrainingSplit,
        blockIds: blocks.map(b => b.id), blockMeta: specs.map((s, i) => ({ label: s.label, note: `${phaseLabel(s.phase)} · ${s.weeks} weeks`, goal: phaseGoal(s.phase), weeks: s.weeks, phase: s.phase, ...(selectedSpecs[i].split ? { split: selectedSpecs[i].split } : {}), ...(selectedSpecs[i].days ? { days: selectedSpecs[i].days } : {}), ...(s.priorityLift ? { priorityLift: s.priorityLift, frequency: s.frequency } : {}), splitDecision: splitDecisions[i], id: blocks[i].id, plannedIndex: i, preview: i > 0 })),
        activeBlock: 0, advance: 'manual', onComplete: 'end', startedAt: null, done: false,
        nextEngineCycle: {
            schemaVersion: 1, templateId, goal, adaptBetweenBlocks: !!options.adaptBetweenBlocks, adaptTrainingSplit: !!options.adaptTrainingSplit,
            previewRevision: 1, baseRequest: clone(baseRequest), baseConfig: clone(options.config), plannedBlocks: clone(specs), recoveryInsertions: 0,
            ...(entryAttempt.adjusted ? { capacityAdjustment: {
                policy: 'soft-capacity-band',
                session: options.config?.session ?? 's60',
                requestedTargetExercises: entryAttempt.requestedTarget,
                effectiveTargetExercises: entryAttempt.effectiveTarget,
                requestedMinimumMinutes: entryAttempt.requestedMinimumMinutes,
                effectiveMinimumMinutes: entryAttempt.effectiveMinimumMinutes,
                maxMinutes: entryAttempt.request.schedule?.days?.[0]?.maxMinutes
            } } : {})
        }
    };
    return { cycle, blocks, baseRequest };
}

export function convertProgramToNextCycleForShell(options) {
    const current = options?.program;
    if (!current || current.engineSource !== 'pursuit-next')
        throw new NextShellAdapterError('NEXT_CYCLE_CONVERSION_UNSUPPORTED', 'Only a current Pursuit program can be turned into a training cycle.');
    if (current.cycleId)
        throw new NextShellAdapterError('NEXT_CYCLE_CONVERSION_ALREADY_LINKED', 'This program already belongs to a training cycle.');
    if (current.config?.endless)
        throw new NextShellAdapterError('NEXT_CYCLE_CONVERSION_ENDLESS', 'Endless programs do not have a block boundary. Switch to a fixed-length block before creating a cycle.');
    const source = captureShellBaseProgram(current, options.legacyExercises);
    const sourceRequest = current.nextEngine?.baseRequest ?? current.nextEngine?.request;
    if (!source || !sourceRequest)
        throw new NextShellAdapterError('NEXT_CYCLE_CONVERSION_SOURCE_MISSING', 'This program is missing the engine snapshot needed to build future cycle blocks safely.');
    const templateId = options.templateId;
    const isCustom = templateId === 'custom';
    const template = isCustom ? { id: 'custom', name: 'Custom cycle' } : cycleTemplates().find(t => t.id === templateId);
    if (!template)
        throw new NextShellAdapterError('NEXT_CYCLE_TEMPLATE_INVALID', 'Choose a supported training cycle before converting this program.');
    const currentWeeks = Math.max(1, Math.round(Number(current.config?.weeks || current.weeks) || 4));
    const specs = isCustom ? customFutureCycleSpecs(options.blocks, currentWeeks) : blocksForCycleTemplate(templateId);
    const goal = isCustom ? sourceRequest.goal.type : goalForCycleTemplate(templateId);
    const sourceIndex = specs.findIndex(spec => spec.phase === source.phase);
    const currentSpec = !isCustom && sourceIndex >= 0
        ? { ...specs[sourceIndex], weeks: currentWeeks }
        : { label: current.blockLabel || phaseLabel(source.phase) || 'Current block', weeks: currentWeeks, phase: source.phase };
    const futureSpecs = !isCustom && sourceIndex >= 0 ? specs.slice(sourceIndex + 1) : specs;
    if (!futureSpecs.length)
        throw new NextShellAdapterError('NEXT_CYCLE_CONVERSION_NO_FUTURE_BLOCKS', 'That cycle path has no later phase after the current program. Choose a different cycle path.');
    const planned = [currentSpec, ...futureSpecs];
    const seed = (options.seed ?? current.seed ?? Math.max(1, Math.floor(Date.now() % 2147483647))) >>> 0;
    const makeId = options.makeId ?? (() => `next-cycle-${Math.random().toString(36).slice(2, 10)}`);
    const cid = makeId();
    const cycleName = String(options.name || current.name || template.name || 'Training Cycle').trim() || 'Training Cycle';
    const baseRequest = clone(sourceRequest);
    if (Array.isArray(options.equipment)) {
        const gymRequest = shellConfigToNextRequest({ ...current.config, equipment: options.equipment }, options.banned ?? [], options.legacyExercises, seed);
        baseRequest.equipment = gymRequest.equipment;
        baseRequest.preferences = { ...baseRequest.preferences,
            avoidedExercises: [...new Set([...(baseRequest.preferences?.avoidedExercises || []), ...gymRequest.preferences.avoidedExercises])] };
    }
    baseRequest.goal = { ...(baseRequest.goal ?? {}), type: goal };
    const baseConfig = {
        ...(clone(current.config || {})),
        ...(Array.isArray(options.equipment) ? { equipment: [...options.equipment] } : {}),
        name: cycleName,
        goal: goal === 'mixed' ? 'both' : goal,
        endless: false,
        cyclePeriodization: true,
        cycleTemplate: templateId,
        cycleAdapt: !!options.adaptBetweenBlocks
    };

    const currentLegacy = clone(current);
    currentLegacy.cycleId = cid;
    currentLegacy.cycleIndex = 0;
    currentLegacy.blockLabel = currentSpec.label || phaseLabel(source.phase) || 'Current block';
    currentLegacy.blockNote = `${phaseLabel(source.phase)} · ${currentWeeks} weeks · converted from standalone program`;
    currentLegacy.config = { ...(currentLegacy.config || {}), endless: false, cyclePeriodization: true };
    attachBlockContext(
        currentLegacy,
        source,
        current.nextEngine?.request ?? blockRequest(baseRequest, currentSpec.phase),
        baseRequest,
        {
            templateId,
            plannedIndex: 0,
            blockIndex: 0,
            label: currentLegacy.blockLabel,
            weeks: currentWeeks,
            phase: source.phase,
            preview: false,
            adaptBetweenBlocks: !!options.adaptBetweenBlocks,
            convertedFromStandalone: true
        }
    );

    const blocks = [currentLegacy], selectedSpecs = [currentSpec], splitDecisions = [null];
    let previous = source;
    for (let i = 1; i < planned.length; i++) {
        const spec = planned[i];
        // A protected Week 1 copy must initially realize the saved forecast
        // topology. Keep the authored adaptive roadmap unchanged: this is a
        // generation constraint for the reviewed copy, not a phase override
        // persisted into plannedBlocks or a change to future coaching policy.
        const restartTopology = options.restartTopology?.[i - 1];
        const generationSpec = restartTopology ? { ...spec, ...restartTopology } : spec;
        const chosen = chooseOptimizedCycleBlock(generationSpec, baseConfig, !!options.adaptTrainingSplit, candidateSpec => {
            let request = requestForBlock(baseRequest, baseConfig, candidateSpec, options.legacyExercises);
            if (!requiresExerciseRebuild(previous,candidateSpec,!!options.adaptBetweenBlocks,baseConfig))
                request=requestForLockedConversion(request,baseRequest,previous,candidateSpec);
            // The historical conversion transition can underfill an authored
            // Legs day when the fresh custom roster has many movements.
            // Use the same capacity-aware search as ordinary legacy future
            // generation; keep all existing continuity/volume checks.
            if(i===1&&current.custom===true&&current.optimizedCopyOf?.sourceCycleId&&
                source.phase==='hypertrophy_accumulation'&&candidateSpec.phase==='strength_accumulation'&&
                requiresExerciseRebuild(previous,candidateSpec,!!options.adaptBetweenBlocks,baseConfig)){
                const snapshot=captureShellVolumeSnapshot(current,currentWeeks,options.legacyExercises);
                if(!snapshot||snapshot.missing)throw new NextShellAdapterError('NEXT_CYCLE_REALIZED_PRIOR_MISSING','The freshly reviewed custom entry is missing executable prescriptions.');
                const generators=[
                    () => {const attempt=authoredStrengthCapacityAttempt(request,baseConfig,candidateSpec,snapshot,current.days,previous);
                        return {program:attempt.result.program,request:attempt.request};},
                    () => buildCyclePhaseTransition(previous,request,candidateSpec,baseConfig,true)
                ];
                const alternatives=[];
                let firstError, matchedCalendar=null;
                for(const generate of generators){
                    try{
                        const transition=generate();
                        // The matched-roster candidate needs a calendar, not a
                        // previously accepted candidate. Keep it independently
                        // eligible even if the preliminary guard rejects both.
                        if(transition.program.audit.result==='pass')matchedCalendar??=transition.program;
                        const next=protectStrengthEntry(previous,transition.program,candidateSpec,transition.request,snapshot,false);
                        checkRequestedPractice(next,candidateSpec,transition.request);
                        if(next.audit.result==='pass')alternatives.push({next,request:transition.request,previous,explicitRosterAlternatives:true});
                    }catch(error){
                        if(!(error instanceof NextShellAdapterError))throw error;
                        firstError??=error;
                    }
                }
                // Retarget the actual reviewed custom exit onto a compatible
                // generated calendar; retain original topology/time constraints.
                // All alternatives must pass the same executable finalist audit.
                if(matchedCalendar){
                    try{
                        const matched=retargetMatchedPhase(matchedCalendar,previous,snapshot.sessions,request,candidateSpec.phase,candidateSpec.weeks);
                        if(matched){
                            const next=protectStrengthEntry(previous,matched,candidateSpec,request,snapshot,false);
                            checkRequestedPractice(next,candidateSpec,request);
                            if(next.audit.result==='pass')alternatives.push({next,request,previous,explicitRosterAlternatives:true});
                        }
                    }catch(error){
                        if(!(error instanceof NextShellAdapterError))throw error;
                        firstError??=error;
                    }
                }
                if(!alternatives.length)throw firstError??new NextShellAdapterError('NEXT_CYCLE_BLOCK_REJECTED','No legal strength transition for the retained cycle split.');
                return alternatives;
            }
            const transition = buildCyclePhaseTransition(previous, request, candidateSpec, baseConfig, !!options.adaptBetweenBlocks);
            request = transition.request;
            let next = transition.program;
            next = protectStrengthEntry(previous, next, candidateSpec, request);
            checkRequestedPractice(next, candidateSpec, request);
            return { next, request, previous };
        }, options.adaptBetweenBlocks ? { previousShell: blocks[i - 1],
            legacyExercises: options.legacyExercises, baseRequest } : null);
        let { next, request: targetRequest, spec: selectedSpec, decision } = chosen;
        const canReviewRoster=requiresExerciseRebuild(previous,selectedSpec,!!options.adaptBetweenBlocks,baseConfig);
        if(canReviewRoster&&!chosen.rosterReviewed)next=reviewRebuildableCycleBlock(next,targetRequest,previous,spec.weeks,captureShellVolumeSnapshot(blocks[i-1],Math.max(1,Number(blocks[i-1].config?.weeks??blocks[i-1].weeks)||1),options.legacyExercises),!chosen.explicitRosterAlternatives);
        selectedSpecs.push(selectedSpec);
        splitDecisions.push(decision);
        if (next.audit.result !== 'pass')
            throw new NextShellAdapterError('NEXT_CYCLE_BLOCK_REJECTED', `Pursuit Engine ${next.engineVersion} rejected ${spec.label}.`, next.audit);
        const cfg = legacyBlockConfig(blockConfigForSpec(baseConfig, selectedSpec), spec.phase, spec.weeks, `${cycleName} · ${spec.label}`);
        let legacy = nextProgramToShellProgram(next, cfg, options.legacyExercises, makeId);
        legacy.cycleId = cid;
        attachBlockContext(legacy, next, targetRequest, baseRequest, {
            templateId,
            plannedIndex: i,
            blockIndex: i,
            label: spec.label,
            weeks: spec.weeks,
            phase: spec.phase,
            preview: true,
            adaptBetweenBlocks: !!(options.adaptBetweenBlocks || changesWeek(selectedSpec)),
            splitDecision: decision,
            convertedFromStandalone: true
        });
        legacy = finalizeCycleBlockVolume(legacy, options.legacyExercises, canReviewRoster, blocks[i - 1]);
        if (i > 0) attachWorkingWeekTransition(blocks[i - 1], legacy, decision, options.legacyExercises);
        attachRealizedCycleQuality(legacy, decision, options.legacyExercises);
        if(canReviewRoster)assertRebuildableCycleWeeks(legacy,options.legacyExercises);
        blocks.push(legacy);
        previous = legacy.nextEngine.program;
    }

    const cycle = {
        id: cid,
        name: cycleName,
        templateId,
        createdAt: Date.now(),
        seed,
        engineV: 33,
        engineSource: 'pursuit-next',
        engineSourceVersion: currentLegacy.engineSourceVersion || source.engineVersion || '0.62.0',
        adaptExercises: !!options.adaptBetweenBlocks,
        adaptTrainingSplit: !!options.adaptTrainingSplit,
        blockIds: blocks.map(block => block.id),
        blockMeta: planned.map((spec, i) => ({
            label: spec.label,
            note: i === 0 ? `${phaseLabel(source.phase)} · ${currentWeeks} weeks · existing program` : `${phaseLabel(spec.phase)} · ${spec.weeks} weeks`,
            goal: phaseGoal(spec.phase),
            weeks: i === 0 ? currentWeeks : spec.weeks,
            phase: i === 0 ? source.phase : spec.phase,
            ...(selectedSpecs[i].split ? { split: selectedSpecs[i].split } : {}), ...(selectedSpecs[i].days ? { days: selectedSpecs[i].days } : {}),
            ...(spec.priorityLift ? { priorityLift: spec.priorityLift, frequency: spec.frequency } : {}),
            splitDecision: splitDecisions[i],
            id: blocks[i].id,
            plannedIndex: i,
            preview: i > 0
        })),
        activeBlock: 0,
        advance: 'manual',
        onComplete: 'end',
        startedAt: Date.now(),
        done: false,
        nextEngineCycle: {
            schemaVersion: 1,
            templateId,
            goal,
            adaptBetweenBlocks: !!options.adaptBetweenBlocks,
            adaptTrainingSplit: !!options.adaptTrainingSplit,
            baseRequest: clone(baseRequest),
            baseConfig: clone(baseConfig),
            previewRevision: 1,
            plannedBlocks: clone(planned),
            recoveryInsertions: 0,
            convertedFromProgramId: current.id
        }
    };
    return { cycle, currentProgram: currentLegacy, blocks: blocks.slice(1), allBlocks: blocks, baseRequest };
}

function requestForAdvance(cycle, current, target, weeks, analysis, spec) {
    const base = (cycle?.nextEngineCycle?.baseRequest ?? current?.nextEngine?.baseRequest);
    if (!base)
        throw new NextShellAdapterError('NEXT_CYCLE_REQUEST_MISSING', 'Next cycle is missing its immutable request snapshot.');
    // Recovery follows the active week, while its training preferences still derive
    // from the immutable baseline rather than compounding the last block's fatigue model.
    const phaseRequest = target === 'recovery'
        ? requestForBlock(base, current.config, { phase: target, split: current.nextEngine.program.split.family, days: current.days.length }, [])
        : requestForBlock(base, cycle?.nextEngineCycle?.baseConfig ?? current.config, spec ?? { phase: target }, []);
    let request = requestWithAthleteResponse(carryForwardAvoidedExercises(phaseRequest, current?.nextEngine?.request, analysis), analysis.athleteResponse);
    if (target === 'recovery' || analysis.classification === 'fatigue_limited' || analysis.recovery.status === 'deload_recommended') {
        request.schedule = { days: request.schedule.days.map(day => ({ ...day, targetExercises: day.targetExercises === undefined ? undefined : Math.max(2, day.targetExercises - Math.max(1, Math.ceil(day.targetExercises * .2))) })) };
        request.preferences = { ...(request.preferences ?? {}), responseCapacityScale: Math.min(request.preferences?.responseCapacityScale ?? 1, target === 'recovery' ? .72 : .82) };
    }
    void weeks;
    return request;
}
function buildAdaptedBlock(current, cycle, target, weeks, label, analysis, legacyExercises, makeId, existingId, spec) {
    const source = captureShellBaseProgram(current, legacyExercises);
    if (!source)
        throw new NextShellAdapterError('NEXT_CYCLE_SOURCE_MISSING', 'Current cycle block is missing its engine source snapshot.');
    const baseCfg = target === 'recovery' ? current.config : cycle?.nextEngineCycle?.baseConfig ?? current.config;
    const chosen = chooseOptimizedCycleBlock(spec ?? { phase: target, weeks }, baseCfg,
        target !== 'recovery' && !!cycle?.nextEngineCycle?.adaptTrainingSplit, candidateSpec => {
        let request = requestForAdvance(cycle, current, target, weeks, analysis, candidateSpec);
        if(cycle?.nextEngineCycle?.convertedFromProgramId && !requiresExerciseRebuild(source,candidateSpec,!!cycle?.nextEngineCycle?.adaptBetweenBlocks,baseCfg))
            request=requestForLockedConversion(request,cycle.nextEngineCycle.baseRequest,source,candidateSpec);
        const transition = buildCyclePhaseTransition(source, request, candidateSpec, baseCfg,
            !!cycle?.nextEngineCycle?.adaptBetweenBlocks, {
                successfulExerciseIds: analysis.successfulExerciseIds,
                protectedExerciseIds: analysis.protectedExerciseIds,
                replaceExerciseIds: analysis.replaceExerciseIds,
                techniqueLimitedExerciseIds: analysis.techniqueLimitedExerciseIds,
                fatigueLimitedExerciseIds: analysis.fatigueLimitedExerciseIds,
                progressionEvidenceByExercise: analysis.progressionEvidenceByExercise
            }, target, weeks);
        request = transition.request;
        let next = transition.program;
        if (target !== 'recovery' && spec) next = protectStrengthEntry(source, next, candidateSpec, request);
        checkRequestedPractice(next, candidateSpec, request);
        return { next, request, previous: source };
    }, cycle?.nextEngineCycle?.adaptBetweenBlocks
        ? { previousShell: current, legacyExercises, baseRequest: cycle.nextEngineCycle.baseRequest } : null);
    let { request, next, spec: selectedSpec, decision } = chosen;
    const canReviewRoster=requiresExerciseRebuild(source,selectedSpec,!!cycle?.nextEngineCycle?.adaptBetweenBlocks,baseCfg);
    if(canReviewRoster&&!chosen.rosterReviewed)next=reviewRebuildableCycleBlock(next,request,source,weeks,captureShellVolumeSnapshot(current,Math.max(1,Number(current.config?.weeks??current.weeks)||1),legacyExercises));
    if (next.audit.result !== 'pass')
        throw new NextShellAdapterError('NEXT_CYCLE_ADAPT_REJECTED', `Pursuit Engine ${next.engineVersion} could not safely prepare ${label}.`, next.audit);
    const cfg = legacyBlockConfig(blockConfigForSpec(baseCfg, selectedSpec), target, weeks, `${cycle.name} · ${label}`);
    const idFactory = existingId ? () => existingId : makeId;
    const legacy = nextProgramToShellProgram(next, cfg, legacyExercises, idFactory);
    legacy.cycleId = cycle.id;
    const plannedIndex = target === 'recovery' ? null : (cycle.blockMeta?.find((m) => m.id === existingId)?.plannedIndex ?? null);
    attachBlockContext(legacy, next, request, cycle.nextEngineCycle.baseRequest, { templateId: cycle.templateId, plannedIndex, blockIndex: cycle.activeBlock + 1, label, weeks, phase: target, preview: false, adaptBetweenBlocks: !!cycle.adaptExercises, splitDecision: decision, adaptedFrom: current.id });
    legacy.nextEngine.priorBlock = { programId: current.id, phase: source.phase, workouts: analysis.workoutCount, classification: analysis.classification, recovery: analysis.recovery.status };
    legacy.nextEngine.historySummary = { positive: analysis.positiveDecisionCount, negative: analysis.negativeDecisionCount, successfulExercises: analysis.successfulExerciseIds.length, ignoredLegacyExerciseIds: analysis.ignoredLegacyExerciseIds };
    const finalized = finalizeCycleBlockVolume(legacy, legacyExercises, canReviewRoster, current);
    attachWorkingWeekTransition(current, finalized, decision, legacyExercises);
    attachRealizedCycleQuality(finalized, decision, legacyExercises);
    if(canReviewRoster)assertRebuildableCycleWeeks(finalized,legacyExercises);
    return finalized;
}
export function advanceNextCycleForShell(options) {
    let cycle = options.cycle;
    const current = options.activeProgram;
    if (cycle?.engineSource !== 'pursuit-next' || current?.engineSource !== 'pursuit-next')
        throw new NextShellAdapterError('NOT_NEXT_ENGINE_CYCLE', 'This cycle is not owned by Pursuit Next.');
    const autoCoach = cycle.nextEngineCycle?.autoCoach?.version===1 && cycle.onComplete==='loop';
    if (autoCoach && cycle.done)
        throw new NextShellAdapterError('NEXT_AUTO_COACH_ALREADY_COMPLETE','This round has already completed. Open the active round instead.');
    const active = Number(cycle.activeBlock) || 0;
    if (cycle.blockIds?.[active] !== current.id)
        throw new NextShellAdapterError('NEXT_CYCLE_ACTIVE_MISMATCH', 'The active cycle block does not match the program being completed.');
    // Display-unit changes do not rewrite old issued prescriptions. Apply the
    // current saved program's explicitly selected unit to future Auto Coach
    // generation only, preserving the original goals and physical load inventory.
    const baseline = cycle.nextEngineCycle;
    const unit = current.config?.unit;
    if (autoCoach && ['lb','kg'].includes(unit) && baseline?.baseConfig && baseline?.baseRequest?.equipment
        && (baseline.baseConfig.unit !== unit || baseline.baseRequest.equipment.loading?.unit !== unit)) {
        const baseConfig = { ...baseline.baseConfig, unit,
            ...(baseline.baseConfig.loadingInventory ? { loadingInventory:loadingInventoryInUnit(baseline.baseConfig.loadingInventory,unit) } : {}) };
        const baseRequest = { ...baseline.baseRequest, equipment:{ ...baseline.baseRequest.equipment,
            loading:loadingInventoryInUnit(baseline.baseRequest.equipment.loading,unit) } };
        cycle = { ...cycle, nextEngineCycle:{ ...baseline,baseConfig,baseRequest } };
    }
    const analysis = analyzeShellHistoryForNextEngine(current, options.history, options.legacyExercises);
    if (!analysis.readyForNextBlock) {
        const coverage = analysis.plannedDayCoverage;
        const reason = coverage?.missingDayIds.length
            ? `Logged working sets cover ${coverage.observedDays} of ${coverage.requiredDays} planned training days. Train the remaining days before changing blocks; extra repeats do not replace missing days.`
            : `Pursuit Engine ${current.engineSourceVersion || 'Next'} needs more completed work before this block can advance.`;
        throw new NextShellAdapterError('NEXT_CYCLE_NOT_READY', reason,
            { workouts: analysis.workoutCount, recovery: analysis.recovery, cycleState: analysis.cycleState });
    }
    const planned = cycle?.nextEngineCycle?.plannedBlocks ?? [];
    const currentMeta = cycle.blockMeta?.[active] ?? {};
    const isRecovery = currentMeta.phase === 'recovery';
    const nextPlannedIndex = isRecovery ? currentMeta.resumePlannedIndex : Number(currentMeta.plannedIndex) + 1;
    const terminal = Number.isInteger(nextPlannedIndex) && nextPlannedIndex === planned.length;
    if (autoCoach && (!Number.isInteger(nextPlannedIndex)||nextPlannedIndex<0||nextPlannedIndex>planned.length||!planned.length))
        throw new NextShellAdapterError('NEXT_CYCLE_INCOMPLETE','The active Auto Coach round has an invalid phase index. Nothing changed.');
    if ((!Number.isInteger(nextPlannedIndex) || nextPlannedIndex >= planned.length) && !autoCoach) {
        return { cycle: { ...cycle, done: true, completedAt: Date.now() }, analysis, insertedRecovery: false, done: true };
    }
    let targetSpec = planned[nextPlannedIndex];
    const fatigue = analysis.classification === 'fatigue_limited' || analysis.recovery.status === 'deload_recommended';
    if (fatigue && !isRecovery) {
        const recovery = buildAdaptedBlock(current, cycle, 'recovery', 1, 'Recovery', analysis, options.legacyExercises, options.makeId);
        const insertAt = active + 1;
        const blockIds = [...cycle.blockIds];
        blockIds.splice(insertAt, 0, recovery.id);
        const blockMeta = [...cycle.blockMeta];
        blockMeta.splice(insertAt, 0, { id: recovery.id, label: 'Recovery', note: 'Inserted from real workout-history fatigue evidence before the next planned phase.', goal: 'both', weeks: 1, phase: 'recovery', plannedIndex: null, resumePlannedIndex: nextPlannedIndex, preview: false, inserted: true });
        recovery.cycleIndex = insertAt;
        const updated = { ...cycle, blockIds, blockMeta, activeBlock: insertAt, nextEngineCycle: { ...cycle.nextEngineCycle, recoveryInsertions: Number(cycle.nextEngineCycle?.recoveryInsertions || 0) + 1 } };
        return { cycle: updated, nextProgram: recovery, analysis, insertedRecovery: true, done: false };
    }
    if (isRecovery && (analysis.recovery.status !== 'normal' || analysis.cycleState.status !== 'review_eligible')) {
        throw new NextShellAdapterError('NEXT_CYCLE_RECOVERY_NOT_READY', 'Recovery has not produced enough favorable evidence to resume the planned cycle.', { recovery: analysis.recovery, cycleState: analysis.cycleState });
    }
    if (autoCoach && terminal) {
        // A terminal fatigue signal inserts the ordinary recovery block above;
        // recovery must be ready before a new round is built. Only a complete,
        // audited successor is returned alongside the completed predecessor.
        let successorSource=cycle;
        if(cycle.nextEngineCycle.pendingPreferences) {
            const {config,request,settings}=autoCoachEditedRequest(cycle,cycle.nextEngineCycle.pendingPreferences,options.legacyExercises);
            successorSource={...cycle,adaptTrainingSplit:settings.adaptTrainingSplit,nextEngineCycle:{...cycle.nextEngineCycle,
                baseConfig:config,baseRequest:request,adaptTrainingSplit:settings.adaptTrainingSplit}};
        }
        const repeat=repeatCycleOptions(successorSource);
        // A newly consented edit wins; otherwise carry the original entry
        // policy across rounds. Older saves safely retain their concrete split.
        repeat.config.split=cycle.nextEngineCycle.pendingPreferences?.split
            ?? cycle.nextEngineCycle.autoCoach.splitPreference ?? repeat.config.split;
        const continued=buildAutoCoachCycle({...repeat,templateId:'auto_coach',legacyExercises:options.legacyExercises,
            makeId:options.makeId,seed:((Math.imul(cycle.seed??1,1664525)+1013904223)>>>0)||1}, {cycle:successorSource,current,analysis});
        const occupied=new Set([cycle.id,...cycle.blockIds,...options.history.map(e=>e.programId)]);
        const newIds=[continued.cycle.id,...continued.blocks.map(b=>b.id)];
        if (new Set(newIds).size!==newIds.length||newIds.some(id=>occupied.has(id)))
            throw new NextShellAdapterError('NEXT_CYCLE_INCOMPLETE','The next Auto Coach round reused a saved identity. Nothing changed.');
        return {cycle:{...cycle,done:true,completedAt:Date.now()},continuation:continued,analysis,insertedRecovery:false,done:true};
    }
    // Locate the prebuilt preview for the target planned index. A recovery insertion shifts its array index.
    const targetMetaIndex = cycle.blockMeta.findIndex((m, i) => i > active && m.plannedIndex === nextPlannedIndex);
    if (targetMetaIndex < 0)
        throw new NextShellAdapterError('NEXT_CYCLE_PREVIEW_MISSING', 'The next planned cycle block is missing its preview slot.');
    const existingId = cycle.blockIds[targetMetaIndex];
    if (options.history.some(entry => entry?.programId === existingId))
        throw new NextShellAdapterError('NEXT_CYCLE_PREVIEW_HAS_HISTORY', 'The upcoming Next cycle preview already has workout history, so it cannot be replaced safely. Remove or preserve that premature history before advancing.');
    // A peak is an optional expression of readiness, not a mandatory
    // template milestone. Only Auto Coach may revise the unissued preview.
    // Keep the calendar duration, selected lifts, goal and split policy;
    // ordinary custom/fixed cycles retain their authored phase.
    const deferPeak = autoCoach && targetSpec.phase==='peak' &&
        analysis.recovery.status==='watch';
    const phaseDecision = deferPeak ? {
        plannedPhase:'peak',selectedPhase:'strength_accumulation',
        reasonCode:'peak_deferred_recovery_watch',
        rationale:'Recent recovery evidence warrants caution. Continue strength development instead of moving into a peak.',
        recoveryStatus:analysis.recovery.status,workoutCount:analysis.workoutCount
    } : null;
    if(phaseDecision) targetSpec={...targetSpec,phase:phaseDecision.selectedPhase,label:'Strength development'};
    const adapted = buildAdaptedBlock(current, cycle, targetSpec.phase, targetSpec.weeks, targetSpec.label, analysis, options.legacyExercises, options.makeId, existingId, targetSpec);
    if(phaseDecision) {
        adapted.nextEngine.cycleTemplate.phaseDecision=phaseDecision;
        adapted.blockNote=[phaseDecision.rationale,adapted.blockNote].filter(Boolean).join(' ');
    }
    adapted.cycleIndex = targetMetaIndex;
    const blockMeta = cycle.blockMeta.map((m, i) => i === targetMetaIndex ? { ...m, preview: false, adaptedFrom: current.id,
        ...(phaseDecision?{phase:targetSpec.phase,label:targetSpec.label,goal:phaseGoal(targetSpec.phase),note:phaseDecision.rationale,phaseDecision}:{}),
        split: adapted.config?.split || m.split, days: adapted.config?.days || m.days,
        splitDecision: adapted.nextEngine?.cycleTemplate?.splitDecision || m.splitDecision } : m);
    const nextEngineCycle=phaseDecision?{...cycle.nextEngineCycle,
        plannedBlocks:planned.map((spec,index)=>index===nextPlannedIndex?{...targetSpec}:spec)}:cycle.nextEngineCycle;
    return { cycle: { ...cycle, activeBlock: targetMetaIndex, blockMeta, nextEngineCycle }, nextProgram: adapted, replaceProgramId: existingId, analysis, insertedRecovery: false, done: false };
}

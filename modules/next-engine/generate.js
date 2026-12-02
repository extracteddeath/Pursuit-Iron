import { validateEngineProgram } from './domain-contracts.js';
import { ENGINE_VERSION } from './config.js';
import { initialPhaseForGoal, phasePolicyFor } from './phase-policy.js';
import { createTrainingSetEvents } from './events.js';
import { deriveMuscleLedger } from './ledgers.js';
import { allocateTraining } from './allocator.js';
import { createStrengthConstructionContract } from './strength-construction-contract.js';
import { createMusclePrescriptions, createStrengthClaims, normalizeRequest } from './prescription.js';
import { finalizePlannedSession, optimizeSetupAwareSessionSequence, progressionForExercise, repsForPhase, restForExercise, rirForPhase, realizeSessions, realizeStrengthAnchors } from './realizer.js';
import { proposeExplicitFocusRepair } from './focus-intent.js';
import { evaluateFunctionalCoverage } from './functional-coverage.js';
import { proposeFunctionalCoverageRepairs } from './functional-coverage-repair.js';
import { createEngineContext, createTransactionalEvaluator, auditVector, compareCandidateQuality } from './engine-context.js';
import { armCoverageBias, evaluateArmCoverage } from './arm-coverage.js';
import { INTENT_MUSCLES, solveTopology } from './topology.js';
import { auditProgram, needsMixedStrengthPractice } from './arbiter.js';
import { assessWeeklyRecovery, optimizeWeeklyRecovery } from './weekly-recovery.js';
import { proposeRecoveryRedistributions } from './recovery-realization.js';
import { buildProgramExplainability } from './explainability.js';
import { reconcileRecoverableDose } from './dose-reconciliation.js';
import { spreadCompactNoviceStations } from './realizer-fragment-repair.js';
import { makePlanned } from './realizer-prescriptions.js';
import { avoidableExerciseOverlap } from './exercise-economy.js';
import { PUBLIC_REGION_MUSCLE, publicRegionMinimum, publicMevLedger, publicMevRequired, publicRegionContribution } from './public-mev.js';
/* Station spread (realizer-ranking sharedStationCrowding) is a preference: it moves a lift off a crowded cable or
   Smith station, which costs a changeover. When that tips a tight session over its time limit, build the plan again
   without it rather than refuse a plan that fits (measured: full gym, 2-day full body, 60 min). */
export function generateProgram(requestInput, options) {
    const first = generateProgramOnce(requestInput, options);
    const findings = first.program?.audit?.findings ?? [];
    if (first.program?.audit?.result === 'pass' || options?.noStationSpread || !findings.some(f => f?.code === 'TIME_LIMIT'))
        return first;
    const retry = generateProgramOnce(requestInput, { ...options, noStationSpread: true });
    return retry.program?.audit?.result === 'pass' ? retry : first;
}
function generateProgramOnce(requestInput, options) {
    const normalized = normalizeRequest(requestInput);
    const requestedPhase = options?.phase;
    const phase = requestedPhase == null ? initialPhaseForGoal(normalized.goal.type)
        : (typeof requestedPhase === 'string' ? requestedPhase.trim().toLowerCase() : '');
    const basePolicy = phasePolicyFor(phase);
    if (!basePolicy)
        throw new Error(`Unsupported training phase: ${requestedPhase}.`);
    const rawBlockWeeks = options?.blockWeeks;
    if (rawBlockWeeks !== undefined && (!Number.isFinite(rawBlockWeeks) || rawBlockWeeks <= 0))
        throw new Error('Block weeks must be a finite positive number.');
    const rawStyle = options?.progressionStyle;
    if (rawStyle !== undefined && typeof rawStyle !== 'string')
        throw new Error('Progression style must be a string.');
    const optionStyle = rawStyle === undefined ? undefined : rawStyle.trim().toLowerCase();
    if (optionStyle !== undefined && !['auto', 'double', 'dynamic', 'ladder', 'linear', 'wave', 'e1rm'].includes(optionStyle))
        throw new Error(`Unsupported progression style: ${rawStyle}.`);
    const policy = {
        ...basePolicy,
        // M189: block duration is part of progression-method selection. A four-week
        // intensification block should not start a wave that needs five+ weeks to justify itself.
        blockWeeks: rawBlockWeeks === undefined ? undefined : Math.max(1, Math.round(rawBlockWeeks)),
        requestedProgressionStyle: optionStyle ?? normalized.preferences?.progressionStyle
    };
    // Session-time cards describe available capacity, not a quota that must be filled. Experience and
    // phase determine how much of that capacity is likely productive. Advanced accumulation can use the
    // full target; novice/intermediate and lower-fatigue phases deliberately cap exercise count lower.
    const experienceCapacityMultiplier = normalized.athlete.experience === 'novice' ? .75 : normalized.athlete.experience === 'intermediate' ? .9 : 1;
    const experienceExerciseCap = normalized.athlete.experience === 'novice' ? 6 : normalized.athlete.experience === 'intermediate' ? 8 : 12;
    const responseCapacityMultiplier = normalized.preferences?.responseCapacityScale ?? 1;
    // A source-verified hypertrophy -> strength block may keep a similar
    // movement menu while heavier sets, intensity, RIR and rest change.
    // Do not multiply its exercise-count complexity budget by the
    // strength-volume taper: these are different programming variables.
    // This does not force any number of exercises: time, joint recovery,
    // equipment and actual dose audits still decide what can be used.
    // Standalone strength and genuine Peak retain their prior explicit
    // capacity policy. The caller supplies this ONLY during a supported
    // athlete-owned continuation with meaningful prior session variety.
    const continuityVariety = options?.preservePriorExerciseVariety === true &&
        phase === 'strength_accumulation';
    const phaseExerciseScale = continuityVariety ? 1 : policy.sessionCapacityMultiplier;
    const capacityMultiplier = phaseExerciseScale * experienceCapacityMultiplier * responseCapacityMultiplier;
    const split = normalized.preferences.lockedSplit ?? normalized.preferences.preferredSplit;
    // Full-body structures have a three-region identity (push + pull + lower). Phase tapering may cut
    // sets and accessories aggressively, but an exercise-count target below three is internally
    // contradictory and forces later structural repairs to look like capacity violations.
    const structuralExerciseFloor = ['full_body', 'full_body_patterns', 'strength_fb', 'texas', 'academy_prep'].includes(split ?? '') ? 3 : 2;
    const sized = capacityMultiplier === 1 && normalized.athlete.experience === 'advanced' ? normalized : {
        ...normalized,
        schedule: { days: normalized.schedule.days.map(day => ({
                ...day,
                targetExercises: day.targetExercises === undefined ? undefined : Math.max(structuralExerciseFloor, Math.min(experienceExerciseCap, Math.round(day.targetExercises * capacityMultiplier)))
            })) }
    };
    const request = options?.noStationSpread ? { ...sized, noStationSpread: true } : sized;
    const context = createEngineContext(request);
    const muscles = createMusclePrescriptions(request, phase);
    const strength = createStrengthClaims(request, phase);
    // Experimental construction-first comparison only. Ordinary callers
    // never pass this option; do not persist observed history or modify the
    // normalized request. Recompute from effective request for every seed.
    const strengthConstruction=phase==='strength_accumulation'&&options?.strengthConstructionPrior
        ?createStrengthConstructionContract(request,options.strengthConstructionPrior):null;
    const constructionOptions=strengthConstruction?{strengthConstruction}:{};
    const provisionalAllocation = allocateTraining(request, muscles, strength, phase,constructionOptions);
    const provisionalTopology = solveTopology(request, provisionalAllocation.allocations);
    const hasStrengthAnchors = provisionalAllocation.allocations.some(a => a.kind === 'lift');
    const strengthBaseline = hasStrengthAnchors ? realizeStrengthAnchors(provisionalTopology.sessions, request, phase, {
        blockWeeks: policy.blockWeeks, requestedProgressionStyle: policy.requestedProgressionStyle
    }) : undefined;
    const allocation = strengthBaseline
        ? allocateTraining(request, muscles, strength, phase, { ...constructionOptions,strengthBaseline })
        : provisionalAllocation;
    // Muscle dose can change after actual anchor accounting, but split identity/day contracts cannot:
    // otherwise a different topology could select different strength variants and reintroduce the same
    // circular projection error. Rebuild the chosen seed with residual muscle allocations only.
    const topology = strengthBaseline
        ? solveTopology(request, allocation.allocations, { seed: provisionalTopology.seed })
        : provisionalTopology;
    const realized = realizeSessions(topology.sessions, request, allocation.targetDose, allocation.directTargetDose, phase, {
        ...(strengthBaseline ? { strengthAnchors: strengthBaseline.anchors } : {}),
        blockWeeks: policy.blockWeeks,
        requestedProgressionStyle: policy.requestedProgressionStyle
    });
    const assembleRaw = (sessions) => {
        const recovery = optimizeWeeklyRecovery(sessions, request);
        const scheduled = recovery.sessions;
        const events = createTrainingSetEvents(scheduled, request.customExercises);
        const muscleLedger = deriveMuscleLedger(events);
        const base = {
            schemaVersion: 1,
            id: `program-${request.seed}`,
            engineVersion: ENGINE_VERSION,
            seed: request.seed,
            phase,
            split: { family: topology.family, displayName: topology.displayName },
            sessions: scheduled,
            events,
            muscleLedger,
            rationale: [...allocation.decisions, ...topology.rationale],
            customExerciseSnapshots: request.customExercises.length ? request.customExercises.map(ex => structuredClone(ex)) : undefined
        };
        return { base, audit: auditProgram(base, request, { skipRecoveryRealization: true }) };
    };
    const transaction = createTransactionalEvaluator(assembleRaw);
    const assemble = sessions => transaction.evaluate(sessions);
    // Explicit focus repair is transactional per session. A named Squat/Bench/Deadlift/Press day should
    // keep the corresponding lift when the swap/addition is compatible, but one difficult repair is never
    // allowed to veto valid repairs on the rest of the week or turn a valid program into repair/reject.
    let accepted = [...realized];
    let assembled = assemble(accepted);
    accepted = [...assembled.base.sessions];
    for (let index = 0; index < accepted.length; index++) {
        const proposal = proposeExplicitFocusRepair(accepted[index], request, phase);
        if (proposal === accepted[index])
            continue;
        const next = [...accepted];
        next[index] = proposal;
        const checked = assemble(next);
        if (checked.audit.result === 'pass') {
            accepted = [...checked.base.sessions];
            assembled = checked;
        }
    }
    // M65 functional coverage repair is transactional just like explicit-focus repair. Selection scoring
    // normally provides complementary functions up front; this layer closes the small set of cases where
    // a valid high-dose week crosses the diversity threshold only after protected strength/focus work is
    // realized. Never weaken the audit: propose conservative changes, then accept only a full-program
    // audit improvement with no new critical findings.
    const exerciseMap = context.exerciseMap;
    const auditCounts = (audit) => {
        const vector = auditVector(audit);
        return { critical: vector.critical, major: vector.major, warnings: vector.warning };
    };
    for (let guard = 0; guard < 8; guard++) {
        const coverage = evaluateFunctionalCoverage(assembled.base.sessions, request, exerciseMap);
        const target = coverage.findings.find(f => f.severity === 'major');
        if (!target)
            break;
        const baselineCounts = auditCounts(assembled.audit);
        let best = null;
        for (const proposal of proposeFunctionalCoverageRepairs(assembled.base.sessions, target, request, phase)) {
            const checked = assemble(proposal);
            const counts = auditCounts(checked.audit);
            if (counts.critical > baselineCounts.critical || counts.major > baselineCounts.major)
                continue;
            const candidateCoverage = evaluateFunctionalCoverage(checked.base.sessions, request, exerciseMap);
            const remaining = candidateCoverage.findings.length;
            const targetGone = !candidateCoverage.findings.some(f => f.code === target.code);
            if (!targetGone)
                continue;
            const improves = counts.major < baselineCounts.major || (counts.major === baselineCounts.major && remaining < coverage.findings.length);
            if (!improves)
                continue;
            const quality = auditVector(checked.audit, remaining);
            if (!best || compareCandidateQuality(quality, best.quality) < 0) {
                best = { checked, quality, critical: counts.critical, major: counts.major, warnings: counts.warnings, coverageFindings: remaining };
            }
            if (counts.critical === 0 && counts.major === 0 && remaining === 0)
                break;
        }
        if (!best)
            break;
        assembled = best.checked;
        accepted = [...assembled.base.sessions];
    }
    // Weekday reassignment (M56) can only solve recovery conflicts that are removable by permutation.
    // When the best valid weekday map still leaves a hard collision, test conservative dose-neutral
    // assistance transfers. Every accepted move must improve the recovery objective AND pass the same
    // full runtime audit as an ordinary generated program, so split identity, time, MEV/MRV, sequencing,
    // equipment and strength-anchor contracts remain authoritative.
    const nonRecoveryFindingCounts = (audit) => {
        const counts = new Map();
        for (const finding of audit.findings) {
            if (finding.code === 'COACH_RECOVERY_REALIZATION_AVOIDABLE')
                continue;
            const key = `${finding.severity}:${finding.code}`;
            counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        return counts;
    };
    const warningProfileNoWorse = (candidate, baseline) => {
        const allowed = nonRecoveryFindingCounts(baseline), actual = nonRecoveryFindingCounts(candidate);
        for (const [key, count] of actual)
            if (count > (allowed.get(key) ?? 0))
                return false;
        return true;
    };
    for (let guard = 0; guard < 8; guard++) {
        const current = assessWeeklyRecovery(assembled.base.sessions, request);
        // M64 also polishes non-hard adjacent recovery pressure. The weekly day assignment is already
        // globally optimal for the current session contents; if a dose-neutral accessory transfer can
        // reduce the remaining recovery score without worsening any audit dimension, take it.
        if (current.hardCollisions === 0 && current.score <= .0001)
            break;
        let best = null;
        const proposals = proposeRecoveryRedistributions(assembled.base.sessions, request);
        for (const proposal of proposals) {
            const checked = assemble(proposal.sessions);
            if (checked.audit.result !== 'pass' || !warningProfileNoWorse(checked.audit, assembled.audit))
                continue;
            const recovery = assessWeeklyRecovery(checked.base.sessions, request);
            const improves = recovery.hardCollisions < current.hardCollisions || (recovery.hardCollisions === current.hardCollisions && recovery.score < current.score - .0001);
            if (!improves)
                continue;
            if (!best || recovery.hardCollisions < best.hard || (recovery.hardCollisions === best.hard && recovery.score < best.score - .0001))
                best = { checked, hard: recovery.hardCollisions, score: recovery.score };
            if (recovery.hardCollisions === 0 && recovery.score === 0)
                break;
        }
        if (!best)
            break;
        assembled = best.checked;
        accepted = [...assembled.base.sessions];
    }
    // Arm-function reconciliation must run after every late program-level mutation, not only inside
    // realization. M69 repaired initial exercise selection, but recovery/coverage transactions could
    // still leave an adaptive Strength/Peak block with wrist flexion and no wrist extension (or one curl
    // bias only). The arbiter correctly rejected those blocks. Close the loop transactionally here:
    // prefer a one-set dose-neutral swap within the same muscle, then a one-set add only when it fits the
    // session clock. Every proposal is rebuilt and re-audited; no finding is suppressed or downgraded.
    // Candidate repair may only draw from certified automatic selections;
    // manual-only provisional variants remain addressable in the full map.
    const exerciseCatalog = context.automaticCatalog;
    const armBiasForCode = (code) => code === 'ARM_BICEPS_BIAS_MISSING' ? 'biceps_bias' :
        code === 'ARM_BRACHIALIS_BIAS_MISSING' || code === 'ARM_BRACHIORADIALIS_UNDERSERVED' ? 'brachialis_bias' :
            code === 'WRIST_FLEXION_MISSING' ? 'wrist_flexion' :
                code === 'WRIST_EXTENSION_MISSING' ? 'wrist_extension' : null;
    const armMuscle = (bias) => bias === 'biceps_bias' || bias === 'brachialis_bias' ? 'biceps' : 'forearms';
    const equipmentEligibleForSession = (def, session) => {
        if (!context.equipmentEligible(def, session.day))
            return false;
        const day = context.scheduleDay(session.day);
        if (def.flags.barbell) {
            const max = day.maxBarbellMovements ?? request.restrictions.maxBarbellMovementsPerDay;
            const used = session.exercises.filter(ex => exerciseMap.get(ex.exerciseId)?.flags.barbell).length;
            if (used >= max)
                return false;
        }
        return true;
    };
    const plannedArmExercise = (def) => ({
        exerciseId: def.id, name: def.name, role: 'hypertrophy_isolation', sets: 1,
        prescription: { reps: repsForPhase(def, 'hypertrophy_isolation', policy), rir: rirForPhase('hypertrophy_isolation', policy), restSeconds: restForExercise('hypertrophy_isolation', def) },
        progression: progressionForExercise(def, 'hypertrophy_isolation', policy, request.athlete.experience)
    });
    const armRepairProposals = (sessions, targetBias) => {
        const muscle = armMuscle(targetBias);
        const defs = exerciseCatalog.filter(def => armCoverageBias(def) === targetBias && !request.preferences.avoidedExercises?.includes(def.id))
            .sort((a, b) => (a.flags.barbell ? 1 : 0) - (b.flags.barbell ? 1 : 0) || b.suitability.hypertrophy - a.suitability.hypertrophy || a.setupCost - b.setupCost || a.id.localeCompare(b.id));
        const intentRank = (intent) => {
            const order = muscle === 'forearms' ? ['arms', 'shoulders_arms', 'limbs', 'pull', 'upper', 'back_day', 'full', 'strength_full'] : ['arms', 'shoulders_arms', 'pull', 'back_day', 'upper', 'limbs', 'full', 'strength_full'];
            const i = order.indexOf(intent);
            return i < 0 ? 99 : i;
        };
        const destinationIndexes = sessions.map((session, index) => ({ session, index }))
            .filter(x => (INTENT_MUSCLES[x.session.intent] ?? INTENT_MUSCLES.full).includes(muscle))
            .sort((a, b) => intentRank(a.session.intent) - intentRank(b.session.intent) || (b.session.maxMinutes - b.session.estimatedMinutes) - (a.session.maxMinutes - a.session.estimatedMinutes) || a.index - b.index);
        const proposals = [];
        for (const { session, index } of destinationIndexes) {
            for (const def of defs) {
                if (!equipmentEligibleForSession(def, session) || session.exercises.some(ex => ex.exerciseId === def.id))
                    continue;
                const added = plannedArmExercise(def);
                // First preserve weekly dose by moving one set from another direct exercise for the same arm
                // muscle. For wrists this naturally converts flexion-only work into a flexion/extension pair.
                const donors = session.exercises.map((exercise, exerciseIndex) => ({ exercise, exerciseIndex, def: exerciseMap.get(exercise.exerciseId) }))
                    .filter((x) => !!x.def && x.exercise.sets > 1)
                    .filter(x => {
                    const primary = Object.entries(x.def.muscles).find(([, c]) => c.role === 'primary')?.[0];
                    return primary === muscle && armCoverageBias(x.def) !== targetBias;
                })
                    .sort((a, b) => (a.exercise.role === 'primary_strength' ? 10 : a.exercise.role === 'secondary_strength' ? 5 : 0) - (b.exercise.role === 'primary_strength' ? 10 : b.exercise.role === 'secondary_strength' ? 5 : 0) || b.exercise.sets - a.exercise.sets || a.exercise.exerciseId.localeCompare(b.exercise.exerciseId));
                for (const donor of donors) {
                    const exercises = session.exercises.map((ex, i) => i === donor.exerciseIndex ? { ...ex, sets: ex.sets - 1 } : { ...ex });
                    exercises.push(added);
                    const finalized = finalizePlannedSession({ ...session, exercises, estimatedMinutes: 0 }, request);
                    if (finalized.estimatedMinutes > session.maxMinutes)
                        continue;
                    const next = sessions.map((s, i) => i === index ? finalized : s);
                    proposals.push(next);
                }
                // If no dose-neutral donor exists, allow the minimum one-set exposure only when genuine clock
                // capacity remains. The full arbiter still enforces MRV/MEV and every other global contract.
                const finalized = finalizePlannedSession({ ...session, exercises: [...session.exercises, added], estimatedMinutes: 0 }, request);
                if (finalized.estimatedMinutes <= session.maxMinutes)
                    proposals.push(sessions.map((s, i) => i === index ? finalized : s));
            }
        }
        return proposals;
    };
    for (let guard = 0; guard < 8; guard++) {
        const arm = evaluateArmCoverage(assembled.base.sessions, request, exerciseMap);
        const target = arm.findings.find(f => f.severity === 'major');
        if (!target)
            break;
        const bias = armBiasForCode(target.code);
        if (!bias)
            break;
        const baselineCounts = auditCounts(assembled.audit);
        let best = null;
        let bestRemaining = arm.findings.length;
        for (const proposal of armRepairProposals(assembled.base.sessions, bias)) {
            const checked = assemble(proposal);
            const counts = auditCounts(checked.audit);
            if (counts.critical > baselineCounts.critical || counts.major > baselineCounts.major)
                continue;
            const nextArm = evaluateArmCoverage(checked.base.sessions, request, exerciseMap);
            if (nextArm.findings.some(f => f.code === target.code && f.severity === 'major'))
                continue;
            const improves = counts.major < baselineCounts.major || (counts.major === baselineCounts.major && nextArm.findings.length < arm.findings.length);
            if (!improves)
                continue;
            if (!best || counts.major < auditCounts(best.audit).major || nextArm.findings.length < bestRemaining) {
                best = checked;
                bestRemaining = nextArm.findings.length;
            }
            if (counts.critical === 0 && counts.major === 0 && bestRemaining === 0)
                break;
        }
        if (!best)
            break;
        assembled = best;
        accepted = [...assembled.base.sessions];
    }
    // M83 applies setup-aware sequencing only after every transactional repair is finished. Keeping
    // it out of intermediate generation prevents exercise order from feeding back into pairing, dose,
    // recovery, or repair decisions; the final transform is therefore prescription-neutral.
    const orderedSessions = assembled.base.sessions.map(session => optimizeSetupAwareSessionSequence(session, exerciseMap, request));
    // M181 reconciles secondary/collateral muscle credits only after every additive repair has finished.
    // This keeps the allocator's upper regions authoritative without teaching earlier repair passes to
    // game a second ledger. Reduced sessions are re-finalized and then audited normally below.
    const doseReconciliation = reconcileRecoverableDose(orderedSessions, request, phase);
    const reconciledSessions = doseReconciliation.sessions.map(session => {
        const finalized = finalizePlannedSession({ ...session, estimatedMinutes: 0 }, request);
        // M182: M181 reconciliation can remove movements after the first setup-aware ordering pass.
        // Re-optimize the reduced final session so generic re-finalization cannot reintroduce avoidable
        // station changes. This transform is prescription-neutral and remains subject to the final audit.
        return optimizeSetupAwareSessionSequence(finalized, exerciseMap, request);
    });
    // Strength accumulation is not a powerlifting-only exercise menu.
    // A source-verified hypertrophy→strength transition retains useful arm
    // assistance when the actual athlete's previous movement menu warrants
    // it. Do NOT alter standalone Strength, novice strength, or Peak without
    // that concrete continuity evidence; doing so changes unrelated training
    // programs and can worsen dose/recovery quality.
    // A heavy bench/row contributes INDIRECT triceps/biceps work but cannot
    // by itself count as a direct elbow-extension or elbow-flexion slot.
    // Previous dose reconciliation can remove arm accessories even after
    // all earlier functional/arm audits passed. Do this final, source-aware
    // low-fatigue maintenance pass AFTER dose reconciliation and then run
    // the complete arbiter again. Peak is deliberately exempt.
    //
    // 2-4 direct working sets per muscle are an engineering maintenance
    // opportunity, NOT a universal hypertrophy threshold. Keep main lifts,
    // their loads/reps/rest, equipment, RIR, weekly recovery, MRV and all
    // available session clocks as hard constraints. No forced add on a
    // minimalist plan or a severely time-limited training week.
    const directArmSets = (sessions, family) => sessions.reduce((sum, session) =>
        sum + session.exercises.reduce((n, ex) =>
            n + (exerciseMap.get(ex.exerciseId)?.movementFamily === family
                ? Math.max(0, Number(ex.sets) || 0) : 0), 0), 0);
    let maintainedSessions = reconciledSessions;
    const retainedArmAdditions = [];
    if (phase === 'strength_accumulation' &&
        options?.preservePriorExerciseVariety === true &&
        request.preferences.volumeApproach !== 'minimalist' &&
        request.schedule.days.length >= 3) {
        const optionsForArm = [
            { muscle: 'biceps', family: 'elbow_flexion',
                intentOrder: ['pull', 'back_day', 'upper', 'arms', 'shoulders_arms', 'full', 'strength_full'] },
            { muscle: 'triceps', family: 'elbow_extension',
                intentOrder: ['push', 'bench_focus', 'press_focus', 'upper', 'arms', 'shoulders_arms', 'full', 'strength_full'] }
        ];
        const audited = (sessions) => {
            const events = createTrainingSetEvents(sessions, request.customExercises);
            const candidate = { ...assembled.base, sessions, events,
                muscleLedger: deriveMuscleLedger(events) };
            return auditProgram(candidate, request);
        };
        for (const { muscle, family, intentOrder } of optionsForArm) {
            const defs = exerciseCatalog.filter(def =>
                def.movementFamily === family &&
                !def.flags.compound && !def.flags.barbell &&
                def.fatigue.systemic <= 2 && def.fatigue.axial <= 1 &&
                def.fatigue.lowerBack <= 1 &&
                !request.preferences.avoidedExercises?.includes(def.id))
                .sort((a, b) => a.setupCost - b.setupCost ||
                    b.suitability.hypertrophy - a.suitability.hypertrophy ||
                    a.id.localeCompare(b.id));
            const opportunity = Math.min(4, Math.max(0,
                4 - directArmSets(maintainedSessions, family)));
            if (opportunity < 2 || !defs.length) continue;
            // At most two small accessories per arm muscle across the
            // entire week, preferentially on two DIFFERENT relevant days.
            // A full set still takes its real clock time: no free sets.
            let addedForMuscle = 0;
            const usedDayIndexes = new Set();
            while (addedForMuscle < opportunity) {
                let best = null;
                for (let index = 0; index < maintainedSessions.length; index++) {
                    const session = maintainedSessions[index];
                    if (usedDayIndexes.has(index) ||
                        !(INTENT_MUSCLES[session.intent] ?? INTENT_MUSCLES.full).includes(muscle))
                        continue;
                    const intentRank = intentOrder.indexOf(session.intent);
                    const rank = intentRank < 0 ? 25 : intentRank;
                    for (const def of defs) {
                        if (!equipmentEligibleForSession(def, session) ||
                            session.exercises.some(ex => ex.exerciseId === def.id))
                            continue;
                        const addition = { ...plannedArmExercise(def), sets: 2 };
                        const candidateSession = optimizeSetupAwareSessionSequence(
                            finalizePlannedSession({
                                ...session, exercises: [...session.exercises, addition],
                                estimatedMinutes: 0
                            }, request), exerciseMap, request);
                        if (candidateSession.estimatedMinutes > session.maxMinutes)
                            continue;
                        const sessions = maintainedSessions.map((row, i) =>
                            i === index ? candidateSession : row);
                        const audit = audited(sessions);
                        if (audit.result !== 'pass') continue;
                        // Low-fatigue exercises should use idle clock capacity,
                        // not crowd out the higher-priority heavy work.
                        // If the athlete already has supinated curls,
                        // prefer a neutral/hammer bias on the next exposure,
                        // and vice versa; do not create a six-set same-grip
                        // block that later triggers the separate brachialis
                        // functional audit.
                        const coverage = evaluateArmCoverage(
                            maintainedSessions, request, exerciseMap).ledger;
                        const bias = armCoverageBias(def);
                        const biasPenalty = family !== 'elbow_flexion' ? 0 :
                            coverage.bicepsBiasedSets < 1
                                ? (bias === 'biceps_bias' ? 0 : 250)
                                : coverage.brachialisBiasedSets < 1
                                    ? (bias === 'brachialis_bias' ? 0 : 250)
                                    : 0;
                        const score = biasPenalty + rank * 100 +
                            Math.max(0, candidateSession.estimatedMinutes -
                                session.estimatedMinutes) +
                            def.fatigue.systemic * 4 + def.setupCost;
                        if (!best || score < best.score)
                            best = { sessions, index, id: def.id, score };
                    }
                }
                if (!best) break;
                maintainedSessions = best.sessions;
                usedDayIndexes.add(best.index);
                retainedArmAdditions.push({ muscle, exerciseId: best.id,
                    dayIndex: best.index, sets: 2 });
                addedForMuscle += 2;
            }
        }
    }
    // A late dose/structure pass can strand a one-exercise strength day or
    // remove the final Full Body movement pattern. Before refusing, try a
    // bounded dose-neutral redistribution using the existing finalized clock
    // and complete audit. Required lifts and weekly stimulus never change.
    const verifySessions = sessions => {
        const events=createTrainingSetEvents(sessions,request.customExercises);
        return auditProgram({...assembled.base,sessions,events,muscleLedger:deriveMuscleLedger(events)},request);
    };
    const assistance = e => ['hypertrophy_compound','hypertrophy_isolation'].includes(e.role) && !e.advancedTechnique;
    const primary = e => Object.entries(exerciseMap.get(e.exerciseId)?.muscles??{}).find(([,c])=>c.role==='primary')?.[0];
    const accepts = (e,s) => (INTENT_MUSCLES[s.intent]??INTENT_MUSCLES.full).includes(primary(e)) && context.equipmentEligible(e.exerciseId,s.day);
    const finalize = (s,exercises) => optimizeSetupAwareSessionSequence(finalizePlannedSession({...s,exercises,estimatedMinutes:0},request),exerciseMap,request);
    for(let step=0;step<request.schedule.days.length;step++) {
        const audit=verifySessions(maintainedSessions);
        if(audit.result==='pass')break;
        const defects=audit.findings.filter(f=>f.severity==='critical'&&['SESSION_CAPACITY_MISS','FULL_BODY_INCOMPLETE'].includes(f.code));
        if(!defects.length)break;
        const baseline=auditVector(audit), recovery=assessWeeklyRecovery(maintainedSessions,request);
        let best=null;
        for(const defect of defects){
            const ti=maintainedSessions.findIndex(s=>s.id===defect.sessionId), target=maintainedSessions[ti];
            if(!target || (defect.code==='SESSION_CAPACITY_MISS'&&target.exercises.length!==1))continue;
            const isFull=defect.code==='FULL_BODY_INCOMPLETE';
            for(const [si,source] of maintainedSessions.entries()){
                if(si===ti || source.exercises.length<3)continue;
                for(const [ei,ex] of source.exercises.entries()){
                    if(!assistance(ex)||!accepts(ex,target)||target.exercises.some(e=>e.exerciseId===ex.exerciseId))continue;
                    const amounts=[ex.sets,...(ex.sets>=4?[2]:[])];
                    for(const moved of amounts){
                        const sourceRows=source.exercises.flatMap((e,i)=>i!==ei?[e]:moved===e.sets?[]:[{...e,sets:e.sets-moved}]);
                        const returnOptions=[null,...(isFull?target.exercises.filter(e=>assistance(e)&&accepts(e,source)&&!sourceRows.some(x=>x.exerciseId===e.exerciseId)):[])];
                        for(const giveBack of returnOptions){
                            const a=finalize(source,[...sourceRows,...(giveBack?[giveBack]:[])]);
                            const b=finalize(target,[...target.exercises.filter(e=>e!==giveBack),{...ex,sets:moved}]);
                            if(a.estimatedMinutes>a.maxMinutes||b.estimatedMinutes>b.maxMinutes)continue;
                            const sessions=maintainedSessions.map((s,i)=>i===si?a:i===ti?b:s);
                            const nextRecovery=assessWeeklyRecovery(sessions,request);
                            if(nextRecovery.hardCollisions>recovery.hardCollisions)continue;
                            const checked=verifySessions(sessions), quality=auditVector(checked,nextRecovery.score);
                            if(quality.critical>=baseline.critical||quality.major>baseline.major)continue;
                            if(!best||compareCandidateQuality(quality,best.quality)<0)best={sessions,quality};
                        }
                    }
                }
            }
        }
        if(!best)break;
        maintainedSessions=best.sessions;
    }
    // Rescue an unmet minimum after the normal realization stages, only on an otherwise
    // structurally valid compact week. A saturated native day does not imply the entire
    // week is saturated. Use small, stable isolation work on compatible noncompeting days.
    // The hard audit and recovery comparison are authoritative; do not move strength work.
    const floorPrescriptions=createMusclePrescriptions(request,phase);
    const spillMuscles=new Set(['hamstrings','calves','side_delts','rear_delts']);
    const rescueSpill=(muscle,session)=> {
        if(intentAcceptsFloor(session,muscle))return true;
        if(['hamstrings','calves'].includes(muscle))return ['upper','arms','shoulders_arms','shoulders','push','pull','torso','chest','back_day'].includes(session.intent);
        return ['lower','legs','glute','limbs'].includes(session.intent);
    };
    const intentAcceptsFloor=(session,muscle)=>(INTENT_MUSCLES[session.intent]??INTENT_MUSCLES.full).includes(muscle);
    const issueKey=f=>f.code+':'+(f.sessionId??'')+':'+(f.code==='MUSCLE_UNDER_MIN'?f.message.split(' receives ')[0]:f.message);
    // Compact leg days sometimes have spare weekly capacity but no room locally. Move
    // existing isolation work first; the weekly ledger and exact strength anchors stay intact.
    if(request.schedule.days.every(d=>d.maxMinutes<=45))for(let step=0;step<4;step++){
        const audit=verifySessions(maintainedSessions), recovery=assessWeeklyRecovery(maintainedSessions,request);
        const overflow=rows=>rows.reduce((n,s)=>n+Math.max(0,s.estimatedMinutes-s.maxMinutes),0);
        const initialOverflow=overflow(maintainedSessions);
        if(!initialOverflow)break;
        const blocking=new Set(audit.findings.filter(f=>['critical','major'].includes(f.severity)).map(issueKey));
        let best=null;
        for(const [si,source] of maintainedSessions.entries()){
            if(source.estimatedMinutes<=source.maxMinutes)continue;
            for(const [ei,ex] of source.exercises.entries()){
                const def=exerciseMap.get(ex.exerciseId),muscle=primary(ex);
                if(!def||!assistance(ex)||def.flags.compound||!['hamstrings','calves','side_delts','rear_delts'].includes(muscle))continue;
                for(const [ti,dest] of maintainedSessions.entries()){
                    if(si===ti||!rescueSpill(muscle,dest)||!context.equipmentEligible(def,dest.day)||dest.exercises.some(e=>e.exerciseId===ex.exerciseId))continue;
                    if(!intentAcceptsFloor(dest,muscle)&&dest.exercises.filter(e=>!intentAcceptsFloor(dest,primary(e))).length>=2)continue;
                    if(avoidableExerciseOverlap(def,ex.role,dest.exercises.map(e=>({def:exerciseMap.get(e.exerciseId),role:e.role})),{priority:request.goal.musclePriorities[muscle]}))continue;
                    for(const moved of [...new Set([ex.sets,Math.min(2,ex.sets)])]){
                        const a=finalize(source,source.exercises.flatMap((e,i)=>i!==ei?[e]:moved===ex.sets?[]:[{...e,sets:e.sets-moved}]));
                        const b=finalize(dest,[...dest.exercises,{...ex,sets:moved,supersetGroup:undefined}]);
                        if(a.exercises.length<2||b.estimatedMinutes>b.maxMinutes)continue;
                        const next=maintainedSessions.map((s,i)=>i===si?a:i===ti?b:s), remaining=overflow(next);
                        if(remaining>=initialOverflow)continue;
                        const checked=verifySessions(next),nextRecovery=assessWeeklyRecovery(next,request);
                        if(nextRecovery.hardCollisions>recovery.hardCollisions||checked.findings.some(f=>['major','critical'].includes(f.severity)&&f.code!=='TIME_LIMIT'&&!blocking.has(issueKey(f))))continue;
                        if(!best||remaining<best.remaining||(remaining===best.remaining&&nextRecovery.score<best.score))best={next,remaining,score:nextRecovery.score};
                    }
                }
            }
        }
        if(!best)break; maintainedSessions=best.next;
    }
    if(request.schedule.days.every(d=>d.maxMinutes<=60))for(let step=0;step<4;step++){
        const beforeAudit=verifySessions(maintainedSessions);
        if(beforeAudit.result==='pass'||beforeAudit.findings.some(f=>f.severity==='critical'))break;
        const blocked=beforeAudit.findings.filter(f=>f.severity==='major');
        const beforeKeys=new Set(blocked.map(issueKey));
        const ledger=deriveMuscleLedger(createTrainingSetEvents(maintainedSessions,request.customExercises));
        const beforeRecovery=assessWeeklyRecovery(maintainedSessions,request);
        let best=null;
        for(const p of floorPrescriptions.filter(p=>spillMuscles.has(p.muscle)&&ledger[p.muscle].fractionalSets+.001<p.minimum*.85)){
            for(const [i,day] of maintainedSessions.entries()){
                if(!rescueSpill(p.muscle,day))continue;
                const offIntent=day.exercises.filter(e=>!intentAcceptsFloor(day,primary(e))).length;
                if(!intentAcceptsFloor(day,p.muscle)&&offIntent>=2)continue;
                const chosen=day.exercises.map(e=>({def:exerciseMap.get(e.exerciseId),role:e.role})).filter(x=>x.def);
                const defs=context.candidatesForMuscle(p.muscle).filter(d=>!d.flags.compound&&!d.flags.barbell&&d.stability>=4&&
                    (d.muscles[p.muscle]?.credit??0)>=1&&context.equipmentEligible(d,day.day)&&!context.isAvoided(d.id)&&
                    !day.exercises.some(e=>e.exerciseId===d.id)&&!avoidableExerciseOverlap(d,'hypertrophy_isolation',chosen,{priority:p.priority}))
                    .sort((a,b)=>a.fatigue.systemic-b.fatigue.systemic||b.stability-a.stability||a.id.localeCompare(b.id)).slice(0,5);
                for(const def of defs){
                    const sets=Math.max(1,Math.ceil((p.minimum*.85-ledger[p.muscle].fractionalSets)/(def.muscles[p.muscle].credit)));
                    if(sets>3)continue;
                    const added=makePlanned(def,'hypertrophy_isolation',sets,policy,request.athlete.experience);
                    const nextDay=finalize(day,[...day.exercises,added]);
                    if(nextDay.estimatedMinutes>nextDay.maxMinutes)continue;
                    const sessions=maintainedSessions.map((s,j)=>i===j?nextDay:s);
                    const nextRecovery=assessWeeklyRecovery(sessions,request);
                    if(nextRecovery.hardCollisions>beforeRecovery.hardCollisions)continue;
                    const checked=verifySessions(sessions), after=checked.findings.filter(f=>f.severity==='major');
                    if(checked.findings.some(f=>f.severity==='critical')||after.length>=blocked.length||after.some(f=>!beforeKeys.has(issueKey(f))))continue;
                    const quality=auditVector(checked,nextRecovery.score);
                    if(!best||compareCandidateQuality(quality,best.quality)<0)best={sessions,quality};
                }
            }
        }
        if(!best)break;
        maintainedSessions=best.sessions;
    }
    // If optional strength claims were declined, try a dose-neutral conversion
    // of an existing specific compound into a real secondary strength slot.
    // Only a severely time-limited plan may substitute another movement with
    // the same primary stimulus; preserve strength rest and re-audit everything.
    if (needsMixedStrengthPractice({...assembled.base,sessions:maintainedSessions},request,exerciseMap)) {
        const lifts=Object.entries(request.goal.liftPriorities).filter(([,priority])=>priority!=='maintenance').map(([lift])=>lift);
        const baselineRecovery=assessWeeklyRecovery(maintainedSessions,request);
        const specificity=def=>Math.max(...lifts.map(lift=>def.liftSpecificity?.[lift]??0));
        const slots=maintainedSessions.flatMap((session,i)=>session.exercises.map((ex,j)=>({session,i,ex,j,def:exerciseMap.get(ex.exerciseId)})));
        const attempts=slots.filter(({ex,def})=>ex.role==='hypertrophy_compound' && ex.sets>=2 && !ex.advancedTechnique && def?.flags.compound && specificity(def)>.45)
            .sort((a,b)=>specificity(b.def)-specificity(a.def)||a.i-b.i||a.j-b.j)
            .map(x=>({...x,replacement:x.def,sets:x.ex.sets}));
        if(request.schedule.days.every(d=>d.maxMinutes<=20)) {
            // A short split can have the right muscle but no sufficiently specific
            // lift (e.g. hack squat instead of squat). Use the existing slot rather
            // than adding another setup. Prefer unchanged set counts and exact lift
            // transfer; a two-set visit remains a meaningful minimum for this band.
            const substitutions=[];
            for(const slot of slots) {
                const {session,ex,j,def}=slot, muscle=primary(ex);
                if(!def||!muscle||!assistance(ex)||ex.sets<2||request.preferences.preferredExercises?.includes(ex.exerciseId))continue;
                for(const lift of lifts)for(const candidate of context.candidatesForLift(lift)){
                    if(!candidate.flags.compound || (candidate.muscles[muscle]?.credit??0)<1 || !context.equipmentEligible(candidate,session.day) || session.exercises.some((e,k)=>k!==j&&e.exerciseId===candidate.id))continue;
                    const preferred=request.preferences.preferredStrengthVariants?.[lift];
                    if(preferred&&candidate.id!==preferred)continue;
                    for(const sets of [...new Set([ex.sets,2])]) {
                        if(sets>(ex.workingSetCap??Infinity))continue;
                        substitutions.push({...slot,replacement:candidate,sets});
                    }
                }
            }
            substitutions.sort((a,b)=>(a.ex.sets-a.sets)-(b.ex.sets-b.sets)||specificity(b.replacement)-specificity(a.replacement)||a.replacement.fatigue.systemic-b.replacement.fatigue.systemic||a.i-b.i||a.j-b.j||a.replacement.id.localeCompare(b.replacement.id));
            attempts.push(...substitutions);
        }
        for(const {session,i,ex,j,replacement,sets} of attempts){
            const promoted={...makePlanned(replacement,'secondary_strength',sets,policy,request.athlete.experience),...(ex.workingSetCap===undefined?{}:{workingSetCap:ex.workingSetCap})};
            const exercises=session.exercises.map((e,index)=>index===j?promoted:e);
            const finalized=finalize(session,exercises);
            if(finalized.estimatedMinutes>session.maxMinutes) continue;
            const next=maintainedSessions.map((s,index)=>index===i?finalized:s);
            if(assessWeeklyRecovery(next,request).hardCollisions>baselineRecovery.hardCollisions) continue;
            if(verifySessions(next).result!=='pass') continue;
            maintainedSessions=next;
            break;
        }
    }
    // The internal back ledger pools width and thickness. Before publishing a new
    // accumulation program, rebalance a genuinely deficient back region using
    // the public ledger, without increasing the other region's required dose.
    // Prefer a same-dose accessory substitution; only add a small stable row
    // when the existing work cannot cover both regions. Preserve strength anchors.
    if (['hypertrophy_accumulation','mixed_accumulation'].includes(phase) && publicMevRequired(request,'upper_back')) {
        const back = floorPrescriptions.find(p=>p.muscle==='back');
        const floor = publicRegionMinimum(request,phase,'upper_back',back);
        const before=publicMevLedger(maintainedSessions,exerciseMap);
        if(before.upper_back+.001<floor && verifySessions(maintainedSessions).result==='pass') {
            const recovery=assessWeeklyRecovery(maintainedSessions,request);
            const defs=context.candidatesForMuscle('back').filter(d=>publicRegionContribution(d,'upper_back')>=.999 && d.flags.compound && !d.flags.barbell && !d.flags.bodyweight && d.stability>=5 && d.fatigue.axial<=1 && d.fatigue.lowerBack<=1)
                .sort((a,b)=>a.fatigue.systemic-b.fatigue.systemic||b.stability-a.stability||a.setupCost-b.setupCost||a.id.localeCompare(b.id));
            let best=null;
            const consider=(i,exercises,addedSets,compactSplit=false,removedSets=0)=>{
                const s=maintainedSessions[i], finalized=finalize(s,exercises);
                if(finalized.estimatedMinutes>s.maxMinutes) return;
                const next=maintainedSessions.map((day,j)=>i===j?finalized:day), after=publicMevLedger(next,exerciseMap);
                // Leave one set-equivalent of opposite-region rounding headroom for a
                // substitution; do not exchange a base-program shortfall for a saved-week shortfall.
                const latFloor=publicRegionMinimum(request,phase,'lats',back);
                if(after.upper_back+.001<floor || after.lats+.001<Math.min(before.lats,latFloor+(compactSplit?0:1)))return;
                // No regional floor or safety limit can deteriorate as a side effect.
                for(const region of Object.keys(before)) {
                    if(region==='upper_back'||region==='lats')continue;
                    const regionalPrescription=floorPrescriptions.find(p=>p.muscle===PUBLIC_REGION_MUSCLE[region]);
                    const min=regionalPrescription?publicRegionMinimum(request,phase,region,regionalPrescription):before[region];
                    const protectedRegion=!['normal','maintenance'].includes(regionalPrescription?.priority??'normal');
                    if(after[region]+.001<(compactSplit&&!protectedRegion?Math.min(before[region],min):before[region]))return;
                }
                const rec=assessWeeklyRecovery(next,request);
                if(rec.hardCollisions>recovery.hardCollisions)return;
                if(verifySessions(next).result!=='pass')return;
                const score=(addedSets+removedSets)*100 + Math.max(0,after.upper_back-floor)*2 + rec.score + (finalized.estimatedMinutes-s.estimatedMinutes)*.1;
                if(!best||score<best.score)best={next,score};
            };
            for(const [i,s] of maintainedSessions.entries()) {
                const native=intentAcceptsFloor(s,'back');
                if(!native)continue;
                for(const d of defs){
                    if(!context.equipmentEligible(d,s.day)||s.exercises.some(e=>e.exerciseId===d.id))continue;
                    for(const [j,e] of s.exercises.entries()){
                        if(!assistance(e)||request.preferences.preferredExercises?.includes(e.exerciseId)||publicRegionContribution(exerciseMap.get(e.exerciseId),'lats')<.9||publicRegionContribution(exerciseMap.get(e.exerciseId),'upper_back')>=.999)continue;
                        consider(i,s.exercises.map((ex,k)=>j===k?{...makePlanned(d,'hypertrophy_compound',e.sets,policy,request.athlete.experience),...(e.workingSetCap===undefined?{}:{workingSetCap:e.workingSetCap})}:ex),0);
                    }
                }
            }
            // In a compact slot, divide existing vertical-pull work between vertical
            // and horizontal pulling if it covers both back regions. For a two-set
            // visit retain one set per slot; for four sets retain two per slot.
            // If a supported row is unavailable, consider a modest bilateral row
            // only under the full equipment, recovery and dose audits. Trading a
            // surplus normal-priority isolation set is preferable to a missed floor.
            if(!best && back.priority==='normal' && request.schedule.days.every(d=>d.maxMinutes<=20 || (request.schedule.days.length===2 && d.maxMinutes<=40)))for(const [i,s] of maintainedSessions.entries()) {
                if(!intentAcceptsFloor(s,'back'))continue;
                for(const [j,e] of s.exercises.entries()) {
                    const original=exerciseMap.get(e.exerciseId);
                    if(!assistance(e)||!(e.sets===2 || (s.maxMinutes>20 && e.sets===4))||original?.movementFamily!=='vertical_pull'||request.preferences.preferredExercises?.includes(e.exerciseId))continue;
                    const compactDefs=context.candidatesForMuscle('back').filter(d=>publicRegionContribution(d,'upper_back')>=.999&&d.flags.compound&&!d.flags.unilateral&&!d.flags.bodyweight&&d.fatigue.systemic<=4&&d.fatigue.lowerBack<=5);
                    for(const d of compactDefs) {
                        if(!context.equipmentEligible(d,s.day)||s.exercises.some(ex=>ex.exerciseId===d.id))continue;
                        const split=s.exercises.flatMap((ex,k)=>k===j?[{...ex,sets:e.sets/2},makePlanned(d,'hypertrophy_compound',e.sets/2,policy,request.athlete.experience)]:[ex]);
                        consider(i,split,0,true);
                        for(const [k,donor] of split.entries()) {
                            if(donor.role!=='hypertrophy_isolation'||donor.sets<=2||request.preferences.preferredExercises?.includes(donor.exerciseId)||!['normal','maintenance'].includes(request.goal.musclePriorities[primary(donor)]??'normal'))continue;
                            consider(i,split.map((ex,l)=>l===k?{...ex,sets:ex.sets-1}:ex),0,true,1);
                        }
                    }
                }
            }
            if(!best)for(const [i,s] of maintainedSessions.entries()) {
                const native=intentAcceptsFloor(s,'back');
                // Glute-focused splits can retain a small supported pull on a
                // glute day when their only upper session is saturated. Do not
                // alter ordinary Lower/Legs identity or move any strength work.
                if(!native&&s.intent!=='glute')continue;
                for(const d of defs){
                    if(!context.equipmentEligible(d,s.day)||s.exercises.some(e=>e.exerciseId===d.id))continue;
                    const sets=Math.max(2,Math.ceil(floor-before.upper_back));
                    if(sets>3)continue;
                    consider(i,[...s.exercises,makePlanned(d,'hypertrophy_compound',sets,policy,request.athlete.experience)],sets);
                }
            }
            if(best)maintainedSessions=best.next;
        }
    }
    if(request.athlete.experience==='novice' && verifySessions(maintainedSessions).result==='pass') {
        const candidate=maintainedSessions.map(s=>({...s,exercises:s.exercises.map(e=>({...e}))}));
        spreadCompactNoviceStations({request,realized:candidate,exerciseMap,exerciseCatalog,policy:{...phasePolicyFor(phase),blockWeeks:options?.blockWeeks,requestedProgressionStyle:options?.requestedProgressionStyle}});
        if(candidate.some((s,i)=>s.exercises.some((e,j)=>e.exerciseId!==maintainedSessions[i].exercises[j]?.exerciseId)) && verifySessions(candidate).result==='pass' && assessWeeklyRecovery(candidate,request).hardCollisions<=assessWeeklyRecovery(maintainedSessions,request).hardCollisions)
            maintainedSessions=candidate.map(s=>optimizeSetupAwareSessionSequence(s,exerciseMap,request));
    }
    const orderedEvents = createTrainingSetEvents(maintainedSessions, request.customExercises);
    const finalBase = { ...assembled.base, sessions: maintainedSessions, events: orderedEvents, muscleLedger: deriveMuscleLedger(orderedEvents) };
    const finalAudit = auditProgram(finalBase, request);
    const auditableProgram = { ...finalBase, audit: finalAudit };
    const program = { ...auditableProgram, explainability: buildProgramExplainability(auditableProgram, request) };
    if (finalAudit.result === 'pass') validateEngineProgram(program);
    return { program, diagnostics: { allocationDecisions: allocation.decisions, allocationDecisionLog: allocation.decisionLog, allocationMetrics: allocation.metrics, topologyRationale: topology.rationale, topologyCandidates: topology.candidates, doseReconciliationAdjustments: doseReconciliation.adjustments, remainingDoseOverflow: doseReconciliation.remainingOverflow,
        lowFatigueArmMaintenance: retainedArmAdditions } };
}

import { auditProgram } from './arbiter.js';
import { createTrainingSetEvents } from './events.js';
import { createEngineContext, createTransactionalEvaluator } from './engine-context.js';
import { firstPassingCapacityProgram } from './capacity-generation.js';
import { deriveMuscleLedger } from './ledgers.js';
import { historyDecision, withBlockReviewExplainability, withProgramExplainability } from './explainability.js';
import { progressionInstruction, reselectProgressionStyle, continuationProgressionStyle } from './progression-style.js';
import { evaluateExerciseTransfer } from './semantic-exercise-graph.js';
import { createMusclePrescriptions, strengthContinuityDose } from './prescription.js';
import { phasePolicyFor } from './phase-policy.js';
import { avoidableExerciseOverlap } from './exercise-economy.js';
import { INTENT_MUSCLES } from './topology.js';
import { primaryMuscle } from './realizer-ranking.js';
import { assessWeeklyRecovery } from './weekly-recovery.js';
import { PUBLIC_MEV_REGIONS, PUBLIC_REGION_MUSCLE, publicMevLedger } from './public-mev.js';
import { restForExercise, makePlanned } from './realizer-prescriptions.js';
import { estimateSessionMinutes } from './realizer-time-budget.js';







function isCompatibleReplacement(previous, candidate, day, request, context) {
    const priorDef = context.exerciseById(previous.exerciseId);
    const candidateDef = context.exerciseById(candidate.exerciseId);
    if (!priorDef || !candidateDef)
        return false;
    if (!context.equipmentEligible(priorDef, day))
        return false;
    if (context.isAvoided(previous.exerciseId))
        return false;
    if (previous.role !== candidate.role && !(['hypertrophy_compound', 'hypertrophy_isolation'].includes(previous.role)
        && ['hypertrophy_compound', 'hypertrophy_isolation'].includes(candidate.role))) return false;
    const [low, high] = candidate.prescription.reps;
    if (low < priorDef.practicalReps[0] || high > priorDef.practicalReps[1]) return false;
    if (candidate.role === 'primary_strength' || candidate.role === 'secondary_strength') {
        for (const [lift, variant] of Object.entries(request.preferences?.preferredStrengthVariants ?? {}))
            if (candidate.role === 'secondary_strength' && candidate.exerciseId === variant &&
                (candidateDef.liftSpecificity?.[lift] ?? 0) > .45 && previous.exerciseId !== variant) return false;
        if (candidate.role === 'primary_strength' && Object.entries(candidateDef.liftSpecificity ?? {}).some(([lift, specificity]) =>
            specificity >= .85 && (priorDef.liftSpecificity?.[lift] ?? 0) + .001 < specificity)) return false;
    }
    return evaluateExerciseTransfer(priorDef, candidateDef, { role: candidate.role, request, day }).allowed;
}

function sessionsWithExercise(program, sessionId, candidateId, previous, context) {
    return program.sessions.map(session => {
        if (session.id !== sessionId) return session;
        const def = context.exerciseById(previous.exerciseId);
        const exercises = session.exercises.map(ex => ex.exerciseId !== candidateId ? ex : {
            ...ex, exerciseId: previous.exerciseId, name: previous.name,
            prescription: { ...ex.prescription, restSeconds: Math.max(ex.prescription.restSeconds, restForExercise(ex.role, def)) },
            advancedTechnique: undefined
        });
        return { ...session, exercises, estimatedMinutes: estimateSessionMinutes(exercises) };
    });
}

function vectorSimilarity(a, b) {
    const keys = new Set([...a.keys(), ...b.keys()]);
    let overlap = 0, union = 0;
    for (const key of keys) {
        const av = a.get(key) ?? 0, bv = b.get(key) ?? 0;
        overlap += Math.min(av, bv); union += Math.max(av, bv);
    }
    return union > 0 ? overlap / union : 0;
}

function sessionMuscleVector(session, exerciseMap) {
    const out = new Map();
    for (const exercise of session.exercises ?? []) {
        const def = exerciseMap.get(exercise.exerciseId);
        if (!def) continue;
        for (const [muscle, credit] of Object.entries(def.muscles ?? {}))
            out.set(muscle, (out.get(muscle) ?? 0) + (credit.credit ?? 0) * Math.max(1, Number(exercise.sets) || 1));
    }
    return out;
}

function sessionMovementSet(session, exerciseMap) {
    return new Set((session.exercises ?? []).map(ex => exerciseMap.get(ex.exerciseId)?.movementFamily).filter(Boolean));
}

function jaccard(a, b) {
    const union = new Set([...a, ...b]);
    if (!union.size) return 0;
    let overlap = 0;
    for (const value of a) if (b.has(value)) overlap++;
    return overlap / union.size;
}

function transitionSessionScore(previous, target, request, exerciseMap, context) {
    let score = previous.intent === target.intent ? 5 : 0;
    score += vectorSimilarity(sessionMuscleVector(previous, exerciseMap), sessionMuscleVector(target, exerciseMap)) * 4;
    score += jaccard(sessionMovementSet(previous, exerciseMap), sessionMovementSet(target, exerciseMap)) * 3;
    const priorStrength = (previous.exercises ?? []).filter(ex => ex.role === 'primary_strength' || ex.role === 'secondary_strength').length;
    const targetStrength = (target.exercises ?? []).filter(ex => ex.role === 'primary_strength' || ex.role === 'secondary_strength').length;
    score += Math.max(0, 2 - Math.abs(priorStrength - targetStrength) * .75);
    const eligible = (previous.exercises ?? []).filter(ex => {
        const def = exerciseMap.get(ex.exerciseId);
        return def && context.equipmentEligible(def, target.day);
    }).length;
    score += (previous.exercises?.length ? eligible / previous.exercises.length : 0) * 2;
    if (previous.day === target.day) score += .2;
    return score;
}

/** Deterministic maximum-score bipartite session matching for phase continuity. */
export function matchPriorSessionsForTransition(previousSessions, targetSessions, request, suppliedContext) {
    const context = suppliedContext ?? createEngineContext(request);
    const exerciseMap = context.exerciseMap;
    const previous = [...(previousSessions ?? [])].sort((a, b) => String(a.id).localeCompare(String(b.id)));
    const target = [...(targetSessions ?? [])].sort((a, b) => String(a.id).localeCompare(String(b.id)));
    const memo = new Map();
    const solve = (i, mask) => {
        const key = `${i}:${mask}`;
        if (memo.has(key)) return memo.get(key);
        if (i >= target.length) return { score: 0, pairs: [] };
        let best = solve(i + 1, mask);
        for (let j = 0; j < previous.length; j++) {
            if (mask & (1 << j)) continue;
            const local = transitionSessionScore(previous[j], target[i], request, exerciseMap, context);
            if (local < 1.5) continue;
            const tail = solve(i + 1, mask | (1 << j));
            const candidate = { score: local + tail.score, pairs: [[target[i].id, previous[j]], ...tail.pairs] };
            const sig = x => x.pairs.map(([id, p]) => `${id}:${p.id}`).join('|');
            if (candidate.score > best.score + 1e-9 || (Math.abs(candidate.score - best.score) <= 1e-9 && sig(candidate) < sig(best))) best = candidate;
        }
        memo.set(key, best); return best;
    };
    return new Map(solve(0, 0).pairs);
}

function progressionEvidenceFor(id, evidence, successful, fatigueLimited, techniqueLimited) {
    const detailed = evidence?.progressionEvidenceByExercise?.[id] ?? {};
    const hasSignal = successful.has(id) || fatigueLimited.has(id) || techniqueLimited.has(id)
        || Number(detailed.comparableExposures) > 0;
    return {
        ...detailed,
        successful: detailed.successful ?? successful.has(id),
        fatigueLimited: detailed.fatigueLimited ?? fatigueLimited.has(id),
        techniqueLimited: detailed.techniqueLimited ?? techniqueLimited.has(id),
        comparableExposures: Number.isFinite(Number(detailed.comparableExposures))
            ? Number(detailed.comparableExposures)
            : hasSignal ? 3 : 0,
        styleExposures: Number.isFinite(Number(detailed.styleExposures))
            ? Number(detailed.styleExposures)
            : hasSignal ? 3 : 0
    };
}

/**
 * Re-select progression after a block using the target phase plus longitudinal evidence. The target
 * phase still owns sets/reps/RIR/rest; this pass only changes progression policy. It applies to exact
 * retained IDs and audit-gated retained replacements, while brand-new exercises keep the selector used
 * during generation.
 */
function applyAdaptiveProgressionStyles(program, previous, request, target, evidence, context) {
    const previousById = new Map(previous.sessions.flatMap(session => session.exercises).map(ex => [ex.exerciseId, ex]));
    const successful = new Set(evidence?.successfulExerciseIds ?? []);
    const fatigueLimited = new Set(evidence?.fatigueLimitedExerciseIds ?? []);
    const techniqueLimited = new Set(evidence?.techniqueLimitedExerciseIds ?? []);
    const blockWeeks = Math.max(1, Number(evidence?.nextBlockWeeks ?? evidence?.blockWeeks ?? 6) || 6);
    const changes = [];
    const sessions = program.sessions.map(session => ({
        ...session,
        exercises: session.exercises.map(exercise => {
            const prior = previousById.get(exercise.exerciseId);
            const def = context.exerciseById(exercise.exerciseId);
            if (!prior || !def)
                return exercise;
            const currentStyle = prior.progressionStyle ?? exercise.progressionStyle ?? 'double';
            const selection = reselectProgressionStyle(def, exercise.role, {
                phase: target,
                previousPhase: previous.phase,
                experience: request.athlete?.experience ?? 'intermediate',
                currentStyle,
                prescription: exercise.prescription,
                blockWeeks,
                // Explicit global and per-lift methods survive review; Auto may still re-select.
                requestedStyle: continuationProgressionStyle(request.preferences?.progressionStyle, prior),
                evidence: progressionEvidenceFor(exercise.exerciseId, evidence, successful, fatigueLimited, techniqueLimited)
            });
            if (selection.style !== exercise.progressionStyle || selection.style !== currentStyle) {
                changes.push({
                    exerciseId: exercise.exerciseId,
                    exerciseName: exercise.name,
                    previousStyle: currentStyle,
                    generatedStyle: exercise.progressionStyle,
                    selectedStyle: selection.style,
                    confidence: selection.confidence,
                    reason: selection.reason
                });
            }
            return {
                ...exercise,
                progressionStyle: selection.style,
                progression: progressionInstruction(selection.style),
                progressionSelection: {
                    source: selection.source,
                    confidence: selection.confidence,
                    reason: selection.reason,
                    previousStyle: currentStyle,
                    // M192: preserve the actual before/after answer as engine-owned metadata. The UI
                    // should never infer a method change from labels or regenerate progression policy.
                    changed: selection.style !== currentStyle
                }
            };
        })
    }));
    return { program: { ...program, sessions }, changes };
}

/**
 * Generate the target phase, then make conservative audit-gated attempts to
 * retain successful exercises from the previous phase. The target phase owns
 * sets/reps/RIR/rest; continuity owns exercise identity/progression history.
 */
export function transitionProgramPhase(previous, request, target, evidence) {
    const nextBlockWeeks = Math.max(1, Number(evidence?.nextBlockWeeks ?? evidence?.blockWeeks ?? 6) || 6);
    // Adaptive transitions must use the same soft-capacity contract as initial program/cycle creation.
    // A valid 60–90 minute Full Body cycle can otherwise enter Strength with a raw generation that
    // violates Full Body coverage even though a nearby capacity candidate passes the normal arbiter.
    const priorVariety = previous?.phase === 'hypertrophy_accumulation'
        && target === 'strength_accumulation'
        && (previous.sessions ?? []).some(session => session.exercises.some(e=>['hypertrophy_compound','hypertrophy_isolation'].includes(e.role)));
    const generation = firstPassingCapacityProgram(request, evidence?.capacityConfig, {
        phase: target,
        preservePriorExerciseVariety: priorVariety,
        // New exercises introduced by the target phase must use the actual next-block duration too.
        // Otherwise a four-week block can accidentally start a five-plus-week wave simply because
        // the exercise has no prior history for the adaptive pass to correct.
        blockWeeks: nextBlockWeeks,
        progressionStyle: request.preferences?.progressionStyle
    });
    const effectiveRequest = generation.request;
    const generated = generation.result.program;
    const successful = new Set(evidence.successfulExerciseIds);
    // A forecast can preserve reviewed planned identities without claiming
    // those exercises were completed or successful. Progression history
    // and measured retention metrics continue to use successful alone.
    const planned = new Set(evidence.plannedContinuityExerciseIds ?? []);
    const retainable = id => successful.has(id) || planned.has(id);
    const protectedIds = new Set(evidence.protectedExerciseIds ?? []);
    const replaceIds = new Set(evidence.replaceExerciseIds ?? []);
    const context = createEngineContext(effectiveRequest);
    let program = generated;
    const previousByTargetSession = matchPriorSessionsForTransition(previous.sessions, program.sessions, effectiveRequest, context);
    const transaction = createTransactionalEvaluator(sessions => {
        const events = createTrainingSetEvents(sessions, effectiveRequest.customExercises);
        const muscleLedger = deriveMuscleLedger(events);
        const { audit: _audit, ...withoutAudit } = generated;
        void _audit;
        const base = { ...withoutAudit, sessions, events, muscleLedger };
        return { base, audit: auditProgram(base, effectiveRequest) };
    });
    // Exact retained IDs count automatically. For changed slots, try the most
    // successful/protected compatible previous exercise first.
    for (const session of [...program.sessions]) {
        const priorSession = previousByTargetSession.get(session.id);
        if (!priorSession)
            continue;
        const alreadyUsed = new Set(session.exercises.map(ex => ex.exerciseId));
        for (const candidate of [...session.exercises]) {
            if (priorSession.exercises.some(ex => ex.exerciseId === candidate.exerciseId))
                continue;
            const alternatives = priorSession.exercises
                .filter(ex => retainable(ex.exerciseId) || protectedIds.has(ex.exerciseId))
                .filter(ex => !replaceIds.has(ex.exerciseId))
                .filter(ex => !alreadyUsed.has(ex.exerciseId))
                .filter(ex => isCompatibleReplacement(ex, candidate, session.day, effectiveRequest, context))
                .sort((a, b) => Number(protectedIds.has(b.exerciseId)) - Number(protectedIds.has(a.exerciseId)) || a.exerciseId.localeCompare(b.exerciseId));
            for (const previousExercise of alternatives) {
                const proposedSessions = sessionsWithExercise(program, session.id, candidate.exerciseId, previousExercise, context);
                const checked = transaction.evaluate(proposedSessions);
                if (checked.audit.result === 'pass') {
                    program = { ...checked.base, audit: checked.audit, rationale: [...program.rationale, `${previousExercise.name} was retained across the phase transition because ${successful.has(previousExercise.exerciseId) ? 'recent performance supported continuity' : 'the prior roster supported continuity'} and the target-phase program still passed audit.`] };
                    alreadyUsed.delete(candidate.exerciseId);
                    alreadyUsed.add(previousExercise.exerciseId);
                    break;
                }
            }
        }
    }

    // Preserve established productive accessory coverage when moving to strength.
    // This is deliberately source-bounded: neither exercise count nor unused clock time is a target.
    if (priorVariety && effectiveRequest.preferences.volumeApproach !== 'minimalist') {
        const prescriptions = createMusclePrescriptions(effectiveRequest, target);
        const priorRegions = publicMevLedger(previous.sessions, context.exerciseMap);
        const policy = {...phasePolicyFor(target), blockWeeks: nextBlockWeeks,
            requestedProgressionStyle: effectiveRequest.preferences.progressionStyle};
        const targets = prescriptions.map(p => ({...p, ...strengthContinuityDose(p, previous.muscleLedger[p.muscle], effectiveRequest.preferences)}));
        const weight = p => ({primary:3,specialization:2.6,high:1.9,normal:1,maintenance:0}[p] ?? 1);
        const regionalTarget = Object.fromEntries(PUBLIC_MEV_REGIONS.map(region=>{
            const p=targets.find(p=>p.muscle===PUBLIC_REGION_MUSCLE[region]);
            return [region, Math.min((priorRegions[region]??0)*.65, (p?.target??0)*(p?.muscle==='back'?.5:1))];
        }));
        const gap = (a,b,t)=>Math.max(0,Math.min(b,t)-Math.min(a,t));
        for (let step=0;step<previous.sessions.length*2;step++) {
            const recovery = assessWeeklyRecovery(program.sessions,effectiveRequest);
            const beforeRegions=publicMevLedger(program.sessions,context.exerciseMap);
            let best=null;
            for (const [si,session] of program.sessions.entries()) {
                const prior=previousByTargetSession.get(session.id);
                if (!prior || prior.intent!==session.intent) continue;
                for (const old of prior.exercises) {
                    if (!['hypertrophy_compound','hypertrophy_isolation'].includes(old.role) || replaceIds.has(old.exerciseId)
                        || !retainable(old.exerciseId) || evidence.fatigueLimitedExerciseIds?.includes(old.exerciseId) || evidence.techniqueLimitedExerciseIds?.includes(old.exerciseId) || session.exercises.some(e=>e.exerciseId===old.exerciseId)) continue;
                    const def=context.exerciseById(old.exerciseId),muscle=def&&primaryMuscle(def);
                    // A prior verified, low-fatigue arm/delt isolation on an upper-body
                    // day is not newly invented spillover. Retain it when its weekly dose
                    // is still useful. Never broaden this to lower days or compounds.
                    const priorUpperAccessory = def && !def.flags.compound && ['push','pull','chest','back_day','upper','shoulders','arms','chest_back','shoulders_arms','torso'].includes(session.intent)
                        && ['biceps','triceps','side_delts','rear_delts','forearms'].includes(muscle);
                    if (!def || !muscle || (!(INTENT_MUSCLES[session.intent]??INTENT_MUSCLES.full).includes(muscle) && !priorUpperAccessory)
                        || !context.equipmentEligible(def,session.day) || def.fatigue.systemic>4 || def.fatigue.lowerBack>2) continue;
                    if (avoidableExerciseOverlap(def,old.role,session.exercises.map(e=>({def:context.exerciseById(e.exerciseId),role:e.role})),{priority:effectiveRequest.goal.musclePriorities[muscle]})) continue;
                    const maxSets=Math.min(4,old.sets,old.workingSetCap??Infinity);
                    for (let sets=2; sets<=maxSets;sets++) {
                        const addition=makePlanned(def,old.role,sets,policy,effectiveRequest.athlete.experience);
                        const exercises=[...session.exercises,addition];
                        const minutes=estimateSessionMinutes(exercises);
                        if(minutes>session.maxMinutes)continue;
                        const sessions=program.sessions.map((s,i)=>i===si?{...s,exercises,estimatedMinutes:minutes}:s);
                        const afterRecovery=assessWeeklyRecovery(sessions,effectiveRequest);
                        if(afterRecovery.hardCollisions>recovery.hardCollisions)continue;
                        const checked=transaction.evaluate(sessions);
                        if(checked.audit.result!=='pass')continue;
                        if(targets.some(p=>checked.base.muscleLedger[p.muscle].fractionalSets>Math.max(p.upper,program.muscleLedger[p.muscle].fractionalSets)+.001))continue;
                        const afterRegions=publicMevLedger(sessions,context.exerciseMap);
                        const gain=targets.reduce((n,p)=>n+weight(p.priority)*(gap(program.muscleLedger[p.muscle].fractionalSets,checked.base.muscleLedger[p.muscle].fractionalSets,p.target)+gap(program.muscleLedger[p.muscle].directSets,checked.base.muscleLedger[p.muscle].directSets,p.directTarget)),0)
                            +PUBLIC_MEV_REGIONS.reduce((n,r)=>n+weight(effectiveRequest.goal.musclePriorities[PUBLIC_REGION_MUSCLE[r]])*gap(beforeRegions[r],afterRegions[r],regionalTarget[r]),0);
                        if(gain<=.05)continue;
                        const score=gain/(Math.max(1,minutes-session.estimatedMinutes))-.02*Math.max(0,afterRecovery.score-recovery.score);
                        if(!best||score>best.score+.0001)best={checked,score,name:addition.name};
                    }
                }
            }
            if(!best)break;
            program={...best.checked.base,audit:best.checked.audit,rationale:[...program.rationale,`${best.name} retained for productive strength-phase accessory coverage.`]};
        }
    }

    // M189: exercise identity continuity no longer means progression-method continuity. Re-select the
    // method after the target prescription is known, using history only where the exercise actually has it.
    const adaptive = applyAdaptiveProgressionStyles(program, previous, effectiveRequest, target, evidence, context);
    program = adaptive.program;

    const priorExerciseIds = new Set(previous.sessions.flatMap(s => s.exercises.map(e => e.exerciseId)));
    const finalExerciseIds = new Set(program.sessions.flatMap(s => s.exercises.map(e => e.exerciseId)));
    const eligible = [...successful].filter(id => priorExerciseIds.has(id));
    const preserved = eligible.filter(id => finalExerciseIds.has(id));
    const replaced = eligible.filter(id => !finalExerciseIds.has(id));
    const retentionRate = eligible.length ? preserved.length / eligible.length : 1;
    // A phase transition can intentionally shrink the exercise menu while introducing required strength
    // anchors. Raw retained/eligible therefore understates continuity whenever there are fewer legitimate
    // target-phase slots than successful prior exercises (e.g. 31-slot hypertrophy -> 18-slot strength PPL).
    // Reserve only NEW strength-role slots here; retained prior strength work remains a continuity success.
    const finalExercises = program.sessions.flatMap(session => session.exercises);
    const structuralNewStrengthSlots = finalExercises.filter(ex => (ex.role === 'primary_strength' || ex.role === 'secondary_strength') && !priorExerciseIds.has(ex.exerciseId)).length;
    const continuityCapacity = Math.max(0, Math.min(eligible.length, finalExercises.length - structuralNewStrengthSlots));
    const capacityAdjustedRetentionRate = continuityCapacity > 0 ? Math.min(1, preserved.length / continuityCapacity) : 1;
    const continuity = {
        previousPhase: previous.phase,
        nextPhase: target,
        eligibleSuccessfulExercises: eligible.length,
        retainedSuccessfulExercises: preserved.length,
        retentionRate,
        continuityCapacity,
        capacityAdjustedRetentionRate,
        structuralNewStrengthSlots,
        preservedExerciseIds: preserved,
        replacedDespiteSuccess: replaced,
        progressionMethodChanges: adaptive.changes,
        rationale: eligible.length
            ? `${preserved.length}/${eligible.length} recently successful exercises were retained (${preserved.length}/${continuityCapacity} of structurally available continuity slots) while applying the target phase prescription.`
            : planned.size ? 'The planned predecessor roster informed exercise continuity; no measured success was assumed.' : 'No recent successful-exercise evidence was available, so the target phase was generated without measured continuity preferences.'
    };
    const progressionSummary = adaptive.changes.length
        ? `${adaptive.changes.length} retained exercise progression method${adaptive.changes.length === 1 ? ' was' : 's were'} re-selected for the new phase/history evidence.`
        : 'Retained exercise progression methods remained appropriate after the block review.';
    program = withProgramExplainability(program, effectiveRequest, [
        historyDecision('Phase transition continuity', eligible.length ? `${preserved.length}/${continuityCapacity} structurally retainable successful exercises preserved` : 'Target phase generated without prior success evidence', continuity.rationale, { eligibleSuccessfulExercises: eligible.length, retainedSuccessfulExercises: preserved.length, continuityCapacity, capacityAdjustedRetentionRate: Math.round(capacityAdjustedRetentionRate * 1000) / 1000, structuralNewStrengthSlots }, replaced.length ? [`${replaced.length} successful exercise identities changed where the target phase or compatibility constraints required it.`] : ['No successful exercise identity was changed unnecessarily.']),
        historyDecision('Progression method review', adaptive.changes.length ? `${adaptive.changes.length} methods re-selected` : 'No method change required', progressionSummary, { progressionMethodChanges: adaptive.changes.length }, adaptive.changes.slice(0, 4).map(change => `${change.exerciseName}: ${change.previousStyle} → ${change.selectedStyle}. ${change.reason}`))
    ]);
    program = withBlockReviewExplainability(previous, program, effectiveRequest, {
        continuity,
        transitionReason: `The training cycle advanced from ${String(previous.phase || 'the prior focus').replace(/_/g, ' ')} to ${String(target || program.phase || 'the next focus').replace(/_/g, ' ')}.`,
        reasonCodes: ['block:transition:reviewed', 'progression:auto:reviewed']
    });
    return {
        program,
        continuity,
        request: effectiveRequest,
        capacityAdjustment: generation.adjusted ? {
            requestedTargetExercises: generation.requestedTarget,
            effectiveTargetExercises: generation.effectiveTarget,
            requestedMinimumMinutes: generation.requestedMinimumMinutes,
            effectiveMinimumMinutes: generation.effectiveMinimumMinutes
        } : null
    };
}

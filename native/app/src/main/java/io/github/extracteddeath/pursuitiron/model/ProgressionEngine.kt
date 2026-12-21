// Pursuit Iron — model/ProgressionEngine.kt
//
// Per-set progression advice for the logger (badge, recommended load and reps,
// PR in reach) across the progression methods plus Auto.
//
// STATUS: approximation. :engine owns double progression
// (OrdinaryDoubleProgression) and strength continuation (StrengthProgression),
// both with tests; progression-selection is still to port.

package io.github.extracteddeath.pursuitiron.model

import kotlin.math.max
import kotlin.math.roundToInt

enum class AdviceTone {
    Neutral,
    Positive,
    Amber,
    Accent,
}

data class ProgressionSetAdvice(
    val setId: String,
    val badge: String?,
    val recommendedWeightLbs: Int,
    val recommendedReps: Int,
    val tone: AdviceTone = AdviceTone.Neutral,
)

data class PrInReachInfo(
    val setId: String,
    val setNumber: Int,
    val weightLbs: Int,
    val reps: Int,
    val prLabel: String,
) {
    val summaryText: String
        get() = "Set $setNumber · $weightLbs × $reps ($prLabel)"
}

data class EngineEvaluation(
    val method: ProgressionMethod,
    val shortBadge: String,
    val loadRangeLabel: String,
    val whyHeadline: String,
    val whyDetail: String,
    val perSetAdvice: Map<String, ProgressionSetAdvice>,
    val prInReach: PrInReachInfo?,
    val averageLoadLbs: Int?,
    val liveAdjustment: RewriteEngineRules.LiveAdjustmentAdvice? = null,
    val adaptiveRestAdvice: RewriteEngineRules.AdaptiveRestAdvice? = null,
    val warmupRamp: List<RewriteEngineRules.WarmupTarget> = emptyList(),
    val effortAdjustedE1rmLbs: Int? = null,
    val schemeReview: StrengthSchemes.SchemeReview? = null,
    val percentageTargets: List<StrengthSchemes.ResolvedSchemeSet> = emptyList(),
    val repFlexBridge: CoachGuardrails.RepFlexBridge? = null,
    val injuryRestriction: CoachGuardrails.InjuryRestrictionAdvice? = null,
)

/**
 * Deterministic pure-Kotlin suite implementing all six progression engines (+ Auto).
 * Produces live per-set badges, recommended loads/reps, plain-English "Why" explanations,
 * a single authoritative PR-in-reach callout, and one-tap average load when sets vary.
 */
object ProgressionEngine {

    fun resolveMethod(exercise: WorkoutExercise): ProgressionMethod {
        exercise.progressionType?.let { return it }
        val text = exercise.progressionMethod.lowercase()
        return when {
            text.contains("dynamic") -> ProgressionMethod.DynamicDouble
            text.contains("double") -> ProgressionMethod.DoubleProgression
            text.contains("ladder") -> ProgressionMethod.RepLadder
            text.contains("linear") || text.contains("lp") -> ProgressionMethod.LinearLp
            text.contains("wave") -> ProgressionMethod.WaveLoading
            text.contains("e1rm") || text.contains("autoreg") -> ProgressionMethod.E1rmAuto
            else -> ProgressionMethod.Auto
        }
    }

    fun parseRepFloor(targetLabel: String, fallback: Int): Int {
        val matchRange = Regex("(\\d+)\\s*[–-]\\s*(\\d+)").find(targetLabel)
        if (matchRange != null) {
            return matchRange.groupValues[1].toIntOrNull() ?: fallback
        }
        val singleMatch = Regex("^\\s*(\\d+)").find(targetLabel)
        return singleMatch?.groupValues?.get(1)?.toIntOrNull() ?: fallback
    }

    fun parseRepCeiling(targetLabel: String, fallback: Int): Int {
        val matchRange = Regex("(\\d+)\\s*[–-]\\s*(\\d+)").find(targetLabel)
        if (matchRange != null) {
            return matchRange.groupValues[2].toIntOrNull() ?: fallback
        }
        val singleMatch = Regex("^\\s*(\\d+)").find(targetLabel)
        return singleMatch?.groupValues?.get(1)?.toIntOrNull() ?: fallback
    }

    private fun roundToStep(raw: Double, step: Int = 5): Int {
        val safeStep = max(1, step)
        return ((raw / safeStep).roundToInt() * safeStep).coerceAtLeast(0)
    }

    private fun stepIncrement(exercise: WorkoutExercise, refLoad: Int): Int = when {
        exercise.usesBarbell && refLoad >= 185 -> 5
        exercise.usesBarbell -> 5
        refLoad <= 30 -> 5
        else -> 5
    }

    fun resolveBarWeightLbs(exercise: WorkoutExercise, bars: BarWeightConfig): Int {
        val lower = exercise.name.lowercase()
        val equip = exercise.equipment.lowercase()
        return when {
            lower.contains("ssb") || lower.contains("safety") || equip.contains("ssb") -> bars.ssbBarLbs
            lower.contains("women") || equip.contains("women") || exercise.barWeightLbs == 35 -> bars.womensBarLbs
            lower.contains("smith") || equip.contains("smith") -> bars.smithBarLbs
            lower.contains("ez") || equip.contains("ez") -> bars.ezCurlBarLbs
            lower.contains("trap") || lower.contains("hex") || equip.contains("trap") -> bars.trapBarLbs
            else -> bars.barbellLbs
        }
    }

    fun evaluate(
        exercise: WorkoutExercise,
        weekNumber: Int,
        recordProfile: LiftRecordProfile?,
        gym: GymProfile? = null,
        activeInjuries: List<InjuryEntry> = emptyList(),
    ): EngineEvaluation {
        val method = resolveMethod(exercise)
        val workingSets = exercise.sets.filter { it.type.countsTowardProgression }
        val activeWorking = workingSets.ifEmpty { exercise.sets }
        val step = stepIncrement(exercise, activeWorking.firstOrNull()?.weightLbs ?: 45)
        val waveIndex = ((weekNumber - 1).coerceAtLeast(0) % 3) + 1 // 1, 2, 3

        val advice = linkedMapOf<String, ProgressionSetAdvice>()
        val loggedWorking = workingSets.filter { it.isLogged }
        val topLogged = loggedWorking.maxByOrNull { estimateOneRepMax(it.weightLbs, it.reps + it.restPauseClusters.sum()) }
        val topSetId = workingSets.firstOrNull()?.id

        val shortBadge: String
        val whyHeadline: String
        val whyDetail: String
        val inventory = gym?.let { RewriteEngineRules.buildLoadInventory(exercise, it) }
            ?: (5..600 step 5).toList()
        val schemeConfig = exercise.percentageScheme
        val percentageTargets = if (schemeConfig != null) {
            StrengthSchemes.resolveTargets(schemeConfig, inventory)
        } else {
            emptyList()
        }
        val schemeReview = if (schemeConfig != null) {
            StrengthSchemes.reviewSchemeExposure(schemeConfig, exercise, inventory)
        } else {
            null
        }

        if (schemeConfig != null) {
            shortBadge = schemeConfig.shortTag
            whyHeadline = "${schemeConfig.scheme.title} · ${schemeConfig.scheme.basisKind.shortLabel} ${schemeConfig.basisLbs} lb"
            whyDetail = "${schemeConfig.scheme.summary}. Loads are rounded down to your active gym's available plates and rack; reviews never mutate your sets automatically."
            workingSets.forEachIndexed { idx, set ->
                val resolved = percentageTargets.getOrNull(idx) ?: return@forEachIndexed
                val badge = if (resolved.amrap) "${resolved.percentLabel} AMRAP" else resolved.percentLabel
                advice[set.id] = ProgressionSetAdvice(
                    setId = set.id,
                    badge = badge,
                    recommendedWeightLbs = resolved.weightLbs,
                    recommendedReps = resolved.reps,
                    tone = when {
                        resolved.amrap -> AdviceTone.Amber
                        resolved.isDeload -> AdviceTone.Neutral
                        else -> AdviceTone.Accent
                    },
                )
            }
        } else when (method) {
            ProgressionMethod.DoubleProgression -> {
                val allHitCeiling = workingSets.isNotEmpty() && workingSets.all { set ->
                    val ceil = parseRepCeiling(set.targetLabel, set.lastReps)
                    val basisReps = if (set.isLogged) set.reps else set.lastReps
                    val basisRir = if (set.isLogged) set.rir else set.targetRir
                    basisReps >= ceil && basisRir <= set.targetRirHigh
                }
                shortBadge = if (allHitCeiling) "Double · +$step" else "Double"
                whyHeadline = if (allHitCeiling) {
                    "All sets hit ceiling · bump +$step lb"
                } else {
                    "Fill top reps across every set"
                }
                whyDetail = if (allHitCeiling) {
                    "Every working set reached its rep ceiling at or below goal RIR. Add $step lb across the board and rebuild from the bottom of the rep range."
                } else {
                    val sampleCeil = parseRepCeiling(activeWorking.firstOrNull()?.targetLabel.orEmpty(), 8)
                    "Keep load steady until every working set hits $sampleCeil reps at goal RIR—then add $step lb to all sets together."
                }
                exercise.sets.forEach { set ->
                    if (!set.type.countsTowardProgression) return@forEach
                    val ceil = parseRepCeiling(set.targetLabel, set.lastReps)
                    val floor = parseRepFloor(set.targetLabel, ceil)
                    val recW = if (allHitCeiling) set.lastWeightLbs + step else set.weightLbs
                    val recR = if (allHitCeiling) floor else (set.lastReps + 1).coerceAtMost(ceil)
                    val badge = when {
                        allHitCeiling -> "+$step READY"
                        set.reps >= ceil && set.rir <= set.targetRirHigh -> "CAP HIT"
                        else -> "GOAL $ceil"
                    }
                    advice[set.id] = ProgressionSetAdvice(
                        setId = set.id,
                        badge = badge,
                        recommendedWeightLbs = recW,
                        recommendedReps = recR,
                        tone = if (allHitCeiling || (set.reps >= ceil && set.rir <= set.targetRirHigh)) AdviceTone.Positive else AdviceTone.Neutral,
                    )
                }
            }

            ProgressionMethod.DynamicDouble -> {
                var readyCount = 0
                exercise.sets.forEach { set ->
                    if (!set.type.countsTowardProgression) return@forEach
                    val ceil = parseRepCeiling(set.targetLabel, set.lastReps)
                    val floor = parseRepFloor(set.targetLabel, ceil)
                    val hitLastOrNow = if (set.isLogged) {
                        set.reps >= ceil && set.rir <= set.targetRirHigh
                    } else {
                        set.lastReps >= ceil
                    }
                    if (hitLastOrNow) readyCount++
                    val recW = if (hitLastOrNow) set.lastWeightLbs + step else set.weightLbs
                    val recR = if (hitLastOrNow) floor else (set.lastReps + 1).coerceAtMost(ceil)
                    advice[set.id] = ProgressionSetAdvice(
                        setId = set.id,
                        badge = if (hitLastOrNow) "+$step READY" else "REP ${recR.coerceAtMost(ceil)}/$ceil",
                        recommendedWeightLbs = recW,
                        recommendedReps = recR,
                        tone = if (hitLastOrNow) AdviceTone.Positive else AdviceTone.Neutral,
                    )
                }
                shortBadge = if (readyCount > 0) "Dynamic · $readyCount ready" else "Dynamic Double"
                whyHeadline = if (readyCount > 0) {
                    "$readyCount ${if (readyCount == 1) "set" else "sets"} earned an independent +$step lb"
                } else {
                    "Each set progresses on its own"
                }
                whyDetail = "Dynamic Double Progression evaluates every working set individually: once a single set hits top reps at or below goal RIR, that set jumps +$step lb without waiting for the rest."
            }

            ProgressionMethod.RepLadder -> {
                val sampleSet = activeWorking.firstOrNull()
                val floor = parseRepFloor(sampleSet?.targetLabel.orEmpty(), 6)
                val ceil = parseRepCeiling(sampleSet?.targetLabel.orEmpty(), floor + 2)
                val totalRungs = (ceil - floor + 1).coerceAtLeast(1)
                val avgReps = if (activeWorking.isEmpty()) floor else activeWorking.map { if (it.isLogged) it.reps else it.lastReps }.average().roundToInt()
                val currentRung = (avgReps - floor + 1).coerceIn(1, totalRungs)
                val climbingComplete = currentRung >= totalRungs && activeWorking.all { (if (it.isLogged) it.reps else it.lastReps) >= ceil }

                shortBadge = if (climbingComplete) "Ladder · +$step" else "Ladder · $currentRung/$totalRungs"
                whyHeadline = if (climbingComplete) {
                    "Top rung cleared · bump +$step lb"
                } else {
                    "Rung $currentRung of $totalRungs · add +1 rep"
                }
                whyDetail = "Rep Ladder climbs one rung per exposure from $floor to $ceil reps at the same load. Once every set clears $ceil reps, bump +$step lb and reset back to $floor."
                exercise.sets.forEach { set ->
                    if (!set.type.countsTowardProgression) return@forEach
                    val sFloor = parseRepFloor(set.targetLabel, floor)
                    val sCeil = parseRepCeiling(set.targetLabel, ceil)
                    val rungs = (sCeil - sFloor + 1).coerceAtLeast(1)
                    val basis = if (set.isLogged) set.reps else set.lastReps
                    val rung = (basis - sFloor + 1).coerceIn(1, rungs)
                    val recW = if (climbingComplete) set.lastWeightLbs + step else set.weightLbs
                    val recR = if (climbingComplete) sFloor else (basis + 1).coerceAtMost(sCeil)
                    advice[set.id] = ProgressionSetAdvice(
                        setId = set.id,
                        badge = if (climbingComplete) "RESET +$step" else "STEP $rung/$rungs",
                        recommendedWeightLbs = recW,
                        recommendedReps = recR,
                        tone = if (climbingComplete) AdviceTone.Positive else AdviceTone.Accent,
                    )
                }
            }

            ProgressionMethod.LinearLp -> {
                val allHitTarget = workingSets.isNotEmpty() && workingSets.all { set ->
                    val floor = parseRepFloor(set.targetLabel, set.lastReps)
                    val basisR = if (set.isLogged) set.reps else set.lastReps
                    val basisRir = if (set.isLogged) set.rir else set.targetRir
                    basisR >= floor && basisRir <= set.targetRirHigh + 1
                }
                shortBadge = if (allHitTarget) "Linear · +$step" else "Linear"
                whyHeadline = if (allHitTarget) {
                    "Add +$step lb straight to the bar"
                } else {
                    "Match last load & secure clean reps"
                }
                whyDetail = "Linear progression adds +$step lb after each successful session where all working sets clear the target reps with steady bar speed."
                exercise.sets.forEach { set ->
                    if (!set.type.countsTowardProgression) return@forEach
                    val floor = parseRepFloor(set.targetLabel, set.reps)
                    val recW = if (allHitTarget) set.lastWeightLbs + step else set.lastWeightLbs
                    advice[set.id] = ProgressionSetAdvice(
                        setId = set.id,
                        badge = if (allHitTarget) "+$step LP" else "HOLD",
                        recommendedWeightLbs = recW,
                        recommendedReps = floor,
                        tone = if (allHitTarget) AdviceTone.Positive else AdviceTone.Neutral,
                    )
                }
            }

            ProgressionMethod.WaveLoading -> {
                val (waveTag, waveLabel, mult) = when (waveIndex) {
                    1 -> Triple("WAVE L", "Base · 78%", 0.96)
                    2 -> Triple("WAVE M", "Build · 84%", 1.00)
                    else -> Triple("WAVE H", "Peak · 90%", 1.04)
                }
                shortBadge = "Wave · W$waveIndex"
                whyHeadline = "Week $waveIndex ($waveLabel)"
                whyDetail = "Wave Loading rotates a 3-week cycle (Base → Build → Peak). Base builds clean volume, Build matches target load, and Peak pushes +4% before cycling up."
                exercise.sets.forEach { set ->
                    if (!set.type.countsTowardProgression) return@forEach
                    val base = set.lastWeightLbs.coerceAtLeast(set.weightLbs)
                    val waveLoad = roundToStep(base * mult, step = 5).coerceAtLeast(0)
                    val waveReps = when (waveIndex) {
                        1 -> (parseRepCeiling(set.targetLabel, set.reps))
                        2 -> parseRepFloor(set.targetLabel, set.reps) + 1
                        else -> (parseRepFloor(set.targetLabel, set.reps) - 1).coerceAtLeast(1)
                    }
                    advice[set.id] = ProgressionSetAdvice(
                        setId = set.id,
                        badge = waveTag,
                        recommendedWeightLbs = waveLoad,
                        recommendedReps = waveReps,
                        tone = if (waveIndex == 3) AdviceTone.Amber else AdviceTone.Accent,
                    )
                }
            }

            ProgressionMethod.E1rmAuto -> {
                val reliableE1rms = loggedWorking.mapNotNull {
                    RewriteEngineRules.estimateEffortAdjustedE1rm(
                        it.weightLbs,
                        it.reps + it.restPauseClusters.sum(),
                        it.rir,
                    )
                }
                val weakestReliable = reliableE1rms.minOrNull()
                val refE1rm = weakestReliable
                    ?: topLogged?.let { estimateOneRepMax(it.weightLbs, it.reps + it.restPauseClusters.sum()) }
                    ?: recordProfile?.bestE1rmLbs
                    ?: exercise.e1rmCurrent
                shortBadge = if (weakestReliable != null) "e1RM · RIR-adj" else "e1RM Auto"
                whyHeadline = when {
                    weakestReliable != null -> "Weakest RIR-adj e1RM ($weakestReliable lb) sets pace"
                    topLogged != null -> "Scaled from Set ${topLogged.number} e1RM ($refE1rm lb)"
                    else -> "Back-offs scale from your top set"
                }
                whyDetail = if (weakestReliable != null) {
                    "Effort-adjusted Epley uses load × (30 + reps + RIR) / 30 on reliable sets (1–10 reps, 0–4 RIR). Using your weakest logged set ($weakestReliable lb) prevents over-shooting back-offs."
                } else {
                    "Your top set acts as today's readiness gauge. Back-off sets target ~88–90% of the top set's effective load from live e1RM ($refE1rm lb)."
                }
                exercise.sets.forEachIndexed { idx, set ->
                    if (!set.type.countsTowardProgression) return@forEachIndexed
                    val isTop = set.id == topSetId
                    val targetReps = parseRepFloor(set.targetLabel, set.reps).coerceAtLeast(1)
                    val computedBackoff = if (refE1rm > 0) {
                        roundToStep((refE1rm / (1.0 + targetReps / 30.0)) * 0.90, step = 5)
                    } else {
                        roundToStep(set.weightLbs * 0.90, step = 5)
                    }
                    advice[set.id] = ProgressionSetAdvice(
                        setId = set.id,
                        badge = if (isTop) "TOP" else "BACK-OFF",
                        recommendedWeightLbs = if (isTop) set.weightLbs else computedBackoff,
                        recommendedReps = set.reps,
                        tone = if (isTop) AdviceTone.Amber else AdviceTone.Neutral,
                    )
                }
            }

            ProgressionMethod.Auto -> {
                shortBadge = "Auto"
                val firstWeight = activeWorking.firstOrNull()?.weightLbs ?: 0
                val hasBackoff = activeWorking.any { it.weightLbs < firstWeight }
                whyHeadline = if (hasBackoff) "Top set sets the pace · back-offs −10%" else "Balanced load & RIR tracking"
                whyDetail = "Pursuit monitors bar effort and RIR drift: hit your top set cleanly to earn load jumps, while back-offs stay ~10% lighter to lock in high-quality volume."
                exercise.sets.forEach { set ->
                    if (!set.type.countsTowardProgression) return@forEach
                    val isTop = set.id == topSetId
                    val badge = when {
                        isTop && hasBackoff -> "TOP"
                        hasBackoff && set.weightLbs < firstWeight -> "BACK-OFF"
                        else -> null
                    }
                    advice[set.id] = ProgressionSetAdvice(
                        setId = set.id,
                        badge = badge,
                        recommendedWeightLbs = set.weightLbs,
                        recommendedReps = set.reps,
                        tone = if (isTop && hasBackoff) AdviceTone.Amber else AdviceTone.Neutral,
                    )
                }
            }
        }

        // Load range label
        val weights = activeWorking.map { it.weightLbs }.filter { it > 0 }
        val minW = weights.minOrNull() ?: 0
        val maxW = weights.maxOrNull() ?: 0
        val loadRangeLabel = when {
            weights.isEmpty() -> "Bodyweight"
            minW == maxW -> "$minW lb"
            else -> "$minW–$maxW lb"
        }

        // Single authoritative PR-in-reach check across UNLOGGED working sets only
        val bestE1rm = recordProfile?.bestE1rmLbs ?: exercise.e1rmCurrent
        val bestWeight = recordProfile?.heaviestWeightLbs ?: 0
        val prInReach = if (bestE1rm <= 0) null else {
            workingSets
                .filter { !it.isLogged }
                .firstNotNullOfOrNull { set ->
                    val est = estimateOneRepMax(set.weightLbs, set.reps + set.restPauseClusters.sum())
                    val beatsWeight = bestWeight > 0 && set.weightLbs > bestWeight && set.reps >= 1
                    val beatsE1rm = est > bestE1rm
                    when {
                        beatsWeight -> PrInReachInfo(set.id, set.number, set.weightLbs, set.reps, "Weight PR")
                        beatsE1rm -> PrInReachInfo(set.id, set.number, set.weightLbs, set.reps, "e1RM $est lb")
                        else -> null
                    }
                }
        }

        // One-tap average load only when unlogged working sets differ in weight
        val unloggedWorking = workingSets.filter { !it.isLogged && it.weightLbs > 0 }
        val averageLoadLbs = if (unloggedWorking.size >= 2 && unloggedWorking.map { it.weightLbs }.distinct().size > 1) {
            roundToStep(unloggedWorking.map { it.weightLbs }.average(), step = 5)
        } else {
            null
        }

        val liveAdjustment = RewriteEngineRules.reviewLiveAdjustment(exercise, inventory)
        val adaptiveRest = RewriteEngineRules.reviewAdaptiveRest(exercise)
        val warmupRamp = gym?.let { RewriteEngineRules.buildWarmupRamp(exercise, it) } ?: emptyList()
        val effortAdjustedE1rm = loggedWorking.mapNotNull {
            RewriteEngineRules.estimateEffortAdjustedE1rm(
                it.weightLbs,
                it.reps + it.restPauseClusters.sum(),
                it.rir,
            )
        }.maxOrNull()

        // Wave 3: rep-flex coarse-load bridge (non-barbell accessories on Double/Dynamic Double)
        val repFlexBridge = if (
            schemeConfig == null &&
            method in setOf(ProgressionMethod.DoubleProgression, ProgressionMethod.DynamicDouble)
        ) {
            val sample = activeWorking.firstOrNull()
            if (sample != null) {
                val floor = parseRepFloor(sample.targetLabel, sample.reps)
                val ceil = parseRepCeiling(sample.targetLabel, max(floor, sample.reps))
                CoachGuardrails.reviewRepFlexBridge(
                    exercise = exercise,
                    availableLoads = inventory,
                    nominalMinReps = floor,
                    nominalMaxReps = ceil,
                    targetRir = sample.targetRir.coerceAtLeast(1),
                )
            } else null
        } else null

        val injuryRestriction = CoachGuardrails.reviewInjuryRestriction(
            exercise = exercise,
            activeInjuries = activeInjuries,
            availableLoads = inventory,
        )

        return EngineEvaluation(
            method = method,
            shortBadge = if (repFlexBridge != null) repFlexBridge.badge else shortBadge,
            loadRangeLabel = loadRangeLabel,
            whyHeadline = repFlexBridge?.headline ?: whyHeadline,
            whyDetail = repFlexBridge?.detail ?: whyDetail,
            perSetAdvice = advice,
            prInReach = prInReach,
            averageLoadLbs = averageLoadLbs,
            liveAdjustment = liveAdjustment,
            adaptiveRestAdvice = adaptiveRest,
            warmupRamp = warmupRamp,
            effortAdjustedE1rmLbs = effortAdjustedE1rm,
            schemeReview = schemeReview,
            percentageTargets = percentageTargets,
            repFlexBridge = repFlexBridge,
            injuryRestriction = injuryRestriction,
        )
    }

    fun applyEngineToExercise(
        exercise: WorkoutExercise,
        method: ProgressionMethod,
        weekNumber: Int,
        recordProfile: LiftRecordProfile?,
    ): WorkoutExercise {
        val updatedMeta = exercise.copy(
            progressionType = method,
            progressionMethod = method.title,
            percentageScheme = null,
        )
        val eval = evaluate(updatedMeta, weekNumber, recordProfile)
        return updatedMeta.copy(
            sets = updatedMeta.sets.map { set ->
                if (set.isLogged || !set.type.countsTowardProgression) set
                else {
                    val rec = eval.perSetAdvice[set.id] ?: return@map set
                    set.copy(
                        weightLbs = rec.recommendedWeightLbs,
                        reps = rec.recommendedReps.coerceAtLeast(1),
                    )
                }
            },
        )
    }
}

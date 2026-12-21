// Pursuit Iron — model/RewriteEngineRules.kt
//
// Load rounding, effort-adjusted e1RM, warm-up ramps, technique eligibility,
// live adjustment and progression auto-selection, as the logger consumes them.
//
// STATUS: unverified re-implementation. :engine already has exact loads per slot
// (ScheduledIssuance.ExactStock) and amplifier/technique replay; load-inventory
// rounding, strength-loading, warm-up policy and progression-selection are not
// ported yet. See native/ENGINE-MAP.md.

package io.github.extracteddeath.pursuitiron.model

import kotlin.math.floor
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Screen-side re-implementation (not parity tested) of rules from rewrite-engine/:
 * - load-inventory.mjs (equipment-aware available load rounding)
 * - strength-loading.mjs (effort-adjusted Epley numerator + reliability gates)
 * - warmup-policy.mjs (primary/secondary strength warm-up ramps)
 * - technique-policy.mjs (myo-reps, drop-set ceilings, lengthened partials eligibility)
 * - live-adjustment.mjs (rep-cap, 2-miss load drop, adaptive rest — always explicit opt-in)
 * - progression-selection.mjs (deterministic auto-selection decision tree)
 */
object RewriteEngineRules {

    data class WarmupTarget(
        val stepNumber: Int,
        val weightLbs: Int,
        val reps: Int,
        val restSeconds: Int,
        val percentOfWorking: Int,
    )

    sealed class LiveAdjustmentAdvice {
        abstract val targetSetId: String
        abstract val targetSetNumber: Int
        abstract val headline: String
        abstract val detail: String
        abstract val actionLabel: String

        data class RepCap(
            override val targetSetId: String,
            override val targetSetNumber: Int,
            val fromReps: Int,
            val toReps: Int,
            override val headline: String,
            override val detail: String,
            override val actionLabel: String = "Cap at $toReps",
        ) : LiveAdjustmentAdvice()

        data class LoadReduction(
            override val targetSetId: String,
            override val targetSetNumber: Int,
            val fromWeightLbs: Int,
            val toWeightLbs: Int,
            val resetReps: Int,
            override val headline: String,
            override val detail: String,
            override val actionLabel: String = "Drop to $toWeightLbs lb",
        ) : LiveAdjustmentAdvice()
    }

    data class AdaptiveRestAdvice(
        val extraSeconds: Int,
        val currentRestSeconds: Int,
        val proposedRestSeconds: Int,
        val reason: String,
    )

    private val lengthenedBiasKeys = listOf(
        "cable fly",
        "pec deck",
        "preacher curl",
        "incline curl",
        "incline db curl",
        "overhead cable triceps",
        "overhead triceps",
        "oh cable ext",
        "seated leg curl",
        "calf raise",
        "cable lateral raise",
    )

    // --- strength-loading.mjs ---

    /**
     * Exact effort-adjusted Epley numerator in (lb * 30).
     * Rejects high-rep / high-RIR / extrapolated observations (reps > 10, rir > 4, reps + rir > 12)
     * so progression gating never treats endurance guesses as strength capacity.
     */
    fun estimateStrengthNumerator(weightLbs: Int, reps: Int, rir: Int): Int? {
        if (weightLbs <= 0 || reps !in 1..10 || rir !in 0..4 || reps + rir > 12) return null
        return weightLbs * (30 + reps + rir)
    }

    fun estimateEffortAdjustedE1rm(weightLbs: Int, reps: Int, rir: Int): Int? {
        val numerator = estimateStrengthNumerator(weightLbs, reps, rir) ?: return null
        return (numerator / 30f).roundToInt()
    }

    fun isReliableForStrengthProgression(reps: Int, rir: Int): Boolean =
        reps in 1..10 && rir in 0..4 && reps + rir <= 12

    // --- load-inventory.mjs ---

    /**
     * Builds sorted ascending list of physically loadable weights for the exercise
     * using the active gym's bar weight, owned plate pairs, or dumbbell rack.
     */
    fun buildLoadInventory(exercise: WorkoutExercise, gym: GymProfile): List<Int> {
        if (exercise.usesBarbell) {
            val bar = ProgressionEngine.resolveBarWeightLbs(exercise, gym.barWeights)
            val owned = gym.platePairsOwned.entries
                .filter { it.value > 0 && it.key > 0.0 }
                .sortedByDescending { it.key }
            val minPlateIncrement = owned.minOfOrNull { it.key }?.let { (it * 2.0).roundToInt() }?.coerceAtLeast(5) ?: 5
            val maxSide = owned.sumOf { it.key * it.value }
            val maxTotal = (bar + (maxSide * 2.0).roundToInt()).coerceAtLeast(bar + 200)
            val step = max(5, minPlateIncrement)
            return generateSequence(bar) { it + step }
                .takeWhile { it <= maxTotal }
                .toList()
        }

        val lowerEquip = "${exercise.equipment} ${exercise.name}".lowercase()
        val isDumbbell = lowerEquip.contains("dumbbell") || lowerEquip.contains(" db ") || lowerEquip.startsWith("db ")
        if (isDumbbell) {
            val d = gym.dumbbells
            val step = if (d.stepLbs <= 0) 5 else d.stepLbs.coerceAtLeast(5)
            val minW = d.minLbs.coerceAtLeast(5)
            val maxW = d.maxLbs.coerceAtLeast(minW)
            return (minW..maxW step step).toList()
        }

        // Machines & cables: default 5 lb stack increments up to 400 lb
        return (5..400 step 5).toList()
    }

    /** Returns the highest physically available load <= ceilingLbs, or null if none exist. */
    fun loadAtOrBelow(availableLoads: List<Int>, ceilingLbs: Int): Int? =
        availableLoads.lastOrNull { it <= ceilingLbs }

    /** Returns the lowest physically available load > currentLbs, or null if at max inventory. */
    fun nextLoadAbove(availableLoads: List<Int>, currentLbs: Int): Int? =
        availableLoads.firstOrNull { it > currentLbs }

    // --- warmup-policy.mjs ---

    private val primaryStrengthRamp = listOf(
        Triple(500, 5, 60), // 50% x 5 (60s rest)
        Triple(700, 3, 90), // 70% x 3 (90s rest)
        Triple(850, 1, 120), // 85% x 1 (120s rest)
    )

    private val secondaryStrengthRamp = listOf(
        Triple(600, 5, 60), // 60% x 5 (60s rest)
        Triple(800, 3, 90), // 80% x 3 (90s rest)
    )

    fun isPrimaryCompound(exercise: WorkoutExercise): Boolean {
        val name = exercise.name.lowercase()
        return exercise.usesBarbell && (
            name.contains("squat") ||
                name.contains("bench") ||
                name.contains("deadlift") ||
                name.contains("overhead press") ||
                name.contains("ohp")
            )
    }

    /**
     * Generates equipment-rounded warm-up ramp rows from the FIRST working set load.
     * Mirrors warmup-policy.mjs: never exceeds first working weight, deduplicates rounded hits.
     */
    fun buildWarmupRamp(
        exercise: WorkoutExercise,
        gym: GymProfile,
    ): List<WarmupTarget> {
        val firstWorking = exercise.sets.firstOrNull { it.type != SetType.WarmUp && it.weightLbs > 0 }?.weightLbs
            ?: return emptyList()
        val inventory = buildLoadInventory(exercise, gym)
        val template = if (isPrimaryCompound(exercise)) primaryStrengthRamp else secondaryStrengthRamp
        val result = mutableListOf<WarmupTarget>()
        var lastAddedLoad = -1

        template.forEach { (permille, reps, restSec) ->
            val ceiling = floor(firstWorking * permille / 1000.0).toInt()
            val rounded = loadAtOrBelow(inventory, ceiling) ?: return@forEach
            if (rounded <= 0 || rounded >= firstWorking || rounded == lastAddedLoad) return@forEach
            result += WarmupTarget(
                stepNumber = result.size + 1,
                weightLbs = rounded,
                reps = reps,
                restSeconds = restSec,
                percentOfWorking = permille / 10,
            )
            lastAddedLoad = rounded
        }
        return result
    }

    // --- technique-policy.mjs ---

    /**
     * Generates strictly descending drop-set stage loads rounded down to actual gym inventory.
     * Uses rewrite-engine ceilings (80%, 60%, 48%, 38%, 30%) so every stage is physically loadable.
     */
    fun buildDropSetLoads(
        baseWeightLbs: Int,
        stageCount: Int,
        availableLoads: List<Int>,
    ): List<Int> {
        if (baseWeightLbs <= 0) return emptyList()
        val permilles = listOf(800, 600, 480, 380, 300)
        val count = stageCount.coerceIn(1, permilles.size)
        val loads = mutableListOf<Int>()
        var previous = baseWeightLbs

        for (i in 0 until count) {
            val ceiling = floor(baseWeightLbs * permilles[i] / 1000.0).toInt()
            val candidate = loadAtOrBelow(availableLoads, ceiling)
                ?.takeIf { it in 1 until previous }
                ?: (((previous * 0.8f) / 5f).toInt() * 5).coerceIn(5, max(5, previous - 5))
            if (candidate >= previous) break
            loads += candidate
            previous = candidate
        }
        return loads
    }

    fun isEligibleForLengthenedPartials(exerciseName: String): Boolean {
        val lower = exerciseName.lowercase()
        return lengthenedBiasKeys.any { lower.contains(it) }
    }

    // --- live-adjustment.mjs ---

    private fun isStandardPrescriptionRow(set: ExerciseSet): Boolean =
        set.type == SetType.Working && !set.isAmrap

    /**
     * Pure projection of current session evidence (mayAutoApply = false):
     * - 2 consecutive hard misses at the same load -> suggest gentle lower load (>= 90% of current)
     * - Single fatigued same-load set -> suggest rep cap from (reps + rir - targetRir)
     */
    fun reviewLiveAdjustment(
        exercise: WorkoutExercise,
        availableLoads: List<Int>,
    ): LiveAdjustmentAdvice? {
        val working = exercise.sets.filter { isStandardPrescriptionRow(it) }
        val pending = working.firstOrNull { !it.isLogged } ?: return null
        val pendingIdx = working.indexOfFirst { it.id == pending.id }
        if (pendingIdx <= 0) return null

        val source = working[pendingIdx - 1]
        if (!source.isLogged || source.weightLbs != pending.weightLbs || pending.weightLbs <= 0) return null

        val minReps = ProgressionEngine.parseRepFloor(pending.targetLabel, pending.reps)
        val maxReps = ProgressionEngine.parseRepCeiling(pending.targetLabel, max(minReps, pending.reps))
        val targetRir = pending.targetRir

        fun isHardMiss(s: ExerciseSet): Boolean {
            val sFloor = ProgressionEngine.parseRepFloor(s.targetLabel, s.reps)
            return s.isLogged && s.weightLbs == pending.weightLbs && s.reps < sFloor && s.rir <= s.targetRir
        }

        // Check 2 consecutive hard misses first
        val prior = working.getOrNull(pendingIdx - 2)
        if (prior != null && isHardMiss(prior) && isHardMiss(source)) {
            val lower = loadAtOrBelow(availableLoads, pending.weightLbs - 1)
                ?.takeIf { it > 0 && it * 100 >= pending.weightLbs * 90 }
            if (lower != null) {
                return LiveAdjustmentAdvice.LoadReduction(
                    targetSetId = pending.id,
                    targetSetNumber = pending.number,
                    fromWeightLbs = pending.weightLbs,
                    toWeightLbs = lower,
                    resetReps = minReps,
                    headline = "2 hard misses · lighten Set ${pending.number}?",
                    detail = "Last two sets at ${pending.weightLbs} lb fell short at target RIR. Dropping to $lower lb × $minReps protects quality.",
                )
            }
        }

        // Single-set capacity rep cap
        val capacity = source.reps + source.rir - targetRir
        val cap = capacity.coerceAtMost(maxReps)
        if (cap in minReps until pending.reps) {
            return LiveAdjustmentAdvice.RepCap(
                targetSetId = pending.id,
                targetSetNumber = pending.number,
                fromReps = pending.reps,
                toReps = cap,
                headline = "Fatigue detected · cap Set ${pending.number} at $cap reps?",
                detail = "Set ${source.number} (${source.reps} @ ${source.rir} RIR) indicates ~$cap reps left in the tank at $targetRir RIR.",
            )
        }
        return null
    }

    /**
     * Adaptive rest recommendation after 2 consecutive hard misses at the same load.
     * Adds up to +30s capped at 300s (compound) or 180s (isolation).
     */
    fun reviewAdaptiveRest(exercise: WorkoutExercise): AdaptiveRestAdvice? {
        val working = exercise.sets.filter { isStandardPrescriptionRow(it) }
        val pending = working.firstOrNull { !it.isLogged } ?: return null
        val pendingIdx = working.indexOfFirst { it.id == pending.id }
        if (pendingIdx < 2) return null

        val prior = working[pendingIdx - 2]
        val source = working[pendingIdx - 1]
        if (!prior.isLogged || !source.isLogged) return null
        if (prior.weightLbs != pending.weightLbs || source.weightLbs != pending.weightLbs) return null

        val minReps = ProgressionEngine.parseRepFloor(pending.targetLabel, pending.reps)
        val bothHardMisses =
            prior.reps < minReps && prior.rir <= prior.targetRir &&
                source.reps < minReps && source.rir <= source.targetRir
        if (!bothHardMisses) return null

        val isCompound = isPrimaryCompound(exercise) || exercise.usesBarbell
        val maximum = if (isCompound) 300 else 180
        val current = exercise.defaultRestSeconds.coerceIn(30, maximum)
        if (current >= maximum) return null
        val extra = (maximum - current).coerceAtMost(30)
        return AdaptiveRestAdvice(
            extraSeconds = extra,
            currentRestSeconds = current,
            proposedRestSeconds = current + extra,
            reason = "2 hard misses at ${pending.weightLbs} lb · +${extra}s recovery buffer",
        )
    }

    // --- progression-selection.mjs ---

    fun selectAutoProgressionMethod(
        exercise: WorkoutExercise,
        experience: ExperienceLevel,
        hasReliableE1rm: Boolean,
        isBodyweight: Boolean = false,
    ): ProgressionMethod {
        if (isBodyweight) return ProgressionMethod.RepLadder
        if (experience != ExperienceLevel.Beginner && hasReliableE1rm && isPrimaryCompound(exercise)) {
            return ProgressionMethod.E1rmAuto
        }
        if (experience == ExperienceLevel.Beginner && exercise.usesBarbell) {
            return ProgressionMethod.LinearLp
        }
        if (!exercise.usesBarbell && exercise.category in setOf(ExerciseCategory.Chest, ExerciseCategory.Back, ExerciseCategory.Legs)) {
            return ProgressionMethod.DynamicDouble
        }
        return ProgressionMethod.DoubleProgression
    }
}

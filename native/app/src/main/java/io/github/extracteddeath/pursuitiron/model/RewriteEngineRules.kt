// Pursuit Iron — model/RewriteEngineRules.kt
//
// The loads a gym can make (for drop sets the lifter adds) and which lifts take
// lengthened partials. Every lift's weights, reps and progression are the
// engine's; nothing here advises on a set.

package io.github.extracteddeath.pursuitiron.model

import kotlin.math.floor
import kotlin.math.max
import kotlin.math.roundToInt

object RewriteEngineRules {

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

    // --- progression-selection.mjs ---

}

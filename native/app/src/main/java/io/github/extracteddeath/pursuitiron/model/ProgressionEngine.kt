// Pursuit Iron — model/ProgressionEngine.kt
//
// What the logger's lift card draws beside the engine's own targets: the
// load range, a PR within reach of a planned set and a one-tap average load.
// The engine sets every lift's weights, reps and progression, as on the web;
// nothing here advises on a set.

package io.github.extracteddeath.pursuitiron.model

import kotlin.math.max
import kotlin.math.roundToInt

enum class AdviceTone {
    Neutral,
    Positive,
    Amber,
    Accent,
}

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
    val prInReach: PrInReachInfo?,
    val averageLoadLbs: Int?,
)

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

    /** The card's figures for [exercise]; its method name comes from the engine's plan. */
    fun card(exercise: WorkoutExercise, recordProfile: LiftRecordProfile?): EngineEvaluation {
        val working = exercise.sets.filter { it.type.countsTowardProgression }
        val weights = working.ifEmpty { exercise.sets }.map { it.weightLbs }.filter { it > 0 }
        val minW = weights.minOrNull() ?: 0
        val maxW = weights.maxOrNull() ?: 0
        val loadRange = when {
            weights.isEmpty() -> "Bodyweight"
            minW == maxW -> "$minW lb"
            else -> "$minW–$maxW lb"
        }
        // One PR-in-reach check across the working sets still to do.
        val bestE1rm = recordProfile?.bestE1rmLbs ?: 0
        val bestWeight = recordProfile?.heaviestWeightLbs ?: 0
        val prInReach = if (bestE1rm <= 0) null else working.filter { !it.isLogged }.firstNotNullOfOrNull { set ->
            val est = estimateOneRepMax(set.weightLbs, set.reps + set.restPauseClusters.sum())
            when {
                bestWeight > 0 && set.weightLbs > bestWeight && set.reps >= 1 -> PrInReachInfo(set.id, set.number, set.weightLbs, set.reps, "Weight PR")
                est > bestE1rm -> PrInReachInfo(set.id, set.number, set.weightLbs, set.reps, "e1RM $est lb")
                else -> null
            }
        }
        // One-tap average load only when the working sets still to do differ in weight.
        val left = working.filter { !it.isLogged && it.weightLbs > 0 }
        val average = if (left.size >= 2 && left.map { it.weightLbs }.distinct().size > 1) roundToStep(left.map { it.weightLbs }.average()) else null
        val method = exercise.progressionMethod.substringBefore(" · ").ifBlank { "Progression" }
        return EngineEvaluation(
            method = resolveMethod(exercise),
            shortBadge = method.removeSuffix(" progression"),
            loadRangeLabel = loadRange,
            whyHeadline = method,
            whyDetail = "Your next weight and reps for this lift come from the sets you log here.",
            prInReach = prInReach,
            averageLoadLbs = average,
        )
    }
}

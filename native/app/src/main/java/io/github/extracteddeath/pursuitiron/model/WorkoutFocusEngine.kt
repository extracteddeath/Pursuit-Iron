// Pursuit Iron — model/WorkoutFocusEngine.kt
//
// Logger focus helpers: smart alerts (progression and fatigue) with their
// actions, superset partner info, live session metrics and sparkline series.

package io.github.extracteddeath.pursuitiron.model

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt

data class SupersetPartnerInfo(
    val groupPrefix: String,
    val currentBadge: String,
    val partnerIndex: Int,
    val partnerId: String,
    val partnerName: String,
    val partnerBadge: String,
    val partnerHasUnlogged: Boolean,
    val intraPairRestSeconds: Int = 45,
)

data class LiveSessionMetrics(
    val totalTonnageLbs: Int,
    val loggedSets: Int,
    val totalSets: Int,
    val sessionPrCount: Int,
    val prPaceLabel: String,
    val prPacePositive: Boolean,
    val nextSetPrTargetLbs: Int?,
    val nextSetPrDeltaLbs: Int?,
)

data class SparklineSeriesInfo(
    val points: List<Int>,
    val currentE1rm: Int,
    val deltaFromPrev: Int,
    val peakE1rm: Int,
    val peakIndex: Int,
    val hasHistory: Boolean,
)

/**
 * Pure, stateless calculation engine for the live workout logger.
 * Designed as a clean Kotlin domain seam so future custom progression/fatigue
 * engines can be plugged straight into the same live UI pipeline.
 */
object WorkoutFocusEngine {

    fun supersetGroupPrefix(badge: String?): String? {
        val clean = badge?.trim().orEmpty()
        if (clean.isEmpty()) return null
        val letters = clean.takeWhile { it.isLetter() }
        return letters.takeIf { it.isNotEmpty() }?.uppercase()
    }

    fun findSupersetPartner(
        exercises: List<WorkoutExercise>,
        activeIndex: Int,
    ): SupersetPartnerInfo? {
        val current = exercises.getOrNull(activeIndex) ?: return null
        val currentBadge = current.supersetBadge?.trim()?.uppercase() ?: return null
        val prefix = supersetGroupPrefix(currentBadge) ?: return null
        val partnerIdx = exercises.indexOfFirst { ex ->
            ex.id != current.id && supersetGroupPrefix(ex.supersetBadge) == prefix
        }
        if (partnerIdx == -1) return null
        val partner = exercises[partnerIdx]
        val partnerBadge = partner.supersetBadge?.trim()?.uppercase() ?: return null
        return SupersetPartnerInfo(
            groupPrefix = prefix,
            currentBadge = currentBadge,
            partnerIndex = partnerIdx,
            partnerId = partner.id,
            partnerName = partner.name,
            partnerBadge = partnerBadge,
            partnerHasUnlogged = partner.sets.any { !it.isLogged },
            intraPairRestSeconds = 45,
        )
    }

    fun computeDropLoadDeltaLbs(weightLbs: Int): Int {
        if (weightLbs <= 10) return 0
        val rawDrop = (weightLbs * 0.05f).roundToInt()
        val snapped = max(5, ((rawDrop + 2) / 5) * 5)
        return -snapped.coerceAtMost(weightLbs - 5)
    }

    fun smartBumpLbs(exercise: WorkoutExercise, referenceWeight: Int): Int {
        val isLowerOrBarbell = exercise.usesBarbell || exercise.category == ExerciseCategory.Legs
        return if (isLowerOrBarbell && referenceWeight >= 135) 5 else 5
    }

    fun parseRepCeiling(targetLabel: String, fallback: Int): Int {
        val matchRange = Regex("(\\d+)\\s*[–-]\\s*(\\d+)").find(targetLabel)
        if (matchRange != null) {
            return matchRange.groupValues[2].toIntOrNull() ?: fallback
        }
        val singleMatch = Regex("^\\s*(\\d+)").find(targetLabel)
        return singleMatch?.groupValues?.get(1)?.toIntOrNull() ?: fallback
    }

    fun computeLiveSessionMetrics(
        exercises: List<WorkoutExercise>,
        activeExercise: WorkoutExercise,
        activeSet: ExerciseSet?,
        record: LiftRecordProfile?,
    ): LiveSessionMetrics {
        val allSets = exercises.flatMap { it.sets }
        val logged = allSets.filter { it.isLogged }
        val tonnage = logged.sumOf { set ->
            val clusterReps = set.restPauseClusters.sum()
            set.weightLbs * (set.reps + clusterReps)
        }
        val prCount = logged.count { it.isPr || it.prTypes.isNotEmpty() }

        val prPaceLabel = when {
            prCount == 0 -> "0 PRs logged"
            prCount == 1 -> "1 PR won"
            else -> "$prCount PRs won"
        }

        // Next set e1RM threshold to beat best record
        var nextPrTarget: Int? = null
        var nextPrDelta: Int? = null
        if (activeSet != null) {
            val bestE1rm = record?.bestE1rmLbs ?: 0
            val currentEst = estimateOneRepMax(activeSet.weightLbs, activeSet.reps)
            if (bestE1rm > 0) {
                nextPrTarget = bestE1rm + 1
                nextPrDelta = nextPrTarget - currentEst
            }
        }

        return LiveSessionMetrics(
            totalTonnageLbs = tonnage,
            loggedSets = logged.size,
            totalSets = allSets.size,
            sessionPrCount = prCount,
            prPaceLabel = prPaceLabel,
            prPacePositive = prCount > 0,
            nextSetPrTargetLbs = nextPrTarget,
            nextSetPrDeltaLbs = nextPrDelta,
        )
    }

    /** [e1rms] is the lift's best estimated max per logged session, oldest first. */
    fun buildSparklineSeries(
        e1rms: List<Int>,
        recordProfile: LiftRecordProfile?,
    ): SparklineSeriesInfo {
        val raw = e1rms.filter { it > 0 }.takeLast(8)
        if (raw.size < 2) {
            val single = raw.lastOrNull() ?: recordProfile?.bestE1rmLbs ?: 0
            return SparklineSeriesInfo(
                points = if (single > 0) listOf(single) else emptyList(),
                currentE1rm = single,
                deltaFromPrev = 0,
                peakE1rm = single,
                peakIndex = 0,
                hasHistory = false,
            )
        }
        val current = raw.last()
        val prev = raw[raw.lastIndex - 1]
        val peak = raw.maxOrNull() ?: current
        val peakIdx = raw.indexOfLast { it == peak }.coerceAtLeast(0)
        return SparklineSeriesInfo(
            points = raw,
            currentE1rm = current,
            deltaFromPrev = current - prev,
            peakE1rm = peak,
            peakIndex = peakIdx,
            hasHistory = true,
        )
    }

}

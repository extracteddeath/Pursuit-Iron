// Pursuit Iron — model/LiftAnalyticsEngine.kt
//
// Per-lift analytics for the lift detail screen: session log, rep-bucket bests
//.
//
// Session history comes from the lifter's saved workouts (WorkoutHistory) plus
// today's logged sets. With no logged sessions the charts and log stay empty.

package io.github.extracteddeath.pursuitiron.model

import kotlin.math.abs
import kotlin.math.roundToInt

data class LiftSessionSetLog(
    val setNumber: Int,
    val loadLbs: Double,
    val reps: Int,
    /** Null when the set wasn't rated. */
    val rir: Int?,
    val targetRir: Int,
    val prTypes: List<PrType> = emptyList(),
)

data class LiftSessionLogEntry(
    val id: String,
    val dateLabel: String,
    val sessionName: String,
    val sets: List<LiftSessionSetLog>,
    val totalVolumeLbs: Int,
    val topE1rm: Int,
    /** Null when no set was rated. */
    val avgRirDrift: Float?,
    val hasPr: Boolean,
    val isToday: Boolean = false,
)

data class RepBucketStat(
    val label: String,
    val setsCount: Int,
    val volumeLbs: Int,
)

data class LiftAnalyticsSnapshot(
    val e1rmPoints: List<Pair<String, Float>>,
    val volumePoints: List<Pair<String, Float>>,
    val repBuckets: List<RepBucketStat>,
    val sessionHistory: List<LiftSessionLogEntry>,
    /** The best estimated max on record, or 0 before any set is logged. */
    val bestE1rmLbs: Int,
    val totalLoggedSets: Int,
    val totalTonnageLbs: Int,
    val avgRepsPerSet: Float,
    val trendDeltaLbs: Int,
    val trendDeltaPct: Float,
)

object LiftAnalyticsEngine {
    fun buildSnapshot(
        exercise: WorkoutExercise,
        history: List<CompletedWorkout>,
        recordProfile: LiftRecordProfile?,
    ): LiftAnalyticsSnapshot {
        val baseE1rm = recordProfile?.bestE1rmLbs ?: 0
        val pastSessions = WorkoutHistory.sessionsFor(history, exercise)
        val todayLogged = exercise.sets.filter { it.isLogged }
        val todayEntry = if (todayLogged.isNotEmpty()) {
            val mapped = todayLogged.map {
                LiftSessionSetLog(
                    setNumber = it.number,
                    loadLbs = it.load,
                    reps = it.reps,
                    rir = it.shownRir,
                    targetRir = it.targetRir,
                    prTypes = it.prTypes,
                )
            }
            val top = todayLogged.maxOfOrNull { PrRecordEngine.estimateE1rm(it.load, it.reps) } ?: baseE1rm
            val vol = todayLogged.sumOf { it.load * it.reps }.roundToInt()
            val drift = WorkoutHistory.rirDrift(todayLogged.mapNotNull { s -> s.shownRir?.let { it - s.targetRir } })
            LiftSessionLogEntry(
                id = "${exercise.id}_today",
                dateLabel = "Today",
                sessionName = "Current session",
                sets = mapped,
                totalVolumeLbs = vol,
                topE1rm = top,
                avgRirDrift = drift,
                hasPr = todayLogged.any { it.isPr || it.prTypes.isNotEmpty() },
                isToday = true,
            )
        } else null

        val allSessions = if (todayEntry != null) listOf(todayEntry) + pastSessions else pastSessions
        val chronological = allSessions.reversed()

        val e1rmPoints = chronological.map { it.dateLabel to it.topE1rm.toFloat() }
        val volumePoints = chronological.map { it.dateLabel to it.totalVolumeLbs.toFloat() }

        val allSets = allSessions.flatMap { it.sets }
        val bucketDefs = listOf(
            "1–5" to (1..5),
            "6–8" to (6..8),
            "9–12" to (9..12),
            "13–15" to (13..15),
            "16+" to (16..99),
        )
        val repBuckets = bucketDefs.map { (label, range) ->
            val matching = allSets.filter { it.reps in range }
            RepBucketStat(
                label = label,
                setsCount = matching.size,
                volumeLbs = matching.sumOf { it.loadLbs * it.reps }.roundToInt(),
            )
        }

        val firstE1rm = chronological.firstOrNull()?.topE1rm ?: baseE1rm
        val lastE1rm = chronological.lastOrNull()?.topE1rm ?: baseE1rm
        val deltaLbs = lastE1rm - firstE1rm
        val deltaPct = if (firstE1rm > 0) (deltaLbs.toFloat() / firstE1rm) * 100f else 0f

        return LiftAnalyticsSnapshot(
            e1rmPoints = e1rmPoints,
            volumePoints = volumePoints,
            repBuckets = repBuckets,
            sessionHistory = allSessions,
            bestE1rmLbs = maxOf(baseE1rm, lastE1rm),
            totalLoggedSets = allSets.size,
            totalTonnageLbs = allSessions.sumOf { it.totalVolumeLbs },
            avgRepsPerSet = if (allSets.isEmpty()) 0f else allSets.map { it.reps }.average().toFloat(),
            trendDeltaLbs = deltaLbs,
            trendDeltaPct = deltaPct,
        )
    }
}

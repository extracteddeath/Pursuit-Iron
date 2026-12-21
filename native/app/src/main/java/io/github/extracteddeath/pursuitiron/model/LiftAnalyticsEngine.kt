// Pursuit Iron — model/LiftAnalyticsEngine.kt
//
// Per-lift analytics for the lift detail screen: session log, rep-bucket bests,
// percentiles and warm-up plan.
//
// STATUS: builds SYNTHETIC history from a seeded e1RM (buildHistoryFor). Nothing
// here reflects logged training. Must read persisted history before any release.

package io.github.extracteddeath.pursuitiron.model

import kotlin.math.abs
import kotlin.math.roundToInt

data class LiftSessionSetLog(
    val setNumber: Int,
    val weightLbs: Int,
    val reps: Int,
    val rir: Int,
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
    val avgRirDrift: Float,
    val hasPr: Boolean,
    val isToday: Boolean = false,
)

data class RepBucketStat(
    val label: String,
    val setsCount: Int,
    val volumeLbs: Int,
)

data class LiftPercentileSummary(
    val e1rmLbs: Int,
    val bwRatio: Float,
    val percentile: Int,
    val tier: String,
    val nextTier: String,
    val lbsToNextTier: Int,
    val progressToNext: Float,
)

data class WarmupSetPlan(
    val step: Int,
    val label: String,
    val weightLbs: Int,
    val reps: Int,
    val percentOfWorking: Int,
    val restLabel: String,
)

data class LiftAnalyticsSnapshot(
    val e1rmPoints: List<Pair<String, Float>>,
    val volumePoints: List<Pair<String, Float>>,
    val repBuckets: List<RepBucketStat>,
    val sessionHistory: List<LiftSessionLogEntry>,
    val percentile: LiftPercentileSummary,
    val totalLoggedSets: Int,
    val totalTonnageLbs: Int,
    val avgRepsPerSet: Float,
    val trendDeltaLbs: Int,
    val trendDeltaPct: Float,
)

object LiftAnalyticsEngine {
    fun buildSnapshot(
        exercise: WorkoutExercise,
        recordProfile: LiftRecordProfile?,
        userProfile: UserProfile,
        bodyweightLbs: Int,
    ): LiftAnalyticsSnapshot {
        val baseE1rm = (recordProfile?.bestE1rmLbs ?: exercise.e1rmCurrent).coerceAtLeast(
            defaultSeedE1rm(exercise),
        )
        val seedSessions = buildHistoryFor(exercise, baseE1rm)
        val todayLogged = exercise.sets.filter { it.isLogged }
        val todayEntry = if (todayLogged.isNotEmpty()) {
            val mapped = todayLogged.map {
                LiftSessionSetLog(
                    setNumber = it.number,
                    weightLbs = it.weightLbs,
                    reps = it.reps,
                    rir = it.rir,
                    targetRir = it.targetRir,
                    prTypes = it.prTypes,
                )
            }
            val top = todayLogged.maxOfOrNull { PrRecordEngine.estimateE1rm(it.weightLbs, it.reps) } ?: baseE1rm
            val vol = todayLogged.sumOf { it.weightLbs * it.reps }
            val drift = todayLogged.map { (it.rir - it.targetRir).toFloat() }.average().toFloat()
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

        val allSessions = if (todayEntry != null) listOf(todayEntry) + seedSessions else seedSessions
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
                volumeLbs = matching.sumOf { it.weightLbs * it.reps },
            )
        }

        val firstE1rm = chronological.firstOrNull()?.topE1rm ?: baseE1rm
        val lastE1rm = chronological.lastOrNull()?.topE1rm ?: baseE1rm
        val deltaLbs = lastE1rm - firstE1rm
        val deltaPct = if (firstE1rm > 0) (deltaLbs.toFloat() / firstE1rm) * 100f else 0f

        val percentile = computePercentile(
            exercise = exercise,
            e1rmLbs = maxOf(baseE1rm, lastE1rm),
            userProfile = userProfile,
            bodyweightLbs = bodyweightLbs,
        )

        return LiftAnalyticsSnapshot(
            e1rmPoints = e1rmPoints,
            volumePoints = volumePoints,
            repBuckets = repBuckets,
            sessionHistory = allSessions,
            percentile = percentile,
            totalLoggedSets = allSets.size,
            totalTonnageLbs = allSessions.sumOf { it.totalVolumeLbs },
            avgRepsPerSet = if (allSets.isEmpty()) 0f else allSets.map { it.reps }.average().toFloat(),
            trendDeltaLbs = deltaLbs,
            trendDeltaPct = deltaPct,
        )
    }

    private fun defaultSeedE1rm(ex: WorkoutExercise): Int {
        val name = ex.name.lowercase()
        return when {
            name.contains("deadlift") && !name.contains("romanian") -> 385
            name.contains("squat") && !name.contains("split") -> 295
            name.contains("leg press") -> 460
            name.contains("hip thrust") -> 325
            name.contains("romanian") || name.contains("rdl") -> 265
            name.contains("bench") -> 225
            name.contains("row") -> 185
            name.contains("pulldown") || name.contains("pull-up") -> 200
            name.contains("overhead") || name.contains("shoulder press") -> 140
            name.contains("dip") -> 230
            name.contains("curl") -> 85
            name.contains("pushdown") || name.contains("extension") -> 95
            name.contains("lateral") -> 35
            name.contains("calf") -> 240
            else -> 135
        }
    }

    private fun buildHistoryFor(
        exercise: WorkoutExercise,
        currentE1rm: Int,
    ): List<LiftSessionLogEntry> {
        val dates = listOf("Dec 7", "Dec 2", "Nov 26", "Nov 19", "Nov 12", "Nov 5")
        val multipliers = listOf(1.00f, 0.985f, 0.965f, 0.95f, 0.93f, 0.91f)
        val repPattern = when {
            exercise.usesBarbell -> listOf(6, 6, 7, 8)
            exercise.equipment.contains("Cable", ignoreCase = true) ||
                exercise.name.contains("Lateral", ignoreCase = true) ||
                exercise.name.contains("Curl", ignoreCase = true) -> listOf(12, 12, 14, 15)
            else -> listOf(8, 9, 10, 10)
        }
        val seedOffset = abs(exercise.name.hashCode()) % 3
        val setCount = exercise.sets.size.coerceIn(3, 4)

        return dates.mapIndexed { idx, date ->
            val sessionE1rm = (currentE1rm * multipliers[idx]).roundToInt().coerceAtLeast(25)
            val sets = (0 until setCount).map { sIdx ->
                val reps = (repPattern[(sIdx + idx + seedOffset) % repPattern.size]).coerceIn(3, 20)
                val rawWeight = sessionE1rm / (1f + reps / 30f)
                val rounded = ((rawWeight / 5f).roundToInt() * 5).coerceAtLeast(15)
                val rir = when {
                    idx == 0 && sIdx == 0 -> 1
                    idx % 2 == 0 -> 2
                    else -> (1 + (sIdx % 2))
                }
                val prs = buildList {
                    if (idx == 0 && sIdx == 0) add(PrType.E1rm)
                    if (idx == 0 && sIdx == setCount - 1) add(PrType.SetVolume)
                    if (idx == 2 && sIdx == 0) add(PrType.RepCountBest)
                }
                LiftSessionSetLog(
                    setNumber = sIdx + 1,
                    weightLbs = rounded,
                    reps = reps,
                    rir = rir,
                    targetRir = 2,
                    prTypes = prs,
                )
            }
            val top = sets.maxOf { PrRecordEngine.estimateE1rm(it.weightLbs, it.reps) }
            val vol = sets.sumOf { it.weightLbs * it.reps }
            val drift = sets.map { (it.rir - it.targetRir).toFloat() }.average().toFloat()
            LiftSessionLogEntry(
                id = "${exercise.id}_hist_$idx",
                dateLabel = date,
                sessionName = "Block ${3 - (idx / 3)} · W${(5 - idx).coerceAtLeast(1)}",
                sets = sets,
                totalVolumeLbs = vol,
                topE1rm = top,
                avgRirDrift = drift,
                hasPr = sets.any { it.prTypes.isNotEmpty() },
            )
        }
    }

    private fun computePercentile(
        exercise: WorkoutExercise,
        e1rmLbs: Int,
        userProfile: UserProfile,
        bodyweightLbs: Int,
    ): LiftPercentileSummary {
        val bw = bodyweightLbs.coerceAtLeast(85).toFloat()
        val f = userProfile.gender.factor
        val name = exercise.name.lowercase()
        // (novice, intermediate, advanced, elite) ratios relative to bodyweight
        val (nov, inter, adv, elite) = when {
            name.contains("deadlift") && !name.contains("romanian") -> listOf(1.25f, 1.90f, 2.50f, 3.00f).map { it * f }
            name.contains("squat") && !name.contains("split") -> listOf(1.00f, 1.50f, 2.00f, 2.45f).map { it * f }
            name.contains("bench") -> listOf(0.75f, 1.15f, 1.55f, 1.95f).map { it * f }
            name.contains("overhead") || name.contains("shoulder press") -> listOf(0.45f, 0.72f, 1.00f, 1.25f).map { it * f }
            name.contains("row") -> listOf(0.60f, 0.90f, 1.25f, 1.55f).map { it * f }
            name.contains("romanian") || name.contains("rdl") -> listOf(0.85f, 1.30f, 1.75f, 2.15f).map { it * f }
            name.contains("leg press") -> listOf(1.60f, 2.40f, 3.20f, 3.90f).map { it * f }
            name.contains("hip thrust") -> listOf(1.00f, 1.60f, 2.20f, 2.80f).map { it * f }
            name.contains("curl") -> listOf(0.30f, 0.45f, 0.65f, 0.85f).map { it * f }
            name.contains("lateral") -> listOf(0.12f, 0.20f, 0.30f, 0.42f).map { it * f }
            else -> listOf(0.50f, 0.80f, 1.15f, 1.50f).map { it * f }
        }
        val ratio = e1rmLbs / bw
        val (tier, nextTier, lower, upper, basePct, spanPct) = when {
            ratio >= elite -> Sextuple("Elite", "All-Time Peak", elite, elite * 1.15f, 94, 5)
            ratio >= adv -> Sextuple("Advanced", "Elite", adv, elite, 78, 16)
            ratio >= inter -> Sextuple("Intermediate", "Advanced", inter, adv, 52, 26)
            ratio >= nov -> Sextuple("Novice", "Intermediate", nov, inter, 24, 28)
            else -> Sextuple("Beginner", "Novice", 0f, nov, 5, 19)
        }
        val progress = ((ratio - lower) / (upper - lower).coerceAtLeast(0.05f)).coerceIn(0.06f, 0.98f)
        val pct = (basePct + (spanPct * progress)).roundToInt().coerceIn(8, 99)
        val lbsNext = ((upper * bw) - e1rmLbs).roundToInt().coerceAtLeast(5)
        return LiftPercentileSummary(
            e1rmLbs = e1rmLbs,
            bwRatio = ratio,
            percentile = pct,
            tier = tier,
            nextTier = nextTier,
            lbsToNextTier = lbsNext,
            progressToNext = progress,
        )
    }

    fun calculateWarmups(
        workingWeightLbs: Int,
        barWeightLbs: Int,
        preset: WarmupPreset,
        includeBarOnlyFirst: Boolean,
        roundingStepLbs: Float,
        usesBarbell: Boolean,
    ): List<WarmupSetPlan> {
        val target = workingWeightLbs.coerceAtLeast(barWeightLbs.coerceAtLeast(20))
        val step = roundingStepLbs.coerceAtLeast(2.5f)
        fun snap(raw: Float): Int {
            val min = if (usesBarbell && includeBarOnlyFirst) barWeightLbs else 10
            val rounded = ((raw / step).roundToInt() * step).roundToInt()
            return rounded.coerceIn(min, target)
        }

        val scheme = when (preset) {
            WarmupPreset.Express -> listOf(
                Triple(0.50f, 8, "0:45"),
                Triple(0.75f, 4, "1:00"),
            )
            WarmupPreset.Standard -> listOf(
                Triple(0.45f, 8, "0:45"),
                Triple(0.65f, 5, "1:00"),
                Triple(0.85f, 2, "1:30"),
            )
            WarmupPreset.HeavyRamp -> listOf(
                Triple(0.40f, 8, "0:45"),
                Triple(0.58f, 5, "1:00"),
                Triple(0.74f, 3, "1:15"),
                Triple(0.88f, 1, "2:00"),
            )
            WarmupPreset.Minimal -> listOf(
                Triple(0.60f, 6, "0:45"),
            )
        }

        val result = mutableListOf<WarmupSetPlan>()
        var stepNum = 1
        if (usesBarbell && includeBarOnlyFirst && target > barWeightLbs) {
            result.add(
                WarmupSetPlan(
                    step = stepNum++,
                    label = "Empty bar",
                    weightLbs = barWeightLbs,
                    reps = 10,
                    percentOfWorking = ((barWeightLbs.toFloat() / target) * 100f).roundToInt(),
                    restLabel = "0:45",
                ),
            )
        }
        scheme.forEachIndexed { idx, (pct, reps, rest) ->
            val w = snap(target * pct)
            if (result.lastOrNull()?.weightLbs != w || idx == scheme.lastIndex) {
                result.add(
                    WarmupSetPlan(
                        step = stepNum++,
                        label = if (idx == scheme.lastIndex) "Primer set" else "Ramp set ${idx + 1}",
                        weightLbs = w,
                        reps = reps,
                        percentOfWorking = ((w.toFloat() / target) * 100f).roundToInt(),
                        restLabel = rest,
                    ),
                )
            }
        }
        return result
    }

    private data class Sextuple(
        val tier: String,
        val nextTier: String,
        val lower: Float,
        val upper: Float,
        val basePct: Int,
        val spanPct: Int,
    )
}

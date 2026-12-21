// Pursuit Iron — model/WorkoutFocusEngine.kt
//
// Logger focus helpers: smart alerts (progression and fatigue) with their
// actions, superset partner info, live session metrics and sparkline series.

package io.github.extracteddeath.pursuitiron.model

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt

enum class SmartAlertKind {
    Progression,
    Fatigue,
}

sealed class SmartAlertAction {
    data class AdjustRemainingLoad(val deltaLbs: Int) : SmartAlertAction()
    data class AddRestSeconds(val deltaSec: Int) : SmartAlertAction()
    data object SkipRemainingSets : SmartAlertAction()
}

data class SmartAlert(
    val id: String,
    val kind: SmartAlertKind,
    val title: String,
    val message: String,
    val primaryActionLabel: String,
    val primaryAction: SmartAlertAction,
    val secondaryActionLabel: String? = null,
    val secondaryAction: SmartAlertAction? = null,
)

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
        recordProfiles: Map<String, LiftRecordProfile>,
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
            val catId = activeExercise.catalogId ?: activeExercise.id
            val bestE1rm = recordProfiles[catId]?.bestE1rmLbs ?: activeExercise.e1rmCurrent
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

    fun buildSparklineSeries(
        exercise: WorkoutExercise,
        recordProfile: LiftRecordProfile?,
    ): SparklineSeriesInfo {
        val raw = exercise.e1rmSeries.filter { it > 0 }.takeLast(8)
        if (raw.size < 2) {
            val single = raw.lastOrNull() ?: recordProfile?.bestE1rmLbs ?: exercise.e1rmCurrent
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

    fun evaluateSmartAlert(
        exercise: WorkoutExercise,
        dismissedAlertIds: Set<String>,
    ): SmartAlert? {
        val logged = exercise.sets.filter { it.isLogged }
        val unlogged = exercise.sets.filter { !it.isLogged }
        if (logged.isEmpty() || unlogged.isEmpty()) return null

        val lastLogged = logged.last()
        val nextSet = unlogged.first()
        val lastDrift = lastLogged.rirDriftInfo

        // 1. Fatigue / junk-volume check (highest priority)
        val consecutiveHard = logged.size >= 2 &&
            logged.takeLast(2).all {
                val d = it.rirDriftInfo.drift
                d == RirDrift.Harder || d == RirDrift.EarlyFailure
            }
        val firstSameLoad = logged.firstOrNull { it.weightLbs == lastLogged.weightLbs }
        val repDropOff = if (firstSameLoad != null && firstSameLoad.id != lastLogged.id) {
            firstSameLoad.reps - lastLogged.reps
        } else 0
        val earlyFailure = lastDrift.drift == RirDrift.EarlyFailure
        val sharpDrift = lastDrift.drift == RirDrift.Harder && abs(lastDrift.delta) >= 2

        if (earlyFailure || consecutiveHard || sharpDrift || repDropOff >= 2) {
            val alertId = "fatigue_${exercise.id}_${logged.size}"
            if (alertId !in dismissedAlertIds) {
                val dropDelta = computeDropLoadDeltaLbs(nextSet.weightLbs)
                val reason = when {
                    earlyFailure -> "Hit failure early (0 vs ${lastLogged.targetRirText} RIR) on Set ${lastLogged.number}."
                    repDropOff >= 2 -> "Output dipped −$repDropOff reps at ${lastLogged.weightLbs} lb on Set ${lastLogged.number}."
                    consecutiveHard -> "Last 2 sets drifted harder than target RIR."
                    else -> "Effort spiked ${abs(lastDrift.delta)} RIR harder than goal on Set ${lastLogged.number}."
                }
                val primaryLabel = if (dropDelta < 0) "Drop $dropDelta lb" else "Add +30s rest"
                val primaryAction = if (dropDelta < 0) {
                    SmartAlertAction.AdjustRemainingLoad(dropDelta)
                } else {
                    SmartAlertAction.AddRestSeconds(30)
                }
                val secondaryLabel = if (dropDelta < 0) "+30s rest" else "Skip rest"
                val secondaryAction = if (dropDelta < 0) {
                    SmartAlertAction.AddRestSeconds(30)
                } else {
                    SmartAlertAction.SkipRemainingSets
                }
                return SmartAlert(
                    id = alertId,
                    kind = SmartAlertKind.Fatigue,
                    title = "Fatigue alert",
                    message = "$reason Protect quality on remaining sets.",
                    primaryActionLabel = primaryLabel,
                    primaryAction = primaryAction,
                    secondaryActionLabel = secondaryLabel,
                    secondaryAction = secondaryAction,
                )
            }
        }

        // 2. Auto-progression nudge when top of range or notably easier than target
        val ceiling = parseRepCeiling(lastLogged.targetLabel, fallback = lastLogged.lastReps)
        val hitTopClean = lastLogged.reps >= ceiling &&
            (lastDrift.drift == RirDrift.OnTarget || lastDrift.drift == RirDrift.Easier)
        val notablyEasier = lastDrift.drift == RirDrift.Easier && lastDrift.delta >= 1

        if ((hitTopClean || notablyEasier) && nextSet.weightLbs <= lastLogged.weightLbs) {
            val alertId = "prog_${exercise.id}_${logged.size}"
            if (alertId !in dismissedAlertIds) {
                val bump = smartBumpLbs(exercise, lastLogged.weightLbs)
                val msg = if (notablyEasier) {
                    "Set ${lastLogged.number} felt +${lastDrift.delta} RIR easier than goal. Ready to bump."
                } else {
                    "Hit $ceiling+ reps cleanly on Set ${lastLogged.number}. Lock in a small jump."
                }
                return SmartAlert(
                    id = alertId,
                    kind = SmartAlertKind.Progression,
                    title = "Ready to progress",
                    message = msg,
                    primaryActionLabel = "Bump +$bump lb",
                    primaryAction = SmartAlertAction.AdjustRemainingLoad(bump),
                )
            }
        }

        return null
    }
}

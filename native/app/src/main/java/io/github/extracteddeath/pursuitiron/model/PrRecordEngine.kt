// Pursuit Iron — model/PrRecordEngine.kt
//
// Personal-record detection: weight, e1RM, set volume, session volume, rep PRs
// and best-at-rep-count, plus the per-lift record profile the logger shows.

package io.github.extracteddeath.pursuitiron.model

import kotlinx.serialization.Serializable

enum class PrType(val label: String, val shortBadge: String) {
    Weight("Weight PR", "WT PR"),
    E1rm("Est. 1RM PR", "e1RM"),
    SetVolume("Set Volume PR", "VOL PR"),
    SessionVolume("Session Volume PR", "TONNAGE"),
    RepPr("Rep PR", "REP PR"),
    RepCountBest("Best at Rep Count", "RM BEST"),
}

@Serializable
data class RepBestEntry(
    val reps: Int,
    val weightLbs: Int,
    val volumeLbs: Int,
    val e1rm: Int,
    val dateLabel: String,
    val setNote: String = "",
)

@Serializable
data class PrEvent(
    val id: String,
    val exerciseId: String,
    val exerciseName: String,
    val type: PrType,
    val headline: String,
    val detail: String,
    val valueLabel: String,
    val deltaLabel: String,
    val dateLabel: String,
    val reps: Int = 0,
)

@Serializable
data class LiftRecordProfile(
    val exerciseId: String,
    val exerciseName: String,
    val heaviestWeightLbs: Int,
    val bestE1rmLbs: Int,
    val bestSetVolume: Int,
    val bestSessionVolume: Int,
    val bestByRepCount: Map<Int, RepBestEntry> = emptyMap(),
) {
    val bestSetSummary: String
        get() {
            val top = bestByRepCount.values.maxByOrNull { it.e1rm }
            return if (top != null) "${top.weightLbs} × ${top.reps}" else "—"
        }

    val bestSetVolumeEntry: RepBestEntry?
        get() = bestByRepCount.values.maxByOrNull { it.volumeLbs }
}

data class PrEvaluationResult(
    val updatedProfile: LiftRecordProfile,
    val achievedTypes: List<PrType>,
    val newEvents: List<PrEvent>,
)

object PrRecordEngine {
    fun estimateE1rm(weightLbs: Int, reps: Int): Int = estimateE1rm(weightLbs.toDouble(), reps)

    fun estimateE1rm(weightLbs: Double, reps: Int): Int {
        if (weightLbs <= 0 || reps <= 0) return 0
        if (reps == 1) return weightLbs.toInt()
        // The factor stays a Float, so whole pounds estimate exactly as before.
        return (weightLbs.toFloat() * (1f + reps / 30f)).toInt()
    }

    private fun repEntry(reps: Int, weight: Int, date: String, note: String = ""): RepBestEntry =
        RepBestEntry(
            reps = reps,
            weightLbs = weight,
            volumeLbs = weight * reps,
            e1rm = estimateE1rm(weight, reps),
            dateLabel = date,
            setNote = note,
        )

    private fun profileFromEntries(
        id: String,
        name: String,
        sessionVolume: Int,
        entries: List<RepBestEntry>,
    ): LiftRecordProfile {
        val byRep = entries.associateBy { it.reps }
        return LiftRecordProfile(
            exerciseId = id,
            exerciseName = name,
            heaviestWeightLbs = entries.maxOfOrNull { it.weightLbs } ?: 0,
            bestE1rmLbs = entries.maxOfOrNull { it.e1rm } ?: 0,
            bestSetVolume = entries.maxOfOrNull { it.volumeLbs } ?: 0,
            bestSessionVolume = sessionVolume,
            bestByRepCount = byRep,
        )
    }

    fun initialProfiles(): Map<String, LiftRecordProfile> = listOf(
        profileFromEntries(
            id = "back_squat",
            name = "Back Squat",
            sessionVolume = 6720,
            entries = listOf(
                repEntry(1, 295, "Nov 14", "Tested single"),
                repEntry(3, 275, "Nov 28", "Peak triple"),
                repEntry(5, 260, "Dec 4", "Top 5RM"),
                repEntry(6, 250, "Dec 8", "Volume top set"),
                repEntry(8, 240, "Dec 12", "Best e1RM 304"),
                repEntry(10, 220, "Nov 19"),
                repEntry(12, 200, "Oct 26"),
            ),
        ),
        profileFromEntries(
            id = "bench_press",
            name = "Bench Press",
            sessionVolume = 7740,
            entries = listOf(
                repEntry(1, 230, "Nov 21"),
                repEntry(3, 215, "Dec 10", "Heaviest triple"),
                repEntry(5, 205, "Dec 3"),
                repEntry(6, 195, "Nov 27"),
                repEntry(8, 185, "Dec 11"),
                repEntry(10, 175, "Nov 15"),
                repEntry(12, 160, "Oct 28"),
            ),
        ),
        profileFromEntries(
            id = "deadlift",
            name = "Conventional Deadlift",
            sessionVolume = 5940,
            entries = listOf(
                repEntry(1, 455, "Nov 30"),
                repEntry(3, 425, "Dec 6"),
                repEntry(5, 395, "Dec 1"),
                repEntry(6, 375, "Nov 18"),
                repEntry(8, 345, "Oct 29"),
            ),
        ),
        profileFromEntries(
            id = "overhead_press",
            name = "Overhead Press",
            sessionVolume = 2850,
            entries = listOf(
                repEntry(1, 140, "Nov 24"),
                repEntry(3, 130, "Dec 5"),
                repEntry(5, 120, "Dec 9"),
                repEntry(8, 110, "Nov 17"),
                repEntry(10, 100, "Nov 2"),
            ),
        ),
        profileFromEntries(
            id = "chest_supported_row",
            name = "Chest-Supported Row",
            sessionVolume = 3680,
            entries = listOf(
                repEntry(6, 115, "Nov 20"),
                repEntry(8, 105, "Dec 2"),
                repEntry(10, 95, "Dec 6"),
                repEntry(12, 90, "Dec 9", "Rep PR"),
                repEntry(14, 90, "Dec 12", "New best"),
                repEntry(15, 80, "Nov 12"),
            ),
        ),
        profileFromEntries(
            id = "incline_db_press",
            name = "Incline DB Press",
            sessionVolume = 2240,
            entries = listOf(
                repEntry(6, 80, "Nov 26"),
                repEntry(8, 75, "Dec 3"),
                repEntry(10, 70, "Dec 11"),
                repEntry(12, 65, "Nov 14"),
            ),
        ),
        profileFromEntries(
            id = "rdl",
            name = "Romanian Deadlift",
            sessionVolume = 5520,
            entries = listOf(
                repEntry(5, 255, "Nov 22"),
                repEntry(6, 245, "Dec 4"),
                repEntry(8, 225, "Dec 9"),
                repEntry(10, 205, "Nov 16"),
                repEntry(12, 185, "Oct 30"),
            ),
        ),
        profileFromEntries(
            id = "lat_pulldown",
            name = "Lat Pulldown",
            sessionVolume = 4320,
            entries = listOf(
                repEntry(6, 165, "Nov 28"),
                repEntry(8, 150, "Dec 5"),
                repEntry(10, 140, "Dec 10"),
                repEntry(12, 130, "Nov 19"),
                repEntry(15, 115, "Nov 4"),
            ),
        ),
        profileFromEntries(
            id = "barbell_row",
            name = "Barbell Row",
            sessionVolume = 4680,
            entries = listOf(
                repEntry(5, 195, "Nov 29"),
                repEntry(6, 185, "Dec 6"),
                repEntry(8, 175, "Dec 11"),
                repEntry(10, 160, "Nov 20"),
            ),
        ),
        profileFromEntries(
            id = "cable_lateral_raise",
            name = "Cable Lateral Raise",
            sessionVolume = 1680,
            entries = listOf(
                repEntry(10, 35, "Dec 7"),
                repEntry(12, 30, "Dec 10"),
                repEntry(15, 25, "Dec 2"),
                repEntry(18, 20, "Nov 18"),
            ),
        ),
        profileFromEntries(
            id = "reverse_wrist_curl",
            name = "Reverse Wrist Curl",
            sessionVolume = 1920,
            entries = listOf(
                repEntry(12, 55, "Dec 6"),
                repEntry(15, 45, "Dec 10"),
                repEntry(20, 40, "Nov 25"),
            ),
        ),
        profileFromEntries(
            id = "ez_bar_curl",
            name = "EZ-Bar Curl",
            sessionVolume = 2340,
            entries = listOf(
                repEntry(6, 95, "Nov 27"),
                repEntry(8, 85, "Dec 4"),
                repEntry(10, 80, "Dec 9"),
                repEntry(12, 70, "Nov 16"),
            ),
        ),
        profileFromEntries(
            id = "triceps_pushdown_rope",
            name = "Triceps Pushdown (Rope)",
            sessionVolume = 2520,
            entries = listOf(
                repEntry(8, 80, "Nov 25"),
                repEntry(10, 70, "Dec 4"),
                repEntry(12, 65, "Dec 9"),
                repEntry(15, 55, "Nov 14"),
            ),
        ),
    ).associateBy { it.exerciseId }

    fun initialPrEvents(): List<PrEvent> = listOf(
        PrEvent("pr_sq_e1rm", "back_squat", "Back Squat", PrType.E1rm, "Back Squat · e1RM 304 lb", "240 lb × 8 @ 2 RIR", "304 lb", "+5 lb", "Today", reps = 8),
        PrEvent("pr_sq_vol", "back_squat", "Back Squat", PrType.SetVolume, "Back Squat · Set Volume", "240 lb × 8 single set", "1,920 lb", "+80 lb", "Today", reps = 8),
        PrEvent("pr_sq_8rm", "back_squat", "Back Squat", PrType.RepCountBest, "Back Squat · 8RM Best", "Highest weight ever for 8 reps", "240 lb", "+5 lb", "Today", reps = 8),
        PrEvent("pr_bp_wt", "bench_press", "Bench Press", PrType.Weight, "Bench Press · Weight PR", "Heaviest triple this cycle", "215 lb", "+5 lb", "Thu", reps = 3),
        PrEvent("pr_bp_ses", "bench_press", "Bench Press", PrType.SessionVolume, "Bench Press · Session Tonnage", "All working sets combined", "7,740 lb", "+360 lb", "Thu", reps = 5),
        PrEvent("pr_rw_rep", "chest_supported_row", "Chest-Supported Row", PrType.RepPr, "Chest-Supported Row · Rep PR", "90 lb × 14 (beat 12 reps)", "14 reps", "+2 reps", "Today", reps = 14),
        PrEvent("pr_rw_14rm", "chest_supported_row", "Chest-Supported Row", PrType.RepCountBest, "Chest-Supported Row · 14RM Best", "New top load for 14 reps", "90 lb", "New", "Today", reps = 14),
        PrEvent("pr_dl_e1rm", "deadlift", "Conventional Deadlift", PrType.E1rm, "Conventional Deadlift · e1RM", "425 lb × 3 @ 1 RIR", "467 lb", "+10 lb", "Dec 6", reps = 3),
        PrEvent("pr_ohp_5rm", "overhead_press", "Overhead Press", PrType.RepCountBest, "Overhead Press · 5RM Best", "120 lb × 5 @ 2 RIR", "120 lb", "+2.5 lb", "Dec 9", reps = 5),
        PrEvent("pr_lp_vol", "lat_pulldown", "Lat Pulldown", PrType.SetVolume, "Lat Pulldown · Set Volume", "140 lb × 10 single set", "1,400 lb", "+50 lb", "Dec 10", reps = 10),
        PrEvent("pr_ez_8rm", "ez_bar_curl", "EZ-Bar Curl", PrType.RepCountBest, "EZ-Bar Curl · 8RM Best", "85 lb × 8 strict form", "85 lb", "+5 lb", "Dec 4", reps = 8),
        PrEvent("pr_tp_12rm", "triceps_pushdown_rope", "Triceps Pushdown (Rope)", PrType.RepCountBest, "Triceps Pushdown · 12RM Best", "65 lb × 12 lockout", "65 lb", "+5 lb", "Dec 9", reps = 12),
    )

    fun evaluateSet(
        existing: LiftRecordProfile?,
        exerciseId: String,
        exerciseName: String,
        weightLbs: Int,
        reps: Int,
        sessionTotalVolumeLbs: Int,
        dateLabel: String = "Today",
    ): PrEvaluationResult {
        val current = existing ?: LiftRecordProfile(
            exerciseId = exerciseId,
            exerciseName = exerciseName,
            heaviestWeightLbs = 0,
            bestE1rmLbs = 0,
            bestSetVolume = 0,
            bestSessionVolume = 0,
            bestByRepCount = emptyMap(),
        )
        if (weightLbs <= 0 || reps <= 0) {
            return PrEvaluationResult(current, emptyList(), emptyList())
        }

        val e1rm = estimateE1rm(weightLbs, reps)
        val setVol = weightLbs * reps
        val achieved = mutableListOf<PrType>()
        val events = mutableListOf<PrEvent>()

        if (weightLbs > current.heaviestWeightLbs) {
            val delta = weightLbs - current.heaviestWeightLbs
            achieved += PrType.Weight
            events += PrEvent(
                id = "${exerciseId}_wt_${System.currentTimeMillis()}",
                exerciseId = exerciseId,
                exerciseName = exerciseName,
                type = PrType.Weight,
                headline = "$exerciseName · Weight PR",
                detail = "$weightLbs lb × $reps",
                valueLabel = "$weightLbs lb",
                deltaLabel = if (current.heaviestWeightLbs == 0) "New" else "+$delta lb",
                dateLabel = dateLabel,
                reps = reps,
            )
        }
        if (e1rm > current.bestE1rmLbs) {
            val delta = e1rm - current.bestE1rmLbs
            achieved += PrType.E1rm
            events += PrEvent(
                id = "${exerciseId}_e1rm_${System.currentTimeMillis()}",
                exerciseId = exerciseId,
                exerciseName = exerciseName,
                type = PrType.E1rm,
                headline = "$exerciseName · e1RM PR",
                detail = "$weightLbs lb × $reps",
                valueLabel = "$e1rm lb",
                deltaLabel = if (current.bestE1rmLbs == 0) "New" else "+$delta lb",
                dateLabel = dateLabel,
                reps = reps,
            )
        }
        if (setVol > current.bestSetVolume) {
            val delta = setVol - current.bestSetVolume
            achieved += PrType.SetVolume
            events += PrEvent(
                id = "${exerciseId}_vol_${System.currentTimeMillis()}",
                exerciseId = exerciseId,
                exerciseName = exerciseName,
                type = PrType.SetVolume,
                headline = "$exerciseName · Set Volume PR",
                detail = "$weightLbs lb × $reps single set",
                valueLabel = "%,d lb".format(setVol),
                deltaLabel = if (current.bestSetVolume == 0) "New" else "+%,d lb".format(delta),
                dateLabel = dateLabel,
                reps = reps,
            )
        }
        if (sessionTotalVolumeLbs > current.bestSessionVolume && sessionTotalVolumeLbs > 0) {
            val delta = sessionTotalVolumeLbs - current.bestSessionVolume
            achieved += PrType.SessionVolume
            events += PrEvent(
                id = "${exerciseId}_ses_${System.currentTimeMillis()}",
                exerciseId = exerciseId,
                exerciseName = exerciseName,
                type = PrType.SessionVolume,
                headline = "$exerciseName · Session Volume PR",
                detail = "Combined working tonnage today",
                valueLabel = "%,d lb".format(sessionTotalVolumeLbs),
                deltaLabel = if (current.bestSessionVolume == 0) "New" else "+%,d lb".format(delta),
                dateLabel = dateLabel,
                reps = reps,
            )
        }

        val prevAtRep = current.bestByRepCount[reps]
        val nextByRep = current.bestByRepCount.toMutableMap()
        if (prevAtRep == null || weightLbs > prevAtRep.weightLbs) {
            achieved += PrType.RepCountBest
            nextByRep[reps] = RepBestEntry(
                reps = reps,
                weightLbs = weightLbs,
                volumeLbs = setVol,
                e1rm = e1rm,
                dateLabel = dateLabel,
                setNote = "New ${reps}RM",
            )
            if (prevAtRep != null) {
                events += PrEvent(
                    id = "${exerciseId}_${reps}rm_${System.currentTimeMillis()}",
                    exerciseId = exerciseId,
                    exerciseName = exerciseName,
                    type = PrType.RepCountBest,
                    headline = "$exerciseName · ${reps}RM Best",
                    detail = "Highest weight logged for $reps reps",
                    valueLabel = "$weightLbs lb",
                    deltaLabel = "+${weightLbs - prevAtRep.weightLbs} lb",
                    dateLabel = dateLabel,
                    reps = reps,
                )
            }
        }

        val updated = current.copy(
            heaviestWeightLbs = maxOf(current.heaviestWeightLbs, weightLbs),
            bestE1rmLbs = maxOf(current.bestE1rmLbs, e1rm),
            bestSetVolume = maxOf(current.bestSetVolume, setVol),
            bestSessionVolume = maxOf(current.bestSessionVolume, sessionTotalVolumeLbs),
            bestByRepCount = nextByRep,
        )
        return PrEvaluationResult(updated, achieved.distinct(), events)
    }
}

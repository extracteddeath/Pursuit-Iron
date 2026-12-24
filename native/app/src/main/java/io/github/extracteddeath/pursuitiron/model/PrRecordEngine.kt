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
    /** The load to the fraction, when it is known. */
    val exactLbs: Double? = null,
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

    /**
     * One lift's key across days, gyms and the library. An engine slot id is
     * "day:lift", or "day:planned>lift" for a swap; its name says which library lift it is.
     */
    fun recordKey(catalogId: String?, name: String, id: String): String =
        catalogId ?: ExerciseCatalog.sameLift(name)?.id ?: id.substringAfter(':').substringAfter('>')

    /**
     * Every lift's records from the workouts the lifter logged, oldest first, plus
     * the sets logged so far in [current]. Nothing else feeds them.
     */
    fun recordsFrom(history: List<CompletedWorkout>, current: List<WorkoutExercise> = emptyList()): Map<String, LiftRecordProfile> {
        val out = mutableMapOf<String, LiftRecordProfile>()
        fun add(key: String, name: String, sets: List<Pair<Int, Int>>, dateLabel: String) {
            var volume = 0
            sets.forEach { (weight, reps) ->
                volume += weight * reps
                out[key] = evaluateSet(out[key], key, name, weight, reps, volume, dateLabel).updatedProfile
            }
        }
        history.sortedBy { it.epochDay }.forEach { w ->
            w.exercises.forEach { ex -> add(recordKey(ex.catalogId, ex.name, ex.exerciseId), ex.name, ex.sets.filter { it.isWorking }.map { it.weightLbs to it.reps }, w.dateLabel) }
        }
        current.forEach { ex -> add(recordKey(ex.catalogId, ex.name, ex.id), ex.name, ex.sets.filter { it.isLogged && it.type != SetType.WarmUp }.map { it.weightLbs to it.reps }, "Today") }
        return out.filterValues { it.heaviestWeightLbs > 0 }
    }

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

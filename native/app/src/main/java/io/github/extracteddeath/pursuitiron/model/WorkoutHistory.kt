// Pursuit Iron — model/WorkoutHistory.kt
//
// Finished workouts as the lifter logged them. Only logged sets are kept: what
// was performed, never what was planned. Lift history, the You stats and the
// Today recovery tiles all read from here, so an empty history shows as empty
// instead of being filled with sample numbers.
//
// The engine's own session record (WorkoutReplayEnvelope in :engine) replaces
// this shape once the logger runs on the engine. Until then this is the
// durable record, saved with the rest of the app state.

package io.github.extracteddeath.pursuitiron.model

import kotlinx.serialization.Serializable
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.time.temporal.IsoFields
import java.util.Locale
import kotlin.math.roundToInt

@Serializable
data class CompletedSet(
    val number: Int,
    val weightLbs: Int,
    val reps: Int,
    val rir: Int,
    val targetRir: Int,
    val isWorking: Boolean,
    val prTypes: List<PrType> = emptyList(),
    /** The load in pounds when it isn't a whole number; [weightLbs] is then this rounded. Read [load]. */
    val exactLbs: Double? = null,
    /** False when the lifter never rated the set: [rir] is then only the goal. Older saves didn't say. */
    val rirRated: Boolean = true,
) {
    val load: Double get() = exactLbs ?: weightLbs.toDouble()
    val loadText: String get() = loadText(load)
    val shownRir: Int? get() = rir.takeIf { rirRated }
}

/** 45, 12.5, 16.5: a load in pounds as the logger shows it. */
fun loadText(lbs: Double): String = ((lbs * 10).roundToInt() / 10.0).let { if (it % 1.0 == 0.0) "${it.toInt()}" else "$it" }

@Serializable
data class CompletedExercise(
    val exerciseId: String,
    val catalogId: String? = null,
    val name: String,
    val sets: List<CompletedSet>,
)

@Serializable
data class CompletedWorkout(
    val id: String,
    /** Days since 1970-01-01 in the device's zone. */
    val epochDay: Long,
    val title: String,
    val programId: String,
    val durationSeconds: Int,
    val effort: WorkoutEffort = WorkoutEffort.Right,
    val exercises: List<CompletedExercise>,
    /** What the lifter wrote about the workout as a whole. */
    val note: String = "",
    /** The engine's id of this workout once it recorded it, so a note changed later reaches it too. */
    val engineWorkoutId: String? = null,
) {
    val workingSets: Int get() = exercises.sumOf { ex -> ex.sets.count { it.isWorking } }
    val volumeLbs: Int get() = exercises.sumOf { ex -> ex.sets.sumOf { it.load * it.reps } }.roundToInt()
    val dateLabel: String get() = dateLabelFor(epochDay)
}

/** "Dec 21" for a stored day. Shared so every screen formats dates the same way. */
fun dateLabelFor(epochDay: Long): String =
    LocalDate.ofEpochDay(epochDay).format(DateTimeFormatter.ofPattern("MMM d", Locale.getDefault()))

fun todayEpochDay(): Long = LocalDate.now().toEpochDay()

fun todayLabel(): String = dateLabelFor(todayEpochDay())

/** Summary numbers derived from history. Nothing here is estimated. */
data class HistoryStats(
    val workouts: Int,
    val workingSets: Int,
    val currentWeekStreak: Int,
    val longestWeekStreak: Int,
    val workoutsThisWeek: Int,
    val workingSetsThisWeek: Int,
    val daysSinceLast: Int?,
)

object WorkoutHistory {
    /** Builds the record of the current session from the logger's exercises. */
    fun capture(
        id: String,
        title: String,
        programId: String,
        durationSeconds: Int,
        effort: WorkoutEffort,
        exercises: List<WorkoutExercise>,
        epochDay: Long = todayEpochDay(),
        note: String = "",
    ): CompletedWorkout = CompletedWorkout(
        note = note.trim(),
        id = id,
        epochDay = epochDay,
        title = title,
        programId = programId,
        durationSeconds = durationSeconds,
        effort = effort,
        exercises = exercises.mapNotNull { ex ->
            val logged = ex.sets.filter { it.isLogged }
            if (logged.isEmpty()) null
            else CompletedExercise(
                exerciseId = ex.id,
                catalogId = ex.catalogId,
                name = ex.name,
                sets = logged.map {
                    CompletedSet(
                        number = it.number,
                        weightLbs = it.weightLbs,
                        reps = it.reps,
                        rir = it.rir,
                        targetRir = it.targetRir,
                        isWorking = it.type != SetType.WarmUp,
                        prTypes = it.prTypes,
                        exactLbs = it.load.takeIf { lbs -> lbs % 1.0 != 0.0 },
                        rirRated = it.shownRir != null,
                    )
                },
            )
        },
    )

    /** The engine's id for a lift the lifter has logged from an engine workout ("d1:row", or "d1:row>curl" for a swap). */
    fun engineLiftId(history: List<CompletedWorkout>, exercise: WorkoutExercise): String? =
        history.flatMap { it.exercises }.lastOrNull { ':' in it.exerciseId && matches(it, exercise) }?.exerciseId?.substringAfter(':')?.substringAfter('>')

    /** Sessions for one lift, newest first, in the lift-detail shape. */
    fun sessionsFor(history: List<CompletedWorkout>, exercise: WorkoutExercise): List<LiftSessionLogEntry> =
        history.sortedByDescending { it.epochDay }.mapNotNull { w ->
            val ex = w.exercises.firstOrNull { matches(it, exercise) } ?: return@mapNotNull null
            val sets = ex.sets.filter { it.isWorking }.ifEmpty { ex.sets }
            LiftSessionLogEntry(
                id = "${w.id}_${ex.exerciseId}",
                dateLabel = w.dateLabel,
                sessionName = w.title,
                sets = sets.map {
                    LiftSessionSetLog(it.number, it.load, it.reps, it.shownRir, it.targetRir, it.prTypes)
                },
                totalVolumeLbs = sets.sumOf { it.load * it.reps }.roundToInt(),
                topE1rm = sets.maxOf { PrRecordEngine.estimateE1rm(it.load, it.reps) },
                avgRirDrift = rirDrift(sets.mapNotNull { s -> s.shownRir?.let { it - s.targetRir } }),
                hasPr = sets.any { it.prTypes.isNotEmpty() },
            )
        }

    /**
     * The lift with last time's weight and reps on each set, by position. A set
     * without a planned weight starts from last time's, as on the web.
     */
    fun withLast(exercise: WorkoutExercise, history: List<CompletedWorkout>): WorkoutExercise {
        val last = sessionsFor(history, exercise).firstOrNull()?.sets?.takeIf { it.isNotEmpty() } ?: return exercise
        return exercise.copy(sets = exercise.sets.map { set ->
            val then = last.find { it.setNumber == set.number } ?: last.last()
            val filled = set.copy(lastWeightLbs = then.loadLbs.roundToInt(), lastReps = then.reps)
            if (set.load == 0.0 && then.loadLbs > 0) filled.withLoad(then.loadLbs) else filled
        })
    }

    /** This week, Monday first, from the workouts logged. */
    fun weekStrip(history: List<CompletedWorkout>, today: LocalDate = LocalDate.now()): List<WeekDayCell> {
        val done = history.map { it.epochDay }.toSet()
        val monday = today.with(java.time.DayOfWeek.MONDAY)
        return (0L..6L).map { n ->
            val day = monday.plusDays(n)
            val trained = day.toEpochDay() in done
            WeekDayCell("MTWTFSS"[n.toInt()].toString(), if (trained) "Done" else if (day == today) "Today" else "–", trained, day == today)
        }
    }

    /** Whether an earlier workout logged this lift, by its record key. */
    fun hasLift(history: List<CompletedWorkout>, key: String): Boolean =
        history.any { w -> w.exercises.any { ex -> PrRecordEngine.recordKey(ex.catalogId, ex.name, ex.exerciseId) == key } }

    /** Average effort against the goal over the sets the lifter rated; null when none were. */
    internal fun rirDrift(differences: List<Int>): Float? = if (differences.isEmpty()) null else differences.average().toFloat()

    /**
     * Estimated max per workout, oldest first, for lifts logged in at least two
     * workouts; the most recently trained come first. An engine slot id is
     * "day:lift", so the same lift on two days is one trend.
     */
    fun trends(history: List<CompletedWorkout>, limit: Int = 8): List<LiftTrend> =
        history.sortedBy { it.epochDay }
            .flatMap { w -> w.exercises.map { w to it } }
            .groupBy { (_, ex) -> PrRecordEngine.recordKey(ex.catalogId, ex.name, ex.exerciseId) }
            .mapNotNull { (_, done) ->
                val best = done.groupBy { (w, _) -> w.id }.mapNotNull { (_, day) ->
                    day.flatMap { (_, ex) -> ex.sets.filter { it.isWorking } }.maxOfOrNull { PrRecordEngine.estimateE1rm(it.load, it.reps) }?.takeIf { it > 0 }
                }
                val (lastWorkout, last) = done.last()
                if (best.size < 2) null
                else lastWorkout.epochDay to LiftTrend(last.exerciseId, last.name, best.last(), best.last() - best.first(), best.map { it.toFloat() })
            }
            .sortedByDescending { it.first }.take(limit).map { it.second }

    /**
     * Same lift only by stable identity: the catalog id when both records have
     * one, otherwise the exercise id, or the library lift its full name says it is.
     * A lift from an engine workout is the same on every day. Partial names never count: different variants or machines can share
     * one, and combining their records would mix loads that aren't comparable.
     */
    internal fun matches(done: CompletedExercise, ex: WorkoutExercise): Boolean =
        if (done.catalogId != null && ex.catalogId != null) done.catalogId == ex.catalogId
        else done.exerciseId == ex.id ||
            PrRecordEngine.recordKey(done.catalogId, done.name, done.exerciseId) == PrRecordEngine.recordKey(ex.catalogId, ex.name, ex.id)

    fun stats(history: List<CompletedWorkout>, today: Long = todayEpochDay()): HistoryStats {
        val todayDate = LocalDate.ofEpochDay(today)
        fun weekKey(day: Long): Long {
            val d = LocalDate.ofEpochDay(day)
            return d.get(IsoFields.WEEK_BASED_YEAR) * 100L + d.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR)
        }
        // Consecutive ISO weeks with at least one workout, as a list of week starts.
        val weekStarts = history.map { LocalDate.ofEpochDay(it.epochDay).with(java.time.DayOfWeek.MONDAY) }
            .distinct().sorted()
        var longest = 0
        var run = 0
        var prev: LocalDate? = null
        for (w in weekStarts) {
            run = if (prev != null && ChronoUnit.WEEKS.between(prev, w) == 1L) run + 1 else 1
            longest = maxOf(longest, run)
            prev = w
        }
        // The current streak survives a week that has not had its workout yet.
        val thisWeek = todayDate.with(java.time.DayOfWeek.MONDAY)
        var current = 0
        var cursor = if (weekStarts.contains(thisWeek)) thisWeek else thisWeek.minusWeeks(1)
        val set = weekStarts.toSet()
        while (set.contains(cursor)) {
            current++
            cursor = cursor.minusWeeks(1)
        }
        val thisWeekKey = weekKey(today)
        val inWeek = history.filter { weekKey(it.epochDay) == thisWeekKey }
        return HistoryStats(
            workouts = history.size,
            workingSets = history.sumOf { it.workingSets },
            currentWeekStreak = current,
            longestWeekStreak = longest,
            workoutsThisWeek = inWeek.size,
            workingSetsThisWeek = inWeek.sumOf { it.workingSets },
            daysSinceLast = history.maxOfOrNull { it.epochDay }?.let { (today - it).toInt() },
        )
    }
}

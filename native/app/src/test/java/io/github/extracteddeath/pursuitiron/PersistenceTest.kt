// Pursuit Iron — PersistenceTest.kt
//
// JVM tests for saving: the whole state survives a JSON round trip unchanged,
// screen-only state is dropped on restore, an older save with missing fields
// still loads, and the history numbers the screens show are exact.

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.model.ProgramWorkout
import io.github.extracteddeath.pursuitiron.model.BuilderDraft
import io.github.extracteddeath.pursuitiron.model.ProgramCatalog
import io.github.extracteddeath.pursuitiron.model.LiftRecordProfile
import io.github.extracteddeath.pursuitiron.engine.lifterDetails
import io.github.extracteddeath.pursuitiron.data.SavedState
import io.github.extracteddeath.pursuitiron.data.StateStore
import io.github.extracteddeath.pursuitiron.data.stateJson
import io.github.extracteddeath.pursuitiron.model.CompletedSet
import io.github.extracteddeath.pursuitiron.model.ActiveOverlay
import io.github.extracteddeath.pursuitiron.model.SetType
import io.github.extracteddeath.pursuitiron.model.WorkoutEffort
import io.github.extracteddeath.pursuitiron.model.WorkoutHistory
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import io.github.extracteddeath.pursuitiron.viewmodel.SnackbarNotice
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class PersistenceTest {
    private fun roundTrip(state: PursuitUiState, savedAt: Long = 0L): SavedState =
        stateJson.decodeFromString(
            SavedState.serializer(),
            stateJson.encodeToString(SavedState.serializer(), SavedState(savedAtMillis = savedAt, state = state)),
        )

    @Test
    fun wholeStateRoundTripsUnchanged() {
        // The default state carries the sample program, gym, workout, records and
        // coach data, so this exercises every saved type.
        val state = PursuitUiState(hasCompletedOnboarding = true, themePalette = io.github.extracteddeath.pursuitiron.ui.theme.ThemePalette.Ember)
        assertEquals(state, roundTrip(state).state)
    }

    @Test
    fun restoreDropsScreenOnlyState() {
        val state = PursuitUiState(
            activeOverlay = ActiveOverlay.Settings,
            showHurtSheet = true,
            isRestRunning = true,
            snackbarNotice = SnackbarNotice(1, "Saved"),
        )
        val restored = StateStore.restore(roundTrip(state), nowMillis = 0L)
        assertEquals(ActiveOverlay.None, restored.activeOverlay)
        assertFalse(restored.showHurtSheet)
        assertFalse(restored.isRestRunning)
        assertNull(restored.snackbarNotice)
    }

    @Test
    fun workoutInProgressReopensWithClockAdvanced() {
        val state = PursuitUiState(activeOverlay = ActiveOverlay.WorkoutLogger, workoutClockSeconds = 600, isWorkoutPaused = false)
        val restored = StateStore.restore(roundTrip(state, savedAt = 1_000L), nowMillis = 1_000L + 90_000L)
        assertEquals(ActiveOverlay.WorkoutLogger, restored.activeOverlay)
        assertEquals(690, restored.workoutClockSeconds)

        val paused = StateStore.restore(roundTrip(state.copy(isWorkoutPaused = true), savedAt = 1_000L), nowMillis = 91_000L)
        assertEquals(600, paused.workoutClockSeconds)
    }

    @Test
    fun olderSaveWithMissingFieldsStillLoads() {
        val minimal = """{"schema":1,"savedAtMillis":5,"state":{"hasCompletedOnboarding":true,"unknownFutureField":42}}"""
        val saved = stateJson.decodeFromString(SavedState.serializer(), minimal)
        assertTrue(saved.state.hasCompletedOnboarding)
        assertTrue(saved.state.workoutHistory.isEmpty())
    }

    @Test
    fun backupRoundTripsAndLandsOnToday() {
        val state = PursuitUiState(hasCompletedOnboarding = true, activeOverlay = ActiveOverlay.WorkoutLogger, activeTab = io.github.extracteddeath.pursuitiron.model.AppTab.Plan)
        val restored = StateStore.decodeBackup(StateStore.encode(state, 0L), nowMillis = 0L)
        assertEquals(ActiveOverlay.None, restored.activeOverlay)
        assertEquals(io.github.extracteddeath.pursuitiron.model.AppTab.Today, restored.activeTab)
        assertEquals(state.savedPrograms, restored.savedPrograms)
    }

    @Test
    fun backupRefusesForeignAndNewerFiles() {
        val notBackup = runCatching { StateStore.decodeBackup("{\"hello\":1}".encodeToByteArray(), 0L) }.exceptionOrNull()
        assertTrue(notBackup is io.github.extracteddeath.pursuitiron.data.BackupException)
        val garbage = runCatching { StateStore.decodeBackup(byteArrayOf(0x50, 0x4b, 3, 4), 0L) }.exceptionOrNull()
        assertTrue(garbage is io.github.extracteddeath.pursuitiron.data.BackupException)
        val newer = String(StateStore.encode(PursuitUiState(), 0L)).replaceFirst("\"schema\":1", "\"schema\":99")
        val refused = runCatching { StateStore.decodeBackup(newer.encodeToByteArray(), 0L) }.exceptionOrNull()
        assertEquals("That backup is from a newer version of the app", refused?.message)
    }

    @Test
    fun captureKeepsOnlyLoggedSets() {
        val exercises = SampleWorkout.exercises
        val first = exercises.first()
        val logged = exercises.mapIndexed { i, ex ->
            if (i == 0) ex.copy(sets = ex.sets.mapIndexed { j, s -> if (j == 0) s.copy(isLogged = true) else s.copy(isLogged = false) })
            else ex.copy(sets = ex.sets.map { it.copy(isLogged = false) })
        }
        val record = WorkoutHistory.capture("w1", "Day", "p", 1200, WorkoutEffort.Hard, logged, epochDay = 100)
        assertEquals(1, record.exercises.size)
        assertEquals(first.name, record.exercises.single().name)
        assertEquals(1, record.exercises.single().sets.size)
        assertEquals(first.sets.first().type != SetType.WarmUp, record.exercises.single().sets.single().isWorking)
    }

    @Test
    fun historyKeepsExactLoadsAndUnratedEffort() {
        val ex = SampleWorkout.exercises.first()
        val base = ex.sets.first().copy(type = SetType.Working, reps = 10, isLogged = true, rirRated = false)
        val goal = base.copy(rir = base.targetRirLow)
        val w = WorkoutHistory.capture("w", "Day", "p", 60, WorkoutEffort.Right, listOf(ex.copy(sets = listOf(
            goal.copy(number = 1).withLoad(12.5), goal.copy(number = 2, rirRated = true).withLoad(12.5),
        ))), epochDay = 1)
        val sets = w.exercises.single().sets
        assertEquals(listOf("12.5", "12.5"), sets.map { it.loadText })
        assertEquals(listOf(null, base.targetRirLow), sets.map { it.shownRir })
        assertEquals(250, w.volumeLbs)
        assertEquals("45", CompletedSet(1, 45, 5, 2, 2, true).loadText)
    }

    @Test
    fun aNewLifterStartsWithNothingOfAnyoneElses() {
        val s = PursuitUiState()
        assertFalse(s.hasProgram)
        assertTrue(s.workoutExercises.isEmpty() && s.planDays.isEmpty() && s.injuries.isEmpty() && s.bodyweightHistory.isEmpty() && s.favoriteExerciseIds.isEmpty())
        assertFalse(s.hasActiveWorkout)
        // The numbers screens read are safe with no lift and no program.
        assertEquals("" to "No program", s.activeExercise.id to s.activeProgram.name)
        assertEquals(0, s.sessionRecapSummary.totalSets)
        assertTrue(s.liveSessionMetrics.totalSets == 0 && s.programEditsDiff.isEmpty() && s.allExercises.isNotEmpty())
        assertTrue(StateStore.restore(roundTrip(s), 0L).let { !it.hasProgram && it.workoutExercises.isEmpty() })
        assertTrue("no lift starts at a guessed weight", s.allExercises.all { ex -> ex.sets.all { it.load == 0.0 && it.lastReps == 0 } })
        assertEquals(7, WorkoutHistory.weekStrip(emptyList()).size)
        assertTrue(WorkoutHistory.weekStrip(emptyList()).none { it.isDone })
    }

    @Test
    fun anOlderSaveLosesTheSamplesAndKeepsTheRest() {
        val own = ProgramCatalog.generateProgram(BuilderDraft(), id = "mine")
        val old = PursuitUiState(
            savedPrograms = listOf(own.copy(id = "pursuit_default"), own), activeProgramId = "pursuit_default",
            workoutExercises = SampleWorkout.exercises, activeOverlay = ActiveOverlay.WorkoutLogger,
        )
        val s = StateStore.restore(roundTrip(old), 0L)
        assertEquals(listOf("mine"), s.savedPrograms.map { it.id })
        assertEquals("mine", s.activeProgramId)
        assertEquals(own.dayDrafts, s.programDayDrafts)
        assertTrue(s.workoutExercises.isEmpty())
        assertEquals(ActiveOverlay.None, s.activeOverlay)
        assertFalse(StateStore.restore(roundTrip(old.copy(savedPrograms = listOf(own.copy(id = "pursuit_default")))), 0L).hasProgram)
    }

    @Test
    fun aProgramTheEngineDidntBuildOpensItsOwnDay() {
        val program = ProgramCatalog.generateProgram(BuilderDraft(), id = "p")
        val day = ProgramWorkout.nextDay(program)!!
        assertEquals(program.planDays.first().title, day.name)
        val first = ProgramWorkout.exercises(day, emptyList())
        assertEquals(day.exercises.map { it.name to it.sets }, first.map { it.name to it.sets.size })
        assertTrue(first.all { ex -> ex.sets.none { it.isLogged } && ex.sets.all { it.load == 0.0 } })
        // Next time each set starts from what was lifted.
        val done = first.take(1).map { ex -> ex.copy(sets = ex.sets.map { it.copy(weightLbs = 100, reps = 6, isLogged = true) }) }
        val history = listOf(WorkoutHistory.capture("w", "Day", "p", 60, WorkoutEffort.Right, done, epochDay = 5))
        val again = ProgramWorkout.exercises(day, history).first()
        assertTrue(again.sets.all { it.load == 100.0 && it.lastWeightLbs == 100 && it.lastReps == 6 && !it.isLogged })
    }

    @Test
    fun recordsComeOnlyFromLoggedWorkouts() {
        assertEquals(0, PursuitUiState().recordProfiles.size)
        assertEquals(0, PursuitUiState().prEvents.size)
        assertNull(PursuitUiState().lifterDetails().reference)
        val ex = SampleWorkout.exercises.first()
        fun w(day: Long, slot: String, lbs: Int) = WorkoutHistory.capture(
            "w$day", "Day", "p", 60, WorkoutEffort.Right,
            listOf(ex.copy(id = slot, catalogId = null, name = "Zercher thing", sets = listOf(ex.sets.first().copy(type = SetType.Working, weightLbs = lbs, reps = 5, isLogged = true)))),
            epochDay = day,
        )
        val idle = SampleWorkout.exercises.map { e -> e.copy(sets = e.sets.map { it.copy(isLogged = false) }) }
        // A save from before records came from history carries made-up ones; restoring drops them.
        val old = PursuitUiState(
            workoutExercises = idle, workoutHistory = listOf(w(12, "d3:zercher", 110), w(10, "d1:zercher", 100)),
            recordProfiles = mapOf("bench_press" to LiftRecordProfile("bench_press", "Bench Press", 230, 240, 1, 1)),
        )
        val records = StateStore.restore(roundTrip(old), nowMillis = 0L).recordProfiles
        assertEquals(setOf("zercher"), records.keys)
        assertEquals(110, records.getValue("zercher").heaviestWeightLbs)
        assertTrue(WorkoutHistory.hasLift(old.workoutHistory, "zercher"))
        assertFalse(WorkoutHistory.hasLift(old.workoutHistory, "bench_press"))
        val fewer = old.copy(workoutHistory = old.workoutHistory.filter { it.id == "w10" }).withRecords()
        assertEquals("a deleted workout takes its record with it", 100, fewer.recordProfiles.getValue("zercher").heaviestWeightLbs)
    }

    @Test
    fun trendsNeedTwoWorkoutsAndJoinTheSameLiftAcrossDays() {
        val ex = SampleWorkout.exercises.first()
        fun w(day: Long, slot: String, lbs: Int) = WorkoutHistory.capture(
            "w$day", "Day", "p", 60, WorkoutEffort.Right,
            listOf(ex.copy(id = slot, catalogId = null, name = if ("squat" in slot) "Back Squat" else "Barbell Bench Press", sets = listOf(ex.sets.first().copy(type = SetType.Working, weightLbs = lbs, reps = 5, isLogged = true)))),
            epochDay = day,
        )
        val history = listOf(w(12, "d3:bench", 110), w(10, "d1:bench", 100), w(11, "d2:squat", 200))
        val trend = WorkoutHistory.trends(history).single()
        assertEquals("d3:bench", trend.exerciseId)
        assertEquals(listOf(116f, 128f), trend.points)
        assertEquals(12, trend.changeLbs)
        assertEquals(0, WorkoutHistory.trends(emptyList()).size)
    }

    @Test
    fun statsAreExact() {
        val monday = LocalDate.of(2026, 12, 21).toEpochDay() // a Monday
        fun w(day: Long, sets: Int) = WorkoutHistory.capture(
            "w$day", "Day", "p", 60, WorkoutEffort.Right,
            SampleWorkout.exercises.take(1).map { ex ->
                ex.copy(sets = List(sets) { i -> ex.sets.first().copy(id = "s$i", number = i + 1, type = SetType.Working, isLogged = true) })
            },
            epochDay = day,
        )
        val history = listOf(w(monday - 14, 3), w(monday - 7, 4), w(monday - 6, 2), w(monday, 5))
        val stats = WorkoutHistory.stats(history, today = monday + 2)
        assertEquals(4, stats.workouts)
        assertEquals(14, stats.workingSets)
        assertEquals(3, stats.currentWeekStreak)
        assertEquals(3, stats.longestWeekStreak)
        assertEquals(1, stats.workoutsThisWeek)
        assertEquals(5, stats.workingSetsThisWeek)
        assertEquals(2, stats.daysSinceLast)

        val empty = WorkoutHistory.stats(emptyList(), today = monday)
        assertEquals(0, empty.workouts)
        assertEquals(0, empty.currentWeekStreak)
        assertNull(empty.daysSinceLast)
    }
}

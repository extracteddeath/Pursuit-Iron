// Pursuit Iron — SessionBoundsTest.kt
//
// The acceptance cases from #1336 for workout length:
//  * the six web ranges, with 60–90 kept as a range (84 fits, 90:01 doesn't);
//  * a 75-minute ceiling only when the lifter sets it, and it survives a save;
//  * a range saved by an earlier build reads back unchanged, never switched;
//  * the five-day ULPPL fixture (one barbell lift a day, no bodyweight, no
//    pairs) plans every day inside its range;
//  * history never merges two lifts by name.

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.data.StateStore
import io.github.extracteddeath.pursuitiron.model.BarbellLimit
import io.github.extracteddeath.pursuitiron.model.BuilderDraft
import io.github.extracteddeath.pursuitiron.model.CompletedExercise
import io.github.extracteddeath.pursuitiron.model.PlanTime
import io.github.extracteddeath.pursuitiron.model.ProgramCatalog
import io.github.extracteddeath.pursuitiron.model.ProgramConstraints
import io.github.extracteddeath.pursuitiron.model.ProgramSplit
import io.github.extracteddeath.pursuitiron.model.SessionLengthPool
import io.github.extracteddeath.pursuitiron.model.WorkoutHistory
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SessionBoundsTest {
    @Test
    fun rangesMatchTheWebPresets() {
        val byWeb = SessionLengthPool.current.associate { it.webId to (it.minMinutes to it.maxMinutes) }
        assertEquals(
            mapOf("s20" to (0 to 20), "s40" to (20 to 40), "s60" to (40 to 60), "s90" to (60 to 90), "s120" to (90 to 120), "s120p" to (120 to 150)),
            byWeb,
        )
    }

    @Test
    fun sixtyToNinetyStaysARange() {
        val b = ProgramConstraints(sessionLength = SessionLengthPool.From60To90).sessionBounds
        assertTrue(b.fits(84 * 60))
        assertTrue(b.fits(90 * 60))
        assertFalse(b.fits(90 * 60 + 1))
    }

    @Test
    fun explicitMaxAppliesOnlyWhenSetAndSurvivesSave() {
        val c = ProgramConstraints(sessionLength = SessionLengthPool.From60To90, customMaxMinutes = 75)
        assertFalse(c.sessionBounds.fits(84 * 60))
        assertTrue(c.sessionBounds.isCustomMax)

        val program = ProgramCatalog.generateProgram(BuilderDraft(constraints = c), id = "p")
        val state = PursuitUiState(savedPrograms = listOf(program), activeProgramId = "p")
        val reopened = StateStore.decodeBackup(StateStore.encode(state, 0L), 0L)
        assertEquals(75, reopened.activeProgram.constraints.customMaxMinutes)
        assertFalse(reopened.activeProgram.constraints.sessionBounds.fits(84 * 60))
    }

    @Test
    fun legacySavedRangeIsNotSwitched() {
        val state = PursuitUiState(
            savedPrograms = listOf(ProgramCatalog.generateProgram(BuilderDraft(constraints = ProgramConstraints(sessionLength = SessionLengthPool.Extended60To90)), id = "p")),
            activeProgramId = "p",
        )
        val json = String(StateStore.encode(state, 0L))
        assertTrue(json.contains("\"Extended60To90\""))
        val reopened = StateStore.decodeBackup(json.encodeToByteArray(), 0L)
        assertEquals(SessionLengthPool.Extended60To90, reopened.activeProgram.constraints.sessionLength)
        assertTrue(reopened.activeProgram.constraints.sessionLength.isLegacy)
    }

    @Test
    fun ulpplFixturePlansEveryDayInsideItsRange() {
        val c = ProgramConstraints(
            daysPerWeek = 5,
            sessionLength = SessionLengthPool.From60To90,
            barbellLimit = BarbellLimit.MaxOne,
            allowBodyweight = false,
            allowSupersets = false,
        )
        val program = ProgramCatalog.generateProgram(BuilderDraft(split = ProgramSplit.ULPPL, constraints = c), id = "ulppl")
        assertEquals(5, program.dayDrafts.size)
        program.dayDrafts.forEach { day ->
            val secs = PlanTime.seconds(day.exercises)
            assertTrue("${day.name} plans ${secs / 60} min, over ${c.sessionBounds.label}", c.sessionBounds.fits(secs))
        }
        // The plan cards show the same number the bound is checked against.
        program.planDays.zip(program.dayDrafts).forEach { (plan, day) -> assertEquals(PlanTime.minutes(day.exercises), plan.durationMin) }
    }

    @Test
    fun historyNeverMergesByName() {
        val ex = SampleWorkout.exercises.first()
        val sameNameOtherLift = CompletedExercise(exerciseId = "other", catalogId = "other_cat", name = ex.name, sets = emptyList())
        assertFalse(WorkoutHistory.matches(sameNameOtherLift, ex.copy(catalogId = "this_cat")))
        val sameId = CompletedExercise(exerciseId = ex.id, catalogId = null, name = "Renamed", sets = emptyList())
        assertTrue(WorkoutHistory.matches(sameId, ex.copy(catalogId = null)))
    }

    @Test
    fun anEngineLiftIsTheLibrarysOnlyByItsFullName() {
        fun key(name: String, id: String) = io.github.extracteddeath.pursuitiron.model.PrRecordEngine.recordKey(null, name, id)
        val bench = key("Barbell Bench Press", "d1:barbell_bench")
        assertEquals(bench, key("Barbell Bench Press", "d4:barbell_bench"))
        assertEquals(io.github.extracteddeath.pursuitiron.model.ExerciseCatalog.sameLift("Bench Press")!!.id, bench)
        // Each of these holds "Bench Press" in its name and is a different lift.
        listOf("Dumbbell Bench Press" to "d1:flat_db_press", "Smith Machine Bench Press" to "d1:smith_bench", "Paused Bench Press" to "d1:paused_bench").forEach { (name, id) ->
            assertEquals(name, false, key(name, id) == bench)
        }
        assertEquals("machine-curl", key("Machine Curl Of No Library", "d1:cable_curl>machine-curl"))
        val library = SampleWorkout.exercises.first().copy(id = "x", catalogId = bench)
        assertTrue(WorkoutHistory.matches(CompletedExercise(exerciseId = "d1:barbell_bench", catalogId = null, name = "Barbell Bench Press", sets = emptyList()), library))
        assertFalse(WorkoutHistory.matches(CompletedExercise(exerciseId = "d1:flat_db_press", catalogId = null, name = "Dumbbell Bench Press", sets = emptyList()), library))
    }
}

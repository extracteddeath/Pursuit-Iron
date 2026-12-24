// Pursuit Iron — ProgramOperationsTest.kt
//
// Refresh keeps the program's identity and place in the cycle, an unchanged
// program previews no changes, a real change is listed, and Duplicate makes an
// independent copy at week 1.

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.model.ProgramCatalog
import io.github.extracteddeath.pursuitiron.model.ProgramOperations
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ProgramOperationsTest {
    private val program = ProgramCatalog.generateProgram(io.github.extracteddeath.pursuitiron.model.BuilderDraft(), id = "p1")
        .copy(name = "Mine", currentWeek = 3)

    @Test
    fun refreshKeepsIdentityAndWeek() {
        val r = ProgramOperations.refreshed(program)
        assertEquals("p1", r.id)
        assertEquals("Mine", r.name)
        assertEquals(3, r.currentWeek)
    }

    @Test
    fun refreshOfAnUnchangedProgramPreviewsNothing() {
        // The generator is deterministic, so rebuilding an unedited program must
        // not report spurious changes.
        assertTrue(ProgramOperations.diff(program, ProgramOperations.refreshed(program)).isEmpty())
    }

    @Test
    fun editedExerciseIsListed() {
        val day = program.dayDrafts.first()
        val ex = day.exercises.first()
        val edited = program.copy(dayDrafts = listOf(day.copy(exercises = listOf(ex.copy(sets = ex.sets + 2)) + day.exercises.drop(1))) + program.dayDrafts.drop(1))
        val changes = ProgramOperations.diff(edited, program)
        assertEquals(1, changes.size)
        assertTrue(changes.single().text.startsWith(ex.name))
    }

    @Test
    fun duplicateIsIndependentAtWeekOne() {
        val d = ProgramOperations.duplicate(program, "p2")
        assertEquals("p2", d.id)
        assertEquals("Mine copy", d.name)
        assertEquals(1, d.currentWeek)
        assertNotEquals(program.id, d.id)
        assertEquals(program.dayDrafts, d.dayDrafts)
    }

    @Test
    fun aProgramWrittenByHandIsShownAsWrittenAndNeverRebuilt() {
        val lift = { id: String, next: Boolean -> iron.shared.HandLift(id, 4, listOf(6, 10), 1, 150, "linear", next) }
        val draft = iron.shared.HandDraft(name = " SekuFit ", goal = "strength", weeks = 6, deload = true, days = listOf(
            iron.shared.HandDay("Upper", listOf(lift("barbell_bench", false), lift("pec-deck", true), lift("leg_extension", false))), iron.shared.HandDay("", listOf(lift("lat-pulldown", false)))))
        val review = iron.shared.HandReview(ready = true, days = listOf(iron.shared.HandDaySum(12, 71), iron.shared.HandDaySum(4, 20)))
        val p = io.github.extracteddeath.pursuitiron.model.HandPrograms.program(draft, review, "h1")
        assertEquals("SekuFit", p.name)
        assertEquals(7, p.durationWeeks)
        assertEquals(listOf("Upper", "Day 2"), p.dayDrafts.map { it.name })
        assertEquals(listOf(71, 20), p.planDays.map { it.durationMin })
        val lifts = p.dayDrafts[0].exercises
        assertEquals(io.github.extracteddeath.pursuitiron.model.ProgressionMethod.LinearLp, lifts[0].progression)
        assertEquals(null, lifts[0].supersetGroupId)
        assertTrue(lifts[1].supersetGroupId != null && lifts[1].supersetGroupId == lifts[2].supersetGroupId)
        assertEquals(p, ProgramOperations.refreshed(p))
    }
}

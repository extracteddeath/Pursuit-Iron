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
}

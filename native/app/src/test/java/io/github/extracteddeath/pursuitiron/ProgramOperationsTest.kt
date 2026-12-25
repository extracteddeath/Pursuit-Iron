// Pursuit Iron — ProgramOperationsTest.kt
//
// Refresh keeps the program's identity and place in the cycle, the phone's
// record holds no days of its own, and Duplicate makes an independent copy at week 1.

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.model.ProgramCatalog
import io.github.extracteddeath.pursuitiron.model.ProgramOperations
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ProgramOperationsTest {
    private val program = ProgramCatalog.record(io.github.extracteddeath.pursuitiron.model.BuilderDraft(), id = "p1")
        .copy(name = "Mine", currentWeek = 3)

    @Test
    fun refreshKeepsIdentityAndWeek() {
        val r = ProgramOperations.refreshed(program)
        assertEquals("p1", r.id)
        assertEquals("Mine", r.name)
        assertEquals(3, r.currentWeek)
    }

    @Test
    fun theRecordHasNoDaysOfThePhonesOwn() {
        // The engine plans every day and workout, as on the web.
        assertTrue(program.dayDrafts.isEmpty() && program.planDays.isEmpty())
        assertTrue(ProgramOperations.refreshed(program).dayDrafts.isEmpty())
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

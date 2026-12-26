package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.ui.screens.PlanBlock
import io.github.extracteddeath.pursuitiron.ui.screens.planBlocks
import iron.shared.PlanWeek
import org.junit.Assert.assertEquals
import org.junit.Test

// Plan's week chips sit under their block's name, as on the web (shared planBlocks).
class PlanBlocksTest {
    private fun week(n: Int, block: String, phase: String, current: Boolean = false) =
        PlanWeek(week = n, phase = phase, current = current, planned = 0, done = 0, muscles = emptyList(), days = emptyList(), blockId = block)

    @Test
    fun weeksGroupIntoTheirBlocks() {
        val weeks = listOf(
            week(1, "b0", "Hypertrophy"), week(2, "b0", "Hypertrophy"), week(3, "b0", "Hypertrophy"),
            week(4, "b1", "Strength"), week(5, "b1", "Strength", current = true), week(6, "b2", "Recovery"),
        )
        assertEquals(
            listOf(
                PlanBlock(1, "Hypertrophy", 1, 3, false),
                PlanBlock(2, "Strength", 4, 5, true),
                PlanBlock(3, "Deload", 6, 6, false),
            ),
            weeks.planBlocks(),
        )
    }
}

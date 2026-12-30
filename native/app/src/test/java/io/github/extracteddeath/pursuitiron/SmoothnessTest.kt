package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.ui.screens.clocks
import io.github.extracteddeath.pursuitiron.ui.screens.withoutClocks
import io.github.extracteddeath.pursuitiron.ui.theme.GlassPace
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SmoothnessTest {
    @Test fun aSecondOnTheClocksChangesNothingElse() {
        val now = PursuitUiState(workoutClockSeconds = 61, restSecondsRemaining = 90)
        val next = now.copy(workoutClockSeconds = 62, restSecondsRemaining = 89)
        assertEquals(now.withoutClocks(), next.withoutClocks())
        assertNotEquals(now.clocks(), next.clocks())
        assertEquals(62, next.clocks().workoutSeconds)
        assertNotEquals(now.withoutClocks(), now.copy(isWorkoutPaused = !now.isWorkoutPaused).withoutClocks())
    }

    @Test fun blurStaysOnAFastPhoneAndGoesOnASlowOne() {
        val budget = 8_333_333L
        fun run(slowEvery: Int) = GlassPace(budget).let { p -> (1..GlassPace.FRAMES).any { p.tooSlow(if (it % slowEvery == 0) budget else budget / 4) } }
        assertFalse(run(10))
        assertTrue(run(3))
    }
}

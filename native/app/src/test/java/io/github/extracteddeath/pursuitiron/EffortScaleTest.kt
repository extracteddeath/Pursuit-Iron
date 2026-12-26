package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.model.EffortScale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class EffortScaleTest {
    private val rpe = EffortScale.Rpe

    @Test
    fun rpeIsTenMinusRepsInReserve() {
        assertEquals(listOf("10", "9", "8", "7", "6"), (0..4).map(rpe::value))
        assertEquals(listOf("0", "1", "2", "3", "4"), (0..4).map(EffortScale.Rir::value))
        assertEquals("RPE 7–9", rpe.named(1, 3))
        assertEquals("1–3 RIR", EffortScale.Rir.named(1, 3))
    }

    @Test
    fun rewritesTargetsWrittenInRir() {
        assertEquals("135 lb · 8 reps · RPE 8", rpe.text("135 lb · 8 reps · 2 RIR"))
        assertEquals("5 × 10–15 @ RPE 7–9", rpe.text("5 × 10–15 @ 1–3 RIR"))
        assertEquals("RPE 9", rpe.text("RIR 1"))
        assertEquals("8–10 reps", rpe.text("8–10 reps"))
        assertEquals("the target reps with the RPE shown", rpe.text("the target reps with the RIR shown"))
        assertEquals("5 × 10–15 @ 1–3 RIR", EffortScale.Rir.text("5 × 10–15 @ 1–3 RIR"))
    }

    @Test
    fun whatIsTypedIsSavedAsRepsInReserve() {
        assertEquals(2, rpe.rirOf(8))
        assertEquals(2, EffortScale.Rir.rirOf(2))
        assertNull(rpe.rirOf(11))
    }

    @Test
    fun aMissedGoalReadsRightOnBothScales() {
        val set = SampleWorkout.exercises.first().sets.first().copy(rir = 0, rirRated = true, targetRirLow = 1, targetRirHigh = 3)
        assertEquals("Hit failure early (0 vs 1–3 RIR goal) · monitor next set", set.rirDriftInfo.label)
        assertEquals("Hit failure early (10 vs RPE 7–9 goal) · monitor next set", set.driftInfo(rpe).label)
        assertEquals("10/7–9", set.driftInfo(rpe).shortBadge)
    }
}

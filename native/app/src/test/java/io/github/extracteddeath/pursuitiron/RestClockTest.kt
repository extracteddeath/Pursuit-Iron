package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.model.EffortScale
import io.github.extracteddeath.pursuitiron.model.RestClock
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RestClockTest {
    private val start = 1_000_000L
    private val rest = RestClock.of(90, start)

    @Test fun `it counts the time that passed, also while the phone slept`() {
        assertEquals(90, rest.left(start))
        assertEquals(90, rest.left(start + 1))
        assertEquals(89, rest.left(start + 1000))
        assertEquals(20, rest.left(start + 70_000))
        assertEquals(0, rest.left(start + 90_000))
        assertEquals(0, rest.left(start + 900_000))
        assertFalse(rest.running(start + 90_000))
    }

    @Test fun `each tick lands where the seconds change`() {
        var now = start + 250
        repeat(3) { val before = rest.left(now); now += rest.untilTick(now); assertEquals(before - 1, rest.left(now)) }
        assertEquals(0L, rest.untilTick(start + 90_000))
    }

    @Test fun `a pause keeps what is left`() {
        val paused = rest.pause(start + 30_000)
        assertEquals(60, paused.left(start + 500_000))
        assertFalse(paused.running(start + 30_000))
        val again = paused.resume(start + 500_000)
        assertEquals(50, again.left(start + 510_000))
        assertEquals(90, again.total)
        // A rest that is over has nothing to pause.
        assertFalse(rest.pause(start + 95_000).paused)
    }

    @Test fun `more and less rest`() {
        assertEquals(120, rest.plus(30, start).left(start))
        assertEquals(120, rest.plus(30, start).total)
        assertEquals(90, rest.plus(30, start + 50_000).total)
        assertEquals(RestClock.MAX, rest.plus(9999, start).left(start))
        assertEquals(0, rest.plus(-15, start + 80_000).left(start + 80_000))
        assertEquals(30, rest.plus(30, start + 95_000).left(start + 95_000))
        assertTrue(rest.plus(30, start + 95_000).running(start + 95_000))
        val paused = rest.pause(start).plus(30, start + 5000)
        assertTrue(paused.paused)
        assertEquals(120, paused.left(start + 9000))
    }

    @Test fun `the next line names the set to do, then the next lift, then nothing`() {
        val lifts = SampleWorkout.exercises
        val scale = EffortScale.Rir
        val open = lifts.first()
        val set = open.sets.indexOfFirst { !it.isLogged }
        assertTrue(RestClock.next(lifts, 0, set, scale)!!.startsWith(open.name))
        val done = lifts.mapIndexed { i, ex -> if (i == 0) ex.copy(sets = ex.sets.map { it.copy(isLogged = true) }) else ex }
        assertTrue(RestClock.next(done, 0, 0, scale)!!.startsWith(lifts[1].name))
        assertNull(RestClock.next(lifts.map { ex -> ex.copy(sets = ex.sets.map { it.copy(isLogged = true) }) }, 0, 0, scale))
    }
}

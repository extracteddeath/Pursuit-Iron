package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.model.AmplifierStatus
import io.github.extracteddeath.pursuitiron.model.LoggerSetCard
import io.github.extracteddeath.pursuitiron.model.NextLift
import io.github.extracteddeath.pursuitiron.model.calculateInventoryBarbellPlates
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The bar names the next lift in the list that isn't finished (Haiden, Dec 29). */
class NextLiftTest {
    private val base = SampleWorkout.exercises.first().copy(supersetBadge = null, amplifier = null)
    private fun lift(name: String, logged: Int, badge: String? = null) = base.copy(
        id = name, name = name, supersetBadge = badge,
        sets = List(3) { i -> base.sets.first().copy(id = "$name-$i", isLogged = i < logged) },
    )
    private fun at(current: Int, vararg lifts: WorkoutExercise) = NextLift.of(lifts.toList(), current)

    @Test fun finishedLiftsArePassedOverAndSkippedOnesComeUpAgain() {
        val day = arrayOf(lift("Barbell Row", 0), lift("Pec Deck", 1), lift("Dumbbell Curl", 3), lift("Leg Press", 3))
        assertEquals("Next · Pec Deck", at(3, lift("Barbell Row", 3), day[1], day[2], day[3]).text)
        assertEquals("Next · BB Row", at(1, *day).text)
        assertEquals(0, at(3, *day).next)
        assertEquals("Next exercise: Barbell Row", at(3, *day).spoken)
    }

    @Test fun anAddedOrSwappedLiftIsNamedAsItIsNow() {
        assertEquals("Next · Incl. DB Press", at(0, lift("Pec Deck", 3), lift("Incline Dumbbell Press", 0)).text)
        assertEquals("Next · Neck Curl", at(0, lift("Pec Deck", 3), lift("Barbell Row", 3), lift("Neck Curl", 0)).text)
    }

    @Test fun theArrowGoesBackOneLiftDoneOrNot() {
        val day = arrayOf(lift("Barbell Row", 3), lift("Pec Deck", 1), lift("Leg Press", 0))
        assertEquals(listOf(null, 0, 1), listOf(0, 1, 2).map { at(it, *day).back })
        assertEquals("Previous exercise: Barbell Row", at(1, *day).backSpoken)
        assertEquals("No previous exercise", at(0, *day).backSpoken)
    }

    @Test fun aPlateTheGymHasNoneOfIsNeverUsed() {
        val none = mapOf(45.0 to 4, 35.0 to 0, 25.0 to 2, 10.0 to 2)
        assertEquals(listOf(25.0, 10.0), LoggerSetCard.plates(115.0, 45, none))
        assertEquals(listOf(25.0, 10.0), calculateInventoryBarbellPlates(115, 45, none).platesPerSide)
        assertEquals("not listed is none too", listOf(25.0, 10.0), calculateInventoryBarbellPlates(115, 45, none - 35.0).platesPerSide)
        assertNull(LoggerSetCard.plates(135.0, 45, mapOf(45.0 to 0)))
    }

    @Test fun aPairAlternatesUntilBothAreFinished() {
        assertEquals(0, at(1, lift("A", 1, "A1"), lift("B", 1, "A2"), lift("C", 0)).next)
        assertEquals(2, at(1, lift("A", 3, "A1"), lift("B", 1, "A2"), lift("C", 0)).next)
    }

    @Test fun withNoOtherLiftLeftItFinishes() {
        val last = at(1, lift("A", 3), lift("B", 1))
        assertNull(last.next); assertFalse(last.done); assertEquals("Finish workout", last.text)
        assertTrue(at(1, lift("A", 3), lift("B", 3)).done)
        val drop = SampleWorkout.exercises.firstNotNullOfOrNull { it.amplifier } ?: return
        assertEquals(1, at(0, lift("A", 3), lift("B", 3).copy(amplifier = drop.copy(status = AmplifierStatus.Active))).next)
    }
}

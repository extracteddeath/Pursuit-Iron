// Pursuit Iron — EngineTargetsTest.kt
//
// The engine's targets land on the logger's sets: reps, reps in reserve and
// rest always, the load only where the engine sets one (kg shown in lb).

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.engine.EngineTargets
import io.github.extracteddeath.pursuitiron.model.PursuitSeedData
import iron.shared.PlannedSet
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Test

class EngineTargetsTest {
  private val exercise = PursuitSeedData.workoutExercises.first()

  @Test
  fun noPreviewKeepsTheSets() {
    assertSame(exercise, EngineTargets.apply(exercise, null))
    assertSame(exercise, EngineTargets.apply(exercise, emptyList()))
  }

  @Test
  fun engineTargetsReplaceTheSets() {
    val shown = EngineTargets.apply(exercise, listOf(
      PlannedSet(null, "lb", 8, 2, 150, done = false),
      PlannedSet(100.0, "kg", 6, 1, 150, done = true),
    ))
    assertEquals(2, shown.sets.size)
    assertEquals(listOf(8, 6), shown.sets.map { it.reps })
    assertEquals(listOf(2, 1), shown.sets.map { it.rir })
    assertEquals(listOf(0, 220), shown.sets.map { it.weightLbs })
    assertEquals(listOf(false, true), shown.sets.map { it.isLogged })
    assertEquals(150, shown.defaultRestSeconds)
    assertEquals("8 reps · 2 RIR", shown.sets[0].targetLabel)
    assertEquals("220 lb · 6 reps · 1 RIR", shown.sets[1].targetLabel)
  }

  @Test
  fun loggedSetsKeepTheirPlace() {
    val plan = EngineTargets.apply(exercise, List(3) { PlannedSet(100.0, "lb", 8, 2, 150, done = false) })
    // Set 1 done, set 2 skipped, set 3 done, then one the lifter added.
    val sets = plan.sets.mapIndexed { n, s -> s.copy(isLogged = n != 1, reps = 8 + n) }
    val added = sets.last().copy(id = "extra", number = 4, isUserAdded = true)
    val logged = EngineTargets.logged(listOf(plan.copy(sets = sets + added)))
    assertEquals(listOf(1 to 8, 3 to 10), logged.exercises.single().sets.map { it.position to it.reps })
    assertEquals(1, logged.extra)
  }
}

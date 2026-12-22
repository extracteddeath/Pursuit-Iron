// Pursuit Iron — EngineStrengthTest.kt
//
// Strength levels come from the engine, and only once the lifter has given
// their details and logged the lift.

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.engine.levelOf
import io.github.extracteddeath.pursuitiron.engine.lifterDetails
import io.github.extracteddeath.pursuitiron.engine.missingText
import io.github.extracteddeath.pursuitiron.model.BodyweightEntry
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import iron.shared.BuilderChoices
import iron.shared.GraalRuntime
import iron.shared.HostGym
import iron.shared.LoggedExercise
import iron.shared.LoggedSet
import iron.shared.MemoryStore
import iron.shared.SharedEngine
import iron.shared.createPlan
import iron.shared.previewWorkout
import iron.shared.recordWorkout
import iron.shared.registerHostGym
import iron.shared.strength
import iron.shared.syncProfile
import iron.shared.catalog
import iron.shared.warmups
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class EngineStrengthTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()

  @Test
  fun levelsNeedDetailsAndLoggedLifts() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore()).use { engine ->
      engine.start(bundle)
      val empty = engine.strength()!!
      assertNull(empty.score)
      assertTrue(empty.needsBodyWeight && empty.needsSex && empty.levels.isEmpty() && empty.clubEstimated == 0)
      assertTrue(empty.missingText().startsWith("Add your bodyweight and sex"))

      // Starting values on the form are not the lifter's answers.
      val unknown = PursuitUiState(bodyweightHistory = emptyList())
      assertFalse(engine.syncProfile(unknown.lifterDetails()))
      val known = unknown.copy(profileKnown = true, bodyweightHistory = listOf(BodyweightEntry("b", "Today", 180.5f)))
      assertTrue(engine.syncProfile(known.lifterDetails()))
      assertFalse("nothing new to save", engine.syncProfile(known.lifterDetails()))
      assertEquals(180.5, engine.strength()!!.bodyWeight!!, 0.01)

      engine.registerHostGym(HostGym("home", "Home", listOf("barbell", "bench", "rack", "dumbbell"), 45.0, mapOf(45.0 to 4, 25.0 to 2, 10.0 to 2, 5.0 to 2, 2.5 to 2), null, 5.0, 75.0, 5.0))
      assertEquals("transaction_committed", engine.createPlan(BuilderChoices(
        name = "S", split = "full_body", count = 2, minutes = 60, phases = listOf("strength_accumulation" to 4), operation = "create_program",
        equipment = listOf("barbell", "bench", "rack", "dumbbell"), mainLifts = "strength",
      )))
      val logged = engine.previewWorkout()!!.map { (slot, sets) ->
        val main = listOf("bench", "squat", "deadlift").any { it in slot }
        LoggedExercise(slot, sets.mapIndexed { i, it -> LoggedSet(it.load ?: if (main) (if (i == 0) 185.0 else 160.0) else 50.0, it.reps ?: 8, 2) })
      }
      assertTrue(engine.recordWorkout(logged).recorded)
      val after = engine.strength()!!
      assertNotNull(after.score)
      assertTrue(after.lifts.isNotEmpty() && after.lifts.all { it.load > 185 && it.toGo != null })
      assertTrue(after.clubEstimated > 185)
      val first = after.lifts.first()
      val exercise = PursuitUiState().workoutExercises.first().copy(id = "d1:${first.exerciseId}", catalogId = null)
      assertEquals(first.level, after.levelOf(exercise)?.level)
    }
  }

  @Test
  fun warmupsUseTheGymsOwnWeights() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore()).use { engine ->
      engine.start(bundle)
      assertNull("no gym, no weights", engine.warmups("barbell_bench", 185.0, "standard"))
      engine.registerHostGym(HostGym("home", "Home", listOf("barbell", "bench", "rack", "dumbbell"), 45.0, mapOf(45.0 to 2, 25.0 to 2, 10.0 to 2, 5.0 to 2), null, 5.0, 75.0, 5.0))
      val pick = engine.warmups("barbell_bench", null, "standard")!!
      assertTrue(pick.working == null && pick.sets.isEmpty() && pick.loads.first() == 45.0)
      io.github.extracteddeath.pursuitiron.model.WarmupPreset.entries.forEach { preset ->
        val plan = engine.warmups("barbell_bench", 187.0, preset.engineId)!!
        assertEquals(185.0, plan.working!!, 0.0)
        assertTrue(preset.name, plan.sets.isNotEmpty() && plan.sets.all { it.load in plan.loads && it.load < 185 })
      }
      val bench = engine.catalog().first { it.id == "barbell_bench" }
      assertTrue(bench.barbell && bench.primaryMuscles == listOf("chest") && "triceps" in bench.secondaryMuscles)
    }
  }
}

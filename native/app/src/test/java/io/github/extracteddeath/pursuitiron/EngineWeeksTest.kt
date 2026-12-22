// Pursuit Iron — EngineWeeksTest.kt
//
// Plan, Progress and Coach draw the engine's own weeks: planned and done sets,
// and sets per muscle. A program the engine didn't build shows no numbers.

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.engine.EngineBuilder
import io.github.extracteddeath.pursuitiron.engine.currentWeek
import io.github.extracteddeath.pursuitiron.engine.engineWeeks
import io.github.extracteddeath.pursuitiron.engine.muscleVolumes
import io.github.extracteddeath.pursuitiron.engine.volumePoints
import io.github.extracteddeath.pursuitiron.model.BuilderDraft
import io.github.extracteddeath.pursuitiron.model.ExperienceLevel
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import iron.shared.GraalRuntime
import iron.shared.LoggedExercise
import iron.shared.LoggedSet
import iron.shared.MemoryStore
import iron.shared.PlanWeeks
import iron.shared.SharedEngine
import iron.shared.createPlan
import iron.shared.planWeeks
import iron.shared.previewWorkout
import iron.shared.recordWorkout
import iron.shared.today
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class EngineWeeksTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()

  @Test
  fun weeksComeFromTheEngine() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertEquals(PlanWeeks(null, emptyList()), engine.planWeeks())
      assertEquals("transaction_committed", engine.createPlan(EngineBuilder.choices(BuilderDraft(), ExperienceLevel.Intermediate)!!))
      val program = engine.today().program!!
      val before = engine.planWeeks()
      assertEquals(program.planId, before.planId)
      assertEquals(program.weeks, before.weeks.size)
      assertTrue(before.weeks.all { it.done == 0 && it.planned == it.days.sumOf { d -> d.sets } })
      val names = before.weeks[0].muscles.map { it.name }
      assertTrue(names.toString(), "Lats" in names && "Upper back" in names && "Back" !in names)

      // Every set but the last one of the workout.
      val plan = engine.previewWorkout()!!.entries.toList()
      val logged = plan.mapIndexed { i, (slot, sets) ->
        LoggedExercise(slot, sets.dropLast(if (i == plan.lastIndex) 1 else 0).map { LoggedSet(100.0, it.reps ?: 8, 2) })
      }
      assertTrue(engine.recordWorkout(logged).recorded)
      val after = engine.planWeeks().weeks
      assertEquals(logged.sumOf { it.sets.size }, after.currentWeek()!!.done)
      assertEquals(after.map { it.done }, after.volumePoints().map { it.actualSets })

      // Shown only for the program linked to this plan.
      val state = PursuitUiState()
      assertEquals(0, state.engineWeeks(before).size)
      assertEquals(program.weeks, state.copy(enginePlans = mapOf(state.activeProgramId to program.planId!!)).engineWeeks(before).size)
      assertEquals(names, before.weeks[0].muscleVolumes().map { it.muscle })
    }
  }
}

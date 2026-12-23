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
import org.junit.Assert.assertNull
import io.github.extracteddeath.pursuitiron.engine.EngineDetails
import io.github.extracteddeath.pursuitiron.engine.EngineHistory
import io.github.extracteddeath.pursuitiron.model.LiftAnalyticsSnapshot
import io.github.extracteddeath.pursuitiron.model.LiftSessionLogEntry
import io.github.extracteddeath.pursuitiron.model.LiftSessionSetLog
import iron.shared.liftInfo
import iron.shared.HostGym
import iron.shared.registerHostGym
import iron.shared.recap
import java.io.File

class EngineWeeksTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()

  @Test
  fun weeksComeFromTheEngine() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertEquals(PlanWeeks(null, emptyList()), engine.planWeeks())
      assertEquals("transaction_committed", engine.createPlan(EngineBuilder.choices(BuilderDraft(), ExperienceLevel.Intermediate)!!))
      engine.registerHostGym(HostGym("home", "Home", listOf("barbell", "rack", "bench", "dumbbell"), 45.0, mapOf(45.0 to 4, 25.0 to 2, 10.0 to 2, 5.0 to 2, 2.5 to 2), null, 5.0, 120.0, 5.0))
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

      // Program details: the engine's blocks, week by week.
      val blocks = EngineDetails.blocks(before.weeks)
      assertEquals(before.weeks.map { it.week }, blocks.flatMap { b -> b.weeks.map { it.week } })
      assertEquals(before.weeks.map { it.planned }, blocks.flatMap { b -> b.wave.map { it.totalSets } })
      assertTrue(blocks.size > 1 && blocks.all { b -> b.lifts.isNotEmpty() && b.lifts.all { it.weeks.size == b.weeks.size } })

      // The recap and the lift's records are the engine's too.
      val recap = engine.recap()!!
      assertEquals(listOf(logged.sumOf { it.sets.size }, plan.sumOf { it.value.size }), listOf(recap.setsDone, recap.setsTotal))
      assertTrue("a first workout sets no records", recap.records.isEmpty() && recap.volume.isNotBlank())
      assertNull(engine.liftInfo("not_a_lift"))
      val (first, info) = logged.firstNotNullOf { l -> engine.liftInfo(l.slotId.substringAfter(':'))?.let { l to it } }
      assertEquals(listOf(1, first.sets.size), listOf(info.sessionCount, info.setCount))
      assertEquals(100.0, info.heaviest!!.value, 0.0)
      assertEquals(100.0, EngineHistory.records(info, "x", "X").bestByRepCount.values.single().exactLbs!!, 0.0)
      val session = LiftSessionLogEntry("a", "Dec 14", "Upper", first.sets.map { LiftSessionSetLog(1, it.loadLbs, it.reps, it.rir, 2) }, 0, 1, null, false)
      val phone = LiftAnalyticsSnapshot(emptyList(), emptyList(), emptyList(), listOf(session), 1, 0, 0, 0f, 0, 0f)
      assertEquals(first.sets.size, EngineHistory.snapshot(info, phone)!!.totalLoggedSets)
      assertNull("a quick workout only the phone has", EngineHistory.snapshot(info, phone.copy(sessionHistory = listOf(session, session))))
    }
  }
}

// Pursuit Iron — EngineScheduleTest.kt
//
// On fixed weekdays the engine starts a workout only on its own day. Training a
// day early moves it to today, so it is recorded.

package io.github.extracteddeath.pursuitiron

import iron.shared.BuilderChoices
import iron.shared.GraalRuntime
import iron.shared.LoggedExercise
import iron.shared.LoggedSet
import iron.shared.MemoryStore
import iron.shared.ScheduleChoice
import iron.shared.SharedEngine
import iron.shared.changeSchedule
import iron.shared.createPlan
import iron.shared.previewWorkout
import iron.shared.recordWorkout
import iron.shared.schedule
import iron.shared.trainToday
import iron.shared.undoPlanChange
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class EngineScheduleTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()

  @Test
  fun trainingEarlyOnFixedWeekdaysStillRecords() = runBlocking {
    // A Tuesday, with the first workout due Wednesday.
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-22").use { engine ->
      engine.start(bundle)
      assertNull(engine.schedule())
      assertEquals("transaction_committed", engine.createPlan(BuilderChoices(
        name = "S", split = "full_body", count = 2, minutes = 40, phases = listOf("hypertrophy_accumulation" to 4), operation = "create_program",
      )))
      assertFalse(engine.schedule()!!.fixed)
      assertFalse(engine.trainToday().moved)
      assertNotNull("one weekday for each workout", engine.changeSchedule(ScheduleChoice.Weekdays(setOf(2))).refused)
      assertNull(engine.changeSchedule(ScheduleChoice.Weekdays(setOf(4, 2))).refused)
      val fixed = engine.schedule()!!
      assertEquals(listOf(2, 4), fixed.days.map { it.weekday })
      assertEquals("2026-12-23", fixed.upcoming.first().date)
      assertNull("not its day yet", engine.previewWorkout())

      assertTrue(engine.trainToday().moved)
      val logged = engine.previewWorkout()!!.map { (slot, sets) -> LoggedExercise(slot, sets.map { LoggedSet(100.0, it.reps ?: 8, 2) }) }
      assertTrue(engine.recordWorkout(logged).recorded)

      val next = engine.schedule()!!.upcoming.first()
      assertEquals("2026-12-25", next.date)
      assertNotNull("not skipped before its day", engine.changeSchedule(ScheduleChoice.Skip(next.id)).refused)
      val move = engine.changeSchedule(ScheduleChoice.Move(next.id, "2026-12-26", rest = false))
      assertNull(move.refused)
      assertEquals("2026-12-26", engine.schedule()!!.upcoming.first().date)
      assertNotNull(engine.undoPlanChange(move.operationId!!))
      assertEquals("2026-12-25", engine.schedule()!!.upcoming.first().date)
      assertNull(engine.changeSchedule(ScheduleChoice.AnyDay).refused)
      assertTrue(engine.schedule()!!.canStart)
    }
  }
}

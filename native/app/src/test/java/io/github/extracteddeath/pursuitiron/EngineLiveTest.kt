// Pursuit Iron — EngineLiveTest.kt
//
// The logger's sets reach the engine's workout as they are logged: corrections,
// sets taken back, extra sets and swaps included, and finishing saves them.

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.engine.EngineLive
import io.github.extracteddeath.pursuitiron.engine.EngineSwap
import io.github.extracteddeath.pursuitiron.engine.EngineTargets
import io.github.extracteddeath.pursuitiron.engine.engineLiftId
import io.github.extracteddeath.pursuitiron.engine.withEngineToday
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import iron.shared.BuilderRequest
import iron.shared.GraalRuntime
import iron.shared.HostGym
import iron.shared.LoggedSet
import iron.shared.MemoryStore
import iron.shared.SharedEngine
import iron.shared.catalog
import iron.shared.createCustomLift
import iron.shared.createProgram
import iron.shared.discardLive
import iron.shared.finishLive
import iron.shared.liftInfo
import iron.shared.liveSwapOptions
import iron.shared.liveWorkout
import iron.shared.previewWorkout
import iron.shared.registerHostGym
import iron.shared.today
import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EngineLiveTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()
  private val gear = listOf("barbell", "rack", "bench", "dumbbell")

  /** The logger's lifts for the engine's next session, as Start opens them. */
  private suspend fun open(engine: SharedEngine): List<WorkoutExercise> {
    engine.start(bundle)
    engine.registerHostGym(HostGym("home", "Home", gear, 45.0, mapOf(45.0 to 3, 25.0 to 2, 10.0 to 2, 5.0 to 2, 2.5 to 2), null, 5.0, 80.0, 5.0))
    assertNull(engine.createProgram(BuilderRequest("Live", BuilderRequest.Kind.Fixed, BuilderRequest.Goal.Hypertrophy, "upper_lower", days = 4, minutes = 90, blockWeeks = 3, equipment = gear)))
    val today = engine.today()
    val preview = engine.previewWorkout()!!
    val state = PursuitUiState().let { it.copy(enginePlans = mapOf(it.activeProgramId to today.program!!.planId!!)) }
    return state.withEngineToday(today).workoutExercises.map { EngineTargets.apply(it, preview[it.id]) }
  }

  private fun List<WorkoutExercise>.log(lift: Int, set: Int, lbs: Double, on: Boolean = true) = mapIndexed { i, ex ->
    if (i != lift) ex else ex.copy(sets = ex.sets.mapIndexed { n, s -> if (n == set) s.withLoad(lbs).copy(reps = 8, rir = 2, rirRated = true, isLogged = on) else s })
  }

  @Test
  fun eachLoggedSetReachesTheEngine() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      val opened = open(engine)
      val live = EngineLive()
      suspend fun done(lift: Int) = engine.liveWorkout()!!.lifts.first { it.slotId == opened[lift].id }.sets.map { it.done }
      val dumbbell = opened.indexOfFirst { "db" in it.id || "dumbbell" in it.id }

      assertTrue(live.sync(engine, opened, null).complete)
      assertNull("the engine's workout starts with the first set", engine.liveWorkout())

      var now = opened.log(dumbbell, 0, 30.0)
      val first = live.sync(engine, now, null)
      assertTrue(first.toString(), first.complete)
      assertEquals(LoggedSet(30.0, 8, 2), done(dumbbell)[0])
      assertEquals("the next set starts from the weight just used", 30.0, first.starts[now[dumbbell].sets[1].id]!!, 0.0)

      // Corrected, and a later set of the same lift done before the one between.
      now = now.log(dumbbell, 0, 35.0).log(dumbbell, 2, 25.0)
      assertTrue(live.sync(engine, now, null).complete)
      assertEquals(listOf(LoggedSet(35.0, 8, 2), null, LoggedSet(25.0, 8, 2)), done(dumbbell).take(3))
      // Taken back.
      now = now.log(dumbbell, 2, 25.0, on = false)
      assertTrue(live.sync(engine, now, null).complete)
      assertNull(done(dumbbell)[2])
      // Another object, as after the app restarts, finds nothing to change.
      assertTrue(EngineLive().sync(engine, now, null).complete)

      // All of the lift's sets, and one more of the lifter's own.
      now = now[dumbbell].sets.indices.fold(now) { all, n -> all.log(dumbbell, n, 35.0) }
      val extra = now[dumbbell].sets.last().copy(id = "extra_1", number = 9, isUserAdded = true)
      now = now.mapIndexed { i, ex -> if (i == dumbbell) ex.copy(sets = ex.sets + extra) else ex }
      val more = live.sync(engine, now, null)
      assertTrue(more.toString(), more.complete)
      // The engine takes it when the day has room; otherwise it is counted as the phone's own.
      val held = done(dumbbell).count { it != null }
      assertEquals(now[dumbbell].sets.size, held + more.outside)
      assertTrue(more.outside in 0..1)

      assertNull(engine.finishLive())
      assertNull(engine.liveWorkout())
      assertEquals(held, engine.liftInfo(now[dumbbell].engineLiftId)!!.setCount)
    }
  }

  @Test
  fun aSwapAndTheOnlySetTakenBack() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      val opened = open(engine)
      val live = EngineLive()
      assertTrue(live.sync(engine, opened.log(0, 0, 50.0), null).complete)
      assertTrue(live.sync(engine, opened, null).complete)
      assertNull("nothing logged leaves the program free to change", engine.liveWorkout())

      var now = opened.log(0, 0, 50.0)
      assertTrue(live.sync(engine, now, null).complete)
      val (lift, option) = opened.drop(1).firstNotNullOf { ex -> engine.liveSwapOptions(ex.id).firstOrNull()?.let { ex to it } }
      now = EngineSwap.replace(now, lift.id) { EngineSwap.lift(it, option, null) }
      val at = now.indexOfFirst { it.swappedTo == option.exerciseId }
      now = now.log(at, 0, 30.0)
      val swapped = live.sync(engine, now, null)
      assertTrue("$option $swapped", swapped.complete)
      assertEquals(LoggedSet(30.0, 8, 2), engine.liveWorkout()!!.lifts.first { it.exerciseId == option.exerciseId }.sets.first().done)

      // A shortened workout with a lift added: the engine takes one only in the whole workout.
      assertNull(engine.discardLive())
      val short = EngineLive()
      val two = opened.log(0, 0, 50.0).log(1, 0, 30.0)
      assertTrue(short.sync(engine, two, 45).complete)
      val base = engine.catalog().first { it.id == "hammer" }
      val mine = EngineSwap.custom(engine.createCustomLift("My curl", base.id).lift!!, base)
      val added = short.sync(engine, (two + mine).log(two.size, 0, 25.0), 45)
      assertTrue(added.toString(), added.complete)
      assertEquals(3, engine.liveWorkout()!!.lifts.sumOf { l -> l.sets.count { it.done != null } })
    }
  }
}

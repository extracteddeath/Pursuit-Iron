// Pursuit Iron — EngineLiveTest.kt
//
// The logger's sets reach the engine's workout as they are logged: corrections,
// sets taken back, extra sets and swaps included, and finishing saves them.

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.engine.EngineLive
import io.github.extracteddeath.pursuitiron.engine.EngineSwap
import io.github.extracteddeath.pursuitiron.engine.EngineTargets
import io.github.extracteddeath.pursuitiron.engine.engineLiftId
import io.github.extracteddeath.pursuitiron.engine.slotId
import io.github.extracteddeath.pursuitiron.engine.withEngineToday
import io.github.extracteddeath.pursuitiron.engine.withWorkout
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
import iron.shared.liftNotes
import iron.shared.liveWorkout
import iron.shared.saveLiftNote
import iron.shared.planWeeks
import iron.shared.previewWorkout
import iron.shared.registerHostGym
import iron.shared.WorkoutAdvice
import iron.shared.WorkoutReviews
import iron.shared.setWorkoutReviews
import iron.shared.today
import iron.shared.useAdvice
import iron.shared.workoutAdvice
import iron.shared.workoutReviews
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
      val lift = opened[dumbbell].engineLiftId
      assertTrue(engine.saveLiftNote(lift, null, "Seat 4", "next_session", during = true).notes.single().showing)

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
      assertTrue("a note for the next session outlasts the one it was written in", engine.liftNotes(lift).notes.single().showing)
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

      // The weeks as Plan last read them, before the swap.
      val read = engine.planWeeks().weeks.first { it.current }
      var now = opened.log(0, 0, 50.0)
      assertTrue(live.sync(engine, now, null).complete)
      val (lift, option) = opened.drop(1).firstNotNullOf { ex -> engine.liveSwapOptions(ex.id).firstOrNull()?.let { ex to it } }
      now = EngineSwap.replace(now, lift.id) { EngineSwap.lift(it, option, null) }
      val at = now.indexOfFirst { it.swappedTo == option.exerciseId }
      now = now.log(at, 0, 30.0)
      val swapped = live.sync(engine, now, null)
      assertTrue("$option $swapped", swapped.complete)
      assertEquals(LoggedSet(30.0, 8, 2), engine.liveWorkout()!!.lifts.first { it.exerciseId == option.exerciseId }.sets.first().done)
      // Plan lists the lift swapped in, from the tap on and as the engine has it (Haiden, Dec 30).
      fun lifts(week: iron.shared.PlanWeek) = week.days.first { d -> d.slots.any { it.first == opened[0].id } }.slots.map { it.second }
      assertTrue(option.exerciseId !in lifts(read) && option.exerciseId in lifts(read.withWorkout(now)))
      val fresh = engine.planWeeks().weeks.first { it.current }
      assertEquals(lifts(fresh), lifts(read.withWorkout(now)))
      assertEquals(lifts(fresh), lifts(fresh.withWorkout(now)))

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

  /** The mix of an evening: a lift added, sets logged, then swaps, swaps of swaps and swaps taken back. */
  @Test
  fun swapsAfterTheWorkoutHasChanged() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      val opened = open(engine)
      val live = EngineLive()
      suspend fun inStep(now: List<WorkoutExercise>, why: String) = live.sync(engine, now, null).let { assertTrue("$why: $it", it.complete) }
      suspend fun held() = engine.liveWorkout()!!.lifts.associate { l -> l.exerciseId to l.sets.count { it.done != null } }.filterValues { it > 0 }
      suspend fun options(ex: WorkoutExercise) = engine.liveSwapOptions(ex.slotId)

      val base = engine.catalog().first { it.id == "hammer" }
      val mine = EngineSwap.custom(engine.createCustomLift("My curl", base.id).lift!!, base)
      var now = (opened + mine).log(0, 0, 50.0).log(opened.size, 0, 25.0)
      inStep(now, "a set and an added lift")

      // Every lift the program planned can still be swapped, the main lifts too.
      val none = opened.filter { options(it).isEmpty() }.map { it.name }
      assertEquals("lifts with nothing to swap to", emptyList<String>(), none)

      // Swapped, then swapped again before a set, then logged.
      val at = opened.indices.drop(1).first { options(opened[it]).size >= 3 }
      val (one, two) = options(opened[at]).take(2)
      now = EngineSwap.replace(now, opened[at].id) { EngineSwap.lift(it, one) }
      now = now.log(at, 0, 30.0)
      inStep(now, "the first swap")
      now = now.log(at, 0, 30.0, on = false)
      now = EngineSwap.replace(now, now[at].id) { EngineSwap.lift(it, two) }
      now = now.log(at, 0, 30.0)
      inStep(now, "the second swap")
      assertEquals(1, held()[two.exerciseId]); assertNull(held()[one.exerciseId])

      // Both taken back, one step at a time: the program's own lift is there again and takes its sets.
      assertNull("not once a set of it is done", EngineSwap.back(now, now[at].id))
      now = now.log(at, 0, 30.0, on = false)
      now = EngineSwap.back(now, now[at].id)!!
      assertEquals(one.name, now[at].name)
      now = EngineSwap.back(now, now[at].id)!!
      assertEquals(opened[at], now[at])
      now = now.log(at, 0, 30.0)
      inStep(now, "back to the program's lift")
      assertEquals(1, held()[opened[at].engineLiftId])

      // A lift the lifter added is swapped too: the set done stays its own.
      now = EngineSwap.replace(now, mine.id) { EngineSwap.lift(it, iron.shared.SwapOption("hammer", "Hammer Curl", listOf("dumbbell"))) }
      val curl = now.indexOfFirst { it.addedAs == "hammer" }
      now = now.log(curl, 0, 25.0)
      inStep(now, "an added lift swapped")
      assertEquals(1, held()["hammer"])
      // And back: its other sets join the one done.
      val again = EngineSwap.back(now.log(curl, 0, 25.0, on = false), now[curl].id)!!
      assertEquals(mine.sets.size, again.single { it.id == mine.id }.sets.size)
      inStep(again, "the added lift back")
      assertNull(engine.finishLive())
    }
  }

  /** Three workouts give every lift a weight; then two hard misses bring a lighter next set, which Apply puts in the workout. */
  @Test
  fun missedSetsBringASuggestion() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      engine.registerHostGym(HostGym("home", "Home", gear, 45.0, mapOf(45.0 to 3, 25.0 to 2, 10.0 to 2, 5.0 to 2, 2.5 to 2), null, 5.0, 80.0, 5.0))
      assertNull(engine.workoutReviews())
      assertNull(engine.createProgram(BuilderRequest("Advice", BuilderRequest.Kind.Fixed, BuilderRequest.Goal.Hypertrophy, "full_body", days = 3, minutes = 60, blockWeeks = 4, equipment = gear, nextSetCoaching = false, adaptiveRest = true)))
      assertEquals(WorkoutReviews(nextSet = false, lighter = false, rest = true), engine.workoutReviews())
      assertNull(engine.setWorkoutReviews(nextSet = true))
      assertEquals(WorkoutReviews(nextSet = true, lighter = false, rest = true), engine.workoutReviews())
      // The next workout at the engine's weights, or 50 lb where it has none yet: bodyweight lifts too, which once closed week 2.
      suspend fun exercises(): List<WorkoutExercise> {
        val today = engine.today()
        val preview = checkNotNull(engine.previewWorkout()) { "the engine has no next workout" }
        return PursuitUiState().let { it.copy(enginePlans = mapOf(it.activeProgramId to today.program!!.planId!!)) }.withEngineToday(today).workoutExercises.map { ex ->
          EngineTargets.apply(ex, preview[ex.id]).let { e -> e.copy(sets = e.sets.map { if (it.load > 0) it else it.withLoad(50.0) }) }
        }
      }
      repeat(3) {
        val live = EngineLive()
        var now = exercises()
        now = now.map { ex -> ex.copy(sets = ex.sets.map { s -> s.copy(reps = 10, rir = 2, rirRated = true, isLogged = true) }) }
        val done = live.sync(engine, now, null)
        assertTrue(done.toString(), done.complete)
        assertNull(engine.finishLive())
        // They change mid-week too.
        if (it == 0) assertNull(engine.setWorkoutReviews(lighter = true))
      }
      val live = EngineLive()
      var now = exercises()
      var found: Pair<Int, WorkoutAdvice>? = null
      for (i in now.indices) {
        if (now[i].sets.size < 3) continue
        now = now.mapIndexed { n, ex -> if (n != i) ex else ex.copy(sets = ex.sets.mapIndexed { k, s -> if (k < 2) s.copy(reps = 4, rir = 2, rirRated = true, isLogged = true) else s }) }
        val sync = live.sync(engine, now, null)
        val advice = engine.workoutAdvice(sync.slots.getValue(now[i].id)) ?: continue
        if (advice.nextSet == null) continue
        assertEquals("the suggestion is for the third set", now[i].sets[2].id, sync.rows.entries.first { it.value == advice.nextSet!!.rowId }.key)
        found = i to advice
        break
      }
      val (at, advice) = checkNotNull(found) { "no lift got a suggestion" }
      val next = advice.nextSet!!
      assertTrue(next.toString(), next.toLbs < next.fromLbs && next.toReps > 0 && next.why.isNotEmpty())
      assertNull(engine.useAdvice(true, next.id))
      assertEquals(next.toLbs, live.sync(engine, now, null).starts.getValue(now[at].sets[2].id), 0.01)

      // A set well over its reps with effort to spare brings a harder next one on another lift.
      val harder = now.indices.filter { it > at && now[it].sets.size >= 2 }.firstNotNullOfOrNull { i ->
        now = now.mapIndexed { n, ex -> if (n != i) ex else ex.copy(sets = ex.sets.mapIndexed { k, s -> if (k == 0) s.copy(reps = s.reps + 4, rir = 4, rirRated = true, isLogged = true) else s }) }
        val sync = live.sync(engine, now, null)
        sync.slots[now[i].id]?.let { engine.workoutAdvice(it) }?.nextSet?.takeIf { it.toLbs > it.fromLbs || it.toReps > it.fromReps }
      }
      assertTrue("no lift got a harder next set", harder != null && harder.why.isNotEmpty())
    }
  }
}

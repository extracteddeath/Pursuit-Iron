package iron.shared

import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SharedTodayTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()

  @Test
  fun todayReadsTheProgramTheEngineBuilt() = runBlocking {
    val store = MemoryStore()
    SharedEngine(GraalRuntime(), store, today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val empty = engine.today()
      assertNull(empty.program)
      assertTrue(empty.days.isEmpty())

      val writes = store.writes
      val refused = engine.createPlan(BuilderChoices("Bad", split = "nope", count = 5, minutes = 60, phases = listOf("hypertrophy_accumulation" to 4)))
      assertTrue(refused != "transaction_committed")
      assertEquals("a refused build saves nothing", writes, store.writes)

      val status = engine.createPlan(BuilderChoices(
        name = "Native ULPPL", split = "ulppl", count = 5, minutes = 90, volumeApproach = "high_volume",
        phases = listOf("hypertrophy_accumulation" to 5, "strength_accumulation" to 4),
      ))
      assertEquals("transaction_committed", status)
      assertTrue(store.writes > writes)

      val today = engine.today()
      val program = today.program!!
      assertEquals("ulppl", program.split)
      assertEquals(1, program.week)
      assertTrue("weeks ${program.weeks}", program.weeks >= 9)
      assertEquals(5, today.days.size)
      assertEquals(1, today.days.count { it.next })
      assertEquals(today.days.first { it.next }.sets, program.total)
      assertTrue(today.state, today.state in setOf("start", "rest", "blocked"))
      assertTrue(today.outline.size >= 4)
      assertTrue(today.outline.all { it.name.isNotBlank() && it.dose.contains("×") })
      assertEquals(7, today.strip.size)
      assertTrue(today.days.all { it.preview.isNotEmpty() && (it.minutes ?: 0) in 1..90 })
      println("NATIVE_TODAY ${today.title} | ${today.dose} | week ${program.week}/${program.weeks} | " +
        today.days.joinToString { "${it.title} ${it.sets}s ${it.minutes}m" })

      // A fresh engine on the saved envelope shows the same Today.
      SharedEngine(GraalRuntime(), store, today = "2026-12-14").use { again ->
        again.start(bundle)
        val reopened = again.today()
        assertEquals(today.title, reopened.title)
        assertEquals(today.days, reopened.days)
      }
    }
  }

  @Test
  fun aWorkoutLoggedNativelyIsRecordedByTheEngine() = runBlocking {
    val store = MemoryStore()
    SharedEngine(GraalRuntime(), store, today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertEquals("transaction_committed", engine.createPlan(BuilderChoices("Logged", split = "upper_lower", count = 4, minutes = 60,
        phases = listOf("hypertrophy_accumulation" to 4))))
      val today = engine.today()
      val next = today.days.first { it.next }
      val writes = store.writes
      val nothing = engine.recordWorkout(today.outline.map { LoggedExercise(it.slotId!!, emptyList()) })
      assertEquals(false, nothing.recorded)
      assertEquals("NO_LOGGED_SETS", nothing.reason)
      assertEquals("nothing logged saves nothing", writes, store.writes)

      // Every set Today listed, at 100 lb x 8 with 2 in reserve.
      val logged = today.outline.map { item ->
        val n = Regex("^(\\d+)").find(item.dose)!!.groupValues[1].toInt()
        LoggedExercise(item.slotId!!, List(n) { LoggedSet(100.0, 8, 2) })
      }
      val r = engine.recordWorkout(logged)
      assertTrue("not recorded: ${r.reason}", r.recorded)
      assertEquals(today.program!!.total, r.completed)

      val after = engine.today()
      assertTrue(after.days.first { it.dayId == next.dayId }.done)
      println("NATIVE_RECORD completed ${r.completed} skipped ${r.skipped}; next ${after.title}")
    }
  }

  @Test
  fun previewGivesTodaysSetsWithoutStartingAnything() = runBlocking {
    val store = MemoryStore()
    SharedEngine(GraalRuntime(), store, today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertEquals("transaction_committed", engine.createPlan(BuilderChoices("Preview", split = "upper_lower", count = 4, minutes = 60,
        phases = listOf("hypertrophy_accumulation" to 4))))
      val today = engine.today()
      val writes = store.writes
      val preview = engine.previewWorkout()!!
      assertEquals("a preview saves nothing", writes, store.writes)
      assertEquals(today.outline.map { it.slotId }, preview.keys.toList())
      assertEquals(today.program!!.total, preview.values.sumOf { it.size })
      assertTrue(preview.values.flatten().all { it.reps != null && it.rir != null && it.restSeconds != null && !it.done })
      println("NATIVE_PREVIEW " + preview.entries.joinToString { (k, v) -> "$k ${v.size}x${v.first().reps}@${v.first().rir}" })
    }
  }

  @Test
  fun aRegisteredGymGivesTargetLoadsAndALoadItCantMakeIsLeftOut() = runBlocking {
    val store = MemoryStore()
    SharedEngine(GraalRuntime(), store, today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val gym = HostGym("home", "Home gym", listOf("barbell", "bench", "rack", "dumbbell", "machine", "cable", "pullup_bar"),
        barbellLbs = 45.0, platePairs = mapOf(45.0 to 4, 25.0 to 2, 10.0 to 2, 5.0 to 2, 2.5 to 2), smithLbs = null,
        dumbbellMinLbs = 5.0, dumbbellMaxLbs = 75.0, dumbbellStepLbs = 5.0)
      assertTrue(engine.registerHostGym(gym))
      assertEquals("transaction_committed", engine.createPlan(BuilderChoices("Gym", split = "upper_lower", count = 4, minutes = 60,
        phases = listOf("hypertrophy_accumulation" to 4))))
      suspend fun log(first: Double): RecordResult {
        val p = engine.previewWorkout()!!
        return engine.recordWorkout(p.entries.mapIndexed { i, (slot, sets) ->
          LoggedExercise(slot, sets.map { LoggedSet(if (i == 0) first else 50.0, 10, 2) }) })
      }
      // Day 1's first lift takes dumbbells; this gym has no 51 lb dumbbell.
      val d1 = log(51.0)
      assertTrue(d1.recorded); assertTrue("the 51 lb sets are left out", d1.refused > 0)
      repeat(4) { assertTrue(log(50.0).recorded) }
      val next = engine.previewWorkout()!!
      val loaded = next.values.filter { s -> s.any { it.load != null } }
      assertTrue(next.toString(), loaded.isNotEmpty())
      assertTrue(loaded.toString(), loaded.flatten().all { it.load == 50.0 && it.unit == "lb" })
      println("NATIVE_GYM " + next.entries.joinToString { (k, v) -> "$k ${v.map { it.load }}" })
    }
  }
}

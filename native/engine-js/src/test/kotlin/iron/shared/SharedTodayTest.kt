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
      // Its time, and a shorter version of it; still nothing saved.
      val session = engine.sessionPreview(listOf(30))!!
      assertEquals("reading times saves nothing", writes, store.writes)
      assertEquals(preview.keys.toList() to today.program!!.total, session.lifts.map { it.slotId } to session.sets)
      assertTrue(session.seconds > 30 * 60 && session.lifts.all { it.seconds > 0 && it.restSeconds > 0 })
      val half = session.lengths.single()
      assertEquals("shorter", half.status)
      assertTrue(half.seconds!! <= 30 * 60 && half.sets!! < session.sets)
      val short = engine.previewWorkout(30)!!
      assertEquals(half.keep.filterValues { it > 0 }, short.mapValues { it.value.size })
      val r = engine.recordWorkout(short.map { (slot, sets) -> LoggedExercise(slot, sets.map { LoggedSet(100.0, 8, 2) }) }, 30)
      assertTrue("not recorded: ${r.reason}", r.recorded)
      assertEquals(half.sets, r.completed)
      println("NATIVE_PREVIEW " + preview.entries.joinToString { (k, v) -> "$k ${v.size}x${v.first().reps}@${v.first().rir}" })
    }
  }

  // The gym's loads after history and the refused-set path are covered by
  // native-engine/shared-engine.test.mjs on the same bundle; GraalJS here is
  // too slow for a week of workouts, so this checks the bridge's gym shape.
  @Test
  fun theBridgeRegistersAHostGym() = runBlocking {
    val store = MemoryStore()
    SharedEngine(GraalRuntime(), store, today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val gym = HostGym("home", "Home gym", listOf("barbell", "bench", "rack", "dumbbell", "machine", "cable", "pullup_bar"),
        barbellLbs = 45.0, platePairs = mapOf(45.0 to 4, 25.0 to 2, 10.0 to 2, 5.0 to 2, 2.5 to 2), smithLbs = null,
        dumbbellMinLbs = 5.0, dumbbellMaxLbs = 75.0, dumbbellStepLbs = 5.0,
        stations = listOf(HostStation("cables", "Functional trainer", "cable", 5.0, 200.0, 5.0, listOf("rope", "straight_bar", "lat_bar"))))
      assertTrue(engine.registerHostGym(gym))
      val writes = store.writes
      assertTrue(engine.registerHostGym(gym))
      assertEquals("the same gym twice saves nothing", writes, store.writes)
      assertEquals("transaction_committed", engine.createPlan(BuilderChoices("Gym", split = "upper_lower", count = 4, minutes = 60,
        phases = listOf("hypertrophy_accumulation" to 4))))
      assertEquals(engine.today().outline.map { it.slotId }, engine.previewWorkout()!!.keys.toList())
    }
  }

  @Test
  fun theBridgeSelectsDuplicatesAndUndoesPlans() = runBlocking {
    val store = MemoryStore()
    SharedEngine(GraalRuntime(), store, today = "2026-12-14").use { engine ->
      engine.start(bundle)
      fun choices(name: String, split: String, count: Int) =
        BuilderChoices(name, split = split, count = count, minutes = 60, phases = listOf("hypertrophy_accumulation" to 4))
      assertEquals("transaction_committed", engine.createPlan(choices("A", "upper_lower", 4)))
      val a = engine.today().program!!.planId!!
      assertEquals("transaction_committed", engine.createPlan(choices("B", "full_body", 3)))
      assertTrue(engine.selectPlan(a))
      assertEquals(a, engine.today().program!!.planId)
      // The review the web shows before applying, then exactly that review applied.
      assertTrue(engine.reviewPlanChange(a, "refresh").unchanged)
      // A restart lists what it makes and keeps, as the web's restart review does.
      assertEquals(listOf("New", "This one", "Working sets"), engine.reviewPlanChange(a, "restart").rows.map { it.first })
      val review = engine.reviewPlanChange(a, "duplicate")
      assertTrue(review.toString(), review.refused == null && review.fingerprint != null && review.rows.firstOrNull()?.first == "Working sets")
      assertEquals("PLAN_CHANGED_SINCE_REVIEW", engine.reconstructPlan(a, "duplicate", "stale").reason)
      val again = engine.reviewPlanChange(a, "duplicate")
      val copy = engine.reconstructPlan(a, "duplicate", again.fingerprint)
      assertTrue(copy.toString(), copy.changed && copy.planId != a && copy.operationId != null)
      assertEquals(copy.planId, engine.today().program!!.planId)
      assertEquals(a, engine.undoPlanChange(copy.operationId!!))
      assertEquals(a, engine.today().program!!.planId)
    }
  }

  @Test
  fun aLiftsTipAndProgressionAreTheEngines() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertEquals("transaction_committed", engine.createPlan(BuilderChoices("Tips", split = "upper_lower", count = 4, minutes = 60,
        phases = listOf("hypertrophy_accumulation" to 4))))
      val planId = engine.today().program!!.planId.orEmpty()
      val lifts = engine.previewWorkout()!!
      assertTrue(lifts.toString(), lifts.values.all { it.tip != null && it.tip!!.title.isNotBlank() && it.tip!!.text.isNotBlank() })
      assertNull(engine.progressionOptions("d9:nothing"))
      assertTrue(engine.progressionOptions(lifts.keys.first())!!.schemes.isNotEmpty())
      engine.registerHostGym(HostGym("home", "Home", listOf("barbell", "rack", "bench", "dumbbell"), 45.0, mapOf(45.0 to 4, 25.0 to 1, 10.0 to 1, 5.0 to 1), null, 5.0, 80.0, 5.0))
      assertTrue(engine.recordWorkout(engine.previewWorkout()!!.map { (slot, sets) -> LoggedExercise(slot, sets.map { LoggedSet(it.load ?: 50.0, it.reps ?: 8, 2) }) }).recorded)
      val changed = lifts.keys.any { slot ->
        val to = engine.progressionOptions(slot)!!.ways.find { it.editable && !it.active } ?: return@any false
        if (engine.progressionOptions(slot)!!.needs != null) return@any false
        val r = engine.changeProgression(ProgressionChange(planId, slot, to.title, method = to.id))
        if (r.changed) assertEquals(to.id, engine.progressionOptions(slot)!!.ways.single { it.active }.id)
        r.changed
      }
      assertTrue(changed)
      val none = engine.changeProgression(ProgressionChange(planId, lifts.keys.first(), "cleared"))
      assertEquals(false to "NOTHING_TO_CHANGE", none.changed to none.reason)
    }
  }
}

package iron.shared

import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

// Every lift's records come from the engine's saved workouts, quick ones included.
class SharedLiftRecordsTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()
  private val home = HostGym("home", "Home", listOf("barbell", "rack", "bench", "dumbbell"), 45.0, mapOf(45.0 to 3, 25.0 to 2, 10.0 to 2, 5.0 to 2), null, 5.0, 75.0, 5.0)

  @Test
  fun recordsFromAQuickWorkout() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertEquals(emptyList<LiftRecords>(), engine.liftRecords())
      engine.registerHostGym(home)
      var w = engine.startQuickLive(listOf(QuickLift("barbell_bench", 2, 8, 2))).workout!!
      w = engine.logLive(w.lifts[0].sets[0], LoggedSet(135.0, 8, 2)).workout!!
      w = engine.logLive(w.lifts[0].sets[1], LoggedSet(155.0, 3, 1)).workout!!
      assertEquals(null, engine.finishLive())
      val bench = engine.liftRecords()!!.single { it.exerciseId == "barbell_bench" }
      assertEquals(155.0, bench.heaviest!!.value, 0.01)
      assertTrue(bench.bestE1rm!!.value > 155.0)
      assertEquals(listOf(3 to 155.0, 8 to 135.0), bench.repMaxes.map { it.reps to it.load })
    }
  }
}

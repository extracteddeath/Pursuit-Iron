package iron.shared

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * A bodyweight lift added during a program workout reaches the engine as extra
 * work, as on the web, even though the gym lists no gear for it. Before Dec 26
 * Android kept such sets on the phone only. The logging and history are
 * covered by rewrite-engine/live-add-bodyweight.test.mjs on the same bundle.
 */
class SharedLiveBodyweightTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()

  @Test
  fun pushUpsAreAddedToAProgramWorkout() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertTrue(engine.registerHostGym(HostGym("home", "Home gym", listOf("barbell", "bench", "rack", "dumbbell", "machine", "cable"),
        barbellLbs = 45.0, platePairs = mapOf(45.0 to 4, 25.0 to 2, 10.0 to 2, 5.0 to 2, 2.5 to 2), smithLbs = null,
        dumbbellMinLbs = 5.0, dumbbellMaxLbs = 75.0, dumbbellStepLbs = 5.0,
        stations = listOf(HostStation("cables", "Functional trainer", "cable", 5.0, 200.0, 5.0, listOf("rope", "straight_bar", "lat_bar"))))))
      assertEquals("transaction_committed", engine.createPlan(BuilderChoices("Gym", split = "upper_lower", count = 4, minutes = 60,
        phases = listOf("hypertrophy_accumulation" to 4))))
      val started = engine.startLive(null, emptyMap())
      assertTrue(started.reason.toString(), started.workout != null)
      val added = engine.addLive("pushup", 3, LoggedSet(0.0, 12, 2))
      assertNull(added.reason)
      assertEquals(3, added.workout!!.lifts.single { it.exerciseId == "pushup" }.sets.size)
    }
  }
}

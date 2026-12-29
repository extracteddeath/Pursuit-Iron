package iron.shared

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * A program built on a training max takes it from the main lift's first set.
 * Before Dec 29 such workouts were saved on the phone only and the program
 * never moved on. The rules are covered by rewrite-engine/method-maxes.test.mjs.
 */
class SharedMethodMaxTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()

  @Test
  fun fiveThreeOneStartsWithTheFirstSet() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertTrue(engine.registerHostGym(HostGym("home", "Home gym", listOf("barbell", "bench", "rack", "dumbbell", "machine", "cable"),
        barbellLbs = 45.0, platePairs = mapOf(45.0 to 6, 25.0 to 2, 10.0 to 2, 5.0 to 2, 2.5 to 2), smithLbs = null,
        dumbbellMinLbs = 5.0, dumbbellMaxLbs = 75.0, dumbbellStepLbs = 5.0,
        stations = listOf(HostStation("cables", "Functional trainer", "cable", 5.0, 200.0, 5.0, listOf("rope", "straight_bar", "lat_bar"))))))
      assertEquals("transaction_committed", engine.createPlan(BuilderChoices("Waves", split = "five_three_one", count = 4, minutes = 60,
        phases = listOf("strength_accumulation" to 4))))
      val main = engine.today().outline.first().slotId!!
      assertNull(engine.startLive(null, emptyMap()).workout)
      val started = engine.startLive(null, mapOf(main to LoggedSet(135.0, 5, 2)))
      assertNull(started.reason)
      assertEquals(main, started.workout!!.lifts.first().slotId)
      assertTrue((started.workout!!.lifts.first().sets.first().startLbs ?: 0.0) > 45.0)
    }
  }
}

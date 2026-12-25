package iron.shared

import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

// A quick workout runs in the engine as the web's does: started at its first
// logged set, refused where the gym can't load a set, and finished into history.
class SharedQuickWorkoutTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()
  private val home = HostGym("home", "Home", listOf("barbell", "rack", "bench", "dumbbell"), 45.0, mapOf(45.0 to 3, 25.0 to 2, 10.0 to 2, 5.0 to 2), null, 5.0, 75.0, 5.0)

  @Test
  fun aQuickWorkoutIsLoggedAndSaved() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertEquals("LIFT_NOT_OFFERED", engine.startQuickLive(listOf(QuickLift("barbell_bench", 3, 8, 2))).reason)
      engine.registerHostGym(home)
      val start = engine.startQuickLive(listOf(QuickLift("barbell_bench", 2, 8, 2), QuickLift("db_curl", 1, 12, null)))
      assertNotNull(start.reason, start.workout)
      var w = start.workout!!
      assertEquals(listOf("barbell_bench" to 2, "db_curl" to 1), w.lifts.map { it.exerciseId to it.sets.size })
      w = engine.logLive(w.lifts[0].sets[0], LoggedSet(135.0, 8, 2)).workout!!
      assertEquals(LoggedSet(135.0, 8, 2), w.lifts[0].sets[0].done)
      assertNotNull("dumbbells stop at 75", engine.logLive(w.lifts[1].sets[0], LoggedSet(135.0, 12, null)).reason)
      assertEquals(w.workoutId, engine.liveWorkout()!!.workoutId)
      assertNull(engine.finishLive())
      assertNull(engine.liveWorkout())
    }
  }
}

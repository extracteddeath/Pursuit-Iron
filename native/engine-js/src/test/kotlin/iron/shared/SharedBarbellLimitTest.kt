package iron.shared

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * A barbell lift the lifter adds may pass the day's barbell limit (Haiden,
 * Dec 27): the add is allowed and says so, in the engine's words, as on the
 * web (rewrite-engine/barbell-limit-note.test.mjs on the same bundle).
 */
class SharedBarbellLimitTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()
  private suspend fun SharedEngine.setUp() {
    start(bundle)
    assertTrue(registerHostGym(HostGym("home", "Home gym", listOf("barbell", "bench", "rack", "dumbbell", "machine", "cable"),
      barbellLbs = 45.0, platePairs = mapOf(45.0 to 6, 25.0 to 2, 10.0 to 2, 5.0 to 2, 2.5 to 2), smithLbs = null,
      dumbbellMinLbs = 5.0, dumbbellMaxLbs = 75.0, dumbbellStepLbs = 5.0,
      stations = listOf(HostStation("cables", "Functional trainer", "cable", 5.0, 200.0, 5.0, listOf("rope", "straight_bar", "lat_bar"))))))
    assertEquals("transaction_committed", createPlan(BuilderChoices("Gym", split = "upper_lower", count = 4, minutes = 60, barbellCap = 1,
      phases = listOf("hypertrophy_accumulation" to 4))))
  }

  @Test
  fun aSecondBarbellLiftInTodaysWorkoutIsAddedWithAWarning() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.setUp()
      val started = engine.startLive(null, emptyMap())
      val ids = started.workout!!.lifts.map { it.exerciseId }.filter { it != "barbell_row" && it != "rdl" }
      val withOne = engine.barbellLimitNote(ids + "barbell_row")
      val withTwo = engine.barbellLimitNote(ids + "barbell_row" + "rdl")
      // The day's own barbell lifts count too: one more than the limit warns.
      assertTrue(withTwo != null)
      assertTrue(withTwo!!.matches(Regex("This workout now has \\d+ barbell lifts, above your limit of 1\\.")))
      if (withOne != null) assertTrue(withOne.endsWith("above your limit of 1."))
      val added = engine.addLive("rdl", 3, LoggedSet(135.0, 8, 2))
      assertNull(added.reason)
    }
  }

  @Test
  fun aSecondBarbellLiftOnAProgramDayIsAddedWithAWarning() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.setUp()
      val day = engine.ownLifts()!!.days.first().dayId
      val options = engine.ownLiftOptions(day)
      assertTrue(options.any { it.exerciseId == "rdl" })
      assertNull(engine.addOwnLift(day, "barbell_row", 3))
      val review = engine.reviewOwnLift(day, "rdl", 3)
      assertNull(review.refused)
      assertTrue(review.barbellNote.toString(), review.barbellNote?.matches(Regex("This day will have \\d+ barbell lifts, above your limit of 1\\.")) == true)
      assertTrue(engine.ownLiftOptions(day).single { it.exerciseId == "rdl" }.barbellNote?.contains("above your limit of 1") == true)
      assertNull(engine.addOwnLift(day, "rdl", 3))
    }
  }
}

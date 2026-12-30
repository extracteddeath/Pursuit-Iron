package iron.shared

import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

// A lift's notes and the muscle map through the engine, as the web shows them.
class SharedNotesAndMapTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()

  @Test
  fun notesShowAsLongAsTheyWereAskedTo() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertEquals(listOf("always", "next_session", "injury:any"), engine.liftNotes("db_curl").choices.map { it.id })
      engine.saveLiftNote("db_curl", null, "Seat 4", "always")
      var n = engine.saveLiftNote("db_curl", null, "Go easy", "injury:any")
      assertEquals(listOf("Seat 4" to true, "Go easy" to false), n.notes.map { it.text to it.showing })
      assertTrue(n.injuryNote != null)
      assertNull(engine.reportInjury("elbow", "sore", null, ""))
      n = engine.liftNotes("db_curl")
      assertEquals(2, n.notes.count { it.showing })
      assertNull(n.injuryNote)
      val seat = n.notes.first { it.text == "Seat 4" }
      assertEquals("Seat 5", engine.saveLiftNote("db_curl", seat.id, "Seat 5", "next_session").notes.first { it.id == seat.id }.text)
      assertEquals(listOf("Go easy"), engine.deleteLiftNote("db_curl", seat.id).notes.map { it.text })
      assertEquals("NOTE_TEXT_REQUIRED", runCatching { engine.saveLiftNote("db_curl", null, " ", "always") }.exceptionOrNull()?.let { (it as SharedEngineException).code })
    }
  }

  @Test
  fun theMapHasABodyAndEveryMuscleWithoutAProgram() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val map = engine.muscleMap()
      assertEquals(listOf("Front", "Back"), map.figures.map { it.label })
      assertTrue(map.figures.all { f -> f.outline.isNotEmpty() && f.muscles.all { m -> map.muscles.any { it.key == m.key } } })
      assertTrue(map.muscles.any { it.label == "Lats" } && map.muscles.none { it.label == "Back" })
      assertEquals(23, map.muscles.size)
      assertTrue(listOf("Abs", "Obliques", "Serratus", "Brachialis", "Tibialis").all { n -> map.muscles.any { it.label == n } })
      assertTrue(map.muscles.all { it.planned == null && it.done.level == "none" })
    }
  }
}

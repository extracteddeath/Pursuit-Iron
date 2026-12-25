package iron.shared

import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

// The injury journal through the engine, as the web keeps it.
class SharedInjuriesTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()

  @Test
  fun reportUpdateResolveAndReopen() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertEquals(0, engine.injuries()!!.active.size)
      assertNull(engine.reportInjury("knee", "sore", null, "Squats"))
      var j = engine.injuries()!!
      assertEquals(listOf("knee" to "reduce"), j.active.map { it.region to it.impact })
      val id = j.active[0].injuryId
      assertNull("a second report on the same region updates it", engine.reportInjury("knee", "sharp", null, ""))
      j = engine.injuries()!!
      assertEquals(listOf(id to "skip"), j.active.map { it.injuryId to it.impact })
      assertNotNull(engine.resolveInjury("nope"))
      assertNull(engine.resolveInjury(id))
      j = engine.injuries()!!
      assertEquals(0, j.active.size)
      assertEquals(id, j.resolved.single().injuryId)
      assertTrue(j.resolved.single().resolvedAt!! >= j.resolved.single().reportedAt!!)
      assertNull("reopened by a new report", engine.reportInjury("knee", "twinge", null, "", id))
      assertEquals(listOf(id to "monitor"), engine.injuries()!!.active.map { it.injuryId to it.impact })
      assertEquals("NO_ACTIVE_WORKOUT", engine.protectLift("x").reason)
      assertEquals("NOTHING_TO_UNDO", engine.undoInjuryChange().reason)
    }
  }
}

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
}

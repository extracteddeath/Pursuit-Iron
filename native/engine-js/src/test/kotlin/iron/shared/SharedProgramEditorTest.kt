package iron.shared

import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

// Edit program through the engine: the page, and a swap, a drag, new targets and a pair, each undone.
class SharedProgramEditorTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()

  @Test
  fun thePageAndItsChanges() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      engine.registerHostGym(HostGym("home", "Home", listOf("barbell", "rack", "bench", "dumbbell", "cable", "machine"), 45.0, mapOf(45.0 to 4, 25.0 to 1, 10.0 to 1, 5.0 to 1), null, 5.0, 80.0, 5.0))
      assertNull(engine.programEditor())
      assertEquals("transaction_committed", engine.createPlan(BuilderChoices("Editor", split = "upper_lower", count = 4, minutes = 75, phases = listOf("hypertrophy_accumulation" to 4))))
      val v = engine.programEditor()!!
      assertTrue(v.toString(), v.locked == null && v.week == 1 && v.block.to == 4 && v.days.size == 4)
      assertTrue(v.days.all { d -> d.sets == d.rows.sumOf { it.sets } && d.hits.isNotEmpty() && d.hits.none { it.label == "Back" } })
      assertTrue(v.days.first().equipment!!.groups.size > 1)

      val day = v.days.first { d -> d.rows.count { it.can.move } > 1 }
      val from = day.rows.indexOfFirst { it.can.move }
      val lift = day.rows[from]
      val at = EditorPlace(v.weekId, day.dayId, lift.slotId)
      suspend fun undone(r: EditorChange) {
        assertTrue(r.toString(), r.changed && r.weeks == listOf(1, 2, 3, 4) && r.keptText == null)
        assertNotNull(engine.undoPlanChange(r.operationId!!))
        assertEquals(v.days, engine.programEditor()!!.days)
      }
      val moved = engine.moveProgramLift(at, from + 1)
      assertEquals(lift.slotId, engine.programEditor()!!.days.first { it.dayId == day.dayId }.rows[from + 1].slotId)
      undone(moved)
      val eased = engine.setProgramTargets(at, wholeBlock = true, rir = lift.rir + 1, restSeconds = lift.restSeconds + 15)
      assertEquals("${lift.name} updated · weeks 1–4", eased.notice)
      assertEquals(lift.rir + 1 to lift.restSeconds + 15, engine.programEditor()!!.days.first { it.dayId == day.dayId }.rows[from].let { it.rir to it.restSeconds })
      undone(eased)
      val swap = day.rows.filter { it.can.swap }.firstNotNullOf { r -> EditorPlace(v.weekId, day.dayId, r.slotId).let { p -> engine.programSwapOptions(p).options.firstOrNull()?.let { p to it } } }
      undone(engine.swapProgramLift(swap.first, swap.second.exerciseId))
      // A main lift keeps its place, and the reason is in words.
      assertTrue(engine.moveProgramLift(at.copy(slotId = day.rows.first().slotId), from).why!!.isNotBlank())

      val free = engine.programPairOptions(v.weekId, day.dayId).free
      val pair = free.firstNotNullOf { a -> engine.programPairOptions(v.weekId, day.dayId, a.slotId).with!!.firstOrNull()?.let { a to it } }
      assertTrue(engine.pairProgramLifts(at.copy(slotId = pair.first.slotId), pair.second.slotId, pair.second.ways.first().kind, true).changed)
      val group = engine.programPairOptions(v.weekId, day.dayId).pairs.single()
      assertTrue(engine.unpairProgramLifts(v.weekId, day.dayId, group.groupId, true).changed)
    }
  }
}

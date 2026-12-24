package iron.shared

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** A program written by hand, through the real engine bundle, and the edits to its draft. */
class SharedHandProgramTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()
  private fun lift(id: String, sets: Int = 3) = HandLift(id, sets, listOf(10, 15), 2, 90)

  @Test
  fun aProgramIsWrittenSavedChangedAndDeleted() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val empty = engine.reviewHandProgram(HandDraft())
      assertFalse(empty.ready)
      assertTrue(empty.problems.any { it.text == "Give the program a name." })
      assertTrue(engine.saveHandProgram(HandDraft()) is HandSaved.Refused)

      val bench = engine.handLift("barbell_bench", "strength")!!
      assertEquals(listOf(4, 6), bench.lift.reps)
      assertTrue(bench.methods.any { it == listOf("double", "Double progression") })
      assertNull(engine.handLift("no such lift", "size"))

      val draft = HandDraft(name = "By hand", goal = "both", weeks = 2, deload = true,
        days = listOf(HandDay("Push", listOf(bench.lift, lift("pec-deck"), lift("leg_extension"))), HandDay("Pull", listOf(lift("lat-pulldown")))))
      val review = engine.reviewHandProgram(draft)
      assertTrue(review.problems.toString(), review.ready)
      assertEquals(listOf(false, true, false), review.supersets[0])
      assertEquals(9, review.days[0].sets)
      val first = engine.saveHandProgram(draft) as HandSaved.Saved

      val back = engine.handProgramDraft()!!
      assertEquals(first.planId, back.replaces)
      assertEquals(draft.days, back.days)
      val second = engine.saveHandProgram(back.copy(name = "By hand 2").setLift(1, 0) { it.copy(sets = 5) }) as HandSaved.Saved
      assertTrue(second.archived)
      assertEquals(5, engine.handProgramDraft()!!.days[1].lifts[0].sets)

      assertEquals("This is your only program. Create another one first.", engine.removePlan(second.planId))
      val other = engine.saveHandProgram(draft.copy(name = "Other")) as HandSaved.Saved
      assertNull(engine.removePlan(second.planId))
      assertTrue(engine.undoRemovePlan(second.planId))
      assertTrue(engine.selectPlan(second.planId))
      assertNull(engine.removePlan(other.planId))
      assertFalse(engine.selectPlan(other.planId))
    }
  }

  @Test
  fun editsKeepSupersetsWhole() {
    val d = HandDraft(days = listOf(HandDay("A", listOf(lift("a"), lift("b"), lift("c")))))
    val paired = d.setLift(0, 0) { it.copy(withNext = true) }
    assertEquals(listOf(true, false, false), paired.days[0].lifts.map { it.withNext })
    assertEquals(listOf(5, 5, 3), paired.setLift(0, 1) { it.copy(sets = 5) }.days[0].lifts.map { it.sets })
    assertEquals(listOf(4, 4, 3), paired.setLift(0, 0) { it.copy(sets = 4) }.days[0].lifts.map { it.sets })
    assertTrue(paired.removeLift(0, 1).days[0].lifts.none { it.withNext })
    val moved = paired.moveLift(0, 2, 0).days[0].lifts
    assertEquals(listOf("c", "a", "b"), moved.map { it.exerciseId })
    assertEquals(listOf(false, true, false), moved.map { it.withNext })
    assertTrue(paired.moveLift(0, 2, 1).days[0].lifts.none { it.withNext })
    assertEquals(d, d.moveLift(0, 0, 9))
    assertEquals(listOf("A", "A copy"), d.copyDay(0).days.map { it.label })
    assertEquals(listOf(HandDay("Day 1")), d.removeDay(0).days)
    assertEquals(listOf("Day 2", "A"), d.addDay().moveDay(1, 0).days.map { it.label })
  }
}

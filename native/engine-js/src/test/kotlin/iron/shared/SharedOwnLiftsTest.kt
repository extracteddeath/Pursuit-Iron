package iron.shared

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** A lift the lifter adds to a saved program (neck work), through the real engine bundle. */
class SharedOwnLiftsTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()
  private fun lift(id: String, sets: Int = 3) = HandLift(id, sets, listOf(10, 15), 2, 90)

  @Test
  fun aNeckLiftIsAddedReviewedAndRemoved() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val draft = HandDraft(name = "Two days", goal = "size", weeks = 3, deload = true,
        days = listOf(HandDay("Push", listOf(lift("pec-deck"), lift("leg_extension"))), HandDay("Pull", listOf(lift("lat-pulldown")))))
      assertTrue(engine.saveHandProgram(draft) is HandSaved.Saved)
      val before = engine.ownLifts()!!
      assertTrue(before.editable)
      assertEquals(2, before.days.size)
      val pull = before.days[1].dayId
      assertTrue(engine.ownLiftOptions(pull).any { it.exerciseId == "neck-curl" })
      val review = engine.reviewOwnLift(pull, "neck-curl", 3)
      assertNull(review.refused)
      assertEquals("Weighted Neck Curl", review.name)
      assertTrue(review.weeks.isNotEmpty() && review.weeks.all { (it.afterMinutes ?: 0) > (it.beforeMinutes ?: 0) })
      assertNull(engine.addOwnLift(pull, "neck-curl", 3))
      assertEquals("OWN_LIFT_ALREADY_ADDED", engine.addOwnLift(pull, "neck-curl", 3))
      // A bodyweight lift can be added too.
      assertNull(engine.addOwnLift(pull, "pushup", 2))
      assertNull(engine.removeOwnLift("own:$pull:pushup"))
      val added = engine.ownLifts()!!.days[1].lifts.single()
      assertEquals("own:$pull:neck-curl", added.slotId)
      assertNotNull(added.next)
      assertNull(engine.removeOwnLift(added.slotId))
      assertTrue(engine.ownLifts()!!.days[1].lifts.isEmpty())
      // A lift the lifter made is offered first, marked as theirs, and can be added.
      val made = engine.createCustomLift("Seated shrug", "db-shrug")
      val id = made.lift?.exerciseId ?: error("not made: ${made.reason}")
      val first = engine.ownLiftOptions(pull).first()
      assertEquals(id, first.exerciseId)
      assertTrue(first.mine)
      assertNull(engine.addOwnLift(pull, id, 3))
      assertEquals("Seated shrug", engine.ownLifts()!!.days[1].lifts.single().name)
    }
  }
}

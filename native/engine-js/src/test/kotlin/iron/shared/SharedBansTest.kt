package iron.shared

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Banned lifts and swaps picked while creating a program (Haiden, Dec 27), on
 * the same bundle the web runs (rewrite-engine/lift-bans.test.mjs).
 */
class SharedBansTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()
  private val request = BuilderRequest("Bans", BuilderRequest.Kind.Fixed, BuilderRequest.Goal.Hypertrophy, "upper_lower", 4, 75, blockWeeks = 4)

  @Test
  fun aSwapOnThePreviewIsKeptAndABanLeavesTheLiftOut() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val first = engine.previewProgram(request) as PlanPreview.Ready
      val day = first.weeks.weeks.first().days.first()
      val (slotId, exerciseId) = day.slots.first { (slot, id) -> slot.isNotEmpty() && id != "barbell_bench" && id != "back_squat" }
      val options = engine.creationSwapOptions(request, day.dayId, slotId).options
      assertTrue(options.isNotEmpty())
      val pick = options.first()
      val swapped = engine.previewProgram(request.copy(liftSwaps = listOf(LiftSwap(day.dayId, slotId, pick.exerciseId)))) as PlanPreview.Ready
      assertEquals(listOf(true), swapped.swaps.map { it.kept })
      assertTrue(swapped.weeks.weeks.first().days.first().slots.any { it.second == pick.exerciseId })
      // A ban leaves the lift out of the preview, and the list says so.
      val ban = engine.banLift(exerciseId)
      assertNotNull(ban)
      assertTrue(engine.bannedLifts().any { it.exerciseId == exerciseId })
      val without = engine.previewProgram(request) as PlanPreview.Ready
      assertFalse(without.weeks.weeks.flatMap { w -> w.days.flatMap { d -> d.slots.map { it.second } } }.contains(exerciseId))
      assertTrue(engine.banLift(exerciseId, banned = false)?.banned == false)
      assertTrue(engine.bannedLifts().isEmpty())
    }
  }
}

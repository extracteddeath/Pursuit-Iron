package iron.shared

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * A lift swapped right from Today, the week by muscle in the program editor,
 * the training terms and the automatic copies, on the same bundle the web runs
 * (rewrite-engine/today-swap.test.mjs and its neighbours hold the rules).
 */
class SharedTodaySwapTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()
  private val request = BuilderRequest("Swap", BuilderRequest.Kind.Fixed, BuilderRequest.Goal.Hypertrophy, "upper_lower", 4, 75, blockWeeks = 4)

  @Test
  fun aSwapFromTodayIsForThisWorkoutAndUndoes() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertNull(engine.createProgram(request))
      val before = engine.today()!!.outline
      val lift = before.first { it.swap }
      val choices = engine.swapOptions(lift.slotId!!)
      val pick = choices.options.first()
      assertNotNull("the sheet names its muscle", pick.muscle)
      val r = engine.swapTodayLift(lift.slotId!!, pick.exerciseId)
      assertTrue(r.toString(), r.swapped)
      val row = engine.today()!!.outline.first { it.slotId == lift.slotId }
      assertEquals(pick.exerciseId, row.exerciseId)
      assertEquals(lift.name, row.swapped)
      assertTrue("the program keeps its lift", engine.programEditor()!!.days.flatMap { it.rows }.any { it.exerciseId == lift.exerciseId })
      val back = engine.swapTodayLift(r.undo!!.slotId, r.undo!!.exerciseId)
      assertTrue(back.toString(), back.swapped)
      assertEquals(before.map { it.exerciseId }, engine.today()!!.outline.map { it.exerciseId })
      // For the program too: the same weeks an edit in Edit program changes, and one Undo.
      assertTrue("a later week has the lift", choices.program)
      val all = choices.options.firstNotNullOf { o -> engine.swapTodayLift(lift.slotId!!, o.exerciseId, "program").takeIf { it.swapped }?.let { o to it } }
      assertNull("it is the program's lift now", engine.today()!!.outline.first { it.slotId == lift.slotId }.swapped)
      assertTrue(engine.programEditor()!!.days.flatMap { it.rows }.any { it.slotId == lift.slotId && it.exerciseId == all.first.exerciseId })
      val undo = all.second.undo!!
      assertTrue(engine.swapTodayLift(undo.slotId, undo.exerciseId, undo.scope, undo.operationId).swapped)
      assertEquals(before.map { it.exerciseId }, engine.today()!!.outline.map { it.exerciseId })
    }
  }

  @Test
  fun aMusclesSetsChangeInOneStep() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertNull(engine.createProgram(request))
      assertTrue(engine.startEditorDraft())
      val v = engine.programEditor()!!
      val (muscle, lift) = v.muscles.firstNotNullOf { m -> m.lifts.firstOrNull { l -> l.direct && l.limits != null && l.sets > l.limits!!.first() }?.let { m to it } }
      val seen = engine.previewMuscleSets(muscle, mapOf(lift.key to lift.sets - 1))
      assertEquals(muscle.sets - lift.credit, seen.sets, 0.001)
      val r = engine.setMuscleSets(v.weekId, muscle.label, listOf(lift.copy(sets = lift.sets - 1)))
      assertTrue(r.toString(), r.changed)
      assertEquals(1, engine.editorDraftChanges())
      assertEquals(seen.text, engine.programEditor()!!.muscles.first { it.key == muscle.key }.text)
    }
  }

  @Test
  fun termsAndAutomaticCopiesReadAsOnTheWeb() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val terms = engine.trainingTerms()
      // Every chip in the app names a term that exists.
      for (id in listOf("rir", "rest", "working_set", "weekly_range", "direct_sets", "e1rm", "top_set", "deload")) assertNotNull(id, terms.find(id))
      val day = java.time.LocalDate.parse("2026-12-14")
      val copies = (1L..9L).map { n -> val d = day.minusDays(n).toString(); BackupCopy("day-$d", "day", d, 1_000_000L - n, 5, 1) }
      val plan = engine.autoBackupPlan(copies, day.toString(), at = 2_000_000L, workouts = 6, programs = 1)
      assertTrue(plan.due)
      assertTrue(plan.keep.isNotEmpty() && plan.keep.size < copies.size)
      assertEquals("day-2026-12-13", plan.rows.first().id)
      assertTrue(plan.file, plan.file.isNotEmpty())
    }
  }
}

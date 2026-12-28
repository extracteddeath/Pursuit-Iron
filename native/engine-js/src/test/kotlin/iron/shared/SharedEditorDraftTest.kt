package iron.shared

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * The program editor's draft (Haiden, Dec 28: "While editing, there should be a
 * review before saving"), on the same bundle the web runs
 * (rewrite-engine/editor-draft.test.mjs).
 */
class SharedEditorDraftTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()
  private val request = BuilderRequest("Draft", BuilderRequest.Kind.Fixed, BuilderRequest.Goal.Hypertrophy, "upper_lower", 4, 75, blockWeeks = 4)

  @Test
  fun changesWaitInTheDraftUntilSave() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertNull(engine.createProgram(request))
      val saved = engine.programEditor()!!
      val day = saved.days.first()
      val lift = day.rows.first { !it.mainLift && it.can.swap }
      val at = EditorPlace(saved.weekId, day.dayId, lift.slotId)
      assertNull("no draft open", engine.editorDraftChanges())
      assertTrue(engine.startEditorDraft())
      assertEquals(0, engine.editorDraftChanges())
      val pick = engine.programSwapOptions(at).options.first()
      val r = engine.swapProgramLift(at, pick.exerciseId)
      assertTrue(r.toString(), r.changed)
      assertEquals(1, engine.editorDraftChanges())
      assertTrue("the editor reads the draft", engine.programEditor()!!.days.first().rows.any { it.exerciseId == pick.exerciseId })
      val review = engine.reviewEditorDraft()
      assertNotNull(review)
      assertEquals(listOf("${lift.name} → ${pick.name}"), review!!.changes.map { it.label })
      assertTrue(review.effect.any { w -> w.days.any { d -> pick.name in d.added } })
      // Undo in the draft, then the same change again and Save.
      assertTrue(engine.undoEditorDraft())
      assertEquals(0, engine.editorDraftChanges())
      engine.swapProgramLift(at, pick.exerciseId)
      val s = engine.saveEditorDraft()
      assertTrue(s.toString(), s.changed)
      assertNull("Save closes the draft", engine.editorDraftChanges())
      assertTrue(engine.programEditor()!!.days.first().rows.any { it.exerciseId == pick.exerciseId })
    }
  }
}

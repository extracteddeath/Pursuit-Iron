// Pursuit Iron — EngineCoachTest.kt
//
// Coach on the real engine: a finished block is observed, the next one is
// drafted, and the program changes only when the lifter approves.

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.engine.CoachText
import io.github.extracteddeath.pursuitiron.engine.engineCoach
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import iron.shared.BuilderChoices
import iron.shared.CoachDraft
import iron.shared.GraalRuntime
import iron.shared.LoggedExercise
import iron.shared.LoggedSet
import iron.shared.MemoryStore
import iron.shared.SharedEngine
import iron.shared.answerDraft
import iron.shared.coach
import iron.shared.createPlan
import iron.shared.draftNextBlock
import iron.shared.focusNextBlock
import iron.shared.planWeeks
import iron.shared.previewWorkout
import iron.shared.recordWorkout
import iron.shared.setAutoCoach
import iron.shared.setCoachPermission
import iron.shared.setCoachProposalSize
import iron.shared.undoCoachDecision
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class EngineCoachTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()

  @Test
  fun aFixedProgramCanTurnOnAutoCoach() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertEquals("transaction_committed", engine.createPlan(BuilderChoices(
        name = "Fixed", split = "full_body", count = 2, minutes = 40, phases = listOf("hypertrophy_accumulation" to 4), operation = "create_program",
      )))
      assertFalse(engine.coach()!!.continuous)
      val change = engine.setAutoCoach(true)
      assertEquals(4, change.afterWeek)
      assertTrue(change.converted && engine.coach()!!.auto)
      assertEquals(4, engine.planWeeks().weeks.size)
    }
  }

  @Test
  fun theNextBlockNeedsTheLiftersApproval() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertNull(engine.coach())
      assertEquals("transaction_committed", engine.createPlan(BuilderChoices(
        name = "Coach", split = "full_body", count = 2, minutes = 40, phases = listOf("hypertrophy_accumulation" to 2),
        operation = "create_continuous", preset = "auto_coach", goal = "manual",
      )))
      val start = engine.coach()!!
      assertTrue(start.auto && !start.blockDone)
      assertEquals(4, start.remaining)
      assertNull("no rated set is unknown, not zero", start.observed!!.rirDifference)
      val early = engine.draftNextBlock() as CoachDraft.Unavailable
      assertTrue(CoachText.reason(early.reason)!!.startsWith("This block isn't finished"))
      assertNull(engine.setCoachPermission("split", true))
      assertNotNull(engine.setCoachPermission("nope", true))
      assertEquals(listOf("small", "medium", "large"), start.sizes.map { it.id })
      assertNull(engine.setCoachProposalSize("large"))
      assertEquals("large", engine.coach()!!.size)
      assertNull(engine.setCoachProposalSize(null))
      assertNull(engine.setAutoCoach(false).refused)
      assertFalse(engine.coach()!!.auto)
      assertNull(engine.setAutoCoach(true).refused)

      repeat(4) {
        val logged = engine.previewWorkout()!!.map { (slot, sets) -> LoggedExercise(slot, sets.map { LoggedSet(it.load ?: 100.0, it.reps ?: 8, 2) }) }
        assertTrue(engine.recordWorkout(logged).recorded)
      }
      assertTrue(engine.coach()!!.blockDone)
      val declined = engine.draftNextBlock() as CoachDraft.Ready
      // Drafting around a muscle changes nothing until it is approved.
      val focused = engine.focusNextBlock(io.github.extracteddeath.pursuitiron.engine.EngineBuilder.priorities(mapOf(
        io.github.extracteddeath.pursuitiron.model.MuscleGroupOption.Biceps to io.github.extracteddeath.pursuitiron.model.MuscleFocusState.Focus)))
      assertTrue(focused.toString(), focused is CoachDraft.Ready || CoachText.unavailable(focused as CoachDraft.Unavailable).contains("Too little for"))
      assertEquals(2, engine.planWeeks().weeks.size)
      assertNull(engine.answerDraft(engine.draftNextBlock() as CoachDraft.Ready, false))
      assertEquals(2, engine.planWeeks().weeks.size)
      val draft = engine.draftNextBlock(reopen = engine.coach()!!.declinedId!!) as CoachDraft.Ready
      assertEquals(declined.setsAfter, draft.setsAfter)
      assertNull(engine.answerDraft(draft, true))
      assertEquals(2 + draft.weeks, engine.planWeeks().weeks.size)

      val after = engine.coach()!!
      assertEquals(2, after.block)
      assertFalse(after.blockDone)
      val approved = after.history.first { it.canUndo }
      assertEquals("Next block approved", CoachText.decision(approved))
      assertNull(engine.undoCoachDecision(approved.id))
      assertEquals(2, engine.planWeeks().weeks.size)

      // Shown only for the program linked to this plan.
      val state = PursuitUiState()
      assertNull(state.engineCoach(after))
      assertNotNull(state.copy(enginePlans = mapOf(state.activeProgramId to after.planId)).engineCoach(after))
    }
  }
}

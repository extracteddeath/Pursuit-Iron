// Pursuit Iron — EngineBuilderTest.kt
//
// The builder's choices reach the shared engine (the real bundle, run in
// GraalJS through the same bridge as the app): the templates that need the
// engine's own forms build a program there, Today then draws that
// program for the linked native program, and an unlinked program keeps its
// own Today.

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.engine.EngineBuilder
import io.github.extracteddeath.pursuitiron.engine.withEngineToday
import io.github.extracteddeath.pursuitiron.model.BuilderDraft
import io.github.extracteddeath.pursuitiron.model.ExperienceLevel
import io.github.extracteddeath.pursuitiron.model.ProgramCatalog
import io.github.extracteddeath.pursuitiron.model.ProgramMode
import io.github.extracteddeath.pursuitiron.model.ProgramSplit
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import iron.shared.GraalRuntime
import iron.shared.MemoryStore
import iron.shared.SharedEngine
import iron.shared.createPlan
import iron.shared.today
import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class EngineBuilderTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()

  private fun templateDraft(id: String): BuilderDraft {
    val t = ProgramCatalog.templates.first { it.id == id }
    return BuilderDraft(name = t.name, mode = t.mode, split = t.split, goal = t.goal, constraints = t.constraints, sourceTemplateId = t.id)
  }

  @Test
  fun splitsTheEngineDoesNotHaveStayOnThePreview() {
    assertNull(EngineBuilder.choices(BuilderDraft(split = ProgramSplit.AnteriorPosterior), ExperienceLevel.Intermediate))
    assertNull(EngineBuilder.choices(BuilderDraft(split = ProgramSplit.UpperFocused), ExperienceLevel.Intermediate))
  }

  @Test
  fun templatesWithSpecialFormsBuildInTheEngine() = runBlocking {
    // The templates whose choices need the engine's own forms: Auto Coach
    // (coach preset and goal), PHAT (power/hypertrophy blocks) and the glute
    // split. Every template and preset built on 2026-12-21 (CI run
    // 50775557306); the GraalJS interpreter takes a minute or two per program,
    // so this keeps to the ones with special handling.
    val drafts = listOf("pursuit_cycle", "phat_5d", "glutes_lower_4d").map { "template $it" to templateDraft(it) }
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val results = drafts.map { (label, draft) ->
        val choices = EngineBuilder.choices(draft, ExperienceLevel.Intermediate)
        val status = choices?.let { engine.createPlan(it) } ?: "not_in_engine"
        val today = if (status == "transaction_committed") engine.today() else null
        println("ENGINE_BUILD $label ${draft.split} ${draft.constraints.daysPerWeek}d ${choices?.operation} ${choices?.phases} -> $status" +
          (today?.let { " | ${it.program?.name} ${it.program?.split} week ${it.program?.week}/${it.program?.weeks} | ${it.title} | ${it.dose}" } ?: ""))
        Triple(label, choices, status)
      }
      val refused = results.filter { (_, choices, status) -> choices != null && status != "transaction_committed" }
      assertTrue("refused by the engine: ${refused.map { it.first to it.third }}", refused.isEmpty())
      assertEquals(drafts.size, results.count { it.third == "transaction_committed" })
    }
  }

  @Test
  fun todayDrawsTheEngineProgramOnlyForTheLinkedProgram() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val draft = BuilderDraft(name = "Linked ULPPL", mode = ProgramMode.TrainingCycle, split = ProgramSplit.ULPPL)
      assertEquals("transaction_committed", engine.createPlan(EngineBuilder.choices(draft, ExperienceLevel.Intermediate)!!))
      val today = engine.today()
      val planId = today.program!!.planId!!

      val unlinked = PursuitUiState()
      assertSame(unlinked, unlinked.withEngineToday(today))

      val linked = unlinked.copy(enginePlans = mapOf(unlinked.activeProgramId to planId))
      val shown = linked.withEngineToday(today)
      assertNotSame(linked, shown)
      assertEquals(today.title, shown.workoutTitle)
      assertEquals(today.outline.map { it.name }, shown.workoutExercises.map { it.name })
      assertEquals(today.program!!.total, shown.totalSetsCount)
      assertEquals(today.days.map { it.title }, shown.planDays.map { it.title })
      assertEquals(today.program!!.week, shown.selectedWeek)
      assertEquals("Linked ULPPL", shown.activeProgram.name)
      // The real state keeps its own program; only Today's copy changes.
      assertEquals(unlinked.activeProgramId, linked.activeProgramId)
    }
  }
}

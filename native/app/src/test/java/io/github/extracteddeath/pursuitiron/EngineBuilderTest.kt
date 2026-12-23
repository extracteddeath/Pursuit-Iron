// Pursuit Iron — EngineBuilderTest.kt
//
// The builder's choices reach the shared engine (the real bundle, run in
// GraalJS through the same bridge as the app): the templates that need the
// engine's own forms build a program there, Today then draws that
// program for the linked native program, and an unlinked program keeps its
// own Today.

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.engine.keeping
import io.github.extracteddeath.pursuitiron.engine.forToday
import io.github.extracteddeath.pursuitiron.engine.EngineBuilder
import io.github.extracteddeath.pursuitiron.engine.withEngineToday
import io.github.extracteddeath.pursuitiron.model.BuilderDraft
import io.github.extracteddeath.pursuitiron.model.CyclePhase
import io.github.extracteddeath.pursuitiron.model.ExperienceLevel
import io.github.extracteddeath.pursuitiron.model.MuscleFocusState
import io.github.extracteddeath.pursuitiron.model.MuscleGroupOption
import io.github.extracteddeath.pursuitiron.model.ProgramCatalog
import io.github.extracteddeath.pursuitiron.model.ProgramConstraints
import io.github.extracteddeath.pursuitiron.model.ProgramMode
import io.github.extracteddeath.pursuitiron.model.ProgramSplit
import io.github.extracteddeath.pursuitiron.model.TrainingGoal
import io.github.extracteddeath.pursuitiron.model.TrainingVolume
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

  private fun phasesOf(draft: BuilderDraft) = EngineBuilder.choices(draft, ExperienceLevel.Intermediate)!!.phases

  private fun custom(count: Int, deload: Boolean) = BuilderDraft(
    cyclePresetId = "custom_cycle",
    customPhases = (1..count).map { CyclePhase("c$it", "Hypertrophy", 4, "Volume") },
    constraints = ProgramConstraints(deloadAtEndOfBlock = deload),
  )

  @Test
  fun everyBlockAndDeloadWeekIsKept() {
    val hyp = "hypertrophy_accumulation"
    val waves = BuilderDraft(cyclePresetId = "hypertrophy_spec")
    assertEquals(listOf(hyp to 5, "recovery" to 1, hyp to 5, "recovery" to 1), phasesOf(waves))
    assertEquals(listOf(hyp to 5, hyp to 5), phasesOf(waves.copy(constraints = ProgramConstraints(deloadAtEndOfBlock = false))))
    // The lifter's own deload block isn't doubled.
    val own = custom(2, deload = true).let { d ->
      d.copy(customPhases = listOf(d.customPhases[0], CyclePhase("r", "Deload", 2, "Deload"), d.customPhases[1]))
    }
    assertEquals(listOf(hyp to 4, "recovery" to 2, hyp to 4, "recovery" to 1), phasesOf(own))
    // A fixed program with its deload week is two blocks, so a cycle.
    val fixed = EngineBuilder.choices(BuilderDraft(mode = ProgramMode.CustomProgram), ExperienceLevel.Intermediate)!!
    assertEquals("create_cycle" to 2, fixed.operation to fixed.phases.size)
  }

  @Test
  fun moreBlocksThanTheEngineTakesAreRefusedNotCut() {
    assertEquals(8, phasesOf(custom(8, deload = false)).size)
    assertNull(EngineBuilder.refusal(custom(4, deload = true)))
    for (draft in listOf(custom(9, deload = false), custom(5, deload = true))) {
      assertNull(EngineBuilder.choices(draft, ExperienceLevel.Intermediate))
      assertTrue(EngineBuilder.refusal(draft)!!.contains("up to 8 blocks"))
    }
  }

  @Test
  fun musclePrioritiesReachTheEngine() = runBlocking {
    val focus = mapOf(
      MuscleGroupOption.Shoulders to MuscleFocusState.Focus,
      MuscleGroupOption.Traps to MuscleFocusState.Focus,
      MuscleGroupOption.Forearms to MuscleFocusState.Focus,
      MuscleGroupOption.Quads to MuscleFocusState.Reduce,
      MuscleGroupOption.Back to MuscleFocusState.Normal,
    )
    val draft = BuilderDraft(mode = ProgramMode.CustomProgram, constraints = ProgramConstraints(muscleFocus = focus, deloadAtEndOfBlock = false))
    val choices = EngineBuilder.choices(draft, ExperienceLevel.Intermediate)!!
    assertEquals(mapOf("side_delts" to "high", "rear_delts" to "high", "traps" to "high", "forearms" to "high", "quads" to "maintenance"), choices.musclePriorities)
    // The engine accepts them and keeps them as sent.
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val answer = engine.call("normalizeBuilderChoices", choices.toJson()).result.toString()
      assertTrue(answer.take(300), answer.contains("builder_ready"))
      choices.musclePriorities.forEach { (muscle, level) -> assertTrue("$muscle in ${answer.take(2000)}", answer.contains("\"$muscle\":\"$level\"")) }
    }
  }

  @Test
  fun aSavedProgramGivesTheEngineTheSameChoicesAgain() {
    // What setup made and never sent: rebuilt from the program alone.
    val drafts = ProgramCatalog.templates.map { templateDraft(it.id) } + BuilderDraft(cyclePresetId = "hypertrophy_spec") +
      BuilderDraft(mode = ProgramMode.CustomProgram) + custom(3, deload = true)
    for (draft in drafts) {
      val again = ProgramCatalog.draftOf(ProgramCatalog.generateProgram(draft, "p"))
      assertEquals(draft.name, EngineBuilder.choices(draft, ExperienceLevel.Intermediate)?.phases, EngineBuilder.choices(again, ExperienceLevel.Intermediate)?.phases)
    }
  }

  @Test
  fun todayShowsAProgramTheEngineHasNotBuiltAndAWorkoutUnderWay() {
    val program = ProgramCatalog.generateProgram(BuilderDraft(), "p")
    val made = PursuitUiState(savedPrograms = listOf(program), activeProgramId = "p")
    assertTrue(made.workoutExercises.isEmpty())
    val shown = made.forToday(null)
    assertTrue(shown.workoutExercises.isNotEmpty() && shown.totalSetsCount > 0)
    val first = shown.workoutExercises.first()
    // What a shorter workout leaves of a lift.
    val lift = first.copy(setSummary = "3 × 8–12", sets = List(3) { first.sets[0] })
    assertEquals(listOf(2, "2 × 8–12", null), listOf(lift.keeping(2)?.sets?.size, lift.keeping(2)?.setSummary, lift.keeping(0)))
    val started = made.copy(workoutTitle = "Under way", workoutExercises = listOf(first.copy(sets = first.sets.mapIndexed { i, s -> s.copy(isLogged = i == 0) })))
    val under = started.forToday(null)
    assertEquals(listOf("Under way", 1, 1), listOf(under.workoutTitle, under.workoutExercises.size, under.loggedSetsCount))
  }

  @Test
  fun volumeAndGoalReachTheEngine() {
    fun of(volume: TrainingVolume) = EngineBuilder.choices(BuilderDraft(constraints = ProgramConstraints(volumeStyle = volume)), ExperienceLevel.Intermediate)!!.volumeApproach
    assertEquals(listOf("balanced", "minimalist", "high_volume"), TrainingVolume.entries.map(::of))
    fun lifts(goal: TrainingGoal) = EngineBuilder.choices(BuilderDraft(goal = goal), ExperienceLevel.Intermediate)!!.mainLifts
    assertEquals(listOf("strength", null, "powerbuilding", null), TrainingGoal.entries.map(::lifts))
  }

  @Test
  fun autoCoachRunsThreeBlocksOnlyWhenPicked() = runBlocking {
    val draft = BuilderDraft(mode = ProgramMode.AutoCoach, goal = TrainingGoal.Strength)
    val one = EngineBuilder.choices(draft, ExperienceLevel.Intermediate)!!
    assertEquals("manual" to 1, one.goal to one.phases.size)
    // A goal without blocks, and PHAT, ignore the choice.
    for (other in listOf(draft.copy(goal = TrainingGoal.Hypertrophy), draft.copy(split = ProgramSplit.PHAT))) {
      assertEquals(1, EngineBuilder.choices(other.copy(coachThreeBlocks = true), ExperienceLevel.Intermediate)!!.phases.size)
    }
    val three = EngineBuilder.choices(draft.copy(coachThreeBlocks = true), ExperienceLevel.Intermediate)!!
    assertEquals("strength", three.goal)
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertEquals("transaction_committed", engine.createPlan(three))
      assertEquals(10, engine.today().program!!.weeks)
    }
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
      // A rest day is about the day: the workout keeps its own name.
      val rest = linked.withEngineToday(today.copy(state = "rest", title = "Recover"))
      assertEquals(today.days.first { it.next }.title to true, rest.workoutTitle to rest.isRestDayPreview)
      // The real state keeps its own program; only Today's copy changes.
      assertEquals(unlinked.activeProgramId, linked.activeProgramId)
    }
  }
}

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
import io.github.extracteddeath.pursuitiron.model.AdvancedOptions
import io.github.extracteddeath.pursuitiron.model.BuilderDraft
import io.github.extracteddeath.pursuitiron.model.CyclePhase
import io.github.extracteddeath.pursuitiron.model.ExperienceLevel
import io.github.extracteddeath.pursuitiron.model.MainLiftChoice
import io.github.extracteddeath.pursuitiron.model.MuscleFocusState
import io.github.extracteddeath.pursuitiron.model.MuscleGroupOption
import io.github.extracteddeath.pursuitiron.model.ProgramCatalog
import io.github.extracteddeath.pursuitiron.model.ProgramConstraints
import io.github.extracteddeath.pursuitiron.model.ProgramMode
import io.github.extracteddeath.pursuitiron.model.ProgramSplit
import io.github.extracteddeath.pursuitiron.model.TrainingGoal
import io.github.extracteddeath.pursuitiron.model.TrainingVolume
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import iron.shared.BuilderLift
import iron.shared.GraalRuntime
import iron.shared.MemoryStore
import iron.shared.SharedEngine
import iron.shared.BuilderRequest
import iron.shared.createProgram
import iron.shared.PlanPreview
import iron.shared.liftChoices
import iron.shared.previewProgram
import iron.shared.cycleReview
import iron.shared.CycleReviewResult
import iron.shared.splitChoices
import iron.shared.today
import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.JsonPrimitive

class EngineBuilderTest {
  @Test
  fun selectionIsStableAcrossDraftEditsAndAbsentFromLegacyRequests() {
    val draft = BuilderDraft(selectionSeed = 9381)
    fun request(d: BuilderDraft) = EngineBuilder.request(d, ExperienceLevel.Intermediate)!!
    assertEquals(9381, request(draft.copy(name = "Edited")).selectionSeed)
    fun state(d: BuilderDraft) = request(d).toJson().getValue("state").jsonObject
    assertEquals(JsonPrimitive(9381), state(draft)["selectionSeed"])
    assertEquals(JsonPrimitive(9381), state(draft.onDays(setOf(1, 2, 4, 5, 6)))["selectionSeed"])
    assertNull(state(BuilderDraft())["selectionSeed"])
  }

  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()

  private fun templateDraft(id: String): BuilderDraft = ProgramCatalog.templates.first { it.id == id }.draft()

  @Test
  fun splitsTheEngineDoesNotHaveStayOnThePreview() {
    assertNull(EngineBuilder.request(BuilderDraft(split = ProgramSplit.AnteriorPosterior), ExperienceLevel.Intermediate))
    assertNull(EngineBuilder.request(BuilderDraft(split = ProgramSplit.UpperFocused), ExperienceLevel.Intermediate))
  }

  /** Every template is a program the engine builds, with the days, goal and length its card promises. */
  @Test
  fun everyTemplateBuildsWhatItSays() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      for (t in ProgramCatalog.templates) {
        val request = EngineBuilder.request(t.draft(), ExperienceLevel.Intermediate)
        assertNull("${t.name}: ${EngineBuilder.refusal(t.draft())}", EngineBuilder.refusal(t.draft()))
        val made = engine.previewProgram(request!!)
        assertTrue("${t.name}: $made", made is PlanPreview.Ready)
        val weeks = (made as PlanPreview.Ready).weeks.weeks
        assertEquals(t.name, t.constraints.daysPerWeek, weeks.first().days.size)
        val limit = t.constraints.sessionBounds.maxMinutes
        assertTrue("${t.name}: ${weeks.first().days.map { it.minutes }}", weeks.first().days.all { (it.minutes ?: 0) <= limit })
        // A template for size never turns into a strength and peak cycle.
        val phases = weeks.map { it.phase }.distinct()
        println("TEMPLATE ${t.name}: ${weeks.size} weeks $phases · ${t.facts}")
        if (t.goal == TrainingGoal.Hypertrophy) assertTrue("${t.name}: $phases", phases.none { it.contains("Strength", true) || it.contains("Peak", true) })
        if (t.mode == ProgramMode.TrainingCycle && !t.split.method) assertTrue(t.name, weeks.size == t.draft().activePhases.sumOf { it.weeks + 1 })
      }
    }
  }

  /** The builder's split list is the engine's: the same splits, names and days. */
  /** The builder's review is the shared engine's cycle review: every week, sets by muscle with the lifts behind them. */
  @Test
  fun theReviewShowsWhatTheCycleCreates() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val request = EngineBuilder.request(templateDraft(ProgramCatalog.templates.first().id), ExperienceLevel.Intermediate)!!
      val first = engine.cycleReview(request) as CycleReviewResult.Ready
      val weeks = (engine.previewProgram(request) as PlanPreview.Ready).weeks.weeks
      assertEquals(weeks.size, first.review.weeks.size)
      assertEquals(weeks.map { it.planned }, first.review.weeks.map { it.total })
      assertEquals(0, first.review.selected)
      assertTrue(first.review.muscles.any { it.key == "lats" } && first.review.muscles.none { it.key == "back" })
      assertTrue(first.review.muscles.filter { it.sets > 0 }.all { m -> m.lifts.isNotEmpty() })
      assertEquals(weeks.first().days.size, first.review.days.size)
      val second = engine.cycleReview(request, week = 1) as CycleReviewResult.Ready
      assertEquals(1, second.review.selected)
      // Every muscle on its own row, trained or not (Haiden, Dec 30).
      val every = listOf("lats", "upper_back", "lower_back", "front_delts", "side_delts", "rear_delts", "brachialis", "abs", "obliques", "serratus", "tibialis")
      assertEquals(emptyList<String>(), every - second.review.muscles.map { it.key }.toSet())
      assertTrue(second.review.muscles.none { it.key == "shoulders" || it.key == "core" })
    }
  }

  @Test
  fun everyEngineSplitIsOffered() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      for (days in 2..6) {
        val draft = BuilderDraft().onDays(ProgramCatalog.defaultWeekdaysFor(days))
        val splits = engine.splitChoices(EngineBuilder.guide(draft, ExperienceLevel.Intermediate))
        assertEquals("$days days", ProgramSplit.forDays(days).map { Triple(it.engineId, it.label, it.method) }.toSet(), splits.map { Triple(it.id, it.name, it.method) }.toSet())
        assertTrue(splits.first().recommended)
        assertEquals("$days days a week", days, splits.first().days.size)
      }
    }
  }

  @Test
  fun aSplitGivesWayWhenItDoesNotRunOnTheDaysPicked() {
    val picked = BuilderDraft(split = ProgramSplit.UpperLower, splitPicked = true).onDays(setOf(1, 2, 4, 5))
    assertEquals(ProgramSplit.UpperLower to true, picked.split to picked.splitPicked)
    val five = BuilderDraft(split = ProgramSplit.ULPPL, splitPicked = true).onDays(setOf(1, 3, 5))
    assertEquals(Triple(ProgramSplit.FullBody, false, 3), Triple(five.split, five.splitPicked, five.constraints.daysPerWeek))
    // Every split keeps its training days on the record the engine builds from.
    for (split in ProgramSplit.entries) for (days in split.days) {
      val program = ProgramCatalog.record(BuilderDraft(split = split).onDays(ProgramCatalog.defaultWeekdaysFor(days)).copy(split = split), "p")
      assertEquals(split.label, days, program.constraints.trainingWeekdays.size)
    }
  }

  /** Main lifts picked here are the program's, on the days the step showed, and a frequency that can't fit is said before the last step. */
  @Test
  fun mainLiftsReachTheEngine() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val draft = BuilderDraft(mode = ProgramMode.CustomProgram, constraints = ProgramConstraints(deloadAtEndOfBlock = false))
      fun request(d: BuilderDraft) = EngineBuilder.request(d, ExperienceLevel.Intermediate)!!
      fun with(lifts: Map<String, BuilderLift>) = draft.copy(constraints = draft.constraints.copy(mainLifts = lifts.mapValues { (_, x) -> MainLiftChoice(x.on, x.importance, x.perWeek, x.variant, x.first) }))
      val before = engine.liftChoices(request(draft))
      assertEquals("Bench press 2× · Squat 1× · Deadlift 1×", before.summary)
      assertEquals(null, before.refused)
      val own = with(before.chosen + mapOf("deadlift" to BuilderLift(), "ohp" to BuilderLift(on = true, importance = "priority")))
      val after = engine.liftChoices(request(own))
      assertEquals("Bench press 2× · Squat 1× · Overhead press 1×", after.summary)
      val week = (engine.previewProgram(request(own)) as PlanPreview.Ready).weeks.weeks.first()
      after.days.forEachIndexed { i, (day, lifts) ->
        val names = week.days[i].preview.map { it.first }
        if ("Overhead press" in lifts) assertTrue("$day: $lifts in $names", "Barbell Overhead Press" in names)
      }
      val often = engine.liftChoices(request(with(before.chosen + ("squat" to BuilderLift(on = true, perWeek = 3)))))
      assertTrue(often.refused!!.text, often.refused!!.text.contains("only 2 fitting days"))
      // The first bench of the week incline, the other one flat.
      val inclineFirst = with(before.chosen + ("bench" to before.chosen.getValue("bench").copy(first = 1)))
      val said = engine.liftChoices(request(inclineFirst))
      assertEquals("Bench press 2× (incline, flat) · Squat 1× · Deadlift 1×", said.summary)
      assertEquals(listOf("first", "variant"), said.lifts.first().versions.map { it.first })
      val benches = (engine.previewProgram(request(inclineFirst)) as PlanPreview.Ready).weeks.weeks.first().days.flatMap { d -> d.preview.map { it.first } }.filter { it.endsWith("Barbell Press") || it == "Barbell Bench Press" }
      assertEquals(listOf("Incline Barbell Press", "Barbell Bench Press"), benches)
      // A saved program keeps them.
      assertEquals(own.constraints.mainLifts, ProgramCatalog.draftOf(ProgramCatalog.record(own, "p")).constraints.mainLifts)
    }
  }

  /** The blocks as the engine runs them, deload weeks included. */
  private fun phasesOf(draft: BuilderDraft) = EngineBuilder.request(draft, ExperienceLevel.Intermediate)!!.blocks!!
    .flatMap { listOfNotNull(it.phase to it.weeks, if (it.deload) "recovery" to 1 else null) }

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
    val fixed = EngineBuilder.request(BuilderDraft(mode = ProgramMode.CustomProgram), ExperienceLevel.Intermediate)!!
    assertEquals(BuilderRequest.Kind.Cycle to 1, fixed.kind to fixed.blocks!!.size)
    assertTrue(fixed.blocks!!.single().deload)
    val plain = EngineBuilder.request(BuilderDraft(mode = ProgramMode.CustomProgram, constraints = ProgramConstraints(deloadAtEndOfBlock = false)), ExperienceLevel.Intermediate)!!
    assertEquals(BuilderRequest.Kind.Fixed to null, plain.kind to plain.blocks)
  }

  @Test
  fun moreBlocksThanTheEngineTakesAreRefusedNotCut() {
    assertEquals(8, phasesOf(custom(8, deload = false)).size)
    assertNull(EngineBuilder.refusal(custom(4, deload = true)))
    for (draft in listOf(custom(9, deload = false), custom(5, deload = true))) {
      assertNull(EngineBuilder.request(draft, ExperienceLevel.Intermediate))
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
      // An older program's Core choice is Abs now; Obliques is a choice of its own.
      MuscleGroupOption.Core to MuscleFocusState.Focus,
      MuscleGroupOption.Obliques to MuscleFocusState.Focus,
    )
    val draft = BuilderDraft(mode = ProgramMode.CustomProgram, constraints = ProgramConstraints(muscleFocus = focus, deloadAtEndOfBlock = false))
    val choices = EngineBuilder.request(draft, ExperienceLevel.Intermediate)!!
    assertEquals(mapOf("side_delts" to true, "rear_delts" to true, "traps" to true, "forearms" to true, "quads" to false, "abs" to true, "obliques" to true), choices.muscles)
    // The engine accepts them and keeps them as sent.
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val answer = engine.call("builderRequest", choices.toJson()).result.toString()
      assertTrue(answer.take(300), answer.contains("builder_request_ready"))
      choices.muscles.forEach { (muscle, more) -> assertTrue("$muscle in ${answer.take(2000)}", answer.contains("\"$muscle\":\"${if (more) "high" else "maintenance"}\"")) }
    }
  }

  @Test
  fun aSavedProgramGivesTheEngineTheSameChoicesAgain() {
    // What setup made and never sent: rebuilt from the program alone.
    val drafts = ProgramCatalog.templates.map { templateDraft(it.id) } + BuilderDraft(cyclePresetId = "hypertrophy_spec") +
      BuilderDraft(mode = ProgramMode.CustomProgram) + custom(3, deload = true)
    for (draft in drafts) {
      val again = ProgramCatalog.draftOf(ProgramCatalog.record(draft, "p"))
      fun of(d: BuilderDraft) = EngineBuilder.request(d, ExperienceLevel.Intermediate)?.let { listOf(it.kind, it.goal, it.split, it.blocks, it.threeBlocks) }
      assertEquals(draft.name, of(draft), of(again))
    }
  }

  @Test
  fun aProgramTheEngineHasNotBuiltShowsNoWorkoutOfThePhonesOwn() {
    val program = ProgramCatalog.record(BuilderDraft(), "p")
    val made = PursuitUiState(savedPrograms = listOf(program), activeProgramId = "p")
    assertTrue(program.dayDrafts.isEmpty() && program.planDays.isEmpty())
    val shown = made.forToday(null)
    assertEquals(listOf(program.name, 0), listOf(shown.workoutTitle, shown.workoutExercises.size))
    val first = SampleWorkout.exercises.first()
    // What a shorter workout leaves of a lift.
    val lift = first.copy(setSummary = "3 × 8–12", sets = List(3) { first.sets[0] })
    assertEquals(listOf(2, "2 × 8–12", null), listOf(lift.keeping(2)?.sets?.size, lift.keeping(2)?.setSummary, lift.keeping(0)))
    val started = made.copy(workoutTitle = "Under way", workoutExercises = listOf(first.copy(sets = first.sets.mapIndexed { i, s -> s.copy(isLogged = i == 0) })))
    val under = started.forToday(null)
    assertEquals(listOf("Under way", 1, 1), listOf(under.workoutTitle, under.workoutExercises.size, under.loggedSetsCount))
  }

  @Test
  fun volumeAndGoalReachTheEngine() {
    fun of(volume: TrainingVolume) = EngineBuilder.request(BuilderDraft(constraints = ProgramConstraints(volumeStyle = volume)), ExperienceLevel.Intermediate)!!.volumeApproach
    assertEquals(listOf("balanced", "minimalist", "high_volume"), TrainingVolume.entries.map(::of))
    fun lifts(goal: TrainingGoal) = EngineBuilder.request(BuilderDraft(goal = goal), ExperienceLevel.Intermediate)!!.goal.ordinal
    assertEquals("the web builder's goal numbers", listOf(1, 0, 2, 0), TrainingGoal.entries.map(::lifts))
  }

  @Test
  fun autoCoachRunsThreeBlocksOnlyWhenPicked() = runBlocking {
    val draft = BuilderDraft(mode = ProgramMode.AutoCoach, goal = TrainingGoal.Strength)
    val one = EngineBuilder.request(draft, ExperienceLevel.Intermediate)!!
    assertEquals(BuilderRequest.Kind.AutoCoach to false, one.kind to one.threeBlocks)
    // A goal without blocks, and PHAT, ignore the choice.
    for (other in listOf(draft.copy(goal = TrainingGoal.Hypertrophy), draft.copy(split = ProgramSplit.PHAT))) {
      assertEquals(false, EngineBuilder.request(other.copy(coachThreeBlocks = true), ExperienceLevel.Intermediate)!!.threeBlocks)
    }
    val three = EngineBuilder.request(draft.copy(coachThreeBlocks = true), ExperienceLevel.Intermediate)!!
    assertTrue(three.threeBlocks)
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertNull(engine.createProgram(three))
      assertEquals(10, engine.today().program!!.weeks)
    }
  }

  /** Every advanced option changes the engine's request, and the ones that don't fit the program are left out. */
  @Test
  fun advancedOptionsReachTheEngine() = runBlocking {
    val every = AdvancedOptions(balanceSessions = false, forearmsOnLower = false, tricepsOnLower = false, straightSets = true, warmups = false,
      flatRamp = true, maxAccessorySets = 3, sessionCaps = mapOf("chest" to 6), minimumSets = mapOf("biceps" to 6))
    fun fixed(goal: TrainingGoal, deload: Boolean = false, options: AdvancedOptions = every) = BuilderDraft(
      mode = ProgramMode.CustomProgram, split = ProgramSplit.FullBody, goal = goal,
      constraints = ProgramConstraints(daysPerWeek = 3, blockWeeks = 3, deloadAtEndOfBlock = deload, advanced = options))
    fun request(d: BuilderDraft) = EngineBuilder.request(d, ExperienceLevel.Intermediate)!!
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      suspend fun choices(d: BuilderDraft) = engine.call("builderRequest", request(d).toJson()).toString()
      val sent = choices(fixed(TrainingGoal.Hypertrophy))
      for (x in listOf("\"spreadSessions\":false", "\"forearmsOnLower\":false", "\"allowTricepsOnLower\":false", "\"strengthStyle\":\"straight_curve\"", "\"includeWarmups\":false",
        "\"weeklyVolumeRamp\":\"flat\"", "\"maximumAccessorySets\":3", "\"directSessionCaps\":{\"chest\":6}", "\"directMinimumSets\":{\"biceps\":6}"))
        assertTrue("$x in ${sent.take(2500)}", sent.contains(x))
      // Another goal, or a deload week: the program still builds, without the options that don't fit it.
      for (d in listOf(fixed(TrainingGoal.Strength), fixed(TrainingGoal.Hypertrophy, deload = true))) {
        val o = request(d).options
        assertEquals(listOf(false, null, emptyMap<String, Int>()), listOf(o.flatRamp, o.maxAccessorySets, o.sessionCaps))
        val answer = engine.previewProgram(request(d))
        assertTrue(answer.toString(), answer is PlanPreview.Ready)
      }
      // The same sets every week, in the program itself.
      val flat = engine.previewProgram(request(fixed(TrainingGoal.Hypertrophy, options = AdvancedOptions(flatRamp = true))))
      assertTrue(flat.toString(), flat is PlanPreview.Ready)
      assertEquals(1, (flat as PlanPreview.Ready).weeks.weeks.map { it.planned }.toSet().size)
    }
  }

  /** A gym without a barbell, or a cap of none, still gets a program: the goal's default lifts step aside. */
  @Test
  fun aDefaultLiftNeverBlocksTheProgram() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val base = EngineBuilder.request(BuilderDraft(mode = ProgramMode.CustomProgram, split = ProgramSplit.FullBody, constraints = ProgramConstraints(daysPerWeek = 3, blockWeeks = 2)), ExperienceLevel.Intermediate)!!
      for (r in listOf(base.copy(equipment = listOf("dumbbell", "bench")), base.copy(barbellCap = 0))) {
        val answer = engine.previewProgram(r)
        assertTrue(answer.toString(), answer is PlanPreview.Ready)
      }
      val refused = engine.previewProgram(base.copy(equipment = emptyList(), allowBodyweight = false))
      assertTrue(refused.toString(), (refused as PlanPreview.Refused).message.length > 10)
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
        val choices = EngineBuilder.request(draft, ExperienceLevel.Intermediate)
        val status = if (choices == null) "not_in_engine" else engine.createProgram(choices)?.message ?: "transaction_committed"
        val today = if (status == "transaction_committed") engine.today() else null
        println("ENGINE_BUILD $label ${draft.split} ${draft.constraints.daysPerWeek}d ${choices?.kind} ${choices?.blocks} -> $status" +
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
      assertNull(engine.createProgram(EngineBuilder.request(draft, ExperienceLevel.Intermediate)!!))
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

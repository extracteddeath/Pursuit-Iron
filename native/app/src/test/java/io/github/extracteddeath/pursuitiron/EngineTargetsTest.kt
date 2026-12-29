// Pursuit Iron — EngineTargetsTest.kt
//
// The engine's targets land on the logger's sets: reps, reps in reserve and
// rest always, the load only where the engine sets one (kg shown in lb).

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import io.github.extracteddeath.pursuitiron.model.ExerciseCatalog
import io.github.extracteddeath.pursuitiron.model.WarmupTarget
import io.github.extracteddeath.pursuitiron.model.needsWeight
import io.github.extracteddeath.pursuitiron.model.prescription
import iron.shared.PlannedWarmup
import iron.shared.PlannedLift
import iron.shared.CatalogLift
import io.github.extracteddeath.pursuitiron.engine.EngineTargets
import iron.shared.PlannedSet
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Test

class EngineTargetsTest {
  private val exercise = SampleWorkout.exercises.first()

  @Test
  fun noPreviewKeepsTheSets() {
    assertSame(exercise, EngineTargets.apply(exercise, null))
    assertSame(exercise, EngineTargets.apply(exercise, emptyList()))
  }

  @Test
  fun engineTargetsReplaceTheSets() {
    val shown = EngineTargets.apply(exercise, listOf(
      PlannedSet(null, "lb", 8, 2, 150, done = false),
      PlannedSet(100.0, "kg", 6, 1, 150, done = true),
    ))
    assertEquals(2, shown.sets.size)
    assertEquals(listOf(8, 6), shown.sets.map { it.reps })
    assertEquals(listOf(2, 1), shown.sets.map { it.rir })
    assertEquals(listOf(0, 220), shown.sets.map { it.weightLbs })
    assertEquals(listOf(false, true), shown.sets.map { it.isLogged })
    assertEquals(150, shown.defaultRestSeconds)
    assertEquals("no weight yet: the lift's own range", "6–8 reps · 2 RIR", shown.sets[0].targetLabel)
    assertEquals("220.5 lb · 6 reps · 1 RIR", shown.sets[1].targetLabel)
  }

  @Test
  fun loadsStayExact() {
    val shown = EngineTargets.apply(exercise, listOf(PlannedSet(12.5, "lb", 8, 2, 150, false), PlannedSet(7.5, "kg", 8, 2, 150, false)), 2.5)
    assertEquals(listOf("12.5", "16.5"), shown.sets.map { it.loadText })
    assertEquals("12.5 lb · 8 reps · 2 RIR", shown.sets[0].targetLabel)
    assertEquals(2.5, shown.sets[0].loadStepLbs, 0.0)
    val sent = EngineTargets.logged(listOf(shown.copy(sets = shown.sets.map { it.copy(isLogged = true) }))).exercises.single().sets.map { it.loadLbs }
    assertEquals(12.5, sent[0], 0.0)
    assertEquals("an untouched 7.5 kg goes back as 7.5 kg", 7.5, sent[1] / 2.20462262185, 1e-9)
    // A step up lands on the next dumbbell; a load set elsewhere replaces the exact one.
    assertEquals("15", shown.sets[0].withLoad(shown.sets[0].load + 2.5).loadText)
    assertEquals(20.0, shown.sets[0].copy(weightLbs = 20).load, 0.0)
  }

  @Test
  fun onlyRatedEffortIsSent() {
    val plan = EngineTargets.apply(exercise, List(3) { PlannedSet(100.0, "lb", 8, 2, 150, false) })
    // Left alone; rated the same as the goal; rated harder.
    val sets = plan.sets.mapIndexed { n, s -> s.copy(isLogged = true).let { if (n == 0) it else it.copy(rir = if (n == 1) 2 else 0, rirRated = true) } }
    assertEquals(listOf(null, 2, 0), EngineTargets.logged(listOf(plan.copy(sets = sets))).exercises.single().sets.map { it.rir })
    assertEquals(listOf(null, 2, 0), sets.map { it.shownRir })
  }

  @Test
  fun eachSetKeepsItsOwnRest() {
    val shown = EngineTargets.apply(exercise, listOf(PlannedSet(100.0, "lb", 5, 2, 180, false), PlannedSet(90.0, "lb", 8, 2, 120, false)))
    assertEquals(listOf(180, 120), shown.sets.map { it.restSeconds })
  }

  @Test
  fun loggedSetsKeepTheirPlace() {
    val plan = EngineTargets.apply(exercise, List(3) { PlannedSet(100.0, "lb", 8, 2, 150, done = false) })
    // Set 1 done, set 2 skipped, set 3 done, then one the lifter added.
    val sets = plan.sets.mapIndexed { n, s -> s.copy(isLogged = n != 1, reps = 8 + n) }
    val added = sets.last().copy(id = "extra", number = 4, isUserAdded = true)
    val logged = EngineTargets.logged(listOf(plan.copy(sets = sets + added)))
    assertEquals(listOf(1 to 8, 3 to 10), logged.exercises.single().sets.map { it.position to it.reps })
    assertEquals(1, logged.extra)
  }

  @Test
  fun aLiftBringsItsWarmupsMusclesAndBar() {
    val exercise = SampleWorkout.exercises.first().copy(id = "d1:barbell_bench", warmups = emptyList())
    val planned = PlannedLift(listOf(PlannedSet(185.0, "lb", 5, 2, 180, false)), listOf(PlannedWarmup(90.0, "lb", 5, 60), PlannedWarmup(null, "lb", 3, 90)))
    val lift = CatalogLift("barbell_bench", "Barbell Bench Press", listOf(setOf("barbell", "bench", "rack")), true, listOf("chest"), listOf("front_delts"))
    val shown = EngineTargets.apply(exercise, planned, 5.0, lift, 35)
    assertEquals(listOf(WarmupTarget(90.0, 5, 60), WarmupTarget(null, 3, 90)), shown.warmups)
    assertEquals("warm-ups are not working sets", 1, shown.sets.size)
    assertEquals(listOf("Chest") to listOf("Front delts"), shown.primaryMuscles to shown.secondaryMuscles)
    assertEquals(true to 35, shown.usesBarbell to shown.barWeightLbs)
  }

  @Test
  fun aLiftWithoutAWeightShowsItsRepRange() {
    val exercise = PursuitUiState().activeExercise.copy(id = "d1:barbell_bench", setSummary = "3 × 4–6")
    val shown = EngineTargets.apply(exercise, listOf(PlannedSet(null, "lb", 4, 3, 180, false), PlannedSet(185.0, "lb", 5, 3, 180, false)))
    assertEquals(listOf("4–6 reps · 3 RIR", "185 lb · 5 reps · 3 RIR"), shown.sets.map { it.targetLabel })
    assertEquals("2 × 4–6 @ 3 RIR", shown.prescription())
    assertEquals("1 × 5 @ 3 RIR", shown.copy(sets = shown.sets.drop(1)).prescription())
  }

  /** The phone logged a planned dumbbell row at 0 lb: only lifts from the library knew what they were done with. */
  @Test
  fun aPlannedOrSwappedLiftWaitsForItsWeight() {
    val today = iron.shared.TodayOutlineItem("d1:one_arm_db_row", "One-Arm Dumbbell Row", "2 × 8–12", "", "one_arm_db_row")
    fun asks(lift: io.github.extracteddeath.pursuitiron.model.WorkoutExercise) = lift.needsWeight(lift.sets.first())
    val row = SampleWorkout.exercises.first().copy(id = today.slotId!!, equipmentType = ExerciseCatalog.equipmentOf(today.exerciseId))
    val planned = EngineTargets.apply(row, listOf(PlannedSet(null, "lb", 8, 2, 150, false)))
    assertEquals(true, asks(planned))
    val pullUp = io.github.extracteddeath.pursuitiron.engine.EngineSwap.lift(planned, iron.shared.SwapOption("pullup", "Pull-Up", listOf("pullup_bar")))
    assertEquals(false, asks(pullUp))
    assertEquals(true, asks(io.github.extracteddeath.pursuitiron.engine.EngineSwap.lift(pullUp, iron.shared.SwapOption("one_arm_db_row", "One-Arm Dumbbell Row", listOf("dumbbell", "bench")))))
    // A lift of their own isn't in the library; the engine's names for its gear say it.
    val own = CatalogLift("custom:1", "My press", listOf(setOf("dumbbell", "bench")))
    assertEquals(true, asks(EngineTargets.apply(row.copy(equipmentType = null), listOf(PlannedSet(null, "lb", 8, 2, 150, false)), 5.0, own)))
  }

  @Test
  fun theLiftCardNamesTheEnginesMethodAndAdvisesNothing() {
    val lift = PursuitUiState().activeExercise.copy(id = "d1:barbell_bench", setSummary = "3 × 4–6", progressionMethod = "Double progression · weight set in workout")
    val state = PursuitUiState(workoutExercises = listOf(EngineTargets.apply(lift, listOf(PlannedSet(null, "lb", 4, 3, 180, false)))))
    val engine = state.copy(engineWorkoutPlanId = "plan").activeEngineEvaluation
    assertEquals("Double" to "Double progression", engine.shortBadge to engine.whyHeadline)
  }

  @Test
  fun theRecapJudgesEffortOnlyFromRatedSets() {
    val lift = SampleWorkout.exercises.first()
    val set = lift.sets.first().copy(isLogged = true, rirRated = false, rir = 3, targetRir = 3, targetRirLow = 3, targetRirHigh = 3)
    fun recap(vararg sets: io.github.extracteddeath.pursuitiron.model.ExerciseSet) =
      io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState(workoutExercises = listOf(lift.copy(sets = sets.toList()))).sessionRecapSummary
    assertEquals(listOf(null, 0, 2), recap(set, set).let { listOf(it.avgRirDrift, it.ratedSets, it.loggedSets) })
    assertEquals(listOf(-2f, 1, 2), recap(set, set.copy(rir = 1, rirRated = true)).let { listOf(it.avgRirDrift, it.ratedSets, it.loggedSets) })
  }

  @Test
  fun aSwapKeepsLoggedSetsAndGoesToTheEngineAsTheLiftDone() {
    val base = SampleWorkout.exercises.first()
    val planned = base.copy(id = "d1:cable_curl", sets = List(3) { n -> base.sets.first().copy(id = "d1:cable_curl_$n", number = n + 1, isLogged = n == 0, weightLbs = 50, exactLbs = null, reps = 10, rirRated = false, isUserAdded = false) })
    val other = base.copy(id = "d1:row", sets = base.sets.map { it.copy(isLogged = false) })
    val option = iron.shared.SwapOption("machine-curl", "Machine Curl", listOf("machine"))
    val after = io.github.extracteddeath.pursuitiron.engine.EngineSwap.replace(listOf(other, planned), "d1:cable_curl") { io.github.extracteddeath.pursuitiron.engine.EngineSwap.lift(it, option) }
    assertEquals(listOf("d1:row", "d1:cable_curl", "d1:cable_curl>machine-curl"), after.map { it.id })
    assertEquals(listOf(1, 2, 0), listOf(after[1].sets.size, after[2].sets.size, after[2].sets.first().weightLbs))
    val done = after.map { ex -> if (ex.swappedTo == null) ex else ex.copy(sets = ex.sets.map { it.copy(isLogged = true, weightLbs = 60) }) }
    val logged = EngineTargets.logged(done).exercises
    assertEquals(listOf("d1:cable_curl" to null, "d1:cable_curl" to "machine-curl"), logged.map { it.slotId to it.swappedTo })
    assertEquals(listOf(listOf(1), listOf(1, 2)), logged.map { l -> l.sets.map { it.position } })
  }

  private fun engineLift(slot: String, sets: Int, logged: Int = 0) = EngineTargets.apply(
    SampleWorkout.exercises.first().copy(id = slot),
    PlannedLift(List(sets) { PlannedSet(100.0, "lb", 8, 2, 120, it < logged) }, emptyList(), iron.shared.LoggerTip("Chase reps.", "Hit the top of 6–8.")),
  )

  @Test
  fun anEngineLiftGetsTheEnginesTipAndNoOtherAdvice() {
    // Far easier than the goal, and well short of it: the phone's rules would comment on both.
    val lift = engineLift("d1:row", 3).let { ex -> ex.copy(sets = ex.sets.mapIndexed { n, s -> if (n == 2) s else s.copy(isLogged = true, reps = if (n == 0) 14 else 2, rir = if (n == 0) 5 else 0, rirRated = true) }) }
    val state = PursuitUiState(workoutExercises = listOf(lift, lift.copy(id = "d1:curl")), engineWorkoutPlanId = "plan")
    assertEquals("Chase reps.", state.activeTip?.title)
    // The card only shows figures: the engine's method name, with no advice of the phone's own.
    assertEquals("Your next weight and reps for this lift come from the sets you log here.", state.activeEngineEvaluation.whyDetail)
    assertEquals("done", null, state.copy(workoutExercises = listOf(engineLift("d1:row", 2, logged = 2))).activeTip)
    assertEquals("not the program's", null, state.copy(engineWorkoutPlanId = null).activeTip)
  }

  @Test
  fun aChangedProgramReplansOnlyWhatChanged() {
    val typed = engineLift("d1:curl", 3).let { ex -> ex.copy(sets = ex.sets.map { it.withLoad(45.0) }) }
    val added = SampleWorkout.exercises.last().copy(id = "mine")
    val preview = mapOf("d1:row" to PlannedLift(List(5) { PlannedSet(150.0, "lb", 5, 1, 180, false) }, emptyList()), "d1:curl" to PlannedLift(List(3) { PlannedSet(30.0, "lb", 10, 2, 60, false) }, emptyList()))
    val after = EngineTargets.replan(listOf(engineLift("d1:row", 3), typed, engineLift("d1:gone", 2), added), preview, "d1:row")
    assertEquals(listOf("d1:row", "d1:curl", "mine"), after.map { it.id })
    assertEquals(listOf(5, 150, 45), listOf(after[0].sets.size, after[0].sets.first().weightLbs, after[1].sets.first().weightLbs))
  }

  @Test
  fun aShorterVersionIsTheEnginesAndKeepsLoggedSets() {
    val lifts = listOf(engineLift("d1:row", 4), engineLift("d1:curl", 3, logged = 2), engineLift("d1:raise", 3))
    val whole = iron.shared.SessionPreview("Pull", 3600, 10, emptyList(), emptyList())
    val plan = EngineTargets.shorter(lifts, whole, iron.shared.SessionLength(30, "shorter", 1700, 4, mapOf("d1:row" to 3, "d1:curl" to 1, "d1:raise" to 0)))
    assertEquals(listOf(3, 2, 0), plan.selections.map { it.selectedSets })
    assertEquals(listOf(5, 60, 29), listOf(plan.omittedSets, plan.originalMinutes, plan.estimatedMinutes))
    assertEquals(0, EngineTargets.shorter(lifts, whole, iron.shared.SessionLength(60, "fits", null, null, emptyMap())).omittedSets)
    assertEquals(true, EngineTargets.shorter(lifts, whole, iron.shared.SessionLength(20, "too_short", null, null, emptyMap())).exceedsBudgetWithProtectedOnly)
  }
}

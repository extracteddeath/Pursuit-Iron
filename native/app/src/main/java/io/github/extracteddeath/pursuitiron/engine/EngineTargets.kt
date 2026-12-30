// Pursuit Iron — engine/EngineTargets.kt
//
// The engine's targets on the logger's sets: for a session started from the
// engine, each set takes the engine's reps, reps in reserve and rest, and its
// load where the engine sets one (otherwise the lifter enters it, as before).
// And back: the logged sets as the engine records them.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.EquipmentType
import io.github.extracteddeath.pursuitiron.model.ExerciseSet
import io.github.extracteddeath.pursuitiron.model.SetType
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import iron.shared.LoggedExercise
import iron.shared.LoggedSet
import iron.shared.CatalogLift
import iron.shared.PlannedLift
import iron.shared.PlannedSet
import iron.shared.SessionLength
import iron.shared.SessionPreview
import io.github.extracteddeath.pursuitiron.model.ShortSession
import io.github.extracteddeath.pursuitiron.model.WarmupTarget

/** What a lift of the lifter's own is loaded with, from the engine's names for its gear; null when that doesn't say. */
internal fun gearType(gear: Collection<String>): EquipmentType? = when {
  "barbell" in gear -> EquipmentType.Barbell
  "dumbbell" in gear -> EquipmentType.Dumbbell
  "cable" in gear -> EquipmentType.Cable
  "smith" in gear -> EquipmentType.Smith
  "kettlebell" in gear -> EquipmentType.Kettlebell
  else -> null
}

object EngineTargets {
  private const val LB_PER_KG = 2.20462262185

  /** The logged working sets for the engine, and how many logged sets its plan has no place for. */
  data class Logged(val exercises: List<LoggedExercise>, val extra: Int)

  /**
   * Each logged set in its own place in the lift, read from the id [apply] or
   * Today gave it, so a skipped set doesn't move the later ones up. A set the
   * lifter added isn't in the engine's plan: it is counted in extra, never
   * recorded in place of a planned one. Effort goes only when the lifter rated
   * it: the goal filled in beforehand says nothing about how the set went.
   */
  fun logged(exercises: List<WorkoutExercise>): Logged {
    var extra = 0
    val lifts = exercises.mapNotNull { ex ->
      val done = ex.sets.filter { it.isLogged && it.type != SetType.WarmUp && it.reps > 0 }
      // A lift added for the day has no plan to keep places in.
      if (ex.addedAs != null) return@mapNotNull if (done.isEmpty()) null
        else LoggedExercise("", done.mapIndexed { n, s -> LoggedSet(s.load, s.reps, s.rir.takeIf { s.rirRated }, n + 1) }, added = ex.addedAs)
      val sets = done.mapNotNull { set ->
        val place = if (set.isUserAdded) null else set.id.removePrefix("${ex.id}_").toIntOrNull()?.plus(1)
        if (place == null) { extra++; null } else LoggedSet(set.load, set.reps, set.rir.takeIf { set.rirRated }, place)
      }
      if (sets.isEmpty()) null else LoggedExercise(ex.slotId, sets, ex.swappedTo)
    }
    return Logged(lifts, extra)
  }

  /**
   * [loadStep] is the gym's smallest step for this lift (EngineGym.loadStep).
   * [lift] is its catalog entry: equipment, muscles and whether plates go on a bar.
   */
  fun apply(exercise: WorkoutExercise, planned: List<PlannedSet>?, loadStep: Double = 5.0, lift: CatalogLift? = null, barLbs: Int = 45): WorkoutExercise =
    withSets(if (lift == null) exercise else exercise.copy(
      equipment = lift.setups.first().joinToString(", ") { plain(it) },
      usesBarbell = lift.barbell, barWeightLbs = barLbs, equipmentType = exercise.equipmentType ?: gearType(lift.setups.first()),
      primaryMuscles = lift.primaryMuscles.map(::plain), secondaryMuscles = lift.secondaryMuscles.map(::plain),
    ), planned, loadStep)

  /**
   * The workout after its program changed, before anything is logged: the lift
   * in [slotId], and any lift whose number of sets moved with it, take the new
   * plan. The others keep what the lifter entered; a lift the plan dropped goes.
   * [method] is how the changed lift progresses now.
   */
  fun replan(exercises: List<WorkoutExercise>, preview: Map<String, PlannedLift>, slotId: String, method: String? = null): List<WorkoutExercise> = exercises.mapNotNull { ex ->
    if (':' !in ex.id) return@mapNotNull ex
    val planned = preview[ex.slotId] ?: return@mapNotNull null
    if (ex.swappedTo != null || ex.slotId != slotId && planned.size == ex.sets.count { !it.isUserAdded }) ex
    else apply(if (ex.slotId == slotId && method != null) ex.copy(progressionMethod = method) else ex, planned, ex.sets.firstOrNull()?.loadStepLbs ?: 5.0)
  }.ifEmpty { exercises }

  /** The engine's shorter version of a workout under way. Logged sets always stay. */
  fun shorter(exercises: List<WorkoutExercise>, whole: SessionPreview, length: SessionLength): ShortSession.ShortSessionPlan {
    val left = length.keep.toMutableMap()
    val picks = exercises.filter { ':' in it.id }.map { ex ->
      val working = ex.sets.filter { it.type.countsTowardProgression }
      val room = left[ex.slotId] ?: 0
      val kept = if (length.status == "shorter") maxOf(working.count { it.isLogged }, minOf(working.size, room)) else working.size
      left[ex.slotId] = (room - kept).coerceAtLeast(0)
      ShortSession.ShortSessionSelection(ex.id, ex.name, working.size, kept, ShortSession.ShortSessionReason.Ordinary)
    }
    return ShortSession.ShortSessionPlan(
      maximumMinutes = length.minutes, originalSeconds = whole.seconds, estimatedSeconds = length.seconds ?: whole.seconds,
      omittedSets = picks.sumOf { it.omittedSets }, protectedCount = picks.count { it.selectedSets > 0 }, selections = picks,
      exceedsBudgetWithProtectedOnly = length.status !in setOf("fits", "shorter"),
    )
  }

  private fun plain(id: String) = id.replace('_', ' ').replaceFirstChar { it.uppercase() }

  private fun withSets(exercise: WorkoutExercise, planned: List<PlannedSet>?, loadStep: Double): WorkoutExercise {
    if (planned.isNullOrEmpty()) return exercise
    // Today's dose ("3 × 4–6"): the range to aim in while the lift has no weight yet.
    val range = Regex("×\\s*(\\d+)–(\\d+)").find(exercise.setSummary)?.destructured?.let { (lo, hi) -> lo.toInt()..hi.toInt() }
    val sets = planned.mapIndexed { n, p ->
      val lbs = p.load?.let { if (p.unit == "kg") it * LB_PER_KG else it }
      val reps = p.reps ?: exercise.sets.getOrNull(n)?.reps ?: 0
      val rir = p.rir ?: 2
      ExerciseSet(
        id = "${exercise.id}_$n",
        number = n + 1,
        targetLabel = "",
        weightLbs = 0,
        loadStepLbs = loadStep,
        reps = reps,
        rir = rir,
        targetRir = rir,
        lastWeightLbs = 0,
        lastReps = 0,
        isLogged = p.done,
        restSeconds = p.restSeconds,
      ).withLoad(lbs ?: 0.0).let { set ->
        set.copy(targetLabel = listOfNotNull(lbs?.let { "${set.loadText} lb" }, if (lbs == null && range != null && reps in range) "${range.first}–${range.last} reps" else "$reps reps", "$rir RIR").joinToString(" · "))
      }
    }
    return exercise.copy(
      sets = sets,
      tip = (planned as? PlannedLift)?.tip,
      warmups = (planned as? PlannedLift)?.warmups.orEmpty().map { w -> WarmupTarget(w.load?.let { if (w.unit == "kg") it * LB_PER_KG else it }, w.reps, w.restSeconds) },
      setSummary = "${sets.size} × ${sets.first().reps} @ ${sets.first().rir} RIR",
      defaultRestSeconds = planned.firstOrNull()?.restSeconds ?: exercise.defaultRestSeconds,
    )
  }
}

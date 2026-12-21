// Pursuit Iron — engine/EngineTargets.kt
//
// The engine's targets on the logger's sets: for a session started from the
// engine, each set takes the engine's reps, reps in reserve and rest, and its
// load where the engine sets one (otherwise the lifter enters it, as before).
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.ExerciseSet
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import iron.shared.PlannedSet
import kotlin.math.roundToInt

object EngineTargets {
  private const val LB_PER_KG = 2.20462262185

  fun apply(exercise: WorkoutExercise, planned: List<PlannedSet>?): WorkoutExercise {
    if (planned.isNullOrEmpty()) return exercise
    val sets = planned.mapIndexed { n, p ->
      val lbs = p.load?.let { if (p.unit == "kg") (it * LB_PER_KG).roundToInt() else it.roundToInt() }
      val reps = p.reps ?: exercise.sets.getOrNull(n)?.reps ?: 0
      val rir = p.rir ?: 2
      ExerciseSet(
        id = "${exercise.id}_$n",
        number = n + 1,
        targetLabel = listOfNotNull(lbs?.let { "$it lb" }, "$reps reps", "$rir RIR").joinToString(" · "),
        weightLbs = lbs ?: 0,
        reps = reps,
        rir = rir,
        targetRir = rir,
        lastWeightLbs = 0,
        lastReps = 0,
        isLogged = p.done,
      )
    }
    return exercise.copy(
      sets = sets,
      setSummary = "${sets.size} × ${sets.first().reps} @ ${sets.first().rir} RIR",
      defaultRestSeconds = planned.firstOrNull()?.restSeconds ?: exercise.defaultRestSeconds,
    )
  }
}

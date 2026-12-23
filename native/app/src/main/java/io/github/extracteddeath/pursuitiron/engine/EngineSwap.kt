// Pursuit Iron — engine/EngineSwap.kt
//
// Swapping a lift of the engine's workout. The new lift keeps the planned
// lift's slot in its id ("d1:barbell_bench>db_bench"), so the engine can record
// it as what was done instead. Sets already logged stay the planned lift's.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.ExerciseCatalog
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import iron.shared.CatalogLift
import iron.shared.CustomLift
import iron.shared.SwapOption
import iron.shared.TodayView
import kotlinx.serialization.Serializable

/** Swaps picked in the preview, for one workout only: slot → the lift to do instead. */
@Serializable
data class TodaySwaps(val planId: String, val week: Int, val title: String?, val lifts: Map<String, SwapOption>) {
  fun isFor(today: TodayView?) = today?.program?.let { it.planId == planId && it.week == week } == true && today.title == title
}

/** The planned lift's slot, also for a lift done in its place. */
val WorkoutExercise.slotId: String get() = id.substringBefore('>')

/** The engine's name for this lift. */
val WorkoutExercise.engineLiftId: String get() = swappedTo ?: addedAs ?: id.substringAfter(':')

object EngineSwap {
  /**
   * [exercises] with the sets still to do of [id] given to the lift [make]
   * builds from them. A lift with every set logged stays as it is.
   */
  fun replace(exercises: List<WorkoutExercise>, id: String, make: (WorkoutExercise) -> WorkoutExercise): List<WorkoutExercise> = exercises.flatMap { ex ->
    val (done, left) = ex.sets.partition { it.isLogged }
    when {
      ex.id != id || left.isEmpty() -> listOf(ex)
      done.isEmpty() -> listOf(make(ex))
      else -> listOf(ex.copy(sets = done), make(ex.copy(sets = left)))
    }
  }

  /**
   * A lift of the lifter's own, for today's workout: three sets, like the lift
   * it is based on. Its id has no slot, because the program didn't plan it.
   */
  fun custom(lift: CustomLift, base: CatalogLift): WorkoutExercise {
    val like = ExerciseCatalog.toWorkoutExercise(ExerciseCatalog.sameLift(base.name) ?: ExerciseCatalog.findByIdOrName(null, base.name) ?: ExerciseCatalog.all.first())
    val words = { s: String -> s.replace('_', ' ').replaceFirstChar { it.uppercase() } }
    val id = "added-" + lift.exerciseId.replace(':', '-')
    return like.copy(
      id = id, name = lift.name, catalogId = null, addedAs = lift.exerciseId, isToday = true, subtitle = "Based on ${base.name}",
      initials = lift.name.split(' ').filter { it.isNotBlank() }.take(2).joinToString("") { it.take(1).uppercase() },
      equipment = base.setups.first().joinToString(", ") { words(it) }, usesBarbell = base.barbell,
      primaryMuscles = base.primaryMuscles.map(words), secondaryMuscles = base.secondaryMuscles.map(words), coachingCue = "", techniqueCues = emptyList(),
      sets = like.sets.mapIndexed { n, s -> s.copy(id = "${id}_$n") },
    )
  }

  /** [option] in place of [planned], with its sets, reps and effort and no weight yet. */
  fun lift(planned: WorkoutExercise, option: SwapOption, catalog: CatalogLift? = null): WorkoutExercise {
    val id = "${planned.slotId}>${option.exerciseId}"
    val words = { s: String -> s.replace('_', ' ').replaceFirstChar { it.uppercase() } }
    return planned.copy(
      id = id, swappedTo = option.exerciseId, name = option.name, catalogId = ExerciseCatalog.sameLift(option.name)?.id,
      initials = option.name.split(' ').filter { it.isNotBlank() }.take(2).joinToString("") { it.take(1).uppercase() },
      equipment = option.equipment.joinToString(", ") { words(it) }, usesBarbell = catalog?.barbell ?: ("barbell" in option.equipment),
      primaryMuscles = catalog?.primaryMuscles?.map(words) ?: planned.primaryMuscles, secondaryMuscles = catalog?.secondaryMuscles?.map(words) ?: planned.secondaryMuscles,
      warmups = emptyList(), tip = null, amplifier = null, coachingCue = "", techniqueCues = emptyList(), percentageScheme = null, supersetBadge = null, supersetNote = null,
      sets = planned.sets.mapIndexed { n, s ->
        s.copy(id = "${id}_$n", number = n + 1, weightLbs = 0, exactLbs = null, lastWeightLbs = 0, lastReps = 0, targetLabel = s.targetLabel.replace(Regex("^[0-9.]+ lb · "), ""))
      },
    )
  }
}

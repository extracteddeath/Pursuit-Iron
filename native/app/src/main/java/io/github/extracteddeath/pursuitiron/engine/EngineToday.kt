// Pursuit Iron — engine/EngineToday.kt
//
// Today on the shared engine. When the engine's workspace holds a program,
// the Today screen shows the engine's program, week, next session and this
// week's days (iron.shared.TodayView, built by the web app's own Today model)
// in place of the preview state, for a native program linked to the engine
// plan (PursuitUiState.enginePlans). Otherwise Today is unchanged. Only what Today draws is replaced; the workout logger keeps its
// own state until it moves onto the engine.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.CyclePhase
import io.github.extracteddeath.pursuitiron.model.ExerciseCatalog
import io.github.extracteddeath.pursuitiron.model.ExerciseCategory
import io.github.extracteddeath.pursuitiron.model.ExerciseSet
import io.github.extracteddeath.pursuitiron.model.WeekDayCell
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import iron.shared.TodayView

/**
 * What Today draws: the workout under way when sets are logged, else the
 * engine's next session. Only the engine plans a program's workouts, as on
 * the web: a program it doesn't hold shows no workout of the phone's own.
 */
fun PursuitUiState.forToday(today: TodayView?): PursuitUiState {
  val shown = withEngineToday(today)
  if (hasActiveWorkout) return shown.copy(workoutTitle = workoutTitle, workoutExercises = workoutExercises, isRestDayPreview = false)
  if (shown !== this || !hasProgram) return shown
  return copy(workoutTitle = activeProgram.name, workoutExercises = emptyList())
}

/** The state Today draws: the engine's when it holds a program, otherwise this one. */
fun PursuitUiState.withEngineToday(today: TodayView?): PursuitUiState {
  val program = today?.program ?: return this
  // Only for a program built in the engine and still the one the engine has selected.
  if (program.planId == null || enginePlans[activeProgramId] != program.planId) return this
  val shown = activeProgram.copy(
    id = "engine_${program.planId ?: "plan"}",
    name = program.name,
    currentWeek = program.week,
    phases = listOf(CyclePhase("engine_weeks", "Program", program.weeks)),
    constraints = activeProgram.constraints.copy(blockWeeks = program.weeks, daysPerWeek = today.days.size.coerceAtLeast(1)),
  )
  var toMark = program.logged
  val exercises = today.outline.mapIndexed { i, item ->
    val count = Regex("^(\\d+)").find(item.dose)?.groupValues?.get(1)?.toIntOrNull()?.coerceIn(1, 20) ?: 1
    val reps = Regex("×\\s*(\\d+)").find(item.dose)?.groupValues?.get(1)?.toIntOrNull() ?: 0
    WorkoutExercise(
      id = item.slotId ?: "engine_$i",
      // A swap saved for this day of a week under way: the slot does another lift today.
      plannedAs = item.exerciseId?.takeIf { x -> item.slotId?.let { x != it.substringAfter(':') } == true },
      initials = item.name.split(' ').filter { it.isNotBlank() }.take(2).joinToString("") { it.take(1).uppercase() },
      name = item.name,
      subtitle = item.tag,
      equipment = "",
      progressionMethod = item.tag,
      coachingCue = "",
      setSummary = item.dose,
      usesBarbell = false,
      primaryMuscles = emptyList(),
      secondaryMuscles = emptyList(),
      techniqueCues = emptyList(),
      sets = List(count) { n ->
        ExerciseSet(
          id = "${item.slotId ?: "engine_$i"}_$n", number = n + 1, targetLabel = item.dose,
          weightLbs = 0, reps = reps, rir = 2, lastWeightLbs = 0, lastReps = 0,
          isLogged = (toMark > 0).also { if (it) toMark-- },
        )
      },
      category = ExerciseCategory.Today,
      equipmentType = ExerciseCatalog.equipmentOf(item.exerciseId ?: item.slotId?.substringAfter(':')),
    )
  }
  val days = today.days.mapIndexed { i, d -> d.planDay(i) }
  return copy(
    savedPrograms = listOf(shown) + savedPrograms.filterNot { it.id == shown.id },
    activeProgramId = shown.id,
    selectedWeek = program.week,
    // On a rest day the title is about the day ("Recover"); the workout keeps its own name.
    workoutTitle = (if (today.state == "rest") today.days.firstOrNull { it.next }?.title else today.title) ?: workoutTitle,
    isRestDayPreview = today.state == "rest",
    workoutExercises = exercises.ifEmpty { workoutExercises },
    planDays = days,
    weekStrip = if (today.strip.size == 7) today.strip.map { WeekDayCell(it.day, it.label, it.kind == "done", it.kind == "today") } else weekStrip,
  )
}

/** The lift with its first [sets] sets, as a shorter workout leaves it; null when that leaves none. */
fun WorkoutExercise.keeping(sets: Int): WorkoutExercise? =
  if (sets <= 0) null else copy(sets = this.sets.take(sets), setSummary = setSummary.replaceFirst(Regex("^\\d+"), minOf(sets, this.sets.size).toString()))

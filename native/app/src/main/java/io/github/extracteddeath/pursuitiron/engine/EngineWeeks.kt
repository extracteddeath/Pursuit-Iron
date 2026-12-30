// Pursuit Iron — engine/EngineWeeks.kt
//
// The engine's weeks (iron.shared.PlanWeeks) in the shapes the Plan, Progress
// and Coach cards draw. A program the engine didn't build has no weeks, and
// those cards say so instead of showing numbers.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.PlanDayItem
import io.github.extracteddeath.pursuitiron.model.WeeklyMuscleVolume
import io.github.extracteddeath.pursuitiron.model.WeeklyVolumePoint
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import iron.shared.PlanWeek
import iron.shared.PlanWeeks
import iron.shared.TodayDay
import kotlin.math.ceil
import kotlin.math.roundToInt

private val WEEKDAY = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")

/** The active program's weeks, or none when it isn't the engine's selected program. */
fun PursuitUiState.engineWeeks(from: PlanWeeks?): List<PlanWeek> =
  from?.takeIf { it.planId != null && enginePlans[activeProgramId] == it.planId }?.weeks.orEmpty()
    .let { weeks -> if (engineWorkoutPlanId != null && engineWorkoutPlanId == from?.planId) weeks.map { if (it.current) it.withWorkout(workoutExercises) else it } else weeks }

/**
 * The week with the lifts the open workout has: one swapped in the workout is
 * the one Plan and Program details list too, from the tap on (Haiden, Dec 30:
 * "Every screen should show the same exercises, even if they're swapped.").
 * Once the workout is saved the engine's own weeks say the same (done-lifts.mjs).
 */
fun PlanWeek.withWorkout(workout: List<WorkoutExercise>): PlanWeek {
  val swapped = workout.filter { it.swappedTo != null }.map { it.slotId }.toSet()
  if (swapped.isEmpty()) return this
  return copy(days = days.map { d ->
    if (d.done || d.slots.none { it.first in swapped }) return@map d
    // The engine may already list a lift swapped part of the way through in a row of its own.
    val rows = d.slots.zip(d.preview).filterNot { (slot, _) -> slot.first.startsWith("live-replace:") }.flatMap { (slot, row) ->
      if (slot.first !in swapped) listOf(slot to row)
      else workout.filter { it.slotId == slot.first && it.sets.isNotEmpty() }.map { x ->
        (slot.first to (x.swappedTo ?: x.catalogId ?: slot.second)) to (x.name to "${x.sets.size} × ${row.second.substringAfter(" × ")}")
      }
    }
    d.copy(lifts = rows.size, slots = rows.map { it.first }, preview = rows.map { it.second })
  })
}

/** The week under way, or the last one once the program is finished. */
fun List<PlanWeek>.currentWeek(): PlanWeek? = find { it.current } ?: lastOrNull()

fun List<PlanWeek>.volumePoints(): List<WeeklyVolumePoint> =
  map { WeeklyVolumePoint("W${it.week}", it.phase, plannedSets = it.planned, actualSets = it.done) }

/** Rows for the weekly sets card, on one scale as on the web. */
fun PlanWeek.muscleVolumes(): List<WeeklyMuscleVolume> {
  val scale = ceil((muscles.maxOfOrNull { maxOf(it.direct + it.credited, it.minimum) } ?: 0f).coerceAtLeast(8f) * 1.1f).toInt()
  return muscles.map {
    WeeklyMuscleVolume(it.name, it.direct.roundToInt(), it.credited.roundToInt(), todayAddedSets = 0, mevTarget = it.minimum.roundToInt(), maxScale = scale)
  }
}

/** [today] (yyyy-mm-dd) is given when the engine dates sessions, so the badge can say which is really today's. */
fun TodayDay.planDay(index: Int, today: String? = null): PlanDayItem {
  val on = date?.let { runCatching { java.time.LocalDate.parse(it) }.getOrNull() }
  return PlanDayItem(
    id = dayId, dayName = on?.let { WEEKDAY[it.dayOfWeek.value - 1] } ?: "Day ${index + 1}", dateNum = on?.dayOfMonth?.toString() ?: "${index + 1}",
    title = title, liftsCount = lifts, setsCount = sets, durationMin = minutes ?: 0, isDone = done, isToday = next, previewLifts = preview,
    badge = if (today == null) null else when {
      done -> "Done"
      next && date == today -> "Today"
      next -> "Next"
      else -> "Planned"
    },
  )
}

// Pursuit Iron — engine/EngineWeeks.kt
//
// The engine's weeks (iron.shared.PlanWeeks) in the shapes the Plan, Progress
// and Coach cards draw. A program the engine didn't build has no weeks, and
// those cards say so instead of showing numbers.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.PlanDayItem
import io.github.extracteddeath.pursuitiron.model.WeeklyMuscleVolume
import io.github.extracteddeath.pursuitiron.model.WeeklyVolumePoint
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

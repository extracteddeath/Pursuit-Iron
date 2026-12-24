// Pursuit Iron — engine/EngineSchedule.kt
//
// The engine's schedule (iron.shared.ScheduleView) for the active program, and
// its refusals in words.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import iron.shared.ScheduleView
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

/** The active program's schedule, or none when it isn't the engine's selected program. */
fun PursuitUiState.engineSchedule(from: ScheduleView?): ScheduleView? = from?.takeIf { enginePlans[activeProgramId] == it.planId }

object ScheduleText {
  val weekdays = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")

  /** "Wed, Dec 23" for yyyy-mm-dd. */
  fun date(iso: String): String =
    runCatching { LocalDate.parse(iso).format(DateTimeFormatter.ofPattern("EEE, MMM d", Locale.getDefault())) }.getOrDefault(iso)

  fun summary(s: ScheduleView): String =
    if (!s.fixed) "In order, any day" else s.days.mapNotNull { it.weekday }.sorted().joinToString(", ") { weekdays[it] }

  fun reason(code: String): String = when {
    code == "ENGINE_UNAVAILABLE" -> "The engine isn't running. Restart the app and try again."
    code == "ACTIVE_WORKOUT_LOCK" -> "Finish the workout in progress first."
    "ORDER" in code || "GAP" in code || "SPACING" in code || "RECOVERY" in code -> "Workouts keep their order and at least a day between them."
    else -> "The engine refused it (${code.lowercase().replace('_', ' ')})."
  }
}

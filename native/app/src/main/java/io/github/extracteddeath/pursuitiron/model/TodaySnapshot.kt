// Pursuit Iron — model/TodaySnapshot.kt
//
// What the home screen widget and the workout reminder know while the app is
// closed: the engine's next workouts as they stood when it was last open, and
// when the lifter last trained. The app writes it (platform/TodaySnapshots.kt)
// whenever it changes; nothing here plans anything.

package io.github.extracteddeath.pursuitiron.model

import iron.shared.PlanWeeks
import iron.shared.ScheduleView
import iron.shared.TodayView
import kotlinx.serialization.Serializable
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.format.TextStyle
import java.util.Locale

/** A workout still to do. date is yyyy-mm-dd, or null for a program that runs on any day. */
@Serializable
data class SnapshotSession(val title: String, val date: String? = null, val minutes: Int? = null, val lifts: Int? = null) {
    val day: LocalDate? get() = date?.let { runCatching { LocalDate.parse(it) }.getOrNull() }
    /** "~58 min · 6 lifts", as far as it is known. */
    val size: String? get() = listOfNotNull(minutes?.let { "~$it min" }, lifts?.let { "$it ${if (it == 1) "lift" else "lifts"}" }).joinToString(" · ").ifEmpty { null }
}

/** The widget's colours, from the lifter's own theme. */
@Serializable
data class SnapshotColors(val card: Int, val accent: Int, val title: Int, val text: Int)

/** Three lines on the widget; week is the fourth where there is room. */
data class WidgetText(val over: String, val title: String, val sub: String, val week: String? = null)

@Serializable
data class TodaySnapshot(
    val hasProgram: Boolean = false,
    /** The day this was written, yyyy-mm-dd. */
    val writtenOn: String? = null,
    /** The program has no workouts left. */
    val programDone: Boolean = false,
    val upcoming: List<SnapshotSession> = emptyList(),
    val daysPerWeek: Int = 0,
    /** The day of the last finished workout, yyyy-mm-dd. */
    val trainedOn: String? = null,
    val inProgress: String? = null,
    val setsLogged: Int = 0,
    val setsTotal: Int = 0,
    val weekDone: Int? = null,
    val weekPlanned: Int? = null,
    val colors: SnapshotColors? = null,
    /** The reminder's time as minutes after midnight, or null when it is off. */
    val remindAt: Int? = null,
) {
    private fun day(text: String?) = text?.let { runCatching { LocalDate.parse(it) }.getOrNull() }

    fun widget(today: LocalDate): WidgetText {
        val week = weekPlanned?.takeIf { it > 0 }?.let { "This week: ${weekDone ?: 0} of $it sets" }
        val next = upcoming.firstOrNull()
        val due = next?.day
        return when {
            inProgress != null -> WidgetText("IN PROGRESS", inProgress, "$setsLogged of $setsTotal sets · Resume", week)
            !hasProgram -> WidgetText("TODAY", "No program yet", "Tap to build one")
            programDone -> WidgetText("PROGRAM FINISHED", "Every workout is done", "Tap to pick what's next", week)
            next == null -> WidgetText("TODAY", "Open Pursuit Iron", "Tap to see your next workout", week)
            day(trainedOn) == today && (due == null || due > today) -> WidgetText("DONE FOR TODAY", "Next: ${next.title}", if (due == null) "Whenever you're ready" else whenText(due, today).capital(), week)
            due == null -> WidgetText("NEXT WORKOUT", next.title, next.size ?: "Tap to open", week)
            due > today -> WidgetText("REST DAY", "Next: ${next.title}", listOfNotNull(whenText(due, today).capital(), next.size).joinToString(" · "), week)
            due < today -> WidgetText("STILL TO DO", next.title, listOfNotNull("From ${whenText(due, today)}", next.size).joinToString(" · "), week)
            else -> WidgetText("TODAY", next.title, next.size ?: "Tap to open", week)
        }
    }

    /**
     * The workout to remind the lifter of today, or null for none: never after
     * training, never on a rest day, and only the day after for one that was
     * missed. A program that runs on any day has no days of its own, so it
     * counts from the last workout. An app left closed goes quiet by itself.
     */
    fun reminder(today: LocalDate): SnapshotSession? {
        if (!hasProgram || programDone || inProgress != null || day(trainedOn) == today) return null
        val next = upcoming.firstOrNull() ?: return null
        if (next.date != null) return upcoming.find { it.day == today } ?: upcoming.find { it.day == today.minusDays(1) }
        val seen = day(writtenOn) ?: return null
        if (seen < today.minusDays(14)) return null
        val gap = 7L / daysPerWeek.coerceIn(1, 7)
        val last = day(trainedOn)
        return next.takeIf { last == null || last <= today.minusDays(gap) }
    }

    /** The notification's two lines for [session], which [reminder] picked. */
    fun reminderText(session: SnapshotSession, today: LocalDate): Pair<String, String> = when (session.day) {
        null -> "${session.title} is next"
        today -> "${session.title} is today"
        else -> "${session.title} is still to do"
    } to (session.size?.let { "$it. Tap to start." } ?: "Tap to start.")

    companion object {
        /** null while the engine hasn't answered for a program it holds: keep what was saved. */
        fun of(state: SnapshotSource, today: TodayView?, schedule: ScheduleView?, weeks: PlanWeeks?): TodaySnapshot? {
            val base = TodaySnapshot(
                hasProgram = state.hasProgram, writtenOn = state.date.toString(), trainedOn = state.trainedOn?.toString(),
                inProgress = state.workoutTitle.takeIf { state.setsLogged > 0 }, setsLogged = state.setsLogged, setsTotal = state.setsTotal,
                colors = state.colors, remindAt = state.remindAt,
            )
            if (!state.hasProgram || !state.engineProgram) return base
            if (today?.program == null) return null
            val next = today.days.find { it.next }
            val sessions = schedule?.upcoming.orEmpty().mapIndexed { i, s ->
                if (i == 0 && next != null) SnapshotSession(s.title, s.date, next.minutes, next.lifts) else SnapshotSession(s.title, s.date)
            }.ifEmpty { listOfNotNull(next?.let { SnapshotSession(it.title, it.date, it.minutes, it.lifts) }) }
            val week = weeks?.weeks?.find { it.current }
            return base.copy(
                programDone = today.state == "complete", upcoming = sessions, daysPerWeek = schedule?.days?.size ?: today.days.size,
                weekDone = week?.done, weekPlanned = week?.planned,
            )
        }

        /** "today", "tomorrow", "yesterday", a weekday within the week, else "Mon, Jan 4". */
        internal fun whenText(day: LocalDate, today: LocalDate): String {
            val weekday = day.dayOfWeek.getDisplayName(TextStyle.FULL, Locale.US)
            return when (day.toEpochDay() - today.toEpochDay()) {
                0L -> "today"
                1L -> "tomorrow"
                -1L -> "yesterday"
                in 2L..6L, in -6L..-2L -> weekday
                else -> "${day.month.getDisplayName(TextStyle.SHORT, Locale.US)} ${day.dayOfMonth}"
            }
        }

        /** The next time the clock reads [minuteOfDay], after [now]. */
        fun nextReminder(now: LocalDateTime, minuteOfDay: Int): LocalDateTime {
            val at = now.toLocalDate().atTime(minuteOfDay.coerceIn(0, 1439) / 60, minuteOfDay.coerceIn(0, 1439) % 60)
            return if (at > now) at else at.plusDays(1)
        }

        /** When reminders come, for Settings: the program's days, or how long after a workout. */
        fun daysText(schedule: ScheduleView?): String {
            val days = schedule?.days?.mapNotNull { it.weekday }?.distinct()?.sorted().orEmpty()
            return when {
                schedule == null -> "On your program's workout days"
                !schedule.fixed || days.isEmpty() -> (7 / schedule.days.size.coerceIn(1, 7)).let { if (it <= 1) "On days you haven't trained yet" else "$it days after your last workout" }
                else -> days.joinToString(", ") { DayOfWeek.of(it + 1).getDisplayName(TextStyle.SHORT, Locale.US) }
            }
        }
    }
}

private fun String.capital() = replaceFirstChar { it.uppercase() }

/** The phone's own part of the snapshot. */
data class SnapshotSource(
    val date: LocalDate,
    val hasProgram: Boolean,
    /** The engine holds the program in use. */
    val engineProgram: Boolean,
    val trainedOn: LocalDate?,
    val workoutTitle: String,
    val setsLogged: Int,
    val setsTotal: Int,
    val colors: SnapshotColors?,
    val remindAt: Int? = null,
)

/** "6:00 PM", or "18:00" on a phone set to 24 hours. */
fun clockText(minuteOfDay: Int, use24: Boolean): String {
    val h = minuteOfDay / 60
    val m = "%02d".format(minuteOfDay % 60)
    return if (use24) "%02d:%s".format(h, m) else "${if (h % 12 == 0) 12 else h % 12}:$m ${if (h < 12) "AM" else "PM"}"
}

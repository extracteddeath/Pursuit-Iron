// Pursuit Iron — model/Consistency.kt
//
// The last ten weeks, Monday to Sunday, one square a day. Same squares and
// words as rewrite-engine/consistency-view.mjs, but from the phone's history,
// because that also has the quick workouts the engine never sees.

package io.github.extracteddeath.pursuitiron.model

import java.time.DayOfWeek
import java.time.LocalDate

data class Consistency(
    /** Ten weeks of seven days: how many workouts, or null for a day still to come. */
    val weeks: List<List<Int?>>,
    val activeDays: Int,
) {
    val sub get() = "Last ${weeks.size} weeks · $activeDays active day${if (activeDays == 1) "" else "s"}"
    val badge get() = if (activeDays > 0) "${activeDays}d logged" else "Start today"

    companion object {
        const val NOTE = "Each square is one day, Monday to Sunday. The stronger the color, the more workouts that day."

        fun of(history: List<CompletedWorkout>, today: LocalDate = LocalDate.now(), weeks: Int = 10): Consistency {
            val counts = history.groupingBy { it.epochDay }.eachCount()
            val start = today.with(DayOfWeek.MONDAY).minusWeeks(weeks - 1L)
            val days = List(weeks) { w -> List(7) { d -> start.plusDays(w * 7L + d).let { if (it > today) null else counts[it.toEpochDay()] ?: 0 } } }
            return Consistency(days, days.flatten().count { (it ?: 0) > 0 })
        }
    }
}

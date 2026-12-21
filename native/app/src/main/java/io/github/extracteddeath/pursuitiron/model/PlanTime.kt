// Pursuit Iron — model/PlanTime.kt
//
// Planned length of a day, built up from what the day actually holds: warm-ups,
// each working set, the rest after it, and setup/transition per exercise.
// Paired exercises (same superset group) share their rest, so it is counted
// once per round, not once per exercise.
//
// STATUS: a preview estimate with fixed per-set timings. The engine's duration
// model (warm-ups, both sides, extensions, measured setup) replaces it; the
// bounds it is checked against (SessionBounds) are already the web ranges.

package io.github.extracteddeath.pursuitiron.model

object PlanTime {
    const val WORK_SECONDS_PER_SET = 40
    const val SETUP_SECONDS_PER_EXERCISE = 90
    const val WARMUP_SETS_FOR_FIRST_LIFTS = 2
    const val WARMUP_SECONDS_PER_SET = 60

    fun seconds(exercises: List<ProgramExerciseDraft>): Int {
        var total = 0
        // Warm-ups for the first two lifts of the day, where the heavy work is.
        total += exercises.take(2).size * WARMUP_SETS_FOR_FIRST_LIFTS * WARMUP_SECONDS_PER_SET
        val groups = exercises.groupBy { it.supersetGroupId ?: it.id }
        for ((_, group) in groups) {
            total += group.size * SETUP_SECONDS_PER_EXERCISE
            total += group.sumOf { it.sets * WORK_SECONDS_PER_SET }
            // Rounds = the most sets in the group; rest happens once per round, none after the last.
            val rounds = group.maxOf { it.sets }
            val rest = group.maxOf { it.restSeconds }
            total += (rounds - 1).coerceAtLeast(0) * rest
        }
        return total
    }

    fun minutes(exercises: List<ProgramExerciseDraft>): Int = (seconds(exercises) + 59) / 60
}

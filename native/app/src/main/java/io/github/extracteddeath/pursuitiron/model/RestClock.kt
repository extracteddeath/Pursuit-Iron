// Pursuit Iron — model/RestClock.kt
//
// The rest between sets, as the moment it ends. The logger, the notification
// and the end-of-rest alert all read this one clock, so a phone that slept
// through half the rest still shows the time that is really left.

package io.github.extracteddeath.pursuitiron.model

data class RestClock(
    val endsAt: Long,
    /** The whole rest in seconds, for the progress bar. */
    val total: Int,
    /** The seconds left when the lifter paused; null while it runs. */
    val pausedLeft: Int? = null,
) {
    val paused get() = pausedLeft != null

    /** Whole seconds left, counting the one under way: a new 90-second rest reads 90. */
    fun left(now: Long): Int = pausedLeft ?: ((endsAt - now + 999) / 1000).coerceIn(0L, MAX.toLong()).toInt()
    fun running(now: Long) = !paused && left(now) > 0

    /** Milliseconds until [left] next changes. */
    fun untilTick(now: Long): Long = (endsAt - now).let { if (it <= 0) 0L else (it - 1) % 1000 + 1 }

    /** More or less rest. Adding to a rest that is over starts it again. */
    fun plus(seconds: Int, now: Long): RestClock {
        val next = (left(now) + seconds).coerceIn(0, MAX)
        val whole = maxOf(total, next)
        return if (paused && next > 0) copy(pausedLeft = next, total = whole) else RestClock(now + next * 1000L, whole)
    }

    fun pause(now: Long) = if (running(now)) copy(pausedLeft = left(now)) else this
    fun resume(now: Long) = pausedLeft?.let { RestClock(now + it * 1000L, total) } ?: this

    companion object {
        const val MAX = 600
        fun of(seconds: Int, now: Long): RestClock = seconds.coerceIn(15, MAX).let { RestClock(now + it * 1000L, it) }

        /** What comes after this rest: the open lift's set, or the next lift with a set to do. Null when nothing is left. */
        fun next(exercises: List<WorkoutExercise>, exercise: Int, set: Int, scale: EffortScale): String? {
            val open = exercises.getOrNull(exercise)
            open?.sets?.getOrNull(set)?.takeIf { !it.isLogged }?.let { return "${open.name} · ${scale.text(it.targetLabel)}" }
            val rest = exercises.drop(exercise + 1) + exercises.take(exercise + 1)
            return rest.firstNotNullOfOrNull { ex -> ex.sets.firstOrNull { !it.isLogged }?.let { "${ex.name} · ${scale.text(it.targetLabel)}" } }
        }
    }
}

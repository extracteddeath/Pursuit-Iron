package iron.portable

// Read-only duration projection from ordered, already-authorized workout
// events. This is not an event authorization or workout mutation boundary.
data class DurationEvent(val type: String, val at: Long)
data class WorkoutDuration(val durationMs: Long, val durationPaused: Boolean, val durationIncomplete: Boolean)
fun projectWorkoutDuration(issuedAt: Long, events: List<DurationEvent>, logicalNow: Long): WorkoutDuration? {
    val max = 9007199254740991L
    if (issuedAt !in 1..max || logicalNow !in issuedAt..max) return null
    var at = issuedAt
    var ms = 0L
    var paused = false
    var incomplete = false
    var finished = false
    for (event in events) {
        if (finished) break
        if (event.at !in at..logicalNow) return null
        if (event.type == "recover_clock") {
            if (!paused) incomplete = true
        } else if (!paused) ms += event.at - at
        at = event.at
        when (event.type) {
            "pause_workout_duration" -> { if (paused) return null; paused = true }
            "resume_workout_duration" -> { if (!paused) return null; paused = false }
            "reset_workout_duration" -> { ms = 0; incomplete = false }
            "finish" -> finished = true
        }
    }
    if (!paused && !finished) ms += logicalNow - at
    if (ms !in 0..max) return null
    return WorkoutDuration(ms, paused, incomplete)
}

package iron.portable

// Preflight for the persisted event envelope, not authorization of event
// payloads, equipment, stock, row transitions or recovery approvals.
// Unsupported event types are deliberately not interpreted by this first
// native subset. A passing envelope never authorizes a workout mutation.
data class ReplayEventEnvelope(val id: String, val type: String, val workoutId: String,
    val expectedRevision: Long, val at: Long)
data class ReplayEnvelope(val workoutId: String, val issuedAt: Long, val revision: Long,
    val lastEventAt: Long, val status: String, val events: List<ReplayEventEnvelope>)
sealed interface ReplayEnvelopeResult {
    data class Ready(val duration: WorkoutDuration): ReplayEnvelopeResult
    data class Refused(val reason: String): ReplayEnvelopeResult
}
fun validateReplayEnvelope(snapshot: ReplayEnvelope, logicalNow: Long): ReplayEnvelopeResult {
    fun refuse(reason: String) = ReplayEnvelopeResult.Refused(reason)
    fun key(s: String) = s.isNotBlank() && s.length <= 160
    val max = 9007199254740991L - 900000
    if (!key(snapshot.workoutId) || snapshot.issuedAt !in 1..max ||
        snapshot.events.size > 5000 || snapshot.revision !in 0..5000 ||
        snapshot.status !in setOf("active", "finished"))
        return refuse("INVALID_REPLAY_ENVELOPE")
    val supported = setOf("complete", "skip", "undo", "edit_actual", "finish",
        "correct_finished_actual", "pause_workout_duration", "resume_workout_duration",
        "reset_workout_duration", "recover_clock", "control_rest", "adjust_rest", "dismiss_rest", "edit_live_sequence", "stop_extensions", "start_manual_amplifier")
    val ids = HashSet<String>()
    var at = snapshot.issuedAt
    var finished = false
    for ((index, event) in snapshot.events.withIndex()) {
        if (!key(event.id) || event.workoutId != snapshot.workoutId || !key(event.type))
            return refuse("INVALID_SESSION_EVENT")
        if (!ids.add(event.id)) return refuse("DUPLICATE_REPLAY_EVENT")
        if (event.type !in supported) return refuse("UNSUPPORTED_REPLAY_EVENT")
        if (finished && event.type != "correct_finished_actual") return refuse("WORKOUT_ALREADY_FINISHED")
        if (!finished && event.type == "correct_finished_actual") return refuse("CORRECTION_REQUIRES_FINISHED_WORKOUT")
        if (event.expectedRevision != index.toLong()) return refuse("STALE_SESSION_REVISION")
        if (event.at !in at..max) return refuse("INVALID_EVENT_TIME_OR_LIMIT")
        at = event.at
        if (event.type == "finish") finished = true
    }
    if (snapshot.revision != snapshot.events.size.toLong() ||
        snapshot.lastEventAt != at || snapshot.status != if (finished) "finished" else "active")
        return refuse("RESTORED_PROJECTION_MISMATCH")
    if (logicalNow < at || logicalNow > max) return refuse("INVALID_PROJECTION_TIME")
    val duration = projectWorkoutDuration(snapshot.issuedAt, snapshot.events.map { DurationEvent(it.type, it.at) }, logicalNow)
        ?: return refuse("INVALID_DURATION_REPLAY")
    return ReplayEnvelopeResult.Ready(duration)
}

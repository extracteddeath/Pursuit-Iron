package iron.portable

// Persist with the committed event. A callback must never supply this anchor.
data class ScheduledClock(val workoutId: String, val revision: Long, val lastEventAt: Long,
    val timerIdentity: String, val sample: ClockSample)

fun scheduledAlarm(authority: ScheduledAuthority, snapshot: ReplayEnvelope, events: List<OrdinarySetEvent>,
    retained: ScheduledIssue, anchor: ScheduledClock): AlarmIntent? {
    val state = replayScheduledWorkout(authority, snapshot, events, retained) as? ScheduledResult.Ready ?: return null
    val timer = state.session.timer ?: return null
    val sample = anchor.sample
    val max = 9007199254740991L
    if (anchor.workoutId != snapshot.workoutId || anchor.revision != snapshot.revision ||
        anchor.lastEventAt != snapshot.lastEventAt || anchor.timerIdentity != timer.identity() ||
        timer.control?.pausedRemainingMs != null || sample.bootId.isBlank() || sample.bootId.length > 160 ||
        sample.elapsedMs !in 0..(max - 900000)) return null
    val deadline = maxOf(0L, sample.elapsedMs + (timer.deadline - snapshot.lastEventAt))
    if (deadline > max) return null
    val next = timer.nextRowId?.let(::jsonQuote) ?: "null"
    val generation = "[${jsonQuote(snapshot.workoutId)},${jsonQuote(timer.identity())},$next,${jsonQuote(sample.bootId)},$deadline]"
    return AlarmIntent(generation, RestAnchor(sample.bootId, sample.elapsedMs, maxOf(0, deadline - sample.elapsedMs)))
}

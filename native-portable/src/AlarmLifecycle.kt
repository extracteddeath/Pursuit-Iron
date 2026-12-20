package iron.portable

// Platform-neutral alarm intent. Caller must reconstruct the anchor and
// generation from authoritative workout replay, not an OS callback.
data class AlarmIntent(val generation: String, val anchor: RestAnchor)
data class AlarmDecision(val cancel: String?, val schedule: AlarmIntent?, val due: String?)
fun reconcileAlarm(current: AlarmIntent?, retained: AlarmIntent?, acknowledged: String?, now: ClockSample): AlarmDecision {
    val projection = current?.let { projectRest(it.anchor, now) }
    if (current == null || current.generation.isBlank() || projection !is RestProjection.Ready)
        return AlarmDecision(retained?.generation?.takeIf { it.isNotBlank() }, null, null)
    // Re-anchoring on an unrelated committed event changes the observation,
    // not the generation or absolute monotonic deadline.
    fun deadline(a: RestAnchor): Long? {
        val max = 9007199254740991L
        if (a.bootId.isBlank() || a.elapsedMs !in 0..max ||
            a.remainingMs !in 0..(max - a.elapsedMs)) return null
        return a.elapsedMs + a.remainingMs
    }
    val currentDeadline = deadline(current.anchor)
    if (currentDeadline == null)
        return AlarmDecision(retained?.generation?.takeIf { it.isNotBlank() }, null, null)
    val same = retained != null && current.generation == retained.generation &&
        current.anchor.bootId == retained.anchor.bootId && currentDeadline == deadline(retained.anchor)
    return AlarmDecision(
        retained?.generation?.takeIf { !same && it.isNotBlank() },
        current.takeIf { !projection.due && !same },
        current.generation.takeIf { projection.due && it != acknowledged }
    )
}

// Claim-only API for consumers that need at-most-once arbitration.
// Never preclaim before deliverDue. A preclaim suppresses crash recovery.
interface AlarmAcknowledgements {
    fun read(): String?
    fun compareAndSwap(expected: String?, next: String): Boolean
}
fun claimDueAlarm(current: AlarmIntent?, callbackGeneration: String, now: ClockSample, store: AlarmAcknowledgements): Boolean {
    val previous = store.read()
    val due = reconcileAlarm(current, null, previous, now).due
    return due != null && due == callbackGeneration && store.compareAndSwap(previous, due)
}

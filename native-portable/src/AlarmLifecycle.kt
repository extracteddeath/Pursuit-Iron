package iron.portable

// Platform-neutral alarm intent. Caller must reconstruct the anchor and
// generation from authoritative workout replay, not an OS callback.
data class AlarmIntent(val generation: String, val anchor: RestAnchor)
data class AlarmDecision(val cancel: String?, val schedule: AlarmIntent?, val due: String?)
fun reconcileAlarm(current: AlarmIntent?, retained: AlarmIntent?, acknowledged: String?, now: ClockSample): AlarmDecision {
    val projection = current?.let { projectRest(it.anchor, now) }
    if (current == null || current.generation.isBlank() || projection !is RestProjection.Ready)
        return AlarmDecision(retained?.generation?.takeIf { it.isNotBlank() }, null, null)
    val same = current == retained
    return AlarmDecision(
        retained?.generation?.takeIf { !same && it.isNotBlank() },
        current.takeIf { !projection.due && !same },
        current.generation.takeIf { projection.due && it != acknowledged }
    )
}

// Durable compare-and-swap is provided by the eventual storage adapter.
// Only a winning acknowledgement may request notification delivery.
interface AlarmAcknowledgements {
    fun read(): String?
    fun compareAndSwap(expected: String?, next: String): Boolean
}
fun claimDueAlarm(current: AlarmIntent?, callbackGeneration: String, now: ClockSample, store: AlarmAcknowledgements): Boolean {
    val previous = store.read()
    val due = reconcileAlarm(current, null, previous, now).due
    return due != null && due == callbackGeneration && store.compareAndSwap(previous, due)
}

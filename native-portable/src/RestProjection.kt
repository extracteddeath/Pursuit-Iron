package iron.portable

// Pure JVM boundary; Android adapter supplies elapsedRealtime and boot identity.
// No wall-clock fallback, notification delivery, or workout mutation.
data class ClockSample(val bootId: String, val elapsedMs: Long)
data class RestAnchor(val bootId: String, val elapsedMs: Long, val remainingMs: Long)
sealed interface RestProjection {
    data class Ready(val remainingMs: Long, val due: Boolean): RestProjection
    data object ReviewRequired: RestProjection
}
fun projectRest(anchor: RestAnchor, now: ClockSample): RestProjection {
    val max = 9007199254740991L
    if (anchor.bootId.isBlank() || anchor.bootId != now.bootId ||
        anchor.elapsedMs !in 0..max || now.elapsedMs !in anchor.elapsedMs..max ||
        anchor.remainingMs !in 0..max) return RestProjection.ReviewRequired
    val remaining = (anchor.remainingMs - (now.elapsedMs - anchor.elapsedMs)).coerceAtLeast(0)
    return RestProjection.Ready(remaining, remaining == 0L)
}

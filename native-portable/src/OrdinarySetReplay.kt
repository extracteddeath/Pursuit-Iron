package iron.portable

// Deliberately narrow ordinary, pre-issued straight working-set projection.
// The caller must separately establish issuance authority and exclude stock-
// discovery, paired, strength, amplifier, omitted and supplemental rows.
// No mutation of persisted workouts, prescriptions, receipts or timers.
data class OrdinaryIssuedRow(val id: String, val unit: String)
data class SetActual(val loadHundredths: Long, val reps: Int, val rir: Int?, val unit: String, val rirSource: String? = null)
data class OrdinarySetEvent(val envelope: ReplayEventEnvelope, val rowId: String?, val actual: SetActual?,
    val before: SetActual? = null, val undoCorrectionId: String? = null)
data class OrdinarySetRow(val issued: OrdinaryIssuedRow, val status: String = "pending",
    val actual: SetActual? = null, val completedAt: Long? = null)
sealed interface OrdinarySetResult {
    data class Ready(val rows: List<OrdinarySetRow>): OrdinarySetResult
    data class Refused(val reason: String): OrdinarySetResult
}
fun replayOrdinarySets(snapshot: ReplayEnvelope, issued: List<OrdinaryIssuedRow>,
    events: List<OrdinarySetEvent>): OrdinarySetResult {
    fun refuse(reason: String) = OrdinarySetResult.Refused(reason)
    if (events.map { it.envelope } != snapshot.events) return refuse("EVENT_PAYLOAD_ENVELOPE_MISMATCH")
    val preflight = validateReplayEnvelope(snapshot, snapshot.lastEventAt)
    if (preflight is ReplayEnvelopeResult.Refused) return refuse(preflight.reason)
    if (issued.isEmpty() || issued.size > 5000 || issued.any { it.id.isBlank() || it.unit !in setOf("lb","kg") } ||
        issued.map { it.id }.toSet().size != issued.size) return refuse("INVALID_ORDINARY_ISSUANCE")
    val rows = issued.map { OrdinarySetRow(it) }.toMutableList()
    val indices = issued.mapIndexed { i, row -> row.id to i }.toMap()
    fun valid(a: SetActual?, unit: String) = a != null && a.loadHundredths in 0..500000 &&
        a.reps in 1..100 && (a.rir == null || a.rir in 0..10) && a.unit == unit &&
        (a.rirSource == null || a.rir != null && a.rirSource in setOf("reported","prefilled"))
    for ((position, event) in events.withIndex()) {
        val e = event.envelope
        val index = event.rowId?.let { indices[it] }
        val row = index?.let { rows[it] }
        when (e.type) {
            "complete" -> {
                if (row == null || row.status != "pending" || !valid(event.actual,row.issued.unit))
                    return refuse("INVALID_COMPLETION")
                rows[index!!] = row.copy(status="performed",actual=event.actual,completedAt=e.at)
            }
            "skip" -> {
                if (row == null || row.status != "pending") return refuse("INVALID_SKIP")
                rows[index!!] = row.copy(status="skipped",completedAt=e.at)
            }
            "undo" -> {
                if (row == null || row.status == "pending") return refuse("INVALID_UNDO")
                rows[index!!] = OrdinarySetRow(row.issued)
            }
            "edit_actual" -> {
                if (row == null || row.status != "performed" || !valid(event.actual,row.issued.unit))
                    return refuse("INVALID_ACTUAL_EDIT")
                rows[index!!] = row.copy(actual=event.actual)
            }
            "finish" -> {
                if (rows.any { it.status == "pending" }) return refuse("PENDING_ROWS_REQUIRE_RESOLUTION")
                if (rows.none { it.status == "performed" }) return refuse("NO_COMPLETED_WORK")
            }
            "correct_finished_actual" -> {
                if (event.undoCorrectionId != null) {
                    val prior = events.getOrNull(position-1)
                    if (prior == null || prior.envelope.type != "correct_finished_actual" ||
                        prior.undoCorrectionId != null || prior.envelope.id != event.undoCorrectionId ||
                        prior.rowId != event.rowId || prior.actual != event.before || prior.before != event.actual)
                        return refuse("HISTORY_UNDO_REQUIRES_LATEST_CORRECTION")
                }
                if (row == null || row.status != "performed") return refuse("HISTORY_CORRECTION_REQUIRES_SPECIALIZED_REVIEW")
                if (!valid(event.actual,row.issued.unit) || event.before != row.actual)
                    return refuse("STALE_OR_INVALID_HISTORY_CORRECTION")
                if (event.actual == row.actual) return refuse("HISTORY_CORRECTION_UNCHANGED")
                rows[index!!] = row.copy(actual=event.actual)
            }
            else -> return refuse("UNSUPPORTED_ORDINARY_SET_EVENT")
        }
    }
    return OrdinarySetResult.Ready(rows.toList())
}

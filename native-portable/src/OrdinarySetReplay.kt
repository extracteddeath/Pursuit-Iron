package iron.portable

// Deliberately narrow ordinary, pre-issued straight working-set projection.
// The caller must separately establish issuance authority and exclude stock-
// discovery, paired, strength, amplifier, omitted and supplemental rows.
// No durable mutation or receipt publication. Rest controls are limited to
// exact-source-v2 adjustment/dismissal, not controlled pause/recovery.
data class OrdinaryIssuedRow(val id: String, val unit: String, val slotId: String, val position: Int,
    val loadHundredths: Long, val reps: Int, val rir: Int?, val restSeconds: Int)
data class SetActual(val loadHundredths: Long, val reps: Int, val rir: Int?, val unit: String, val rirSource: String? = null)
data class OrdinarySetEvent(val envelope: ReplayEventEnvelope, val rowId: String?, val actual: SetActual?,
    val before: SetActual? = null, val undoCorrectionId: String? = null, val sourceRowId: String? = null,
    val startedAt: Long? = null, val expectedDeadline: Long? = null, val remainingSeconds: Int? = null)
data class OrdinarySetRow(val issued: OrdinaryIssuedRow, val status: String = "pending",
    val actual: SetActual? = null, val completedAt: Long? = null)
data class OrdinaryRestTimer(val sourceRowId: String, val startedAt: Long, val deadline: Long)
data class OrdinaryReceiptSet(val position: Int, val status: String, val loadHundredths: Long?, val reps: Int?, val rir: Int?)
data class OrdinaryReceiptCore(val slotId: String, val unit: String, val sessionRevision: Long,
    val completedAt: Long, val sets: List<OrdinaryReceiptSet>)
sealed interface OrdinarySetResult {
    data class Ready(val rows: List<OrdinarySetRow>, val timer: OrdinaryRestTimer?,
        val receiptCores: List<OrdinaryReceiptCore>): OrdinarySetResult
    data class Refused(val reason: String): OrdinarySetResult
}
fun replayOrdinarySets(snapshot: ReplayEnvelope, issued: List<OrdinaryIssuedRow>,
    events: List<OrdinarySetEvent>): OrdinarySetResult {
    fun refuse(reason: String) = OrdinarySetResult.Refused(reason)
    if (events.map { it.envelope } != snapshot.events) return refuse("EVENT_PAYLOAD_ENVELOPE_MISMATCH")
    val preflight = validateReplayEnvelope(snapshot, snapshot.lastEventAt)
    if (preflight is ReplayEnvelopeResult.Refused) return refuse(preflight.reason)
    if (issued.isEmpty() || issued.size > 5000 || issued.any { it.id.isBlank() || it.slotId.isBlank() || it.unit !in setOf("lb","kg") ||
        it.position !in 1..20 || it.loadHundredths !in 0..500000 || it.reps !in 1..100 ||
        (it.rir != null && it.rir !in 0..10) || it.restSeconds !in 0..900 } ||
        issued.map { it.id }.toSet().size != issued.size) return refuse("INVALID_ORDINARY_ISSUANCE")
    if (issued.groupBy { it.slotId }.values.any { group ->
        group.map { it.position } != (1..group.size).toList() || group.map { it.unit }.distinct().size != 1 })
        return refuse("INVALID_ORDINARY_ISSUANCE")
    var timer: OrdinaryRestTimer? = null
    var finishedAt: Long? = null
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
                timer = if (row.issued.restSeconds == 0) null else OrdinaryRestTimer(row.issued.id,e.at,e.at+row.issued.restSeconds*1000L)
            }
            "skip" -> {
                if (row == null || row.status != "pending") return refuse("INVALID_SKIP")
                rows[index!!] = row.copy(status="skipped",completedAt=e.at)
            }
            "undo" -> {
                if (row == null || row.status == "pending") return refuse("INVALID_UNDO")
                rows[index!!] = OrdinarySetRow(row.issued)
                if (timer?.sourceRowId == row.issued.id) timer = null
            }
            "edit_actual" -> {
                if (row == null || row.status != "performed" || !valid(event.actual,row.issued.unit))
                    return refuse("INVALID_ACTUAL_EDIT")
                rows[index!!] = row.copy(actual=event.actual)
            }
            "adjust_rest", "dismiss_rest" -> {
                val current = timer
                if (current == null || current.sourceRowId != event.sourceRowId ||
                    current.startedAt != event.startedAt || current.deadline != event.expectedDeadline)
                    return refuse(if (e.type == "adjust_rest") "STALE_REST_TIMER" else "STALE_REST_SOURCE")
                if (e.type == "dismiss_rest") timer = null
                else {
                    val seconds = event.remainingSeconds
                    if (seconds == null || seconds !in 0..900) return refuse("INVALID_REST_ADJUSTMENT")
                    timer = if (seconds == 0) null else current.copy(deadline=e.at+seconds*1000L)
                }
            }
            "finish" -> {
                if (rows.any { it.status == "pending" }) return refuse("PENDING_ROWS_REQUIRE_RESOLUTION")
                if (rows.none { it.status == "performed" }) return refuse("NO_COMPLETED_WORK")
                timer = null
                finishedAt = e.at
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
    // Preview only: core set positions and performance. Full receipt identity,
    // eligibility flags and publication still require a separate contract.
    val cores = if (finishedAt == null) emptyList() else rows.groupBy { it.issued.slotId }.map { (slot,group) ->
        OrdinaryReceiptCore(slot,group.first().issued.unit,snapshot.revision,finishedAt,
            group.map { row -> OrdinaryReceiptSet(row.issued.position,row.status,
                row.actual?.loadHundredths,row.actual?.reps,row.actual?.rir) })
    }
    return OrdinarySetResult.Ready(rows.toList(),timer,cores)
}

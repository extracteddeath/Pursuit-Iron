package iron.portable

// Deliberately narrow ordinary, pre-issued straight working-set projection.
// The caller must separately establish issuance authority and exclude stock-
// discovery, specialized strength, amplifier, omitted and supplemental rows.
// Pre-reviewed ordinary initial pairs are supported.
// No durable mutation or receipt publication. Supports ordinary controlled rest and reviewed recovery only.
data class OrdinaryIssuedRow(val id: String, val unit: String, val slotId: String, val position: Int,
    val loadHundredths: Long, val reps: Int, val rir: Int?, val restSeconds: Int,
    val activeSeconds: Int? = null, val liveIsolationEligible: Boolean = false)
data class SetActual(val loadHundredths: Long, val reps: Int, val rir: Int?, val unit: String, val rirSource: String? = null)
data class OrdinarySetEvent(val envelope: ReplayEventEnvelope, val rowId: String?, val actual: SetActual?,
    val before: SetActual? = null, val undoCorrectionId: String? = null, val sourceRowId: String? = null,
    val startedAt: Long? = null, val expectedDeadline: Long? = null, val remainingSeconds: Int? = null,
    val expectedTimerIdentity: String? = null, val control: String? = null,
    val recovery: OrdinaryRecovery? = null, val livePairChange: OrdinaryLivePairChange? = null)
data class OrdinaryLivePairChange(val action: String, val slotId: String, val approved: Boolean)
data class OrdinarySetRow(val issued: OrdinaryIssuedRow, val status: String = "pending",
    val actual: SetActual? = null, val completedAt: Long? = null)
data class OrdinaryRestControl(val maximumMs: Long, val pausedRemainingMs: Long?, val revision: Long)
data class OrdinaryRecovery(val status: String, val policyVersion: String, val workoutId: String,
    val revision: Long, val previousEventAt: Long, val at: Long, val timerIdentity: String?,
    val remainingMs: Long, val measuredElapsedTime: Boolean, val reason: String, val choice: String,
    val wallMs: Long, val approved: Boolean)
data class OrdinaryRestTimer(val sourceRowId: String, val startedAt: Long, val deadline: Long,
    val control: OrdinaryRestControl? = null, val executionGroupId: String? = null,
    val nextRowId: String? = null) {
    fun remaining(at: Long): Long = control?.pausedRemainingMs ?: (deadline-at).coerceAtLeast(0)
    fun identity(): String {
        val suffix = control?.let { ",{\"maximumMs\":" + it.maximumMs + ",\"pausedRemainingMs\":" + it.pausedRemainingMs + ",\"revision\":" + it.revision + "}" } ?: ""
        return "[" + jsonQuote(sourceRowId) + "," + startedAt + "," + deadline + "," + (executionGroupId?.let { jsonQuote(it) } ?: "null") + suffix + "]"
    }
}
internal fun jsonQuote(value: String): String = buildString {
    append('"')
    for (c in value) when(c) {
        '"' -> append("\\\"")
        '\\' -> append("\\\\")
        '\b' -> append("\\b")
        '\u000c' -> append("\\f")
        '\n' -> append("\\n")
        '\r' -> append("\\r")
        '\t' -> append("\\t")
        else -> if(c.code < 32) append("\\u"+c.code.toString(16).padStart(4,'0')) else append(c)
    }
    append('"')
}
data class OrdinaryReceiptSet(val position: Int, val status: String, val loadHundredths: Long?, val reps: Int?, val rir: Int?)
data class OrdinaryReceiptCore(val slotId: String, val unit: String, val sessionRevision: Long,
    val completedAt: Long, val sets: List<OrdinaryReceiptSet>)
sealed interface OrdinarySetResult {
    data class Ready(val rows: List<OrdinarySetRow>, val timer: OrdinaryRestTimer?,
        val receiptCores: List<OrdinaryReceiptCore>): OrdinarySetResult
    data class Refused(val reason: String): OrdinarySetResult
}
fun replayOrdinarySets(snapshot: ReplayEnvelope, issued: List<OrdinaryIssuedRow>,
    events: List<OrdinarySetEvent>, pairs: List<OrdinaryPair> = emptyList(), allowLiveSupersets: Boolean = false): OrdinarySetResult {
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
    if(pairs.any { it.unequalLive }) return refuse("INVALID_ORDINARY_PAIR_ISSUANCE")
    var groups = compileOrdinaryPairs(issued,pairs) ?: return refuse("INVALID_ORDINARY_PAIR_ISSUANCE")
    var timer: OrdinaryRestTimer? = null
    var finishedAt: Long? = null
    var retainedMaximum = 0L
    var previousAt = snapshot.issuedAt
    var recoveryReference: Long? = null
    val rows = issued.map { OrdinarySetRow(it) }.toMutableList()
    val indices = issued.mapIndexed { i, row -> row.id to i }.toMap()
    fun valid(a: SetActual?, unit: String) = a != null && a.loadHundredths in 0..500000 &&
        a.reps in 1..100 && (a.rir == null || a.rir in 0..10) && a.unit == unit &&
        (a.rirSource == null || a.rir != null && a.rirSource in setOf("reported","prefilled"))
    for ((position, event) in events.withIndex()) {
        val e = event.envelope
        val index = event.rowId?.let { indices[it] }
        val row = index?.let { rows[it] }
        val group = groups.firstOrNull { event.rowId in it.rowIds }
        val priorAt = previousAt
        previousAt = e.at
        when (e.type) {
            "edit_live_sequence" -> {
                val q=event.livePairChange
                if(q==null || !q.approved || event.rowId!=null || event.actual!=null) return refuse("EXPLICIT_LIVE_SEQUENCE_APPROVAL_REQUIRED")
                if(q.action!="add_superset") return refuse("UNSUPPORTED_NATIVE_LIVE_PAIR_CHANGE")
                val slots=issued.map { it.slotId }.distinct()
                val i=slots.indexOf(q.slotId)
                if(i<0 || i+1>=slots.size) return refuse("LIVE_ORDER_ADJACENT_SLOT_REQUIRED")
                val nextSlot=slots[i+1]
                val a=issued.filter { it.slotId==q.slotId }
                val b=issued.filter { it.slotId==nextSlot }
                if((a+b).any { !it.liveIsolationEligible } || rows.any { it.issued.slotId in listOf(q.slotId,nextSlot) && it.status!="pending" } ||
                    groups.any { it.pair.firstSlot in listOf(q.slotId,nextSlot) || it.pair.secondSlot in listOf(q.slotId,nextSlot) })
                    return refuse("LIVE_ORDER_PROTECTED_SLOT")
                if(!allowLiveSupersets) return refuse("LIVE_SUPERSETS_NOT_AUTHORIZED")
                if(!liveAlternationHasBenefit(a,b)) return refuse("LIVE_SUPERSET_RECOVERY_SCHEDULE_UNAVAILABLE")
                val p=OrdinaryPair("live-sequence:"+e.id,"superset",q.slotId,nextSlot,20,a.size!=b.size)
                groups=compileOrdinaryPairs(issued,groups.map { it.pair }+p) ?: return refuse("INVALID_ORDINARY_PAIR_ISSUANCE")
            }
            "complete" -> {
                if (row == null || row.status != "pending" || !valid(event.actual,row.issued.unit))
                    return refuse("INVALID_COMPLETION")
                if(!pairAllowsResolve(rows,groups,row)) return refuse("EXECUTION_GROUP_ORDER_REQUIRED")
                rows[index!!] = row.copy(status="performed",actual=event.actual,completedAt=e.at)
                retainedMaximum = row.issued.restSeconds*1000L
                timer = if(group != null) ordinaryPairTimer(rows,group,e.at,recoveryReference) else if (retainedMaximum == 0L) null else OrdinaryRestTimer(row.issued.id,e.at,e.at+retainedMaximum)
            }
            "skip" -> {
                if (row == null || row.status != "pending") return refuse("INVALID_SKIP")
                if(!pairAllowsResolve(rows,groups,row)) return refuse("EXECUTION_GROUP_ORDER_REQUIRED")
                rows[index!!] = row.copy(status="skipped",completedAt=e.at)
                if(group != null && timer?.executionGroupId == group.pair.id) timer = ordinaryPairTimer(rows,group,e.at,recoveryReference)
            }
            "undo" -> {
                if (row == null || row.status == "pending") return refuse("INVALID_UNDO")
                if(group != null && !pairAllowsUndo(rows,group,row)) return refuse("EXECUTION_GROUP_UNDO_REQUIRES_REVERSE_ORDER")
                rows[index!!] = OrdinarySetRow(row.issued)
                if (timer?.sourceRowId == row.issued.id) timer = null
                else if(group != null && timer?.executionGroupId == group.pair.id) timer = ordinaryPairTimer(rows,group,e.at,recoveryReference)
            }
            "edit_actual" -> {
                if (row == null || row.status != "performed" || !valid(event.actual,row.issued.unit))
                    return refuse("INVALID_ACTUAL_EDIT")
                rows[index!!] = row.copy(actual=event.actual)
            }
            "adjust_rest", "dismiss_rest" -> {
                val current = timer
                if (current == null || current.sourceRowId != event.sourceRowId ||
                    current.startedAt != event.startedAt || current.deadline != event.expectedDeadline ||
                    (current.control != null && current.identity() != event.expectedTimerIdentity))
                    return refuse(if (e.type == "adjust_rest") "STALE_REST_TIMER" else "STALE_REST_SOURCE")
                if (e.type == "adjust_rest" && current.executionGroupId != null) return refuse("STRUCTURED_REST_CHANGE_REQUIRES_REVIEW")
                if (e.type == "dismiss_rest") timer = null
                else {
                    val seconds = event.remainingSeconds
                    if (seconds == null || seconds !in 0..900) return refuse("INVALID_REST_ADJUSTMENT")
                    val ms = seconds*1000L
                    retainedMaximum = maxOf(retainedMaximum,ms)
                    timer = if (seconds == 0) null else current.copy(deadline=e.at+ms,
                        control=current.control?.let { OrdinaryRestControl(maxOf(it.maximumMs,ms),
                            if(it.pausedRemainingMs == null) null else ms,e.expectedRevision+1) })
                }
            }
            "control_rest" -> {
                val current = timer
                if (current == null || current.identity() != event.expectedTimerIdentity)
                    return refuse("STALE_REST_TIMER")
                if(current.executionGroupId != null) return refuse("STRUCTURED_REST_CHANGE_REQUIRES_REVIEW")
                val command = event.control
                if (command !in setOf("pause","resume","restart")) return refuse("INVALID_REST_CONTROL")
                val maximum = current.control?.maximumMs ?: retainedMaximum
                if(maximum !in 1..900000) return refuse("REST_MAXIMUM_UNRESOLVED")
                val remaining = current.remaining(e.at)
                val paused = current.control?.pausedRemainingMs != null
                if(command == "pause" && (paused || remaining <= 0) || command == "resume" && !paused)
                    return refuse("REST_CONTROL_STATE_CHANGED")
                val ms = if(command == "restart") maximum else remaining
                if(ms !in 1..maximum) return refuse("REST_CONTROL_RANGE")
                val hold = command == "pause" || command == "restart" && paused
                timer = current.copy(deadline=e.at+ms,control=OrdinaryRestControl(maximum,
                    if(hold) ms else null,e.expectedRevision+1))
            }
            "recover_clock" -> {
                val q = event.recovery
                val current = timer
                val remaining = current?.remaining(priorAt) ?: 0L
                if(q == null || !q.approved || q.status != "workout_clock_recovery_review" ||
                    q.policyVersion != "clock-recovery-v1" || q.workoutId != snapshot.workoutId ||
                    q.revision != e.expectedRevision || q.previousEventAt != priorAt || q.at != e.at ||
                    q.timerIdentity != current?.identity() || q.remainingMs != remaining ||
                    remaining !in 0..900000 || q.measuredElapsedTime ||
                    q.reason !in setOf("LEGACY_CLOCK_ANCHOR_MISSING","CLOCK_TIMEBASE_CHANGED_REVIEW_REQUIRED","MONOTONIC_CLOCK_ROLLBACK") ||
                    q.choice !in setOf("restart_remaining","dismiss_countdown") ||
                    q.wallMs !in 1..(9007199254740991L-900000) || e.at != maxOf(priorAt,q.wallMs))
                    return refuse("INVALID_CLOCK_RECOVERY_EVENT")
                if(q.choice == "dismiss_countdown" && current?.executionGroupId != null && current.nextRowId != null)
                    return refuse("PENDING_GROUP_REST_REQUIRES_RESTART")
                recoveryReference = e.at
                timer = if(q.choice == "restart_remaining" && current != null && remaining > 0)
                    current.copy(startedAt=e.at,deadline=e.at+remaining,
                        control=current.control?.copy(revision=e.expectedRevision+1)) else null
                retainedMaximum = timer?.control?.maximumMs ?: remaining
            }
            "pause_workout_duration", "resume_workout_duration", "reset_workout_duration" -> {
                if(event.rowId != null || event.actual != null) return refuse("INVALID_WORKOUT_DURATION_CONTROL")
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

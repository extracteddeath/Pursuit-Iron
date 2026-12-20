package iron.portable

// Composition of the existing ordinary and planned slot projections. Global
// event order is validated before routing. Local revisions are derived, never
// accepted from the caller. Only initial ordinary sequential groups are supported.
data class PlannedSlot(val type: String, val stock: List<Long>)
data class ComposedExtension(val slotId: String, val stage: AmplifierStage)
sealed interface ComposedAmplifierResult {
    data class Ready(val rows: List<OrdinarySetRow>, val extensions: List<ComposedExtension>,
        val resolutions: Map<String,String>, val timer: OrdinaryRestTimer?, val finished: Boolean): ComposedAmplifierResult
    data class Refused(val reason: String): ComposedAmplifierResult
}
private data class FocusRow(val id: String, val slot: String, val status: String, val at: Long?,
    val restAfter: Int, val extensionRestBefore: Int? = null)
fun replayComposedAmplifiers(snapshot: ReplayEnvelope, issued: List<OrdinaryIssuedRow>,
    planned: Map<String,PlannedSlot>, pairs: List<OrdinaryPair>, events: List<PlannedWorkoutEvent>): ComposedAmplifierResult {
    fun refuse(reason: String) = ComposedAmplifierResult.Refused(reason)
    if(events.map { it.event.envelope }!=snapshot.events) return refuse("EVENT_PAYLOAD_ENVELOPE_MISMATCH")
    val envelope=validateReplayEnvelope(snapshot,snapshot.lastEventAt)
    if(envelope is ReplayEnvelopeResult.Refused) return refuse(envelope.reason)
    val initial=ReplayEnvelope(snapshot.workoutId,snapshot.issuedAt,0,snapshot.issuedAt,"active",emptyList())
    val initialRows=replayOrdinarySets(initial,issued,emptyList())
    if(initialRows is OrdinarySetResult.Refused) return refuse(initialRows.reason)
    if(pairs.any { it.kind!="ordered_sequence" } || planned.keys.any { key -> issued.none { it.slotId==key } })
        return refuse("INVALID_COMPOSED_AMPLIFIER_ISSUANCE")
    val groups=compileOrdinaryPairs(issued,pairs) ?: return refuse("INVALID_ORDINARY_PAIR_ISSUANCE")
    val slots=issued.groupBy { it.slotId }
    val histories=slots.keys.associateWith { mutableListOf<PlannedWorkoutEvent>() }
    val bases=slots.mapValues { (_,rs) -> rs.map { OrdinarySetRow(it) } }.toMutableMap()
    val extensions=mutableMapOf<String,List<AmplifierStage>>()
    val resolutions=mutableMapOf<String,String>()
    var timer: OrdinaryRestTimer?=null
    var finished=false
    var recoveryReference=0L
    var previousAt=snapshot.issuedAt
    fun extId(slot: String, stage: Int) = "["+jsonQuote(slot)+",\"extension\","+stage+"]"
    fun focus(slot: String): List<FocusRow> {
        val rs=bases.getValue(slot)
        return rs.flatMap { r ->
            val out=mutableListOf(FocusRow(r.issued.id,slot,r.status,r.completedAt,r.issued.restSeconds))
            if(r.issued.id==rs.last().issued.id) {
                for(s in extensions[slot].orEmpty()) out.add(FocusRow(extId(slot,s.stage),slot,s.status,s.completedAt,
                    r.issued.restSeconds,s.restBeforeSeconds))
            }
            out
        }
    }
    fun groupFocus(g: CompiledOrdinaryPair) = focus(g.pair.firstSlot)+focus(g.pair.secondSlot)
    fun groupTimer(g: CompiledOrdinaryPair, at: Long): OrdinaryRestTimer? {
        val rs=groupFocus(g)
        val source=rs.lastOrNull { it.status=="performed" } ?: return null
        val next=rs.firstOrNull { it.status=="pending" }
        val rest=next?.extensionRestBefore ?: source.restAfter
        val start=maxOf(source.at!!,recoveryReference)
        val deadline=start+rest*1000L
        return if(deadline>at) OrdinaryRestTimer(source.id,start,deadline,executionGroupId=g.pair.id,nextRowId=next?.id) else null
    }
    for(p in events) {
        val e=p.event.envelope
        val priorAt=previousAt
        previousAt=e.at
        // Recovery belongs to the global event stream, not a slot-local
        // history. Preserve measured remainder but never grant the gap.
        if(e.type=="recover_clock") {
            val q=p.event.recovery
            val current=timer
            val remaining=current?.remaining(priorAt) ?: 0L
            if(q==null || !q.approved || q.status!="workout_clock_recovery_review" ||
                q.policyVersion!="clock-recovery-v1" || q.workoutId!=snapshot.workoutId ||
                q.revision!=e.expectedRevision || q.previousEventAt!=priorAt || q.at!=e.at ||
                q.timerIdentity!=current?.identity() || q.remainingMs!=remaining ||
                remaining !in 0..900000 || q.measuredElapsedTime ||
                q.reason !in setOf("LEGACY_CLOCK_ANCHOR_MISSING","CLOCK_TIMEBASE_CHANGED_REVIEW_REQUIRED","MONOTONIC_CLOCK_ROLLBACK") ||
                q.choice !in setOf("restart_remaining","dismiss_countdown") ||
                q.wallMs !in 1..(9007199254740991L-900000) || e.at!=maxOf(priorAt,q.wallMs))
                return refuse("INVALID_CLOCK_RECOVERY_EVENT")
            if(q.choice=="dismiss_countdown" && extensions.values.flatten().any { it.status=="pending" })
                return refuse("PENDING_EXTENSION_REST_REQUIRES_RESTART")
            if(q.choice=="dismiss_countdown" && current?.executionGroupId!=null && current.nextRowId!=null)
                return refuse("PENDING_GROUP_REST_REQUIRES_RESTART")
            recoveryReference=e.at
            timer=if(q.choice=="restart_remaining" && current!=null && remaining>0)
                current.copy(startedAt=e.at,deadline=e.at+remaining) else null
            continue
        }
        if(e.type=="finish") {
            if(slots.keys.flatMap { focus(it) }.any { it.status=="pending" }) return refuse("PENDING_ROWS_REQUIRE_RESOLUTION")
            if(bases.values.flatten().none { it.status=="performed" }) return refuse("NO_COMPLETED_WORK")
            finished=true;timer=null;continue
        }
        if(e.type !in setOf("complete","skip","undo","edit_actual","stop_extensions"))
            return refuse("UNSUPPORTED_COMPOSED_AMPLIFIER_EVENT")
        val row=slots.keys.flatMap { focus(it) }.firstOrNull { it.id==p.event.rowId }
            ?: return refuse(when(e.type) {"complete"->"INVALID_COMPLETION";"skip"->"INVALID_SKIP";"undo"->"INVALID_UNDO";"edit_actual"->"INVALID_ACTUAL_EDIT";else->"INVALID_EXTENSION_STOP"})
        val group=groups.firstOrNull { row.slot in listOf(it.pair.firstSlot,it.pair.secondSlot) }
        val active=groups.firstOrNull { g -> groupFocus(g).let { rs -> rs.any { it.status!="pending" } && rs.any { it.status=="pending" } } }
        if(e.type in setOf("complete","skip","stop_extensions") && row.status=="pending") {
            if((active!=null && active!=group) || (group!=null && groupFocus(group).firstOrNull { it.status=="pending" }?.id!=row.id))
                return refuse(if(e.type=="stop_extensions") "INVALID_EXTENSION_STOP_ORDER" else "EXECUTION_GROUP_ORDER_REQUIRED")
            if(e.type=="complete" && row.extensionRestBefore==null && extensions.values.flatten().any { it.status=="pending" })
                return refuse("PENDING_EXTENSIONS_REQUIRE_RESOLUTION")
        }
        if(e.type=="undo" && row.status!="pending" && group!=null &&
            groupFocus(group).dropWhile { it.id!=row.id }.drop(1).any { it.status!="pending" })
            return refuse("EXECUTION_GROUP_UNDO_REQUIRES_REVERSE_ORDER")
        val history=histories.getValue(row.slot)
        history.add(p.copy(event=p.event.copy(envelope=e.copy(expectedRevision=history.size.toLong()))))
        val local=ReplayEnvelope(snapshot.workoutId,snapshot.issuedAt,history.size.toLong(),e.at,"active",history.map { it.event.envelope })
        val config=planned[row.slot]
        val localTimer: OrdinaryRestTimer?
        if(config!=null) {
            val result=replayPlannedAmplifierWorkout(local,slots.getValue(row.slot),config.type,config.stock,history)
            if(result is PlannedWorkoutResult.Refused) return refuse(result.reason)
            result as PlannedWorkoutResult.Ready
            bases[row.slot]=result.baseRows;extensions[row.slot]=result.stages
            if(result.extensionResolution==null) resolutions.remove(row.slot) else resolutions[row.slot]=result.extensionResolution
            localTimer=result.timer
        } else {
            val result=replayOrdinarySets(local,slots.getValue(row.slot),history.map { it.event })
            if(result is OrdinarySetResult.Refused) return refuse(result.reason)
            result as OrdinarySetResult.Ready
            bases[row.slot]=result.rows;localTimer=result.timer
        }
        when(e.type) {
            "complete" -> timer=if(group!=null) groupTimer(group,e.at) else localTimer
            "skip" -> if(group!=null && timer?.executionGroupId==group.pair.id) timer=groupTimer(group,e.at)
            "undo" -> if(timer?.sourceRowId==row.id) timer=null
                else if(group!=null && timer?.executionGroupId==group.pair.id) timer=groupTimer(group,e.at)
            "stop_extensions" -> if(group!=null) timer=groupTimer(group,e.at)
                else {
                    val source=focus(row.slot).lastOrNull { it.status=="performed" }
                    if(source!=null && (timer==null || timer?.sourceRowId==source.id)) {
                        val reference=maxOf(source.at!!,recoveryReference)
                        timer=if(source.restAfter==0) null else OrdinaryRestTimer(source.id,reference,reference+source.restAfter*1000L)
                    }
                }
        }
    }
    return ComposedAmplifierResult.Ready(slots.keys.flatMap { bases.getValue(it) },
        slots.keys.flatMap { slot -> extensions[slot].orEmpty().map { ComposedExtension(slot,it) } },resolutions.toMap(),timer,finished)
}

package iron.portable

// Integrates ordinary base events and planned extension events for a
// single issued ordinary slot. No paired, manual, edited prescription,
// or clock-recovery payloads in this first integrated contract.
data class PlannedWorkoutEvent(val event: OrdinarySetEvent, val adverse: Boolean = false)
sealed interface PlannedWorkoutResult {
    data class Ready(val baseRows: List<OrdinarySetRow>, val stages: List<AmplifierStage>,
        val extensionResolution: String?, val timer: OrdinaryRestTimer?, val finished: Boolean): PlannedWorkoutResult
    data class Refused(val reason: String): PlannedWorkoutResult
}
fun replayPlannedAmplifierWorkout(snapshot: ReplayEnvelope, issued: List<OrdinaryIssuedRow>,
    type: String, stock: List<Long>, events: List<PlannedWorkoutEvent>): PlannedWorkoutResult {
    fun refuse(reason: String) = PlannedWorkoutResult.Refused(reason)
    if(events.map { it.event.envelope } != snapshot.events) return refuse("EVENT_PAYLOAD_ENVELOPE_MISMATCH")
    val check=validateReplayEnvelope(snapshot,snapshot.lastEventAt)
    if(check is ReplayEnvelopeResult.Refused) return refuse(check.reason)
    if(issued.isEmpty() || issued.map { it.slotId }.distinct().size!=1) return refuse("INVALID_AMPLIFIER_WORKOUT_ISSUANCE")
    val slot=issued.first().slotId
    val unit=issued.first().unit
    val baseId=issued.last().id
    val baseRest=issued.last().restSeconds*1000L
    fun extensionId(stage: Int) = "["+jsonQuote(slot)+",\"extension\","+stage+"]"
    val initial=ReplayEnvelope(snapshot.workoutId,snapshot.issuedAt,0,snapshot.issuedAt,"active",emptyList())
    val initialRows=replayOrdinarySets(initial,issued,emptyList())
    if(initialRows is OrdinarySetResult.Refused) return refuse(initialRows.reason)
    var rows=(initialRows as OrdinarySetResult.Ready).rows
    var stages=emptyList<AmplifierStage>()
    var resolution: String?=null
    var timer: OrdinaryRestTimer?=null
    var finished=false
    val baseEvents=mutableListOf<OrdinarySetEvent>()
    val adverse=mutableMapOf<String,Boolean>()
    val extensions=mutableListOf<AmplifierEvent>()
    fun refresh(): AmplifierResult {
        return replayPlannedAmplifier(type,unit,stock,rows.map {
            AmplifierBase(it.issued.position,it.status,it.actual,adverse[it.issued.id]==true)
        },rows.last().completedAt!!,extensions)
    }
    for(p in events) {
        val event=p.event
        val e=event.envelope
        val row=rows.firstOrNull { it.issued.id==event.rowId }
        val extension=stages.firstOrNull { extensionId(it.stage)==event.rowId }
        if(e.type=="finish") {
            if(rows.any { it.status=="pending" } || stages.any { it.status=="pending" }) return refuse("PENDING_ROWS_REQUIRE_RESOLUTION")
            if(rows.none { it.status=="performed" }) return refuse("NO_COMPLETED_WORK")
            finished=true;timer=null;continue
        }
        if(extension!=null) {
            when(e.type) {
                "skip" -> return refuse(if(extension.status=="pending") "USE_STOP_EXTENSIONS" else "INVALID_SKIP")
                "undo" -> return refuse(if(extension.status=="pending") "INVALID_UNDO" else "EXTENSION_CORRECTION_REQUIRES_REVIEW")
                "edit_actual" -> return refuse(if(extension.status=="performed") "EXTENSION_CORRECTION_REQUIRES_REVIEW" else "INVALID_ACTUAL_EDIT")
                "complete" -> if(extension.status!="pending") return refuse("INVALID_COMPLETION")
                "stop_extensions" -> if(extension.status!="pending") return refuse("INVALID_EXTENSION_STOP")
                else -> return refuse("UNSUPPORTED_AMPLIFIER_WORKOUT_EVENT")
            }
            extensions.add(AmplifierEvent(extension.stage,e.type,e.at,event.actual,p.adverse))
            val result=refresh()
            if(result is AmplifierResult.Refused) return refuse(result.reason)
            stages=(result as AmplifierResult.Ready).stages
            if(e.type=="complete") {
                val rest=if(stages.any { it.status=="pending" }) stages.first { it.status=="pending" }.restBeforeSeconds*1000L else baseRest
                timer=if(rest==0L) null else OrdinaryRestTimer(extensionId(extension.stage),e.at,e.at+rest)
            } else {
                val performed=stages.lastOrNull { it.status=="performed" }
                val id=performed?.let { extensionId(it.stage) } ?: baseId
                val at=performed?.completedAt ?: rows.last().completedAt!!
                if(timer==null || timer?.sourceRowId==id)
                    timer=if(baseRest==0L) null else OrdinaryRestTimer(id,at,at+baseRest)
            }
            continue
        }
        if(e.type=="stop_extensions") return refuse("INVALID_EXTENSION_STOP")
        if(e.type !in setOf("complete","skip","undo","edit_actual")) return refuse("UNSUPPORTED_AMPLIFIER_WORKOUT_EVENT")
        if(e.type=="complete" && row?.status=="pending" && stages.any { it.status=="pending" })
            return refuse("PENDING_EXTENSIONS_REQUIRE_RESOLUTION")
        if(row!=null && stages.isNotEmpty()) {
            if(e.type=="edit_actual" && row.status=="performed") return refuse("EXTENSION_CORRECTION_REQUIRES_REVIEW")
            if(e.type=="undo" && row.status!="pending") {
                if(row.issued.id!=baseId) return refuse("EXTENSION_EXPOSURE_PROTECTS_WORK")
                if(stages.any { it.status!="pending" }) return refuse("RESOLVED_EXTENSION_PROTECTS_BASE")
            }
        }
        // The ordinary reducer is reused on a contiguous base-only event
        // prefix. Extension events cannot precede an accepted base edit.
        if(extensions.isNotEmpty()) return refuse("UNSUPPORTED_AMPLIFIER_WORKOUT_EVENT")
        baseEvents.add(event)
        val prefix=ReplayEnvelope(snapshot.workoutId,snapshot.issuedAt,baseEvents.size.toLong(),e.at,"active",
            baseEvents.map { it.envelope })
        val result=replayOrdinarySets(prefix,issued,baseEvents)
        if(result is OrdinarySetResult.Refused) return refuse(result.reason)
        result as OrdinarySetResult.Ready
        rows=result.rows;timer=result.timer
        if(e.type=="complete" || e.type=="edit_actual") adverse[event.rowId!!]=p.adverse
        if(e.type=="undo") adverse.remove(event.rowId)
        if(e.type=="undo" && event.rowId==baseId) { stages=emptyList();resolution=null }
        if(e.type=="complete" && event.rowId==baseId) {
            val amp=refresh()
            if(amp is AmplifierResult.Refused) return refuse(amp.reason)
            amp as AmplifierResult.Ready
            stages=amp.stages;resolution=amp.reason
            if(stages.isNotEmpty()) {
                val rest=stages.first().restBeforeSeconds*1000L
                timer=if(rest==0L) null else OrdinaryRestTimer(baseId,e.at,e.at+rest)
            }
        }
    }
    return PlannedWorkoutResult.Ready(rows,stages,resolution,timer,finished)
}

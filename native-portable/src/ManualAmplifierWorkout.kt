package iron.portable

// Single pre-reviewed ordinary slot: replay the actual manual activation
// event, then execute its immutable extension prescription. No writes or
// progression authority; receipt cores are separate from straight dose.
data class ManualExtensionReceiptCore(val workoutId:String,val slotId:String,val baseRowId:String,
    val baseReceiptId:String,val techniqueType:String,val manualAmplifier:Boolean,val stage:AmplifierStage)
sealed interface ManualWorkoutResult {
    data class Ready(val baseRows:List<OrdinarySetRow>,val stages:List<AmplifierStage>,
        val timer:OrdinaryRestTimer?,val finished:Boolean,val receipt:OrdinaryReceiptCore?,
        val extensionReceipts:List<ManualExtensionReceiptCore>):ManualWorkoutResult
    data class Refused(val reason:String):ManualWorkoutResult
}
fun replayManualAmplifierWorkout(snapshot:ReplayEnvelope,issued:List<OrdinaryIssuedRow>,
    prefix:List<PlannedWorkoutEvent>,command:ReplayEventEnvelope,approved:Boolean,
    review:ManualActivationReview,tail:List<PlannedWorkoutEvent>):ManualWorkoutResult {
    fun refuse(reason:String)=ManualWorkoutResult.Refused(reason)
    if(snapshot.events!=prefix.map { it.event.envelope }+listOf(command)+tail.map { it.event.envelope })
        return refuse("EVENT_PAYLOAD_ENVELOPE_MISMATCH")
    val envelope=validateReplayEnvelope(snapshot,snapshot.lastEventAt)
    if(envelope is ReplayEnvelopeResult.Refused) return refuse(envelope.reason)
    val prior=ReplayEnvelope(snapshot.workoutId,snapshot.issuedAt,prefix.size.toLong(),
        prefix.lastOrNull()?.event?.envelope?.at ?: snapshot.issuedAt,"active",prefix.map { it.event.envelope })
    val activation=reviewManualActivation(prior,issued,prefix,command,approved,review)
    if(activation is ManualActivationResult.Refused) return refuse(activation.reason)
    activation as ManualActivationResult.Ready
    val ordinary=replayOrdinarySets(prior,issued,prefix.map { it.event })
    if(ordinary is OrdinarySetResult.Refused) return refuse(ordinary.reason)
    ordinary as OrdinarySetResult.Ready
    val rows=ordinary.rows
    val base=rows.last()
    val baseId=base.issued.id
    val slot=base.issued.slotId
    val unit=base.issued.unit
    val baseAt=base.completedAt!!
    val rest=base.issued.restSeconds*1000L
    fun id(stage:Int)="["+jsonQuote(slot)+",\"extension\","+stage+"]"
    val adverse=mutableMapOf<String,Boolean>()
    for(p in prefix) {
        val row=p.event.rowId ?: continue
        if(p.event.envelope.type in setOf("complete","edit_actual")) adverse[row]=p.adverse
        if(p.event.envelope.type=="undo") adverse.remove(row)
    }
    val bases=rows.map { AmplifierBase(it.issued.position,it.status,it.actual,adverse[it.issued.id]==true) }
    val execution=mutableListOf<AmplifierEvent>()
    var stages=activation.stages
    var timer:OrdinaryRestTimer?=activation.timer
    var previousAt=command.at
    var recoveryReference=0L
    var finishedAt:Long?=null
    for(p in tail) {
        val event=p.event;val e=event.envelope
        val priorAt=previousAt;previousAt=e.at
        if(e.type=="recover_clock") {
            val q=event.recovery;val current=timer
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
            if(q.choice=="dismiss_countdown" && stages.any { it.status=="pending" })
                return refuse("PENDING_EXTENSION_REST_REQUIRES_RESTART")
            recoveryReference=e.at
            timer=if(q.choice=="restart_remaining" && current!=null && remaining>0)
                current.copy(startedAt=e.at,deadline=e.at+remaining) else null
            continue
        }
        if(e.type=="finish") {
            if(stages.any { it.status=="pending" }) return refuse("PENDING_ROWS_REQUIRE_RESOLUTION")
            finishedAt=e.at;timer=null;continue
        }
        if(e.type=="start_manual_amplifier") return refuse("MANUAL_AMPLIFIER_REQUIRES_CURRENT_CLEAN_FINAL_SET")
        val row=rows.firstOrNull { it.issued.id==event.rowId }
        val stage=stages.firstOrNull { id(it.stage)==event.rowId }
        if(row!=null) return refuse(when(e.type) {
            "undo" -> if(row.issued.id==baseId) "RESOLVED_EXTENSION_PROTECTS_BASE" else "EXTENSION_EXPOSURE_PROTECTS_WORK"
            "edit_actual" -> "EXTENSION_CORRECTION_REQUIRES_REVIEW"
            "complete" -> "INVALID_COMPLETION"
            "skip" -> "INVALID_SKIP"
            "stop_extensions" -> "INVALID_EXTENSION_STOP"
            else -> "UNSUPPORTED_MANUAL_WORKOUT_EVENT"
        })
        if(stage==null) return refuse(when(e.type) {
            "complete" -> "INVALID_COMPLETION";"skip" -> "INVALID_SKIP";"undo" -> "INVALID_UNDO"
            "edit_actual" -> "INVALID_ACTUAL_EDIT";"stop_extensions" -> "INVALID_EXTENSION_STOP"
            else -> "UNSUPPORTED_MANUAL_WORKOUT_EVENT"
        })
        when(e.type) {
            "skip" -> return refuse(if(stage.status=="pending") "USE_STOP_EXTENSIONS" else "INVALID_SKIP")
            "undo" -> return refuse(if(stage.status=="pending") "INVALID_UNDO" else "EXTENSION_CORRECTION_REQUIRES_REVIEW")
            "edit_actual" -> return refuse(if(stage.status=="performed") "EXTENSION_CORRECTION_REQUIRES_REVIEW" else "INVALID_ACTUAL_EDIT")
            "complete" -> if(stage.status!="pending") return refuse("INVALID_COMPLETION")
            "stop_extensions" -> if(stage.status!="pending") return refuse("INVALID_EXTENSION_STOP")
            else -> return refuse("UNSUPPORTED_MANUAL_WORKOUT_EVENT")
        }
        execution.add(AmplifierEvent(stage.stage,e.type,e.at,event.actual,p.adverse))
        val projected=replayPlannedAmplifier(review.protocol.type,unit,review.stock,bases,baseAt,execution)
        if(projected is AmplifierResult.Refused) return refuse(projected.reason)
        stages=(projected as AmplifierResult.Ready).stages
        if(e.type=="complete") {
            val ms=stages.firstOrNull { it.status=="pending" }?.restBeforeSeconds?.times(1000L) ?: rest
            timer=if(ms==0L) null else OrdinaryRestTimer(id(stage.stage),e.at,e.at+ms)
        } else {
            val last=stages.lastOrNull { it.status=="performed" }
            val source=last?.let { id(it.stage) } ?: baseId
            val at=maxOf(last?.completedAt ?: baseAt,recoveryReference)
            if(timer==null || timer?.sourceRowId==source)
                timer=if(rest==0L) null else OrdinaryRestTimer(source,at,at+rest)
        }
    }
    val receipt=finishedAt?.let { at -> OrdinaryReceiptCore(slot,unit,snapshot.revision,at,rows.map {
        OrdinaryReceiptSet(it.issued.position,it.status,it.actual?.loadHundredths,it.actual?.reps,it.actual?.rir)
    }) }
    val baseReceiptId="["+jsonQuote(snapshot.workoutId)+","+jsonQuote(baseId)+","+baseAt+"]"
    val extensionReceipts=if(receipt==null) emptyList() else stages.map {
        ManualExtensionReceiptCore(snapshot.workoutId,slot,baseId,baseReceiptId,review.protocol.type,true,it)
    }
    return ManualWorkoutResult.Ready(rows,stages,timer,finishedAt!=null,receipt,extensionReceipts)
}

package iron.portable

// Narrow activation boundary for a pre-reviewed ordinary single slot.
// Catalog eligibility and inventory resolution are required upstream.
// This produces a read-only activation projection, never a persisted write.
data class ManualProtocolStage(val stage:Int,val min:Int,val max:Int,val rest:Int,val active:Int,val permille:Int,val rom:String)
data class ManualProtocol(val type:String,val policy:String,val appliesTo:String,val extraSeconds:Int,
    val additionalWorkingSets:Int,val extraDoseCredit:Int,val fatigue:Int,val stop:Boolean,val stages:List<ManualProtocolStage>)
data class ManualActivationReview(val status:String,val policy:String,val workoutId:String,val revision:Long,
    val slotId:String,val baseRowId:String,val protocol:ManualProtocol,val unit:String,val stock:List<Long>,
    val beforeSeconds:Int,val afterSeconds:Int,val maximumSeconds:Int,val workingSets:Int,val fatigue:Int)
sealed interface ManualActivationResult {
    data class Ready(val stages:List<AmplifierStage>,val timer:OrdinaryRestTimer):ManualActivationResult
    data class Refused(val reason:String):ManualActivationResult
}
fun reviewManualActivation(snapshot:ReplayEnvelope,issued:List<OrdinaryIssuedRow>,
    events:List<PlannedWorkoutEvent>,command:ReplayEventEnvelope,approved:Boolean,review:ManualActivationReview):ManualActivationResult {
    fun refuse(reason:String)=ManualActivationResult.Refused(reason)
    if(!approved) return refuse("EXPLICIT_MANUAL_AMPLIFIER_APPROVAL_REQUIRED")
    if(command.workoutId!=snapshot.workoutId || command.expectedRevision!=snapshot.revision) return refuse("STALE_SESSION_REVISION")
    if(command.type!="start_manual_amplifier" || command.id.isBlank() || command.id.length>160 ||
        snapshot.events.any { it.id==command.id } || command.at !in snapshot.lastEventAt..(9007199254740991L-900000))
        return refuse("INVALID_MANUAL_AMPLIFIER_COMMAND")
    if(snapshot.status!="active" || issued.isEmpty() || issued.map { it.slotId }.distinct().size!=1)
        return refuse("MANUAL_AMPLIFIER_REQUIRES_CURRENT_CLEAN_FINAL_SET")
    if(events.any { it.event.envelope.type !in setOf("complete","skip","undo","edit_actual","recover_clock","adjust_rest","dismiss_rest","control_rest","pause_workout_duration","resume_workout_duration","reset_workout_duration") })
        return refuse("MANUAL_AMPLIFIER_REQUIRES_CURRENT_CLEAN_FINAL_SET")
    val result=replayOrdinarySets(snapshot,issued,events.map { it.event })
    if(result is OrdinarySetResult.Refused) return refuse(result.reason)
    result as OrdinarySetResult.Ready
    val base=result.rows.last()
    val timer=result.timer
    val lastRecovery=events.indexOfLast { it.event.envelope.type=="recover_clock" }
    val completion=events.indexOfLast { it.event.envelope.type=="complete" && it.event.rowId==base.issued.id }
    val recoveryValid=lastRecovery<0 || (completion>lastRecovery &&
        events[completion].event.envelope.at>events[lastRecovery].event.envelope.at &&
        events[completion].event.envelope.at==base.completedAt && events[completion].event.actual==base.actual &&
        events.drop(completion+1).none { it.event.rowId==base.issued.id && it.event.envelope.type in setOf("edit_actual","undo","skip","complete") })
    if(review.status!="manual_amplifier_review" || review.policy!="manual-amplifier-v1" ||
        review.workoutId!=snapshot.workoutId || review.revision!=snapshot.revision ||
        review.slotId!=base.issued.slotId || review.baseRowId!=base.issued.id ||
        base.completedAt==null || timer==null || timer.sourceRowId!=base.issued.id ||
        timer.startedAt!=base.completedAt || timer.control!=null ||
        timer.deadline!=base.completedAt+base.issued.restSeconds*1000L || !recoveryValid ||
        result.rows.any { it.issued.id!=base.issued.id && it.status=="performed" && it.completedAt!!>base.completedAt })
        return refuse("MANUAL_AMPLIFIER_REQUIRES_CURRENT_CLEAN_FINAL_SET")
    val p=review.protocol
    val expected=when(p.type) {
        "myo_reps" -> (1..3).map { ManualProtocolStage(it,3,5,20,20,1000,"full") }
        "drop_set" -> listOf(800,600).mapIndexed { i,v -> ManualProtocolStage(i+1,6,10,10,35,v,"full") }
        "lengthened_partials" -> listOf(ManualProtocolStage(1,4,6,0,25,1000,"lengthened_partial"))
        else -> emptyList()
    }
    if(expected.isEmpty() || p.policy!="explicit-extension-v1" || p.appliesTo!="last_working_set" ||
        p.stages!=expected || !p.stop || p.additionalWorkingSets!=0 || p.extraDoseCredit!=0 ||
        p.fatigue!=expected.size || p.extraSeconds!=expected.sumOf { it.rest+it.active } ||
        review.unit!=base.actual?.unit || review.stock.isEmpty() || review.stock!=review.stock.distinct().sorted() ||
        review.stock.any { it !in 0..500000 } || review.beforeSeconds !in 1..86400 ||
        review.afterSeconds!=review.beforeSeconds+p.extraSeconds || review.maximumSeconds !in review.afterSeconds..86400 ||
        review.workingSets !in 1..3600 || review.fatigue!=p.fatigue)
        return refuse("MANUAL_AMPLIFIER_AUDIT_REQUIRED")
    val adverse=mutableMapOf<String,Boolean>()
    for(e in events) {
        val id=e.event.rowId ?: continue
        if(e.event.envelope.type in setOf("complete","edit_actual")) adverse[id]=e.adverse
        if(e.event.envelope.type=="undo") adverse.remove(id)
    }
    val projected=replayPlannedAmplifier(p.type,review.unit,review.stock,result.rows.map {
        AmplifierBase(it.issued.position,it.status,it.actual,adverse[it.issued.id]==true)
    },base.completedAt,emptyList())
    if(projected is AmplifierResult.Refused) return refuse(projected.reason)
    projected as AmplifierResult.Ready
    if(projected.reason!="EXTENSIONS_READY") return refuse(projected.reason)
    if(command.at>base.completedAt+30000) return refuse("MANUAL_AMPLIFIER_REST_WINDOW_EXPIRED")
    return ManualActivationResult.Ready(projected.stages,OrdinaryRestTimer(base.issued.id,base.completedAt,
        base.completedAt+projected.stages.first().restBeforeSeconds*1000L))
}

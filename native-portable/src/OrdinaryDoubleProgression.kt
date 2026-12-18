package iron.portable

/** Narrow, read-only stable external-load double-progression review.
 * Caller must resolve the latest committed, matching ordinary session and
 * exclude typed phase changes, rep bridges, temporary loads, manual overrides,
 * pairs, amplifiers, percentage methods and equipment switches. Not issuance
 * consent or a repository/history selection API.
 */
data class StableDoublePrescription(val sets:Int,val minimumReps:Int,val maximumReps:Int,
    val rir:Int,val restSeconds:Int)
data class StableDoubleSource(val authority:ScheduledAuthority,val snapshot:ReplayEnvelope,
    val events:List<OrdinarySetEvent>,val issue:ScheduledIssue,val prescription:StableDoublePrescription)
sealed interface StableDoubleReview {
    data class Ready(val reason:String,val targets:List<WorkingTarget>,val referenceId:String?):StableDoubleReview
    data class Refused(val reason:String):StableDoubleReview
}
fun reviewStableOrdinaryDouble(p:StableDoublePrescription,identity:SlotIdentity,unit:String,
    stock:ExactStock,destination:ScheduledRequest,source:StableDoubleSource?=null,
    calibrationHundredths:Long?=null):StableDoubleReview {
    fun refuse(reason:String)=StableDoubleReview.Refused(reason)
    if(p.sets !in 1..20 || p.minimumReps !in 1..100 || p.maximumReps !in p.minimumReps..100 ||
        p.rir !in 0..10 || p.restSeconds !in 0..900 || destination.issuedAt !in 1..9007199254740991L)
        return refuse("INVALID_PROGRESSION_REQUEST")
    if(stock.identity!=identity || stock.unit!=unit || unit !in setOf("lb","kg"))
        return refuse("EXACT_SLOT_INVENTORY_REQUIRED")
    if(stock.loads.size !in 1..100000 || stock.loads.any{it !in 1..500000L})
        return refuse("INVALID_EXACT_LOADS")
    val loads=stock.loads.distinct().sorted()
    fun review(reason:String,load:Long,reps:List<Int>,reference:String?)=StableDoubleReview.Ready(
        reason,reps.map{WorkingTarget(load,it,p.rir,p.restSeconds)},reference)
    fun common(reason:String,load:Long,reference:String?)=review(reason,load,List(p.sets){p.minimumReps},reference)
    if(source==null){
        if(calibrationHundredths==null || calibrationHundredths !in loads)return refuse("CALIBRATION_REQUIRED")
        return common("EXPLICIT_CALIBRATION",calibrationHundredths,null)
    }
    if(source.prescription!=p)return refuse("STABLE_PRESCRIPTION_REVIEW_REQUIRED")
    if(source.snapshot.status!="finished" || source.snapshot.workoutId==destination.workoutId ||
        source.snapshot.lastEventAt>=destination.issuedAt)return refuse("INVALID_PROGRESS_HISTORY_TIME")
    val priorRequest=source.authority.request
    if(priorRequest.day.planId!=destination.day.planId || priorRequest.day.planRevision!=destination.day.planRevision ||
        priorRequest.day.dayId!=destination.day.dayId || priorRequest.day.weekId==destination.day.weekId)
        return refuse("STABLE_PRESCRIPTION_REVIEW_REQUIRED")
    val slot=source.authority.slots.singleOrNull() ?: return refuse("ORDINARY_SOURCE_REQUIRED")
    val original=slot.work as? ScheduledWork.Straight ?: return refuse("ORDINARY_SOURCE_REQUIRED")
    if(slot.identity!=identity || slot.unit!=unit || original.targets.size!=p.sets ||
        original.targets.any{it.reps !in p.minimumReps..p.maximumReps || it.rir!=p.rir || it.restSeconds!=p.restSeconds} ||
        source.authority.continuations.isNotEmpty() || source.authority.initialApprovals.isNotEmpty() ||
        source.events.any{it.envelope.type !in setOf("complete","skip","finish","correct_finished_actual")})
        return refuse("ORDINARY_SOURCE_REQUIRED")
    val replay=replayScheduledWorkout(source.authority,source.snapshot,source.events,source.issue)
        as? ScheduledResult.Ready ?: return refuse("PROGRESSION_HISTORY_REPLAY_REQUIRED")
    if(replay.receiptsJson==null || replay.session.executionGroups.isNotEmpty())return refuse("ORDINARY_SOURCE_REQUIRED")
    val reference="[${jsonQuote(source.snapshot.workoutId)},${jsonQuote(identity.slotId)}]"
    val rows=replay.session.rows
    val actuals=rows.mapNotNull{it.actual}
    if(actuals.any{it.pain||it.interrupted||it.nonComparable||it.techniqueBreakdown})
        return refuse("NON_COMPARABLE_EXPOSURE_REVIEW_REQUIRED")
    if(actuals.isEmpty())return refuse("NO_PERFORMED_WORK")
    val baseline=actuals.map{it.loadHundredths}.distinct().singleOrNull() ?: return refuse("MIXED_LOAD_POLICY_REQUIRED")
    if(baseline !in loads)return refuse("VERIFIED_LOAD_NOT_AVAILABLE")
    val allComplete=actuals.size==p.sets
    val earned=allComplete&&actuals.all{it.reps>=p.maximumReps && it.rir!=null && it.rir>=p.rir}
    var blocked="HOLD_VERIFIED_LOAD"
    if(earned){
        val next=loads.firstOrNull{it>baseline}
        blocked=when{
            next==null->"EQUIPMENT_MAXIMUM_REACHED"
            next*100>baseline*110->"AVAILABLE_INCREMENT_TOO_LARGE"
            actuals.any{it.rir==null || it.reps+it.rir>30}->"INCREMENT_CAPACITY_UNVERIFIED"
            next*(30+p.minimumReps+p.rir)>actuals.minOf{baseline*(30+it.reps+it.rir!!)}->"INCREMENT_EXCEEDS_OBSERVED_CAPACITY"
            else->return common("ALL_SETS_EARNED_NEXT_INCREMENT",next,reference)
        }
    }
    val hardMisses=actuals.count{it.reps<p.minimumReps && it.rir!=null && it.rir<=p.rir}
    if(hardMisses>=(p.sets+1)/2){
        val lower=loads.lastOrNull{it<baseline} ?: return refuse("HARD_MISS_AT_MINIMUM_LOAD")
        if(lower*100<baseline*80)return refuse("AVAILABLE_DECREASE_TOO_LARGE")
        return common("REPEATED_VERIFIED_HARD_MISS",lower,reference)
    }
    val reps=rows.map{row->
        val a=row.actual
        if(row.status!="performed"||a==null)p.minimumReps
        else (a.reps+if(a.rir!=null&&a.rir>p.rir&&a.reps>=p.minimumReps)1 else 0)
            .coerceIn(p.minimumReps,p.maximumReps)
    }
    return review(if(earned)blocked else if(allComplete)"HOLD_VERIFIED_LOAD" else "HOLD_INCOMPLETE_EXPOSURE",baseline,reps,reference)
}

package iron.portable

data class SlotIdentity(val exerciseId: String, val slotId: String, val gymId: String,
    val equipmentInstanceId: String, val attachmentId: String)
data class PlanDay(val planId: String, val planRevision: String, val weekId: String, val dayId: String)
data class WorkingTarget(val loadHundredths: Long, val reps: Int, val rir: Int?, val restSeconds: Int)
sealed interface ScheduledWork {
    data class Straight(val targets: List<WorkingTarget>): ScheduledWork
    // Initial reviewed basis or an explicitly approved continuation.
    data class Primary(val block: StrengthBlock, val sets: Int, val experience: String,
        val restSeconds: Int): ScheduledWork
}
data class ScheduledSlot(val identity: SlotIdentity, val unit: String, val work: ScheduledWork)
data class ExactStock(val identity: SlotIdentity, val unit: String, val loads: List<Long>)
data class InitialTopApproval(val day: PlanDay, val identity: SlotIdentity, val unit: String,
    val block: StrengthBlock, val topHundredths: Long, val approved: Boolean)
data class ScheduledRequest(val day: PlanDay, val workoutId: String, val issuedAt: Long)
data class ScheduledAuthority(val request: ScheduledRequest, val slots: List<ScheduledSlot>,
    val inventory: List<ExactStock>, val initialApprovals: List<InitialTopApproval>,
    val historySlots: Set<SlotIdentity> = emptySet(),
    val continuations: List<StrengthConsent> = emptyList())
data class IssuedSlot(val identity: SlotIdentity, val rows: List<OrdinaryIssuedRow>, val curve: StrengthCurve?)
data class ScheduledIssue(val request: ScheduledRequest, val slots: List<IssuedSlot>,
    val effortEvidencePolicy: String = "reported-effort-v1", val restTimerPolicy: String = "exact-source-v2")
sealed interface ScheduledResult {
    data class Ready(val issue: ScheduledIssue, val session: OrdinarySetResult.Ready,
        val receiptsJson: String?): ScheduledResult
    data class Refused(val reason: String): ScheduledResult
}

// Read authority from the committed scheduled day and reviewed gym snapshot.
// Never populate authority from the candidate session or a notification payload.
// Frozen issuance authority is retained for historical replay, even after edits.
fun replayScheduledWorkout(authority: ScheduledAuthority, snapshot: ReplayEnvelope,
    events: List<OrdinarySetEvent>, retained: ScheduledIssue? = null): ScheduledResult {
    fun refuse(reason: String) = ScheduledResult.Refused(reason)
    fun key(value: String) = value.isNotBlank() && value.length <= 160 && Charsets.UTF_8.newEncoder().canEncode(value)
    val (request, slots, inventory, approvals, history) = authority
    val day = request.day
    if (snapshot.workoutId != request.workoutId || snapshot.issuedAt != request.issuedAt)
        return refuse("SCHEDULED_WORKOUT_MISMATCH")
    if (!key(request.workoutId) || !key(day.planRevision) || request.issuedAt !in 1..9007199253840991L ||
        slots.size !in 1..30) return refuse("INVALID_ISSUANCE")
    if (day.planRevision == "freestyle-v1") return refuse("INVALID_FREESTYLE_ISSUANCE")
    if (!listOf(day.planId, day.weekId, day.dayId).all(::key)) return refuse("INCOMPLETE_WORKOUT_PLAN_CONTEXT")
    val seen = mutableSetOf<String>()
    val issued = mutableListOf<IssuedSlot>()
    var linked = 0
    for (slot in slots) {
        val (identity, unit, work) = slot
        val id = identity.slotId
        if (!listOf(identity.exerciseId, id, identity.gymId, identity.equipmentInstanceId, identity.attachmentId).all(::key) ||
            !seen.add(id) || unit !in setOf("lb","kg")) return refuse("INVALID_ISSUED_EXERCISE")
        if (identity.exerciseId.startsWith("custom:")) return refuse("PLANNED_CUSTOM_SNAPSHOT_REQUIRED")
        val stock = inventory.singleOrNull { it.identity == identity && it.unit == unit }?.loads
            ?: return refuse("EXACT_SLOT_INVENTORY_REQUIRED")
        if (stock.size !in 1..100000 || stock.any { it !in 0L..500000L }) return refuse("INVALID_EXACT_LOADS")
        var curve: StrengthCurve? = null
        val targets = when (work) {
            is ScheduledWork.Straight -> work.targets
            is ScheduledWork.Primary -> {
                if (work.experience !in setOf("intermediate","advanced") || work.sets !in 2..6)
                    return refuse("INVALID_STRENGTH_SCHEME")
                val c = compileStrengthCurve(work.block) ?: return refuse("INVALID_STRENGTH_SCHEME")
                curve = c
                if (identity in history) {
                    val consent = authority.continuations.singleOrNull { it.reviewed.slot.identity == identity }
                        ?: return refuse("STRENGTH_HISTORY_REVIEW_REQUIRED")
                    if (!consent.approved) return refuse("STRENGTH_APPROVAL_REQUIRED")
                    val review = reviewStrengthProgression(consent.source, request, slot, ExactStock(identity,unit,stock))
                    if (review !is StrengthReview.Ready || review != consent.reviewed)
                        return refuse("STALE_STRENGTH_APPROVAL")
                    linked++
                    review.targets
                } else {
                    val basis = approvals.singleOrNull { it.identity == identity }
                    if (basis == null || !basis.approved || basis.day != day || basis.unit != unit ||
                        basis.block != work.block || basis.topHundredths <= 0 || basis.topHundredths !in stock)
                        return refuse("APPROVED_TOP_SET_BASIS_REQUIRED")
                    val back = stock.asSequence().filter { it > 0 && it <= basis.topHundredths * 9 / 10 }.maxOrNull()
                        ?: return refuse("BACKOFF_LOAD_UNAVAILABLE")
                    List(work.sets) { i ->
                        if (i == 0) WorkingTarget(basis.topHundredths, c.topReps, c.topRir, work.restSeconds)
                        else WorkingTarget(back, c.backoffReps, c.backoffRir, work.restSeconds)
                    }
                }
            }
        }
        if (targets.size !in 1..30) return refuse("INVALID_ISSUED_EXERCISE")
        if (targets.size > 20) return refuse("INVALID_WORKING_SET_COUNT")
        val rows = targets.mapIndexed { i, t ->
            if (t.loadHundredths !in 0..500000 || t.reps !in 1..100 || t.rir != null && t.rir !in 0..10 ||
                t.restSeconds !in 0..900) return refuse("INVALID_ISSUED_TARGET")
            if (t.loadHundredths !in stock) return refuse("ISSUED_LOAD_UNAVAILABLE")
            OrdinaryIssuedRow("[${jsonQuote(id)},${i+1}]", unit, id, i+1, t.loadHundredths, t.reps, t.rir, t.restSeconds)
        }
        issued.add(IssuedSlot(identity, rows, curve))
    }
    if (linked != authority.continuations.size || approvals.size + linked != issued.count { it.curve != null }) return refuse("UNUSED_TOP_APPROVAL")
    val issue = ScheduledIssue(request, issued)
    if (retained != null && retained != issue) return refuse("RETAINED_ISSUANCE_MISMATCH")
    val replay = replayOrdinarySets(snapshot, issued.flatMap { it.rows }, events)
    if (replay is OrdinarySetResult.Refused) return refuse(replay.reason)
    replay as OrdinarySetResult.Ready
    return ScheduledResult.Ready(issue, replay,
        if (snapshot.status == "finished") scheduledReceipts(issue, replay) else null)
}

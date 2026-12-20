package iron.portable

// The committed catalog review is independent of the user event. It limits
// which protocols are available for this exact scheduled working slot.
data class ManualEligibility(val request: ScheduledRequest, val identity: SlotIdentity, val role: String,
    val allowedTypes: Set<String>, val beforeSeconds: Int, val maximumSeconds: Int)
sealed interface ScheduledManualResult {
    data class Ready(val workout: ManualWorkoutResult.Ready, val receiptsJson: String?): ScheduledManualResult
    data class Refused(val reason: String): ScheduledManualResult
}

fun replayScheduledManual(authority: ScheduledAuthority, retained: ScheduledIssue, eligibility: ManualEligibility,
    snapshot: ReplayEnvelope, prefix: List<OrdinarySetEvent>, command: ReplayEventEnvelope, approved: Boolean,
    review: ManualActivationReview, tail: List<OrdinarySetEvent>): ScheduledManualResult {
    fun refuse(reason: String) = ScheduledManualResult.Refused(reason)
    val initial = ReplayEnvelope(snapshot.workoutId,snapshot.issuedAt,0,snapshot.issuedAt,"active",emptyList())
    val start = replayScheduledWorkout(authority,initial,emptyList(),retained)
    if (start is ScheduledResult.Refused) return refuse(start.reason)
    val slot = (start as ScheduledResult.Ready).issue.slots.singleOrNull()
        ?: return refuse("MANUAL_SINGLE_SLOT_REQUIRED")
    if (eligibility.request != authority.request || eligibility.identity != slot.identity || slot.curve != null ||
        eligibility.role !in setOf("hypertrophy_isolation","hypertrophy_compound") ||
        review.protocol.type !in eligibility.allowedTypes) return refuse("MANUAL_ELIGIBILITY_MISMATCH")
    val stock = authority.inventory.single { it.identity == slot.identity && it.unit == slot.rows.first().unit }
    if (review.stock != stock.loads.distinct().sorted() || review.unit != stock.unit)
        return refuse("MANUAL_INVENTORY_MISMATCH")
    if (review.beforeSeconds != eligibility.beforeSeconds || review.maximumSeconds != eligibility.maximumSeconds ||
        review.workingSets != slot.rows.size) return refuse("MANUAL_AMPLIFIER_AUDIT_REQUIRED")
    val projected = replayManualAmplifierWorkout(snapshot,slot.rows,prefix.map { PlannedWorkoutEvent(it) },
        command,approved,review,tail.map { PlannedWorkoutEvent(it) })
    if (projected is ManualWorkoutResult.Refused) return refuse(projected.reason)
    projected as ManualWorkoutResult.Ready
    val json = projected.receipt?.let { core ->
        val ordinary = OrdinarySetResult.Ready(projected.baseRows,null,listOf(core),emptyList())
        scheduledReceipts(start.issue,ordinary,projected.extensionReceipts)
    }
    return ScheduledManualResult.Ready(projected,json)
}

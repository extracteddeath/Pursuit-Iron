package iron.portable

// Source is the latest matching committed session supplied by the history
// repository, including corrections. A receipt supplied by a UI is insufficient.
data class StrengthSource(val authority: ScheduledAuthority, val snapshot: ReplayEnvelope,
    val events: List<OrdinarySetEvent>, val issue: ScheduledIssue)
sealed interface StrengthReview {
    data class Ready(val destination: ScheduledRequest, val slot: ScheduledSlot, val stock: List<Long>,
        val referenceId: String, val sourceRevision: Long, val sourceReceipt: String,
        val reason: String, val targets: List<WorkingTarget>, val allReady: Boolean,
        val topEarned: Boolean, val hardMisses: Int): StrengthReview
    data class Refused(val reason: String): StrengthReview
}
data class StrengthConsent(val source: StrengthSource, val reviewed: StrengthReview.Ready, val approved: Boolean)

fun reviewStrengthProgression(source: StrengthSource, destination: ScheduledRequest,
    slot: ScheduledSlot, inventory: ExactStock): StrengthReview {
    fun refuse(reason: String) = StrengthReview.Refused(reason)
    val work = slot.work as? ScheduledWork.Primary ?: return refuse("INVALID_STRENGTH_SCHEME")
    val next = compileStrengthCurve(work.block) ?: return refuse("INVALID_STRENGTH_SCHEME")
    if (work.sets !in 2..6 || work.restSeconds !in 0..900 || work.experience !in setOf("advanced","intermediate"))
        return refuse("INVALID_STRENGTH_SCHEME")
    if (inventory.identity != slot.identity || inventory.unit != slot.unit) return refuse("EXACT_SLOT_INVENTORY_REQUIRED")
    if (inventory.loads.size !in 1..100000 || inventory.loads.any { it !in 0..500000 })
        return refuse("INVALID_EXACT_LOADS")
    val stock = inventory.loads.distinct().sorted()
    if (source.snapshot.workoutId == destination.workoutId || source.snapshot.lastEventAt > destination.issuedAt ||
        source.snapshot.status != "finished") return refuse("INVALID_STRENGTH_HISTORY_TIME")
    // This first continuation starts from an initial approved exposure only.
    // Do not recursively accept arbitrary embedded proof chains.
    if (source.authority.continuations.isNotEmpty()) return refuse("STRENGTH_HISTORY_CHAIN_REVIEW_REQUIRED")
    val prior = replayScheduledWorkout(source.authority,source.snapshot,source.events,source.issue)
        as? ScheduledResult.Ready ?: return refuse("STRENGTH_HISTORY_REPLAY_REQUIRED")
    val original = prior.issue.slots.singleOrNull { it.identity == slot.identity && it.rows.first().unit == slot.unit }
        ?: return refuse("STRENGTH_HISTORY_IDENTITY_MISMATCH")
    val old = original.curve ?: return refuse("INVALID_STRENGTH_SCHEME")
    val actuals = prior.session.rows.filter { it.issued.slotId == slot.identity.slotId }.map { row ->
        val a = row.actual
        if (row.status != "performed" || a == null || a.pain || a.nonComparable || a.techniqueBreakdown ||
            a.interrupted || a.loadHundredths <= 0 || a.reps !in 1..10 ||
            a.rir == null || a.rir !in 0..4 || a.reps + a.rir > 12)
            return refuse("COMPLETE_COMPARABLE_STRENGTH_EXPOSURE_REQUIRED")
        a
    }
    if (actuals.size != work.sets || old.block.phase != next.block.phase)
        return refuse("CHANGED_STRENGTH_SCHEME_BASIS_REVIEW_REQUIRED")
    val loads = actuals.map { it.loadHundredths }
    val baseline = loads.first()
    if (loads.any { it !in stock } || loads.drop(1).any { it > baseline*9/10 })
        return refuse("STRENGTH_EXPOSURE_LOAD_REVIEW_REQUIRED")
    fun reps(i: Int) = if (i==0) next.topReps else next.backoffReps
    fun rir(i: Int) = if (i==0) next.topRir else next.backoffRir
    if (old.block.blockId != next.block.blockId || old.block.weeks != next.block.weeks ||
        old.block.week+1 != next.block.week || next.stage=="taper" ||
        actuals.indices.any { original.rows[it].reps!=reps(it) || original.rows[it].rir!=rir(it) || actuals[it].rir!! < rir(it) })
        return refuse("CHANGED_STRENGTH_CURVE_REVIEW_REQUIRED")
    val allReady = actuals.indices.all { actuals[it].reps >= reps(it) }
    val earned = actuals.first().reps >= next.topReps
    val misses = actuals.indices.filter { actuals[it].reps < reps(it) && actuals[it].rir!! <= rir(it) }
    fun proposed(top: Long): List<Long> {
        val back = stock.lastOrNull { it <= top*9/10 } ?: 0L
        return List(work.sets) { if (it==0) top else back }
    }
    var selected = loads
    var reason = "TOP_BACKOFF_HOLD"
    if (allReady) {
        val candidate = stock.firstOrNull { it > baseline }?.let(::proposed)
        if (candidate != null && candidate.indices.all { i ->
            val actual = actuals[i]
            candidate[i] > 0 && candidate[i]*100 <= loads[i]*110 &&
                candidate[i]*(30+reps(i)+rir(i)) <= loads[i]*(30+actual.reps+actual.rir!!)
        }) {
            selected = candidate
            reason = "TOP_BACKOFF_EARNED_INCREMENT"
        } else reason = "TOP_BACKOFF_INCREMENT_NOT_SUPPORTED"
    } else if (0 in misses || misses.size >= work.sets/2) {
        val lower = stock.lastOrNull { it in 1 until baseline } ?: return refuse("HARD_MISS_AT_MINIMUM_LOAD")
        if (lower*100 < baseline*80) return refuse("AVAILABLE_DECREASE_TOO_LARGE")
        val reduced = proposed(lower)
        if (reduced.indices.any { reduced[it] > loads[it] || reduced[it]*100 < loads[it]*80 })
            return refuse("BACKOFF_DECREASE_REVIEW_REQUIRED")
        selected = reduced
        reason = "TOP_BACKOFF_VERIFIED_HARD_MISS"
    }
    val targets = selected.mapIndexed { i, load -> WorkingTarget(load,reps(i),rir(i),work.restSeconds) }
    val reference = "[${jsonQuote(source.snapshot.workoutId)},${jsonQuote(slot.identity.slotId)}]"
    return StrengthReview.Ready(destination,slot,stock,reference,source.snapshot.revision,
        checkNotNull(prior.receiptsJson),reason,targets,allReady,earned,misses.size)
}

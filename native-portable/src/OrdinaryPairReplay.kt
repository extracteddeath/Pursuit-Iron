package iron.portable

// Restricted to pre-reviewed initial equal supersets and ordinary ordered
// sequences. Catalog compatibility, planned savings, specialized rows and
// freestyle edits remain outside this projection.
// Unequal alternation is allowed only for a validated live add or conversion.
data class OrdinaryPair(val id: String, val kind: String, val firstSlot: String,
    val secondSlot: String, val transitionSeconds: Int?, val unequalLive: Boolean = false)
data class CompiledOrdinaryPair(val pair: OrdinaryPair, val rowIds: List<String>)
fun compileOrdinaryPairs(issued: List<OrdinaryIssuedRow>, pairs: List<OrdinaryPair>): List<CompiledOrdinaryPair>? {
    val slots = issued.map { it.slotId }.distinct()
    val used = HashSet<String>()
    val ids = HashSet<String>()
    if(pairs.size > 15) return null
    return pairs.map { p ->
        if(p.id.isBlank() || !ids.add(p.id) || p.firstSlot == p.secondSlot ||
            !used.add(p.firstSlot) || !used.add(p.secondSlot) ||
            slots.indexOf(p.firstSlot) < 0 || slots.indexOf(p.secondSlot) != slots.indexOf(p.firstSlot)+1) return null
        val a = issued.filter { it.slotId == p.firstSlot }
        val b = issued.filter { it.slotId == p.secondSlot }
        val ordered = when(p.kind) {
            "ordered_sequence" -> { if(p.transitionSeconds != null || p.unequalLive) return null; a+b }
            "superset" -> {
                if(p.transitionSeconds !in 5..120 || a.size < 2 || b.size < 2 || (a.size != b.size) != p.unequalLive ||
                    a.map { it.restSeconds }.distinct().size != 1 || b.map { it.restSeconds }.distinct().size != 1) return null
                (0 until maxOf(a.size,b.size)).flatMap { listOfNotNull(a.getOrNull(it),b.getOrNull(it)) }
            }
            else -> return null
        }
        CompiledOrdinaryPair(p,ordered.map { it.id })
    }
}
fun pairRows(rows: List<OrdinarySetRow>, group: CompiledOrdinaryPair) =
    group.rowIds.map { id -> rows.first { it.issued.id == id } }
fun pairAllowsResolve(rows: List<OrdinarySetRow>, groups: List<CompiledOrdinaryPair>, row: OrdinarySetRow): Boolean {
    val group = groups.firstOrNull { row.issued.id in it.rowIds }
    val active = groups.firstOrNull { g -> pairRows(rows,g).let { rs ->
        rs.any { it.status != "pending" } && rs.any { it.status == "pending" } } }
    if(active != null && active != group) return false
    return group == null || pairRows(rows,group).firstOrNull { it.status == "pending" }?.issued?.id == row.issued.id
}
fun pairAllowsUndo(rows: List<OrdinarySetRow>, group: CompiledOrdinaryPair, row: OrdinarySetRow): Boolean =
    pairRows(rows,group).drop(group.rowIds.indexOf(row.issued.id)+1).all { it.status == "pending" }
fun ordinaryPairTimer(rows: List<OrdinarySetRow>, group: CompiledOrdinaryPair, at: Long, recoveryReference: Long? = null): OrdinaryRestTimer? {
    val rs = pairRows(rows,group)
    val performed = rs.filter { it.status == "performed" }
    val source = performed.lastOrNull() ?: return null
    val pending = rs.firstOrNull { it.status == "pending" }
    // Match the web reducer: after a reviewed discontinuity, do not
    // count unmeasured time toward any member's independent recovery.
    fun reference(row: OrdinarySetRow) = maxOf(row.completedAt!!,recoveryReference ?: 0L)
    val started = reference(source)
    var deadline = started + source.issued.restSeconds*1000L
    if(group.pair.kind == "superset" && pending != null) {
        val same = performed.lastOrNull { it.issued.slotId == pending.issued.slotId }
        val sameStationTail = group.pair.unequalLive && source.issued.slotId == pending.issued.slotId
        deadline = started + (if(sameStationTail) 0 else group.pair.transitionSeconds!!)*1000L
        if(same != null) deadline = maxOf(deadline,reference(same)+same.issued.restSeconds*1000L)
    }
    return if(deadline>at) OrdinaryRestTimer(source.issued.id,started,deadline,
        executionGroupId=group.pair.id,nextRowId=pending?.issued?.id) else null
}

 // Validate the same positive timing benefit as compileLiveAlternatingSchedule.
 // No inferred active-time credit is used for the actual runtime countdown.
fun liveAlternationHasBenefit(a: List<OrdinaryIssuedRow>, b: List<OrdinaryIssuedRow>): Boolean {
    if(a.size !in 2..20 || b.size !in 2..20 ||
        (a+b).any { it.activeSeconds == null || it.activeSeconds !in 1..600 || !it.liveIsolationEligible } ||
        a.map { it.restSeconds to it.activeSeconds }.distinct().size != 1 ||
        b.map { it.restSeconds to it.activeSeconds }.distinct().size != 1) return false
    val order=(0 until maxOf(a.size,b.size)).flatMap { listOfNotNull(if(it<a.size) 0 else null,if(it<b.size) 1 else null) }
    val members=listOf(a.first(),b.first())
    val lastEnd= arrayOfNulls<Long>(2)
    var end=0L
    var delays=0L
    var previous: Int?=null
    for(member in order) {
        val start=if(previous==null) 0L else maxOf(end+(if(previous==member) 0 else 20),
            lastEnd[member]?.plus(members[member].restSeconds) ?: 0L)
        delays+=start-end
        end=start+members[member].activeSeconds!!
        lastEnd[member]=end
        previous=member
    }
    val serial=(a.size-1)*a.first().restSeconds+(b.size-1)*b.first().restSeconds
    // Equal legacy schedules use the fixed round formula, not the tail estimator.
    if(a.size==b.size) {
        val wait=maxOf(0,a.first().restSeconds-b.first().activeSeconds!!-40,b.first().restSeconds-a.first().activeSeconds!!-40)
        return serial > a.size*20+(a.size-1)*(wait+20)
    }
    return serial>delays
}

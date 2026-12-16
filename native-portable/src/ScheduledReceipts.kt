package iron.portable

// Closed JSON writer for the scheduled working-set schema. Loads are exact
// integer hundredths internally and decimal numbers on the shared wire.
private data class Weight(val hundredths: Long)
private fun wire(value: Any?): String = when (value) {
    null -> "null"
    is String -> jsonQuote(value)
    is Int, is Long, is Boolean -> value.toString()
    is Weight -> java.math.BigDecimal.valueOf(value.hundredths, 2).stripTrailingZeros().toPlainString()
    is List<*> -> value.joinToString(",", "[", "]") { wire(it) }
    is Map<*, *> -> value.entries.joinToString(",", "{", "}") { jsonQuote(it.key as String) + ":" + wire(it.value) }
    else -> error("Unsupported receipt field")
}

private fun scheme(slot: IssuedSlot, c: StrengthCurve) = linkedMapOf(
    "policyVersion" to "top-backoff-v2", "kind" to "top_backoff", "phase" to c.block.phase,
    "sets" to slot.rows.size, "curve" to linkedMapOf(
        "policyVersion" to "strength-intensity-curve-v1", "blockId" to c.block.blockId,
        "week" to c.block.week, "weeks" to c.block.weeks, "stage" to c.stage,
        "topReps" to c.topReps, "backoffReps" to c.backoffReps,
        "topRir" to c.topRir, "backoffRir" to c.backoffRir),
    "rows" to slot.rows.map { row ->
        val top = row.position == 1
        linkedMapOf("position" to row.position, "kind" to if (top) "top" else "backoff",
            "reps" to listOf(row.reps, row.reps), "rir" to row.rir, "loadPermille" to if (top) 1000 else 900)
    })

private fun SlotIdentity.fields() = linkedMapOf("exerciseId" to exerciseId, "slotId" to slotId,
    "gymId" to gymId, "equipmentInstanceId" to equipmentInstanceId, "attachmentId" to attachmentId)

private fun SetActual.fields() = linkedMapOf<String,Any?>("load" to Weight(loadHundredths), "reps" to reps,
    "rir" to rir, "unit" to unit).apply {
    rirSource?.let { put("rirSource",it) }
    if (pain) put("pain",true)
    if (interrupted) put("interrupted",true)
    if (nonComparable) put("nonComparable",true)
    if (techniqueBreakdown) put("techniqueBreakdown",true)
}

internal fun scheduledReceipts(issue: ScheduledIssue, replay: OrdinarySetResult.Ready,
    extensions: List<ManualExtensionReceiptCore> = emptyList()): String {
    val (day, workout) = issue.request
    val bySlot = replay.rows.groupBy { it.issued.slotId }
    val receipts = issue.slots.mapIndexed { index, slot ->
        val id = slot.identity
        val core = replay.receiptCores[index]
        val receipt = linkedMapOf<String, Any?>(
            "identity" to id.fields(),
            "unit" to core.unit, "receiptId" to wire(listOf(workout, id.slotId)), "workoutId" to workout,
            "planRevision" to day.planRevision, "sessionRevision" to core.sessionRevision,
            "planId" to day.planId, "weekId" to day.weekId, "dayId" to day.dayId)
        slot.curve?.let { receipt["strengthScheme"] = scheme(slot, it) }
        receipt["verified"] = true
        receipt["completed"] = true
        receipt["completedAt"] = core.completedAt
        receipt["plannedWorkingSets"] = slot.rows.size
        receipt["sets"] = bySlot.getValue(id.slotId).map { row ->
            val target = row.issued
            val fields = linkedMapOf<String, Any?>("position" to target.position, "status" to row.status)
            if (row.status == "performed") {
                val actual = checkNotNull(row.actual)
                fields["load"] = Weight(actual.loadHundredths)
                fields["reps"] = actual.reps
                fields["rir"] = actual.rir
                if (slot.curve != null) {
                    fields["strengthSetKind"] = if (target.position == 1) "top" else "backoff"
                    fields["issuedReps"] = target.reps
                    fields["issuedRir"] = target.rir
                }
                if (actual.pain) fields["pain"] = true
                if (actual.interrupted) fields["interrupted"] = true
                if (actual.nonComparable) fields["nonComparable"] = true
                if (actual.techniqueBreakdown) fields["techniqueBreakdown"] = true
                if (actual.nonComparable) fields["recordIneligible"] = true
            } else check(row.status == "skipped")
            fields
        }
        receipt
    }
    val extensionReceipts = extensions.mapIndexed { i, core ->
        val slot = issue.slots.single()
        val stage = core.stage
        val base = slot.rows.last()
        val rest = extensions.getOrNull(i+1)?.stage?.restBeforeSeconds ?: base.restSeconds
        val target = linkedMapOf("kind" to "extension", "load" to Weight(stage.loadHundredths),
            "reps" to stage.minimumReps, "repRange" to listOf(stage.minimumReps,stage.maximumReps),
            "rir" to 0, "unit" to base.unit, "owner" to "prescription",
            "rangeOfMotion" to stage.rangeOfMotion, "restSeconds" to rest)
        linkedMapOf<String,Any?>("workoutId" to workout, "slotId" to core.slotId,
            "identity" to slot.identity.fields(), "stage" to stage.stage, "techniqueType" to core.techniqueType,
            "baseReceiptId" to core.baseReceiptId, "manualAmplifier" to true, "baseRowId" to core.baseRowId,
            "status" to stage.status, "actual" to stage.actual?.fields(), "target" to target,
            "completedAt" to stage.completedAt).apply { stage.stopReason?.let { put("stopReason",it) } }
    }
    return wire(linkedMapOf("status" to "receipts_ready", "receipts" to receipts,
        "extensionReceipts" to extensionReceipts, "warmupReceipts" to emptyList<Any>()))
}

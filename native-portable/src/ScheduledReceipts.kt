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

internal fun scheduledReceipts(issue: ScheduledIssue, replay: OrdinarySetResult.Ready): String {
    val (day, workout) = issue.request
    val bySlot = replay.rows.groupBy { it.issued.slotId }
    val receipts = issue.slots.mapIndexed { index, slot ->
        val id = slot.identity
        val core = replay.receiptCores[index]
        val receipt = linkedMapOf<String, Any?>(
            "identity" to linkedMapOf("exerciseId" to id.exerciseId, "slotId" to id.slotId,
                "gymId" to id.gymId, "equipmentInstanceId" to id.equipmentInstanceId, "attachmentId" to id.attachmentId),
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
    return wire(linkedMapOf("status" to "receipts_ready", "receipts" to receipts,
        "extensionReceipts" to emptyList<Any>(), "warmupReceipts" to emptyList<Any>()))
}

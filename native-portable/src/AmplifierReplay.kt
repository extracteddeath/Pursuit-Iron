package iron.portable

// Read-only projection for a single pre-reviewed planned amplifier exposure.
// Issuance/catalog eligibility and inventory resolution remain upstream;
// the resolved stock is explicit integer hundredths, never inferred.
data class AmplifierBase(val position: Int, val status: String, val actual: SetActual?,
    val adverse: Boolean = false)
data class AmplifierStage(val stage: Int, val minimumReps: Int, val maximumReps: Int,
    val restBeforeSeconds: Int, val loadHundredths: Long, val rangeOfMotion: String,
    val status: String = "pending", val actual: SetActual? = null,
    val completedAt: Long? = null, val stopReason: String? = null)
data class AmplifierEvent(val stage: Int, val type: String, val at: Long,
    val actual: SetActual? = null, val adverse: Boolean = false)
sealed interface AmplifierResult {
    data class Ready(val reason: String, val stages: List<AmplifierStage>): AmplifierResult
    data class Refused(val reason: String): AmplifierResult
}
fun replayPlannedAmplifier(type: String, unit: String, stock: List<Long>, bases: List<AmplifierBase>,
    baseCompletedAt: Long, events: List<AmplifierEvent>): AmplifierResult {
    fun hold(reason: String): AmplifierResult = if(events.isEmpty()) AmplifierResult.Ready(reason,emptyList())
        else AmplifierResult.Refused("NO_ELIGIBLE_EXTENSION")
    fun refuse(reason: String) = AmplifierResult.Refused(reason)
    if(type !in setOf("myo_reps","drop_set","lengthened_partials") ||
        unit !in setOf("lb","kg") || bases.size !in 1..20 ||
        bases.map { it.position } != (1..bases.size).toList() ||
        baseCompletedAt !in 1..9007199254740991L ||
        stock.isEmpty() || stock.size > 100000 || stock.any { it !in 0..500000 } ||
        stock != stock.distinct().sorted()) return refuse("INVALID_AMPLIFIER_INPUT")
    if(bases.any { it.status != "performed" || it.actual == null || it.actual.hasAdverseEvidence() || it.adverse })
        return hold("BASE_EXPOSURE_NOT_ELIGIBLE")
    val base=bases.last().actual!!
    if(base.rirSource=="prefilled") return hold("FINAL_WORKING_EFFORT_NOT_REPORTED")
    if(base.reps !in 1..100 || base.rir==null || base.rir !in 0..2)
        return hold("VERIFIED_FINAL_WORKING_SET_REQUIRED")
    if(base.unit!=unit || base.loadHundredths<=0 || base.loadHundredths !in stock)
        return hold("FINAL_WORKING_LOAD_UNAVAILABLE")
    val permilles=when(type) { "myo_reps" -> listOf(1000,1000,1000); "drop_set" -> listOf(800,600); else -> listOf(1000) }
    val bounds=when(type) { "myo_reps" -> 3 to 5; "drop_set" -> 6 to 10; else -> 4 to 6 }
    val rest=when(type) { "myo_reps" -> 20; "drop_set" -> 10; else -> 0 }
    var previous=base.loadHundredths
    val stages=mutableListOf<AmplifierStage>()
    for((i,p) in permilles.withIndex()) {
        val ceiling=base.loadHundredths*p/1000
        val load=stock.lastOrNull { it<=ceiling } ?: 0L
        if(load==0L || type=="drop_set" && load>=previous) return hold("EXTENSION_LOAD_UNAVAILABLE")
        stages.add(AmplifierStage(i+1,bounds.first,bounds.second,rest,load,
            if(type=="lengthened_partials") "lengthened_partial" else "full"))
        previous=load
    }
    var at=baseCompletedAt
    for(e in events) {
        if(e.at !in at..9007199254740991L) return refuse("INVALID_EVENT_TIME_OR_LIMIT")
        at=e.at
        val i=stages.indexOfFirst { it.status=="pending" }
        if(i<0 || stages[i].stage!=e.stage)
            return refuse(if(e.type=="stop_extensions") "INVALID_EXTENSION_STOP_ORDER" else "EXTENSION_SEQUENCE_OR_LOAD_MISMATCH")
        if(e.type=="stop_extensions") {
            for(j in i until stages.size) stages[j]=stages[j].copy(status="skipped",completedAt=e.at,stopReason="ATHLETE_STOP")
        } else if(e.type=="complete") {
            val a=e.actual
            if(a==null || a.unit!=unit || a.reps !in 1..100 || (a.rir!=null && a.rir !in 0..10) ||
                (a.rirSource!=null && (a.rir==null || a.rirSource !in setOf("reported","prefilled"))))
                return refuse("INVALID_COMPLETION")
            if(a.loadHundredths!=stages[i].loadHundredths) return refuse("EXTENSION_SEQUENCE_OR_LOAD_MISMATCH")
            stages[i]=stages[i].copy(status="performed",actual=a,completedAt=e.at)
            if(e.adverse || a.hasAdverseEvidence() || a.reps<stages[i].minimumReps)
                for(j in i+1 until stages.size) stages[j]=stages[j].copy(status="skipped",completedAt=e.at,stopReason="TECHNIQUE_STOP")
        } else return refuse("UNSUPPORTED_AMPLIFIER_EVENT")
    }
    return AmplifierResult.Ready("EXTENSIONS_READY",stages.toList())
}

private fun SetActual.hasAdverseEvidence() = pain || interrupted || nonComparable || techniqueBreakdown

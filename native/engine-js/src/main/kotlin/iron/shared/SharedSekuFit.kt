package iron.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.*

@Serializable
data class CycleRow(
    val id: String, val name: String, val n: Int = 1, val sets: Int = 1,
    val lo: Int = 0, val hi: Int = 0, val rir: List<Int> = emptyList(),
    val rest: Int = 0, val mode: String = "", val pair: String = "",
    val amp: String = "", val note: String = "", val load: Double? = null, val pct: Double? = null,
)

@Serializable
data class CycleLog(
    val id: String = "", val name: String = "", val load: Double? = null,
    val reps: Int = 0, val rir: Double? = null, val skip: Boolean = false,
    val amp: String = "", val extension: CycleLog? = null,
)

@Serializable
data class CycleDay(val week: Int, val day: Int, val date: String, val label: String, val logs: List<CycleLog>)

@Serializable
data class PeakTarget(
    val value: Double, val source: String, val estimated: Boolean = false,
    val week16: Double, val week17: Double, val primer: Double,
    val opener: Double, val second: Double, val third: Double,
)

@Serializable
data class CycleView(
    val recent: Map<String, String> = emptyMap(),
    val missing: Map<String, String> = emptyMap(),
    val targets: Map<String, PeakTarget> = emptyMap(),
    val revision: Long, val stage: String, val locked: Boolean,
    val week: Int = 1, val day: Int = 0, val unit: String = "lb",
    val max: Map<String, Double> = emptyMap(), val label: String = "", val phase: String = "",
    val priorities: List<String> = emptyList(), val optional: Boolean = false,
    val extraLeft: Int = 0, val waitDays: Int = 0, val canStart: Boolean = true,
    val lifts: List<CycleRow> = emptyList(), val logged: Int = 0, val total: Int = 0,
    val restUntil: Long = 0, val set: CycleRow? = null,
    val attempts: List<CycleLog> = emptyList(), val history: List<CycleDay> = emptyList(),
)

private val cycleJson = Json { ignoreUnknownKeys = true; coerceInputValues = true }

suspend fun SharedEngine.sekuFit(request: JsonObject = buildJsonObject { put("type", "read") }): CycleView {
    val reply = call("sekuFit", request)
    if (!reply.ok) throw SharedEngineException(reply.error!!, reply.message)
    val result = requireNotNull(reply.result).jsonObject
    if (result["status"]?.jsonPrimitive?.content != "cycle_ready") {
        throw IllegalStateException(result["reason"]?.jsonPrimitive?.contentOrNull ?: "Reload your workout before retrying.")
    }
    return cycleJson.decodeFromJsonElement(result)
}

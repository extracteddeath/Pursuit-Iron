// Pursuit Iron — body measurements by site (shared-host measurements,
// logMeasurement, removeMeasurement). The engine keeps each site in one kind of
// unit: a length, or percent for body fat.
package iron.shared

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put

/** at is epoch milliseconds. */
data class BodyMeasurement(val id: String, val at: Long, val value: Double)

/** One site, oldest first. unit is cm, in or percent; change is from the first to the last. */
data class MeasuredSite(val site: String, val unit: String, val rows: List<BodyMeasurement>, val change: Double?)

private fun JsonElement?.obj() = this as? JsonObject ?: JsonObject(emptyMap())
private fun JsonObject.items(k: String) = (this[k] as? JsonArray).orEmpty().map { it.obj() }
private fun JsonObject.value(k: String) = (this[k] as? JsonPrimitive)?.takeUnless { it is JsonNull }

suspend fun SharedEngine.measurements(): List<MeasuredSite> {
  val answer = call("measurements")
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result.obj().items("sites").map { s ->
    MeasuredSite(
      s.value("site")?.contentOrNull.orEmpty(), s.value("unit")?.contentOrNull.orEmpty(),
      s.items("rows").map { BodyMeasurement(it.value("measurementId")?.contentOrNull.orEmpty(), it.value("observedAt")?.longOrNull ?: 0L, it.value("value")?.doubleOrNull ?: 0.0) }.sortedBy { it.at },
      s.value("change")?.doubleOrNull,
    )
  }
}

/** The engine's reason when it refuses, else null. */
suspend fun SharedEngine.logMeasurement(site: String, value: Double, unit: String): String? =
  save("logMeasurement", "measurement_saved", buildJsonObject { put("site", site); put("value", value); put("unit", unit) })

suspend fun SharedEngine.removeMeasurement(id: String): String? =
  save("removeMeasurement", "measurement_removed", buildJsonObject { put("measurementId", id) })

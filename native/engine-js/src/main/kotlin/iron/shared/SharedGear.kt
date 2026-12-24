// Pursuit Iron — iron/shared/SharedGear.kt
//
// A gym picked item by item, by the engine's own rules (rewrite-engine/gym-gear.mjs).
package iron.shared

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put

/** The list to pick from (group → id and label) and its starting points. */
data class GearOptions(val groups: List<Pair<String, List<Pair<String, String>>>>, val presets: Map<String, List<String>>)

/** What a picked list means to the builder: its equipment, and the lifts that gym can't do. */
data class GearFit(val equipment: List<String>, val excludedExerciseIds: List<String>)

private fun JsonElement?.text(): String = (this as? JsonPrimitive)?.contentOrNull.orEmpty()
private fun JsonElement?.names(): List<String> = (this as? JsonArray).orEmpty().map { it.text() }

private suspend fun SharedEngine.gear(method: String, arg: JsonObject? = null): JsonObject {
  val answer = if (arg == null) call(method) else call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result as? JsonObject ?: JsonObject(emptyMap())
}

suspend fun SharedEngine.gymGear(): GearOptions {
  val r = gear("gymGear")
  return GearOptions(
    groups = (r["groups"] as? JsonArray).orEmpty().map { g ->
      val o = g as JsonObject
      o["label"].text() to (o["items"] as? JsonArray).orEmpty().map { i -> (i as JsonObject).let { it["id"].text() to it["label"].text() } }
    },
    presets = (r["presets"] as? JsonObject).orEmpty().mapValues { (_, ids) -> ids.names() },
  )
}

suspend fun SharedEngine.fitGymGear(gear: List<String>): GearFit {
  val r = gear("fitGymGear", buildJsonObject { put("gear", JsonArray(gear.map { JsonPrimitive(it) })) })
  return GearFit(r["equipment"].names(), r["excludedExerciseIds"].names())
}

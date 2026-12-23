// Pursuit Iron — what the engine takes in place of one lift of the next workout
// (shared-host swapOptions). A lift done instead goes back to it through
// LoggedExercise.swappedTo.
package iron.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put

@Serializable
data class SwapOption(val exerciseId: String, val name: String, val equipment: List<String>)

/** Best first; empty when this lift can't be swapped. */
suspend fun SharedEngine.swapOptions(slotId: String): List<SwapOption> {
  val answer = call("swapOptions", buildJsonObject { put("slotId", slotId) })
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return ((answer.result as? JsonObject)?.get("options") as? JsonArray).orEmpty().mapNotNull { it as? JsonObject }.map { o ->
    SwapOption(
      (o["exerciseId"] as? JsonPrimitive)?.contentOrNull.orEmpty(), (o["name"] as? JsonPrimitive)?.contentOrNull.orEmpty(),
      (o["equipment"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull },
    )
  }
}

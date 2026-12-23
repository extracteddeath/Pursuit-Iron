// Pursuit Iron — lifts the lifter made, each based on a catalog lift it moves
// and loads like (shared-host createCustomLift and customLifts). Done in a
// workout, one goes to recordWorkout as an added lift.
package iron.shared

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put

data class CustomLift(val exerciseId: String, val name: String, val baseExerciseId: String)

/** lift is null when the engine refused, and reason says why. */
data class CustomLiftResult(val lift: CustomLift?, val reason: String?)

private fun JsonObject.str(k: String) = (this[k] as? JsonPrimitive)?.takeUnless { it is JsonNull }?.contentOrNull

suspend fun SharedEngine.customLifts(): List<CustomLift> {
  val answer = call("customLifts")
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return ((answer.result as? JsonObject)?.get("lifts") as? JsonArray).orEmpty().mapNotNull { it as? JsonObject }
    .map { CustomLift(it.str("exerciseId").orEmpty(), it.str("name").orEmpty(), it.str("baseExerciseId").orEmpty()) }
}

suspend fun SharedEngine.createCustomLift(name: String, baseExerciseId: String): CustomLiftResult {
  val answer = call("createCustomLift", buildJsonObject { put("name", name); put("baseExerciseId", baseExerciseId) })
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  val r = answer.result as? JsonObject ?: JsonObject(emptyMap())
  val id = r.str("exerciseId")
  return if (r.str("status") == "custom_lift_created" && id != null) CustomLiftResult(CustomLift(id, r.str("name") ?: name, baseExerciseId), null)
  else CustomLiftResult(null, r.str("reason") ?: "REFUSED")
}

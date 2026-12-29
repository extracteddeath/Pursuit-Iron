// Pursuit Iron — swapping one lift of the next workout from Today or its
// preview (rewrite-engine/today-swap-host.mjs). The engine keeps the swap for
// that workout alone, so Today, Plan, the preview and the started workout all
// show the same lift. During a workout, a lift done instead goes back to the
// engine through LoggedExercise.swappedTo.
package iron.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.put

@Serializable
data class SwapOption(
  val exerciseId: String, val name: String, val equipment: List<String>,
  /** The lift the program has here, offered back once it was swapped. */
  val planned: Boolean = false, val muscle: String? = null, val last: EditorLast? = null,
)

/** Best first; empty when this lift can't be swapped. */
suspend fun SharedEngine.swapOptions(slotId: String): List<SwapOption> {
  val answer = call("swapOptions", buildJsonObject { put("slotId", slotId) })
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return ((answer.result as? JsonObject)?.get("options") as? JsonArray).orEmpty().mapNotNull { it as? JsonObject }.map { o ->
    SwapOption(
      (o["exerciseId"] as? JsonPrimitive)?.contentOrNull.orEmpty(), (o["name"] as? JsonPrimitive)?.contentOrNull.orEmpty(),
      (o["equipment"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull },
      (o["planned"] as? JsonPrimitive)?.booleanOrNull == true, (o["muscle"] as? JsonPrimitive)?.contentOrNull,
      (o["last"] as? JsonObject)?.let { viewJson.decodeFromJsonElement<EditorLast>(it) },
    )
  }
}

@Serializable
data class TodaySwapUndo(val slotId: String, val exerciseId: String)

/** [text] says what happened; [undo] is the swap that takes it back. [why] when it wasn't made. */
@Serializable
data class TodaySwap(val status: String, val name: String = "", val from: String = "", val text: String = "", val undo: TodaySwapUndo? = null, val why: String? = null) {
  val swapped: Boolean get() = status == "today_lift_swapped"
}

suspend fun SharedEngine.swapTodayLift(slotId: String, exerciseId: String): TodaySwap {
  val answer = call("swapTodayLift", buildJsonObject { put("slotId", slotId); put("exerciseId", exerciseId) })
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return viewJson.decodeFromJsonElement(answer.result as JsonObject)
}

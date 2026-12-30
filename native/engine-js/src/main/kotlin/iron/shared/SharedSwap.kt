// Pursuit Iron — swapping one lift of the next workout from its preview
// (rewrite-engine/today-swap-host.mjs), for that workout alone or in the
// program too. The engine keeps it either way, so Today, Plan, the preview and
// the started workout all show the same lift. During a workout, a lift done instead goes back to the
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
  val planned: Boolean = false,
  /** Takes today's swap back instead of making another. */
  val back: Boolean = false, val muscle: String? = null, val last: EditorLast? = null,
)

/** Best first; empty when this lift can't be swapped. [program]: a later week of the block has the lift, so the program can take the swap too. [mainLift]: it changes to another version of it, through the whole program. */
data class SwapChoices(val options: List<SwapOption>, val program: Boolean, val mainLift: Boolean = false)

suspend fun SharedEngine.swapOptions(slotId: String): SwapChoices {
  val answer = call("swapOptions", buildJsonObject { put("slotId", slotId) })
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  val found = answer.result as? JsonObject
  return SwapChoices((found?.get("options") as? JsonArray).orEmpty().mapNotNull { it as? JsonObject }.map { o ->
    SwapOption(
      (o["exerciseId"] as? JsonPrimitive)?.contentOrNull.orEmpty(), (o["name"] as? JsonPrimitive)?.contentOrNull.orEmpty(),
      (o["equipment"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull },
      (o["planned"] as? JsonPrimitive)?.booleanOrNull == true, muscle = (o["muscle"] as? JsonPrimitive)?.contentOrNull,
      last = (o["last"] as? JsonObject)?.let { viewJson.decodeFromJsonElement<EditorLast>(it) },
    )
  }, (found?.get("program") as? JsonPrimitive)?.booleanOrNull == true, (found?.get("mainLift") as? JsonPrimitive)?.booleanOrNull == true)
}

@Serializable
data class TodaySwapUndo(val slotId: String, val exerciseId: String, val scope: String = "today", val operationId: String? = null)

/** [text] says what happened; [undo] is the swap that takes it back. [why] when it wasn't made. */
@Serializable
data class TodaySwap(val status: String, val name: String = "", val from: String = "", val text: String = "", val undo: TodaySwapUndo? = null, val why: String? = null) {
  val swapped: Boolean get() = status == "today_lift_swapped"
}

/** [scope]: "today", or "program" for the rest of the block too. An undo goes in as it came. */
suspend fun SharedEngine.swapTodayLift(slotId: String, exerciseId: String, scope: String = "today", operationId: String? = null): TodaySwap {
  val answer = call("swapTodayLift", buildJsonObject {
    put("slotId", slotId); put("exerciseId", exerciseId); put("scope", scope); if (operationId != null) put("operationId", operationId)
  })
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return viewJson.decodeFromJsonElement(answer.result as JsonObject)
}

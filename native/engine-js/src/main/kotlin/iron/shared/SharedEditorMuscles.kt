// Pursuit Iron — the week by muscle in the program editor
// (rewrite-engine/editor-muscles.mjs, editor-muscle-sets.mjs): each muscle's
// sets across the week, its range, and every lift behind them with what its
// sets can change to. The web's muscle sheet shows the same.
package iron.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject

@Serializable
data class MuscleRange(val min: Double, val max: Double)

/** One lift of the week that works the muscle. [credit]: what a set of it counts; [limits]: the fewest and most sets, or null with [why]. */
@Serializable
data class MuscleLift(
  val dayId: String, val day: String, val slotId: String, val exerciseId: String, val name: String, val sets: Int, val credit: Double,
  val direct: Boolean, val limits: List<Int>? = null, val why: String? = null,
) {
  /** Which row it is, as the engine names it (liftKey). */
  val key: String get() = "$dayId $slotId"
}

/** [level]: low, ok or high against [range], or some with none. [text] is the count as every screen writes it, "7 +2". */
@Serializable
data class EditorMuscle(
  val key: String, val label: String, val range: MuscleRange? = null, val sets: Double, val direct: Double, val credited: Double,
  val text: String, val level: String, val levelText: String, val lifts: List<MuscleLift>,
)

@Serializable
data class MuscleSetsRefused(val dayId: String, val slotId: String, val name: String = "", val why: String)

private suspend fun SharedEngine.muscleCall(method: String, arg: JsonObject): JsonObject {
  val answer = call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result as? JsonObject ?: JsonObject(emptyMap())
}

/** [muscle] with other sets for some of its lifts ([sets] by [MuscleLift.key]), before anything changes. */
suspend fun SharedEngine.previewMuscleSets(muscle: EditorMuscle, sets: Map<String, Int>): EditorMuscle =
  viewJson.decodeFromJsonElement(muscleCall("previewMuscleSets", buildJsonObject {
    put("muscle", viewJson.encodeToJsonElement(muscle)); putJsonObject("sets") { sets.forEach { (k, n) -> put(k, n) } }
  })["muscle"]!!)

/** Changes the sets of several lifts at once, to the block's end; what the engine won't change comes back in [EditorChange.refused]. */
suspend fun SharedEngine.setMuscleSets(weekId: String, label: String, changes: List<MuscleLift>): EditorChange =
  viewJson.decodeFromJsonElement(muscleCall("setMuscleSets", buildJsonObject {
    put("weekId", weekId); put("label", label)
    putJsonArray("changes") { changes.forEach { l -> addJsonObject { put("dayId", l.dayId); put("slotId", l.slotId); put("name", l.name); put("sets", l.sets) } } }
  }))

// Pursuit Iron — the lifter's own words to the engine: how they feel today
// (shared-host checkIn, asked on Today) and their focus for the program
// (setBlockFocus, shown on Coach and with each draft).
package iron.shared

import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put

data class FeelOption(val id: String, val label: String, val sub: String, val on: Boolean)

/** "How do you feel?" as the engine asks it. chosen is null until answered today. */
data class TodayFeel(val title: String, val options: List<FeelOption>, val chosen: String?, val note: String) {
  /** The answer just tapped, shown while the engine saves it. */
  fun choosing(id: String) = copy(chosen = id, options = options.map { it.copy(on = it.id == id) })
}

/** One thing worth knowing before the workout: a headline and a sentence. */
data class TodayInsight(val title: String, val text: String)

/** Runs a call that saves one thing: null when saved, else the engine's reason. */
internal suspend fun SharedEngine.save(method: String, saved: String, arg: JsonObject): String? {
  val answer = call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  val r = answer.result as? JsonObject ?: return "REFUSED"
  fun str(k: String) = (r[k] as? JsonPrimitive)?.takeUnless { it is JsonNull }?.contentOrNull
  return if (str("status") == saved) null else str("reason") ?: "REFUSED"
}

/** Saves today's answer (a [FeelOption.id]). The engine's reason when it refuses, else null. */
suspend fun SharedEngine.checkIn(feel: String): String? = save("checkIn", "checkin_saved", buildJsonObject { put("feel", feel) })

/** Saves the lifter's focus for the selected program; empty clears it. The engine's reason when it refuses, else null. */
suspend fun SharedEngine.setBlockFocus(note: String): String? = save("setBlockFocus", "block_focus_saved", buildJsonObject { put("note", note) })

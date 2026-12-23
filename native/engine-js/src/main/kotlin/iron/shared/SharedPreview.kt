// Pursuit Iron — the next workout before it starts, from the shared engine
// (rewrite-engine/session-preview.mjs): its time, each lift's time, and what
// still fits when there is less time.
package iron.shared

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.put

data class PreviewLift(val slotId: String, val name: String, val sets: Int, val dose: String, val rir: Int?, val restSeconds: Int, val seconds: Int)

/** status is fits (all of it already does), shorter, too_short or unavailable. keep is sets per slot, 0 for a lift left out. */
data class SessionLength(val minutes: Int, val status: String, val seconds: Int?, val sets: Int?, val keep: Map<String, Int>, val reason: String? = null)

/** revision grows with every saved change, so an older answer can be told from a newer one. */
data class SessionPreview(val revision: Int, val title: String, val seconds: Int, val sets: Int, val lifts: List<PreviewLift>, val lengths: List<SessionLength>)

/** Null when there is no next workout. Each length in [minutes] costs the engine a review. */
suspend fun SharedEngine.sessionPreview(minutes: List<Int> = emptyList()): SessionPreview? {
  val answer = call("sessionPreview", buildJsonObject { put("minutes", JsonArray(minutes.map { JsonPrimitive(it) })) })
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  val r = answer.result as? JsonObject ?: return null
  fun JsonObject.value(key: String) = (this[key] as? JsonPrimitive)?.takeUnless { it is JsonNull }
  fun JsonObject.str(key: String) = value(key)?.contentOrNull
  fun JsonObject.int(key: String) = value(key)?.intOrNull
  if (r.str("status") != "preview_ready") return null
  return SessionPreview(
    revision = r.int("workspaceRevision") ?: 0, title = r.str("title").orEmpty(), seconds = r.int("seconds") ?: 0, sets = r.int("sets") ?: 0,
    lifts = (r["lifts"] as? JsonArray).orEmpty().mapNotNull { it as? JsonObject }.map {
      PreviewLift(it.str("slotId").orEmpty(), it.str("name").orEmpty(), it.int("sets") ?: 0, it.str("dose").orEmpty(), it.int("rir"), it.int("restSeconds") ?: 0, it.int("seconds") ?: 0)
    },
    lengths = (r["lengths"] as? JsonArray).orEmpty().mapNotNull { it as? JsonObject }.map {
      SessionLength(it.int("minutes") ?: 0, it.str("status").orEmpty(), it.int("seconds"), it.int("sets"),
        (it["keep"] as? JsonObject)?.mapValues { (_, v) -> (v as? JsonPrimitive)?.intOrNull ?: 0 }.orEmpty(), it.str("reason"))
    },
  )
}

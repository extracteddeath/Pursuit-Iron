// Pursuit Iron — the injury journal, as the web's Injuries screen and
// in-workout pain sheet keep it (shared-host injuries, reportInjury and
// resolveInjury). Today's changes for an injury are in SharedLive
// (protectLift, undoInjuryChange).
package iron.shared

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put

/**
 * One injury: its newest report. [region] is the engine's (shoulder, elbow,
 * wrist, hip, knee, ankle, neck, upper_back, lower_back, chest, core);
 * [level] twinge, sore or sharp; [impact] monitor, reduce or skip.
 * Times are epoch milliseconds.
 */
data class Injury(
  val injuryId: String, val region: String, val side: String, val level: String?, val impact: String, val note: String,
  val reportedAt: Long?, val resolvedAt: Long?,
)

/** A lift of today's workout an open injury touches, and how many of its sets the engine would skip. */
data class InjuryLift(val slotId: String, val exerciseId: String, val impact: String, val setsToSkip: Int, val trimmable: Boolean)

/** [undo] is "sets" or "load" when today's last injury change can be undone. */
data class InjuryJournal(val active: List<Injury>, val resolved: List<Injury>, val lifts: List<InjuryLift>, val undo: String?)

private fun JsonObject.s(k: String) = (this[k] as? JsonPrimitive)?.takeUnless { it is JsonNull }?.contentOrNull
private fun JsonObject.list(k: String) = (this[k] as? JsonArray).orEmpty().mapNotNull { it as? JsonObject }

private suspend fun SharedEngine.injuryCall(method: String, arg: JsonObject? = null): JsonObject {
  val answer = call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result as? JsonObject ?: JsonObject(emptyMap())
}

private fun injury(o: JsonObject) = Injury(
  o.s("injuryId").orEmpty(), o.s("region").orEmpty(), o.s("side") ?: "unspecified", o.s("level"), o.s("impact") ?: "monitor", o.s("note").orEmpty(),
  (o["reportedAt"] as? JsonPrimitive)?.longOrNull, (o["resolvedAt"] as? JsonPrimitive)?.longOrNull,
)

/** The journal, or null when the engine can't read it. */
suspend fun SharedEngine.injuries(): InjuryJournal? {
  val r = injuryCall("injuries")
  if (r.s("status") != "injuries_ready") return null
  return InjuryJournal(
    r.list("active").map(::injury), r.list("resolved").map(::injury),
    r.list("lifts").map { InjuryLift(it.s("slotId").orEmpty(), it.s("exerciseId").orEmpty(), it.s("impact") ?: "monitor",
      (it["setsToSkip"] as? JsonPrimitive)?.intOrNull ?: 0, it.s("trimmable") != "false") },
    r.s("undo"),
  )
}

/**
 * A pain report: a new injury, or the newest report of [injuryId] (or of an
 * open one in the same region). Null when saved, else the engine's reason.
 */
suspend fun SharedEngine.reportInjury(region: String, level: String, impact: String?, note: String, injuryId: String? = null): String? =
  injuryCall("reportInjury", buildJsonObject {
    put("region", region); put("level", level); impact?.let { put("impact", it) }; put("note", note); injuryId?.let { put("injuryId", it) }
  }).let { if (it.s("status") == "injury_saved") null else it.s("reason") ?: "REFUSED" }

/** Marks an injury resolved. Null when saved, else the engine's reason. */
suspend fun SharedEngine.resolveInjury(injuryId: String): String? =
  injuryCall("resolveInjury", buildJsonObject { put("injuryId", injuryId) }).let { if (it.s("status") == "injury_saved") null else it.s("reason") ?: "REFUSED" }

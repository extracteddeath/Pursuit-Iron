// Pursuit Iron — lifts the lifter adds to the selected program themselves,
// such as neck work (shared-host ownLifts, ownLiftOptions, reviewOwnLift,
// saveOwnLift; rewrite-engine/own-lifts.mjs). The engine keeps them beside its
// weeks and puts each into its day's workout when that workout starts, from
// the next week not yet done. Refresh, Optimize and Restart keep them. A
// deload week takes half the sets. Nothing is refused for length: a review
// says how long the day becomes against the session length.
package iron.shared

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.put

/** next: what the next week not yet done asks for (sets, rep range, RIR, rest seconds), or null in a phase without one. */
data class OwnLift(val slotId: String, val exerciseId: String, val name: String, val sets: Int, val fromWeek: Int, val next: OwnLiftDose?)
data class OwnLiftDose(val sets: Int, val repsLow: Int, val repsHigh: Int, val rir: Int, val restSeconds: Int)
data class OwnLiftDay(val dayId: String, val day: Int, val label: String, val lifts: List<OwnLift>)
/** editable: lifts can be added or removed now (no workout running, weeks left). */
data class OwnLifts(val editable: Boolean, val days: List<OwnLiftDay>)
/** muscles: what it mainly trains, by key (muscle-parts.mjs). mine: a lift the lifter made (listed first). barbellNote: the engine's words when adding it passes the day's barbell limit (still allowed). */
data class OwnLiftOption(val exerciseId: String, val name: String, val muscles: List<String>, val mine: Boolean = false, val barbellNote: String? = null)
/** One week still to come: the day's minutes before and after, and the session length (null when the engine has none). */
data class OwnLiftWeek(val week: Int, val phase: String, val beforeMinutes: Int?, val afterMinutes: Int?, val limitMinutes: Int?)
/** refused is the engine's reason when it won't; otherwise the lift's name and each week's length. barbellNote: the day passes its barbell limit (still allowed). */
data class OwnLiftReview(val name: String, val weeks: List<OwnLiftWeek>, val refused: String?, val barbellNote: String? = null)

private suspend fun SharedEngine.own(method: String, arg: JsonObject? = null): JsonObject {
  val answer = if (arg == null) call(method) else call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result as? JsonObject ?: JsonObject(emptyMap())
}
private fun JsonObject.str(k: String) = (this[k] as? JsonPrimitive)?.takeUnless { it is JsonNull }?.contentOrNull
private fun JsonObject.int(k: String) = (this[k] as? JsonPrimitive)?.takeUnless { it is JsonNull }?.intOrNull
private fun JsonObject.list(k: String) = (this[k] as? JsonArray).orEmpty().mapNotNull { it as? JsonObject }

suspend fun SharedEngine.ownLifts(): OwnLifts? {
  val r = own("ownLifts")
  if (r.str("status") != "own_lifts_ready") return null
  return OwnLifts(
    editable = (r["editable"] as? JsonPrimitive)?.booleanOrNull == true,
    days = r.list("days").map { d ->
      OwnLiftDay(d.str("dayId").orEmpty(), d.int("day") ?: 0, d.str("label").orEmpty(), d.list("lifts").map { l ->
        val n = l["next"] as? JsonObject
        val reps = (n?.get("reps") as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.intOrNull }
        OwnLift(l.str("slotId").orEmpty(), l.str("exerciseId").orEmpty(), l.str("name").orEmpty(), l.int("sets") ?: 0, l.int("fromWeek") ?: 1,
          if (n == null || reps.size != 2) null else OwnLiftDose(n.int("sets") ?: 0, reps[0], reps[1], n.int("rir") ?: 0, n.int("restSeconds") ?: 0))
      })
    },
  )
}

suspend fun SharedEngine.ownLiftOptions(dayId: String): List<OwnLiftOption> =
  own("ownLiftOptions", buildJsonObject { put("dayId", dayId) }).list("options").map { o ->
    OwnLiftOption(o.str("exerciseId").orEmpty(), o.str("name").orEmpty(), (o["muscles"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull },
      (o["mine"] as? JsonPrimitive)?.booleanOrNull == true, o.str("barbellLimitText"))
  }

private fun addEdit(dayId: String, exerciseId: String, sets: Int) = buildJsonObject { put("action", "add"); put("dayId", dayId); put("exerciseId", exerciseId); put("sets", sets) }
private fun removeEdit(slotId: String) = buildJsonObject { put("action", "remove"); put("slotId", slotId) }

/** What adding exerciseId to dayId with sets sets would do to the day's length, saving nothing. */
suspend fun SharedEngine.reviewOwnLift(dayId: String, exerciseId: String, sets: Int): OwnLiftReview {
  val r = own("reviewOwnLift", addEdit(dayId, exerciseId, sets))
  if (r.str("status") != "own_lift_review") return OwnLiftReview("", emptyList(), r.str("reason") ?: "REFUSED")
  return OwnLiftReview(r.str("name").orEmpty(), r.list("weeks").map { w ->
    OwnLiftWeek(w.int("absoluteWeek") ?: 0, w.str("phase").orEmpty(), w.int("beforeMinutes"), w.int("afterMinutes"), w.int("limitMinutes"))
  }, null, r.str("barbellLimitText"))
}

/** Adds the lift; null when saved, otherwise the engine's reason. */
suspend fun SharedEngine.addOwnLift(dayId: String, exerciseId: String, sets: Int): String? {
  val r = own("saveOwnLift", addEdit(dayId, exerciseId, sets))
  return if (r.str("status") == "own_lift_saved") null else r.str("reason") ?: "REFUSED"
}

/** Removes the lift slotId names; null when saved, otherwise the engine's reason. */
suspend fun SharedEngine.removeOwnLift(slotId: String): String? {
  val r = own("saveOwnLift", removeEdit(slotId))
  return if (r.str("status") == "own_lift_saved") null else r.str("reason") ?: "REFUSED"
}

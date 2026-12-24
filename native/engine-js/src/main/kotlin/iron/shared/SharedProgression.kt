// Pursuit Iron — how one lift of the program progresses (shared-host
// progressionOptions and changeProgression), and the logger's tip for it. The
// texts are the engine's, so the app and the web say the same.
package iron.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put

/** What to aim for on this lift today, from its method and target. */
@Serializable
data class LoggerTip(val title: String, val text: String)

data class ProgressionWay(val id: String, val title: String, val summary: String, val rule: String, val active: Boolean, val editable: Boolean)

/** A percentage scheme. basis names the weight its percentages are of; why says what rules it out, if anything does. */
data class ProgressionScheme(
  val key: String, val title: String, val summary: String, val basis: String, val why: String?, val active: Boolean, val span: String?, val sets: List<String>,
)

/**
 * needs is why the method can't change yet: LOG_LIFT_FIRST (the engine wants one
 * logged set of it) or EQUIPMENT_WEIGHTS_UNKNOWN (the gym doesn't list its weights).
 */
data class ProgressionOptions(val slotId: String, val note: String, val ways: List<ProgressionWay>, val schemes: List<ProgressionScheme>, val needs: String?)

/** One change to one lift: a method, a scheme with its starting weight, or neither to clear the scheme. */
@Serializable
data class ProgressionChange(
  val planId: String, val slotId: String, val label: String, val method: String? = null, val scheme: String? = null, val startingWeight: Double? = null,
)

/** span is the weeks it covers ("weeks 2–4"); partly means some weeks stay as planned. reason is why nothing changed. */
data class ProgressionResult(val changed: Boolean, val span: String, val partly: Boolean, val reason: String?)

private fun JsonObject.str(k: String) = (this[k] as? JsonPrimitive)?.takeUnless { it is JsonNull }?.contentOrNull
private fun JsonObject.yes(k: String) = (this[k] as? JsonPrimitive)?.booleanOrNull == true
private fun JsonObject.items(k: String) = (this[k] as? JsonArray).orEmpty().mapNotNull { it as? JsonObject }

private suspend fun SharedEngine.ask(method: String, arg: JsonObject): JsonObject {
  val answer = call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result as? JsonObject ?: JsonObject(emptyMap())
}

/** The ways the lift in [slotId] can progress; null when the program has no more sessions of it. */
suspend fun SharedEngine.progressionOptions(slotId: String): ProgressionOptions? {
  val r = ask("progressionOptions", buildJsonObject { put("slotId", slotId) })
  if (r.str("status") != "progression_ready") return null
  return ProgressionOptions(
    slotId, r.str("note").orEmpty(),
    r.items("methods").map { ProgressionWay(it.str("id").orEmpty(), it.str("title").orEmpty(), it.str("summary").orEmpty(), it.str("rule").orEmpty(), it.yes("active"), it.yes("editable")) },
    r.items("schemes").map { s ->
      ProgressionScheme(
        s.str("key").orEmpty(), s.str("title").orEmpty(), s.str("summary").orEmpty(),
        ((s["basis"] as? JsonArray)?.lastOrNull() as? JsonPrimitive)?.contentOrNull.orEmpty(),
        s.str("why"), s.yes("active"), s.str("span"), s.items("rows").map { "${it.str("reps")} × ${it.str("pct")}" },
      )
    },
    r.str("needs"),
  )
}

/** Changes the lift for the weeks still to come. The lifter's tap is the approval. */
suspend fun SharedEngine.changeProgression(change: ProgressionChange): ProgressionResult {
  val r = ask("changeProgression", buildJsonObject {
    put("slotId", change.slotId)
    if (change.method != null) put("method", change.method) else put("scheme", change.scheme)
    change.startingWeight?.let { put("startingWeight", it) }
  })
  return ProgressionResult(r.str("status") == "progression_changed", r.str("span").orEmpty(), r.yes("partly"), r.str("reason"))
}

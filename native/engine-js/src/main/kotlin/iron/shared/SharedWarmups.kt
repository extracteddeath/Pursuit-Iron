// Pursuit Iron — warm-up sets from the shared engine
// (rewrite-engine/warmup-policy.mjs), rounded down to the registered gym's
// own weights.
package iron.shared

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.put

/** step is empty_bar, ramp or primer; percent is of the working weight. */
data class WarmupSet(val load: Double, val reps: Int, val restSeconds: Int, val percent: Int, val step: String)

/** loads is every weight this gym can make for the lift; bar is set for barbell lifts. working is null until a weight is chosen. */
data class WarmupPlan(val working: Double?, val bar: Double?, val loads: List<Double>, val sets: List<WarmupSet>)

/** Null when the gym has no weights set up for the lift. [preset] is minimal, express, standard or heavy_ramp. */
suspend fun SharedEngine.warmups(exerciseId: String, load: Double?, preset: String, openWithBar: Boolean = true): WarmupPlan? {
  val answer = call("warmups", buildJsonObject { put("exerciseId", exerciseId); put("load", load); put("preset", preset); put("openWithBar", openWithBar) })
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  val r = answer.result as? JsonObject ?: return null
  fun JsonObject.value(key: String) = (this[key] as? JsonPrimitive)?.takeUnless { it is JsonNull }
  if (r.value("status")?.contentOrNull != "warmups_ready") return null
  return WarmupPlan(
    working = r.value("working")?.doubleOrNull, bar = r.value("bar")?.doubleOrNull,
    loads = (r["loads"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.doubleOrNull },
    sets = (r["sets"] as? JsonArray).orEmpty().mapNotNull { x ->
      val o = x as? JsonObject ?: return@mapNotNull null
      WarmupSet(o.value("load")?.doubleOrNull ?: return@mapNotNull null, o.value("reps")?.intOrNull ?: 0, o.value("restSeconds")?.intOrNull ?: 0,
        o.value("percent")?.intOrNull ?: 0, o.value("step")?.contentOrNull ?: "ramp")
    },
  )
}

// Pursuit Iron — iron/shared/SharedPlans.kt
//
// Program actions the native switcher takes, as the shared engine's own:
// select a plan, review and refresh / restart / duplicate one (shared-host
// reviewPlanChange, reconstructPlan), and undo that change.
package iron.shared

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put

/** changed: a new plan state was accepted. planId is the plan selected after it; operationId undoes it. */
data class PlanChange(val changed: Boolean, val planId: String?, val operationId: String?, val reason: String?)

private suspend fun SharedEngine.plain(method: String, arg: JsonObject): JsonObject {
  val answer = call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result as? JsonObject ?: JsonObject(emptyMap())
}

private fun JsonObject.s(k: String) = (this[k] as? JsonPrimitive)?.contentOrNull

/** Selects planId; true when it is the engine's selected plan afterwards. */
suspend fun SharedEngine.selectPlan(planId: String): Boolean =
  plain("selectPlan", buildJsonObject { put("planId", planId) }).s("status") == "plan_selected"

/**
 * Refreshes, restarts or duplicates planId (operation: refresh, restart,
 * duplicate). Restart and duplicate make a new plan, selected afterwards. A
 * refresh with nothing to change comes back unchanged with the same plan.
 */
suspend fun SharedEngine.reconstructPlan(planId: String, operation: String, fingerprint: String? = null): PlanChange {
  val r = plain("reconstructPlan", buildJsonObject { put("planId", planId); put("operation", operation); fingerprint?.let { put("fingerprint", it) } })
  return when (r.s("status")) {
    "plan_changed" -> PlanChange(true, r.s("planId"), r.s("operationId"), null)
    "plan_unchanged" -> PlanChange(false, planId, null, null)
    else -> PlanChange(false, null, null, r.s("reason") ?: "refused")
  }
}

/**
 * What refresh, restart or duplicate would change for planId, before anything
 * is applied: the rows the web's Update the program screen shows, and the
 * fingerprint reconstructPlan applies. unchanged: nothing to change; refused:
 * the engine's reason it can't.
 */
data class PlanChangeReview(val rows: List<Pair<String, String>>, val fingerprint: String?, val unchanged: Boolean, val refused: String?)

suspend fun SharedEngine.reviewPlanChange(planId: String, operation: String): PlanChangeReview {
  val r = plain("reviewPlanChange", buildJsonObject { put("planId", planId); put("operation", operation) })
  return when (r.s("status")) {
    "plan_change_review" -> PlanChangeReview(
      (r["rows"] as? kotlinx.serialization.json.JsonArray).orEmpty().mapNotNull { (it as? JsonObject)?.let { o -> (o.s("label") ?: return@mapNotNull null) to (o.s("value") ?: "") } },
      r.s("fingerprint"), unchanged = false, refused = null,
    )
    "plan_unchanged" -> PlanChangeReview(emptyList(), null, unchanged = true, refused = null)
    else -> PlanChangeReview(emptyList(), null, unchanged = false, refused = r.s("reason") ?: "refused")
  }
}

/** Undoes the plan change operationId names; the plan selected afterwards, or null when it can't. */
suspend fun SharedEngine.undoPlanChange(operationId: String): String? {
  val r = plain("undoPlanChange", buildJsonObject { put("operationId", operationId) })
  return if (r.s("status") == "plan_change_undone") r.s("planId") else null
}

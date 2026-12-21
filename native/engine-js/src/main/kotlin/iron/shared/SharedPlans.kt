// Pursuit Iron — iron/shared/SharedPlans.kt
//
// Program actions the native switcher takes, as the shared engine's own:
// select a plan, refresh / restart / duplicate one (shared-host
// reconstructPlan), and undo that change.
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
suspend fun SharedEngine.reconstructPlan(planId: String, operation: String): PlanChange {
  val r = plain("reconstructPlan", buildJsonObject { put("planId", planId); put("operation", operation) })
  return when (r.s("status")) {
    "plan_changed" -> PlanChange(true, r.s("planId"), r.s("operationId"), null)
    "plan_unchanged" -> PlanChange(false, planId, null, null)
    else -> PlanChange(false, null, null, r.s("reason") ?: "refused")
  }
}

/** Undoes the plan change operationId names; the plan selected afterwards, or null when it can't. */
suspend fun SharedEngine.undoPlanChange(operationId: String): String? {
  val r = plain("undoPlanChange", buildJsonObject { put("operationId", operationId) })
  return if (r.s("status") == "plan_change_undone") r.s("planId") else null
}

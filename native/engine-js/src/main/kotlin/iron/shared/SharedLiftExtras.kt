// Pursuit Iron — a lift's one-rep max goal and its machines, each with its own
// weights and records (shared-host liftGoal, saveLiftGoal, liftMachines,
// saveLiftMachine, useLiftMachine, removeLiftMachine; rewrite-engine/lift-goal.mjs
// and lift-machines.mjs). The texts are the engine's, the same on the web.
package iron.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

/** can is false before the lift is logged once. percent of the way to target; suggestion is a first goal to offer. All in unit. */
@Serializable
data class LiftGoal(
  val can: Boolean = false, val title: String = "", val text: String = "", val unit: String? = null,
  val target: Double? = null, val best: Double? = null, val percent: Int? = null, val reached: Boolean = false, val suggestion: Double? = null,
)

@Serializable
data class MachineWeights(val minimum: Double, val maximum: Double, val increment: Double, val unit: String = "lb")

/** using: the next workout is on it. own: the lifter added it here, so it can be taken out here. */
@Serializable
data class LiftMachine(val id: String, val label: String, val using: Boolean = false, val own: Boolean = false, val weights: MachineWeights? = null, val text: String = "")

/** can: a cable, machine or Smith lift at a gym that is set up. start: the weights to offer for a new one. */
@Serializable
data class LiftMachines(val exerciseId: String, val can: Boolean = false, val gymLabel: String? = null, val machines: List<LiftMachine> = emptyList(), val start: MachineWeights? = null)

/** What a change answered: the view as it now stands, or why not, in words for the lifter. */
data class ExtrasChange<T>(val view: T?, val reason: String? = null, val message: String? = null)

private fun JsonObject.words(key: String) = (this[key] as? JsonPrimitive)?.takeUnless { it is JsonNull }?.contentOrNull

private suspend fun <T> SharedEngine.extras(method: String, ready: String, arg: JsonObject, read: (JsonElement) -> T): ExtrasChange<T> {
  val answer = call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  val r = answer.result as? JsonObject ?: JsonObject(emptyMap())
  return if (r.words("status") == ready) ExtrasChange(read(r)) else ExtrasChange(null, r.words("reason") ?: "REFUSED", r.words("message") ?: "Not saved. Try again.")
}

private suspend fun SharedEngine.goal(method: String, arg: JsonObject) = extras(method, "lift_goal_ready", arg) { viewJson.decodeFromJsonElement<LiftGoal>(it) }
private suspend fun SharedEngine.machines(method: String, arg: JsonObject) = extras(method, "lift_machines_ready", arg) { viewJson.decodeFromJsonElement<LiftMachines>(it) }

suspend fun SharedEngine.liftGoal(exerciseId: String): LiftGoal? = goal("liftGoal", buildJsonObject { put("exerciseId", exerciseId) }).view

/** [target] in the goal's own unit; null takes the goal off. */
suspend fun SharedEngine.saveLiftGoal(exerciseId: String, target: Double?): ExtrasChange<LiftGoal> =
  goal("saveLiftGoal", buildJsonObject { put("exerciseId", exerciseId); put("target", target) })

suspend fun SharedEngine.liftMachines(exerciseId: String): LiftMachines? =
  machines("liftMachines", buildJsonObject { put("exerciseId", exerciseId) }).view

/** A new machine ([machineId] null), which the next workout then uses, or one changed. */
suspend fun SharedEngine.saveLiftMachine(exerciseId: String, machineId: String?, label: String, weights: MachineWeights?): ExtrasChange<LiftMachines> =
  machines("saveLiftMachine", buildJsonObject {
    put("exerciseId", exerciseId); put("machineId", machineId); put("label", label)
    if (weights != null) putJsonObject("weights") { put("minimum", weights.minimum); put("maximum", weights.maximum); put("increment", weights.increment) }
  })

/**
 * The machine for the next workout or, during one, for the sets of the lift
 * still to do. NEEDS_WEIGHT asks for [load], a first weight on a machine with no history.
 */
suspend fun SharedEngine.useLiftMachine(exerciseId: String, machineId: String, load: Double? = null): ExtrasChange<LiftMachines> =
  machines("useLiftMachine", buildJsonObject { put("exerciseId", exerciseId); put("machineId", machineId); put("load", load) })

suspend fun SharedEngine.removeLiftMachine(exerciseId: String, machineId: String): ExtrasChange<LiftMachines> =
  machines("removeLiftMachine", buildJsonObject { put("exerciseId", exerciseId); put("machineId", machineId) })

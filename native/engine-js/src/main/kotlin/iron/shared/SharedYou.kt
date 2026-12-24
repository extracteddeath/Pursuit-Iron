// Pursuit Iron — the You screen's numbers from the shared engine
// (rewrite-engine/you-stats-view.mjs, the same numbers the web You screen shows).
//
// Workouts, working sets, records, streaks, the next workout milestone and the
// best estimated 1RM. A number the engine doesn't have is null, never made up.
package iron.shared

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.put

data class YouStats(
  val workouts: Int?,
  val workingSets: Int?,
  /** All-time records. */
  val records: Int?,
  val currentStreakWeeks: Int?,
  val bestStreakWeeks: Int?,
  /** Epoch milliseconds of the newest finished workout. */
  val lastWorkoutAt: Long?,
  val milestoneTarget: Int,
  /** 0–1 toward [milestoneTarget]. */
  val milestoneProgress: Float,
  /** Pounds, rounded; with the lift it was estimated for. */
  val bestE1rm: Int?,
  val bestE1rmLift: String?,
)

private fun JsonElement?.obj(): JsonObject = this as? JsonObject ?: JsonObject(emptyMap())
private fun JsonObject.value(key: String) = (this[key] as? JsonPrimitive)?.takeUnless { it is JsonNull }
private fun JsonObject.num(key: String) = value(key)?.doubleOrNull

/** Null when the engine can't read its dashboards. */
suspend fun SharedEngine.youStats(): YouStats? {
  val answer = call("youStats", buildJsonObject { put("unit", "lb") })
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  val r = answer.result.obj()
  if (r.value("status")?.contentOrNull != "you_stats_ready") return null
  val milestone = r["milestone"].obj()
  val best = (r["bestE1rm"] as? JsonObject)
  return YouStats(
    workouts = r.num("workouts")?.toInt(), workingSets = r.num("workingSets")?.toInt(), records = r.num("records")?.toInt(),
    currentStreakWeeks = r.num("currentStreakWeeks")?.toInt(), bestStreakWeeks = r.num("bestStreakWeeks")?.toInt(),
    lastWorkoutAt = r.num("lastWorkoutAt")?.toLong(),
    milestoneTarget = milestone.num("target")?.toInt() ?: 1, milestoneProgress = milestone.num("progress")?.toFloat() ?: 0f,
    bestE1rm = best?.num("value")?.toInt(), bestE1rmLift = best?.value("lift")?.contentOrNull,
  )
}

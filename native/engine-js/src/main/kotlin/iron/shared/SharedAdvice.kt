// Pursuit Iron — next-set coaching and adaptive rest: the engine's suggestions
// while a workout runs (shared-host workoutAdvice, useAdvice) and whether the
// program gives them (workoutReviews, setWorkoutReviews). The lifter always
// decides, and an answer changes today only.
package iron.shared

import kotlin.math.roundToInt
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.put

private const val LB_PER_KG = 2.20462262185

/** Another weight or other reps for the set at [rowId]: down after misses, up after an easy set. Weights are pounds. */
data class NextSetAdvice(val id: String, val rowId: String, val fromLbs: Double, val fromReps: Int, val toLbs: Double, val toReps: Int, val why: String)

/** Another length for the rest before the set at [rowId]. */
data class RestAdvice(val id: String, val rowId: String, val plannedSeconds: Int, val proposedSeconds: Int, val why: String)

data class WorkoutAdvice(val nextSet: NextSetAdvice?, val rest: RestAdvice?)

/** What the program suggests during a workout. [lighter] lets [nextSet] go under the weight double progression set. */
data class WorkoutReviews(val nextSet: Boolean, val lighter: Boolean, val rest: Boolean)

private fun JsonElement?.obj() = this as? JsonObject
private fun JsonObject.value(k: String) = (this[k] as? JsonPrimitive)?.takeUnless { it is JsonNull }
private fun JsonObject.str(k: String) = value(k)?.contentOrNull.orEmpty()

private suspend fun SharedEngine.ask(method: String, arg: JsonObject? = null): JsonObject? {
  val answer = call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result.obj()
}

/** The engine's suggestions for a lift after its last logged set, or null when it has none. */
suspend fun SharedEngine.workoutAdvice(slotId: String): WorkoutAdvice? {
  val r = ask("workoutAdvice", buildJsonObject { put("slotId", slotId) }) ?: return null
  if (r.str("status") != "advice_ready") return null
  val live = r["live"].obj()?.let { a ->
    val from = a["from"].obj(); val to = a["to"].obj()
    fun lbs(o: JsonObject?) = (o?.value("load")?.doubleOrNull ?: 0.0) * if (a.str("unit") == "kg") LB_PER_KG else 1.0
    // The engine gives reps as one number or a range; the last is the one to aim for.
    fun reps(o: JsonObject?) = (o?.get("reps") as? kotlinx.serialization.json.JsonArray)?.lastOrNull()?.let { (it as? JsonPrimitive)?.intOrNull } ?: o?.value("reps")?.intOrNull ?: 0
    NextSetAdvice(a.str("id"), a.str("rowId"), lbs(from), reps(from), lbs(to), reps(to), a.str("why"))
  }
  val rest = r["rest"].obj()?.let { a ->
    fun seconds(k: String) = a.value(k)?.doubleOrNull?.roundToInt() ?: 0
    RestAdvice(a.str("id"), a.str("rowId"), seconds("plannedSeconds"), seconds("proposedSeconds"), a.str("why"))
  }
  return if (live == null && rest == null) null else WorkoutAdvice(live, rest)
}

/** Applies one suggestion to today's workout. Null when applied, else the engine's reason. */
suspend fun SharedEngine.useAdvice(nextSet: Boolean, id: String): String? =
  ask("useAdvice", buildJsonObject { put("kind", if (nextSet) "live" else "rest"); put("adviceId", id) })
    .let { if (it?.str("status") == "workout_ready") null else it?.str("reason")?.ifBlank { null } ?: "REFUSED" }

/** Null without a program. */
suspend fun SharedEngine.workoutReviews(): WorkoutReviews? =
  ask("workoutReviews")?.let { WorkoutReviews(it.value("nextSet")?.booleanOrNull == true, it.value("lighter")?.booleanOrNull == true, it.value("rest")?.booleanOrNull == true) }

/** Turns a suggestion on or off for the workouts still to come; null leaves one as it is. Null when done, else the engine's reason. */
suspend fun SharedEngine.setWorkoutReviews(nextSet: Boolean? = null, lighter: Boolean? = null, rest: Boolean? = null): String? =
  ask("setWorkoutReviews", buildJsonObject { nextSet?.let { put("nextSet", it) }; lighter?.let { put("lighter", it) }; rest?.let { put("rest", it) } })
    .let { if (it?.str("status") == "workout_reviews_changed") null else it?.str("reason")?.ifBlank { null } ?: "REFUSED" }

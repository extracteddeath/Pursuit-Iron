// Pursuit Iron — the program's schedule, from the shared engine.
//
// Sessions run in order on any day, or on fixed weekdays. The engine's calendar
// decides what may move (rewrite-engine/schedule-view.mjs); each change here is
// the lifter's own choice, reviewed and accepted in one call.
package iron.shared

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

/** One session on the calendar. date is null when sessions run in order. */
data class ScheduledSession(val id: String, val title: String, val week: Int, val date: String?, val missed: Boolean)

/** One training day of the week; weekday is 0 for Monday, null when sessions run in order. */
data class ScheduleDay(val title: String, val weekday: Int?)

data class ScheduleView(
  val planId: String, val fixed: Boolean, val today: String, val canStart: Boolean,
  val days: List<ScheduleDay>, val upcoming: List<ScheduledSession>, val skipped: List<ScheduledSession>,
)

/** refused is the engine's reason, or null when saved; operationId undoes the change. */
data class ScheduleChange(val refused: String?, val operationId: String?)

/** What trainToday did: moved is false when the next workout could already start. */
data class TrainToday(val moved: Boolean, val refused: String?, val title: String?, val restMoved: Boolean)

sealed interface ScheduleChoice {
  /** Fixed weekdays, 0 for Monday: one for each training day. */
  data class Weekdays(val days: Set<Int>) : ScheduleChoice
  data object AnyDay : ScheduleChoice
  /** rest also moves every later session by the same amount. date is yyyy-mm-dd. */
  data class Move(val id: String, val date: String, val rest: Boolean) : ScheduleChoice
  data class Skip(val id: String) : ScheduleChoice
  data class Restore(val id: String) : ScheduleChoice
}

private fun JsonElement?.obj(): JsonObject = this as? JsonObject ?: JsonObject(emptyMap())
private fun JsonObject.arr(key: String): List<JsonElement> = (this[key] as? JsonArray) ?: emptyList()
private fun JsonObject.value(key: String) = (this[key] as? JsonPrimitive)?.takeUnless { it is JsonNull }
private fun JsonObject.str(key: String) = value(key)?.contentOrNull
private fun JsonObject.int(key: String) = value(key)?.intOrNull
private fun JsonObject.bool(key: String) = value(key)?.booleanOrNull ?: false

private suspend fun SharedEngine.ask(method: String, arg: JsonObject? = null): JsonObject {
  val answer = if (arg == null) call(method) else call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result.obj()
}

/** Null when the engine holds no selected program. */
suspend fun SharedEngine.schedule(): ScheduleView? {
  val r = ask("schedule")
  if (r.str("status") != "schedule_ready") return null
  fun sessions(key: String) = r.arr(key).map { x -> x.obj().let { ScheduledSession(it.str("id") ?: "", it.str("title") ?: "", it.int("week") ?: 1, it.str("date"), it.bool("missed")) } }
  return ScheduleView(
    planId = r.str("planId") ?: return null, fixed = r.bool("fixed"), today = r.str("today") ?: return null, canStart = r.bool("canStart"),
    days = r.arr("days").map { x -> x.obj().let { ScheduleDay(it.str("title") ?: "", it.int("weekday")) } },
    upcoming = sessions("upcoming"), skipped = sessions("skipped"),
  )
}

suspend fun SharedEngine.changeSchedule(choice: ScheduleChoice): ScheduleChange {
  val r = ask("changeSchedule", buildJsonObject {
    when (choice) {
      is ScheduleChoice.Weekdays -> { put("action", "weekdays"); putJsonArray("weekdays") { choice.days.sorted().forEach { add(JsonPrimitive(it)) } } }
      ScheduleChoice.AnyDay -> put("action", "any_day")
      is ScheduleChoice.Move -> { put("action", "move"); put("sessionId", choice.id); put("date", choice.date); put("rest", choice.rest) }
      is ScheduleChoice.Skip -> { put("action", "skip"); put("sessionId", choice.id) }
      is ScheduleChoice.Restore -> { put("action", "restore"); put("sessionId", choice.id) }
    }
  })
  return ScheduleChange(if (r.str("status") == "schedule_changed") null else r.str("reason") ?: "REFUSED", r.str("operationId"))
}

/** Lets the next workout start today: on fixed weekdays it is moved to today when it is due another day. */
suspend fun SharedEngine.trainToday(): TrainToday {
  val r = ask("trainToday")
  val status = r.str("status")
  return TrainToday(status == "schedule_changed", if (status == "schedule_not_changed") r.str("reason") ?: "REFUSED" else null, r.str("title"), r.bool("rest"))
}

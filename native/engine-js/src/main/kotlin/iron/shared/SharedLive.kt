// Pursuit Iron — the workout under way in the engine, set by set, through the
// same engine calls the web logger makes (shared-host startWorkout or
// startQuickWorkout, logSet,
// editSet, undoSet, addSet, swapInWorkout, undoSwapInWorkout, addToWorkout, finishWorkout,
// discardWorkout). Loads are in pounds here; a gym that loads in kilograms is
// converted the way recordWorkout does it.
package iron.shared

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import kotlin.math.roundToInt

private const val LB_PER_KG = 2.20462262185

/**
 * One working set in the engine. [done] is what was logged; [startLbs] is the
 * weight the logger fills in for a set still to do, by the web logger's rule.
 */
data class LiveSet(val rowId: String, val status: String, val unit: String, val done: LoggedSet?, val startLbs: Double?) {
  val pending: Boolean get() = status == "pending"

  /** [lbs] as this set's equipment is loaded. */
  internal fun inUnit(lbs: Double) = if (unit == "kg") (lbs / LB_PER_KG * 4).roundToInt() / 4.0 else lbs

  /** Whether [set] is what the engine already has here. */
  fun holds(set: LoggedSet): Boolean = done != null && done.reps == set.reps && done.rir == set.rir && inUnit(done.loadLbs) == inUnit(set.loadLbs)
}

/** sets are the lift's working sets, in the engine's order; swappedFrom is the slot a swapped-in lift stands in for. */
data class LiveLift(val slotId: String, val exerciseId: String, val sets: List<LiveSet>, val swappedFrom: String? = null)

data class LiveWorkout(val workoutId: String, val lifts: List<LiveLift>)

/** workout is null when the engine refused the change, and reason says why. */
data class LiveChange(val workout: LiveWorkout?, val reason: String?)

private fun JsonElement?.obj() = this as? JsonObject ?: JsonObject(emptyMap())
private fun JsonObject.items(k: String) = (this[k] as? JsonArray).orEmpty().map { it.obj() }
private fun JsonObject.value(k: String) = (this[k] as? JsonPrimitive)?.takeUnless { it is JsonNull }
private fun JsonObject.str(k: String) = value(k)?.contentOrNull

private suspend fun SharedEngine.live(method: String, arg: JsonObject? = null): JsonObject {
  val answer = call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result.obj()
}

private fun parse(r: JsonObject): LiveWorkout? = if (r.str("status") != "workout_ready") null else LiveWorkout(
  r.str("workoutId").orEmpty(),
  r.items("exercises").map { e ->
    LiveLift(e.str("slotId").orEmpty(), e.str("exerciseId").orEmpty(), e.items("sets").filter { it.str("kind") == "working" }.map { s ->
      val unit = s["target"].obj().str("unit") ?: "lb"
      fun lbs(v: Double?) = v?.let { if (unit == "kg") it * LB_PER_KG else it }
      val done = (s["done"] as? JsonObject)?.let { d -> LoggedSet(lbs(d.value("load")?.doubleOrNull) ?: 0.0, d.value("reps")?.intOrNull ?: 0, d.value("rir")?.intOrNull) }
      LiveSet(s.str("rowId").orEmpty(), s.str("status").orEmpty(), unit, done, lbs(s["start"].obj().value("load")?.doubleOrNull))
    }, e.str("swappedFrom"))
  },
)

private fun change(r: JsonObject) = parse(r).let { LiveChange(it, if (it != null) null else r.str("reason") ?: r.str("status") ?: "REFUSED") }

/** The workout under way, or null when the engine has none. */
suspend fun SharedEngine.liveWorkout(): LiveWorkout? = parse(live("workout"))

/**
 * Starts the next session; [firstSets] gives each slot's first set where the
 * engine must know its weight before it starts. A program built on a training
 * max takes that lift's max from it.
 */
suspend fun SharedEngine.startLive(minutes: Int?, firstSets: Map<String, LoggedSet>): LiveChange = change(live("startWorkout", buildJsonObject {
  put("maximumMinutes", minutes)
  putJsonObject("loads") { firstSets.forEach { (slot, set) -> put(slot, set.loadLbs) } }
  putJsonObject("firstSets") { firstSets.forEach { (slot, set) -> putJsonObject(slot) { put("load", set.loadLbs); put("reps", set.reps); set.rir?.let { put("rir", it) } } } }
}))

/** One lift of a quick workout: its working sets, each [reps] at [rir]; the weight is the first set logged. */
data class QuickLift(val exerciseId: String, val sets: Int, val reps: Int, val rir: Int?)

/**
 * Starts a quick workout with these lifts (the web's Quick workout): outside
 * the program, and still in history, records and weekly volume.
 */
suspend fun SharedEngine.startQuickLive(lifts: List<QuickLift>): LiveChange = change(live("startQuickWorkout", buildJsonObject {
  put("lifts", JsonArray(lifts.map { l ->
    buildJsonObject { put("exerciseId", l.exerciseId); put("sets", l.sets.coerceIn(1, 10)); put("reps", l.reps.coerceIn(1, 100)); l.rir?.let { put("rir", it.coerceIn(0, 10)) } }
  }))
}))

private fun JsonObject.with(at: LiveSet, set: LoggedSet) = JsonObject(this + buildJsonObject {
  put("rowId", at.rowId); put("load", at.inUnit(set.loadLbs)); put("unit", at.unit); put("reps", set.reps); set.rir?.let { put("rir", it) }
})

suspend fun SharedEngine.logLive(at: LiveSet, set: LoggedSet): LiveChange = change(live("logSet", JsonObject(emptyMap()).with(at, set)))
suspend fun SharedEngine.editLive(at: LiveSet, set: LoggedSet): LiveChange = change(live("editSet", JsonObject(emptyMap()).with(at, set)))
suspend fun SharedEngine.undoLive(at: LiveSet): LiveChange = change(live("undoSet", buildJsonObject { put("rowId", at.rowId) }))

/** One more set after a lift's last one. */
suspend fun SharedEngine.addLiveSet(slotId: String): LiveChange = change(live("addSet", buildJsonObject { put("slotId", slotId) }))

/** The sets still to do of [slotId], done as another lift that starts at [first]. */
suspend fun SharedEngine.swapLive(slotId: String, exerciseId: String, first: LoggedSet): LiveChange =
  change(live("swapInWorkout", buildJsonObject { put("slotId", slotId); put("exerciseId", exerciseId); put("load", first.loadLbs) }))

/** Takes back the swap that [slotId], the lift swapped in, came from. Refused once a set of it is done. */
suspend fun SharedEngine.undoSwapLive(slotId: String): LiveChange = change(live("undoSwapInWorkout", buildJsonObject { put("slotId", slotId) }))

/** A lift added for today. */
suspend fun SharedEngine.addLive(exerciseId: String, sets: Int, first: LoggedSet): LiveChange = change(live("addToWorkout", buildJsonObject {
  put("exerciseId", exerciseId); put("load", first.loadLbs); put("sets", sets.coerceIn(1, 10)); put("reps", first.reps.coerceIn(1, 30)); first.rir?.let { put("rir", it) }
}))

/**
 * Today's remaining sets of [slotId] changed for an open injury: cut as the
 * injury's impact says, or, with [loadLbs], every remaining set lighter.
 */
suspend fun SharedEngine.protectLift(slotId: String, loadLbs: Double? = null): LiveChange = change(live("protectLift", buildJsonObject {
  put("slotId", slotId); loadLbs?.let { put("load", it) }
}))

/** Puts today's last injury change back. */
suspend fun SharedEngine.undoInjuryChange(): LiveChange = change(live("undoInjuryChange"))

/** Saves the workout. Null when it is saved, else the engine's reason. */
suspend fun SharedEngine.finishLive(): String? = live("finishWorkout").let { if (it.str("status") == "workout_finished") null else it.str("reason") ?: it.str("status") ?: "REFUSED" }

/** Drops the workout under way. Null when it is gone, else the engine's reason. */
suspend fun SharedEngine.discardLive(): String? = live("discardWorkout").let { if (it.str("status") == "workout_discarded") null else it.str("reason") ?: "REFUSED" }

/** What can replace [slotId] in the workout under way. */
suspend fun SharedEngine.liveSwapOptions(slotId: String): List<SwapOption> {
  val lifts = catalog().associateBy { it.id }
  return live("workoutSwapOptions", buildJsonObject { put("slotId", slotId) }).items("options").map { o ->
    val id = o.str("exerciseId").orEmpty()
    SwapOption(id, o.str("name").orEmpty(), lifts[id]?.setups?.firstOrNull()?.toList().orEmpty())
  }
}

/**
 * A barbell lift the lifter adds may pass the day's barbell limit: it's their
 * own work. For the lifts on the phone's workout (exerciseIds, the added one
 * among them), the engine's text when they pass the limit, else null
 * (shared-host barbellLimit; rewrite-engine/barbell-limit-note.mjs).
 */
suspend fun SharedEngine.barbellLimitNote(exerciseIds: List<String>): String? {
  val r = live("barbellLimit", buildJsonObject { put("exerciseIds", JsonArray(exerciseIds.map { JsonPrimitive(it) })) })
  return if (r.str("status") == "over_barbell_limit") r.str("text") else null
}

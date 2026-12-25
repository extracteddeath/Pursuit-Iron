// Pursuit Iron — what the engine makes of logged workouts, as the web shows it:
// one lift's records and trend (shared-host liftInfo) and the recap after a
// workout (shared-host recap). Loads are in pounds. Nothing is worked out here.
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
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put

/** A value and when it was set (epoch milliseconds). */
data class Dated(val at: Long, val value: Double)

/** The heaviest load for a rep count; 15 stands for 15 and more. */
data class RepMax(val reps: Int, val label: String, val load: Double, val at: Long)

/** e1rm is null when the sets say too little about effort to estimate one. */
data class LiftSession(val at: Long, val sets: List<LoggedSet>, val tonnage: Double, val e1rm: Double?)

data class LiftInfo(
  val sessionCount: Int, val setCount: Int, val tonnage: Double, val averageReps: Double?,
  val e1rm: List<Dated>, val volume: List<Dated>, val repRanges: List<Pair<String, Int>>,
  /** Change in estimated max from the first session to the last: pounds and percent. */
  val trend: Pair<Double, Double?>?,
  val heaviest: Dated?, val bestE1rm: Dated?, val bestSet: Dated?, val bestSession: Dated?,
  val repMaxes: List<RepMax>,
  /** Latest first. */
  val history: List<LiftSession>,
)

/** One record from the workout: what it is, its value, and how far it moved ("+5", or "new"). */
data class RecapRecord(val name: String, val detail: String, val value: String, val up: String)

data class Recap(val setsDone: Int, val setsTotal: Int, val volume: String, val volumeLabel: String, val records: List<RecapRecord>)

private fun JsonElement?.obj() = this as? JsonObject ?: JsonObject(emptyMap())
private fun JsonObject.items(k: String) = (this[k] as? JsonArray).orEmpty().map { it.obj() }
private fun JsonObject.value(k: String) = (this[k] as? JsonPrimitive)?.takeUnless { it is JsonNull }
private fun JsonObject.str(k: String) = value(k)?.contentOrNull.orEmpty()
private fun JsonObject.int(k: String) = value(k)?.intOrNull ?: 0
private fun JsonObject.num(k: String) = value(k)?.doubleOrNull
private fun JsonObject.time(k: String) = value(k)?.longOrNull ?: 0L
private fun JsonObject.dated(k: String) = (this[k] as? JsonObject)?.let { x -> x.num("v")?.let { Dated(x.time("at"), it) } }
private fun JsonObject.points(k: String) = items(k).mapNotNull { x -> x.num("v")?.let { Dated(x.time("t"), it) } }

private suspend fun SharedEngine.read(method: String, arg: JsonObject): JsonObject {
  val answer = call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result.obj()
}

/** Records and trend for the equipment this lift was last done on; null when nothing is recorded. */
suspend fun SharedEngine.liftInfo(exerciseId: String): LiftInfo? {
  val r = read("liftInfo", buildJsonObject { put("exerciseId", exerciseId) })
  if (r.str("status") != "lift_info_ready") return null
  val m = r["model"].obj(); val stats = m["stats"].obj(); val series = m["series"].obj(); val tiles = m["tiles"].obj()
  if (m.int("sessionCount") == 0) return null
  return LiftInfo(
    sessionCount = m.int("sessionCount"), setCount = stats.int("sets"), tonnage = stats.num("tonnage") ?: 0.0, averageReps = stats.num("avgReps"),
    e1rm = series.points("e1rm"), volume = series.points("volume"), repRanges = series.items("ranges").map { it.str("label") to it.int("v") },
    trend = (m["trend"] as? JsonObject)?.let { t -> t.num("delta")?.let { it to t.num("pct") } },
    heaviest = tiles.dated("heaviest"), bestE1rm = tiles.dated("bestE1rm"), bestSet = tiles.dated("bestSet"), bestSession = tiles.dated("bestSession"),
    repMaxes = m.items("repMax").map { RepMax(it.int("reps"), it.str("label"), it.num("load") ?: 0.0, it.time("at")) },
    history = m.items("history").map { s ->
      LiftSession(s.time("t"), s.items("sets").map { LoggedSet(it.num("load") ?: 0.0, it.int("reps"), it.value("rir")?.intOrNull) }, s.num("tonnage") ?: 0.0, s.num("e1rm"))
    },
  )
}

/** The latest finished workout's recap; null when the engine has none. */
suspend fun SharedEngine.recap(): Recap? {
  val r = read("recap", JsonObject(emptyMap()))
  if (r.str("status") != "recap_ready") return null
  val sets = r["sets"].obj(); val volume = r["volume"].obj()
  return Recap(sets.int("done"), sets.int("total"), volume.str("heroValue"), volume.str("heroLabel"),
    r.items("records").map { RecapRecord(it.str("name"), it.str("detail"), it.str("value"), it.str("up")) })
}

/** A record a set beats: the engine's metric, its name, the value, and the gain ("+5"). */
data class SetRecord(val metric: String, val label: String, val value: String, val up: String)

/** The records a set just logged beats, by the recap's rules, before the workout is saved. [before] is the lift's earlier sets today. */
suspend fun SharedEngine.setRecords(exerciseId: String, before: List<LoggedSet>, set: LoggedSet): List<SetRecord> {
  fun json(s: LoggedSet) = buildJsonObject { put("load", s.loadLbs); put("reps", s.reps) }
  val r = read("setRecords", buildJsonObject {
    put("exerciseId", exerciseId); put("unit", "lb"); put("before", JsonArray(before.map(::json))); put("set", json(set))
  })
  return r.items("records").map { SetRecord(it.str("metric"), it.str("label"), it.str("value"), it.str("up")) }
}

/**
 * One lift's records from the saved workouts (shared-host liftRecords), in
 * pounds: its most recently trained equipment, as the web reads it.
 * [repMaxes] is the heaviest load reached for each rep count.
 */
data class LiftRecords(
  val exerciseId: String, val heaviest: Dated?, val bestE1rm: Dated?, val bestSet: Dated?, val bestSession: Dated?, val repMaxes: List<RepMax>,
)

private const val LB_PER_KG_RECORDS = 2.20462262185

/** Every lift's records, or null when the engine can't read its history. */
suspend fun SharedEngine.liftRecords(): List<LiftRecords>? {
  val r = read("liftRecords", JsonObject(emptyMap()))
  if (r.str("status") != "lift_records_ready") return null
  return r.items("lifts").map { l ->
    val f = if (l.str("unit") == "kg") LB_PER_KG_RECORDS else 1.0
    fun d(k: String) = (l[k] as? JsonObject)?.let { x -> x.num("value")?.let { Dated(x.time("at"), it * f) } }
    LiftRecords(
      l.str("exerciseId"), d("heaviest"), d("bestE1rm"), d("bestSet"), d("bestSession"),
      l.items("repMaxes").map { x -> RepMax(x.int("reps"), "${x.int("reps")} reps", (x.num("load") ?: 0.0) * f, x.time("at")) },
    )
  }
}

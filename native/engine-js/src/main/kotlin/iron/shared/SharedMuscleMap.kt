// Pursuit Iron — the muscle map (shared-host muscleMap,
// rewrite-engine/muscle-map-view.mjs): the body's outlines, and each muscle's
// sets this week, planned and done, with the lifts behind them.
package iron.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonPrimitive

/** A muscle's weekly sets as every screen writes them: direct, then "+n" from other lifts at half a set or more. */
fun setsWithCredit(direct: Double, credited: Double): String {
  val more = Math.round(credited)
  return "${Math.round(direct)}" + if (credited >= 0.5 && more > 0) " +$more" else ""
}

/** text says the day, the sets and what they count as; the engine words it. */
@Serializable
data class MapLift(val exerciseId: String, val name: String, val sets: Int, val counts: Double, val direct: Boolean = false, val text: String = "")

/**
 * level: none, low, ok, high or some (trained, with no range of its own). For the
 * week so far, soFar is what the program had for the days done and low means behind it.
 */
@Serializable
data class MapSets(val sets: Double = 0.0, val direct: Double = 0.0, val credited: Double = 0.0, val level: String = "none", val text: String = "", val lifts: List<MapLift> = emptyList(), val soFar: Double? = null)

@Serializable
data class MapRange(val min: Double, val max: Double)

/** planned is null without a program. */
@Serializable
data class MapMuscle(val key: String, val label: String, val range: MapRange? = null, val planned: MapSets? = null, val done: MapSets = MapSets())

/** Closed paths in the map's own width and height: absolute M, L, C and Z only. */
@Serializable
data class MapRegion(val key: String, val paths: List<String>)

@Serializable
data class MapFigure(val id: String, val label: String, val outline: List<String>, val muscles: List<MapRegion>)

@Serializable
data class MapLevel(val id: String, val label: String)

@Serializable
data class MuscleMap(
  val hasPlan: Boolean = false,
  val plannedLabel: String? = null,
  val doneLabel: String = "",
  val width: Float = 1f,
  val height: Float = 1f,
  val figures: List<MapFigure> = emptyList(),
  val muscles: List<MapMuscle> = emptyList(),
  val levels: List<MapLevel> = emptyList(),
  /** The week so far's own words for the same levels. */
  val doneLevels: List<MapLevel> = emptyList(),
  /** Days of the program done this week. */
  val daysDone: Int = 0,
  val note: String = "",
)

suspend fun SharedEngine.muscleMap(): MuscleMap {
  val answer = call("muscleMap")
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  val r = answer.result as? JsonObject ?: JsonObject(emptyMap())
  if (r["status"]?.jsonPrimitive?.contentOrNull != "muscle_map_ready") throw SharedEngineException(r["reason"]?.jsonPrimitive?.contentOrNull ?: "MUSCLE_MAP_UNAVAILABLE", null)
  return viewJson.decodeFromJsonElement<MuscleMap>(r)
}

// Pursuit Iron — strength levels from the shared engine, and the lifter's
// details the engine needs for them (rewrite-engine/strength-view.mjs).
//
// Levels are the engine's benchmark by bodyweight, sex and age, not a population
// percentile. With nothing logged there is no score; none is made up here.
package iron.shared

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.floatOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.put

/** Loads are pounds. score is 0–100, within the progress through the level (0–1); toGo is null at the top level. */
data class LiftLevel(
  val exerciseId: String, val name: String, val load: Double, val level: String, val score: Int, val within: Float,
  val ratio: Float?, val weakest: Boolean, val nextLevel: String?, val toGo: Int?,
  /** Set when the level is read through a related lift, which it names. */
  val related: String?,
  /** 0 Untrained … 5 Elite: the step on the six-step ladder. */
  val levelIndex: Int = 0,
)

/** The engine's score after each workout with a standard lift, 0–100. */
data class ScorePoint(val at: Long, val score: Int)
/** A level's band on the 0–100 score. */
data class ScoreBand(val name: String, val from: Int, val to: Int)

data class ClubLift(val label: String, val estimated: Double?, val lifted: Double?)

data class StrengthView(
  /** Null until enough is known: see [needsBodyWeight], [needsSex], or log a main lift. */
  val score: Int?, val level: String?,
  val needsBodyWeight: Boolean, val needsSex: Boolean,
  val bodyWeight: Double?, val age: Int?,
  /** The lifts the score uses. */
  val lifts: List<LiftLevel>,
  /** Every lift with a level, one row each. */
  val levels: List<LiftLevel>,
  val clubComplete: Boolean, val clubEstimated: Int, val clubLifted: Int, val club: List<ClubLift>,
  /** "male" or "female": who the lifts are compared with. */
  val reference: String? = null,
  /** Score over time: the points, the change since the first, and the level bands. */
  val trend: List<ScorePoint> = emptyList(), val trendChange: Int? = null, val bands: List<ScoreBand> = emptyList(),
)

/** What the lifter told the app. Null leaves the engine's value alone. */
data class LifterDetails(val reference: String?, val age: Int?, val experience: String?, val bodyWeightLbs: Double?)

private fun JsonElement?.obj(): JsonObject = this as? JsonObject ?: JsonObject(emptyMap())
private fun JsonObject.arr(key: String): List<JsonElement> = (this[key] as? JsonArray) ?: emptyList()
private fun JsonObject.value(key: String) = (this[key] as? JsonPrimitive)?.takeUnless { it is JsonNull }
private fun JsonObject.str(key: String) = value(key)?.contentOrNull
private fun JsonObject.num(key: String) = value(key)?.doubleOrNull

private suspend fun SharedEngine.ask(method: String, arg: JsonObject): JsonObject {
  val answer = call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result.obj()
}

/** Null when the engine can't read the history. */
suspend fun SharedEngine.strength(): StrengthView? {
  val r = ask("strength", buildJsonObject { put("unit", "lb") })
  if (r.str("status") != "strength_ready") return null
  fun lifts(key: String) = r.arr(key).map { x -> x.obj().let {
    val next = it["next"].obj()
    LiftLevel(
      exerciseId = it.str("exerciseId") ?: "", name = it.str("name") ?: "", load = it.num("load") ?: 0.0, level = it.str("level") ?: "",
      score = it.value("score")?.intOrNull ?: 0, within = it.value("within")?.floatOrNull ?: 0f, ratio = it.value("ratio")?.floatOrNull,
      weakest = it.value("weakest")?.booleanOrNull ?: false, nextLevel = next.str("level"), toGo = next.value("toGo")?.intOrNull, related = it.str("related"),
      levelIndex = it.value("levelIndex")?.intOrNull ?: 0,
    )
  } }
  val missing = r.arr("missing").mapNotNull { (it as? JsonPrimitive)?.contentOrNull }
  val club = r["club"].obj()
  val trend = r["trend"].obj()
  return StrengthView(
    score = r.value("score")?.intOrNull, level = r.str("level"),
    needsBodyWeight = "body_weight" in missing, needsSex = "reference" in missing,
    bodyWeight = r.num("bodyWeight"), age = r.value("age")?.intOrNull,
    lifts = lifts("lifts"), levels = lifts("levels"),
    clubComplete = club.value("complete")?.booleanOrNull ?: false,
    clubEstimated = club.num("estimated")?.toInt() ?: 0, clubLifted = club.num("lifted")?.toInt() ?: 0,
    club = club.arr("rows").map { x -> x.obj().let { ClubLift(it.str("label") ?: "", it.num("estimated"), it.num("lifted")) } },
    reference = r.str("reference"),
    trend = trend.arr("points").map { x -> x.obj().let { ScorePoint(it.num("at")?.toLong() ?: 0L, it.num("score")?.toInt() ?: 0) } },
    trendChange = trend.num("change")?.toInt(),
    bands = trend.arr("bands").map { x -> x.obj().let { ScoreBand(it.str("name") ?: "", it.num("from")?.toInt() ?: 0, it.num("to")?.toInt() ?: 0) } },
  )
}

/** Saves what differs. True when the engine changed; throws nothing for a refusal, which returns false. */
suspend fun SharedEngine.syncProfile(details: LifterDetails): Boolean {
  val r = ask("syncProfile", buildJsonObject {
    details.reference?.let { put("reference", it) }; details.age?.let { put("age", it) }
    details.experience?.let { put("experience", it) }; details.bodyWeightLbs?.let { put("bodyWeightLbs", it) }
  })
  return r.str("status") == "profile_synced" && (r.value("saved")?.intOrNull ?: 0) > 0
}

// Pursuit Iron — the cycle review a builder draft would create
// (rewrite-engine/cycle-review.mjs through cycleReviewFromDraft), the same
// view the web builder draws: sets each week, sets by muscle for one week
// against its range, the lifts behind each number and the program audit's
// notes. Nothing is saved.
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
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.put

data class ReviewWeek(
  val index: Int, val week: Int, val phaseLabel: String, val total: Int,
  val taper: Boolean, val deload: Boolean, val blockStart: Boolean,
)

data class ReviewRange(val min: Double, val target: Double, val max: Double)

/** One lift behind a muscle's number: [counts] = sets × credit. */
data class ReviewLift(val name: String, val day: Int, val sets: Int, val credit: Double, val counts: Double, val direct: Boolean)

/** low, ok, high, or none when the muscle has no range. */
data class ReviewMuscle(
  val key: String, val label: String, val sets: Double, val range: ReviewRange?, val status: String,
  val lifts: List<ReviewLift>, val heads: List<ReviewMuscle>,
  /** Under Biceps: how many of its curl sets are brachialis curls (curl-bias.mjs). */
  val share: ReviewShare? = null,
)

data class ReviewShare(val label: String, val sets: Double, val of: Double)

data class ReviewDayLift(val name: String, val sets: Int, val reps: String, val rir: Int?, val main: Boolean, val exerciseId: String = "")

data class ReviewDay(val day: Int, val label: String, val sets: Int, val minutes: Double, val lifts: List<ReviewDayLift>, val dayId: String = "")

data class ReviewNote(val rule: String, val week: Int?, val text: String)

data class CycleReview(
  val ok: Boolean, val weeks: List<ReviewWeek>, val maxTotal: Int, val selected: Int, val byHead: Boolean,
  val days: List<ReviewDay>, val muscles: List<ReviewMuscle>, val scale: Double, val notes: List<ReviewNote>,
) {
  companion object {
    fun parse(element: JsonElement?): CycleReview {
      val r = element.obj()
      return CycleReview(
        ok = r.bool("ok"),
        weeks = r.arr("weeks").map { x -> x.obj().let {
          ReviewWeek(it.int("index"), it.int("week"), it.str("phaseLabel"), it.int("total"), it.bool("taper"), it.bool("deload"), it.bool("blockStart"))
        } },
        maxTotal = r.int("maxTotal").coerceAtLeast(1), selected = r.int("selected"), byHead = r.bool("byHead"),
        days = r.arr("days").map { x -> x.obj().let { d ->
          ReviewDay(d.int("day"), d.str("label"), d.int("sets"), d.num("minutes"), d.arr("lifts").map { l -> l.obj().let {
            val reps = (it["reps"] as? JsonArray)?.mapNotNull { n -> (n as? JsonPrimitive)?.intOrNull }?.distinct()?.joinToString("–")
              ?: it.str("reps")
            ReviewDayLift(it.str("name"), it.int("sets"), reps, it.value("rir")?.intOrNull, it.bool("main"), it.value("exerciseId")?.contentOrNull.orEmpty())
          } }, d.value("dayId")?.contentOrNull.orEmpty())
        } },
        muscles = r.arr("muscles").map { muscle(it.obj()) },
        scale = r.num("scale").coerceAtLeast(1.0),
        notes = r.arr("notes").map { x -> x.obj().let { ReviewNote(it.str("rule"), it.value("week")?.intOrNull, it.str("text")) } },
      )
    }

    private fun muscle(m: JsonObject): ReviewMuscle = ReviewMuscle(
      key = m.str("key"), label = m.str("label"), sets = m.num("sets"),
      range = (m["range"] as? JsonObject)?.let { ReviewRange(it.num("min"), it.num("target"), it.num("max")) },
      status = m.str("status").ifEmpty { "none" },
      lifts = m.arr("lifts").map { x -> x.obj().let {
        ReviewLift(it.str("name"), it.int("day"), it.int("sets"), it.num("credit"), it.num("counts"), it.bool("direct"))
      } },
      heads = m.arr("heads").map { muscle(it.obj()) },
      share = (m["share"] as? JsonObject)?.let { ReviewShare(it.str("label"), it.num("sets"), it.num("of")) },
    )

    private fun JsonElement?.obj(): JsonObject = this as? JsonObject ?: JsonObject(emptyMap())
    private fun JsonObject.arr(key: String): List<JsonElement> = (this[key] as? JsonArray) ?: emptyList()
    private fun JsonObject.value(key: String) = (this[key] as? JsonPrimitive)?.takeUnless { it is JsonNull }
    private fun JsonObject.str(key: String) = value(key)?.contentOrNull.orEmpty()
    private fun JsonObject.int(key: String) = value(key)?.intOrNull ?: 0
    private fun JsonObject.num(key: String) = value(key)?.doubleOrNull ?: 0.0
    private fun JsonObject.bool(key: String) = value(key)?.booleanOrNull ?: false
  }
}

/** The review of the program [request] would create, or why it can't be built. */
sealed interface CycleReviewResult {
  data class Ready(val review: CycleReview) : CycleReviewResult
  data class Refused(val message: String) : CycleReviewResult
}

/** [week]: index of the week whose muscles to show; [byHead]: the delts instead of Shoulders. Nothing is saved. */
suspend fun SharedEngine.cycleReview(request: BuilderRequest, week: Int = 0, byHead: Boolean = false): CycleReviewResult {
  val answer = call("cycleReviewFromDraft", buildJsonObject {
    put("draft", request.toJson()); put("week", week); put("byHead", byHead)
  })
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  val r = answer.result as? JsonObject ?: JsonObject(emptyMap())
  val status = (r["status"] as? JsonPrimitive)?.contentOrNull
  return if (status == "cycle_review_ready") CycleReviewResult.Ready(CycleReview.parse(r))
  else CycleReviewResult.Refused((r["message"] as? JsonPrimitive)?.contentOrNull ?: "The engine couldn't build this program.")
}

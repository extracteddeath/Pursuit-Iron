// Pursuit Iron — every week of the selected program, from the shared engine.
//
// planWeeks (rewrite-engine/plan-weeks.mjs) gives each week's block, days, sets
// planned and done, and the sets per muscle from the engine's own audit. Plan,
// Progress and Coach draw these; nothing here is worked out in Kotlin.
package iron.shared

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.floatOrNull
import kotlinx.serialization.json.intOrNull

/** The program [choices] would create, or the engine's reason it can't. Nothing is saved. */
sealed interface PlanPreview {
  data class Ready(val weeks: PlanWeeks) : PlanPreview
  data class Refused(val reason: String) : PlanPreview
}

suspend fun SharedEngine.previewPlan(choices: BuilderChoices): PlanPreview {
  val answer = call("previewPlanFromChoices", choices.toJson())
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  val r = answer.result as? JsonObject
  fun text(key: String) = (r?.get(key) as? JsonPrimitive)?.contentOrNull
  return if (text("status") == "plan_preview_ready") PlanPreview.Ready(PlanWeeks.parse(r))
  else PlanPreview.Refused(text("reason") ?: text("status") ?: "NO_PREVIEW")
}

/** Weekly sets for one muscle: direct, credited from other lifts, and the engine's minimum. */
data class MuscleSets(val id: String, val name: String, val direct: Float, val credited: Float, val minimum: Float)

data class PlanWeek(
  /** 1-based week of the program. */
  val week: Int,
  val phase: String,
  val current: Boolean,
  val planned: Int,
  val done: Int,
  val muscles: List<MuscleSets>,
  val days: List<TodayDay>,
  /** Weeks of one block share it. */
  val blockId: String? = null,
)

/** [planId] is the plan the weeks belong to; empty weeks when the engine has none. */
data class PlanWeeks(val planId: String?, val weeks: List<PlanWeek>) {
  companion object {
    fun parse(element: JsonElement?): PlanWeeks {
      val root = element.obj()
      return PlanWeeks(root.str("planId"), root.arr("weeks").map { x ->
        val w = x.obj()
        PlanWeek(
          week = w.int("week") ?: 1, phase = w.str("phase") ?: "", current = w.bool("current"),
          planned = w.int("planned") ?: 0, done = w.int("done") ?: 0,
          muscles = w.arr("muscles").map { m -> m.obj().let { MuscleSets(it.str("id") ?: "", it.str("name") ?: "", it.num("direct"), it.num("credited"), it.num("minimum")) } },
          days = w.arr("days").map { d -> d.obj().let {
            TodayDay(
              dayId = it.str("dayId") ?: "", title = it.str("title") ?: "", lifts = it.int("lifts") ?: 0, sets = it.int("sets") ?: 0,
              minutes = it.int("minutes"), done = it.bool("done"), next = it.bool("next"), date = it.str("date"),
              preview = it.arr("preview").map { p -> p.obj().let { o -> (o.str("name") ?: "") to (o.str("dose") ?: "") } },
            )
          } },
          blockId = w.str("blockId"),
        )
      })
    }

    private fun JsonElement?.obj(): JsonObject = this as? JsonObject ?: JsonObject(emptyMap())
    private fun JsonObject.arr(key: String): List<JsonElement> = (this[key] as? JsonArray) ?: emptyList()
    private fun JsonObject.value(key: String) = (this[key] as? JsonPrimitive)?.takeUnless { it is JsonNull }
    private fun JsonObject.str(key: String) = value(key)?.contentOrNull
    private fun JsonObject.int(key: String) = value(key)?.intOrNull
    private fun JsonObject.num(key: String) = value(key)?.floatOrNull ?: 0f
    private fun JsonObject.bool(key: String) = value(key)?.booleanOrNull ?: false
  }
}

suspend fun SharedEngine.planWeeks(): PlanWeeks {
  val answer = call("planWeeks")
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return PlanWeeks.parse(answer.result)
}

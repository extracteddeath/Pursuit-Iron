// Pursuit Iron — what the lifter picked in the program builder, in the web
// builder's own terms (rewrite-engine/builder-request.mjs). The engine turns it
// into a program with the web's rules, so the same picks give the same program
// in both apps, and a refusal comes back in the web's words.
package iron.shared

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject

/** One block of a cycle; deload adds a recovery week after it. */
data class BuilderBlock(val phase: String, val weeks: Int, val deload: Boolean = false)

data class BuilderRequest(
  val name: String,
  val kind: Kind,
  val goal: Goal,
  val split: String,
  val days: Int,
  val minutes: Int,
  /** novice, intermediate or advanced. */
  val experience: String = "intermediate",
  /** Engine muscle id: true for more, false to only maintain it. */
  val muscles: Map<String, Boolean> = emptyMap(),
  /** The one block's length when there are no [blocks]. */
  val blockWeeks: Int? = null,
  /** A cycle's own blocks, in order. */
  val blocks: List<BuilderBlock>? = null,
  /** Auto Coach's three blocks in a set order (strength and powerbuilding). */
  val threeBlocks: Boolean = false,
  val volumeApproach: String = "balanced",
  val barbellCap: Int = 2,
  val allowBodyweight: Boolean = true,
  val allowSupersets: Boolean = true,
  /** Suggestions during the workout; they never change the program. */
  val nextSetCoaching: Boolean = true,
  val lighterWeights: Boolean = false,
  val adaptiveRest: Boolean = false,
  val equipment: List<String> = listOf("barbell", "bench", "rack", "dumbbell", "machine", "cable"),
  val excludedExerciseIds: List<String> = emptyList(),
) {
  /** In the web builder's order: the number it saves is the place here. */
  enum class Kind { Fixed, Cycle, AutoCoach }
  enum class Goal { Hypertrophy, Strength, Powerbuilding }

  fun toJson(): JsonObject = buildJsonObject {
    put("name", name)
    putJsonObject("state") {
      put("kind", kind.ordinal); put("goal", goal.ordinal); put("exp", listOf("novice", "intermediate", "advanced").indexOf(experience).coerceAtLeast(0))
      put("split", split); put("days", days); put("len", minutes)
      putJsonObject("mus") { muscles.forEach { (id, more) -> put(id, if (more) 1 else 2) } }
    }
    putJsonObject("adv") {
      put("volumeApproach", volumeApproach); put("barbellCap", barbellCap)
      put("allowBodyweight", allowBodyweight); put("allowSupersets", allowSupersets); put("rotate", threeBlocks)
      put("liveAdjustmentEnabled", nextSetCoaching); put("lighterLoadsEnabled", lighterWeights); put("adaptiveRestEnabled", adaptiveRest)
      blockWeeks?.let { put("blockWeeks", it) }
      putJsonArray("excludedExerciseIds") { excludedExerciseIds.forEach { add(it) } }
    }
    blocks?.let { list ->
      putJsonArray("blocks") { list.forEach { b -> addJsonObject { put("phase", b.phase); put("weeks", b.weeks); put("deload", b.deload) } } }
    }
    putJsonObject("equip") { putJsonArray("list") { equipment.forEach { add(it) } } }
  }
}

/** The program a request would create, or why it can't be made, in words for the lifter. */
sealed interface PlanPreview {
  data class Ready(val weeks: PlanWeeks) : PlanPreview
  data class Refused(val reason: String, val message: String) : PlanPreview
}

private const val NOT_BUILT = "The engine couldn't build this program."

private suspend fun SharedEngine.ask(method: String, request: BuilderRequest): Pair<String?, JsonObject> {
  val answer = call(method, request.toJson())
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  val r = answer.result as? JsonObject ?: JsonObject(emptyMap())
  return r.text("status") to r
}

private fun JsonObject.text(key: String) = (this[key] as? JsonPrimitive)?.contentOrNull

private fun refused(status: String?, r: JsonObject) = PlanPreview.Refused(r.text("reason") ?: status ?: "NOT_BUILT", r.text("message") ?: NOT_BUILT)

/** Nothing is saved. */
suspend fun SharedEngine.previewProgram(request: BuilderRequest): PlanPreview {
  val (status, r) = ask("previewPlanFromDraft", request)
  return if (status == "plan_preview_ready") PlanPreview.Ready(PlanWeeks.parse(r)) else refused(status, r)
}

/** Builds and selects the program. Null when it was created, else why not. */
suspend fun SharedEngine.createProgram(request: BuilderRequest): PlanPreview.Refused? {
  val (status, r) = ask("createPlanFromDraft", request)
  return if (status == "transaction_committed" || status == "transaction_already_applied") null else refused(status, r)
}

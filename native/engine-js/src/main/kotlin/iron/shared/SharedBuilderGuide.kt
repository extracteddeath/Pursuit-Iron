// Pursuit Iron — what the builder shows while the lifter chooses: the splits
// that fit, best first, and where the main lifts land (shared-host
// builderSplitChoices and builderLiftChoices). The web builder draws the same
// answers, so both apps rank and explain alike. Nothing is saved.
package iron.shared

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull

/** [issue] is blank when nothing stands in the way; [reason] repeats it, or says why the split fits. */
data class SplitChoice(
  val id: String,
  val name: String,
  /** A named method: it picks its own main lifts and blocks. */
  val method: Boolean,
  val days: List<String>,
  val issue: String,
  val reason: String,
  val recommended: Boolean,
)

/** versions are the days with a version of their own to pick: "first" or "variant" of [BuilderLift], and the day's name. */
data class LiftChoice(val key: String, val name: String, val variants: List<String>, val detail: String, val versions: List<Pair<String, String>> = emptyList(), val note: String? = null)
data class LiftNote(val title: String, val text: String)

data class LiftChoices(
  val split: String,
  val method: Boolean,
  /** Every lift with its choices filled in: change these and send them back as [BuilderRequest.lifts]. */
  val chosen: Map<String, BuilderLift>,
  /** Engine id to label, most important first. */
  val importance: List<Pair<String, String>>,
  val lifts: List<LiftChoice>,
  /** Each training day and its main lifts. */
  val days: List<Pair<String, String>>,
  val warnings: List<String>,
  val refused: LiftNote?,
  val fit: LiftNote?,
  val summary: String,
)

private fun JsonElement?.obj() = this as? JsonObject ?: JsonObject(emptyMap())
private fun JsonObject.items(k: String) = (this[k] as? JsonArray).orEmpty()
private fun JsonObject.value(k: String) = this[k] as? JsonPrimitive
private fun JsonObject.str(k: String) = value(k)?.contentOrNull.orEmpty()
private fun JsonObject.flag(k: String) = value(k)?.booleanOrNull == true
private fun JsonObject.texts(k: String) = items(k).mapNotNull { (it as? JsonPrimitive)?.contentOrNull }
private fun JsonObject.note(k: String) = (this[k] as? JsonObject)?.let { LiftNote(it.str("title"), it.str("text")) }

private suspend fun SharedEngine.ask(method: String, request: BuilderRequest): JsonObject {
  val answer = call(method, request.toJson())
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result.obj()
}

suspend fun SharedEngine.splitChoices(request: BuilderRequest): List<SplitChoice> = ask("builderSplitChoices", request).items("splits").map { it.obj() }.map {
  SplitChoice(it.str("id"), it.str("name"), it.flag("method"), it.texts("days"), it.str("issue"), it.str("reason"), it.flag("recommended"))
}

suspend fun SharedEngine.liftChoices(request: BuilderRequest): LiftChoices {
  val m = ask("builderLiftChoices", request)["model"].obj()
  return LiftChoices(
    split = m.str("split"),
    method = m.flag("method"),
    chosen = m["chosen"].obj().mapValues { (_, x) -> x.obj().let { BuilderLift(it.flag("on"), it.str("imp"), it.value("n")?.intOrNull ?: 1, it.value("variant")?.intOrNull ?: 0, it.value("first")?.intOrNull ?: 0) } },
    importance = m.items("importance").map { it.obj() }.map { it.str("id") to it.str("label") },
    lifts = m.items("lifts").map { it.obj() }.map { LiftChoice(it.str("key"), it.str("name"), it.texts("variants"), it.str("detail"), it.items("versions").map { v -> v.obj().let { x -> x.str("key") to x.str("label") } }, it.str("note").ifEmpty { null }) },
    days = m.items("days").map { it.obj() }.map { it.str("name") to it.str("lifts") },
    warnings = m.texts("warnings"),
    refused = m.note("refused"),
    fit = m.note("fit"),
    summary = m.str("summary"),
  )
}

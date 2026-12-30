// Pursuit Iron — Coach from the shared engine.
//
// coach (rewrite-engine/coach-view.mjs) says where the block stands, what was
// observed in it, what Auto Coach may change and what was decided. The next
// block is drafted by the engine, and only the lifter's answer changes the plan.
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
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put

/** Null means the engine doesn't know, and the screen says so rather than showing zero. */
data class CoachObserved(
  val performed: Int, val planned: Int, val skippedSessions: Int,
  val rirSets: Int, val rirDifference: Float?, val records: Int?, val hardMisses: Int?, val missWeeks: List<Int>, val reason: String?,
)

data class CoachPermission(val id: String, val on: Boolean)

/** outcome is approved, declined or undone; at is epoch milliseconds. */
data class CoachDecision(val id: String, val operation: String, val outcome: String, val reason: String?, val at: Long?, val canUndo: Boolean)

/** One choice of how far a draft may change the block. swaps is per block; mainLiftSets is null outside strength phases. */
data class CoachSize(val id: String, val percent: Int, val swaps: Int, val mainLiftSets: Int?)

data class CoachView(
  val planId: String, val continuous: Boolean, val auto: Boolean,
  val block: Int, val week: Int, val weeks: Int, val phase: String,
  val blockDone: Boolean, val remaining: Int?, val observed: CoachObserved?,
  val permissions: List<CoachPermission>, val history: List<CoachDecision>,
  /** Empty when the program has no size limits to choose. size is null while none is chosen. */
  val sizes: List<CoachSize>, val size: String?,
  /** A declined draft that can be reopened as it was. */
  val declinedId: String?,
  /** The lifter's focus for this program, in their words; empty when there is none. */
  val focusNote: String = "",
)

data class CoachDraftMuscle(val id: String, val label: String, val before: Double, val after: Double)

/** The next block to approve or decline, or the reason there is none. */
sealed interface CoachDraft {
  /** short names the muscles (engine ids) a chosen focus leaves under their minimum. */
  data class Unavailable(val reason: String, val short: List<String> = emptyList()) : CoachDraft
  data class Ready(
    val fingerprint: String, val reconsiders: String?, val block: Int, val phase: String, val fromPhase: String, val weeks: Int, val days: Int?, val reason: String?, val phaseReason: String?,
    val setsBefore: Int?, val setsAfter: Int?, val added: List<String>, val removed: List<String>, val changed: List<String>,
    /** Direct weekly sets for every muscle, in the block now and in this draft. */
    val muscles: List<CoachDraftMuscle> = emptyList(),
  ) : CoachDraft
}

private fun JsonElement?.obj(): JsonObject = this as? JsonObject ?: JsonObject(emptyMap())
private fun JsonObject.arr(key: String): List<JsonElement> = (this[key] as? JsonArray) ?: emptyList()
private fun JsonObject.value(key: String) = (this[key] as? JsonPrimitive)?.takeUnless { it is JsonNull }
private fun JsonObject.str(key: String) = value(key)?.contentOrNull
private fun JsonObject.int(key: String) = value(key)?.intOrNull
private fun JsonObject.bool(key: String) = value(key)?.booleanOrNull ?: false
private fun JsonObject.names(key: String) = arr(key).mapNotNull { (it as? JsonPrimitive)?.contentOrNull }

private suspend fun SharedEngine.ask(method: String, arg: JsonObject? = null): JsonObject {
  val answer = if (arg == null) call(method) else call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result.obj()
}

/** Null when the engine holds no selected program. */
suspend fun SharedEngine.coach(): CoachView? {
  val r = ask("coach")
  if (r.str("status") != "coach_ready") return null
  return CoachView(
    planId = r.str("planId") ?: return null, continuous = r.bool("continuous"), auto = r.bool("auto"),
    block = r.int("block") ?: 1, week = r.int("week") ?: 1, weeks = r.int("weeks") ?: 1, phase = r.str("phase") ?: "",
    blockDone = r.bool("blockDone"), remaining = r.int("remaining"),
    observed = (r["observed"] as? JsonObject)?.let { o ->
      CoachObserved(
        performed = o.int("performed") ?: 0, planned = o.int("planned") ?: 0, skippedSessions = o.int("skippedSessions") ?: 0,
        rirSets = o.int("rirSets") ?: 0, rirDifference = o.value("rirDifference")?.floatOrNull, records = o.int("records"),
        hardMisses = o.int("hardMisses"), missWeeks = o.arr("missWeeks").mapNotNull { (it as? JsonPrimitive)?.intOrNull }, reason = o.str("reason"),
      )
    },
    permissions = r.arr("permissions").map { p -> p.obj().let { CoachPermission(it.str("id") ?: "", it.bool("on")) } },
    history = r.arr("history").map { h -> h.obj().let {
      CoachDecision(it.str("id") ?: "", it.str("operation") ?: "", it.str("outcome") ?: "", it.str("reason"), it.value("at")?.longOrNull, it.bool("canUndo"))
    } },
    sizes = r["limits"].obj().arr("options").map { x -> x.obj().let { CoachSize(it.str("id") ?: "", it.int("percent") ?: 0, it.int("swaps") ?: 0, it.int("mainLiftSets")) } },
    size = r["limits"].obj().str("size"),
    declinedId = r["declined"].obj().str("id"),
    focusNote = r.str("focusNote") ?: "",
  )
}

/** Drafts the next block, or reopens a declined draft as it was. Nothing changes until answerDraft. */
suspend fun SharedEngine.draftNextBlock(reopen: String? = null): CoachDraft = draft(ask("draftNextBlock", buildJsonObject { reopen?.let { put("reopen", it) } }))

/** Drafts the next block around the lifter's muscles: engine muscle id to high or maintenance. Nothing changes until answerDraft. */
suspend fun SharedEngine.focusNextBlock(priorities: Map<String, String>): CoachDraft =
  draft(ask("focusNextBlock", buildJsonObject { put("musclePriorities", buildJsonObject { priorities.forEach { (muscle, level) -> put(muscle, level) } }) }))

private fun draft(r: JsonObject): CoachDraft {
  val fingerprint = r.str("fingerprint")
  if (r.str("status") != "draft_ready" || fingerprint == null) return CoachDraft.Unavailable(r.str("reason") ?: "NO_DRAFT", r.names("shortMuscles"))
  return CoachDraft.Ready(
    fingerprint = fingerprint, reconsiders = r.str("reconsiders"), block = r.int("block") ?: 1, phase = r.str("phase") ?: "", fromPhase = r.str("fromPhase") ?: "",
    weeks = r.int("weeks") ?: 0, days = r.int("days"), reason = r.str("reason"), phaseReason = r.str("phaseReason"), setsBefore = r.int("setsBefore"), setsAfter = r.int("setsAfter"),
    added = r.names("added"), removed = r.names("removed"), changed = r.names("changed"),
    muscles = r.arr("muscles").map { m -> m.obj().let { CoachDraftMuscle(it.str("id") ?: "", it.str("label") ?: "", it.value("before")?.doubleOrNull ?: 0.0, it.value("after")?.doubleOrNull ?: 0.0) } },
  )
}

/** The engine's reason when it refused, or null when the answer was saved. */
suspend fun SharedEngine.answerDraft(draft: CoachDraft.Ready, accepted: Boolean): String? {
  val r = ask("answerDraft", buildJsonObject { put("fingerprint", draft.fingerprint); put("accepted", accepted); draft.reconsiders?.let { put("reconsiders", it) } })
  return if (r.str("status") == "draft_not_answered") r.str("reason") ?: "REFUSED" else null
}

suspend fun SharedEngine.undoCoachDecision(id: String): String? {
  val r = ask("undoCoachDecision", buildJsonObject { put("operationId", id) })
  return if (r.str("status") == "decision_undone") null else r.str("reason") ?: "REFUSED"
}

suspend fun SharedEngine.setCoachPermission(id: String, on: Boolean): String? {
  val r = ask("setCoachPermission", buildJsonObject { put("id", id); put("on", on) })
  return if (r.str("status") == "permission_changed") null else r.str("reason") ?: "REFUSED"
}

/** refused is the engine's reason, or null when saved. afterWeek is the last week a converted fixed program keeps. */
data class AutoCoachChange(val refused: String?, val converted: Boolean, val afterWeek: Int?)

/** On resumes Auto Coach or hands a fixed program to it after its last week; off pauses it. */
suspend fun SharedEngine.setAutoCoach(on: Boolean): AutoCoachChange {
  val r = ask("setAutoCoach", buildJsonObject { put("on", on) })
  return AutoCoachChange(if (r.str("status") == "auto_coach_changed") null else r.str("reason") ?: "REFUSED", r.bool("converted"), r.int("afterWeek"))
}

/** size is one of CoachView.sizes, or null for no limit. */
suspend fun SharedEngine.setCoachProposalSize(size: String?): String? {
  val r = ask("setCoachProposalSize", buildJsonObject { size?.let { put("size", it) } })
  return if (r.str("status") == "proposal_size_changed") null else r.str("reason") ?: "REFUSED"
}

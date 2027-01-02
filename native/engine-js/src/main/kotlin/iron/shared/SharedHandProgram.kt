// Pursuit Iron — a program written by hand (rewrite-engine/hand-program.mjs):
// any days and lifts with the sets, reps, effort, rest and supersets the lifter
// typed. The engine says what is wrong in words, times each day and saves it as
// an ordinary program, the same as on the web. The edits below follow the web's
// ui-next/models/hand-draft.mjs.
package iron.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.put

/** reps: low and high. rest: seconds. method: the engine's id. withNext: superset with the lift after it. */
@Serializable
data class HandLift(
  val exerciseId: String, val sets: Int, val reps: List<Int>, val rir: Int, val rest: Int,
  val method: String = "double", val withNext: Boolean = false,
)

@Serializable
data class HandDay(val label: String = "", val lifts: List<HandLift> = emptyList())

/** goal: size, strength or both. weeks: training weeks; deload adds an easier one at the end. */
@Serializable
data class HandDraft(
  val name: String = "", val goal: String = "both", val weeks: Int = 8, val deload: Boolean = true,
  val days: List<HandDay> = listOf(HandDay("Day 1")),
  /** The engine plan this is a new version of, or null for a new program. */
  val replaces: String? = null,
  /** The saved program had percentages or top sets, written here as plain sets. */
  val simplified: Boolean = false,
  /** The saved program's own custom lifts, which can't be written here. */
  val leftOut: List<String> = emptyList(),
  val guided: Boolean = false, val experience: String = "intermediate",
  val copyOnly: Boolean = false, val sourceRevision: Long? = null,
) {
  val started: Boolean get() = name.isNotBlank() || days.any { it.lifts.isNotEmpty() }

  private fun day(i: Int, change: (HandDay) -> HandDay) = copy(days = days.mapIndexed { k, d -> if (k == i) change(d) else d })

  /** A superset needs a lift after it that doesn't link on. */
  private fun List<HandLift>.linked() = mapIndexed { i, l ->
    if (l.withNext && (i == lastIndex || getOrNull(i - 1)?.withNext == true)) l.copy(withNext = false) else l
  }

  fun nameDay(i: Int, label: String) = day(i) { it.copy(label = label) }
  fun addLift(i: Int, lift: HandLift) = day(i) { it.copy(lifts = it.lifts + lift) }

  /** Both lifts of a superset keep the same number of sets. */
  fun setLift(i: Int, j: Int, change: (HandLift) -> HandLift) = day(i) { d ->
    val lifts = d.lifts.toMutableList()
    val next = change(lifts[j])
    val pairs = next.sets != lifts[j].sets || next.withNext && !lifts[j].withNext
    lifts[j] = next
    if (pairs) when {
      next.withNext && j < lifts.lastIndex -> lifts[j + 1] = lifts[j + 1].copy(sets = next.sets)
      lifts.getOrNull(j - 1)?.withNext == true -> lifts[j - 1] = lifts[j - 1].copy(sets = next.sets)
    }
    d.copy(lifts = lifts.linked())
  }

  fun removeLift(i: Int, j: Int) = day(i) { d ->
    d.copy(lifts = d.lifts.mapIndexed { k, l -> if (k == j - 1) l.copy(withNext = false) else l }.filterIndexed { k, _ -> k != j }.linked())
  }

  /** The moved lift leaves its superset first; the others keep theirs. */
  fun moveLift(i: Int, from: Int, to: Int) = day(i) { d ->
    val lifts = d.lifts.toMutableList()
    if (from !in lifts.indices || to !in lifts.indices) return@day d
    if (from > 0) lifts[from - 1] = lifts[from - 1].copy(withNext = false)
    val moved = lifts.removeAt(from).copy(withNext = false)
    if (to > 0) lifts[to - 1] = lifts[to - 1].copy(withNext = false)
    lifts.add(to, moved)
    d.copy(lifts = lifts.linked())
  }

  fun addDay() = copy(days = days + HandDay("Day ${days.size + 1}"))
  fun copyDay(i: Int) = copy(days = days.toMutableList().apply { add(i + 1, days[i].copy(label = days[i].label.ifEmpty { "Day ${i + 1}" }.take(33) + " copy")) })
  fun removeDay(i: Int) = copy(days = if (days.size > 1) days.filterIndexed { k, _ -> k != i } else listOf(HandDay("Day 1")))
  fun moveDay(i: Int, to: Int) = if (to !in days.indices) this else copy(days = days.toMutableList().apply { add(to, removeAt(i)) })
}

/** What is wrong, and where: day and lift are places in the draft. */
@Serializable
data class HandProblem(val text: String, val day: Int? = null, val lift: Int? = null)

@Serializable
data class HandDaySum(val sets: Int, val minutes: Int)

@Serializable
data class HandReview(
  val muscles: List<MuscleBand> = emptyList(),
  val ready: Boolean = false, val problems: List<HandProblem> = emptyList(), val days: List<HandDaySum> = emptyList(),
  /** For each day, whether each lift could alternate with the next. */
  val supersets: List<List<Boolean>> = emptyList(),
)

/** What a lift starts with when it is added; the reps it can be written for; how it can progress (id, name). */
@Serializable
data class HandLiftInfo(val lift: HandLift, val reps: List<Int>, val methods: List<List<String>>)

sealed interface HandSaved {
  /** archived: the version it replaced is in the engine's archive now. */
  data class Saved(val planId: String, val archived: Boolean) : HandSaved
  data class Refused(val problems: List<String>) : HandSaved
}

private val handJson = Json { ignoreUnknownKeys = true; encodeDefaults = true; explicitNulls = false; coerceInputValues = true }
private const val NOT_SAVED = "The program wasn't saved. Try again."

private suspend fun SharedEngine.hand(method: String, arg: JsonElement = JsonObject(emptyMap())): JsonObject {
  val answer = call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result as? JsonObject ?: JsonObject(emptyMap())
}

private fun JsonObject.s(key: String) = (this[key] as? JsonPrimitive)?.contentOrNull

suspend fun SharedEngine.reviewHandProgram(draft: HandDraft): HandReview =
  handJson.decodeFromJsonElement(hand("handProgramReview", handJson.encodeToJsonElement(draft)))

/** Saves the draft as the engine's active program. */
suspend fun SharedEngine.saveHandProgram(draft: HandDraft): HandSaved {
  val r = hand("saveHandProgram", handJson.encodeToJsonElement(draft))
  val planId = r.s("planId")
  if (r.s("status") == "hand_program_saved" && planId != null) return HandSaved.Saved(planId, r.s("archived") == "true")
  val said = r["problems"]?.let { handJson.decodeFromJsonElement<List<HandProblem>>(it) }.orEmpty().map { it.text }
  return HandSaved.Refused(said.ifEmpty { listOf(NOT_SAVED) })
}

/** The engine's active program as a draft to change, or null when it can't be written this way. */
suspend fun SharedEngine.handProgramDraft(): HandDraft? =
  hand("handProgramDraft")["draft"]?.let { handJson.decodeFromJsonElement<HandDraft>(it) }

suspend fun SharedEngine.handLift(exerciseId: String, goal: String): HandLiftInfo? {
  val r = hand("handLift", buildJsonObject { put("exerciseId", exerciseId); put("goal", goal) })
  return if (r.s("status") == "hand_lift_ready") handJson.decodeFromJsonElement<HandLiftInfo>(r) else null
}

/** Deletes a saved program; its workouts stay in history. Null when it is gone, else why not. */
suspend fun SharedEngine.removePlan(planId: String): String? {
  val r = hand("removePlan", buildJsonObject { put("planId", planId); put("action", "delete") })
  return if (r.s("status") == "plan_removed") null else r.s("message") ?: "The engine couldn't delete it."
}

/** Brings back the program [removePlan] just deleted. */
suspend fun SharedEngine.undoRemovePlan(planId: String): Boolean =
  hand("undoRemovePlan", buildJsonObject { put("planId", planId) }).s("status") == "plan_restored"

@Serializable
data class MuscleBand(val name: String, val direct: Double, val assisted: Double,
                      val gap: Int = 0, val excess: Int = 0, val range: DoseRange? = null)
@Serializable
data class DoseRange(val min: Double, val max: Double)
@Serializable
data class HandSuggestion(val muscle: MuscleBand, val row: HandLift)
@Serializable
data class HandGuide(val bands: List<MuscleBand>, val suggestions: List<HandSuggestion>, val lift: HandLift? = null)

suspend fun SharedEngine.handGuidance(draft: HandDraft, day: Int, exerciseId: String? = null): HandGuide =
  handJson.decodeFromJsonElement(hand("handGuidance", buildJsonObject {
    put("draft", handJson.encodeToJsonElement(draft))
    put("day", day)
    if (exerciseId != null) put("exerciseId", exerciseId)
  }))

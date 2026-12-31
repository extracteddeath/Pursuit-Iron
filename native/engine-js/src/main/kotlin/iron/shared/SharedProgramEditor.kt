// Pursuit Iron — the program editor (shared-host programEditor and its changes;
// rewrite-engine/program-editor-host.mjs): a week's days, what each trains, and
// each lift with its last set, progression and what can change about it. The
// web's Edit program shows the same view and makes the same calls.
package iron.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

@Serializable
data class EditorBlock(val id: String, val title: String, val from: Int, val to: Int)

@Serializable
data class EditorWeek(val id: String, val week: Int, val blockId: String, val status: String, val deload: Boolean = false, val next: Boolean = false)

/** One lift behind a muscle's number: [sets] of it, each worth [credit], so [counts] in all. */
@Serializable
data class EditorHitLift(val name: String, val sets: Int, val credit: Double, val counts: Double, val direct: Boolean = false)

@Serializable
data class EditorHit(val muscle: String, val label: String, val sets: Double, val strong: Boolean = false, val from: List<EditorHitLift> = emptyList())

@Serializable
data class EditorGearGroup(val label: String, val items: List<String>)

@Serializable
data class EditorBarbell(val today: Int, val most: Int)

@Serializable
data class EditorEquipment(val groups: List<EditorGearGroup> = emptyList(), val without: List<String> = emptyList(), val barbell: EditorBarbell? = null)

@Serializable
data class EditorLast(val load: Double? = null, val unit: String? = null, val reps: Int? = null) {
  val text: String? get() = reps?.let { r -> if (load != null && load > 0) "${number(load)} ${unit ?: "lb"} × $r" else "$r reps" }
}

/** What a stepper may go between; [effortOnly] in a peak, where only RIR can change. */
@Serializable
data class EditorLimits(val sets: List<Int>, val reps: List<Int>, val rir: List<Int>, val effortOnly: Boolean = false)

@Serializable
data class EditorCan(
  val targets: EditorLimits? = null, val rest: List<Int>? = null, val move: Boolean = false, val swap: Boolean = false,
  val progression: Boolean = false, val reset: Boolean = false,
)

/** chosenBy is "you" or "program". */
@Serializable
data class EditorProgression(val label: String, val chosenBy: String = "program")

/** [own]: the lifter added it to the day beside the program's lifts. */
@Serializable
data class EditorLift(
  val slotId: String, val exerciseId: String, val name: String, val n: Int, val pair: String? = null, val mainLift: Boolean = false,
  val muscle: String? = null, val kind: String = "", val last: EditorLast? = null, val sets: Int, val reps: List<Int>, val rir: Int,
  val restSeconds: Int, val progression: EditorProgression? = null, val own: Boolean = false, val can: EditorCan = EditorCan(),
  /** The lifter banned this lift; or it needs gear the default gym doesn't have. */
  val banned: Boolean = false, val notInGym: Boolean = false,
  /** The lift the next workout has in its place, when it was swapped for that workout alone. */
  val once: String? = null,
  /** The amplifier on its last set this week (Drop set, Myo-reps, ...), as the engine names it. */
  val amplifier: String? = null,
  /** How hard, in words: "RIR 2", or a percentage of 1RM for a peak's speed and primer sets. */
  val effort: String? = null,
) {
  val repsText: String get() = if (reps.first() == reps.last()) "${reps.first()}" else "${reps.first()}–${reps.last()}"
}

@Serializable
data class EditorDay(
  val dayId: String, val n: Int, val label: String, val next: Boolean = false, val sets: Int = 0, val minutes: Int? = null,
  val limitMinutes: Int? = null, val hits: List<EditorHit> = emptyList(), val equipment: EditorEquipment? = null, val rows: List<EditorLift> = emptyList(),
)

/** [locked] says in words why this week can't change; [underWay] is the week in progress when the page opens on the one after it. */
@Serializable
data class ProgramEditor(
  val planId: String, val name: String, val blocks: List<EditorBlock>, val weeks: List<EditorWeek>, val weekId: String, val week: Int,
  val phase: String, val locked: String? = null, val underWay: Int? = null, val workoutOpen: Boolean = false, val moves: Boolean = false, val days: List<EditorDay>,
  /** The week as Today and Plan count it, within its block. */
  val weekInBlock: Int = 0, val blockWeeks: Int = 0,
  /** The week by muscle, every day together (SharedEditorMuscles.kt). */
  val muscles: List<EditorMuscle> = emptyList(),
) {
  val block: EditorBlock get() = blocks.first { week in it.from..it.to }
}

/** Where a lift is: every change names it so. */
data class EditorPlace(val weekId: String, val dayId: String, val slotId: String)

@Serializable
data class EditorKept(val week: Int, val why: String)

/** What a change came to. [why] when nothing changed; [kept] are weeks that stay as planned; [operationId] undoes it (undoPlanChange). */
@Serializable
data class EditorChange(
  val status: String, val label: String = "", val weeks: List<Int> = emptyList(), val kept: List<EditorKept> = emptyList(),
  val operationId: String? = null, val why: String? = null,
  /** Lifts of a change to several that the engine left as they are (setMuscleSets). */
  val refused: List<MuscleSetsRefused> = emptyList(),
) {
  val changed: Boolean get() = status == "program_changed"

  /** "Leg Press updated · weeks 2–4" */
  val notice: String get() = label + when {
    weeks.isEmpty() -> ""
    weeks.size == 1 -> " · week ${weeks.first()}"
    weeks.last() - weeks.first() == weeks.size - 1 -> " · weeks ${weeks.first()}–${weeks.last()}"
    else -> " · weeks ${weeks.joinToString(", ")}"
  }
  val keptText: String? get() = kept.takeIf { it.isNotEmpty() }?.let { k ->
    "${if (k.size == 1) "Week" else "Weeks"} ${k.joinToString(", ") { it.week.toString() }} ${if (k.size == 1) "stays" else "stay"} as planned: ${k.first().why}."
  }
}

@Serializable
data class SwapPick(val exerciseId: String, val name: String, val muscle: String? = null, val kind: String = "", val last: EditorLast? = null)

/** [why] when nothing can take the lift's place. */
@Serializable
data class SwapPicks(val options: List<SwapPick> = emptyList(), val why: String? = null)

@Serializable
data class PairWay(val kind: String, val label: String)

@Serializable
data class PairPick(val slotId: String, val name: String, val ways: List<PairWay> = emptyList())

@Serializable
data class PairNow(val groupId: String, val label: String, val how: String)

/** [with] is null until a first lift is named. */
@Serializable
data class PairPicks(val pairs: List<PairNow> = emptyList(), val free: List<PairPick> = emptyList(), val with: List<PairPick>? = null, val why: String? = null)

/** An edit the engine already reviewed; hand it back as it came. */
@Serializable
data class LiftMove(val label: String, val edit: JsonObject, val day: String? = null)

@Serializable
data class MovableLift(val slotId: String, val name: String, val remove: LiftMove? = null, val to: List<LiftMove> = emptyList())

@Serializable
data class LiftToAdd(val exerciseId: String, val name: String, val sets: List<Int>, val label: String, val edit: JsonObject)

@Serializable
data class MoveDay(val dayId: String, val label: String, val lifts: List<MovableLift> = emptyList(), val add: List<LiftToAdd> = emptyList())

@Serializable
data class LiftMoves(val why: String? = null, val note: String? = null, val days: List<MoveDay> = emptyList())

private fun number(x: Double) = if (x == Math.floor(x)) x.toLong().toString() else x.toString()

private suspend fun SharedEngine.editorCall(method: String, build: JsonObjectBuilder.() -> Unit): JsonObject {
  val answer = call(method, buildJsonObject(build))
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result as? JsonObject ?: JsonObject(emptyMap())
}

private fun JsonObject.isStatus(value: String) = (this["status"] as? JsonPrimitive)?.takeUnless { it is JsonNull }?.contentOrNull == value
private fun JsonObjectBuilder.place(p: EditorPlace) { put("weekId", p.weekId); put("dayId", p.dayId); put("slotId", p.slotId) }
private suspend fun SharedEngine.change(method: String, build: JsonObjectBuilder.() -> Unit): EditorChange = viewJson.decodeFromJsonElement(editorCall(method, build))
private fun scope(block: Boolean) = if (block) "block" else "week"

/** The page for a week, or for the first week that can still change. Null without a program. */
suspend fun SharedEngine.programEditor(weekId: String? = null): ProgramEditor? =
  editorCall("programEditor") { if (weekId != null) put("weekId", weekId) }.takeIf { it.isStatus("program_editor_ready") }?.let { viewJson.decodeFromJsonElement<ProgramEditor>(it) }

/** Only what is given changes. [wholeBlock]: from that week to its block's end, sets and RIR by the same amount in each week. */
suspend fun SharedEngine.setProgramTargets(at: EditorPlace, wholeBlock: Boolean, sets: Int? = null, reps: List<Int>? = null, rir: Int? = null, restSeconds: Int? = null): EditorChange =
  change("setProgramTargets") {
    place(at); put("scope", scope(wholeBlock))
    if (sets != null) put("sets", sets)
    if (reps != null) putJsonArray("reps") { reps.forEach { add(it) } }
    if (rir != null) put("rir", rir)
    if (restSeconds != null) put("restSeconds", restSeconds)
  }

/** [to] is the place in the day, from 0. */
suspend fun SharedEngine.moveProgramLift(at: EditorPlace, to: Int): EditorChange = change("moveProgramLift") { place(at); put("to", to) }

suspend fun SharedEngine.programSwapOptions(at: EditorPlace): SwapPicks = viewJson.decodeFromJsonElement(editorCall("programSwapOptions") { place(at) })
suspend fun SharedEngine.swapProgramLift(at: EditorPlace, exerciseId: String): EditorChange = change("swapProgramLift") { place(at); put("exerciseId", exerciseId) }

/** Hands the lift's sets, reps and RIR that week back to the program. */
suspend fun SharedEngine.resetProgramTargets(at: EditorPlace): EditorChange = change("resetProgramTargets") { place(at) }

suspend fun SharedEngine.programPairOptions(weekId: String, dayId: String, slotId: String? = null, wholeBlock: Boolean = true): PairPicks =
  viewJson.decodeFromJsonElement(editorCall("programPairOptions") { put("weekId", weekId); put("dayId", dayId); put("scope", scope(wholeBlock)); if (slotId != null) put("slotId", slotId) })

suspend fun SharedEngine.pairProgramLifts(at: EditorPlace, withSlotId: String, kind: String, wholeBlock: Boolean): EditorChange =
  change("pairProgramLifts") { place(at); put("withSlotId", withSlotId); put("kind", kind); put("scope", scope(wholeBlock)) }

suspend fun SharedEngine.unpairProgramLifts(weekId: String, dayId: String, groupId: String, wholeBlock: Boolean): EditorChange =
  change("unpairProgramLifts") { put("weekId", weekId); put("dayId", dayId); put("groupId", groupId); put("scope", scope(wholeBlock)) }

/** Reviews every option, so it can take several seconds. */
suspend fun SharedEngine.programLiftMoves(weekId: String): LiftMoves = viewJson.decodeFromJsonElement(editorCall("programLiftMoves") { put("weekId", weekId) })
suspend fun SharedEngine.changeProgramLifts(weekId: String, label: String, edit: JsonObject, sets: Int? = null): EditorChange =
  change("changeProgramLifts") { put("weekId", weekId); put("label", label); put("edit", edit); if (sets != null) put("sets", sets) }

// ---- The editor's draft (rewrite-engine/editor-draft.mjs) ----
// Haiden, Dec 28: "While editing, there should be a review before saving".
// While a draft is open, every editor call above reads and changes its copy;
// nothing is saved until saveEditorDraft.

@Serializable
data class DraftChange(val label: String, val weeks: List<Int> = emptyList(), val kept: List<EditorKept> = emptyList())

@Serializable
data class DraftMuscle(val id: String, val name: String, val before: Double, val after: Double, val change: Double)

@Serializable
data class DraftDay(
  val dayId: String, val title: String, val removed: List<String> = emptyList(), val added: List<String> = emptyList(), val reordered: Boolean = false,
  val setsBefore: Int, val setsAfter: Int, val setsChange: Int, val minutesBefore: Int? = null, val minutesAfter: Int? = null, val minutesChange: Int? = null,
)

/** Weeks in a row that change the same way; [underWay]: the days not done yet of the week in progress. */
@Serializable
data class DraftWeeks(val weeks: List<Int>, val underWay: Boolean = false, val muscles: List<DraftMuscle> = emptyList(), val days: List<DraftDay> = emptyList())

@Serializable
data class DraftReview(val changes: List<DraftChange> = emptyList(), val effect: List<DraftWeeks> = emptyList(), val underWay: Int? = null)

suspend fun SharedEngine.startEditorDraft(): Boolean = editorCall("startEditorDraft") {}.isStatus("editor_draft_open")
suspend fun SharedEngine.discardEditorDraft() { editorCall("discardEditorDraft") {} }
/** The copy made again from the saved program, after a change made outside the draft. Null when it holds; else the change that no longer fits. */
suspend fun SharedEngine.rebaseEditorDraft(): String? = editorCall("rebaseEditorDraft") {}.let { if (it.isStatus("editor_draft_conflict")) (it["failed"] as? JsonPrimitive)?.contentOrNull ?: "A change" else null }
suspend fun SharedEngine.undoEditorDraft(): Boolean = editorCall("undoEditorDraft") {}.isStatus("plan_change_undone")
suspend fun SharedEngine.reviewEditorDraft(): DraftReview? =
  editorCall("reviewEditorDraft") {}.takeIf { it.isStatus("editor_draft_review") }?.let { viewJson.decodeFromJsonElement<DraftReview>(it) }
/** Every change made on the saved program, in order; nothing when one no longer fits ([EditorChange.why]). */
suspend fun SharedEngine.saveEditorDraft(): EditorChange = change("saveEditorDraft") {}
/** How many changes the open draft holds; null when none is open. */
suspend fun SharedEngine.editorDraftChanges(): Int? = editorCall("editorDraftState") {}.let { o ->
  if ((o["open"] as? JsonPrimitive)?.booleanOrNull == true) (o["changes"] as? JsonPrimitive)?.intOrNull ?: 0 else null
}

// Pursuit Iron — Today and program creation through the shared engine.
//
// today() is the web app's Today model (ui-next/models/today.mjs, run inside
// the engine bundle) plus where the program stands and the current week's
// sessions. The text and numbers are the engine's; this file only reads them.
package iron.shared

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject

/** [exerciseId]: the lift the workout does in the slot (a swap saved for the day can make it another than the slot's own). */
data class TodayOutlineItem(val slotId: String?, val name: String, val dose: String, val tag: String, val exerciseId: String? = null,
  /** It can be swapped for this workout; and the program's own lift when it already was. */
  val swap: Boolean = false, val swapped: String? = null,
  /** A main lift: it stays the same lift all program. */
  val main: Boolean = false)

/**
 * Today's plan (rewrite-engine/today-view.mjs todayPlanView): each muscle the
 * next workout trains, with its direct sets today and the week's planned direct
 * sets split into days done, today and days still to come; minimum is the
 * week's minimum (0 when none). Bars share one scale across muscles.
 */
data class TodayPlanMuscle(
  val key: String, val name: String, val today: Double, val done: Double, val later: Double,
  val week: Double, val minimum: Double, val text: String, val weekText: String,
)
data class TodayPlan(val title: String, val week: String, val muscles: List<TodayPlanMuscle>, val scale: Double, val next: String?)

/** One Monday–Sunday tile: kind is done, today, planned or empty. */
data class TodayStripCell(val day: String, val label: String, val kind: String)

data class TodayDay(
  val dayId: String,
  val title: String,
  val lifts: Int,
  val sets: Int,
  val minutes: Int?,
  val done: Boolean,
  val next: Boolean,
  val date: String?,
  val preview: List<Pair<String, String>>,
  /** Each preview row's slot and lift ids, in the same order (plan weeks only). */
  val slots: List<Pair<String, String>> = emptyList(),
)

data class TodayProgram(
  val planId: String?,
  val name: String,
  val split: String?,
  val mode: String?,
  /** 1-based week of the program the next (or active) session belongs to. */
  val week: Int,
  val weeks: Int,
  val canStart: Boolean,
  /** Working sets logged in the active workout (0 before it starts). */
  val logged: Int,
  /** Working sets in the active workout, or in the next session. */
  val total: Int,
)

/**
 * state is the web Today's: start, rest, blocked, resume, complete, none,
 * select or unavailable. program is null until the workspace holds a program.
 */
data class TodayView(
  val state: String,
  val over: String?,
  val title: String?,
  val dose: String?,
  val primary: String?,
  val outline: List<TodayOutlineItem>,
  val strip: List<TodayStripCell>,
  val program: TodayProgram?,
  val days: List<TodayDay>,
  val workspaceRevision: Long?,
  val feel: TodayFeel? = null,
  val insight: TodayInsight? = null,
  val todayPlan: TodayPlan? = null,
) {
  val hasProgram: Boolean get() = program != null

  companion object {
    fun parse(element: JsonElement): TodayView {
      val root = element.obj()
      val model = root["model"].obj()
      val program = root["program"]?.takeUnless { it is JsonNull }?.obj()
      return TodayView(
        state = model.str("state") ?: "unavailable",
        over = model.str("over"),
        title = model.str("title"),
        dose = model.str("dose"),
        primary = model.str("primary"),
        outline = model.arr("outline").map {
          val o = it.obj()
          TodayOutlineItem(o.str("slotId"), o.str("name") ?: "", o.str("dose") ?: "", o.str("tag") ?: "", o.str("exerciseId"),
            (o["swap"] as? JsonPrimitive)?.booleanOrNull == true, o.str("swapped"),
            (o["main"] as? JsonPrimitive)?.booleanOrNull == true)
        },
        strip = model.arr("week").map {
          val o = it.obj()
          TodayStripCell(o.str("d") ?: "", o.str("s") ?: "", o.str("kind") ?: "")
        },
        program = program?.let { p ->
          TodayProgram(
            planId = p.str("planId"), name = p.str("name") ?: "Program", split = p.str("split"), mode = p.str("mode"),
            week = p.int("week") ?: 1, weeks = p.int("weeks") ?: 1, canStart = p.bool("canStart") ?: false,
            logged = p.int("logged") ?: 0, total = p.int("total") ?: 0,
          )
        },
        days = root.arr("days").map {
          val d = it.obj()
          TodayDay(
            dayId = d.str("dayId") ?: "", title = d.str("title") ?: "", lifts = d.int("lifts") ?: 0,
            sets = d.int("sets") ?: 0, minutes = d.int("minutes"), done = d.bool("done") ?: false,
            next = d.bool("next") ?: false, date = d.str("date"),
            preview = d.arr("preview").map { x -> x.obj().let { (it.str("name") ?: "") to (it.str("dose") ?: "") } },
          )
        },
        workspaceRevision = (root["workspaceRevision"] as? JsonPrimitive)?.longOrNull,
        feel = (root["feel"] as? JsonObject)?.let { f ->
          TodayFeel(
            title = f.str("title") ?: "", chosen = f.str("chosen"), note = f.str("note") ?: "",
            options = f.arr("options").map { x -> x.obj().let { FeelOption(it.str("id") ?: "", it.str("label") ?: "", it.str("sub") ?: "", it.bool("on") ?: false) } },
          )
        },
        insight = (model["insight"] as? JsonObject)?.let { TodayInsight(it.str("t") ?: "", it.str("d") ?: "") },
        todayPlan = (model["todayPlan"] as? JsonObject)?.let { t ->
          TodayPlan(
            title = t.str("title") ?: "Today's plan", week = t.str("week") ?: "",
            muscles = t.arr("muscles").map { x -> x.obj().let {
              TodayPlanMuscle(it.str("key") ?: "", it.str("name") ?: "", it.num("today"), it.num("done"), it.num("later"),
                it.num("week"), it.num("minimum"), it.str("text") ?: "", it.str("weekText") ?: "")
            } },
            scale = t.num("scale").coerceAtLeast(1.0), next = t.str("next"),
          )
        },
      )
    }

    private fun JsonElement?.obj(): JsonObject = this as? JsonObject ?: JsonObject(emptyMap())
    private fun JsonObject.arr(key: String): List<JsonElement> = (this[key] as? JsonArray) ?: emptyList()
    private fun JsonObject.str(key: String) = (this[key] as? JsonPrimitive)?.takeUnless { it is JsonNull }?.contentOrNull
    private fun JsonObject.int(key: String) = (this[key] as? JsonPrimitive)?.intOrNull
    private fun JsonObject.bool(key: String) = (this[key] as? JsonPrimitive)?.booleanOrNull
    private fun JsonObject.num(key: String) = (this[key] as? JsonPrimitive)?.doubleOrNull ?: 0.0
  }
}

/**
 * The builder's choices in the engine's terms (rewrite-engine/browser-builder-choices.mjs).
 * split is an engine split id (ulppl, pplul, full_body, upper_lower, ppl, bro,
 * ppla, torso_limbs, ula, glute_focus, arnold, phat); count must be one of
 * that split's frequencies. minutes is the session cap.
 */
data class BuilderChoices(
  val name: String,
  val split: String,
  val count: Int,
  val minutes: Int,
  val phases: List<Pair<String, Int>>,
  val operation: String = "create_cycle",
  val experience: String = "intermediate",
  val volumeApproach: String = "balanced",
  val barbellCap: Int = 2,
  val equipment: List<String> = listOf("barbell", "bench", "rack", "dumbbell", "machine", "cable"),
  val allowBodyweight: Boolean = true,
  val allowSupersets: Boolean = false,
  val strengthStyle: String = "top_backoff",
  /** Auto Coach (create_continuous): the coach preset and goal, as the web builder sends them. */
  val preset: String? = null,
  val goal: String? = null,
  /** Engine muscle id → maintenance, high, specialization or primary. A muscle left out is normal. */
  val musclePriorities: Map<String, String> = emptyMap(),
  /** Catalog lifts the program must not use. */
  val excludedExerciseIds: List<String> = emptyList(),
  /** strength or powerbuilding: the engine adds that goal's default main lifts. Null adds none. */
  val mainLifts: String? = null,
) {
  fun toJson(): JsonObject = buildJsonObject {
    put("name", name); put("operation", operation); put("experience", experience)
    put("volumeApproach", volumeApproach); put("minutes", minutes); put("barbellCap", barbellCap)
    putJsonArray("equipment") { equipment.forEach { add(JsonPrimitive(it)) } }
    putJsonObject("musclePriorities") { musclePriorities.forEach { (muscle, level) -> put(muscle, level) } }
    put("allowBodyweight", allowBodyweight); put("allowTricepsOnLower", true); put("allowSupersets", allowSupersets)
    put("includeWarmups", true); put("automaticPairing", "none"); put("strengthStyle", strengthStyle)
    put("split", split); put("count", count)
    put("phases", buildJsonArray { phases.forEach { (phase, weeks) -> add(buildJsonObject { put("phase", phase); put("weeks", weeks) }) } })
    put("anchors", JsonArray(emptyList())); put("excludedExerciseIds", JsonArray(excludedExerciseIds.map { JsonPrimitive(it) }))
    mainLifts?.let { put("mainLifts", it) }; preset?.let { put("preset", it) }; goal?.let { put("goal", it) }
  }
}

/** Today from the engine. */
suspend fun SharedEngine.today(): TodayView {
  val answer = call("today")
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return TodayView.parse(answer.result ?: JsonNull)
}

/**
 * Builds and selects a program from builder choices in one call (the engine
 * reviews and accepts it). Returns the engine's status: transaction_committed
 * when the program was saved; any other status means nothing changed.
 */
suspend fun SharedEngine.createPlan(choices: BuilderChoices): String? {
  val answer = call("createPlanFromChoices", choices.toJson())
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return ((answer.result as? JsonObject)?.get("status") as? JsonPrimitive)?.contentOrNull
}

/**
 * One set the native logger recorded: load in pounds, reps, reps in reserve when
 * known (null stays unknown in the engine). position is the set's place among the
 * lift's working sets, from 1, so a skipped set never moves the later ones up.
 * Without it, a set's place in the list counts.
 */
data class LoggedSet(val loadLbs: Double, val reps: Int, val rir: Int? = null, val position: Int? = null)

/**
 * The sets logged for one lift, keyed by the engine slot it came from. swappedTo
 * is the engine's id of the lift done instead of the slot's own. A lift added for
 * the day has no slot: [added] is its engine id.
 */
data class LoggedExercise(val slotId: String, val sets: List<LoggedSet>, val swappedTo: String? = null, val added: String? = null)

/**
 * recorded, or not_recorded with the engine's reason (nothing is saved for
 * NO_LOGGED_SETS). refused counts logged sets the engine left out, such as a
 * first load the registered gym can't make; the rest of the workout records.
 */
data class RecordResult(val recorded: Boolean, val reason: String?, val completed: Int, val skipped: Int, val refused: Int = 0,
  /** Lifts swapped in or added that the engine couldn't take, by its id. */
  val refusedSwaps: List<String> = emptyList())

/**
 * Records a workout the native logger kept as the engine's own: the engine
 * starts its next session, takes each logged set in its place (the first logged
 * load of a lift is its starting load where it asks for one), skips the rest
 * and finishes. Saved before this returns.
 */
suspend fun SharedEngine.recordWorkout(exercises: List<LoggedExercise>, maximumMinutes: Int? = null): RecordResult {
  val arg = buildJsonObject {
    put("maximumMinutes", maximumMinutes)
    put("exercises", buildJsonArray {
      exercises.forEach { e ->
        add(buildJsonObject {
          if (e.added != null) put("added", e.added) else put("slotId", e.slotId)
          e.swappedTo?.let { put("swappedTo", it) }
          put("sets", buildJsonArray {
            e.sets.forEach { x -> add(buildJsonObject { put("load", x.loadLbs); put("reps", x.reps); x.rir?.let { put("rir", it) }; x.position?.let { put("position", it) } }) }
          })
        })
      }
    })
  }
  val answer = call("recordWorkout", arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  val r = answer.result as? JsonObject ?: JsonObject(emptyMap())
  fun str(k: String) = (r[k] as? JsonPrimitive)?.contentOrNull
  fun int(k: String) = (r[k] as? JsonPrimitive)?.intOrNull ?: 0
  val refused = (r["refused"] as? JsonArray).orEmpty().mapNotNull { it as? JsonObject }
  return RecordResult(str("status") == "workout_recorded", str("reason"), int("completed"), int("skipped"),
    refused.count { it["exerciseId"] == null }, refused.mapNotNull { (it["exerciseId"] as? JsonPrimitive)?.contentOrNull })
}

/**
 * A host's gym for the engine, in pounds. The engine sets loads for barbell,
 * smith and dumbbell lifts from it; machines and cables have no known stack, so
 * their loads stay the lifter's to enter. equipment uses the builder's names
 * (barbell, rack, bench, dumbbell, cable, machine, smith, pullup_bar, ...).
 */
data class HostGym(
  val id: String,
  val label: String,
  val equipment: List<String>,
  val barbellLbs: Double?,
  val platePairs: Map<Double, Int>,
  val smithLbs: Double?,
  val dumbbellMinLbs: Double?,
  val dumbbellMaxLbs: Double?,
  val dumbbellStepLbs: Double?,
  val stations: List<HostStation> = emptyList(),
)

/**
 * A cable station or selectorized machine with a known weight stack. Cable
 * lifts register on every cable station with its attachments (the engine's
 * ids: rope, straight_bar, ez_bar, v_bar, d_handle, single_handle,
 * ankle_strap, lat_bar, neutral_grip). A machine station takes only the
 * catalog lifts in exerciseIds.
 */
data class HostStation(
  val id: String,
  val label: String,
  val kind: String,
  val minLbs: Double,
  val maxLbs: Double,
  val stepLbs: Double,
  val attachments: List<String> = emptyList(),
  val exerciseIds: List<String> = emptyList(),
)

/** Registers g as the engine's default gym; true when it is registered (or already was). */
suspend fun SharedEngine.registerHostGym(g: HostGym): Boolean {
  val plates = buildJsonArray {
    g.platePairs.forEach { (w, n) -> add(buildJsonObject { put("weight", w); put("pairs", n) }) }
  }
  val arg = buildJsonObject {
    put("id", g.id); put("label", g.label); put("unit", "lb")
    putJsonArray("equipment") { g.equipment.forEach { add(JsonPrimitive(it)) } }
    g.barbellLbs?.let { b -> putJsonObject("barbell") { put("barWeight", b); put("platePairs", plates) } }
    g.smithLbs?.let { b -> putJsonObject("smith") { put("barWeight", b); put("platePairs", plates) } }
    if (g.dumbbellMinLbs != null && g.dumbbellMaxLbs != null && g.dumbbellStepLbs != null)
      putJsonObject("dumbbells") { put("minimum", g.dumbbellMinLbs); put("maximum", g.dumbbellMaxLbs); put("increment", g.dumbbellStepLbs) }
    putJsonArray("stations") {
      g.stations.forEach { t ->
        add(buildJsonObject {
          put("id", t.id); put("label", t.label); put("kind", t.kind)
          put("minimum", t.minLbs); put("maximum", t.maxLbs); put("increment", t.stepLbs)
          putJsonArray("attachments") { t.attachments.forEach { add(JsonPrimitive(it)) } }
          putJsonArray("exerciseIds") { t.exerciseIds.forEach { add(JsonPrimitive(it)) } }
        })
      }
    }
  }
  val answer = call("registerHostGym", arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return ((answer.result as? JsonObject)?.get("status") as? JsonPrimitive)?.contentOrNull == "gym_registered"
}

/** One set as the engine would issue it. load is null where the lifter enters it. */
data class PlannedSet(val load: Double?, val unit: String, val reps: Int?, val rir: Int?, val restSeconds: Int?, val done: Boolean)

/** A warm-up the plan issues before a main lift. load is null until the lift has a weight. */
data class PlannedWarmup(val load: Double?, val unit: String, val reps: Int, val restSeconds: Int?)

/** One lift's working sets in order, its planned warm-ups, and the logger's tip for it. */
class PlannedLift(sets: List<PlannedSet>, val warmups: List<PlannedWarmup>, val tip: LoggerTip? = null) : List<PlannedSet> by sets

/**
 * The next workout's sets per engine slot (or the active workout's), as the
 * engine would issue them now. Nothing starts and nothing is saved. Null
 * when the engine can't preview (no program, no next session).
 */
suspend fun SharedEngine.previewWorkout(maximumMinutes: Int? = null): Map<String, PlannedLift>? {
  val answer = call("previewWorkout", buildJsonObject { put("maximumMinutes", maximumMinutes) })
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  val r = answer.result as? JsonObject ?: return null
  if ((r["status"] as? JsonPrimitive)?.contentOrNull != "preview_ready") return null
  return (r["exercises"] as? JsonArray).orEmpty().mapNotNull { e ->
    val o = e as? JsonObject ?: return@mapNotNull null
    val slot = (o["slotId"] as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null
    val warmups = (o["warmups"] as? JsonArray).orEmpty().mapNotNull { x ->
      val w = x as? JsonObject ?: return@mapNotNull null
      fun p(k: String) = (w[k] as? JsonPrimitive)?.takeUnless { it is JsonNull }
      PlannedWarmup(p("load")?.doubleOrNull, p("unit")?.contentOrNull ?: "lb", p("reps")?.intOrNull ?: 0, p("restSeconds")?.intOrNull)
    }
    slot to PlannedLift((o["sets"] as? JsonArray).orEmpty().map { x ->
      val s = x as? JsonObject ?: JsonObject(emptyMap())
      fun p(k: String) = s[k] as? JsonPrimitive
      PlannedSet(
        load = p("load")?.takeUnless { it is JsonNull }?.doubleOrNull,
        unit = p("unit")?.contentOrNull ?: "lb",
        reps = p("reps")?.intOrNull, rir = p("rir")?.intOrNull, restSeconds = p("restSeconds")?.intOrNull,
        done = p("done")?.booleanOrNull ?: false,
      )
    }, warmups, (o["tip"] as? JsonObject)?.let { t -> LoggerTip((t["t"] as? JsonPrimitive)?.contentOrNull.orEmpty(), (t["d"] as? JsonPrimitive)?.contentOrNull.orEmpty()) })
  }.toMap()
}

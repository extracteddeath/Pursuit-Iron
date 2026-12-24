// Pursuit Iron — Program detail from the shared engine
// (rewrite-engine/program-detail-view.mjs, the values the web Program detail
// screen shows): Overview, Lifts and Muscles for the block under way.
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
import kotlinx.serialization.json.put

/** One bar: its text, value, height 0–1 of the tallest, label under it. */
data class DetailBar(val text: String, val value: Double, val height: Float, val label: String, val current: Boolean, val future: Boolean)
data class DetailWeek(val label: String, val value: String, val planned: Int, val done: Int, val current: Boolean)
data class DetailMethods(val group: String, val methods: String)
data class DetailLift(val exerciseId: String, val name: String)
/** Weekly sets: direct and credited, and each one's share of the card's scale (0–1). */
data class DetailMuscle(val key: String, val muscle: String, val text: String, val direct: Double, val credited: Double, val directShare: Float, val creditedShare: Float)

data class ProgramDetail(
  val planId: String?,
  val name: String,
  val subtitle: String,
  /** The first tag is the block under way. */
  val tags: List<String>,
  val heroTitle: String,
  val heroDetail: String,
  val tabs: List<String>,
  val wave: List<DetailBar>,
  val waveNote: String,
  val methods: List<DetailMethods>,
  val weeks: List<DetailWeek>,
  val lifts: List<DetailLift>,
  val selectedLift: Int,
  val liftTitle: String,
  val liftBars: List<DetailBar>,
  val liftNote: String,
  val musclesTitle: String,
  val muscles: List<DetailMuscle>,
  val musclesNote: String,
)

private fun JsonElement?.obj(): JsonObject = this as? JsonObject ?: JsonObject(emptyMap())
private fun JsonObject.arr(key: String): List<JsonElement> = (this[key] as? JsonArray) ?: emptyList()
private fun JsonObject.value(key: String) = (this[key] as? JsonPrimitive)?.takeUnless { it is JsonNull }
private fun JsonObject.str(key: String) = value(key)?.contentOrNull
private fun JsonObject.num(key: String) = value(key)?.doubleOrNull
private fun JsonObject.bool(key: String) = value(key)?.booleanOrNull == true

private fun bars(list: List<JsonElement>) = list.map { it.obj().let { b ->
  DetailBar(b.str("text") ?: "", b.num("value") ?: 0.0, (b.num("height") ?: 0.0).toFloat(), b.str("label") ?: "", b.bool("current"), b.bool("future"))
} }

/** Null without a program, or when the engine can't read its history. [lift] picks the main lift for the Lifts tab. */
suspend fun SharedEngine.programDetail(lift: Int = 0): ProgramDetail? {
  val answer = call("programDetail", buildJsonObject { put("lift", lift) })
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  val r = answer.result.obj()
  if (r.str("status") != "program_detail_ready") return null
  val hero = r["hero"].obj(); val overview = r["overview"].obj(); val lifts = r["lifts"].obj(); val muscles = r["muscles"].obj()
  return ProgramDetail(
    planId = r.str("planId"), name = r.str("name") ?: "Program", subtitle = r.str("subtitle") ?: "",
    tags = r.arr("tags").map { it.obj().str("text") ?: "" },
    heroTitle = hero.str("title") ?: "", heroDetail = hero.str("detail") ?: "",
    tabs = r.arr("tabs").map { (it as? JsonPrimitive)?.contentOrNull ?: "" },
    wave = bars(overview.arr("wave")), waveNote = overview.str("waveNote") ?: "",
    methods = overview.arr("methods").map { it.obj().let { m -> DetailMethods(m.str("group") ?: "", m.str("methods") ?: "") } },
    weeks = overview.arr("weeks").map { it.obj().let { w ->
      DetailWeek(w.str("label") ?: "", w.str("value") ?: "", w.num("planned")?.toInt() ?: 0, w.num("done")?.toInt() ?: 0, w.bool("current"))
    } },
    lifts = lifts.arr("options").map { it.obj().let { l -> DetailLift(l.str("exerciseId") ?: "", l.str("name") ?: "") } },
    selectedLift = lifts.num("selected")?.toInt() ?: 0, liftTitle = lifts.str("title") ?: "",
    liftBars = bars(lifts.arr("bars")), liftNote = lifts.str("note") ?: "",
    musclesTitle = muscles.str("title") ?: "",
    muscles = muscles.arr("rows").map { it.obj().let { m ->
      DetailMuscle(m.str("key") ?: "", m.str("muscle") ?: "", m.str("text") ?: "", m.num("direct") ?: 0.0, m.num("credited") ?: 0.0,
        (m.num("directShare") ?: 0.0).toFloat(), (m.num("creditedShare") ?: 0.0).toFloat())
    } },
    musclesNote = muscles.str("note") ?: "",
  )
}

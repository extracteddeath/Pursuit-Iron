// Pursuit Iron — lifts the lifter bans, and swaps picked while creating a
// program, from the shared engine (rewrite-engine/lift-bans-host.mjs). One ban
// list for web and Android, kept in the engine's profile: new programs leave
// banned lifts out, a ban from a program swaps the lift out of it, and every
// program that still holds a banned lift, or one the gym can't do, says so.
package iron.shared

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.put

data class BannedLift(val exerciseId: String, val name: String)

/** A lift a ban swapped out ([to] took its place), or one that stayed, with [why]. */
data class BanSwap(val week: Int, val day: String, val from: String, val to: String?, val why: String?)

data class BanResult(val banned: Boolean, val name: String, val swapped: List<BanSwap>, val kept: List<BanSwap>)

/** A program's lifts still to come that are banned or need gear the gym lacks, and [note] saying so (null when none). */
data class ProgramFlags(val planId: String, val name: String, val selected: Boolean, val banned: List<BannedLift>, val notInGym: List<BannedLift>, val note: String?)

/** One lift that can take another's place on the preview. */
data class CreationSwapOption(val exerciseId: String, val name: String, val muscle: String?, val sets: Int?)

private fun JsonObject.value(key: String) = (this[key] as? JsonPrimitive)?.takeUnless { it is JsonNull }
private fun JsonObject.str(key: String) = value(key)?.contentOrNull
private fun JsonObject.int(key: String) = value(key)?.intOrNull
private fun JsonObject.list(key: String) = ((this[key] as? JsonArray) ?: emptyList()).mapNotNull { it as? JsonObject }
private suspend fun SharedEngine.result(method: String, args: JsonObject? = null): JsonObject {
  val answer = if (args == null) call(method) else call(method, args)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result as? JsonObject ?: JsonObject(emptyMap())
}
private fun lifts(list: List<JsonObject>) = list.map { BannedLift(it.str("exerciseId").orEmpty(), it.str("name").orEmpty()) }

suspend fun SharedEngine.bannedLifts(): List<BannedLift> = lifts(result("bannedLifts").list("lifts"))

/** Bans or unbans [exerciseId]. [swap] also swaps it out of the selected program's weeks still to come. Null when the engine refused. */
/** [draft]: in the program editor's open draft, saved with it (editor-draft.mjs). */
suspend fun SharedEngine.banLift(exerciseId: String, banned: Boolean = true, swap: Boolean = false, draft: Boolean = false): BanResult? {
  val r = result("banLift", buildJsonObject { put("exerciseId", exerciseId); put("banned", banned); put("swap", swap); if (draft) put("draft", true) })
  val status = r.str("status")
  if (status != "lift_banned" && status != "lift_unbanned") return null
  fun swaps(key: String) = r.list(key).map { BanSwap(it.int("week") ?: 0, it.str("day").orEmpty(), it.str("from") ?: it.str("name").orEmpty(), it.str("to"), it.str("why")) }
  return BanResult(status == "lift_banned", r.str("name").orEmpty(), swaps("swapped"), swaps("kept"))
}

suspend fun SharedEngine.programLiftFlags(): List<ProgramFlags> = result("programLiftFlags").list("programs").map {
  ProgramFlags(it.str("planId").orEmpty(), it.str("name").orEmpty(), (it.value("selected")?.contentOrNull) == "true",
    lifts(it.list("banned")), lifts(it.list("notInGym")), it.str("note"))
}

/** The swap choices for a lift, and the engine's reason when there are none (a lift not every week of its block holds). */
data class CreationSwapOptions(val options: List<CreationSwapOption>, val why: String? = null)

/** What can take the place of the lift at [slotId] on [dayId] in the program [request] builds; banned lifts left out. */
suspend fun SharedEngine.creationSwapOptions(request: BuilderRequest, dayId: String, slotId: String): CreationSwapOptions {
  val r = result("creationSwapOptions", buildJsonObject { put("draft", request.toJson()); put("dayId", dayId); put("slotId", slotId) })
  if (r.str("status") != "swap_options_ready") return CreationSwapOptions(emptyList())
  return CreationSwapOptions(r.list("options").map { CreationSwapOption(it.str("exerciseId").orEmpty(), it.str("name").orEmpty(), it.str("muscle"), it.int("sets")) }, r.str("why"))
}

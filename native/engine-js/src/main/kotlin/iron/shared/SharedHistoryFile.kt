// Pursuit Iron — workouts from another app's export, and a finished workout's
// note (shared-host readHistoryFile, importHistoryFile, importedWorkouts,
// workoutNote, saveWorkoutNote; rewrite-engine/history-file.mjs). Imported
// workouts are history to look at: they never steer a weight.
package iron.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.put

/** What a file would add ([workouts] new, [known] already here) or why not: UNIT_REQUIRED asks for lb or kg. Dates are yyyy-MM-dd. */
@Serializable
data class HistoryFile(
  val status: String, val reason: String? = null, val message: String? = null, val label: String = "", val workouts: Int = 0, val sets: Int = 0,
  val known: Int = 0, val skipped: Int = 0, val from: String? = null, val to: String? = null, val fingerprint: String? = null,
) {
  val ready: Boolean get() = status == "history_file_ready"
  val imported: Boolean get() = status == "history_file_imported"
}

@Serializable
data class ImportedSet(val kind: String, val text: String)

@Serializable
data class ImportedLift(val name: String, val sets: List<ImportedSet> = emptyList())

/** text is "5 lifts · 18 sets"; source is "Imported from Hevy". */
@Serializable
data class ImportedWorkout(val id: String, val date: String, val time: String? = null, val title: String, val source: String = "", val text: String = "", val lifts: List<ImportedLift> = emptyList())

@Serializable
private data class ImportedList(val status: String, val workouts: List<ImportedWorkout> = emptyList())

private suspend fun SharedEngine.ask(method: String, arg: JsonObject = JsonObject(emptyMap())): JsonObject {
  val answer = call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return answer.result as? JsonObject ?: JsonObject(emptyMap())
}

private fun file(text: String, unit: String?, fingerprint: String? = null) = buildJsonObject { put("text", text); put("unit", unit); put("fingerprint", fingerprint) }

suspend fun SharedEngine.readHistoryFile(text: String, unit: String? = null): HistoryFile =
  viewJson.decodeFromJsonElement(ask("readHistoryFile", file(text, unit)) as JsonElement)

/** Adds what readHistoryFile showed; [fingerprint] is its answer's. */
suspend fun SharedEngine.importHistoryFile(text: String, unit: String?, fingerprint: String): HistoryFile =
  viewJson.decodeFromJsonElement(ask("importHistoryFile", file(text, unit, fingerprint)) as JsonElement)

/** Every imported workout, newest first. */
suspend fun SharedEngine.importedWorkouts(): List<ImportedWorkout> =
  viewJson.decodeFromJsonElement<ImportedList>(ask("importedWorkouts") as JsonElement).workouts

/** Saves the note on a finished workout of the engine's; empty takes it off. False when it wasn't saved. */
suspend fun SharedEngine.saveWorkoutNote(workoutId: String, text: String): Boolean =
  (ask("saveWorkoutNote", buildJsonObject { put("workoutId", workoutId); put("text", text) })["status"] as? JsonPrimitive)?.contentOrNull == "workout_note_ready"

/** The engine's id of the latest finished workout, or null without one. */
suspend fun SharedEngine.latestWorkoutId(): String? =
  (ask("recap")["workoutId"] as? JsonPrimitive)?.takeUnless { it is JsonNull }?.contentOrNull

// Pursuit Iron — a lift's own notes and how long each shows (shared-host
// liftNotes, saveLiftNote, deleteLiftNote; rewrite-engine/lift-notes-view.mjs).
package iron.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

internal val viewJson = Json { ignoreUnknownKeys = true; coerceInputValues = true; explicitNulls = false }

/** lasts is the id of one of the choices. showing: it is on screen now; label says how long it is. */
@Serializable
data class OwnNote(val id: String, val text: String, val lasts: String, val showing: Boolean = false, val label: String = "")

@Serializable
data class NoteChoice(val id: String, val label: String, val hint: String)

/** injuryNote is set while no injury is open, for a note that waits for one. */
@Serializable
data class LiftNotes(val exerciseId: String, val notes: List<OwnNote> = emptyList(), val choices: List<NoteChoice> = emptyList(), val injuryNote: String? = null)

private suspend fun SharedEngine.notes(method: String, arg: JsonObject): LiftNotes {
  val answer = call(method, arg)
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  val r = answer.result as? JsonObject ?: JsonObject(emptyMap())
  fun text(key: String) = r[key]?.jsonPrimitive?.contentOrNull
  if (text("status") != "lift_notes_ready") throw SharedEngineException(text("reason") ?: "NOTES_UNAVAILABLE", null)
  return viewJson.decodeFromJsonElement<LiftNotes>(r as JsonElement)
}

suspend fun SharedEngine.liftNotes(exerciseId: String): LiftNotes = notes("liftNotes", buildJsonObject { put("exerciseId", exerciseId) })

/**
 * A new note, or [noteId] changed. The list as it now stands; throws with the engine's reason when it isn't saved.
 * [during]: a workout is under way, which the engine may not know of before its first logged set.
 */
suspend fun SharedEngine.saveLiftNote(exerciseId: String, noteId: String?, text: String, lasts: String, during: Boolean = false): LiftNotes =
  notes("saveLiftNote", buildJsonObject { put("exerciseId", exerciseId); if (noteId != null) put("noteId", noteId); put("text", text); put("lasts", lasts); put("during", during) })

suspend fun SharedEngine.deleteLiftNote(exerciseId: String, noteId: String): LiftNotes =
  notes("deleteLiftNote", buildJsonObject { put("exerciseId", exerciseId); put("noteId", noteId) })

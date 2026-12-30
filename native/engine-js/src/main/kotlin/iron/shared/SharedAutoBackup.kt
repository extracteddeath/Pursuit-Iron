// Pursuit Iron — automatic backups: when a copy is due, which copies stay and
// how the list reads (rewrite-engine/auto-backup-plan.mjs). The app keeps the
// files (data/AutoBackups.kt); the web keeps its own the same way.
package iron.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

/** [kind]: "day", the last state of that day, or "restore", what was here just before a restore. */
@Serializable
data class BackupCopy(val id: String, val kind: String, val day: String, val at: Long, val workouts: Int, val programs: Int)

@Serializable
data class BackupRow(val id: String, val kind: String, val title: String, val detail: String)

/** [keep]: the ids that stay; [due]: today's copy should be written now. */
@Serializable
data class BackupPlan(
  val rows: List<BackupRow> = emptyList(), val keep: List<String> = emptyList(), val latest: String = "", val file: String = "", val note: String = "",
  val due: Boolean = false,
)

/** [times]: each copy's time of day as the phone writes it. [at] with [workouts] and [programs]: the state a new copy would hold. */
suspend fun SharedEngine.autoBackupPlan(
  copies: List<BackupCopy>, today: String, lastFile: String? = null, times: Map<String, String> = emptyMap(), at: Long? = null, workouts: Int = 0, programs: Int = 0,
): BackupPlan {
  val answer = call("autoBackupPlan", buildJsonObject {
    put("copies", viewJson.encodeToJsonElement(copies)); put("today", today)
    if (lastFile != null) put("lastFile", lastFile)
    putJsonObject("times") { times.forEach { (k, v) -> put(k, v) } }
    if (at != null) { put("at", at); put("workouts", workouts); put("programs", programs) }
  })
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return viewJson.decodeFromJsonElement(answer.result as JsonObject)
}

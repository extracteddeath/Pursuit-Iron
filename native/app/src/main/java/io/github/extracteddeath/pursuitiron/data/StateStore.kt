// Pursuit Iron — data/StateStore.kt
//
// Saves the app state on the device and reads it back at launch.
//
// One JSON file in the app's private files directory, written through
// AtomicFile, so a crash or power loss mid-write leaves the previous save
// intact instead of a half-written file. Unknown keys are ignored and missing
// keys take their defaults, so a newer build reads an older save and the other
// way round. A file that cannot be read is moved aside (never deleted) and the
// app starts fresh, so a bad save can still be recovered by hand.
//
// What is saved is PursuitUiState minus the parts that only make sense while
// the screen is open (sheets, snackbars, running timers). See restore().

package io.github.extracteddeath.pursuitiron.data

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import io.github.extracteddeath.pursuitiron.model.LegacyLifts
import android.content.Context
import android.util.Log
import androidx.core.util.AtomicFile
import io.github.extracteddeath.pursuitiron.model.ActiveOverlay
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.io.File

@Serializable
data class SavedState(
    val schema: Int = SCHEMA,
    /** Wall-clock time of the save, used to account for a workout clock that kept running while the app was closed. */
    val savedAtMillis: Long,
    val state: PursuitUiState,
    /** In a backup file only: the shared engine's saved workspace, which holds the program itself, its edits and its workouts. */
    val engineWorkspace: String? = null,
) {
    companion object { const val SCHEMA = 2 }
}

/** JSON settings for the save file. Shared with the round-trip test. */
internal val stateJson = Json {
    ignoreUnknownKeys = true
    encodeDefaults = true
    explicitNulls = false
    coerceInputValues = true
    allowSpecialFloatingPointValues = true
}

class BackupException(message: String) : Exception(message)

class StateStore(context: Context) {
    private val file = AtomicFile(File(context.filesDir, FILE_NAME))
    private val json = stateJson

    fun load(nowMillis: Long = System.currentTimeMillis()): PursuitUiState? {
        if (!file.baseFile.exists()) return null
        return try {
            val saved = decode(file.readFully().decodeToString())
            restore(saved, nowMillis)
        } catch (e: Exception) {
            Log.e(TAG, "Saved state unreadable; moved aside and starting fresh", e)
            val aside = File(file.baseFile.parentFile, "$FILE_NAME.unreadable-$nowMillis")
            file.baseFile.renameTo(aside)
            null
        }
    }

    /** False when it couldn't be written, as on a full phone; the save before it stays. */
    fun save(state: PursuitUiState, nowMillis: Long = System.currentTimeMillis()): Boolean {
        var out: java.io.FileOutputStream? = null
        return try {
            val bytes = encode(state, nowMillis)
            out = file.startWrite()
            out.write(bytes)
            file.finishWrite(out)
            true
        } catch (e: Exception) {
            out?.let(file::failWrite)
            Log.e(TAG, "Saving state failed; previous save kept", e)
            false
        }
    }

    companion object {
        private const val TAG = "StateStore"
        private const val FILE_NAME = "pursuit-state.json"

        private fun decode(text: String): SavedState {
            val root = stateJson.parseToJsonElement(text)
            val schema = ((root as? JsonObject)?.get("schema") as? JsonPrimitive)?.intOrNull ?: 1
            return stateJson.decodeFromJsonElement(SavedState.serializer(), if (schema < 2) withSharedLibrary(root) else root)
        }

        /** Saves from before schema 2 name lifts by the first library's ids; they become the engine's. */
        private fun withSharedLibrary(e: JsonElement, key: String = ""): JsonElement {
            fun id(x: JsonElement) = if (x is JsonPrimitive && x.isString) LegacyLifts.ids[x.content]?.let { JsonPrimitive(it) } ?: x else x
            return when (e) {
                is JsonArray -> JsonArray(if (key in LIFT_LISTS) e.map(::id) else e.map { withSharedLibrary(it, if (key == "workoutExercises") "lift" else "") })
                is JsonObject -> JsonObject(e.entries.associate { (k, v) ->
                    val to = if (key in LIFT_MAPS) LegacyLifts.ids[k] ?: k else k
                    to to if (k == "catalogId" || k == "exerciseId" || (k == "id" && key == "lift")) id(v) else withSharedLibrary(v, k)
                })
                else -> e
            }
        }
        private val LIFT_LISTS = setOf("favoriteExerciseIds", "bannedExerciseIds")
        private val LIFT_MAPS = setOf("pinnedSetupNotes", "recordProfiles")

        /** The save file format. A backup file is this with the engine's workspace beside it. */
        fun encode(state: PursuitUiState, nowMillis: Long, engineWorkspace: String? = null): ByteArray =
            stateJson.encodeToString(SavedState.serializer(), SavedState(savedAtMillis = nowMillis, state = state, engineWorkspace = engineWorkspace)).encodeToByteArray()

        /**
         * Reads a backup. Throws [BackupException] with a message for the lifter
         * when the file isn't a backup or was written by a newer app version.
         */
        fun decodeBackup(bytes: ByteArray, nowMillis: Long): PursuitUiState = readBackup(bytes, nowMillis).state

        /** The same, with the engine's workspace; files from before Dec 26 2026 have none. */
        fun readBackup(bytes: ByteArray, nowMillis: Long): SavedState {
            val saved = try {
                decode(bytes.decodeToString())
            } catch (e: Exception) {
                throw BackupException("That file isn't a Pursuit Iron backup")
            }
            if (saved.schema > SavedState.SCHEMA) throw BackupException("That backup is from a newer version of the app")
            // A backup never reopens a workout or a screen; it lands on Today.
            return saved.copy(state = restore(saved, nowMillis).copy(activeOverlay = ActiveOverlay.None, activeTab = io.github.extracteddeath.pursuitiron.model.AppTab.Today))
        }

        /** Earlier versions started everyone on a sample program and a half-logged sample workout. */
        private fun withoutSamples(s: PursuitUiState): PursuitUiState {
            val sampleWorkout = s.workoutExercises.any { ex -> ex.sets.any { it.id == "sq1" } }
            val cleaned = if (!sampleWorkout) s else s.copy(
                workoutExercises = emptyList(), workoutClockSeconds = 0,
                activeOverlay = if (s.activeOverlay == ActiveOverlay.WorkoutLogger) ActiveOverlay.None else s.activeOverlay,
            )
            val own = cleaned.savedPrograms.filterNot { it.id == "pursuit_default" }
            if (own.size == cleaned.savedPrograms.size) return cleaned
            if (cleaned.activeProgramId != "pursuit_default") return cleaned.copy(savedPrograms = own)
            val next = own.firstOrNull()
            return cleaned.copy(
                savedPrograms = own, activeProgramId = next?.id.orEmpty(), planDays = next?.planDays.orEmpty(),
                programDayDrafts = next?.dayDrafts.orEmpty(), selectedWeek = next?.currentWeek ?: 1,
            )
        }

        /**
         * Drops screen-only state. A workout in progress reopens in the logger, and
         * its clock adds the time the app was closed unless it was paused. Rest
         * timers do not resume, because their countdown can't be trusted across a
         * process death; the logged sets themselves are all kept.
         */
        fun restore(saved: SavedState, nowMillis: Long): PursuitUiState {
            val s = withoutSamples(saved.state)
            val inWorkout = s.activeOverlay == ActiveOverlay.WorkoutLogger
            val away = ((nowMillis - saved.savedAtMillis) / 1000L).coerceIn(0L, 6L * 3600L).toInt()
            return s.copy(
                // Older saves kept a sample or stale week here.
                weekStrip = emptyList(),
                isRestDayPreview = false,
                gyms = s.gyms.map(io.github.extracteddeath.pursuitiron.model.GymGear::complete),
                activeOverlay = if (inWorkout) ActiveOverlay.WorkoutLogger else ActiveOverlay.None,
                workoutClockSeconds = if (inWorkout && !s.isWorkoutPaused) s.workoutClockSeconds + away else s.workoutClockSeconds,
                isRestRunning = false,
                isRestPauseTimerRunning = false,
                restPauseSecondsRemaining = 0,
                activeRestPauseSetId = null,
                showResetTimerDialog = false,
                showAddSetSheet = false,
                showProgressionRulesSheet = false,
                showCalculatorsSheetForSetId = null,
                showLevelSheet = false,
                showPinnedSetupSheet = false,
                showSetTypeSheetForId = null,
                showLineupSheet = false,
                showHurtSheet = false,
                showFinishEarlySheet = false,
                showProgramSwitcherSheet = false,
                showExerciseSheet = false,
                showAddInjurySheet = false,
                showBodyweightSheet = false,
                progressionPickerExerciseId = null,
                swapperState = null,
                prCelebrationEvent = null,
                snackbarNotice = null,
                workoutExercises = s.workoutExercises.map { ex ->
                    val amp = ex.amplifier
                    if (amp == null) ex else ex.copy(amplifier = amp.copy(interStageSecondsRemaining = 0))
                },
                // Rebuilt, so records saved before they came from logged workouts are dropped.
            ).withRecords()
        }
    }
}

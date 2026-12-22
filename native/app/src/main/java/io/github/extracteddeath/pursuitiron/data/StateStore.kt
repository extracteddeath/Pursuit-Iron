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
) {
    companion object { const val SCHEMA = 1 }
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
            val saved = json.decodeFromString(SavedState.serializer(), file.readFully().decodeToString())
            restore(saved, nowMillis)
        } catch (e: Exception) {
            Log.e(TAG, "Saved state unreadable; moved aside and starting fresh", e)
            val aside = File(file.baseFile.parentFile, "$FILE_NAME.unreadable-$nowMillis")
            file.baseFile.renameTo(aside)
            null
        }
    }

    fun save(state: PursuitUiState, nowMillis: Long = System.currentTimeMillis()) {
        val bytes = encode(state, nowMillis)
        val out = file.startWrite()
        try {
            out.write(bytes)
            file.finishWrite(out)
        } catch (e: Exception) {
            file.failWrite(out)
            Log.e(TAG, "Saving state failed; previous save kept", e)
        }
    }

    companion object {
        private const val TAG = "StateStore"
        private const val FILE_NAME = "pursuit-state.json"

        /** The save file format. A backup file is exactly this. */
        fun encode(state: PursuitUiState, nowMillis: Long): ByteArray =
            stateJson.encodeToString(SavedState.serializer(), SavedState(savedAtMillis = nowMillis, state = state)).encodeToByteArray()

        /**
         * Reads a backup. Throws [BackupException] with a message for the lifter
         * when the file isn't a backup or was written by a newer app version.
         */
        fun decodeBackup(bytes: ByteArray, nowMillis: Long): PursuitUiState {
            val saved = try {
                stateJson.decodeFromString(SavedState.serializer(), bytes.decodeToString())
            } catch (e: Exception) {
                throw BackupException("That file isn't a Pursuit Iron backup")
            }
            if (saved.schema > SavedState.SCHEMA) throw BackupException("That backup is from a newer version of the app")
            // A backup never reopens a workout or a screen; it lands on Today.
            return restore(saved, nowMillis).copy(activeOverlay = ActiveOverlay.None, activeTab = io.github.extracteddeath.pursuitiron.model.AppTab.Today)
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

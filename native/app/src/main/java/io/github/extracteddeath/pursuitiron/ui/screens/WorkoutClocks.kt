// Pursuit Iron — ui/screens/WorkoutClocks.kt
//
// The workout clock and the rest countdown change every second. Kept in the
// state the screens draw from, they redrew the whole app each time, which shows
// as a stutter while scrolling. The screens get the state without them, and only
// the numbers themselves read these.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState

data class WorkoutClocks(val workoutSeconds: Int = 0, val restSeconds: Int = 0)

val LocalWorkoutClocks = staticCompositionLocalOf<State<WorkoutClocks>> { mutableStateOf(WorkoutClocks()) }

fun PursuitUiState.clocks() = WorkoutClocks(workoutClockSeconds, restSecondsRemaining)

/** The state with its ticking seconds at zero: equal from one second to the next. */
fun PursuitUiState.withoutClocks() = copy(workoutClockSeconds = 0, restSecondsRemaining = 0, restPauseSecondsRemaining = 0)

/** What the screens draw from, and the clocks beside it. */
@Composable
fun rememberScreenState(state: State<PursuitUiState>): Pair<State<PursuitUiState>, State<WorkoutClocks>> =
    remember(state) { derivedStateOf { state.value.withoutClocks() } to derivedStateOf { state.value.clocks() } }

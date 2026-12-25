// Pursuit Iron — engine/EngineHand.kt
//
// What the engine says about the program being written by hand. The draft itself
// is saved with the app (PursuitUiState.handDraft).
package io.github.extracteddeath.pursuitiron.engine

import iron.shared.HandLiftInfo
import iron.shared.HandReview

data class HandState(
    val review: HandReview = HandReview(),
    /** Each lift's rep limits and ways to progress, by exercise id. */
    val lifts: Map<String, HandLiftInfo> = emptyMap(),
    /** Save was pressed: what is missing is shown from then on. */
    val tried: Boolean = false,
    val busy: Boolean = false,
    val failed: List<String> = emptyList(),
    /** An unfinished draft was reopened. */
    val resumed: Boolean = false,
) {
    /** What to show above the draft. */
    val shown: List<String> get() = if (tried) review.problems.map { it.text } + failed else failed
}

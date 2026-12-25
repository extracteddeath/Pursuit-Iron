// Pursuit Iron — model/ShortSession.kt
//
// A shorter version of the engine's workout, as the engine's own session
// lengths give it (EngineTargets.shorter). The phone trims nothing by rules of its own.

package io.github.extracteddeath.pursuitiron.model

import kotlin.math.ceil

object ShortSession {
    enum class ShortSessionReason(val label: String) {
        Protected("Protected"),
        Focused("Focused"),
        Ordinary("Trimmed"),
    }

    data class ShortSessionSelection(
        val exerciseId: String,
        val exerciseName: String,
        val plannedSets: Int,
        val selectedSets: Int,
        val reason: ShortSessionReason,
    ) {
        val omittedSets: Int get() = (plannedSets - selectedSets).coerceAtLeast(0)
    }

    data class ShortSessionPlan(
        val maximumMinutes: Int,
        val originalSeconds: Int,
        val estimatedSeconds: Int,
        val omittedSets: Int,
        val protectedCount: Int,
        val selections: List<ShortSessionSelection>,
        val exceedsBudgetWithProtectedOnly: Boolean,
        val mayAutoApply: Boolean = false,
    ) {
        val originalMinutes: Int get() = ceil(originalSeconds / 60.0).toInt()
        val estimatedMinutes: Int get() = ceil(estimatedSeconds / 60.0).toInt()
    }
}

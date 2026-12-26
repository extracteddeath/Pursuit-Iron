// Pursuit Iron — ui/LocalEffortScale.kt

package io.github.extracteddeath.pursuitiron.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import io.github.extracteddeath.pursuitiron.model.EffortScale
import io.github.extracteddeath.pursuitiron.ui.components.SegmentedPillBar

/** How the lifter reads effort, RIR or RPE; MainActivity provides it from the saved setting. */
val LocalEffortScale = staticCompositionLocalOf { EffortScale.Rir }

/** RIR or RPE, in Settings and in a workout's lineup. */
@Composable
internal fun EffortScaleBar(tag: String, onSelect: (EffortScale) -> Unit) = SegmentedPillBar(
    options = EffortScale.entries.map { it.label },
    selectedIndex = LocalEffortScale.current.ordinal,
    onSelect = { onSelect(EffortScale.entries[it]) },
    testTagPrefix = tag,
)

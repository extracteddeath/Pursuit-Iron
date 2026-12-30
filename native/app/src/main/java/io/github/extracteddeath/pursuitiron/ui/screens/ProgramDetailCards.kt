// Pursuit Iron — ui/screens/ProgramDetailCards.kt
//
// Cards that Program details (EngineProgramDetailsSheet) draws from the engine's weeks.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Insights
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.BlockMuscleMatrixRow
import io.github.extracteddeath.pursuitiron.model.BlockWeekWavePoint
import io.github.extracteddeath.pursuitiron.model.MuscleWeeklyVolume
import io.github.extracteddeath.pursuitiron.model.ProgramDayDraft
import io.github.extracteddeath.pursuitiron.model.ProgramVolumeEngine
import io.github.extracteddeath.pursuitiron.model.SubHeadVolume
import io.github.extracteddeath.pursuitiron.model.TrainingProgram
import io.github.extracteddeath.pursuitiron.model.VolumeZone
import io.github.extracteddeath.pursuitiron.model.formatCredits
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.ui.components.chosen
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitMotion
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatSmall
import io.github.extracteddeath.pursuitiron.ui.theme.amberText
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics

@Composable
internal fun VolumeLoadWaveCard(
    wavePoints: List<BlockWeekWavePoint>,
    selectedWeek: Int,
    onSelectWeek: (Int) -> Unit,
) {
    val extended = LocalPursuitColors.current
    val maxSets = (wavePoints.maxOfOrNull { it.totalSets } ?: 1).coerceAtLeast(1)
    val minSets = wavePoints.minOfOrNull { it.totalSets } ?: 0
    val selected = wavePoints.find { it.week == selectedWeek } ?: wavePoints.firstOrNull()

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth().testTag("details_volume_wave_card"),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text(
                        text = "Volume load wave",
                        style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading(),
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        text = "$minSets–$maxSets total weekly sets across block",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                selected?.let { pt ->
                    ExpressiveChipBadge(
                        text = if (pt.isDeload) "W${pt.week} · ${pt.totalSets} (Deload)" else "W${pt.week} · ${pt.totalSets} sets",
                        containerColor = if (pt.isDeload) extended.amberContainer else MaterialTheme.colorScheme.primaryContainer,
                        contentColor = if (pt.isDeload) extended.onAmberContainer else MaterialTheme.colorScheme.onPrimaryContainer,
                    )
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(112.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.Bottom,
            ) {
                wavePoints.forEach { pt ->
                    val isSelected = pt.week == selectedWeek
                    val frac = (pt.totalSets.toFloat() / maxSets.toFloat()).coerceIn(0.12f, 1f)
                    val barColor = when {
                        pt.isDeload -> if (isSelected) extended.amberAccent else extended.amberAccent.copy(alpha = 0.55f)
                        isSelected -> MaterialTheme.colorScheme.primary
                        else -> MaterialTheme.colorScheme.primary.copy(alpha = 0.42f)
                    }
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(10.dp))
                            .clickable(role = Role.Button) { onSelectWeek(pt.week) }.chosen(isSelected)
                            .padding(vertical = 2.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Bottom,
                    ) {
                        Text(
                            text = "${pt.totalSets}",
                            style = MonoStatSmall,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                            color = if (isSelected) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Spacer(Modifier.height(4.dp))
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(0.76f)
                                .height((64f * frac).dp)
                                .clip(RoundedCornerShape(topStart = 8.dp, topEnd = 8.dp, bottomStart = 3.dp, bottomEnd = 3.dp))
                                .background(barColor),
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = if (pt.isDeload) "DL" else "W${pt.week}",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                            color = if (pt.isDeload) extended.amberText else MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

@Composable
internal fun BlockMatrixGridRow(
    row: BlockMuscleMatrixRow,
    hasDeload: Boolean,
    selectedWeek: Int,
) {
    val extended = LocalPursuitColors.current
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = row.muscle,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.width(86.dp),
        )
        Row(
            modifier = Modifier.weight(1f),
            horizontalArrangement = Arrangement.spacedBy(3.dp),
        ) {
            row.weekSets.forEachIndexed { idx, value ->
                val isDeload = hasDeload && idx == row.weekSets.lastIndex
                val isSelected = (idx + 1) == selectedWeek
                val (bg, fg) = when {
                    isDeload -> MaterialTheme.colorScheme.surfaceContainerHigh to MaterialTheme.colorScheme.onSurfaceVariant
                    // Trained by nothing that week and owed nothing.
                    row.belowMinimum != null && value == 0f && !row.belowMinimum[idx] -> MaterialTheme.colorScheme.surfaceContainerHigh to MaterialTheme.colorScheme.onSurfaceVariant
                    row.belowMinimum != null -> if (row.belowMinimum[idx]) extended.amberContainer to extended.onAmberContainer else extended.successContainer to extended.onSuccessContainer
                    value < row.mev -> extended.amberContainer to extended.onAmberContainer
                    value > row.mrv -> extended.dangerContainer to extended.onDangerContainer
                    else -> extended.successContainer to extended.onSuccessContainer
                }
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(6.dp))
                        .background(bg)
                        .then(
                            if (isSelected) Modifier.padding(1.dp) else Modifier,
                        )
                        .padding(vertical = 5.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = formatCredits(value),
                        style = MonoStatSmall,
                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                        color = fg,
                    )
                }
            }
        }
    }
}

@Composable
internal fun ExpandableAnalyticsCard(
    title: String,
    subtitle: String,
    expanded: Boolean,
    onToggle: () -> Unit,
    testTag: String,
    content: @Composable () -> Unit,
) {
    val motion = LocalPursuitMotion.current
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth().testTag(testTag),
    ) {
        Column {
            Surface(
                onClick = onToggle,
                color = Color.Transparent,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = title,
                            style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading(),
                            fontWeight = FontWeight.Bold,
                        )
                        Text(
                            text = subtitle,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Icon(
                        imageVector = if (expanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                        contentDescription = if (expanded) "Collapse $title" else "Expand $title",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            AnimatedVisibility(
                visible = expanded,
                enter = expandVertically(motion.defaultSpatial()) + fadeIn(motion.effects()),
                exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects()),
            ) {
                Box(modifier = Modifier.padding(start = 16.dp, end = 16.dp, bottom = 16.dp)) {
                    content()
                }
            }
        }
    }
}


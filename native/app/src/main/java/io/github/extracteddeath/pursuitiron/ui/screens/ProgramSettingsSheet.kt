// Pursuit Iron — ui/screens/ProgramSettingsSheet.kt
//
// Program settings sheet: goal, volume style, schedule and the banned-exercise
// list with unban.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.RadioButtonChecked
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.BarbellLimit
import io.github.extracteddeath.pursuitiron.model.CyclePhase
import io.github.extracteddeath.pursuitiron.model.ExerciseCatalog
import io.github.extracteddeath.pursuitiron.model.TrainingGoal
import io.github.extracteddeath.pursuitiron.model.TrainingProgram
import io.github.extracteddeath.pursuitiron.model.TrainingVolume
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.SegmentedPillBar
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitMotion
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatSmall
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics

private val threeWayGoals = listOf(
    TrainingGoal.Strength to "Strength",
    TrainingGoal.Powerbuilding to "Both",
    TrainingGoal.Hypertrophy to "Hypertrophy",
)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun ProgramSettingsSheet(
    program: TrainingProgram,
    bannedExerciseIds: Set<String>,
    onUnbanExercise: (String) -> Unit,
    onClearAllBans: () -> Unit,
    onApply: (
        goal: TrainingGoal,
        updatedPhases: List<CyclePhase>,
        blockWeeks: Int,
        autoSetRepTargets: Boolean,
        volumeStyle: TrainingVolume,
        barbellLimit: BarbellLimit,
        allowSupersets: Boolean,
        deloadAtEnd: Boolean,
    ) -> Unit,
    onDismiss: () -> Unit,
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val extended = LocalPursuitColors.current
    val motion = LocalPursuitMotion.current
    val haptics = rememberPursuitHaptics()

    val isMultiBlockCycle = program.phases.size > 1
    var goal by remember(program.id) { mutableStateOf(program.goal) }
    var phases by remember(program.id) { mutableStateOf(program.phases) }
    var blockWeeks by remember(program.id) { mutableIntStateOf(program.constraints.blockWeeks.coerceIn(4, 8)) }
    var autoTargets by remember(program.id) { mutableStateOf(program.constraints.autoSetRepTargets) }
    var volumeStyle by remember(program.id) { mutableStateOf(program.constraints.volumeStyle) }
    var barbellLimit by remember(program.id) { mutableStateOf(program.constraints.barbellLimit) }
    var allowSupersets by remember(program.id) { mutableStateOf(program.constraints.allowSupersets) }
    var deloadAtEnd by remember(program.id) { mutableStateOf(program.constraints.deloadAtEndOfBlock) }
    var bansExpanded by remember { mutableStateOf(bannedExerciseIds.isNotEmpty()) }

    val hasChanges = goal != program.goal ||
        phases != program.phases ||
        blockWeeks != program.constraints.blockWeeks ||
        autoTargets != program.constraints.autoSetRepTargets ||
        volumeStyle != program.constraints.volumeStyle ||
        barbellLimit != program.constraints.barbellLimit ||
        allowSupersets != program.constraints.allowSupersets ||
        deloadAtEnd != program.constraints.deloadAtEndOfBlock

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        scrimColor = MaterialTheme.colorScheme.scrim.copy(alpha = 0.55f),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.92f),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp)
                    .padding(bottom = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f),
                ) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.primaryContainer,
                    ) {
                        Box(modifier = Modifier.size(40.dp), contentAlignment = Alignment.Center) {
                            Icon(
                                Icons.Filled.Tune,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                    }
                    Column {
                        Text(
                            text = "Program settings",
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.Bold,
                        )
                        Text(
                            text = "${program.name} · ${if (program.constraints.flexibleSchedule) "Flexible queue" else "${program.constraints.daysPerWeek}d/wk"}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                IconButton(
                    onClick = onDismiss,
                    modifier = Modifier.testTag("program_settings_close"),
                ) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))

            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 14.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                // 1. Goal & Block Length (Per-block goal selector for multi-block cycles!)
                item {
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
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
                                Text(
                                    text = if (isMultiBlockCycle) "Block goals & length" else "Training goal & block length",
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Bold,
                                )
                                if (isMultiBlockCycle) {
                                    ExpressiveChipBadge(
                                        text = "${phases.size} blocks · ${phases.sumOf { it.weeks }}w",
                                        containerColor = MaterialTheme.colorScheme.primaryContainer,
                                        contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                                    )
                                }
                            }

                            if (isMultiBlockCycle) {
                                Text(
                                    text = "Multi-block Training Cycle — customize the goal and duration for each block.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                phases.forEachIndexed { idx, phase ->
                                    val normalizedGoalIdx = when {
                                        phase.focusTag.contains("Strength", ignoreCase = true) ||
                                            phase.focusTag.contains("Peak", ignoreCase = true) ||
                                            phase.focusTag.contains("Intensity", ignoreCase = true) -> 0
                                        phase.focusTag.contains("Both", ignoreCase = true) ||
                                            phase.focusTag.contains("Power", ignoreCase = true) -> 1
                                        else -> 2
                                    }
                                    Surface(
                                        shape = RoundedCornerShape(14.dp),
                                        color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(12.dp),
                                            verticalArrangement = Arrangement.spacedBy(8.dp),
                                        ) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically,
                                            ) {
                                                Text(
                                                    text = "Block ${idx + 1} · ${phase.name}",
                                                    style = MaterialTheme.typography.titleSmall,
                                                    fontWeight = FontWeight.SemiBold,
                                                )
                                                Row(
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                                ) {
                                                    IconButton(
                                                        onClick = {
                                                            haptics.tick()
                                                            phases = phases.mapIndexed { i, p ->
                                                                if (i == idx) p.copy(weeks = (p.weeks - 1).coerceAtLeast(2)) else p
                                                            }
                                                        },
                                                        enabled = phase.weeks > 2,
                                                        modifier = Modifier.testTag("settings_phase_${idx}_minus"),
                                                    ) {
                                                        Icon(Icons.Filled.Remove, contentDescription = "Decrease block weeks", modifier = Modifier.size(16.dp))
                                                    }
                                                    Text(
                                                        text = "${phase.weeks}w",
                                                        style = MonoStatSmall,
                                                        fontWeight = FontWeight.Bold,
                                                        modifier = Modifier.widthIn(min = 26.dp),
                                                    )
                                                    IconButton(
                                                        onClick = {
                                                            haptics.tick()
                                                            phases = phases.mapIndexed { i, p ->
                                                                if (i == idx) p.copy(weeks = (p.weeks + 1).coerceAtMost(8)) else p
                                                            }
                                                        },
                                                        enabled = phase.weeks < 8,
                                                        modifier = Modifier.testTag("settings_phase_${idx}_plus"),
                                                    ) {
                                                        Icon(Icons.Filled.Add, contentDescription = "Increase block weeks", modifier = Modifier.size(16.dp))
                                                    }
                                                }
                                            }
                                            SegmentedPillBar(
                                                options = listOf("Strength", "Both", "Hypertrophy"),
                                                selectedIndex = normalizedGoalIdx,
                                                onSelect = { sel ->
                                                    haptics.tick()
                                                    val tag = when (sel) {
                                                        0 -> "Strength"
                                                        1 -> "Both"
                                                        else -> "Hypertrophy"
                                                    }
                                                    phases = phases.mapIndexed { i, p ->
                                                        if (i == idx) p.copy(focusTag = tag) else p
                                                    }
                                                    if (idx == 0) {
                                                        goal = threeWayGoals[sel].first
                                                    }
                                                },
                                                testTagPrefix = "settings_phase_${idx}_goal",
                                            )
                                        }
                                    }
                                }
                            } else {
                                val selectedGoalIdx = threeWayGoals.indexOfFirst { it.first == goal }
                                    .takeIf { it >= 0 } ?: 1
                                SegmentedPillBar(
                                    options = threeWayGoals.map { it.second },
                                    selectedIndex = selectedGoalIdx,
                                    onSelect = { idx ->
                                        haptics.tick()
                                        goal = threeWayGoals[idx].first
                                    },
                                    testTagPrefix = "settings_goal",
                                )
                                Text(
                                    text = goal.subtitle,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column {
                                        Text("Block length", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                                        Text("Total weeks before next block review", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        IconButton(
                                            onClick = {
                                                haptics.tick()
                                                blockWeeks = (blockWeeks - 1).coerceAtLeast(4)
                                            },
                                            enabled = blockWeeks > 4,
                                            modifier = Modifier.testTag("settings_block_weeks_minus"),
                                        ) {
                                            Icon(Icons.Filled.Remove, contentDescription = "Decrease block length")
                                        }
                                        Text(
                                            text = "${blockWeeks}w",
                                            style = MonoStatSmall,
                                            fontWeight = FontWeight.Bold,
                                            modifier = Modifier.widthIn(min = 32.dp),
                                        )
                                        IconButton(
                                            onClick = {
                                                haptics.tick()
                                                blockWeeks = (blockWeeks + 1).coerceAtMost(8)
                                            },
                                            enabled = blockWeeks < 8,
                                            modifier = Modifier.testTag("settings_block_weeks_plus"),
                                        ) {
                                            Icon(Icons.Filled.Add, contentDescription = "Increase block length")
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // 2. Set & rep targets (Auto vs Manual)
                item {
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text("Set & rep targets", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            RadioOptionCard(
                                title = "Auto targets",
                                subtitle = "Adapts rep ranges & volume to your training goal (${goal.defaultRepRange.first}–${goal.defaultRepRange.second} compounds)",
                                selected = autoTargets,
                                onClick = {
                                    haptics.tick()
                                    autoTargets = true
                                },
                                testTag = "settings_targets_auto",
                            )
                            RadioOptionCard(
                                title = "Manual targets",
                                subtitle = "Preserves your exact per-exercise sets, reps, and RIR overrides",
                                selected = !autoTargets,
                                onClick = {
                                    haptics.tick()
                                    autoTargets = false
                                },
                                testTag = "settings_targets_manual",
                            )
                        }
                    }
                }

                // 3. Training approach (Standard vs Minimalist)
                item {
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text("Training approach", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            TrainingVolume.entries.forEach { style ->
                                RadioOptionCard(
                                    title = when (style) {
                                        TrainingVolume.Standard -> "Standard volume"
                                        TrainingVolume.Minimalist -> "Minimalist · high intensity"
                                        TrainingVolume.High -> "High volume"
                                    },
                                    subtitle = style.subtitle,
                                    selected = volumeStyle == style,
                                    onClick = {
                                        haptics.tick()
                                        volumeStyle = style
                                    },
                                    testTag = "settings_volume_${style.name.lowercase()}",
                                )
                            }
                        }
                    }
                }

                // 4. Session structure: Barbell limit, Supersets, Deload
                item {
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Text("Session structure", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("Barbell movements per day", style = MaterialTheme.typography.labelLarge)
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    BarbellLimit.entries.forEach { limit ->
                                        val isSelected = barbellLimit == limit
                                        FilterChip(
                                            selected = isSelected,
                                            onClick = {
                                                haptics.tick()
                                                barbellLimit = limit
                                            },
                                            label = { Text(limit.shortLabel) },
                                            colors = FilterChipDefaults.filterChipColors(
                                                selectedContainerColor = MaterialTheme.colorScheme.primaryContainer,
                                                selectedLabelColor = MaterialTheme.colorScheme.onPrimaryContainer,
                                            ),
                                            modifier = Modifier.testTag("settings_barbell_${limit.name.lowercase()}"),
                                        )
                                    }
                                }
                            }
                            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                                    Text("Allow supersets", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                                    Text("Pairs accessory lifts to save session time", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                Switch(
                                    checked = allowSupersets,
                                    onCheckedChange = {
                                        haptics.tick()
                                        allowSupersets = it
                                    },
                                    modifier = Modifier.testTag("settings_supersets_switch"),
                                )
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                                    Text("Deload final week", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                                    Text("Lighter sets (−40%) & higher RIR to shed fatigue", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                Switch(
                                    checked = deloadAtEnd,
                                    onCheckedChange = {
                                        haptics.tick()
                                        deloadAtEnd = it
                                    },
                                    modifier = Modifier.testTag("settings_deload_switch"),
                                )
                            }
                        }
                    }
                }

                // 5. Global Banned Exercises Manager
                item {
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(
                            1.dp,
                            if (bannedExerciseIds.isNotEmpty()) extended.dangerAccent.copy(alpha = 0.55f) else MaterialTheme.colorScheme.outlineVariant,
                        ),
                        modifier = Modifier.fillMaxWidth().testTag("settings_banned_card"),
                    ) {
                        Column {
                            Surface(
                                onClick = {
                                    haptics.tick()
                                    bansExpanded = !bansExpanded
                                },
                                color = Color.Transparent,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(16.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    ) {
                                        Icon(
                                            Icons.Filled.Block,
                                            contentDescription = null,
                                            tint = if (bannedExerciseIds.isNotEmpty()) extended.dangerAccent else MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.size(20.dp),
                                        )
                                        Column {
                                            Text("Global banned exercises", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                                            Text(
                                                text = if (bannedExerciseIds.isEmpty()) "None banned · applies across programs & Coach"
                                                else "${bannedExerciseIds.size} excluded across all programs & Coach",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
                                        }
                                    }
                                    Icon(
                                        if (bansExpanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                            AnimatedVisibility(
                                visible = bansExpanded,
                                enter = expandVertically(motion.fastSpatial()) + fadeIn(motion.effects()),
                                exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects()),
                            ) {
                                Column(
                                    modifier = Modifier.padding(start = 16.dp, end = 16.dp, bottom = 16.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    if (bannedExerciseIds.isEmpty()) {
                                        Text(
                                            text = "Ban any lift from its ⋯ menu in Program Editor to exclude it globally.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    } else {
                                        bannedExerciseIds.sorted().forEach { key ->
                                            val display = ExerciseCatalog.findByIdOrName(key, key)?.name ?: key
                                            Surface(
                                                shape = RoundedCornerShape(12.dp),
                                                color = extended.dangerContainer,
                                                modifier = Modifier.fillMaxWidth(),
                                            ) {
                                                Row(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .padding(start = 14.dp, end = 6.dp, top = 4.dp, bottom = 4.dp),
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                ) {
                                                    Text(
                                                        text = display,
                                                        style = MaterialTheme.typography.bodyMedium,
                                                        fontWeight = FontWeight.Medium,
                                                        color = extended.onDangerContainer,
                                                        modifier = Modifier.weight(1f),
                                                    )
                                                    TextButton(
                                                        onClick = {
                                                            haptics.tick()
                                                            onUnbanExercise(key)
                                                        },
                                                        modifier = Modifier.testTag("settings_unban_$key"),
                                                    ) {
                                                        Text("Unban", color = extended.onDangerContainer, fontWeight = FontWeight.Bold)
                                                    }
                                                }
                                            }
                                        }
                                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                                            TextButton(
                                                onClick = {
                                                    haptics.tick()
                                                    onClearAllBans()
                                                },
                                                modifier = Modifier.testTag("settings_clear_bans"),
                                            ) {
                                                Text("Clear all bans")
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Sticky footer
            Surface(
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    OutlinedButton(
                        onClick = onDismiss,
                        shape = RoundedCornerShape(50),
                        modifier = Modifier
                            .height(50.dp)
                            .testTag("settings_cancel_button"),
                    ) {
                        Text("Cancel")
                    }
                    Button(
                        onClick = {
                            haptics.confirm()
                            onApply(
                                goal,
                                phases,
                                blockWeeks,
                                autoTargets,
                                volumeStyle,
                                barbellLimit,
                                allowSupersets,
                                deloadAtEnd,
                            )
                            onDismiss()
                        },
                        enabled = hasChanges,
                        shape = RoundedCornerShape(50),
                        modifier = Modifier
                            .weight(1f)
                            .height(50.dp)
                            .testTag("settings_save_rebuild_button"),
                    ) {
                        Text(
                            text = if (hasChanges) "Save & rebuild" else "No changes",
                            style = MaterialTheme.typography.labelLarge,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun RadioOptionCard(
    title: String,
    subtitle: String,
    selected: Boolean,
    onClick: () -> Unit,
    testTag: String,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerHigh,
        border = BorderStroke(
            width = if (selected) 1.5.dp else 1.dp,
            color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f),
        ),
        modifier = Modifier.fillMaxWidth().testTag(testTag),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Icon(
                imageVector = if (selected) Icons.Filled.RadioButtonChecked else Icons.Filled.RadioButtonUnchecked,
                contentDescription = null,
                tint = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(20.dp),
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = if (selected) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface,
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = if (selected) MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f) else MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

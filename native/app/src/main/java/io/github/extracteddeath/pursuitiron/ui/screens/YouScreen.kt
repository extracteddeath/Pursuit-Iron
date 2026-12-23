// Pursuit Iron — ui/screens/YouScreen.kt
//
// You tab: profile summary and entry points to settings, gyms, tools, strength
// standards, injury journal and bodyweight.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.material.icons.filled.History

import io.github.extracteddeath.pursuitiron.model.PrRecordEngine

import io.github.extracteddeath.pursuitiron.model.WorkoutHistory

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.FitnessCenter
import androidx.compose.material.icons.filled.Healing
import androidx.compose.material.icons.filled.MonitorWeight
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.ui.components.ActionListRow
import io.github.extracteddeath.pursuitiron.ui.components.CircularScoreRing
import io.github.extracteddeath.pursuitiron.ui.components.CookieBadge
import io.github.extracteddeath.pursuitiron.ui.components.WavyExpressiveProgressBar
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatMedium
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.engine.missingText
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import iron.shared.StrengthView

@Composable
fun YouScreen(
    uiState: PursuitUiState,
    strength: StrengthView?,
    onOpenSettings: () -> Unit,
    onOpenGyms: () -> Unit,
    onOpenTools: () -> Unit,
    onOpenStrengthStandards: () -> Unit,
    onOpenInjuryJournal: () -> Unit,
    onLogBodyweight: () -> Unit,
    onOpenHistory: () -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val activeInjuriesCount = uiState.injuries.count { it.isActive }
    val stats = remember(uiState.workoutHistory) { WorkoutHistory.stats(uiState.workoutHistory) }
    val nextMilestone = remember(stats.workouts) { workoutMilestones.firstOrNull { it > stats.workouts } ?: ((stats.workouts / 250) + 1) * 250 }
    // Heaviest estimated 1RM from logged working sets, with the lift's name.
    val bestLift = remember(uiState.workoutHistory) {
        uiState.workoutHistory.flatMap { w -> w.exercises }
            .flatMap { ex -> ex.sets.filter { it.isWorking }.map { ex.name to PrRecordEngine.estimateE1rm(it.load, it.reps) } }
            .maxByOrNull { it.second }
    }

    Box(
        modifier = modifier.fillMaxSize(),
        contentAlignment = Alignment.TopCenter,
    ) {
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .widthIn(max = 720.dp),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 112.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "You",
                        style = MaterialTheme.typography.displayLarge,
                        color = MaterialTheme.colorScheme.onBackground,
                    )
                    IconButton(
                        onClick = onOpenSettings,
                        modifier = Modifier.testTag("you_settings_icon_button"),
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Settings,
                            contentDescription = stringResource(R.string.cd_settings),
                        )
                    }
                }
            }

            // Editorial Athlete Profile Hero Card
            item {
                val displayName = uiState.userProfile.displayName.ifBlank { "Athlete" }
                val initial = displayName.firstOrNull()?.uppercaseChar()?.toString() ?: "A"
                Surface(
                    shape = MaterialTheme.shapes.extraLarge,
                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        CookieBadge(
                            size = 64.dp,
                            containerColor = MaterialTheme.colorScheme.primary,
                        ) {
                            Text(
                                text = initial,
                                style = MaterialTheme.typography.headlineLarge,
                                fontWeight = FontWeight.ExtraBold,
                                color = MaterialTheme.colorScheme.onPrimary,
                            )
                        }
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = displayName,
                                style = MaterialTheme.typography.headlineLarge,
                                color = MaterialTheme.colorScheme.onSurface,
                            )
                            Text(
                                text = "${uiState.userProfile.experience.label} · " + (if (uiState.hasProgram) "${uiState.activeProgram.constraints.daysPerWeek} days a week · " else "") + uiState.userProfile.unit.label,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }

            // 2x2 Stat Grid
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        YouStatTile("%,d".format(stats.workouts), "workouts logged", Modifier.weight(1f))
                        YouStatTile("%,d".format(stats.workingSets), "working sets", Modifier.weight(1f))
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        YouStatTile(weeksLabel(stats.currentWeekStreak), "current streak", Modifier.weight(1f))
                        YouStatTile("${uiState.allTimePrCount}", "all-time PRs", Modifier.weight(1f))
                    }
                }
            }

            // Strength Standards Card
            item {
                Surface(
                    onClick = onOpenStrengthStandards,
                    shape = MaterialTheme.shapes.extraLarge,
                    color = MaterialTheme.colorScheme.primaryContainer,
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("you_strength_standards_card"),
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        val weakest = strength?.lifts?.find { it.weakest }
                        val score = strength?.score
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(14.dp),
                        ) {
                            CircularScoreRing(fraction = (score ?: 0) / 100f, centerText = score?.toString() ?: "—", size = 64.dp)
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "STRENGTH STANDARDS",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.78f),
                                )
                                Text(
                                    text = strength?.level ?: "No level yet",
                                    style = MaterialTheme.typography.titleLarge,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                                )
                                run {
                                    Text(
                                        text = if (weakest == null) strength.missingText() else weakest.name + (weakest.toGo?.let { " +$it lb to ${weakest.nextLevel}" } ?: " at the top level"),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                                    )
                                }
                            }
                            Icon(
                                imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onPrimaryContainer,
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            strength?.lifts.orEmpty().take(3).forEach { lift ->
                                RatioItem(
                                    lift = lift.name.replace("Back ", "").replace("Barbell ", "").replace("Conventional ", ""),
                                    ratio = lift.ratio?.let { "%.2f×".format(it) } ?: "—",
                                    tier = lift.level,
                                )
                            }
                        }
                    }
                }
            }

            // Level 12 Wavy XP Progress + Milestones
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Next milestone", style = MaterialTheme.typography.titleMedium)
                        Text(
                            text = "${stats.workouts} / $nextMilestone workouts",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    WavyExpressiveProgressBar(progress = stats.workouts.toFloat() / nextMilestone, height = 12.dp)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        MilestoneTile("$nextMilestone", "workouts milestone", Modifier.weight(1f))
                        MilestoneTile(weeksLabel(stats.longestWeekStreak), "longest streak", Modifier.weight(1f))
                        MilestoneTile(
                            bestLift?.let { "${it.second}" } ?: "—",
                            bestLift?.let { "best e1RM · ${it.first}" } ?: "best e1RM",
                            Modifier.weight(1f),
                        )
                    }
                }
            }

            // M3E Grouped Action Rows
            item {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    ActionListRow(
                        badgeText = "WH",
                        icon = Icons.Filled.History,
                        title = "Workout history",
                        subtitle = stats.workouts.let { n ->
                            if (n == 0) "No workouts yet" else "$n workout${if (n == 1) "" else "s"} · last ${uiState.workoutHistory.maxBy { it.epochDay }.dateLabel}"
                        },
                        trailingText = "Open",
                        onClick = onOpenHistory,
                        testTag = "you_history_row",
                        shape = groupedCardShape(0, 6, outer = 24.dp, inner = 6.dp),
                    )
                    ActionListRow(
                        badgeText = "GY",
                        icon = Icons.Filled.FitnessCenter,
                        title = "Gyms and equipment",
                        subtitle = "${uiState.activeGym.name} active · plates to ${uiState.activeGym.maxLoadLbs()} lb",
                        trailingText = "Configure",
                        onClick = onOpenGyms,
                        testTag = "you_gyms_row",
                        shape = groupedCardShape(1, 6, outer = 24.dp, inner = 6.dp),
                    )
                    val latestBw = uiState.bodyweightHistory.lastOrNull()?.weightLbs
                    ActionListRow(
                        badgeText = "BW",
                        icon = Icons.Filled.MonitorWeight,
                        title = "Bodyweight",
                        subtitle = latestBw?.let { "%.1f lb · 7d avg %.1f lb".format(it, uiState.rollingBodyweightAvg) } ?: "Not logged yet",
                        trailingText = "Log",
                        onClick = onLogBodyweight,
                        testTag = "you_bodyweight_row",
                        shape = groupedCardShape(2, 6, outer = 24.dp, inner = 6.dp),
                    )
                    ActionListRow(
                        badgeText = "IJ",
                        icon = Icons.Filled.Healing,
                        title = "Injury journal",
                        subtitle = if (activeInjuriesCount > 0) "$activeInjuriesCount active · ${uiState.injuries.first { it.isActive }.location}" else "No active injuries",
                        trailingText = "Open",
                        onClick = onOpenInjuryJournal,
                        testTag = "you_injury_row",
                        badgeContainer = if (activeInjuriesCount > 0) extended.dangerContainer else MaterialTheme.colorScheme.surfaceVariant,
                        badgeContent = if (activeInjuriesCount > 0) extended.onDangerContainer else MaterialTheme.colorScheme.onSurfaceVariant,
                        shape = groupedCardShape(3, 6, outer = 24.dp, inner = 6.dp),
                    )
                    ActionListRow(
                        badgeText = "TL",
                        icon = Icons.Filled.Build,
                        title = "Tools",
                        subtitle = "Plates, 1RM and RIR load calculators",
                        trailingText = "Open",
                        onClick = onOpenTools,
                        testTag = "you_tools_row",
                        shape = groupedCardShape(4, 6, outer = 24.dp, inner = 6.dp),
                    )
                    ActionListRow(
                        badgeText = "ST",
                        icon = Icons.Filled.Settings,
                        title = "All settings",
                        subtitle = "Theme (${uiState.themePalette.label}), units, timer, coach",
                        trailingText = "Open",
                        onClick = onOpenSettings,
                        testTag = "you_settings_row",
                        shape = groupedCardShape(5, 6, outer = 24.dp, inner = 6.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun YouStatTile(value: String, label: String, modifier: Modifier) {
    Surface(
        modifier = modifier,
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(value, style = MonoStatMedium, color = MaterialTheme.colorScheme.onSurface)
            Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun RatioItem(lift: String, ratio: String, tier: String) {
    Column {
        Text(lift, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f))
        Text(ratio, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onPrimaryContainer)
        Text(tier, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f))
    }
}

@Composable
private fun MilestoneTile(value: String, label: String, modifier: Modifier) {
    Surface(
        modifier = modifier,
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.65f),
    ) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(value, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onPrimaryContainer)
            Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f))
        }
    }
}

private val workoutMilestones = listOf(1, 10, 25, 50, 100, 150, 200, 300, 500, 750, 1000)

private fun weeksLabel(weeks: Int) = if (weeks == 1) "1 wk" else "$weeks wks"

// Pursuit Iron — ui/screens/YouScreen.kt
//
// You tab: profile summary and entry points to settings, gyms, tools, strength
// standards, injury journal and bodyweight.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.material.icons.filled.History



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
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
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
    /** The engine's numbers, as the web You screen shows them; null until it answers. */
    you: iron.shared.YouStats?,
    onOpenSettings: () -> Unit,
    onOpenGyms: () -> Unit,
    onOpenTools: () -> Unit,
    onOpenTerms: () -> Unit,
    onOpenStrengthStandards: () -> Unit,
    onOpenInjuryJournal: () -> Unit,
    onLogBodyweight: () -> Unit,
    onOpenHistory: () -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val activeInjuriesCount = uiState.injuries.count { it.isActive }
    // Every number here is the engine's (shared-host youStats), the same as the web's.
    val workouts = you?.workouts ?: 0
    val nextMilestone = you?.milestoneTarget ?: 1
    val lastLabel = you?.lastWorkoutAt?.let {
        java.time.Instant.ofEpochMilli(it).atZone(java.time.ZoneId.systemDefault()).toLocalDate()
            .format(java.time.format.DateTimeFormatter.ofPattern("MMM d", java.util.Locale.US))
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
                        style = MaterialTheme.typography.displayLarge, modifier = Modifier.asHeading(),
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
                                style = MaterialTheme.typography.headlineLarge, modifier = Modifier.asHeading(),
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
                        YouStatTile(count(you?.workouts), if (you?.workouts == 1) "workout logged" else "workouts logged", Modifier.weight(1f))
                        YouStatTile(count(you?.workingSets), if (you?.workingSets == 1) "working set" else "working sets", Modifier.weight(1f))
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        YouStatTile(weeksLabel(you?.currentStreakWeeks), "current streak", Modifier.weight(1f))
                        YouStatTile(count(you?.records), if (you?.records == 1) "all-time PR" else "all-time PRs", Modifier.weight(1f))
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
                        Text("Next milestone", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
                        Text(
                            text = "${"%,d".format(workouts)} / ${"%,d".format(nextMilestone)} workouts",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    WavyExpressiveProgressBar(progress = you?.milestoneProgress ?: 0f, height = 12.dp)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        MilestoneTile("%,d".format(nextMilestone), "workouts milestone", Modifier.weight(1f))
                        MilestoneTile(weeksLabel(you?.bestStreakWeeks), "longest streak", Modifier.weight(1f))
                        MilestoneTile(
                            you?.bestE1rm?.let { "%,d".format(it) } ?: "—",
                            you?.bestE1rmLift?.let { "best e1RM · $it" } ?: "best e1RM",
                            Modifier.weight(1f),
                        )
                    }
                }
            }

            // M3E Grouped Action Rows
            item {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    // Workout history is opened from Progress › History only (Haiden's audit, Dec 29).
                    ActionListRow(
                        badgeText = "GY",
                        icon = Icons.Filled.FitnessCenter,
                        title = "Gyms and equipment",
                        subtitle = "${uiState.activeGym.name} active · plates to ${uiState.activeGym.maxLoadLbs()} lb",
                        trailingText = "Configure",
                        onClick = onOpenGyms,
                        testTag = "you_gyms_row",
                        shape = groupedCardShape(0, 6, outer = 24.dp, inner = 6.dp),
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
                        shape = groupedCardShape(1, 6, outer = 24.dp, inner = 6.dp),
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
                        shape = groupedCardShape(2, 6, outer = 24.dp, inner = 6.dp),
                    )
                    ActionListRow(
                        badgeText = "TL",
                        icon = Icons.Filled.Build,
                        title = "Tools",
                        subtitle = "Plates, 1RM and RIR load calculators",
                        trailingText = "Open",
                        onClick = onOpenTools,
                        testTag = "you_tools_row",
                        shape = groupedCardShape(3, 6, outer = 24.dp, inner = 6.dp),
                    )
                    ActionListRow(
                        badgeText = "TT",
                        icon = Icons.Filled.Info,
                        title = "Training terms",
                        subtitle = "RIR, e1RM, weekly range and more, explained",
                        trailingText = "Open",
                        onClick = onOpenTerms,
                        testTag = "you_terms_row",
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

// As the web: a dash where the engine has no number.
private fun count(n: Int?) = n?.let { "%,d".format(it) } ?: "—"
private fun weeksLabel(weeks: Int?) = when (weeks) { null -> "—"; 1 -> "1 wk"; else -> "$weeks wks" }

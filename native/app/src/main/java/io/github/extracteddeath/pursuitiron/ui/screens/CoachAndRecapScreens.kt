// Pursuit Iron — ui/screens/CoachAndRecapScreens.kt
//
// Coach screen (mode, aggressiveness, rules, proposals and review) and the
// post-workout recap.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import android.content.Intent
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.CoachAggressiveness
import io.github.extracteddeath.pursuitiron.model.CoachEngine
import io.github.extracteddeath.pursuitiron.model.CoachSettings
import io.github.extracteddeath.pursuitiron.model.DeloadStyle
import io.github.extracteddeath.pursuitiron.model.PrType
import io.github.extracteddeath.pursuitiron.model.WorkoutEffort
import io.github.extracteddeath.pursuitiron.ui.components.AnimatedStatText
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveBadgeShape
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.MorphingShapeBadge
import io.github.extracteddeath.pursuitiron.ui.components.PrBurstBadge
import io.github.extracteddeath.pursuitiron.ui.components.SegmentedPillBar
import io.github.extracteddeath.pursuitiron.ui.components.WavyExpressiveProgressBar
import io.github.extracteddeath.pursuitiron.engine.currentWeek
import io.github.extracteddeath.pursuitiron.engine.muscleVolumes
import io.github.extracteddeath.pursuitiron.engine.volumePoints
import io.github.extracteddeath.pursuitiron.ui.components.VolumeUnavailableCard
import io.github.extracteddeath.pursuitiron.ui.components.WeeklySetsVolumeCard
import iron.shared.PlanWeek
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatMedium
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CoachScreen(
    uiState: PursuitUiState,
    engineWeeks: List<PlanWeek>,
    onBack: () -> Unit,
    onSetCoachMode: (Boolean) -> Unit,
    onSetAggressiveness: (CoachAggressiveness) -> Unit,
    onUpdateCoachSettings: ((CoachSettings) -> CoachSettings) -> Unit,
    onReviewChanges: () -> Unit,
    onToggleRule: (String) -> Unit,
    onRevertDecision: (String) -> Unit,
    onToggleProposal: (String) -> Unit = {},
    onApproveAll: () -> Unit = {},
    onAdjustSessionMax: (Int) -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val telemetry = uiState.coachTelemetry
    val activeProposals = telemetry.proposals.filter { !it.suppressedByRule }
    val acceptedCount = activeProposals.count { it.id in uiState.acceptedProposalIds }
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onBack, modifier = Modifier.testTag("coach_back_button")) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.cd_back))
                    }
                    Text("Coach", style = MaterialTheme.typography.headlineMedium)
                }
                IconButton(onClick = onReviewChanges) {
                    Icon(Icons.Filled.History, contentDescription = "Decision history")
                }
            }
        },
        modifier = modifier,
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter,
        ) {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = 720.dp),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                // Unified Quiet Autopilot Auto Coach Command Card
                item {
                    CoachUnifiedCommandCard(
                        telemetry = telemetry,
                        coachModeAuto = uiState.coachModeAuto,
                        aggressiveness = uiState.coachAggressiveness,
                        acceptedProposalIds = uiState.acceptedProposalIds,
                        block4Approved = uiState.block4Approved,
                        activeGymName = uiState.activeGym.name,
                        onSetCoachMode = onSetCoachMode,
                        onSelectAggressiveness = onSetAggressiveness,
                        onToggleProposal = onToggleProposal,
                        onApproveAll = onApproveAll,
                        onCustomize = onReviewChanges,
                    )
                }

                // Dynamic Block Phase Timeline tied to active program
                item {
                    val phases = uiState.activeProgram.phases
                    val blockWeeks = uiState.activeProgram.constraints.blockWeeks.coerceAtLeast(1)
                    val overallProgress = (uiState.selectedWeek.toFloat() / blockWeeks.toFloat()).coerceIn(0f, 1f)
                    val blockLabel = "${uiState.activeProgram.name.uppercase()} · W${uiState.selectedWeek}/$blockWeeks"
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text(blockLabel, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text("${telemetry.adherencePct}% adherence", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary)
                            }
                            WavyExpressiveProgressBar(
                                progress = overallProgress,
                                height = 10.dp,
                            )
                            if (phases.isNotEmpty()) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    phases.forEachIndexed { idx, ph ->
                                        Text(
                                            text = "${ph.name} (${ph.weeks}w)",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = if (idx == 0) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                                            fontWeight = if (idx == 0) FontWeight.SemiBold else FontWeight.Normal,
                                        )
                                    }
                                }
                            } else {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Text("Accumulation", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text("Overreach", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text("Deload", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
                                    Text("Strength", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                }

                // (Next block proposals are integrated directly into CoachUnifiedCommandCard above.)

                // Planned vs Observed live stats
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Planned vs observed", style = MaterialTheme.typography.titleMedium)
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            CoachStatTile("${telemetry.completedSetsTotal} / ${telemetry.plannedSetsTotal}", "working sets done", Modifier.weight(1f))
                            CoachStatTile(CoachEngine.formatSignedDelta(telemetry.avgRirDrift), "avg RIR drift (${telemetry.rirSourceLabel})", Modifier.weight(1f))
                        }
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            CoachStatTile("${telemetry.prCountThisBlock}", "PRs this block", Modifier.weight(1f))
                            CoachStatTile("${telemetry.hardMisses}", "broad hard misses", Modifier.weight(1f))
                        }
                    }
                }

                // Interactive weekly volume & adherence curve
                item {
                    if (engineWeeks.isEmpty()) VolumeUnavailableCard()
                    else CoachVolumeTrendCard(points = engineWeeks.volumePoints(), current = engineWeeks.indexOf(engineWeeks.currentWeek()))
                }

                // Lift-by-lift sparkline diagnostics
                item {
                    CoachLiftAuditSection(signals = telemetry.liftSignals)
                }

                // Muscle balance vs MEV
                item {
                    CoachMuscleBalanceCard(balances = telemetry.muscleBalances)
                }

                // Deload & Progression Tuning Card
                item {
                    val cs = uiState.coachSettings
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Text("Deload & progression tuning", style = MaterialTheme.typography.titleMedium)
                            Text(
                                text = "Control when Auto Coach triggers deloads, swaps stalled lifts, and bumps volume.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )

                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("Deload style", style = MaterialTheme.typography.titleSmall)
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    DeloadStyle.entries.forEach { style ->
                                        FilterChip(
                                            selected = cs.deloadStyle == style,
                                            onClick = { onUpdateCoachSettings { it.copy(deloadStyle = style) } },
                                            label = { Text(style.label) },
                                            modifier = Modifier.testTag("coach_deload_style_${style.name.lowercase()}"),
                                        )
                                    }
                                }
                                Text(
                                    text = cs.deloadStyle.subtitle,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }

                            CoachTuningStepper(
                                label = "Fatigue deload threshold",
                                valueLabel = "${cs.deloadFatigueThresholdPct}%",
                                onMinus = { onUpdateCoachSettings { it.copy(deloadFatigueThresholdPct = (it.deloadFatigueThresholdPct - 5).coerceAtLeast(75)) } },
                                onPlus = { onUpdateCoachSettings { it.copy(deloadFatigueThresholdPct = (it.deloadFatigueThresholdPct + 5).coerceAtMost(120)) } },
                                tagPrefix = "coach_fatigue_threshold",
                            )
                            CoachTuningStepper(
                                label = "Stall trigger exposures",
                                valueLabel = "${cs.stallExposureTrigger}×",
                                onMinus = { onUpdateCoachSettings { it.copy(stallExposureTrigger = (it.stallExposureTrigger - 1).coerceAtLeast(2)) } },
                                onPlus = { onUpdateCoachSettings { it.copy(stallExposureTrigger = (it.stallExposureTrigger + 1).coerceAtMost(5)) } },
                                tagPrefix = "coach_stall_trigger",
                            )
                            // Same setting as the program builder: the range, or your own max.
                            CoachTuningStepper(
                                label = "Session time",
                                valueLabel = uiState.activeProgram.constraints.sessionBounds.label,
                                onMinus = { onAdjustSessionMax(-5) },
                                onPlus = { onAdjustSessionMax(5) },
                                tagPrefix = "coach_session_cap",
                            )

                            CoachTuningSwitch(
                                title = "Auto-swap stalled lifts",
                                subtitle = "Propose biomechanically similar swaps when e1RM stalls",
                                checked = cs.autoSwapOnStall,
                                onToggle = { onUpdateCoachSettings { it.copy(autoSwapOnStall = !it.autoSwapOnStall) } },
                                tag = "coach_auto_swap_switch",
                            )
                            CoachTuningSwitch(
                                title = "Auto MEV set bumps",
                                subtitle = "Add sets to lagging muscles under minimum effective dose",
                                checked = cs.autoMevSetBumps,
                                onToggle = { onUpdateCoachSettings { it.copy(autoMevSetBumps = !it.autoMevSetBumps) } },
                                tag = "coach_auto_mev_switch",
                            )
                            CoachTuningSwitch(
                                title = "Protect manual edits",
                                subtitle = "Never overwrite custom rep/set changes during next-block drafts",
                                checked = cs.preserveManualEdits,
                                onToggle = { onUpdateCoachSettings { it.copy(preserveManualEdits = !it.preserveManualEdits) } },
                                tag = "coach_preserve_edits_switch",
                            )
                        }
                    }
                }

                // Permissions Toggles
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("What Auto Coach may propose", style = MaterialTheme.typography.titleMedium)
                        Text(
                            text = "Each change still waits for your review. Issued and completed workouts are never edited.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            uiState.coachRules.forEachIndexed { idx, rule ->
                                Surface(
                                    shape = groupedCardShape(idx, uiState.coachRules.size, outer = 22.dp, inner = 6.dp),
                                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(horizontal = 16.dp, vertical = 12.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                    ) {
                                        Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                                            Text(rule.title, style = MaterialTheme.typography.titleSmall)
                                            Text(rule.subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        }
                                        Switch(
                                            checked = rule.enabled,
                                            onCheckedChange = { onToggleRule(rule.id) },
                                            modifier = Modifier.testTag("coach_rule_${rule.id}"),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                // Decision History with Revert
                item {
                    val extended = LocalPursuitColors.current
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Decision history", style = MaterialTheme.typography.titleMedium)
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            uiState.decisionHistory.forEachIndexed { idx, item ->
                                Surface(
                                    shape = groupedCardShape(idx, uiState.decisionHistory.size, outer = 22.dp, inner = 6.dp),
                                    color = if (item.reverted) MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f)
                                    else MaterialTheme.colorScheme.surfaceContainerLow,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .testTag("coach_decision_${item.id}"),
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(horizontal = 14.dp, vertical = 12.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                                    ) {
                                        MorphingShapeBadge(
                                            badgeShape = if (item.reverted) ExpressiveBadgeShape.Pill else ExpressiveBadgeShape.Clover4,
                                            size = 38.dp,
                                            containerColor = if (item.reverted) MaterialTheme.colorScheme.surfaceVariant
                                            else extended.amberContainer,
                                        ) {
                                            Text(
                                                text = item.badge,
                                                style = MaterialTheme.typography.labelMedium,
                                                color = if (item.reverted) MaterialTheme.colorScheme.onSurfaceVariant
                                                else extended.onAmberContainer,
                                            )
                                        }
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = if (item.reverted) "${item.title} (reverted)" else item.title,
                                                style = MaterialTheme.typography.titleSmall,
                                                color = if (item.reverted) MaterialTheme.colorScheme.onSurfaceVariant
                                                else MaterialTheme.colorScheme.onSurface,
                                            )
                                            Text(
                                                text = item.subtitle,
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
                                        }
                                        if (item.canRevert && !item.reverted) {
                                            OutlinedButton(
                                                onClick = { onRevertDecision(item.id) },
                                                shape = RoundedCornerShape(50),
                                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                                modifier = Modifier
                                                    .minimumInteractiveComponentSize()
                                                    .testTag("coach_revert_${item.id}"),
                                            ) {
                                                Text("Revert", style = MaterialTheme.typography.labelSmall)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CoachStatTile(value: String, subtitle: String, modifier: Modifier) {
    Surface(
        modifier = modifier,
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            AnimatedStatText(value, style = MonoStatMedium, color = MaterialTheme.colorScheme.onSurface)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CoachReviewScreen(
    uiState: PursuitUiState,
    engineWeeks: List<PlanWeek>,
    onClose: () -> Unit,
    onToggleKeptExercise: (String) -> Unit,
    onToggleProposal: (String) -> Unit,
    onApprove: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val telemetry = uiState.coachTelemetry
    val acceptedProposals = telemetry.proposals.filter { !it.suppressedByRule && it.id in uiState.acceptedProposalIds }
    val netSetDelta = acceptedProposals.sumOf { it.setDelta }
    val netFatigueDelta = acceptedProposals.sumOf { it.fatigueDeltaPct }
    val allCoachLifts = listOf(
        "Back Squat", "Bench Press", "Chest-Supported Row",
        "Romanian Deadlift", "Incline DB Press", "Lat Pulldown",
        "Cable Lateral Raise", "Reverse Wrist Curl",
    )

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                IconButton(onClick = onClose, modifier = Modifier.testTag("coach_review_close_button")) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
                Column {
                    Text("Review next block", style = MaterialTheme.typography.headlineMedium)
                    Text("${uiState.coachAggressiveness.label} engine · ${acceptedProposals.size} changes selected", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        },
        bottomBar = {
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
                        onClick = onClose,
                        shape = RoundedCornerShape(50),
                        modifier = Modifier.height(50.dp),
                    ) {
                        Text("Cancel")
                    }
                    Button(
                        onClick = onApprove,
                        shape = RoundedCornerShape(50),
                        modifier = Modifier
                            .weight(1f)
                            .height(50.dp)
                            .testTag("coach_review_approve_button"),
                    ) {
                        Text(
                            text = if (acceptedProposals.isEmpty()) "Keep Current Block" else "Approve (${acceptedProposals.size} changes)",
                            style = MaterialTheme.typography.labelLarge,
                        )
                    }
                }
            }
        },
        modifier = modifier,
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter,
        ) {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = 720.dp),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                // Live impact summary bar
                item {
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.primaryContainer,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Text(
                                text = "PROJECTED IMPACT",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.78f),
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                CoachStatTile(
                                    value = if (netSetDelta > 0) "+$netSetDelta" else "$netSetDelta",
                                    subtitle = "net weekly sets",
                                    modifier = Modifier.weight(1f),
                                )
                                CoachStatTile(
                                    value = if (netFatigueDelta > 0) "+$netFatigueDelta%" else "$netFatigueDelta%",
                                    subtitle = "fatigue change",
                                    modifier = Modifier.weight(1f),
                                )
                            }
                            Text(
                                text = "${uiState.programEditsDiff.size} manual edits preserved · ${telemetry.activeInjuriesCount} active injury guard${if (telemetry.activeInjuriesCount == 1) "" else "s"} honored.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                            )
                        }
                    }
                }

                // Individual proposal accept/skip switches
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Approve or skip each change", style = MaterialTheme.typography.titleMedium)
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            telemetry.proposals.forEachIndexed { idx, proposal ->
                                CoachProposalToggleCard(
                                    proposal = proposal,
                                    accepted = proposal.id in uiState.acceptedProposalIds,
                                    onToggle = { onToggleProposal(proposal.id) },
                                    shape = groupedCardShape(idx, telemetry.proposals.size, outer = 24.dp, inner = 6.dp),
                                )
                            }
                        }
                    }
                }

                item {
                    val week = engineWeeks.currentWeek()
                    if (week == null) VolumeUnavailableCard() else WeeklySetsVolumeCard(
                        title = "Weekly sets",
                        subtitle = "Direct · Credited",
                        volumes = week.muscleVolumes(),
                        showTodaySplit = false,
                        footerText = "Planned for week ${week.week}. Tick = the week's minimum. Credited sets come from other lifts.",
                    )
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Exercises to keep", style = MaterialTheme.typography.titleMedium)
                        Text(
                            text = "Tap to release a lift and let the coach pick. Kept lifts keep their history and progression.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )

                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            allCoachLifts.forEach { lift ->
                                val kept = lift in uiState.keptCoachExercises
                                Surface(
                                    onClick = { onToggleKeptExercise(lift) },
                                    shape = RoundedCornerShape(50),
                                    color = if (kept) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant,
                                    modifier = Modifier.minimumInteractiveComponentSize(),
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        if (kept) {
                                            Icon(Icons.Filled.Check, contentDescription = null, tint = MaterialTheme.colorScheme.onPrimary, modifier = Modifier.size(14.dp))
                                        }
                                        Text(
                                            text = lift,
                                            style = MaterialTheme.typography.labelMedium,
                                            color = if (kept) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
                                        )
                                    }
                                }
                            }
                        }

                        Surface(
                            shape = MaterialTheme.shapes.large,
                            color = extended.amberContainer,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                modifier = Modifier.padding(14.dp),
                                verticalAlignment = Alignment.Top,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Icon(Icons.Filled.SwapHoriz, contentDescription = null, tint = extended.onAmberContainer)
                                Column {
                                    Text("Incline DB Press → Low-Incline Smith Press.", style = MaterialTheme.typography.titleSmall, color = extended.onAmberContainer)
                                    Text(
                                        text = "Stalled 3 exposures at 70 lb × 10. Same chest dose; your gym has a Smith.",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = extended.onAmberContainer,
                                    )
                                }
                            }
                        }
                    }
                }

                item {
                    val diffs = uiState.programEditsDiff
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("Your manual edits", style = MaterialTheme.typography.titleMedium)
                            if (diffs.isNotEmpty()) {
                                ExpressiveChipBadge(
                                    text = "${diffs.size} kept",
                                    containerColor = extended.amberContainer,
                                    contentColor = extended.onAmberContainer,
                                )
                            }
                        }

                        if (diffs.isEmpty()) {
                            Surface(
                                shape = MaterialTheme.shapes.large,
                                color = MaterialTheme.colorScheme.surface,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text(
                                    text = "No manual edits yet. Changes made in the Program Editor will appear here and be preserved across blocks.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(14.dp),
                                )
                            }
                        } else {
                            Surface(
                                shape = MaterialTheme.shapes.large,
                                color = extended.amberContainer.copy(alpha = 0.55f),
                                border = BorderStroke(1.dp, extended.amberAccent.copy(alpha = 0.4f)),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("coach_manual_edits_card"),
                            ) {
                                Column(
                                    modifier = Modifier.padding(14.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    diffs.forEach { diff ->
                                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                            Text(
                                                text = "${diff.dayName} · ${diff.exerciseName}",
                                                style = MaterialTheme.typography.titleSmall,
                                                color = extended.onAmberContainer,
                                            )
                                            Text(
                                                text = diff.beforeSummary,
                                                style = MaterialTheme.typography.bodySmall.copy(textDecoration = TextDecoration.LineThrough),
                                                color = extended.onAmberContainer.copy(alpha = 0.72f),
                                            )
                                            Text(
                                                text = "→ ${diff.afterSummary}",
                                                style = MaterialTheme.typography.bodySmall,
                                                fontWeight = FontWeight.SemiBold,
                                                color = extended.onAmberContainer,
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Why this block", style = MaterialTheme.typography.titleMedium)
                        Surface(
                            shape = MaterialTheme.shapes.large,
                            color = MaterialTheme.colorScheme.surface,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("• Squat and bench e1RM rose 4–6% with RIR drifting high: room to express strength.", style = MaterialTheme.typography.bodyMedium)
                                Text("• Overreach week cost reps on 2 of 6 lifts, so a deload precedes the new phase.", style = MaterialTheme.typography.bodyMedium)
                                Text("• Your manual edits (${uiState.programEditsDiff.size}) are preserved as written.", style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun WorkoutRecapScreen(
    uiState: PursuitUiState,
    engineWeeks: List<PlanWeek>,
    onSelectEffort: (WorkoutEffort) -> Unit,
    onDone: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val context = LocalContext.current
    val recap = uiState.sessionRecapSummary
    val mins = uiState.workoutClockSeconds / 60
    val secs = uiState.workoutClockSeconds % 60
    val absDrift = kotlin.math.abs(recap.avgRirDrift)
    val nextDayLabel = rememberNextDayLabel(uiState)
    val driftBg = when {
        absDrift < 0.35f -> extended.successContainer
        recap.avgRirDrift > 0f -> extended.amberContainer
        else -> extended.dangerContainer
    }
    val driftFg = when {
        absDrift < 0.35f -> extended.onSuccessContainer
        recap.avgRirDrift > 0f -> extended.onAmberContainer
        else -> extended.onDangerContainer
    }
    val driftLabel = when {
        recap.loggedSets == 0 -> "No sets logged yet"
        absDrift < 0.35f -> "Avg RIR on goal (%.1f)".format(recap.avgRirDrift)
        recap.avgRirDrift > 0f -> "Avg RIR +%.1f easier than goal".format(recap.avgRirDrift)
        else -> "Avg RIR %.1f harder than goal".format(recap.avgRirDrift)
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onDone, modifier = Modifier.testTag("recap_close_button")) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
                IconButton(
                    onClick = {
                        val shareText = buildString {
                            appendLine("${uiState.workoutTitle} · ${uiState.activeProgram.name}")
                            appendLine("%02d:%02d · ${recap.loggedSets}/${recap.totalSets} sets · %.1fk lb moved".format(mins, secs, recap.totalVolumeLbs / 1000f))
                            appendLine("PRs today: ${recap.prCount} · All-time PRs: ${uiState.allTimePrCount}")
                            appendLine(driftLabel)
                        }
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_SUBJECT, "${uiState.workoutTitle} recap")
                            putExtra(Intent.EXTRA_TEXT, shareText.trim())
                        }
                        context.startActivity(Intent.createChooser(intent, "Share workout recap"))
                    },
                    modifier = Modifier.testTag("recap_share_button"),
                ) {
                    Icon(Icons.Filled.Share, contentDescription = stringResource(R.string.cd_share))
                }
            }
        },
        modifier = modifier,
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter,
        ) {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = 720.dp),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                item {
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.primaryContainer,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(20.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    Text(
                                        text = "WORKOUT COMPLETE · " + java.time.LocalDate.now().format(java.time.format.DateTimeFormatter.ofPattern("EEE, MMM d", java.util.Locale.getDefault())).uppercase(),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.78f),
                                    )
                                    Text(
                                        text = uiState.workoutTitle,
                                        style = MaterialTheme.typography.displayMedium,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                                    )
                                    Text(
                                        text = "Week ${uiState.selectedWeek} of ${uiState.activeProgram.durationWeeks} · ${uiState.activeProgram.name}",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                                    )
                                }
                                MorphingShapeBadge(
                                    badgeShape = ExpressiveBadgeShape.SoftBurst,
                                    size = 56.dp,
                                    containerColor = if (recap.prCount > 0) extended.amberContainer else MaterialTheme.colorScheme.surface.copy(alpha = 0.7f),
                                    active = recap.prCount > 0,
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.EmojiEvents,
                                        contentDescription = "Session complete",
                                        tint = if (recap.prCount > 0) extended.onAmberContainer else MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(26.dp),
                                    )
                                }
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                RecapMiniTile("%02d:%02d".format(mins, secs), "time", Modifier.weight(1f))
                                RecapMiniTile("${recap.loggedSets}/${recap.totalSets}", "sets", Modifier.weight(1f))
                                RecapMiniTile("%.1fk".format(recap.totalVolumeLbs / 1000f), "lb moved", Modifier.weight(1f))
                                RecapMiniTile("${recap.prCount}", "PRs", Modifier.weight(1f))
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                ExpressiveChipBadge(
                                    text = driftLabel,
                                    containerColor = driftBg,
                                    contentColor = driftFg,
                                )
                                if (recap.amplifierEffectiveReps > 0) {
                                    ExpressiveChipBadge(
                                        text = "+${recap.amplifierEffectiveReps} amp reps",
                                        containerColor = extended.amplifierContainer,
                                        contentColor = extended.onAmplifierContainer,
                                    )
                                }
                            }
                        }
                    }
                }

                item {
                    val prSets = uiState.workoutExercises.flatMap { ex ->
                        ex.sets.filter { it.isLogged && it.isPr }.map { ex to it }
                    }
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Personal records", style = MaterialTheme.typography.titleMedium)
                            Text("${recap.prCount} today · ${uiState.allTimePrCount} all-time", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        if (prSets.isEmpty()) {
                            RecapPrRow(
                                name = "No new PRs logged",
                                sub = "Keep stacking consistent exposures",
                                value = "—",
                                delta = "Solid",
                                badgeShape = ExpressiveBadgeShape.Pill,
                                shape = MaterialTheme.shapes.large,
                            )
                        } else {
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                prSets.forEachIndexed { idx, (ex, set) ->
                                    val e1rm = (set.weightLbs * (1f + set.reps / 30f)).toInt()
                                    val prLabel = if (set.prTypes.isNotEmpty()) {
                                        set.prTypes.joinToString(" · ") { it.shortBadge }
                                    } else "e1RM PR"
                                    val prBadgeShape = when {
                                        set.prTypes.any { it == PrType.Weight || it == PrType.E1rm } -> ExpressiveBadgeShape.SoftBurst
                                        set.prTypes.any { it == PrType.SetVolume || it == PrType.SessionVolume } -> ExpressiveBadgeShape.Clover4
                                        set.prTypes.any { it == PrType.RepPr || it == PrType.RepCountBest } -> ExpressiveBadgeShape.Cookie9
                                        else -> ExpressiveBadgeShape.SoftBurst
                                    }
                                    RecapPrRow(
                                        name = ex.name,
                                        sub = "Set ${set.number} · ${set.weightLbs} × ${set.reps} at ${set.rir}/${set.targetRirText}",
                                        value = "$e1rm",
                                        delta = prLabel,
                                        badgeShape = prBadgeShape,
                                        shape = groupedCardShape(idx, prSets.size, outer = 22.dp, inner = 6.dp),
                                    )
                                }
                            }
                        }
                    }
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Next time", style = MaterialTheme.typography.titleMedium)
                            Text(nextDayLabel, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Surface(
                            shape = MaterialTheme.shapes.large,
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                recap.nextTimeCues.forEach { cue ->
                                    NextTimeRow(cue.arrow, cue.name, cue.note, cue.target)
                                }
                            }
                        }
                    }
                }

                item {
                    val week = engineWeeks.currentWeek()
                    if (week == null) VolumeUnavailableCard() else WeeklySetsVolumeCard(
                        title = "Weekly sets",
                        subtitle = "Direct · Credited",
                        volumes = week.muscleVolumes(),
                        showTodaySplit = false,
                        footerText = "Planned for week ${week.week}. Tick = the week's minimum. Credited sets come from other lifts.",
                    )
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("How hard was today overall?", style = MaterialTheme.typography.titleMedium)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(3.dp),
                        ) {
                            val effortItems = WorkoutEffort.entries
                            effortItems.forEachIndexed { idx, eff ->
                                val selected = uiState.workoutEffort == eff
                                val connectedShape = when {
                                    selected -> RoundedCornerShape(24.dp)
                                    idx == 0 -> RoundedCornerShape(topStart = 24.dp, bottomStart = 24.dp, topEnd = 8.dp, bottomEnd = 8.dp)
                                    idx == effortItems.lastIndex -> RoundedCornerShape(topStart = 8.dp, bottomStart = 8.dp, topEnd = 24.dp, bottomEnd = 24.dp)
                                    else -> RoundedCornerShape(8.dp)
                                }
                                Surface(
                                    onClick = { onSelectEffort(eff) },
                                    shape = connectedShape,
                                    color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerLow,
                                    modifier = Modifier
                                        .weight(1f)
                                        .minimumInteractiveComponentSize()
                                        .testTag("recap_effort_${eff.name.lowercase()}"),
                                ) {
                                    Column(
                                        modifier = Modifier.padding(vertical = 12.dp, horizontal = 8.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                    ) {
                                        Text(eff.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface)
                                        Text(eff.subtitle, style = MaterialTheme.typography.bodySmall, color = if (selected) MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.85f) else MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                            }
                        }
                    }
                }

                item {
                    Button(
                        onClick = onDone,
                        shape = RoundedCornerShape(50),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                            .testTag("recap_done_button"),
                    ) {
                        Text("Done", style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }
    }
}

@Composable
private fun RecapMiniTile(value: String, label: String, modifier: Modifier) {
    Surface(
        modifier = modifier,
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.78f),
    ) {
        Column(
            modifier = Modifier.padding(vertical = 10.dp, horizontal = 6.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            AnimatedStatText(value, style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold), color = MaterialTheme.colorScheme.onSurface)
            Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun RecapPrRow(
    name: String,
    sub: String,
    value: String,
    delta: String,
    badgeShape: ExpressiveBadgeShape = ExpressiveBadgeShape.SoftBurst,
    shape: androidx.compose.ui.graphics.Shape = MaterialTheme.shapes.large,
) {
    val extended = LocalPursuitColors.current
    Surface(
        shape = shape,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            MorphingShapeBadge(
                badgeShape = badgeShape,
                size = 44.dp,
                containerColor = if (badgeShape == ExpressiveBadgeShape.Pill) MaterialTheme.colorScheme.surfaceContainerHigh else extended.amberContainer,
                active = badgeShape != ExpressiveBadgeShape.Pill,
            ) {
                Icon(
                    imageVector = Icons.Filled.EmojiEvents,
                    contentDescription = null,
                    tint = if (badgeShape == ExpressiveBadgeShape.Pill) MaterialTheme.colorScheme.onSurfaceVariant else extended.onAmberContainer,
                    modifier = Modifier.size(18.dp),
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(name, style = MaterialTheme.typography.titleSmall)
                Text(sub, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Column(horizontalAlignment = Alignment.End) {
                AnimatedStatText(value, style = MonoStatMedium, color = MaterialTheme.colorScheme.onSurface)
                Text(delta, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
            }
        }
    }
}

@Composable
private fun NextTimeRow(arrow: String, name: String, note: String, target: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Surface(
            shape = CircleShape,
            color = MaterialTheme.colorScheme.primaryContainer,
            modifier = Modifier.size(28.dp),
        ) {
            Box(contentAlignment = Alignment.Center) {
                if (arrow == "↑") {
                    Icon(Icons.Filled.ArrowUpward, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(14.dp))
                } else {
                    Text("=", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onPrimaryContainer)
                }
            }
        }
        Column(modifier = Modifier.weight(1f)) {
            Text(name, style = MaterialTheme.typography.titleSmall)
            Text(note, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Text(target, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
    }
}

private fun rememberNextDayLabel(uiState: PursuitUiState): String {
    val upcoming = uiState.planDays.firstOrNull { !it.isDone && !it.title.contains("Rest", ignoreCase = true) && it.title != uiState.workoutTitle }
        ?: uiState.programDayDrafts.firstOrNull { !it.name.equals(uiState.workoutTitle, ignoreCase = true) }?.let {
            return "${it.name} · Next"
        }
    return upcoming?.let { "${it.title} · Next" } ?: "Up next · ${uiState.activeProgram.name}"
}

@Composable
private fun CoachTuningStepper(
    label: String,
    valueLabel: String,
    onMinus: () -> Unit,
    onPlus: () -> Unit,
    tagPrefix: String,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            IconButton(
                onClick = onMinus,
                modifier = Modifier.testTag("${tagPrefix}_minus"),
            ) {
                Icon(Icons.Filled.Remove, contentDescription = "Decrease $label")
            }
            Text(
                text = valueLabel,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.primary,
                modifier = Modifier.widthIn(min = 60.dp),
            )
            IconButton(
                onClick = onPlus,
                modifier = Modifier.testTag("${tagPrefix}_plus"),
            ) {
                Icon(Icons.Filled.Add, contentDescription = "Increase $label")
            }
        }
    }
}

@Composable
private fun CoachTuningSwitch(
    title: String,
    subtitle: String,
    checked: Boolean,
    onToggle: () -> Unit,
    tag: String,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
            Text(title, style = MaterialTheme.typography.titleSmall)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Switch(
            checked = checked,
            onCheckedChange = { onToggle() },
            modifier = Modifier.testTag(tag),
        )
    }
}

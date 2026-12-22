// Pursuit Iron — ui/screens/CoachIntelligenceCards.kt
//
// Coach screen cards: unified command card, readiness, volume trend, lift audit,
// muscle balance and proposal toggles.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.TrendingUp
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.model.CoachAggressiveness
import io.github.extracteddeath.pursuitiron.model.CoachEngine
import io.github.extracteddeath.pursuitiron.model.CoachLiftSignal
import io.github.extracteddeath.pursuitiron.model.CoachProposalItem
import io.github.extracteddeath.pursuitiron.model.CoachTelemetrySnapshot
import io.github.extracteddeath.pursuitiron.model.MuscleReadinessRow
import io.github.extracteddeath.pursuitiron.model.WeeklyVolumePoint
import io.github.extracteddeath.pursuitiron.ui.components.AnimatedStatText
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.SegmentedPillBar
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitMotion
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatLarge
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatMedium
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.runtime.mutableStateOf
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveBadgeShape
import io.github.extracteddeath.pursuitiron.ui.components.MorphingShapeBadge
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics

@Composable
internal fun CoachUnifiedCommandCard(
    telemetry: CoachTelemetrySnapshot,
    coachModeAuto: Boolean,
    aggressiveness: CoachAggressiveness,
    acceptedProposalIds: Set<String>,
    block4Approved: Boolean,
    activeGymName: String,
    onSetCoachMode: (Boolean) -> Unit,
    onSelectAggressiveness: (CoachAggressiveness) -> Unit,
    onToggleProposal: (String) -> Unit,
    onApproveAll: () -> Unit,
    onCustomize: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val motion = LocalPursuitMotion.current
    val haptics = rememberPursuitHaptics()
    var expandedProposalId by remember { mutableStateOf<String?>(null) }

    val activeProposals = telemetry.proposals.filter { !it.suppressedByRule }
    val acceptedCount = activeProposals.count { it.id in acceptedProposalIds }
    val allApproved = block4Approved && acceptedCount == activeProposals.size && activeProposals.isNotEmpty()
    val pendingCount = (activeProposals.size - acceptedCount).coerceAtLeast(0)

    val animatedSweep by animateFloatAsState(
        targetValue = (telemetry.readinessScore / 100f).coerceIn(0f, 1f) * 260f,
        animationSpec = motion.defaultSpatial(),
        label = "unifiedReadinessSweep",
    )
    val scoreColor = when {
        telemetry.readinessScore >= 80 -> extended.successAccent
        telemetry.readinessScore >= 65 -> MaterialTheme.colorScheme.primary
        else -> extended.amberAccent
    }
    val trackColor = MaterialTheme.colorScheme.surfaceContainerHighest

    val statusText = when {
        !coachModeAuto -> "GUIDED MODE"
        allApproved -> "ALL CAUGHT UP"
        pendingCount > 0 -> "QUIET AUTOPILOT · $pendingCount READY"
        else -> "QUIET AUTOPILOT · ${acceptedCount} QUEUED"
    }
    val statusBg = when {
        allApproved -> MaterialTheme.colorScheme.surfaceContainerHighest
        coachModeAuto -> MaterialTheme.colorScheme.primaryContainer
        else -> MaterialTheme.colorScheme.surfaceContainerHighest
    }
    val statusFg = when {
        allApproved -> MaterialTheme.colorScheme.primary
        coachModeAuto -> MaterialTheme.colorScheme.onPrimaryContainer
        else -> MaterialTheme.colorScheme.onSurfaceVariant
    }

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = modifier
            .fillMaxWidth()
            .animateContentSize(animationSpec = motion.defaultSpatial())
            .testTag("coach_unified_command_card"),
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // Top Row: Readiness Gauge + Quiet Autopilot Status
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    modifier = Modifier.size(84.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Canvas(modifier = Modifier.size(84.dp)) {
                        val strokeWidth = 8.dp.toPx()
                        val inset = strokeWidth / 2f
                        val arcSize = Size(size.width - strokeWidth, size.height - strokeWidth)
                        drawArc(
                            color = trackColor,
                            startAngle = 140f,
                            sweepAngle = 260f,
                            useCenter = false,
                            topLeft = Offset(inset, inset),
                            size = arcSize,
                            style = Stroke(width = strokeWidth, cap = StrokeCap.Round),
                        )
                        drawArc(
                            color = scoreColor,
                            startAngle = 140f,
                            sweepAngle = animatedSweep,
                            useCenter = false,
                            topLeft = Offset(inset, inset),
                            size = arcSize,
                            style = Stroke(width = strokeWidth, cap = StrokeCap.Round),
                        )
                    }
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        AnimatedStatText(
                            text = "${telemetry.readinessScore}",
                            style = MonoStatLarge,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        Text(
                            text = "READY",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }

                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Surface(shape = RoundedCornerShape(50), color = statusBg) {
                        Row(
                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                        ) {
                            Icon(
                                imageVector = if (allApproved) Icons.Filled.Check else Icons.Filled.AutoAwesome,
                                contentDescription = null,
                                tint = statusFg,
                                modifier = Modifier.size(12.dp),
                            )
                            Text(
                                text = statusText,
                                style = MaterialTheme.typography.labelSmall,
                                color = statusFg,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                    Text(
                        text = telemetry.readinessLabel,
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                    Text(
                        text = telemetry.readinessSummary,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            // Compact Metric Strip
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                MiniMetricPill("Adherence", "${telemetry.adherencePct}%", Modifier.weight(1f))
                MiniMetricPill("Proj. e1RM", "+${"%.1f".format(telemetry.projectedE1rmGainPct)}%", Modifier.weight(1f))
                MiniMetricPill("BW Trend", CoachEngine.formatSignedDelta(telemetry.bwDeltaLbs, " lb"), Modifier.weight(1f))
            }

            // Quiet Mode & Engine Aggressiveness Slim Controls
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("MODE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    SlimSegmentedToggle(
                        options = listOf("Guided", "Auto Coach"),
                        selectedIndex = if (coachModeAuto) 1 else 0,
                        onSelect = { idx -> onSetCoachMode(idx == 1) },
                        testTagPrefix = "coach_mode",
                    )
                }
                val levels = CoachAggressiveness.entries
                SlimSegmentedToggle(
                    options = levels.map { it.label },
                    selectedIndex = levels.indexOf(aggressiveness),
                    onSelect = { idx -> onSelectAggressiveness(levels[idx]) },
                    fillWidth = true,
                    testTagPrefix = "coach_aggressiveness",
                )
            }

            // One-Tap Approval Queue
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = if (allApproved) "Queued for next block" else "Next adjustments · tap for why",
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                    Text(
                        text = "$acceptedCount/${activeProposals.size} on",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.SemiBold,
                    )
                }

                if (telemetry.proposals.isEmpty()) {
                    Surface(
                        shape = MaterialTheme.shapes.large,
                        color = MaterialTheme.colorScheme.surfaceContainerHigh,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(Icons.Filled.Check, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(16.dp))
                            Text(
                                text = "Autopilot on · next check after today's session.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        telemetry.proposals.forEachIndexed { idx, proposal ->
                            val isAccepted = !proposal.suppressedByRule && proposal.id in acceptedProposalIds
                            val isExpanded = expandedProposalId == proposal.id
                            Surface(
                                onClick = {
                                    haptics.tick()
                                    expandedProposalId = if (isExpanded) null else proposal.id
                                },
                                shape = groupedCardShape(idx, telemetry.proposals.size, outer = 18.dp, inner = 6.dp),
                                color = when {
                                    proposal.suppressedByRule -> MaterialTheme.colorScheme.surface.copy(alpha = 0.42f)
                                    isAccepted -> MaterialTheme.colorScheme.surface
                                    else -> MaterialTheme.colorScheme.surface.copy(alpha = 0.78f)
                                },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("coach_proposal_row_${proposal.id}"),
                            ) {
                                Column(
                                    modifier = Modifier.padding(start = 12.dp, end = 6.dp, top = 8.dp, bottom = 8.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    ) {
                                        MorphingShapeBadge(
                                            badgeShape = if (proposal.suppressedByRule) ExpressiveBadgeShape.Pill else ExpressiveBadgeShape.Cookie9,
                                            size = 32.dp,
                                            containerColor = if (isAccepted) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerHighest,
                                            active = isAccepted,
                                        ) {
                                            Text(
                                                text = proposal.badge,
                                                style = MaterialTheme.typography.labelSmall,
                                                color = if (isAccepted) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                                                fontWeight = FontWeight.Bold,
                                            )
                                        }
                                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                                            Text(
                                                text = proposal.title,
                                                style = MaterialTheme.typography.titleSmall,
                                                color = if (proposal.suppressedByRule) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                            )
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                                            ) {
                                                Text(
                                                    text = if (proposal.suppressedByRule) "Paused by rule or lock" else "${proposal.impactLabel} · ${proposal.confidencePct}%",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis,
                                                )
                                                Icon(
                                                    imageVector = if (isExpanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                                                    contentDescription = "Toggle rationale",
                                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    modifier = Modifier.size(14.dp),
                                                )
                                            }
                                        }
                                        if (!proposal.suppressedByRule) {
                                            Box(
                                                modifier = Modifier
                                                    .size(48.dp)
                                                    .clickable(onClick = {
                                                        if (!isAccepted) haptics.confirm() else haptics.tick()
                                                        onToggleProposal(proposal.id)
                                                    })
                                                    .testTag("coach_proposal_toggle_${proposal.id}"),
                                                contentAlignment = Alignment.Center,
                                            ) {
                                                Surface(
                                                    shape = CircleShape,
                                                    color = if (isAccepted) extended.successAccent else MaterialTheme.colorScheme.surfaceContainerHighest,
                                                    modifier = Modifier.size(30.dp),
                                                ) {
                                                    Box(contentAlignment = Alignment.Center) {
                                                        Icon(
                                                            imageVector = Icons.Filled.Check,
                                                            contentDescription = if (isAccepted) "Approved" else "Approve proposal",
                                                            tint = if (isAccepted) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.65f),
                                                            modifier = Modifier.size(16.dp),
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                    }

                                    AnimatedVisibility(
                                        visible = isExpanded,
                                        enter = expandVertically(motion.fastSpatial()) + fadeIn(motion.effects()),
                                        exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects()),
                                    ) {
                                        Surface(
                                            shape = RoundedCornerShape(12.dp),
                                            color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                            modifier = Modifier.fillMaxWidth().padding(end = 6.dp),
                                        ) {
                                            Column(
                                                modifier = Modifier.padding(10.dp),
                                                verticalArrangement = Arrangement.spacedBy(3.dp),
                                            ) {
                                                Text(
                                                    text = "Why · ${proposal.evidenceMetric}",
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = MaterialTheme.colorScheme.primary,
                                                    fontWeight = FontWeight.SemiBold,
                                                )
                                                Text(
                                                    text = proposal.detail,
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // Quiet Footer Action Bar
                Row(
                    modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Button(
                        onClick = {
                            haptics.confirm()
                            if (allApproved) onCustomize() else onApproveAll()
                        },
                        shape = RoundedCornerShape(50),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (allApproved) extended.successAccent else MaterialTheme.colorScheme.primary,
                            contentColor = if (allApproved) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.onPrimary,
                        ),
                        modifier = Modifier
                            .weight(1.2f)
                            .height(48.dp)
                            .testTag("coach_approve_all_button"),
                    ) {
                        Icon(
                            imageVector = if (allApproved) Icons.Filled.Check else Icons.Filled.AutoAwesome,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp),
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = if (allApproved) "Approved" else "Approve all (${activeProposals.size})",
                            style = MaterialTheme.typography.labelLarge,
                            maxLines = 1,
                        )
                    }
                    OutlinedButton(
                        onClick = onCustomize,
                        shape = RoundedCornerShape(50),
                        modifier = Modifier
                            .weight(0.9f)
                            .height(48.dp)
                            .testTag("coach_review_changes_button"),
                    ) {
                        Text("Customize", maxLines = 1)
                    }
                }
                Text(
                    text = "Built from ${telemetry.completedSetsTotal} sets & $activeGymName equipment · reversible anytime.",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
internal fun CoachReadinessCommandCard(
    telemetry: CoachTelemetrySnapshot,
    aggressiveness: CoachAggressiveness,
    onSelectAggressiveness: (CoachAggressiveness) -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val motion = LocalPursuitMotion.current
    val animatedSweep by animateFloatAsState(
        targetValue = (telemetry.readinessScore / 100f).coerceIn(0f, 1f) * 260f,
        animationSpec = motion.defaultSpatial(),
        label = "readinessSweep",
    )
    val scoreColor = when {
        telemetry.readinessScore >= 80 -> extended.successAccent
        telemetry.readinessScore >= 65 -> MaterialTheme.colorScheme.primary
        else -> extended.amberAccent
    }
    val trackColor = MaterialTheme.colorScheme.surfaceContainerHighest

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                // Readiness gauge ring
                Box(
                    modifier = Modifier.size(92.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Canvas(modifier = Modifier.size(92.dp)) {
                        val strokeWidth = 9.dp.toPx()
                        val inset = strokeWidth / 2f
                        val arcSize = Size(size.width - strokeWidth, size.height - strokeWidth)
                        drawArc(
                            color = trackColor,
                            startAngle = 140f,
                            sweepAngle = 260f,
                            useCenter = false,
                            topLeft = Offset(inset, inset),
                            size = arcSize,
                            style = Stroke(width = strokeWidth, cap = StrokeCap.Round),
                        )
                        drawArc(
                            color = scoreColor,
                            startAngle = 140f,
                            sweepAngle = animatedSweep,
                            useCenter = false,
                            topLeft = Offset(inset, inset),
                            size = arcSize,
                            style = Stroke(width = strokeWidth, cap = StrokeCap.Round),
                        )
                    }
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        AnimatedStatText(
                            text = "${telemetry.readinessScore}",
                            style = MonoStatLarge,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        Text(
                            text = "READY",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }

                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Filled.AutoAwesome,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(16.dp),
                        )
                        Text(
                            text = telemetry.readinessLabel,
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                    Text(
                        text = telemetry.readinessSummary,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                MiniMetricPill("Adherence", "${telemetry.adherencePct}%", Modifier.weight(1f))
                MiniMetricPill("Proj. e1RM", "+${"%.1f".format(telemetry.projectedE1rmGainPct)}%", Modifier.weight(1f))
                MiniMetricPill("BW Trend", CoachEngine.formatSignedDelta(telemetry.bwDeltaLbs, " lb"), Modifier.weight(1f))
            }

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "COACH AGGRESSIVENESS",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(
                        text = aggressiveness.label,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
                val levels = CoachAggressiveness.entries
                SegmentedPillBar(
                    options = levels.map { it.label },
                    selectedIndex = levels.indexOf(aggressiveness),
                    onSelect = { idx -> onSelectAggressiveness(levels[idx]) },
                    testTagPrefix = "coach_aggressiveness",
                )
                Text(
                    text = aggressiveness.subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun MiniMetricPill(label: String, value: String, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier,
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surface,
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = value,
                style = MonoStatMedium,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
            )
        }
    }
}

@Composable
internal fun CoachVolumeTrendCard(
    points: List<WeeklyVolumePoint>,
    current: Int,
    modifier: Modifier = Modifier,
) {
    val haptics = rememberPursuitHaptics()
    var selectedIdx by remember(points) { mutableIntStateOf(current.coerceIn(0, points.lastIndex.coerceAtLeast(0))) }
    val selected = points.getOrNull(selectedIdx) ?: return
    val maxSets = remember(points) { points.maxOf { maxOf(it.plannedSets, it.actualSets) }.coerceAtLeast(1) }
    val completionPct = ((selected.actualSets.toFloat() / selected.plannedSets.coerceAtLeast(1)) * 100f).toInt()
    val primary = MaterialTheme.colorScheme.primary
    val track = MaterialTheme.colorScheme.surfaceContainerHighest

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier.fillMaxWidth(),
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
                    Text("Volume & adherence curve", style = MaterialTheme.typography.titleMedium)
                    Text("Tap a week to inspect planned vs actual sets", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                ExpressiveChipBadge(
                    text = "${selected.weekLabel} · $completionPct%",
                    containerColor = MaterialTheme.colorScheme.primaryContainer,
                    contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                )
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(106.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.Bottom,
            ) {
                points.forEachIndexed { idx, pt ->
                    val isSelected = idx == selectedIdx
                    val plannedFrac = (pt.plannedSets.toFloat() / maxSets).coerceIn(0.1f, 1f)
                    val actualFrac = (pt.actualSets.toFloat() / maxSets).coerceIn(0.08f, 1f)
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .clip(MaterialTheme.shapes.medium)
                            .clickable {
                                haptics.tick()
                                selectedIdx = idx
                            }
                            .padding(vertical = 4.dp)
                            .testTag("coach_week_bar_${pt.weekLabel.lowercase()}"),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Row(
                            modifier = Modifier.height(72.dp),
                            horizontalArrangement = Arrangement.spacedBy(3.dp),
                            verticalAlignment = Alignment.Bottom,
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(width = 10.dp, height = (72 * plannedFrac).dp)
                                    .clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp))
                                    .background(track),
                            )
                            Box(
                                modifier = Modifier
                                    .size(width = 12.dp, height = (72 * actualFrac).dp)
                                    .clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp))
                                    .background(if (isSelected) primary else primary.copy(alpha = 0.52f)),
                            )
                        }
                        Text(
                            text = pt.weekLabel,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                            color = if (isSelected) primary else MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }

            Surface(
                shape = MaterialTheme.shapes.large,
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "${selected.weekLabel} · ${selected.phase}",
                        style = MaterialTheme.typography.titleSmall,
                    )
                    Text(
                        text = "${selected.actualSets} done / ${selected.plannedSets} planned",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun CoachLiftAuditSection(
    signals: List<CoachLiftSignal>,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Icon(
                imageVector = Icons.Filled.TrendingUp,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(18.dp),
            )
            Text("Lift-by-lift coach signals", style = MaterialTheme.typography.titleMedium)
        }
        signals.forEach { signal ->
            val badgeBg = when (signal.statusLabel) {
                "Progressing" -> MaterialTheme.colorScheme.surfaceContainerHigh
                "Injury guard" -> extended.dangerContainer
                "Plateau", "Plateau (kept)" -> extended.amberContainer
                else -> MaterialTheme.colorScheme.surfaceContainerHigh
            }
            val badgeFg = when (signal.statusLabel) {
                "Progressing" -> MaterialTheme.colorScheme.primary
                "Injury guard" -> extended.onDangerContainer
                "Plateau", "Plateau (kept)" -> extended.onAmberContainer
                else -> MaterialTheme.colorScheme.onSurface
            }
            val sparkColor = when (signal.statusLabel) {
                "Progressing" -> MaterialTheme.colorScheme.primary
                "Injury guard" -> extended.dangerAccent
                "Plateau", "Plateau (kept)" -> extended.amberAccent
                else -> MaterialTheme.colorScheme.primary
            }

            Surface(
                shape = MaterialTheme.shapes.extraLarge,
                color = MaterialTheme.colorScheme.surfaceContainerLow,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("coach_lift_signal_${signal.id}"),
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(signal.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                            Text(
                                text = "e1RM ${signal.currentE1rm} lb · ${if (signal.deltaLbs >= 0) "+" else ""}${signal.deltaLbs} lb (${CoachEngine.formatSignedDelta(signal.deltaPct, "%")})",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        MiniSparkline(
                            points = signal.sparkPoints,
                            lineColor = sparkColor,
                            modifier = Modifier
                                .size(width = 76.dp, height = 28.dp)
                                .padding(horizontal = 4.dp),
                        )
                    }
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        ExpressiveChipBadge(
                            text = signal.actionLabel,
                            containerColor = badgeBg,
                            contentColor = badgeFg,
                        )
                        ExpressiveChipBadge(
                            text = signal.rirReadout,
                            containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                            contentColor = MaterialTheme.colorScheme.onSurface,
                        )
                        ExpressiveChipBadge(
                            text = "${signal.confidencePct}% conf",
                            containerColor = MaterialTheme.colorScheme.surface,
                            contentColor = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Text(
                        text = signal.reason,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@Composable
private fun MiniSparkline(
    points: List<Float>,
    lineColor: Color,
    modifier: Modifier = Modifier,
) {
    Canvas(modifier = modifier) {
        if (points.size < 2) return@Canvas
        val min = points.minOrNull() ?: 0f
        val max = points.maxOrNull() ?: 1f
        val range = (max - min).coerceAtLeast(1f)
        val path = Path()
        points.forEachIndexed { idx, value ->
            val x = (idx.toFloat() / points.lastIndex) * size.width
            val y = size.height - ((value - min) / range) * (size.height - 6f) - 3f
            if (idx == 0) path.moveTo(x, y) else path.lineTo(x, y)
        }
        drawPath(
            path = path,
            color = lineColor,
            style = Stroke(width = 2.4.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
        val lastX = size.width
        val lastY = size.height - ((points.last() - min) / range) * (size.height - 6f) - 3f
        drawCircle(color = lineColor, radius = 3.2.dp.toPx(), center = Offset(lastX, lastY))
    }
}

@Composable
internal fun CoachMuscleBalanceCard(
    balances: List<MuscleReadinessRow>,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text("Volume balance vs MEV", style = MaterialTheme.typography.titleMedium)
            balances.forEach { row ->
                val frac = (row.directSets.toFloat() / (row.mevTarget * 1.45f).coerceAtLeast(1f)).coerceIn(0.08f, 1f)
                val deltaText = when {
                    row.proposedSetDelta > 0 -> "+${row.proposedSetDelta} next"
                    row.proposedSetDelta < 0 -> "${row.proposedSetDelta} next"
                    else -> "Hold"
                }
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(row.muscle, style = MaterialTheme.typography.labelLarge)
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = "${row.directSets}/${row.mevTarget} MEV",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Text(
                                text = deltaText,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = if (row.proposedSetDelta > 0) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(6.dp)
                            .clip(RoundedCornerShape(50))
                            .background(MaterialTheme.colorScheme.surfaceContainerHighest),
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(frac)
                                .height(6.dp)
                                .clip(RoundedCornerShape(50))
                                .background(
                                    when {
                                        row.deltaFromMev < 0 -> extended.amberAccent
                                        row.proposedSetDelta > 0 -> MaterialTheme.colorScheme.primary
                                        else -> extended.successAccent
                                    },
                                ),
                        )
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun CoachProposalToggleCard(
    proposal: CoachProposalItem,
    accepted: Boolean,
    onToggle: () -> Unit,
    modifier: Modifier = Modifier,
    shape: Shape = MaterialTheme.shapes.extraLarge,
) {
    val extended = LocalPursuitColors.current
    val active = accepted && !proposal.suppressedByRule
    Surface(
        shape = shape,
        color = if (active) MaterialTheme.colorScheme.surfaceContainerLow else MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
        border = if (active) BorderStroke(1.5.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.55f)) else null,
        modifier = modifier
            .fillMaxWidth()
            .testTag("coach_proposal_${proposal.id}"),
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    modifier = Modifier.weight(1f).padding(end = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Surface(
                        shape = CircleShape,
                        color = if (active) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerHigh,
                        modifier = Modifier.size(34.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text(
                                text = proposal.badge,
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                color = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                    Column {
                        Text(proposal.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        Text(
                            text = proposal.evidenceMetric,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                Switch(
                    checked = active,
                    enabled = !proposal.suppressedByRule,
                    onCheckedChange = { onToggle() },
                    modifier = Modifier.testTag("coach_proposal_switch_${proposal.id}"),
                )
            }
            Text(
                text = proposal.detail,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                ExpressiveChipBadge(
                    text = proposal.impactLabel,
                    containerColor = if (active) extended.amberContainer else MaterialTheme.colorScheme.surfaceContainerHigh,
                    contentColor = if (active) extended.onAmberContainer else MaterialTheme.colorScheme.onSurfaceVariant,
                )
                ExpressiveChipBadge(
                    text = "${proposal.confidencePct}% confidence",
                    containerColor = MaterialTheme.colorScheme.surface,
                    contentColor = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (proposal.suppressedByRule) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(MaterialTheme.colorScheme.surfaceContainerHigh)
                            .padding(horizontal = 8.dp, vertical = 4.dp),
                    ) {
                        Icon(Icons.Filled.Shield, contentDescription = null, modifier = Modifier.size(12.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("Held by rule/lock", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                } else if (active) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.65f))
                            .padding(horizontal = 8.dp, vertical = 4.dp),
                    ) {
                        Icon(Icons.Filled.Check, contentDescription = null, modifier = Modifier.size(12.dp), tint = MaterialTheme.colorScheme.onPrimaryContainer)
                        Text("Included", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onPrimaryContainer)
                    }
                }
            }
        }
    }
}

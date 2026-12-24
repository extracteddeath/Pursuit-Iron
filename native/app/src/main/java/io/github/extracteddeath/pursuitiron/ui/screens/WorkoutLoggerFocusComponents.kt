// Pursuit Iron — ui/screens/WorkoutLoggerFocusComponents.kt
//
// Logger focus layout: shared set-table geometry so headers line up with their
// columns, compact set rows and focus-mode pieces.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.TrendingUp
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.model.LiveSessionMetrics
import io.github.extracteddeath.pursuitiron.model.SmartAlert
import io.github.extracteddeath.pursuitiron.model.SmartAlertAction
import io.github.extracteddeath.pursuitiron.model.SmartAlertKind
import io.github.extracteddeath.pursuitiron.model.SparklineSeriesInfo
import io.github.extracteddeath.pursuitiron.ui.components.AnimatedStatText
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitMotion
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatSmall
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics

/**
 * Shared horizontal geometry for Workout Logger set table header and CompactSetRow
 * so numeric labels stay locked pixel-for-pixel above their corresponding badge columns.
 */
internal object SetTableMetrics {
    val rowHorizontalPadding = 12.dp
    val setCodeWidth = 24.dp
    val weightWidth = 48.dp
    val repsWidth = 38.dp
    val rirWidth = 44.dp
    val colGap = 4.dp
    val checkGap = 4.dp
    val checkSlotWidth = 48.dp
    val checkVisualSize = 36.dp
}

/**
 * Sleek segmented capsule switch (34dp painted track inside a 48dp accessible hit zone)
 * so minimum touch target requirements never inflate the visible pill background.
 */
@Composable
internal fun SlimSegmentedToggle(
    options: List<String>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier,
    fillWidth: Boolean = false,
    testTagPrefix: String = "slim_seg",
) {
    val motion = LocalPursuitMotion.current
    val haptics = rememberPursuitHaptics()
    Box(
        modifier = modifier
            .height(48.dp)
            .let { if (fillWidth) it.fillMaxWidth() else it },
        contentAlignment = Alignment.Center,
    ) {
        Box(
            modifier = Modifier
                .height(34.dp)
                .let { if (fillWidth) it.fillMaxWidth() else it }
                .clip(RoundedCornerShape(50))
                .background(MaterialTheme.colorScheme.surfaceContainerHighest)
                .padding(3.dp),
            contentAlignment = Alignment.Center,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = if (fillWidth) Modifier.fillMaxWidth() else Modifier,
            ) {
                options.forEachIndexed { idx, label ->
                    val selected = idx == selectedIndex
                    val pillBg by animateColorAsState(
                        targetValue = if (selected) MaterialTheme.colorScheme.primary else Color.Transparent,
                        animationSpec = motion.effects(),
                        label = "slimSegBg_$idx",
                    )
                    val textFg by animateColorAsState(
                        targetValue = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                        animationSpec = motion.effects(),
                        label = "slimSegFg_$idx",
                    )
                    Box(
                        modifier = Modifier
                            .let { if (fillWidth) it.weight(1f) else it }
                            .height(28.dp)
                            .clip(RoundedCornerShape(50))
                            .background(pillBg)
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null,
                                role = Role.Tab,
                                onClick = {
                                    if (!selected) haptics.tick()
                                    onSelect(idx)
                                },
                            )
                            .padding(horizontal = 12.dp)
                            .testTag("${testTagPrefix}_$idx"),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            text = label,
                            style = MaterialTheme.typography.labelSmall,
                            color = textFg,
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
        }
    }
}

/**
 * Slim 34dp painted action chip wrapped inside a 48dp accessible touch target so it matches
 * SlimSegmentedToggle vertically without looking oversized.
 */
@Composable
internal fun SlimActionChip(
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    containerColor: Color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerHigh,
    border: BorderStroke? = if (selected) BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.5f)) else null,
    content: @Composable () -> Unit,
) {
    Box(
        modifier = modifier
            .height(48.dp)
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                role = Role.Button,
                onClick = onClick,
            ),
        contentAlignment = Alignment.Center,
    ) {
        Surface(
            shape = RoundedCornerShape(50),
            color = containerColor,
            border = border,
            modifier = Modifier.height(34.dp),
        ) {
            Box(
                modifier = Modifier.padding(horizontal = 12.dp),
                contentAlignment = Alignment.Center,
            ) {
                content()
            }
        }
    }
}

@Composable
internal fun LivePrPaceVolumeStrip(
    metrics: LiveSessionMetrics,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val prChipBg = when {
        metrics.sessionPrCount > 0 -> extended.amberContainer
        else -> MaterialTheme.colorScheme.surfaceContainerHighest
    }
    val prChipFg = when {
        metrics.sessionPrCount > 0 -> extended.onAmberContainer
        else -> MaterialTheme.colorScheme.onSurfaceVariant
    }

    Row(
        modifier = modifier
            .fillMaxWidth()
            .testTag("live_pr_pace_strip"),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            AnimatedStatText(
                text = "%,d lb".format(metrics.totalTonnageLbs),
                style = MonoStatSmall,
                color = MaterialTheme.colorScheme.onSurface,
            )
            Text(
                text = "moved",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(
                text = "·",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.outline,
            )
            Text(
                text = "${metrics.loggedSets}/${metrics.totalSets} sets",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        Surface(
            shape = RoundedCornerShape(50),
            color = prChipBg,
            modifier = Modifier.testTag("live_pr_pace_chip"),
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Icon(
                    imageVector = Icons.Filled.Bolt,
                    contentDescription = null,
                    tint = if (metrics.sessionPrCount > 0) extended.amberAccent else MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(13.dp),
                )
                Text(
                    text = metrics.prPaceLabel,
                    style = MaterialTheme.typography.labelSmall,
                    color = prChipFg,
                    fontWeight = if (metrics.sessionPrCount > 0) FontWeight.Bold else FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
internal fun InlineSparklineCard(
    sparkline: SparklineSeriesInfo,
    onOpenFullHistory: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val primaryColor = MaterialTheme.colorScheme.primary
    val peakColor = extended.amberAccent
    val surfaceColor = MaterialTheme.colorScheme.surfaceContainerLow

    Surface(
        shape = MaterialTheme.shapes.large,
        color = surfaceColor,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f)),
        modifier = modifier
            .fillMaxWidth()
            .testTag("inline_sparkline_card"),
    ) {
        if (!sparkline.hasHistory) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = "First exposure · baseline set",
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                    Text(
                        text = "Log sets today to start tracking your e1RM trend.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                TextButton(
                    onClick = onOpenFullHistory,
                    modifier = Modifier.testTag("sparkline_full_history_button"),
                ) {
                    Icon(Icons.Filled.History, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("History", style = MaterialTheme.typography.labelMedium)
                }
            }
        } else {
            val deltaSign = if (sparkline.deltaFromPrev > 0) "+" else ""
            val deltaColor = when {
                sparkline.deltaFromPrev > 0 -> extended.successAccent
                sparkline.deltaFromPrev < 0 -> extended.amberAccent
                else -> MaterialTheme.colorScheme.onSurfaceVariant
            }
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text(
                            text = "e1RM trend",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Text(
                            text = "${sparkline.currentE1rm} lb",
                            style = MonoStatSmall,
                            color = MaterialTheme.colorScheme.onSurface,
                            fontWeight = FontWeight.Bold,
                        )
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = deltaColor.copy(alpha = 0.16f),
                        ) {
                            Text(
                                text = "$deltaSign${sparkline.deltaFromPrev} vs last",
                                style = MaterialTheme.typography.labelSmall,
                                color = deltaColor,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                            )
                        }
                    }

                    Surface(
                        onClick = onOpenFullHistory,
                        shape = RoundedCornerShape(50),
                        color = MaterialTheme.colorScheme.surface,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("sparkline_full_history_button"),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Icon(Icons.Filled.History, contentDescription = null, modifier = Modifier.size(13.dp))
                            Text("Full history", style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(52.dp),
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        val pts = sparkline.points
                        if (pts.size < 2) return@Canvas
                        val minV = (pts.minOrNull() ?: 0).toFloat()
                        val maxV = (pts.maxOrNull() ?: 1).toFloat()
                        val span = (maxV - minV).coerceAtLeast(1f)
                        val padX = 8.dp.toPx()
                        val padY = 8.dp.toPx()
                        val usableW = (size.width - padX * 2f).coerceAtLeast(1f)
                        val usableH = (size.height - padY * 2f).coerceAtLeast(1f)

                        val coords = pts.mapIndexed { idx, value ->
                            val x = padX + usableW * (idx.toFloat() / pts.lastIndex.toFloat())
                            val y = padY + usableH * (1f - (value - minV) / span)
                            Offset(x, y)
                        }

                        val linePath = Path().apply {
                            moveTo(coords.first().x, coords.first().y)
                            for (i in 1 until coords.size) {
                                val prev = coords[i - 1]
                                val curr = coords[i]
                                val midX = (prev.x + curr.x) / 2f
                                cubicTo(midX, prev.y, midX, curr.y, curr.x, curr.y)
                            }
                        }

                        val fillPath = Path().apply {
                            addPath(linePath)
                            lineTo(coords.last().x, size.height)
                            lineTo(coords.first().x, size.height)
                            close()
                        }

                        drawPath(
                            path = fillPath,
                            brush = Brush.verticalGradient(
                                colors = listOf(primaryColor.copy(alpha = 0.24f), primaryColor.copy(alpha = 0.01f)),
                            ),
                        )

                        drawPath(
                            path = linePath,
                            color = primaryColor,
                            style = Stroke(width = 2.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
                        )

                        // Draw subtle dots on history points
                        coords.forEachIndexed { idx, pt ->
                            val isPeak = idx == sparkline.peakIndex
                            val isLast = idx == coords.lastIndex
                            when {
                                isPeak -> {
                                    drawCircle(color = peakColor.copy(alpha = 0.28f), radius = 7.dp.toPx(), center = pt)
                                    drawCircle(color = peakColor, radius = 4.dp.toPx(), center = pt)
                                }
                                isLast -> {
                                    drawCircle(color = primaryColor, radius = 3.5.dp.toPx(), center = pt)
                                }
                                else -> {
                                    drawCircle(color = primaryColor.copy(alpha = 0.45f), radius = 2.2.dp.toPx(), center = pt)
                                }
                            }
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "Last ${sparkline.points.size} exposures",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(
                        text = "Peak PR · ${sparkline.peakE1rm} lb",
                        style = MaterialTheme.typography.labelSmall,
                        color = extended.amberAccent,
                        fontWeight = FontWeight.Medium,
                    )
                }
            }
        }
    }
}

@Composable
internal fun CoachTipCard(tip: iron.shared.LoggerTip, modifier: Modifier = Modifier) {
    Surface(
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
        modifier = modifier.fillMaxWidth().testTag("coach_tip"),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(tip.title, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface, fontWeight = FontWeight.Bold)
                Text(tip.text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
internal fun SmartCoachAlertBanner(
    alert: SmartAlert,
    onAction: (SmartAlertAction) -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val isFatigue = alert.kind == SmartAlertKind.Fatigue
    val bg = if (isFatigue) extended.amberContainer else extended.successContainer
    val fg = if (isFatigue) extended.onAmberContainer else extended.onSuccessContainer
    val accent = if (isFatigue) extended.amberAccent else extended.successAccent
    val icon = if (isFatigue) Icons.Filled.WarningAmber else Icons.Filled.AutoAwesome

    Surface(
        shape = MaterialTheme.shapes.large,
        color = bg,
        border = BorderStroke(1.dp, accent.copy(alpha = 0.45f)),
        modifier = modifier
            .fillMaxWidth()
            .testTag("smart_alert_banner_${alert.kind.name.lowercase()}"),
    ) {
        Column(
            modifier = Modifier.padding(start = 12.dp, end = 6.dp, top = 10.dp, bottom = 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Surface(
                    shape = CircleShape,
                    color = accent.copy(alpha = 0.2f),
                    modifier = Modifier.size(28.dp),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(icon, contentDescription = null, tint = fg, modifier = Modifier.size(16.dp))
                    }
                }
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                    Text(alert.title, style = MaterialTheme.typography.titleSmall, color = fg, fontWeight = FontWeight.Bold)
                    Text(alert.message, style = MaterialTheme.typography.bodySmall, color = fg.copy(alpha = 0.9f))
                }
                IconButton(
                    onClick = { haptics.tick(); onDismiss() },
                    modifier = Modifier.testTag("smart_alert_dismiss"),
                ) {
                    Icon(Icons.Filled.Close, contentDescription = "Dismiss alert", tint = fg.copy(alpha = 0.8f), modifier = Modifier.size(18.dp))
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(end = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Button(
                    onClick = { haptics.confirm(); onAction(alert.primaryAction) },
                    shape = RoundedCornerShape(50),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = accent,
                        contentColor = MaterialTheme.colorScheme.surface,
                    ),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("smart_alert_primary_action"),
                ) {
                    Text(alert.primaryActionLabel, style = MaterialTheme.typography.labelMedium, maxLines = 1)
                }
                val secLabel = alert.secondaryActionLabel
                val secAction = alert.secondaryAction
                if (secLabel != null && secAction != null) {
                    OutlinedButton(
                        onClick = { haptics.tick(); onAction(secAction) },
                        shape = RoundedCornerShape(50),
                        border = BorderStroke(1.dp, fg.copy(alpha = 0.35f)),
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp)
                            .testTag("smart_alert_secondary_action"),
                    ) {
                        Text(secLabel, color = fg, style = MaterialTheme.typography.labelMedium, maxLines = 1)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun RestPauseClusterBar(
    loggedClusters: List<Int>,
    durationSec: Int,
    onSelectDuration: (Int) -> Unit,
    onLogClusterReps: (Int) -> Unit,
    onFinishRestPause: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()

    Column(
        modifier = modifier
            .fillMaxWidth()
            .testTag("rest_pause_cluster_bar"),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = "Mini-rest",
                    style = MaterialTheme.typography.labelSmall,
                    color = extended.onAmplifierContainer.copy(alpha = 0.8f),
                )
                listOf(15, 20).forEach { sec ->
                    val selected = durationSec == sec
                    Surface(
                        onClick = { haptics.tick(); onSelectDuration(sec) },
                        shape = RoundedCornerShape(50),
                        color = if (selected) extended.amplifierAccent else MaterialTheme.colorScheme.surface.copy(alpha = 0.72f),
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("rp_duration_$sec"),
                    ) {
                        Text(
                            text = "${sec}s",
                            style = MaterialTheme.typography.labelSmall,
                            color = if (selected) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.onSurface,
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                        )
                    }
                }
            }
            TextButton(
                onClick = { haptics.confirm(); onFinishRestPause() },
                modifier = Modifier.testTag("rp_done_button"),
            ) {
                Text("Done RP", color = extended.onAmplifierContainer, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
            }
        }

        if (loggedClusters.isNotEmpty()) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                loggedClusters.forEachIndexed { idx, reps ->
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = extended.successContainer,
                    ) {
                        Text(
                            text = "RP${idx + 1} · +$reps",
                            style = MonoStatSmall,
                            color = extended.onSuccessContainer,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                        )
                    }
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            listOf(2, 3, 4, 5, 6, 8).forEach { reps ->
                Surface(
                    onClick = { haptics.confirm(); onLogClusterReps(reps) },
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.9f),
                    border = BorderStroke(1.dp, extended.amplifierAccent.copy(alpha = 0.35f)),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("rp_add_cluster_$reps"),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            text = "+$reps",
                            style = MonoStatSmall,
                            color = MaterialTheme.colorScheme.onSurface,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
            }
        }
    }
}

// Pursuit Iron — ui/screens/LiftDetailModules.kt
//
// Lift detail modules: percentile card, rep bests, session log and warm-up plan.

package io.github.extracteddeath.pursuitiron.ui.screens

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
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.model.GymProfile
import io.github.extracteddeath.pursuitiron.model.LiftAnalyticsEngine
import io.github.extracteddeath.pursuitiron.model.LiftPercentileSummary
import io.github.extracteddeath.pursuitiron.model.LiftSessionLogEntry
import io.github.extracteddeath.pursuitiron.model.RepBucketStat
import io.github.extracteddeath.pursuitiron.model.TrainingPreferences
import io.github.extracteddeath.pursuitiron.model.WarmupPreset
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import io.github.extracteddeath.pursuitiron.model.formatLoadDisplay
import io.github.extracteddeath.pursuitiron.model.formatWeightDisplay
import io.github.extracteddeath.pursuitiron.ui.components.CircularScoreRing
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.InlineBarbellPlates
import io.github.extracteddeath.pursuitiron.ui.components.SegmentedPillBar
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatMedium
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatSmall
import kotlin.math.abs
import kotlin.math.roundToInt

@Composable
fun LiftPercentileCard(
    percentile: LiftPercentileSummary,
    prefs: TrainingPreferences,
    modifier: Modifier = Modifier,
) {
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.6f),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.25f)),
        modifier = modifier
            .fillMaxWidth()
            .testTag("lift_percentile_card"),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                CircularScoreRing(
                    fraction = percentile.percentile / 100f,
                    centerText = "${percentile.percentile}th",
                    size = 76.dp,
                    ringColor = MaterialTheme.colorScheme.primary,
                    trackColor = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.14f),
                )
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(
                        text = "STRENGTH PERCENTILE",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    Text(
                        text = "${percentile.tier} · ${"%.2f".format(percentile.bwRatio)}× BW",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                    )
                    Text(
                        text = "Est. 1RM ${formatWeightDisplay(percentile.e1rmLbs, prefs.weightUnit)} · Top ${100 - percentile.percentile + 1}% for your bodyweight",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                    )
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        text = "Progress to ${percentile.nextTier}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f),
                    )
                    Text(
                        text = "+${formatWeightDisplay(percentile.lbsToNextTier, prefs.weightUnit)} to go",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary,
                    )
                }
                LinearProgressIndicator(
                    progress = { percentile.progressToNext.coerceIn(0.05f, 1f) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(8.dp)
                        .clip(RoundedCornerShape(50)),
                    color = MaterialTheme.colorScheme.primary,
                    trackColor = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.14f),
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LiftWarmupCalculatorCard(
    exercise: WorkoutExercise,
    defaultWorkingWeightLbs: Int,
    activeGym: GymProfile?,
    prefs: TrainingPreferences,
    modifier: Modifier = Modifier,
) {
    val barWeight = activeGym?.barWeights?.barbellLbs ?: 45
    val initialWeight = remember(exercise.id, defaultWorkingWeightLbs) {
        defaultWorkingWeightLbs.coerceAtLeast(if (exercise.usesBarbell) barWeight + 20 else 25)
    }
    var workingWeightLbs by remember(exercise.id) { mutableIntStateOf(initialWeight) }
    var preset by remember(exercise.id, prefs.warmupPreset) { mutableStateOf(prefs.warmupPreset) }
    val step = if (prefs.plateRoundingStepLbs >= 5f) 5 else 5

    val warmups = remember(workingWeightLbs, barWeight, preset, prefs.includeBarOnlyWarmup, prefs.plateRoundingStepLbs, exercise.usesBarbell) {
        LiftAnalyticsEngine.calculateWarmups(
            workingWeightLbs = workingWeightLbs,
            barWeightLbs = barWeight,
            preset = preset,
            includeBarOnlyFirst = prefs.includeBarOnlyWarmup,
            roundingStepLbs = prefs.plateRoundingStepLbs,
            usesBarbell = exercise.usesBarbell,
        )
    }

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier
            .fillMaxWidth()
            .testTag("lift_warmup_calculator_card"),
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
                Column(modifier = Modifier.weight(1f)) {
                    Text("Warmup calculator", style = MaterialTheme.typography.titleMedium)
                    Text(
                        text = if (exercise.usesBarbell) {
                            "${activeGym?.name ?: "Gym"} · ${barWeight} lb bar"
                        } else {
                            "Auto-scaled ramp sets"
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(
                        onClick = { workingWeightLbs = (workingWeightLbs - step).coerceAtLeast(if (exercise.usesBarbell) barWeight else 10) },
                        modifier = Modifier.testTag("warmup_weight_minus"),
                    ) {
                        Icon(Icons.Filled.Remove, contentDescription = "Decrease working weight")
                    }
                    Text(
                        text = formatWeightDisplay(workingWeightLbs, prefs.weightUnit),
                        style = MonoStatMedium,
                        color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.widthIn(min = 64.dp),
                    )
                    IconButton(
                        onClick = { workingWeightLbs = (workingWeightLbs + step).coerceAtMost(995) },
                        modifier = Modifier.testTag("warmup_weight_plus"),
                    ) {
                        Icon(Icons.Filled.Add, contentDescription = "Increase working weight")
                    }
                }
            }

            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                WarmupPreset.entries.forEach { opt ->
                    FilterChip(
                        selected = preset == opt,
                        onClick = { preset = opt },
                        label = { Text(opt.label) },
                        modifier = Modifier.testTag("warmup_preset_${opt.name.lowercase()}"),
                    )
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                warmups.forEach { set ->
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f)),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                modifier = Modifier.weight(1f),
                            ) {
                                Surface(
                                    shape = CircleShape,
                                    color = MaterialTheme.colorScheme.primaryContainer,
                                    modifier = Modifier.size(26.dp),
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Text(
                                            text = "W${set.step}",
                                            style = MaterialTheme.typography.labelSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = MaterialTheme.colorScheme.primary,
                                        )
                                    }
                                }
                                Column {
                                    Text(set.label, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                                    Text(
                                        text = "${set.percentOfWorking}% · Rest ${set.restLabel}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                            Text(
                                text = "${formatWeightDisplay(set.weightLbs, prefs.weightUnit)} × ${set.reps}",
                                style = MonoStatSmall,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurface,
                            )
                        }
                    }
                }
            }

            if (exercise.usesBarbell) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = "WORKING LOAD PLATE BREAKDOWN",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    InlineBarbellPlates(
                        totalWeightLbs = workingWeightLbs,
                        barWeightLbs = barWeight,
                        platePairsOwned = activeGym?.platePairsOwned,
                        centered = true,
                    )
                }
            }
        }
    }
}

@Composable
fun LiftChartsSection(
    e1rmPoints: List<Pair<String, Float>>,
    volumePoints: List<Pair<String, Float>>,
    repBuckets: List<RepBucketStat>,
    trendDeltaLbs: Int,
    trendDeltaPct: Float,
    prefs: TrainingPreferences,
    modifier: Modifier = Modifier,
) {
    var chartMode by remember { mutableIntStateOf(0) } // 0=e1RM, 1=Volume, 2=Reps
    var selectedIdx by remember(chartMode, e1rmPoints.size) {
        mutableIntStateOf((if (chartMode == 1) volumePoints.lastIndex else e1rmPoints.lastIndex).coerceAtLeast(0))
    }

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier
            .fillMaxWidth()
            .testTag("lift_charts_card"),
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
                    Text("Performance analytics", style = MaterialTheme.typography.titleMedium)
                    Text(
                        text = when (chartMode) {
                            0 -> "Estimated 1RM trend (${if (trendDeltaLbs >= 0) "+" else ""}${formatWeightDisplay(trendDeltaLbs, prefs.weightUnit)} · ${"%.1f".format(trendDeltaPct)}%)"
                            1 -> "Total session tonnage across exposures"
                            else -> "Working sets distributed by rep range"
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            SegmentedPillBar(
                options = listOf("e1RM", "Volume", "Rep ranges"),
                selectedIndex = chartMode,
                onSelect = { chartMode = it },
                testTagPrefix = "lift_chart_mode",
            )

            when (chartMode) {
                0 -> {
                    val activePoint = e1rmPoints.getOrNull(selectedIdx) ?: e1rmPoints.lastOrNull()
                    if (activePoint != null) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = activePoint.first,
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Text(
                                text = "${formatWeightDisplay(activePoint.second.roundToInt(), prefs.weightUnit)} e1RM",
                                style = MonoStatMedium,
                                color = MaterialTheme.colorScheme.primary,
                            )
                        }
                    }
                    InteractiveLineChart(
                        points = e1rmPoints,
                        selectedIndex = selectedIdx,
                        lineColor = MaterialTheme.colorScheme.primary,
                        gridColor = MaterialTheme.colorScheme.outlineVariant,
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        e1rmPoints.forEachIndexed { idx, (label, _) ->
                            Text(
                                text = label,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = if (idx == selectedIdx) FontWeight.Bold else FontWeight.Normal,
                                color = if (idx == selectedIdx) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .clickable { selectedIdx = idx }
                                    .padding(horizontal = 4.dp, vertical = 4.dp),
                            )
                        }
                    }
                }

                1 -> {
                    val activePoint = volumePoints.getOrNull(selectedIdx) ?: volumePoints.lastOrNull()
                    if (activePoint != null) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = activePoint.first,
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Text(
                                text = formatWeightDisplay(activePoint.second.roundToInt(), prefs.weightUnit),
                                style = MonoStatMedium,
                                color = MaterialTheme.colorScheme.primary,
                            )
                        }
                    }
                    InteractiveBarChart(
                        points = volumePoints,
                        selectedIndex = selectedIdx,
                        onSelect = { selectedIdx = it },
                    )
                }

                else -> {
                    val maxSets = (repBuckets.maxOfOrNull { it.setsCount } ?: 1).coerceAtLeast(1)
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        repBuckets.forEach { bucket ->
                            val frac = bucket.setsCount.toFloat() / maxSets.toFloat()
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Text(
                                        text = "${bucket.label} reps",
                                        style = MaterialTheme.typography.bodySmall,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                    Text(
                                        text = "${bucket.setsCount} sets · ${formatWeightDisplay(bucket.volumeLbs, prefs.weightUnit)}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(10.dp)
                                        .clip(RoundedCornerShape(50))
                                        .background(MaterialTheme.colorScheme.surfaceContainerHighest),
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth(fraction = frac.coerceIn(0.03f, 1f))
                                            .height(10.dp)
                                            .clip(RoundedCornerShape(50))
                                            .background(MaterialTheme.colorScheme.primary),
                                    )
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
private fun InteractiveLineChart(
    points: List<Pair<String, Float>>,
    selectedIndex: Int,
    lineColor: Color,
    gridColor: Color,
) {
    if (points.size < 2) return
    val minVal = points.minOf { it.second } * 0.96f
    val maxVal = points.maxOf { it.second } * 1.03f
    val span = (maxVal - minVal).coerceAtLeast(1f)

    Canvas(
        modifier = Modifier
            .fillMaxWidth()
            .height(132.dp),
    ) {
        val w = size.width
        val h = size.height
        val padX = 14f
        val padY = 16f
        val plotW = (w - padX * 2).coerceAtLeast(1f)
        val plotH = (h - padY * 2).coerceAtLeast(1f)

        // Subtle horizontal guides
        for (i in 0..2) {
            val y = padY + plotH * (i / 2f)
            drawLine(
                color = gridColor.copy(alpha = 0.45f),
                start = Offset(padX, y),
                end = Offset(w - padX, y),
                strokeWidth = 1.2f,
            )
        }

        val coords = points.mapIndexed { idx, (_, value) ->
            val x = padX + plotW * (idx.toFloat() / (points.size - 1))
            val y = padY + plotH * (1f - ((value - minVal) / span))
            Offset(x, y)
        }

        val fillPath = Path().apply {
            moveTo(coords.first().x, h - padY)
            coords.forEach { lineTo(it.x, it.y) }
            lineTo(coords.last().x, h - padY)
            close()
        }
        drawPath(
            path = fillPath,
            brush = Brush.verticalGradient(
                colors = listOf(lineColor.copy(alpha = 0.28f), lineColor.copy(alpha = 0.02f)),
            ),
        )

        val linePath = Path().apply {
            moveTo(coords.first().x, coords.first().y)
            for (i in 1 until coords.size) lineTo(coords[i].x, coords[i].y)
        }
        drawPath(
            path = linePath,
            color = lineColor,
            style = Stroke(width = 5f, cap = StrokeCap.Round, join = StrokeJoin.Round),
        )

        coords.forEachIndexed { idx, pt ->
            val isSel = idx == selectedIndex
            drawCircle(
                color = if (isSel) lineColor else lineColor.copy(alpha = 0.55f),
                radius = if (isSel) 9f else 5f,
                center = pt,
            )
            if (isSel) {
                drawCircle(
                    color = lineColor.copy(alpha = 0.22f),
                    radius = 18f,
                    center = pt,
                )
            }
        }
    }
}

@Composable
private fun InteractiveBarChart(
    points: List<Pair<String, Float>>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
) {
    val maxVal = (points.maxOfOrNull { it.second } ?: 1f).coerceAtLeast(1f)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(142.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.Bottom,
    ) {
        points.forEachIndexed { idx, (label, value) ->
            val selected = idx == selectedIndex
            val barFrac = (value / maxVal).coerceIn(0.12f, 1f)
            Column(
                modifier = Modifier
                    .weight(1f)
                    .clickable { onSelect(idx) },
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Bottom,
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height((104 * barFrac).dp)
                        .clip(RoundedCornerShape(topStart = 10.dp, topEnd = 10.dp, bottomStart = 4.dp, bottomEnd = 4.dp))
                        .background(
                            if (selected) MaterialTheme.colorScheme.primary
                            else MaterialTheme.colorScheme.primary.copy(alpha = 0.35f),
                        ),
                )
                Spacer(modifier = Modifier.height(6.dp))
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                    color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LiftSessionHistoryList(
    sessions: List<LiftSessionLogEntry>,
    prefs: TrainingPreferences,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        sessions.forEach { session ->
            val drift = session.avgRirDrift ?: 0f
            val driftText = when {
                session.avgRirDrift == null -> "Not rated"
                abs(drift) < 0.2f -> "On target"
                drift > 0f -> "+${"%.1f".format(drift)} RIR easier"
                else -> "${"%.1f".format(drift)} RIR harder"
            }
            val (driftBg, driftFg) = when {
                session.avgRirDrift == null -> MaterialTheme.colorScheme.surfaceVariant to MaterialTheme.colorScheme.onSurfaceVariant
                abs(drift) < 0.2f -> extended.successContainer to extended.onSuccessContainer
                drift > 0f -> extended.amberContainer to extended.onAmberContainer
                else -> extended.dangerContainer to extended.onDangerContainer
            }

            Surface(
                shape = MaterialTheme.shapes.large,
                color = if (session.isToday) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.32f)
                else MaterialTheme.colorScheme.surfaceContainerLow,
                border = BorderStroke(
                    if (session.isToday) 1.5.dp else 1.dp,
                    if (session.isToday) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("lift_history_session_${session.id}"),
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
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Text(
                                    text = session.dateLabel,
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold,
                                )
                                if (session.hasPr) {
                                    Icon(
                                        imageVector = Icons.Filled.EmojiEvents,
                                        contentDescription = "PR session",
                                        tint = extended.onAmberContainer,
                                        modifier = Modifier.size(16.dp),
                                    )
                                }
                            }
                            Text(
                                text = "${session.sessionName} · Vol ${formatWeightDisplay(session.totalVolumeLbs, prefs.weightUnit)} · e1RM ${formatWeightDisplay(session.topE1rm, prefs.weightUnit)}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        ExpressiveChipBadge(
                            text = driftText,
                            containerColor = driftBg,
                            contentColor = driftFg,
                        )
                    }

                    session.sets.forEach { set ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 4.dp, vertical = 2.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.weight(1f),
                            ) {
                                Text(
                                    text = "S${set.setNumber}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.width(24.dp),
                                )
                                Text(
                                    text = "${formatLoadDisplay(set.loadLbs, prefs.weightUnit)} × ${set.reps}" + (set.rir?.let { " @ $it RIR" } ?: ""),
                                    style = MonoStatSmall,
                                    fontWeight = FontWeight.Medium,
                                )
                            }
                            if (set.prTypes.isNotEmpty()) {
                                FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                    set.prTypes.forEach { pr ->
                                        ExpressiveChipBadge(
                                            text = pr.shortBadge,
                                            containerColor = extended.amberContainer,
                                            contentColor = extended.onAmberContainer,
                                        )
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

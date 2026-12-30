// Pursuit Iron — ui/screens/LiftDetailModules.kt
//
// Lift detail modules: strength level, rep bests, session log and warm-up plan.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.ui.semantics.Role
import io.github.extracteddeath.pursuitiron.ui.LocalEffortScale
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
import io.github.extracteddeath.pursuitiron.engine.levelOf
import io.github.extracteddeath.pursuitiron.engine.missingText
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.ui.components.chosen
import iron.shared.StrengthView
import io.github.extracteddeath.pursuitiron.model.formatRestDuration
import androidx.compose.runtime.LaunchedEffect
import iron.shared.WarmupPlan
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

/** This lift's level from the engine, or what is still needed to show one. */
@Composable
fun LiftLevelCard(strength: StrengthView?, exercise: WorkoutExercise, prefs: TrainingPreferences, modifier: Modifier = Modifier) {
    val level = strength?.levelOf(exercise)
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.6f),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.25f)),
        modifier = modifier.fillMaxWidth().testTag("lift_level_card"),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (level == null) {
                Text(
                    if (strength != null && !strength.needsBodyWeight && !strength.needsSex) "No strength level for this lift yet. Levels cover the main barbell lifts and close dumbbell versions, once logged."
                    else strength.missingText(),
                    style = MaterialTheme.typography.bodyMedium,
                )
                return@Column
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                CircularScoreRing(
                    fraction = level.score / 100f, centerText = "${level.score}", size = 76.dp,
                    ringColor = MaterialTheme.colorScheme.primary,
                    trackColor = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.14f),
                )
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text("STRENGTH LEVEL", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                    Text(level.level + (level.ratio?.let { " · ${"%.2f".format(it)}× bodyweight" } ?: ""), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Text(
                        "Est. 1RM ${formatWeightDisplay(level.load, prefs.weightUnit)}" + (level.related?.let { " · read as $it" } ?: ""),
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
            val toGo = level.toGo
            if (level.nextLevel != null && toGo != null) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Progress to ${level.nextLevel}", style = MaterialTheme.typography.labelSmall)
                    Text("+${formatWeightDisplay(toGo, prefs.weightUnit)} to go", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary)
                }
                LinearProgressIndicator(
                    progress = { level.within },
                    modifier = Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(50)),
                    color = MaterialTheme.colorScheme.primary,
                    trackColor = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.14f),
                )
            } else Text("Top level reached.", style = MaterialTheme.typography.bodySmall)
            Text("A benchmark by bodyweight, sex and age, not a ranking against other people.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** Asks the engine for warm-ups to a working weight (null: just the weights to pick from). */
/** The engine's records and trend for a lift, or null when it has none. */
typealias LiftInfoLookup = suspend (WorkoutExercise) -> iron.shared.LiftInfo?

typealias WarmupLookup = suspend (WorkoutExercise, Double?, WarmupPreset) -> WarmupPlan?

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LiftWarmupCalculatorCard(
    exercise: WorkoutExercise,
    /** The lift's own weight to start from, or null when it has none yet. */
    startingLoadLbs: Double?,
    activeGym: GymProfile?,
    prefs: TrainingPreferences,
    warmups: WarmupLookup,
    modifier: Modifier = Modifier,
) {
    var load by remember(exercise.id) { mutableStateOf(startingLoadLbs) }
    var preset by remember(exercise.id, prefs.warmupPreset) { mutableStateOf(prefs.warmupPreset) }
    var plan by remember(exercise.id, activeGym) { mutableStateOf<WarmupPlan?>(null) }
    var ready by remember(exercise.id, activeGym) { mutableStateOf(false) }
    LaunchedEffect(exercise.id, activeGym, load, preset, prefs.includeBarOnlyWarmup) {
        plan = warmups(exercise, load, preset)
        ready = true
    }
    val loads = plan?.loads.orEmpty()
    val shown = load?.let { l -> loads.lastOrNull { it <= l } ?: loads.firstOrNull() }
    val lighter = shown?.let { s -> loads.lastOrNull { it < s } }
    val heavier = if (shown == null) loads.getOrNull(loads.size / 4) else loads.firstOrNull { it > shown }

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
                    Text("Warm-up calculator", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
                    Text(
                        text = plan?.bar?.let { "${activeGym?.name ?: "Gym"} · ${formatLoadDisplay(it, prefs.weightUnit)} bar" } ?: "Rounded to your gym's weights",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(
                        onClick = { load = lighter },
                        enabled = lighter != null,
                        modifier = Modifier.testTag("warmup_weight_minus"),
                    ) {
                        Icon(Icons.Filled.Remove, contentDescription = "Decrease working weight")
                    }
                    Text(
                        text = shown?.let { formatLoadDisplay(it, prefs.weightUnit) } ?: "—",
                        style = MonoStatMedium,
                        color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.widthIn(min = 64.dp),
                    )
                    IconButton(
                        onClick = { load = heavier },
                        enabled = heavier != null,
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
                val sets = plan?.sets.orEmpty()
                if (ready && sets.isEmpty()) Text(
                    text = when {
                        plan == null -> "No weights are set up for this lift at this gym."
                        shown == null -> "Tap + to pick your working weight."
                        else -> "No lighter weight here, so no warm-up sets."
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                sets.forEachIndexed { n, set ->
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
                                            text = "W${n + 1}",
                                            style = MaterialTheme.typography.labelSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = MaterialTheme.colorScheme.primary,
                                        )
                                    }
                                }
                                Column {
                                    Text(when (set.step) { "empty_bar" -> "Empty bar"; "primer" -> "Primer set"; else -> "Ramp set" }, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                                    Text(
                                        text = "${set.percent}% · Rest ${formatRestDuration(set.restSeconds)}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                            Text(
                                text = "${formatLoadDisplay(set.load, prefs.weightUnit)} × ${set.reps}",
                                style = MonoStatSmall,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurface,
                            )
                        }
                    }
                }
            }

            val bar = plan?.bar
            if (bar != null && shown != null) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = "WORKING LOAD PLATE BREAKDOWN",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    InlineBarbellPlates(
                        totalWeightLbs = shown.roundToInt(),
                        barWeightLbs = bar.roundToInt(),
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
                    Text("Performance analytics", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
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
                                    .clickable(role = Role.Button) { selectedIdx = idx }.chosen(idx == selectedIdx)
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
                    .clickable(role = Role.Button) { onSelect(idx) }.chosen(selected),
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
    val scale = LocalEffortScale.current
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
                drift > 0f -> "+${"%.1f".format(drift)} ${scale.label} easier"
                else -> "${"%.1f".format(drift)} ${scale.label} harder"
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
                                text = "${session.sessionName} · Vol ${formatWeightDisplay(session.totalVolumeLbs, prefs.weightUnit)}" + if (session.topE1rm > 0) " · e1RM ${formatWeightDisplay(session.topE1rm, prefs.weightUnit)}" else "",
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
                                    text = "${formatLoadDisplay(set.loadLbs, prefs.weightUnit)} × ${set.reps}" + (set.rir?.let { " @ ${scale.named(it)}" } ?: ""),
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

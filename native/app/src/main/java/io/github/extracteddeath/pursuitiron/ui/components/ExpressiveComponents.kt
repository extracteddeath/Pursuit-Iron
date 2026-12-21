// Pursuit Iron — ui/components/ExpressiveComponents.kt
//
// Shared Material 3 Expressive building blocks: wavy progress, plate strip,
// grouped cards, steppers, chips and section headers used across all screens.

package io.github.extracteddeath.pursuitiron.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularWavyProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearWavyProgressIndicator
import androidx.compose.material3.MaterialShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.toShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.MilitaryTech
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.SplitButtonDefaults
import androidx.compose.material3.SplitButtonLayout
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.graphicsLayer
import io.github.extracteddeath.pursuitiron.model.WeeklyMuscleVolume
import io.github.extracteddeath.pursuitiron.model.calculateInventoryBarbellPlates
import io.github.extracteddeath.pursuitiron.model.formatPlatesPerSide
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitMotion
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatSmall
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import kotlinx.coroutines.delay

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun WavyExpressiveProgressBar(
    progress: Float,
    modifier: Modifier = Modifier,
    height: Dp = 10.dp,
    activeColor: Color = MaterialTheme.colorScheme.primary,
    trackColor: Color = MaterialTheme.colorScheme.surfaceContainerHighest,
) {
    val motion = LocalPursuitMotion.current
    val animatedProgress by animateFloatAsState(
        targetValue = progress.coerceIn(0f, 1f),
        animationSpec = motion.defaultSpatial(),
        label = "wavyProgress",
    )
    val strokePx = with(LocalDensity.current) { (height * 0.42f).coerceIn(3.dp, 5.dp).toPx() }
    val stroke = Stroke(width = strokePx, cap = StrokeCap.Round, join = StrokeJoin.Round)

    LinearWavyProgressIndicator(
        progress = { animatedProgress },
        modifier = modifier
            .fillMaxWidth()
            .height(height.coerceAtLeast(10.dp)),
        color = activeColor,
        trackColor = trackColor,
        stroke = stroke,
        trackStroke = stroke,
        wavelength = 22.dp,
        amplitude = { value ->
            if (motion.comfortMode || value <= 0.02f || value >= 0.99f) 0f else 1f
        },
    )
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun CookieBadge(
    modifier: Modifier = Modifier,
    size: Dp = 48.dp,
    containerColor: Color = MaterialTheme.colorScheme.primaryContainer,
    content: @Composable () -> Unit,
) {
    Box(
        modifier = modifier
            .size(size)
            .clip(MaterialShapes.Cookie9Sided.toShape())
            .background(containerColor),
        contentAlignment = Alignment.Center,
    ) {
        content()
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun PrBurstBadge(
    modifier: Modifier = Modifier,
    size: Dp = 42.dp,
    containerColor: Color = LocalPursuitColors.current.amberContainer,
    content: @Composable () -> Unit,
) {
    Box(
        modifier = modifier
            .size(size)
            .clip(MaterialShapes.SoftBurst.toShape())
            .background(containerColor),
        contentAlignment = Alignment.Center,
    ) {
        content()
    }
}

@Composable
fun SegmentedPillBar(
    options: List<String>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
    testTagPrefix: String,
    modifier: Modifier = Modifier,
) {
    val motion = LocalPursuitMotion.current
    val haptics = rememberPursuitHaptics()
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(3.dp),
    ) {
        options.forEachIndexed { index, label ->
            val selected = index == selectedIndex
            val isFirst = index == 0
            val isLast = index == options.lastIndex

            val startRadius by animateDpAsState(
                targetValue = when {
                    selected -> 24.dp
                    isFirst -> 24.dp
                    else -> 8.dp
                },
                animationSpec = motion.fastSpatial(),
                label = "segStart_$index",
            )
            val endRadius by animateDpAsState(
                targetValue = when {
                    selected -> 24.dp
                    isLast -> 24.dp
                    else -> 8.dp
                },
                animationSpec = motion.fastSpatial(),
                label = "segEnd_$index",
            )
            val pillColor by animateColorAsState(
                targetValue = if (selected) {
                    MaterialTheme.colorScheme.primary
                } else {
                    MaterialTheme.colorScheme.surfaceContainerHigh
                },
                animationSpec = motion.effects(),
                label = "segPillBg_$index",
            )
            val labelColor by animateColorAsState(
                targetValue = if (selected) {
                    MaterialTheme.colorScheme.onPrimary
                } else {
                    MaterialTheme.colorScheme.onSurfaceVariant
                },
                animationSpec = motion.effects(),
                label = "segPillFg_$index",
            )
            Surface(
                onClick = {
                    if (!selected) haptics.tick()
                    onSelect(index)
                },
                shape = RoundedCornerShape(
                    topStart = startRadius,
                    bottomStart = startRadius,
                    topEnd = endRadius,
                    bottomEnd = endRadius,
                ),
                color = pillColor,
                modifier = Modifier
                    .weight(if (selected) 1.08f else 1f)
                    .minimumInteractiveComponentSize()
                    .testTag("${testTagPrefix}_$index"),
            ) {
                Box(
                    modifier = Modifier.padding(vertical = 11.dp, horizontal = 8.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = label,
                        style = MaterialTheme.typography.labelMedium,
                        color = labelColor,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}

@Composable
fun InlineBarbellPlates(
    totalWeightLbs: Int,
    barWeightLbs: Int = 45,
    platePairsOwned: Map<Double, Int>? = null,
    modifier: Modifier = Modifier,
    centered: Boolean = false,
    showSummaryText: Boolean = true,
) {
    val extended = LocalPursuitColors.current
    val result = calculateInventoryBarbellPlates(
        totalWeightLbs = totalWeightLbs,
        barWeightLbs = barWeightLbs,
        platePairsOwned = platePairsOwned,
    )
    val plates = result.platesPerSide
    val textColor = MaterialTheme.colorScheme.onSurfaceVariant
    val barColor = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.55f)
    val deltaStr = if (result.deltaFromTargetLbs > 0) "+${result.deltaFromTargetLbs} lb" else "${result.deltaFromTargetLbs} lb"

    if (centered) {
        Column(
            modifier = modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            BarbellSleeveCanvas(
                plates = plates,
                barColor = barColor,
                large = true,
                modifier = Modifier.fillMaxWidth().height(84.dp),
            )
            if (showSummaryText) {
                Text(
                    text = if (plates.isEmpty()) "Bar only" else formatPlatesPerSide(plates) + " per side",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
            }
            if (!result.isExact) {
                Surface(
                    shape = RoundedCornerShape(50),
                    color = extended.amberContainer,
                ) {
                    Text(
                        text = "Closest loadable: ${result.loadedTotalLbs} lb ($deltaStr)",
                        style = MaterialTheme.typography.labelSmall,
                        color = extended.onAmberContainer,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp),
                    )
                }
            }
        }
    } else {
        Column(
            modifier = modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                BarbellSleeveCanvas(
                    plates = plates,
                    barColor = barColor,
                    large = false,
                    modifier = Modifier.width(136.dp).height(38.dp),
                )
                if (showSummaryText) {
                    Text(
                        text = if (plates.isEmpty()) "bar only" else "${formatPlatesPerSide(plates)} / side",
                        style = MaterialTheme.typography.bodySmall,
                        color = textColor,
                        fontWeight = FontWeight.Medium,
                    )
                }
            }
            if (!result.isExact) {
                Text(
                    text = "Closest loadable: ${result.loadedTotalLbs} lb ($deltaStr)",
                    style = MaterialTheme.typography.labelSmall,
                    color = extended.amberAccent,
                    fontWeight = FontWeight.Medium,
                )
            }
        }
    }
}

@Composable
private fun BarbellSleeveCanvas(
    plates: List<Double>,
    barColor: Color,
    large: Boolean = false,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    Canvas(modifier = modifier) {
        val midY = size.height / 2f
        val barH = if (large) 9.dp.toPx() else 6.dp.toPx()
        val collarW = if (large) 10.dp.toPx() else 6.dp.toPx()
        val collarH = if (large) 26.dp.toPx() else 16.dp.toPx()
        val gap = if (large) 4.dp.toPx() else 2.5.dp.toPx()
        val corner = if (large) 4.dp.toPx() else 2.5.dp.toPx()
        val startPad = if (large) 8.dp.toPx() else 0f
        val endPad = if (large) 8.dp.toPx() else 2.dp.toPx()

        // Compute ideal plate widths (chunky Olympic proportions)
        val rawSpecs = plates.map { plate ->
            when (plate) {
                45.0 -> Triple(0.94f, if (large) 22.dp.toPx() else 11.dp.toPx(), extended.plate45)
                35.0 -> Triple(0.84f, if (large) 19.dp.toPx() else 9.5.dp.toPx(), extended.plate35)
                25.0 -> Triple(0.72f, if (large) 16.dp.toPx() else 8.5.dp.toPx(), extended.plate25)
                10.0 -> Triple(0.54f, if (large) 13.dp.toPx() else 7.dp.toPx(), extended.plate10)
                5.0 -> Triple(0.42f, if (large) 11.dp.toPx() else 6.dp.toPx(), extended.plate10.copy(alpha = 0.85f))
                else -> Triple(0.32f, if (large) 9.dp.toPx() else 5.dp.toPx(), extended.amberAccent)
            }
        }

        val collarX = if (large) size.width * 0.22f else size.width * 0.20f
        val sleeveStart = collarX + collarW + gap
        val availSleeve = (size.width - sleeveStart - endPad - 8.dp.toPx()).coerceAtLeast(1f)
        val totalPlatesW = rawSpecs.sumOf { it.second.toDouble() }.toFloat() + (rawSpecs.size - 1).coerceAtLeast(0) * gap
        val scale = if (totalPlatesW > availSleeve && totalPlatesW > 0f) availSleeve / totalPlatesW else 1f

        // Bar shaft
        drawRoundRect(
            color = barColor,
            topLeft = Offset(startPad, midY - barH / 2f),
            size = Size((size.width - startPad - endPad).coerceAtLeast(1f), barH),
            cornerRadius = CornerRadius(barH / 2f),
        )
        // Collar
        drawRoundRect(
            color = barColor.copy(alpha = 0.92f),
            topLeft = Offset(collarX, midY - collarH / 2f),
            size = Size(collarW, collarH),
            cornerRadius = CornerRadius(corner * 0.7f),
        )

        var x = sleeveStart
        rawSpecs.forEach { (hFrac, rawW, c) ->
            val pH = size.height * hFrac
            val pW = (rawW * scale).coerceAtLeast(if (large) 6.dp.toPx() else 3.dp.toPx())
            if (x + pW <= size.width - endPad) {
                drawRoundRect(
                    color = c,
                    topLeft = Offset(x, midY - pH / 2f),
                    size = Size(pW, pH),
                    cornerRadius = CornerRadius(corner),
                )
                x += pW + gap * scale
            }
        }
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun CircularScoreRing(
    fraction: Float,
    centerText: String,
    modifier: Modifier = Modifier,
    size: Dp = 76.dp,
    ringColor: Color = MaterialTheme.colorScheme.primary,
    trackColor: Color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.16f),
) {
    val motion = LocalPursuitMotion.current
    val animatedFraction by animateFloatAsState(
        targetValue = fraction.coerceIn(0f, 1f),
        animationSpec = motion.defaultSpatial(),
        label = "scoreRingSweep",
    )
    val strokePx = with(LocalDensity.current) { 5.5.dp.toPx() }
    val stroke = Stroke(width = strokePx, cap = StrokeCap.Round, join = StrokeJoin.Round)
    Box(
        modifier = modifier.size(size),
        contentAlignment = Alignment.Center,
    ) {
        CircularWavyProgressIndicator(
            progress = { animatedFraction },
            modifier = Modifier.matchParentSize(),
            color = ringColor,
            trackColor = trackColor,
            stroke = stroke,
            trackStroke = stroke,
            wavelength = 20.dp,
            amplitude = { value ->
                if (motion.comfortMode || value <= 0.02f || value >= 0.99f) 0f else 0.7f
            },
        )
        Text(
            text = centerText,
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onPrimaryContainer,
        )
    }
}

@Composable
fun WeeklySetsVolumeCard(
    title: String,
    subtitle: String,
    volumes: List<WeeklyMuscleVolume>,
    showTodaySplit: Boolean,
    footerText: String,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val directColor = MaterialTheme.colorScheme.primary
    val creditedColor = extended.amberAccent
    val trackColor = MaterialTheme.colorScheme.surfaceContainerHighest
    val tickColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.65f)

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            volumes.forEach { vol ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Text(
                        text = vol.muscle,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.width(86.dp),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Canvas(
                        modifier = Modifier
                            .weight(1f)
                            .height(10.dp),
                    ) {
                        val h = size.height
                        val totalScale = vol.maxScale.toFloat()
                        drawRoundRect(
                            color = trackColor,
                            size = size,
                            cornerRadius = CornerRadius(h / 2f),
                        )
                        val directW = (vol.directSets / totalScale).coerceIn(0f, 1f) * size.width
                        val creditedW = ((vol.directSets + vol.creditedSets) / totalScale).coerceIn(0f, 1f) * size.width

                        if (creditedW > directW) {
                            drawRoundRect(
                                color = creditedColor.copy(alpha = 0.7f),
                                size = Size(creditedW, h),
                                cornerRadius = CornerRadius(h / 2f),
                            )
                        }
                        if (directW > 0f) {
                            drawRoundRect(
                                color = directColor,
                                size = Size(directW, h),
                                cornerRadius = CornerRadius(h / 2f),
                            )
                        }
                        if (showTodaySplit && vol.todayAddedSets > 0) {
                            val todayW = (vol.todayAddedSets / totalScale) * size.width
                            drawRoundRect(
                                color = directColor.copy(alpha = 0.45f),
                                topLeft = Offset((directW - todayW).coerceAtLeast(0f), 0f),
                                size = Size(todayW, h),
                                cornerRadius = CornerRadius(h / 2f),
                            )
                        }

                        // MEV tick
                        val tickX = (vol.mevTarget / totalScale).coerceIn(0f, 1f) * size.width
                        drawLine(
                            color = tickColor,
                            start = Offset(tickX, -2.dp.toPx()),
                            end = Offset(tickX, h + 2.dp.toPx()),
                            strokeWidth = 1.5.dp.toPx(),
                        )
                    }

                    val rightLabel = if (showTodaySplit) {
                        "${vol.directSets} ·+${vol.todayAddedSets}"
                    } else if (vol.creditedSets > 0) {
                        "${vol.directSets} +${vol.creditedSets}"
                    } else {
                        "${vol.directSets}"
                    }
                    Text(
                        text = rightLabel,
                        style = MonoStatSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.width(52.dp),
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                LegendSwatch(color = directColor, label = "Direct")
                LegendSwatch(color = creditedColor.copy(alpha = 0.75f), label = "Credited")
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .width(2.dp)
                            .height(10.dp)
                            .background(tickColor),
                    )
                    Text(
                        text = "MEV",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            Text(
                text = footerText,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun LegendSwatch(color: Color, label: String) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Box(
            modifier = Modifier
                .size(8.dp)
                .clip(CircleShape)
                .background(color),
        )
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
fun SparklineCanvas(
    points: List<Float>,
    lineColor: Color,
    modifier: Modifier = Modifier,
) {
    Box(
        modifier = modifier.drawWithCache {
            val strokeW = 2.5.dp.toPx()
            val path = Path()
            if (points.size >= 2) {
                val min = points.minOrNull() ?: 0f
                val max = points.maxOrNull() ?: 1f
                val range = (max - min).coerceAtLeast(1f)
                val stepX = size.width / (points.size - 1)
                points.forEachIndexed { idx, value ->
                    val x = idx * stepX
                    val y = size.height - ((value - min) / range) * (size.height * 0.8f) - size.height * 0.1f
                    if (idx == 0) path.moveTo(x, y) else path.lineTo(x, y)
                }
            }
            onDrawBehind {
                if (points.size >= 2) {
                    drawPath(
                        path = path,
                        color = lineColor,
                        style = Stroke(width = strokeW, cap = StrokeCap.Round, join = StrokeJoin.Round),
                    )
                }
            }
        },
    )
}

@Composable
fun E1rmAreaChart(
    series: List<Int>,
    goalLbs: Int,
    modifier: Modifier = Modifier,
) {
    val lineColor = MaterialTheme.colorScheme.primary
    val gridColor = MaterialTheme.colorScheme.outlineVariant
    val dotFill = MaterialTheme.colorScheme.surface
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(116.dp)
            .drawWithCache {
                if (series.size < 2) {
                    return@drawWithCache onDrawBehind {}
                }
                val minVal = (series.minOrNull() ?: 0) - 10
                val maxVal = maxOf(series.maxOrNull() ?: 100, goalLbs) + 10
                val range = (maxVal - minVal).coerceAtLeast(1)
                val goalY = size.height - ((goalLbs - minVal).toFloat() / range) * (size.height * 0.82f) - size.height * 0.08f
                val stepX = size.width / (series.size - 1)
                val linePath = Path()
                val areaPath = Path()
                val coords = series.mapIndexed { i, v ->
                    val x = i * stepX
                    val y = size.height - ((v - minVal).toFloat() / range) * (size.height * 0.82f) - size.height * 0.08f
                    Offset(x, y)
                }
                coords.forEachIndexed { idx, pt ->
                    if (idx == 0) {
                        linePath.moveTo(pt.x, pt.y)
                        areaPath.moveTo(pt.x, size.height)
                        areaPath.lineTo(pt.x, pt.y)
                    } else {
                        linePath.lineTo(pt.x, pt.y)
                        areaPath.lineTo(pt.x, pt.y)
                    }
                }
                areaPath.lineTo(coords.last().x, size.height)
                areaPath.close()

                val gradient = Brush.verticalGradient(
                    listOf(lineColor.copy(alpha = 0.34f), Color.Transparent),
                )
                val dashEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 8f))
                val gridStrokeW = 1.dp.toPx()
                val goalStrokeW = 1.5.dp.toPx()
                val lineStrokeW = 2.5.dp.toPx()
                val dotStrokeW = 1.8.dp.toPx()
                val haloRadius = 9.dp.toPx()
                val latestRadius = 4.5.dp.toPx()
                val dotRadius = 3.5.dp.toPx()

                onDrawBehind {
                    listOf(0.25f, 0.5f, 0.75f).forEach { frac ->
                        val gy = size.height * frac
                        drawLine(
                            color = gridColor.copy(alpha = 0.45f),
                            start = Offset(0f, gy),
                            end = Offset(size.width, gy),
                            strokeWidth = gridStrokeW,
                        )
                    }
                    drawLine(
                        color = gridColor,
                        start = Offset(0f, goalY),
                        end = Offset(size.width, goalY),
                        strokeWidth = goalStrokeW,
                        pathEffect = dashEffect,
                    )
                    drawPath(path = areaPath, brush = gradient)
                    drawPath(
                        path = linePath,
                        color = lineColor,
                        style = Stroke(width = lineStrokeW, cap = StrokeCap.Round, join = StrokeJoin.Round),
                    )
                    coords.forEachIndexed { idx, pt ->
                        if (idx == coords.lastIndex) {
                            drawCircle(color = lineColor.copy(alpha = 0.22f), radius = haloRadius, center = pt)
                            drawCircle(color = lineColor, radius = latestRadius, center = pt)
                        } else {
                            drawCircle(color = dotFill, radius = dotRadius, center = pt)
                            drawCircle(color = lineColor, radius = dotRadius, center = pt, style = Stroke(width = dotStrokeW))
                        }
                    }
                }
            },
    )
}

@Composable
fun ExpressiveChipBadge(
    text: String,
    containerColor: Color = MaterialTheme.colorScheme.primaryContainer,
    contentColor: Color = MaterialTheme.colorScheme.onPrimaryContainer,
    modifier: Modifier = Modifier,
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(50),
        color = containerColor,
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall,
            color = contentColor,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
            maxLines = 1,
        )
    }
}

@Composable
fun ActionListRow(
    badgeText: String?,
    icon: ImageVector?,
    title: String,
    subtitle: String,
    trailingText: String,
    onClick: () -> Unit,
    testTag: String,
    badgeContainer: Color = MaterialTheme.colorScheme.surfaceVariant,
    badgeContent: Color = MaterialTheme.colorScheme.onSurfaceVariant,
    shape: Shape = MaterialTheme.shapes.large,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        shape = shape,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = modifier
            .fillMaxWidth()
            .testTag(testTag),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = badgeContainer,
                modifier = Modifier.size(40.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    if (icon != null) {
                        Icon(
                            imageVector = icon,
                            contentDescription = null,
                            tint = badgeContent,
                            modifier = Modifier.size(20.dp),
                        )
                    } else if (badgeText != null) {
                        Text(
                            text = badgeText,
                            style = MaterialTheme.typography.labelMedium,
                            color = badgeContent,
                        )
                    }
                }
            }
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Text(
                text = trailingText,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.primary,
            )
        }
    }
}

enum class ExpressiveBadgeShape {
    Cookie9,
    SoftBurst,
    Clover4,
    Sunny,
    Pill,
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun MorphingShapeBadge(
    badgeShape: ExpressiveBadgeShape,
    modifier: Modifier = Modifier,
    size: Dp = 44.dp,
    containerColor: Color = MaterialTheme.colorScheme.primaryContainer,
    active: Boolean = false,
    onClick: (() -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    val motion = LocalPursuitMotion.current
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = when {
            motion.comfortMode -> 1f
            pressed -> 0.91f
            active -> 1.05f
            else -> 1f
        },
        animationSpec = motion.fastSpatial(),
        label = "morphBadgeScale",
    )
    val rotation by animateFloatAsState(
        targetValue = if (!motion.comfortMode && active) 8f else 0f,
        animationSpec = motion.defaultSpatial(),
        label = "morphBadgeRot",
    )
    val shape: Shape = when (badgeShape) {
        ExpressiveBadgeShape.Cookie9 -> MaterialShapes.Cookie9Sided.toShape()
        ExpressiveBadgeShape.SoftBurst -> MaterialShapes.SoftBurst.toShape()
        ExpressiveBadgeShape.Clover4 -> MaterialShapes.Clover4Leaf.toShape()
        ExpressiveBadgeShape.Sunny -> MaterialShapes.Sunny.toShape()
        ExpressiveBadgeShape.Pill -> MaterialShapes.Pill.toShape()
    }
    val clickMod = if (onClick != null) {
        Modifier
            .minimumInteractiveComponentSize()
            .clickable(
                interactionSource = interactionSource,
                indication = null,
                onClick = onClick,
            )
    } else {
        Modifier
    }
    Box(
        modifier = modifier
            .then(clickMod)
            .size(size)
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
                rotationZ = rotation
            }
            .clip(shape)
            .background(containerColor),
        contentAlignment = Alignment.Center,
    ) {
        content()
    }
}

@Composable
fun AnimatedStatText(
    text: String,
    style: TextStyle,
    color: Color = MaterialTheme.colorScheme.onSurface,
    modifier: Modifier = Modifier,
) {
    val motion = LocalPursuitMotion.current
    if (motion.comfortMode) {
        Text(
            text = text,
            style = style,
            color = color,
            modifier = modifier,
            maxLines = 1,
        )
        return
    }
    AnimatedContent(
        targetState = text,
        transitionSpec = {
            (slideInVertically(tween(180)) { it / 3 } + fadeIn(tween(160)))
                .togetherWith(slideOutVertically(tween(150)) { -it / 3 } + fadeOut(tween(120)))
        },
        modifier = modifier,
        label = "animatedStat",
    ) { value ->
        Text(
            text = value,
            style = style,
            color = color,
            maxLines = 1,
        )
    }
}

data class SplitMenuAction(
    val label: String,
    val icon: ImageVector? = null,
    val testTag: String? = null,
    val onClick: () -> Unit,
)

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun ExpressiveSplitActionButton(
    label: String,
    onPrimaryClick: () -> Unit,
    menuActions: List<SplitMenuAction>,
    modifier: Modifier = Modifier,
    leadingIcon: ImageVector? = null,
    primaryTestTag: String? = null,
    menuTestTag: String? = null,
    containerColor: Color = MaterialTheme.colorScheme.primary,
    contentColor: Color = MaterialTheme.colorScheme.onPrimary,
) {
    val haptics = rememberPursuitHaptics()
    var expanded by remember { mutableStateOf(false) }

    Box(modifier = modifier) {
        SplitButtonLayout(
            leadingButton = {
                SplitButtonDefaults.LeadingButton(
                    onClick = {
                        haptics.confirm()
                        onPrimaryClick()
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = containerColor,
                        contentColor = contentColor,
                    ),
                    contentPadding = PaddingValues(horizontal = 18.dp, vertical = 10.dp),
                    modifier = (if (primaryTestTag != null) Modifier.testTag(primaryTestTag) else Modifier)
                        .minimumInteractiveComponentSize(),
                ) {
                    if (leadingIcon != null) {
                        Icon(
                            imageVector = leadingIcon,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp),
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                    }
                    Text(
                        text = label,
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                    )
                }
            },
            trailingButton = {
                SplitButtonDefaults.TrailingButton(
                    checked = expanded,
                    onCheckedChange = {
                        haptics.tick()
                        expanded = it
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = containerColor,
                        contentColor = contentColor,
                    ),
                    modifier = (if (menuTestTag != null) Modifier.testTag(menuTestTag) else Modifier)
                        .minimumInteractiveComponentSize(),
                ) {
                    val rot by animateFloatAsState(
                        targetValue = if (expanded) 180f else 0f,
                        animationSpec = LocalPursuitMotion.current.fastSpatial(),
                        label = "splitChevronRot",
                    )
                    Icon(
                        imageVector = Icons.Rounded.KeyboardArrowDown,
                        contentDescription = "More actions",
                        modifier = Modifier
                            .size(20.dp)
                            .graphicsLayer { rotationZ = rot },
                    )
                }
            },
        )
        DropdownMenu(
            expanded = expanded,
            onDismissRequest = { expanded = false },
            shape = RoundedCornerShape(18.dp),
            containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
        ) {
            menuActions.forEach { action ->
                DropdownMenuItem(
                    text = {
                        Text(
                            text = action.label,
                            style = MaterialTheme.typography.labelLarge,
                        )
                    },
                    leadingIcon = action.icon?.let { icon ->
                        {
                            Icon(
                                imageVector = icon,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(18.dp),
                            )
                        }
                    },
                    onClick = {
                        haptics.tick()
                        expanded = false
                        action.onClick()
                    },
                    modifier = if (action.testTag != null) Modifier.testTag(action.testTag) else Modifier,
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun WavyRestCountdownArc(
    remainingSeconds: Int,
    totalSeconds: Int,
    centerText: String,
    modifier: Modifier = Modifier,
    size: Dp = 44.dp,
    activeColor: Color = MaterialTheme.colorScheme.primary,
    trackColor: Color = MaterialTheme.colorScheme.surfaceContainerHighest,
) {
    val motion = LocalPursuitMotion.current
    val frac = if (totalSeconds > 0) (remainingSeconds.toFloat() / totalSeconds).coerceIn(0f, 1f) else 0f
    val animFrac by animateFloatAsState(
        targetValue = frac,
        animationSpec = motion.defaultSpatial(),
        label = "restArcFrac",
    )
    val strokePx = with(LocalDensity.current) { 3.5.dp.toPx() }
    val stroke = Stroke(width = strokePx, cap = StrokeCap.Round, join = StrokeJoin.Round)
    Box(
        modifier = modifier.size(size),
        contentAlignment = Alignment.Center,
    ) {
        CircularWavyProgressIndicator(
            progress = { animFrac },
            modifier = Modifier.matchParentSize(),
            color = activeColor,
            trackColor = trackColor,
            stroke = stroke,
            trackStroke = stroke,
            wavelength = 14.dp,
            amplitude = { value ->
                if (motion.comfortMode || value <= 0.03f || value >= 0.99f) 0f else 0.75f
            },
        )
        Text(
            text = centerText,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
        )
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun PrCelebrationBurstOverlay(
    visible: Boolean,
    liftName: String,
    badgeText: String,
    valueLabel: String,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    eventKey: Any? = null,
) {
    val haptics = rememberPursuitHaptics()
    val motion = LocalPursuitMotion.current
    val extended = LocalPursuitColors.current

    LaunchedEffect(visible, eventKey) {
        if (visible) {
            haptics.confirm()
            delay(110)
            haptics.tick()
            delay(2800)
            onDismiss()
        }
    }

    AnimatedVisibility(
        visible = visible,
        enter = if (motion.comfortMode) {
            fadeIn(tween(150))
        } else {
            slideInVertically(tween(280)) { -it } + scaleIn(initialScale = 0.86f) + fadeIn(tween(180))
        },
        exit = slideOutVertically(tween(200)) { -it / 2 } + scaleOut(targetScale = 0.9f) + fadeOut(tween(180)),
        modifier = modifier,
    ) {
        Surface(
            onClick = onDismiss,
            shape = RoundedCornerShape(28.dp),
            color = extended.amberContainer,
            contentColor = extended.onAmberContainer,
            shadowElevation = 10.dp,
            border = BorderStroke(1.dp, extended.amberAccent.copy(alpha = 0.45f)),
            modifier = Modifier
                .widthIn(max = 360.dp)
                .padding(horizontal = 16.dp)
                .testTag("pr_celebration_banner"),
        ) {
            Row(
                modifier = Modifier.padding(start = 10.dp, end = 18.dp, top = 10.dp, bottom = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                MorphingShapeBadge(
                    badgeShape = ExpressiveBadgeShape.SoftBurst,
                    size = 44.dp,
                    containerColor = extended.amberAccent,
                    active = true,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.MilitaryTech,
                        contentDescription = null,
                        tint = extended.amberContainer,
                        modifier = Modifier.size(22.dp),
                    )
                }
                Column(
                    modifier = Modifier.weight(1f, fill = false),
                    verticalArrangement = Arrangement.spacedBy(1.dp),
                ) {
                    Text(
                        text = badgeText.uppercase(),
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.ExtraBold,
                        color = extended.onAmberContainer.copy(alpha = 0.82f),
                        maxLines = 1,
                    )
                    Text(
                        text = liftName,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = extended.onAmberContainer,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                Text(
                    text = valueLabel,
                    style = MaterialTheme.typography.headlineMedium,
                    fontWeight = FontWeight.ExtraBold,
                    color = extended.onAmberContainer,
                    maxLines = 1,
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun InteractivePlateLoader(
    totalWeightLbs: Int,
    barWeightLbs: Int,
    platePairsOwned: Map<Double, Int>?,
    onSetTotalLoad: (Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val result = calculateInventoryBarbellPlates(
        totalWeightLbs = totalWeightLbs,
        barWeightLbs = barWeightLbs,
        platePairsOwned = platePairsOwned,
    )
    val platesUsed = result.platesPerSide.groupingBy { it }.eachCount()
    val denoms = listOf(45.0, 35.0, 25.0, 10.0, 5.0, 2.5)
    val quickLoads = listOf(135, 185, 225, 275, 315)

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "TAP TO ADD PAIR",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Surface(
                onClick = {
                    haptics.tick()
                    onSetTotalLoad(barWeightLbs)
                },
                shape = RoundedCornerShape(50),
                color = MaterialTheme.colorScheme.surfaceContainerHighest,
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .testTag("plate_loader_clear"),
            ) {
                Text(
                    text = "Clear to $barWeightLbs lb",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                )
            }
        }

        FlowRow(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            denoms.forEach { plate ->
                val usedCount = platesUsed[plate] ?: 0
                val ownedCount = platePairsOwned?.get(plate)
                val outOfStock = ownedCount != null && usedCount >= ownedCount
                val plateColor = when (plate) {
                    45.0 -> extended.plate45
                    35.0 -> extended.plate35
                    25.0 -> extended.plate25
                    10.0 -> extended.plate10
                    5.0 -> extended.plate10.copy(alpha = 0.8f)
                    else -> extended.amberAccent
                }
                val label = if (plate % 1.0 == 0.0) "${plate.toInt()}" else "$plate"
                val tagKey = label.replace(".", "_")

                Surface(
                    onClick = {
                        if (outOfStock) {
                            haptics.reject()
                        } else {
                            haptics.tick()
                            val next = (totalWeightLbs + (plate * 2).toInt()).coerceAtMost(800)
                            onSetTotalLoad(next)
                        }
                    },
                    shape = RoundedCornerShape(18.dp),
                    color = if (outOfStock) {
                        MaterialTheme.colorScheme.surfaceContainerHigh
                    } else if (usedCount > 0) {
                        plateColor.copy(alpha = 0.16f)
                    } else {
                        MaterialTheme.colorScheme.surfaceContainerLow
                    },
                    border = BorderStroke(
                        width = if (usedCount > 0 && !outOfStock) 1.5.dp else 1.dp,
                        color = if (outOfStock) {
                            MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f)
                        } else if (usedCount > 0) {
                            plateColor
                        } else {
                            MaterialTheme.colorScheme.outlineVariant
                        },
                    ),
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("plate_add_$tagKey"),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(12.dp)
                                .clip(CircleShape)
                                .background(if (outOfStock) MaterialTheme.colorScheme.outlineVariant else plateColor),
                        )
                        Text(
                            text = "+$label",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = if (outOfStock) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                        )
                        if (usedCount > 0 || ownedCount != null) {
                            Text(
                                text = if (ownedCount != null) "$usedCount/$ownedCount" else "×$usedCount",
                                style = MaterialTheme.typography.labelSmall,
                                color = if (outOfStock) extended.dangerAccent else MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }
        }

        // Quick target presets
        FlowRow(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            quickLoads.forEach { target ->
                val active = totalWeightLbs == target
                Surface(
                    onClick = {
                        haptics.tick()
                        onSetTotalLoad(target)
                    },
                    shape = RoundedCornerShape(50),
                    color = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerHigh,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("plate_quick_$target"),
                ) {
                    Text(
                        text = "$target",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                        color = if (active) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                    )
                }
            }
        }
    }
}



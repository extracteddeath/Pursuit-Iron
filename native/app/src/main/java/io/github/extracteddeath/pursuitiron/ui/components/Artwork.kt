// Pursuit Iron — ui/components/Artwork.kt
//
// Drawn artwork for the places that had generated stock photos in the delivered
// project: the onboarding welcome and the program template cards. Drawing it in
// code keeps it sharp at any density, adds no APK weight, and follows the
// selected palette in light and dark, which a fixed photo can't.

package io.github.extracteddeath.pursuitiron.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.model.TrainingGoal
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import kotlin.math.sin

/** Plates for one side of a bar, outermost last: (height as a fraction of the art, width in dp). */
private val heroPlates = listOf(0.86f to 14f, 0.86f to 14f, 0.66f to 11f, 0.48f to 8f, 0.34f to 6f)

/**
 * Welcome art: a loaded barbell over a soft tonal wave. Used at the top of
 * onboarding where the brand image would sit.
 */
@Composable
fun PursuitHeroArt(modifier: Modifier = Modifier, height: Dp = 148.dp) {
    val scheme = MaterialTheme.colorScheme
    val extended = LocalPursuitColors.current
    val plateColors = listOf(extended.plate45, extended.plate45, extended.plate35, extended.plate25, extended.plate10)
    Canvas(
        modifier = modifier
            .fillMaxWidth()
            .height(height)
            .clip(MaterialTheme.shapes.extraLarge)
            .semantics { contentDescription = "Pursuit Iron" },
    ) {
        drawRect(Brush.linearGradient(listOf(scheme.primaryContainer, scheme.tertiaryContainer), Offset.Zero, Offset(size.width, size.height)))
        drawWave(scheme.primary.copy(alpha = 0.10f), baseline = 0.72f, amplitude = 0.07f, phase = 0f)
        drawWave(scheme.primary.copy(alpha = 0.14f), baseline = 0.84f, amplitude = 0.05f, phase = 1.4f)
        drawBarbell(
            centerY = size.height * 0.50f,
            artHeight = size.height * 0.62f,
            barColor = scheme.onPrimaryContainer,
            sleeveColor = scheme.onPrimaryContainer.copy(alpha = 0.75f),
            plates = heroPlates.zip(plateColors) { (h, w), c -> Triple(h, w.dp.toPx(), c) },
            edge = scheme.onPrimaryContainer.copy(alpha = 0.28f),
        )
    }
}

/**
 * Banner for a program template card, drawn from its goal so each kind of
 * program reads differently at a glance:
 * strength is a heavy bar, hypertrophy a rising volume wave, powerbuilding the
 * bar over the wave, general fitness an even run of bars.
 */
@Composable
fun ProgramCoverArt(goal: TrainingGoal, modifier: Modifier = Modifier, height: Dp = 72.dp) {
    val scheme = MaterialTheme.colorScheme
    val extended = LocalPursuitColors.current
    Canvas(
        modifier = modifier
            .fillMaxWidth()
            .height(height)
            .clip(MaterialTheme.shapes.large),
    ) {
        val bg = when (goal) {
            TrainingGoal.Strength -> listOf(scheme.primaryContainer, scheme.secondaryContainer)
            TrainingGoal.Hypertrophy -> listOf(scheme.tertiaryContainer, scheme.primaryContainer)
            TrainingGoal.Powerbuilding -> listOf(scheme.primaryContainer, scheme.tertiaryContainer)
            TrainingGoal.GeneralFitness -> listOf(scheme.secondaryContainer, scheme.surfaceContainerHigh)
        }
        drawRect(Brush.horizontalGradient(bg))
        val ink = scheme.onPrimaryContainer
        when (goal) {
            TrainingGoal.Strength -> drawBarbell(
                centerY = size.height / 2, artHeight = size.height * 0.78f, barColor = ink, sleeveColor = ink.copy(alpha = 0.75f),
                plates = listOf(Triple(0.9f, 12.dp.toPx(), extended.plate45), Triple(0.9f, 12.dp.toPx(), extended.plate45), Triple(0.62f, 9.dp.toPx(), extended.plate25)),
                edge = ink.copy(alpha = 0.28f),
            )
            TrainingGoal.Hypertrophy -> drawVolumeBars(ink.copy(alpha = 0.55f), rising = true)
            TrainingGoal.Powerbuilding -> {
                drawVolumeBars(ink.copy(alpha = 0.22f), rising = true)
                drawBarbell(
                    centerY = size.height / 2, artHeight = size.height * 0.7f, barColor = ink, sleeveColor = ink.copy(alpha = 0.75f),
                    plates = listOf(Triple(0.9f, 11.dp.toPx(), extended.plate45), Triple(0.6f, 8.dp.toPx(), extended.plate35)),
                    edge = ink.copy(alpha = 0.28f),
                )
            }
            TrainingGoal.GeneralFitness -> drawVolumeBars(ink.copy(alpha = 0.45f), rising = false)
        }
    }
}

private fun DrawScope.drawWave(color: Color, baseline: Float, amplitude: Float, phase: Float) {
    val path = androidx.compose.ui.graphics.Path()
    val steps = 48
    path.moveTo(0f, size.height)
    for (i in 0..steps) {
        val x = size.width * i / steps
        val y = size.height * (baseline + amplitude * sin(phase + i * 6.283f / steps * 1.5f))
        path.lineTo(x, y)
    }
    path.lineTo(size.width, size.height)
    path.close()
    drawPath(path, color)
}

/** A bar across the art with matching plates on each sleeve, heaviest inside. */
private fun DrawScope.drawBarbell(
    centerY: Float,
    artHeight: Float,
    barColor: Color,
    sleeveColor: Color,
    plates: List<Triple<Float, Float, Color>>,
    edge: Color,
) {
    val inset = size.width * 0.08f
    val barThickness = (artHeight * 0.06f).coerceAtLeast(3f)
    drawLine(barColor, Offset(inset, centerY), Offset(size.width - inset, centerY), barThickness, StrokeCap.Round)
    val collar = size.width * 0.27f
    val gap = 2.dp.toPx()
    for (side in listOf(-1, 1)) {
        val collarX = if (side < 0) collar else size.width - collar
        drawRoundRect(sleeveColor, Offset(collarX - 3.dp.toPx(), centerY - artHeight * 0.12f), Size(6.dp.toPx(), artHeight * 0.24f), CornerRadius(3.dp.toPx()))
        var x = collarX + side * (6.dp.toPx())
        for ((h, w, c) in plates) {
            val ph = artHeight * h
            val left = if (side > 0) x else x - w
            drawRoundRect(c, Offset(left, centerY - ph / 2), Size(w, ph), CornerRadius(w * 0.35f))
            drawRoundRect(edge, Offset(left + w * 0.38f, centerY - ph / 2 + ph * 0.1f), Size(w * 0.24f, ph * 0.8f), CornerRadius(w * 0.12f))
            x += side * (w + gap)
        }
    }
}

/** A row of bars: rising for a volume block, level for steady training. */
private fun DrawScope.drawVolumeBars(color: Color, rising: Boolean) {
    val count = 9
    val pad = size.width * 0.06f
    val slot = (size.width - pad * 2) / count
    val w = slot * 0.56f
    for (i in 0 until count) {
        val f = if (rising) 0.28f + 0.6f * i / (count - 1) else 0.42f + 0.08f * ((i % 3) - 1)
        val h = size.height * f
        val left = pad + slot * i + (slot - w) / 2
        drawRoundRect(color, Offset(left, size.height - h - size.height * 0.12f), Size(w, h), CornerRadius(w * 0.3f))
    }
}

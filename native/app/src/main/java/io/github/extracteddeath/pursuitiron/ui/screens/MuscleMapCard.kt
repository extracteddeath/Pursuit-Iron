// Pursuit Iron — ui/screens/MuscleMapCard.kt
//
// The muscle map on Progress › Volume: tap a muscle on the body, or in the list
// under it, for its lifts and this week's sets. Everything shown is the engine's
// (rewrite-engine/muscle-map-view.mjs), as on the web.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.model.BodyPath
import io.github.extracteddeath.pursuitiron.ui.components.SegmentedPillBar
import io.github.extracteddeath.pursuitiron.ui.components.TermChips
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatSmall
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import iron.shared.MapFigure
import iron.shared.MapMuscle
import iron.shared.MapSets
import iron.shared.MuscleMap

/** Sets as the engine rounds them: 7, or 6.8. */
private fun sets(n: Double) = if (n % 1.0 == 0.0) "${n.toInt()}" else "$n"

/** Where a muscle stands: none dark, under amber, in range green, over red; trained with no range of its own in the primary color. As the web. */
@Composable
private fun levelColor(level: String): Color {
    val scheme = MaterialTheme.colorScheme
    val extended = LocalPursuitColors.current
    return when (level) {
        "low" -> extended.amberAccent
        "ok" -> extended.successAccent
        "high" -> extended.dangerAccent
        "some" -> scheme.primary.copy(alpha = 0.7f).compositeOver(scheme.surfaceContainerHighest)
        else -> scheme.surfaceContainerHighest
    }
}

private fun whole(n: Double) = "${kotlin.math.round(n).toInt()}"

private fun path(d: String) = Path().apply {
    for (s in BodyPath.parse(d)) when (s.kind) {
        'M' -> moveTo(s.at[0], s.at[1])
        'L' -> lineTo(s.at[0], s.at[1])
        'C' -> cubicTo(s.at[0], s.at[1], s.at[2], s.at[3], s.at[4], s.at[5])
        else -> close()
    }
}

@Composable
private fun Figure(map: MuscleMap, figure: MapFigure, of: (MapMuscle) -> MapSets, onOpen: (String) -> Unit, modifier: Modifier) {
    val outline = remember(figure) { figure.outline.map(::path) }
    val regions = remember(figure) { figure.muscles.associate { r -> r.key to r.paths.map(::path) } }
    val shapes = remember(figure) { figure.muscles.associate { r -> r.key to r.paths.map(BodyPath::points) } }
    val body = MaterialTheme.colorScheme.surfaceContainerHigh
    val gap = MaterialTheme.colorScheme.surface
    val colors = map.muscles.associate { it.key to levelColor(of(it).level) }
    Column(modifier = modifier, horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Canvas(
            modifier = Modifier.fillMaxWidth().aspectRatio(map.width / map.height).testTag("muscle_map_${figure.id}")
                .semantics { contentDescription = "${figure.label} of the body. The same muscles are listed below." }
                .pointerInput(figure) {
                    detectTapGestures { at ->
                        val k = map.width / size.width
                        BodyPath.hit(shapes, at.x * k, at.y * k, reach = 18.dp.toPx() * k)?.let(onOpen)
                    }
                },
        ) {
            scale(size.width / map.width, pivot = Offset.Zero) {
                outline.forEach { drawPath(it, body) }
                regions.forEach { (key, paths) -> paths.forEach { drawPath(it, colors[key] ?: body); drawPath(it, gap, style = androidx.compose.ui.graphics.drawscope.Stroke(width = 0.6f)) } }
            }
        }
        Text(figure.label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun MuscleMapCard(map: MuscleMap?, onLoad: () -> Unit, onLift: (String) -> Unit) {
    LaunchedEffect(Unit) { onLoad() }
    if (map == null) return
    var showDone by rememberSaveable { mutableStateOf(false) }
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    val done = showDone || !map.hasPlan
    fun of(m: MapMuscle) = if (done) m.done else m.planned ?: m.done
    val rows = map.muscles.filter { it.range != null || it.done.sets > 0 || (it.planned?.sets ?: 0.0) > 0 }
    val top = (rows.maxOfOrNull { maxOf(of(it).sets, it.range?.max ?: 0.0, it.done.soFar ?: 0.0) } ?: 1.0).coerceAtLeast(1.0) * 1.05
    val used = map.muscles.map { of(it).level }.toSet()
    val levels = (if (done) map.doneLevels.ifEmpty { map.levels } else map.levels).filter { it.id in used }
    val bandColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.14f)
    val bandEdge = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.45f)
    val tickColor = MaterialTheme.colorScheme.onSurface
    val trackColor = MaterialTheme.colorScheme.surfaceContainerHighest
    val barColors = rows.associate { it.key to levelColor(of(it).level) }
    fun right(m: MapMuscle): String = if (!done) m.range?.let { "${sets(m.planned?.sets ?: 0.0)} / ${whole(it.min)}–${whole(it.max)}" } ?: sets(m.planned?.sets ?: 0.0)
        else m.done.soFar?.let { "${sets(m.done.sets)} / ${sets(it)}" } ?: sets(m.done.sets)

    Surface(
        shape = MaterialTheme.shapes.extraLarge, color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth().testTag("muscle_map_card"),
    ) {
        Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Muscle map", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
                Text("Tap a muscle", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (map.hasPlan) SegmentedPillBar(
                options = listOf(map.plannedLabel.orEmpty(), map.doneLabel), selectedIndex = if (done) 1 else 0,
                onSelect = { showDone = it == 1 }, testTagPrefix = "muscle_map_sets",
            )
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)) {
                map.figures.forEach { f -> Figure(map, f, ::of, { open = it }, Modifier.weight(1f, fill = false).widthIn(max = 190.dp)) }
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.fillMaxWidth()) {
                levels.forEach { l ->
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Box(Modifier.size(10.dp).clip(RoundedCornerShape(3.dp)).background(levelColor(l.id)))
                        Text(l.label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Box(Modifier.size(10.dp).clip(RoundedCornerShape(3.dp)).background(bandColor).border(1.dp, bandEdge, RoundedCornerShape(3.dp)))
                    Text("Weekly range", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                if (done && map.hasPlan) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Box(Modifier.width(3.dp).height(10.dp).clip(RoundedCornerShape(2.dp)).background(tickColor))
                    Text("Planned for the days done", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            Column {
                rows.forEach { m ->
                    val s = of(m)
                    Row(
                        modifier = Modifier.fillMaxWidth().heightIn(min = 36.dp).clip(RoundedCornerShape(10.dp)).clickable { open = m.key }
                            .semantics { contentDescription = "${m.label}, ${s.text}" }.testTag("muscle_map_row_${m.key}"),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text(m.label, style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.width(84.dp))
                        Canvas(Modifier.weight(1f).height(12.dp)) {
                            val w = size.width
                            fun x(n: Double) = (n.coerceAtMost(top) / top).toFloat() * w
                            drawRoundRect(trackColor, cornerRadius = androidx.compose.ui.geometry.CornerRadius(size.height / 2))
                            m.range?.let { r ->
                                val a = x(r.min); val b = x(r.max)
                                drawRoundRect(bandColor, topLeft = Offset(a, 0f), size = androidx.compose.ui.geometry.Size(b - a, size.height), cornerRadius = androidx.compose.ui.geometry.CornerRadius(size.height / 2))
                                drawRoundRect(bandEdge, topLeft = Offset(a, 0f), size = androidx.compose.ui.geometry.Size(b - a, size.height), cornerRadius = androidx.compose.ui.geometry.CornerRadius(size.height / 2), style = androidx.compose.ui.graphics.drawscope.Stroke(width = 1.dp.toPx()))
                            }
                            val inset = 2.dp.toPx()
                            if (s.sets > 0) drawRoundRect(barColors[m.key] ?: trackColor, topLeft = Offset(0f, inset), size = androidx.compose.ui.geometry.Size(x(s.sets).coerceAtLeast(2.dp.toPx()), size.height - 2 * inset), cornerRadius = androidx.compose.ui.geometry.CornerRadius(size.height / 2))
                            if (done) s.soFar?.takeIf { it > 0 }?.let { drawRoundRect(tickColor, topLeft = Offset(x(it) - 1.5.dp.toPx(), -3.dp.toPx()), size = androidx.compose.ui.geometry.Size(3.dp.toPx(), size.height + 6.dp.toPx()), cornerRadius = androidx.compose.ui.geometry.CornerRadius(2.dp.toPx())) }
                        }
                        Text(right(m), style = MonoStatSmall, maxLines = 1, modifier = Modifier.width(76.dp), textAlign = androidx.compose.ui.text.style.TextAlign.End)
                    }
                }
            }
            if (done && map.hasPlan) Text(
                if (map.daysDone > 0) "Each muscle against what your program had for the ${if (map.daysDone == 1) "day" else "${map.daysDone} days"} you’ve done this week." else "No day of your program done yet this week.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(map.note, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            TermChips("weekly_range" to null, "direct_sets" to null)
        }
    }
    map.muscles.find { it.key == open }?.let { m -> MuscleSheet(map, m, onLift = { open = null; onLift(it) }, onClose = { open = null }) }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun MuscleSheet(map: MuscleMap, muscle: MapMuscle, onLift: (String) -> Unit, onClose: () -> Unit) {
    ModalBottomSheet(
        onDismissRequest = onClose, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.surfaceContainerLow, scrimColor = MaterialTheme.colorScheme.scrim.copy(alpha = 0.55f),
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(muscle.label, style = MaterialTheme.typography.headlineMedium)
            muscle.planned?.let { Lifts(map.plannedLabel.orEmpty(), it, "No lift in this week of your program trains it.", onLift) }
            Lifts(map.doneLabel, muscle.done, "Nothing logged for it yet this week.", onLift)
        }
    }
}

@Composable
private fun Lifts(title: String, sets: MapSets, none: String, onLift: (String) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
            Text(sets.text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        if (sets.lifts.isEmpty()) Text(none, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            sets.lifts.forEachIndexed { i, lift ->
                Surface(
                    onClick = { onLift(lift.exerciseId) }, shape = groupedCardShape(i, sets.lifts.size, outer = 22.dp, inner = 6.dp),
                    color = MaterialTheme.colorScheme.surfaceContainerHigh, modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp)) {
                        Text(lift.name, style = MaterialTheme.typography.titleSmall)
                        Text(lift.text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}

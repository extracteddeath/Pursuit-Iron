// Pursuit Iron — ui/screens/EditorMuscleSheet.kt
//
// The week by muscle in Edit program, as on the web (ui-next/screens/
// program-editor-sheets.js MuscleSheet): a muscle's sets across the week
// against its range, and every lift behind them with a minus and a plus. Taps
// show what they come to at once; "Change sets" puts them all in the draft.
@file:OptIn(ExperimentalLayoutApi::class)

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.ui.components.TermChips
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import iron.shared.EditorDay
import iron.shared.EditorMuscle
import iron.shared.MuscleLift
import iron.shared.MuscleSetsRefused
import iron.shared.ProgramEditor
import kotlin.math.roundToInt
import kotlinx.coroutines.launch

/** The level's colors: amber out of its range, green in it, quiet with none. */
@Composable
private fun levelColors(level: String): Pair<Color, Color> = with(LocalPursuitColors.current) {
    when (level) {
        "low", "high" -> amberContainer to onAmberContainer
        "ok" -> successContainer to onSuccessContainer
        else -> MaterialTheme.colorScheme.surfaceContainerHigh to MaterialTheme.colorScheme.onSurface
    }
}
private fun plain(x: Double) = if (x == Math.floor(x)) x.toLong().toString() else x.toString()
private fun sets(n: Int) = if (n == 1) "1 set" else "$n sets"

/** Every muscle the week trains, with its sets; a tap opens its lifts. */
@Composable
internal fun WeekMuscles(v: ProgramEditor, onOpen: (String) -> Unit) {
    val low = v.muscles.count { it.level == "low" }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.testTag("editor_week_muscles")) {
        Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Weekly sets · tap to change", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
            if (low > 0) levelColors("low").let { (bg, ink) ->
                Surface(color = bg, contentColor = ink, shape = RoundedCornerShape(8.dp)) { Text("$low under range", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)) }
            }
        }
        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            v.muscles.forEach { m ->
                val (bg, ink) = levelColors(m.level)
                Surface(
                    onClick = { onOpen(m.key) }, shape = RoundedCornerShape(12.dp), color = bg, contentColor = ink,
                    modifier = Modifier.testTag("editor_muscle_${m.key}").semantics { contentDescription = "${m.label}, ${m.text} sets" + if (m.range != null) ", ${m.levelText.lowercase()}" else "" },
                ) {
                    Text(buildAnnotatedString { append("${m.label} "); withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(m.text) } }, style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(horizontal = 12.dp, vertical = 11.dp))
                }
            }
        }
    }
}

/**
 * [preview] counts the week with other sets, changing nothing; [onSave] changes
 * them and answers the lifts the engine left as they are; [onAdd] adds a lift
 * for this muscle to a day.
 */
@Composable
internal fun EditorMuscleSheet(
    v: ProgramEditor, muscle: EditorMuscle, busy: Boolean, preview: suspend (EditorMuscle, Map<String, Int>) -> EditorMuscle?,
    onSave: suspend (List<MuscleLift>) -> List<MuscleSetsRefused>, onAdd: (EditorDay) -> Unit, onPick: (String) -> Unit, onClose: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var to by remember(muscle) { mutableStateOf(emptyMap<String, Int>()) }
    var no by remember(muscle.key) { mutableStateOf(emptyMap<String, String>()) }
    var adding by remember(muscle.key) { mutableStateOf(false) }
    var shown by remember(muscle) { mutableStateOf(muscle) }
    LaunchedEffect(muscle, to) { shown = if (to.isEmpty()) muscle else preview(muscle, to) ?: shown }
    val changes = muscle.lifts.mapNotNull { l -> to[l.key]?.takeIf { it != l.sets }?.let { l.copy(sets = it) } }
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant
    HandSheetFrame(muscle.label, onClose) {
        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            v.muscles.forEach { m -> SelectablePill(m.label, m.key == muscle.key, { if (!busy) onPick(m.key) }, "muscle_pick_${m.key}") }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Text(shown.text, style = MaterialTheme.typography.headlineMedium, modifier = Modifier.testTag("muscle_total"))
            Text("sets in week ${v.week}", style = MaterialTheme.typography.bodyMedium, color = quiet, modifier = Modifier.weight(1f))
            val (bg, ink) = levelColors(shown.level)
            Surface(color = bg, contentColor = ink, shape = RoundedCornerShape(10.dp)) {
                Text(shown.levelText + (shown.range?.let { " · ${it.min.roundToInt()}–${it.max.roundToInt()}" } ?: ""), style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp).testTag("muscle_level"))
            }
        }
        val credited = Math.round(shown.credited)
        if (credited > 0) TermChips("weekly_range" to "Weekly range", "direct_sets" to "+$credited credited") else TermChips("weekly_range" to "Weekly range")
        v.locked?.let { Notice { Text(it, style = MaterialTheme.typography.bodyMedium) } }
        listOf("Trains it directly" to muscle.lifts.filter { it.direct }, "Helps" to muscle.lifts.filterNot { it.direct }).forEach { (title, lifts) ->
            if (lifts.isEmpty()) return@forEach
            Text(title, style = MaterialTheme.typography.labelLarge, color = quiet)
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                lifts.forEachIndexed { i, l ->
                    val n = to[l.key] ?: l.sets
                    Surface(shape = groupedCardShape(i, lifts.size, outer = 20.dp, inner = 6.dp), color = MaterialTheme.colorScheme.surfaceContainer, modifier = Modifier.fillMaxWidth().testTag("muscle_lift_${l.slotId}")) {
                        Row(modifier = Modifier.heightIn(min = 60.dp).padding(start = 16.dp, end = 6.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                Text(l.name, style = MaterialTheme.typography.titleSmall)
                                Text(l.day + if (l.direct) "" else " · each set counts ${plain(l.credit)}", style = MaterialTheme.typography.bodySmall, color = quiet)
                                if (n != l.sets) Text("was ${sets(l.sets)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                                (no[l.key]?.let { "Not changed: $it" } ?: l.why)?.let {
                                    Text(it, style = MaterialTheme.typography.bodySmall, color = if (no[l.key] != null) MaterialTheme.colorScheme.error else quiet, modifier = Modifier.testTag("muscle_why_${l.slotId}"))
                                }
                            }
                            val limits = l.limits
                            if (limits == null) Text(sets(n), style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(end = 10.dp))
                            else {
                                val put = { x: Int -> no = no - l.key; to = to + (l.key to x) }
                                IconButton(onClick = { put(n - 1) }, enabled = !busy && n > limits.first(), modifier = Modifier.testTag("muscle_less_${l.slotId}")) { Icon(Icons.Filled.Remove, contentDescription = "One set less of ${l.name}, ${l.day}") }
                                Text("$n", style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center, modifier = Modifier.widthIn(min = 24.dp).testTag("muscle_sets_${l.slotId}"))
                                IconButton(onClick = { put(n + 1) }, enabled = !busy && n < limits.last(), modifier = Modifier.testTag("muscle_more_${l.slotId}")) { Icon(Icons.Filled.Add, contentDescription = "One set more of ${l.name}, ${l.day}") }
                            }
                        }
                    }
                }
            }
        }
        if (muscle.lifts.isEmpty()) Text("No lift trains it this week.", style = MaterialTheme.typography.bodySmall, color = quiet)
        if (!v.workoutOpen) {
            if (adding) {
                Text("Add to", style = MaterialTheme.typography.labelLarge, color = quiet)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { v.days.forEach { d -> SelectablePill(d.label, false, { onAdd(d) }, "muscle_add_day_${d.n}") } }
            } else OutlinedButton(onClick = { adding = true }, enabled = !busy, modifier = Modifier.heightIn(min = 48.dp).testTag("muscle_add")) { Text("Add a lift for ${muscle.label.lowercase()}") }
        }
        if (v.locked == null) {
            Text(if (v.week < v.block.to) "Sets move by the same amount in weeks ${v.week}–${v.block.to}." else "Sets change in week ${v.week}.", style = MaterialTheme.typography.bodySmall, color = quiet)
            Button(
                onClick = { scope.launch { val refused = onSave(changes); no = refused.associate { "${it.dayId} ${it.slotId}" to it.why }; to = emptyMap() } },
                enabled = changes.isNotEmpty() && !busy, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp).testTag("muscle_save"),
            ) { Text(if (busy) "Checking the program…" else if (changes.size > 1) "Change ${changes.size} lifts" else "Change sets") }
        }
    }
}

// Pursuit Iron — ui/screens/EngineProgressionSheet.kt
//
// How a lift of the program progresses: the engine's own methods and
// percentage schemes, as the web's Progression engine sheet shows them. A
// change goes to the program (the weeks still to come), not only to this phone.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.engine.slotId
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitViewModel
import iron.shared.ProgressionChange

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun EngineProgressionSheet(
    exercise: WorkoutExercise,
    planId: String,
    /** Sets are logged already, so a change waits for the workout to end. */
    afterWorkout: Boolean,
    waiting: ProgressionChange?,
    /** Null while the engine is still answering. */
    progression: PursuitViewModel.EngineProgression?,
    onChange: (ProgressionChange) -> Unit,
    onDismiss: () -> Unit,
) {
    val slot = exercise.slotId
    val options = progression?.takeIf { it.slotId == slot }?.options
    val current = options?.ways?.find { it.active }?.id
    val currentScheme = options?.schemes?.find { it.active }
    var schemes by remember(options) { mutableStateOf(currentScheme != null) }
    var way by remember(options) { mutableStateOf(current) }
    var scheme by remember(options) { mutableStateOf(currentScheme?.key) }
    var weight by remember(options) { mutableStateOf("") }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        scrimColor = MaterialTheme.colorScheme.scrim.copy(alpha = 0.55f),
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Progression engine", style = MaterialTheme.typography.headlineMedium)
                    Text(
                        "${exercise.name} · ${if (afterWorkout) "applies after this workout" else "applies to your upcoming sessions"}",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                IconButton(onClick = onDismiss, modifier = Modifier.testTag("progression_sheet_close")) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
            }
            when {
                exercise.swappedTo != null -> Note("This lift stands in for one in your program today. Its progression is set on the planned lift.")
                progression == null -> LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                options == null -> Note("Your program has no more sessions of this lift.")
                else -> {
                    if (waiting?.slotId == slot) Note("Waiting for this workout to end: ${waiting.label}")
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(selected = !schemes, onClick = { schemes = false }, label = { Text("Standard") })
                        FilterChip(selected = schemes, onClick = { schemes = true }, label = { Text("Strength schemes") })
                    }
                    if (!schemes) {
                        // A lift not logged yet has no weight to carry over; after this workout it will.
                        val wait = afterWorkout || options.needs == "LOG_LIFT_FIRST"
                        val unknown = options.needs == "EQUIPMENT_WEIGHTS_UNKNOWN"
                        if (unknown) Note("Add this lift's equipment and weights to your gym first. The engine needs them to change how it progresses.")
                        else if (options.note.isNotBlank()) Note(options.note)
                        options.ways.forEach { w ->
                            Choice(w.title, listOf(w.summary, w.rule), selected = way == w.id, active = w.active && currentScheme == null, enabled = w.editable && !unknown || w.active) { way = w.id }
                        }
                        val to = options.ways.find { it.id == way }
                        // A main lift can have its method set by the program: nothing to apply then.
                        if (!unknown && options.ways.any { it.editable && !it.active }) Button(
                            onClick = { to?.let { onChange(ProgressionChange(planId, slot, "${exercise.name} · ${it.title}", method = it.id)) } },
                            enabled = to != null && to.editable && !to.active,
                            shape = RoundedCornerShape(50),
                            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                        ) { Text(if (wait) "Apply after this workout" else "Apply") }
                    } else {
                        // The ones this lift can run come first.
                        options.schemes.sortedBy { it.why != null }.forEach { s ->
                            Choice(
                                s.title, listOfNotNull(s.summary, s.sets.joinToString("  ·  ").ifEmpty { null }, s.why ?: s.span),
                                selected = scheme == s.key, active = s.active, enabled = s.why == null || s.active,
                            ) { scheme = s.key }
                        }
                        val to = options.schemes.find { it.key == scheme && it.why == null && !it.active }
                        val load = weight.replace(',', '.').toDoubleOrNull()?.takeIf { it > 0 && it <= 2000 }
                        if (to != null) OutlinedTextField(
                            value = weight, onValueChange = { weight = it.take(7) }, singleLine = true,
                            label = { Text("${to.basis} (lb)") },
                            supportingText = { Text("The scheme's percentages are taken from this weight.") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (currentScheme != null) OutlinedButton(
                                onClick = { onChange(ProgressionChange(planId, slot, "${exercise.name} · scheme cleared")) },
                                shape = RoundedCornerShape(50), modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                            ) { Text("Clear scheme") }
                            Button(
                                onClick = { if (to != null && load != null) onChange(ProgressionChange(planId, slot, "${exercise.name} · ${to.title}", scheme = to.key, startingWeight = load)) },
                                enabled = to != null && load != null,
                                shape = RoundedCornerShape(50), modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                            ) { Text(if (afterWorkout) "Apply after this workout" else "Apply") }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Note(text: String) {
    Surface(shape = MaterialTheme.shapes.large, color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f), modifier = Modifier.fillMaxWidth()) {
        Text(text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onPrimaryContainer, modifier = Modifier.padding(12.dp))
    }
}

@Composable
private fun Choice(title: String, lines: List<String>, selected: Boolean, active: Boolean, enabled: Boolean, onClick: () -> Unit) {
    val faded = if (enabled) 1f else 0.6f
    Surface(
        onClick = onClick, enabled = enabled, selected = selected,
        shape = MaterialTheme.shapes.large,
        color = if (selected) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.7f) else MaterialTheme.colorScheme.surface,
        border = BorderStroke(if (selected) 1.5.dp else 1.dp, if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(modifier = Modifier.padding(14.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(if (active) "$title · Active" else title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface.copy(alpha = faded))
                lines.filter { it.isNotBlank() }.forEach { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = faded)) }
            }
            if (selected) Icon(Icons.Filled.Check, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
        }
    }
}

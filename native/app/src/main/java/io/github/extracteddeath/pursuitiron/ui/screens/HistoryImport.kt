// Pursuit Iron — ui/screens/HistoryImport.kt
//
// Workouts from Hevy, Strong and other apps: what a picked file holds, adding
// it, and how those workouts look in Workout history. The engine reads the
// file and keeps them as history to look at; they never steer a weight.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import iron.shared.HistoryFile
import iron.shared.ImportedWorkout
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

/** A file being imported. [file] is null while it is read; [saving] while it is added. */
data class HistoryImportState(val text: String, val unit: String? = null, val file: HistoryFile? = null, val saving: Boolean = false)

private fun day(iso: String) = runCatching { LocalDate.parse(iso).format(DateTimeFormatter.ofPattern("MMM d, yyyy", Locale.getDefault())) }.getOrDefault(iso)
private fun count(n: Int, what: String) = "%,d $what".format(n) + if (n == 1) "" else "s"

@Composable
fun HistoryImportDialog(state: HistoryImportState, onUnit: (String) -> Unit, onImport: () -> Unit, onDismiss: () -> Unit) {
    val f = state.file
    val asksUnit = f?.reason == "UNIT_REQUIRED"
    val empty = f != null && f.ready && f.workouts == 0
    AlertDialog(
        onDismissRequest = { if (!state.saving) onDismiss() },
        title = {
            Text(when {
                f == null -> "Reading the file"
                state.saving -> "Adding your workouts"
                asksUnit -> "Are the weights in pounds or kilograms?"
                empty -> "Nothing new to add"
                f.ready -> "Add ${count(f.workouts, "workout")}?"
                else -> "Can't import this file"
            })
        },
        text = {
            when {
                f == null || state.saving -> CircularProgressIndicator()
                asksUnit -> Text("${f.label}'s file doesn't say.")
                empty -> Text("Every workout in this file is already in your history.")
                f.ready -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    val from = f.from; val to = f.to
                    Text("From ${f.label}: ${count(f.sets, "set")}" + if (from == null || to == null) "." else if (from == to) ", ${day(from)}." else ", ${day(from)} to ${day(to)}.")
                    if (f.known > 0) Text("${count(f.known, "workout")} already in your history stay${if (f.known == 1) "s" else ""} as ${if (f.known == 1) "it is" else "they are"}.")
                    if (f.skipped > 0) Text("${count(f.skipped, "row")} without a weight and reps, like cardio, ${if (f.skipped == 1) "is" else "are"} left out.")
                    Text("They show in Workout history. Your program's weights still come only from sets you log here.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                else -> Text(f.message ?: "This file can't be imported.")
            }
        },
        confirmButton = {
            when {
                f == null || state.saving -> Unit
                asksUnit -> Row {
                    TextButton(onClick = { onUnit("kg") }, modifier = Modifier.testTag("import_unit_kg")) { Text("Kilograms") }
                    TextButton(onClick = { onUnit("lb") }, modifier = Modifier.testTag("import_unit_lb")) { Text("Pounds") }
                }
                f.ready && !empty -> TextButton(onClick = onImport, modifier = Modifier.testTag("import_confirm")) { Text("Add") }
                else -> TextButton(onClick = onDismiss) { Text("Close") }
            }
        },
        dismissButton = { if (f != null && !state.saving && (asksUnit || f.ready && !empty)) TextButton(onClick = onDismiss) { Text("Cancel") } },
        modifier = Modifier.testTag("history_import_dialog"),
    )
}

/** An imported workout in Workout history. It opens to its sets and can't be edited: it is what the other app had. */
@Composable
fun ImportedWorkoutCard(workout: ImportedWorkout, expanded: Boolean, onToggle: () -> Unit) {
    Surface(
        onClick = onToggle,
        shape = MaterialTheme.shapes.extraLarge,
        color = if (expanded) MaterialTheme.colorScheme.surfaceContainer else MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth().testTag("history_imported"),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        LocalDate.parse(workout.date).format(DateTimeFormatter.ofPattern("EEE, MMM d", Locale.getDefault())).uppercase(),
                        style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary,
                    )
                    Text(workout.title, style = MaterialTheme.typography.titleMedium)
                }
                Icon(if (expanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore, contentDescription = if (expanded) "Collapse" else "Show sets", tint = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                ExpressiveChipBadge(text = workout.source, containerColor = MaterialTheme.colorScheme.tertiaryContainer, contentColor = MaterialTheme.colorScheme.onTertiaryContainer)
                ExpressiveChipBadge(text = workout.text, containerColor = MaterialTheme.colorScheme.surfaceContainerHigh, contentColor = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            AnimatedVisibility(visible = expanded) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    workout.lifts.forEach { lift ->
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(lift.name, style = MaterialTheme.typography.titleSmall)
                            Text(
                                lift.sets.joinToString("  ·  ") { (if (it.kind == "warmup") "W " else "") + it.text },
                                style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }
        }
    }
}

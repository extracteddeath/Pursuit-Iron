// Pursuit Iron — ui/screens/WorkoutHistoryScreen.kt
//
// Workout history: every finished workout, newest first, grouped by month. A
// workout opens in place to show its lifts and logged sets. Tapping a set edits
// what was actually lifted (weight, reps, RIR), and a workout can be deleted
// with undo. Lift history, the You stats and the Today tiles are derived from
// these records, so an edit or a delete shows up everywhere at once.
//
// Edits change the record only. Planned targets and the program are never
// touched from here.

package io.github.extracteddeath.pursuitiron.ui.screens

import io.github.extracteddeath.pursuitiron.ui.LocalEffortScale
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.CompletedSet
import io.github.extracteddeath.pursuitiron.model.CompletedWorkout
import io.github.extracteddeath.pursuitiron.platform.ShareCard
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import iron.shared.ImportedWorkout
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Identifies one logged set inside history. */
data class HistorySetRef(val workoutId: String, val exerciseId: String, val setNumber: Int)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun WorkoutHistoryScreen(
    cycleAction: suspend (kotlinx.serialization.json.JsonObject) -> iron.shared.CycleView,
    uiState: PursuitUiState,
    onBack: () -> Unit,
    onEditSet: (HistorySetRef, loadLbs: Double, reps: Int, rir: Int?) -> Unit,
    onDeleteWorkout: (String) -> Unit,
    onSaveNote: (workoutId: String, text: String) -> Unit,
    /** Workouts from another app's file, shown among the others by date. */
    imported: List<ImportedWorkout>,
    onLoadImported: () -> Unit,
    modifier: Modifier = Modifier,
) {
    LaunchedEffect(Unit) { onLoadImported() }
    val workouts = remember(uiState.workoutHistory) { uiState.workoutHistory.sortedByDescending { it.epochDay } }
    var cycle by remember { mutableStateOf<iron.shared.CycleView?>(null) }
    LaunchedEffect(Unit) { cycle = runCatching { cycleAction(cycleRead(history = true)) }.getOrNull() }
    val days = remember(cycle) { cycle?.history.orEmpty().filter { it.logs.isNotEmpty() }.asReversed() }
    val count = workouts.size + days.size
    fun iron.shared.CycleDay.keyId() = "sekufit-$week-$day"
    // Keep engine-owned rows read-only, beside regular and imported workouts.
    val byMonth = remember(workouts, imported, days) {
        (workouts.map { it.epochDay to (it as Any) } + days.map { LocalDate.parse(it.date).toEpochDay() to (it as Any) } + imported.map { LocalDate.parse(it.date).toEpochDay() to (it as Any) })
            .sortedByDescending { it.first }.groupBy({ LocalDate.ofEpochDay(it.first).withDayOfMonth(1) }, { it.second }).toList()
    }
    var sharing by remember { mutableStateOf<ShareCard?>(null) }
    sharing?.let { ShareCardSheet(it) { sharing = null } }
    var expandedId by rememberSaveable { mutableStateOf<String?>(null) }
    var editing by remember { mutableStateOf<Pair<HistorySetRef, CompletedSet>?>(null) }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onBack, modifier = Modifier.testTag("history_back_button")) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.cd_back))
                }
                Column {
                    Text("Workout history", style = MaterialTheme.typography.headlineMedium)
                    Text(
                        text = when (count) {
                            0 -> "Saved on this device"
                            1 -> "1 workout · saved on this device"
                            else -> "$count workouts · saved on this device"
                        } + if (imported.isEmpty()) "" else " · ${imported.size} imported",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        },
        modifier = modifier,
    ) { innerPadding ->
        Box(modifier = Modifier.fillMaxSize().padding(innerPadding), contentAlignment = Alignment.TopCenter) {
            LazyColumn(
                modifier = Modifier.fillMaxSize().widthIn(max = 720.dp),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (count == 0 && imported.isEmpty()) {
                    item {
                        Surface(
                            shape = MaterialTheme.shapes.extraLarge,
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            modifier = Modifier.fillMaxWidth().testTag("history_empty"),
                        ) {
                            Column(modifier = Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("No workouts yet", style = MaterialTheme.typography.titleMedium)
                                Text(
                                    "Finish a workout and it shows up here with every set you logged.",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
                byMonth.forEach { (month, inMonth) ->
                    item(key = "m_$month") {
                        Text(
                            text = month.format(DateTimeFormatter.ofPattern("MMMM yyyy", Locale.getDefault())).uppercase(),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(top = 6.dp),
                        )
                    }
                    items(inMonth, key = { if (it is iron.shared.CycleDay) it.keyId() else if (it is CompletedWorkout) it.id else (it as ImportedWorkout).id }) { workout ->
                        if (workout is iron.shared.CycleDay) {
                            val id = workout.keyId()
                            Surface(onClick = { expandedId = if (expandedId == id) null else id },
                                shape = MaterialTheme.shapes.large, modifier = Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text("SekuFit Advanced · Week ${workout.week}", style = MaterialTheme.typography.titleMedium)
                                    Text("${workout.date} · ${workout.label} · ${workout.logs.size} sets")
                                    if (expandedId == id) workout.logs.forEach { Text(it.description(cycle?.unit.orEmpty())) }
                                }
                            }
                        } else if (workout is ImportedWorkout) ImportedWorkoutCard(workout, expandedId == workout.id) { expandedId = if (expandedId == workout.id) null else workout.id }
                        else if (workout is CompletedWorkout) WorkoutHistoryCard(
                            workout = workout,
                            expanded = expandedId == workout.id,
                            onToggle = { expandedId = if (expandedId == workout.id) null else workout.id },
                            onEditSet = { exerciseId, set -> editing = HistorySetRef(workout.id, exerciseId, set.number) to set },
                            onDelete = { onDeleteWorkout(workout.id) },
                            onSaveNote = { onSaveNote(workout.id, it) },
                            onShare = { sharing = workout.shareCard() },
                        )
                    }
                }
            }
        }
    }

    editing?.let { (ref, set) ->
        EditLoggedSetDialog(
            set = set,
            onDismiss = { editing = null },
            onSave = { w, r, rir ->
                onEditSet(ref, w, r, rir)
                editing = null
            },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun WorkoutHistoryCard(
    workout: CompletedWorkout,
    expanded: Boolean,
    onToggle: () -> Unit,
    onEditSet: (exerciseId: String, set: CompletedSet) -> Unit,
    onDelete: () -> Unit,
    onSaveNote: (String) -> Unit,
    onShare: () -> Unit,
) {
    val day = LocalDate.ofEpochDay(workout.epochDay)
    Surface(
        onClick = onToggle,
        shape = MaterialTheme.shapes.extraLarge,
        color = if (expanded) MaterialTheme.colorScheme.surfaceContainer else MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth().testTag("history_workout_${workout.id}"),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = day.format(DateTimeFormatter.ofPattern("EEE, MMM d", Locale.getDefault())).uppercase(),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    Text(workout.title, style = MaterialTheme.typography.titleMedium)
                }
                Icon(
                    imageVector = if (expanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                    contentDescription = if (expanded) "Collapse" else "Show sets",
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                ExpressiveChipBadge(text = "${workout.durationSeconds / 60} min", containerColor = MaterialTheme.colorScheme.surfaceContainerHigh, contentColor = MaterialTheme.colorScheme.onSurface)
                ExpressiveChipBadge(text = "${workout.workingSets} set${if (workout.workingSets == 1) "" else "s"}", containerColor = MaterialTheme.colorScheme.surfaceContainerHigh, contentColor = MaterialTheme.colorScheme.onSurface)
                ExpressiveChipBadge(text = "%,d lb".format(workout.volumeLbs), containerColor = MaterialTheme.colorScheme.surfaceContainerHigh, contentColor = MaterialTheme.colorScheme.onSurface)
                ExpressiveChipBadge(text = workout.effort.title, containerColor = MaterialTheme.colorScheme.secondaryContainer, contentColor = MaterialTheme.colorScheme.onSecondaryContainer)
            }
            if (workout.note.isNotBlank() && !expanded) {
                Text(workout.note, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            AnimatedVisibility(visible = expanded) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    workout.exercises.forEach { ex ->
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(ex.name, style = MaterialTheme.typography.titleSmall, modifier = Modifier.padding(bottom = 4.dp))
                            ex.sets.forEachIndexed { i, set ->
                                Surface(
                                    onClick = { onEditSet(ex.exerciseId, set) },
                                    shape = groupedCardShape(i, ex.sets.size, outer = 16.dp, inner = 4.dp),
                                    color = MaterialTheme.colorScheme.surfaceContainerHighest,
                                    modifier = Modifier.fillMaxWidth().testTag("history_set_${workout.id}_${ex.exerciseId}_${set.number}"),
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Text(
                                            text = if (set.isWorking) "${set.number}" else "W",
                                            style = MaterialTheme.typography.labelLarge,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.width(28.dp),
                                        )
                                        Text(
                                            text = "${set.loadText} lb × ${set.reps}",
                                            style = MaterialTheme.typography.bodyLarge,
                                            fontWeight = FontWeight.SemiBold,
                                            modifier = Modifier.weight(1f),
                                        )
                                        val rir = set.shownRir
                                        if (set.isWorking && rir != null) {
                                            Text(LocalEffortScale.current.named(rir), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        }
                                        if (set.prTypes.isNotEmpty()) {
                                            ExpressiveChipBadge(
                                                text = "PR",
                                                containerColor = MaterialTheme.colorScheme.primaryContainer,
                                                contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                                                modifier = Modifier.padding(start = 8.dp),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                    Text(
                        "Tap a set to correct what you lifted.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    var note by remember(workout.id, workout.note) { mutableStateOf(workout.note) }
                    OutlinedTextField(
                        value = note, onValueChange = { note = it }, label = { Text("Note on this workout") }, minLines = 1, maxLines = 5,
                        modifier = Modifier.fillMaxWidth().testTag("history_note"),
                    )
                    if (note.trim() != workout.note) TextButton(onClick = { onSaveNote(note) }, modifier = Modifier.testTag("history_note_save")) { Text("Save note") }
                    TextButton(onClick = onShare, shape = RoundedCornerShape(50), modifier = Modifier.testTag("history_share")) {
                        Icon(Icons.Filled.Share, contentDescription = null)
                        Text("Share picture", modifier = Modifier.padding(start = 6.dp))
                    }
                    TextButton(
                        onClick = onDelete,
                        shape = RoundedCornerShape(50),
                        modifier = Modifier.testTag("history_delete_${workout.id}"),
                    ) {
                        Icon(Icons.Filled.DeleteOutline, contentDescription = null, tint = MaterialTheme.colorScheme.error)
                        Text("Delete workout", color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(start = 6.dp))
                    }
                }
            }
        }
    }
}

/** The workout as a picture, with the sets that were records. */
private fun CompletedWorkout.shareCard() = ShareCard(
    kicker = "Pursuit Iron · $dateLabel", title = title, line = "${durationSeconds / 60} min · $workingSets set" + if (workingSets == 1) "" else "s",
    weighedLine = "%,d lb".format(volumeLbs),
    rows = exercises.flatMap { ex -> ex.sets.filter { it.prTypes.isNotEmpty() }.map { ShareCard.Row(ex.name, "${it.loadText} lb × ${it.reps}") } }
        .ifEmpty { exercises.mapNotNull { ex -> ShareCard.lift(ex.name, ex.sets.filter { it.isWorking }.map { it.load to it.reps }) } },
)

/** Correct a logged set. Values outside a plausible range can't be saved. */
@Composable
private fun EditLoggedSetDialog(
    set: CompletedSet,
    onDismiss: () -> Unit,
    onSave: (loadLbs: Double, reps: Int, rir: Int?) -> Unit,
) {
    var weight by remember(set) { mutableStateOf(set.loadText) }
    var reps by remember(set) { mutableStateOf(set.reps.toString()) }
    val scale = LocalEffortScale.current
    var rir by remember(set) { mutableStateOf(set.shownRir?.let(scale::value).orEmpty()) }
    // The text shows one decimal; a load left alone keeps its exact value.
    val w = if (weight == set.loadText) set.load else weight.toDoubleOrNull()?.takeIf { it in 0.0..2000.0 }
    val r = reps.toIntOrNull()?.takeIf { it in 0..100 }
    // Blank means the set wasn't rated.
    val e = rir.toIntOrNull()?.let(scale::rirOf)
    val rirOk = !set.isWorking || rir.isBlank() || e != null
    val numbers = KeyboardOptions(keyboardType = KeyboardType.Number)

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (set.isWorking) "Edit set ${set.number}" else "Edit warm-up") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = weight, onValueChange = { weight = it.replace(',', '.').filter { c -> c.isDigit() || c == '.' }.take(6) },
                    label = { Text("Weight (lb)") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), isError = w == null,
                    modifier = Modifier.fillMaxWidth().testTag("history_edit_weight"),
                )
                OutlinedTextField(
                    value = reps, onValueChange = { reps = it.filter(Char::isDigit).take(3) },
                    label = { Text("Reps") }, singleLine = true, keyboardOptions = numbers, isError = r == null,
                    modifier = Modifier.fillMaxWidth().testTag("history_edit_reps"),
                )
                if (set.isWorking) {
                    OutlinedTextField(
                        value = rir, onValueChange = { rir = it.filter(Char::isDigit).take(2) },
                        label = { Text(scale.label) }, singleLine = true, keyboardOptions = numbers, isError = !rirOk,
                        modifier = Modifier.fillMaxWidth().testTag("history_edit_rir"),
                    )
                }
                if (set.prTypes.isNotEmpty()) {
                    Text(
                        "Changing this set removes its PR mark.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = { if (w != null && r != null && rirOk) onSave(w, r, if (set.isWorking) e else set.shownRir) },
                enabled = w != null && r != null && rirOk,
                modifier = Modifier.testTag("history_edit_save"),
            ) { Text("Save") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

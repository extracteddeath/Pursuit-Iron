// Pursuit Iron — ui/screens/ScheduleScreen.kt
//
// The program's schedule: in order on any day, or on fixed weekdays, with
// moving, skipping and restoring workouts. The engine keeps order and spacing.
@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.engine.ScheduleText
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.ui.components.called
import iron.shared.ScheduleChoice
import iron.shared.ScheduleView
import iron.shared.ScheduledSession
import java.time.LocalDate

private const val DAY_MS = 86_400_000L

@Composable
fun ScheduleScreen(
    schedule: ScheduleView?,
    onBack: () -> Unit,
    onChange: (ScheduleChoice, done: String) -> Unit,
    modifier: Modifier = Modifier,
) {
    var moving by remember { mutableStateOf<ScheduledSession?>(null) }
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack, modifier = Modifier.testTag("schedule_back_button")) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.cd_back))
                }
                Text("Schedule", style = MaterialTheme.typography.headlineMedium, modifier = Modifier.asHeading())
            }
        },
        modifier = modifier,
    ) { inner ->
        Box(modifier = Modifier.fillMaxSize().padding(inner), contentAlignment = Alignment.TopCenter) {
            LazyColumn(
                modifier = Modifier.fillMaxSize().widthIn(max = 720.dp),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                if (schedule == null) {
                    item { Card { Text("Create a program to schedule its workouts.", style = MaterialTheme.typography.bodyMedium) } }
                    return@LazyColumn
                }
                item { DaysCard(schedule, onChange) }
                item {
                    Card {
                        Text("Coming up", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
                        if (schedule.upcoming.isEmpty()) Text("No workouts left in this program.", style = MaterialTheme.typography.bodyMedium)
                        schedule.upcoming.forEachIndexed { i, s ->
                            SessionRow(s, when {
                                s.missed -> "Missed ${s.date?.let(ScheduleText::date).orEmpty()}"
                                s.date == schedule.today -> "Today"
                                else -> s.date?.let(ScheduleText::date) ?: if (i == 0) "Next" else "Then"
                            }) {
                                if (schedule.fixed) TextButton(onClick = { moving = s }, modifier = Modifier.testTag("schedule_move_$i")) { Text("Move") }
                                // Only the next workout can be skipped, and on fixed weekdays not before its day.
                                val due = s.date == null || s.date!! <= schedule.today
                                if (i == 0 && due) TextButton(onClick = { onChange(ScheduleChoice.Skip(s.id), "${s.title} skipped") }, modifier = Modifier.testTag("schedule_skip")) { Text("Skip") }
                            }
                        }
                    }
                }
                if (schedule.skipped.isNotEmpty()) item {
                    Card {
                        Text("Skipped", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
                        schedule.skipped.forEachIndexed { i, s ->
                            SessionRow(s, s.date?.let(ScheduleText::date) ?: "Week ${s.week}") {
                                TextButton(onClick = { onChange(ScheduleChoice.Restore(s.id), "${s.title} restored") }, modifier = Modifier.testTag("schedule_restore_$i")) { Text("Restore") }
                            }
                        }
                    }
                }
            }
        }
    }
    moving?.let { s ->
        MoveDialog(s, today = schedule?.today ?: return@let, onDismiss = { moving = null }) { date, rest ->
            moving = null
            onChange(ScheduleChoice.Move(s.id, date, rest), "${s.title} moved to ${ScheduleText.date(date)}")
        }
    }
}

@Composable
private fun DaysCard(schedule: ScheduleView, onChange: (ScheduleChoice, String) -> Unit) = Card {
    val count = schedule.days.size
    val current = schedule.days.mapNotNull { it.weekday }.toSet()
    var picking by remember(schedule.fixed) { mutableStateOf(schedule.fixed) }
    var days by remember(current) { mutableStateOf(current) }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        FilterChip(
            selected = !picking, label = { Text("Any day, in order") }, modifier = Modifier.testTag("schedule_any_day"),
            onClick = { picking = false; if (schedule.fixed) onChange(ScheduleChoice.AnyDay, "Workouts run in order on any day") },
        )
        FilterChip(selected = picking, onClick = { picking = true }, label = { Text("Fixed weekdays") }, modifier = Modifier.testTag("schedule_fixed"))
    }
    if (!picking) {
        Text("Your next workout waits until you train. Miss a day and nothing doubles up.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        return@Card
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        ScheduleText.weekdays.forEachIndexed { d, label ->
            FilterChip(selected = d in days, onClick = { days = if (d in days) days - d else days + d }, label = { Text(label) }, modifier = Modifier.testTag("schedule_day_$d"))
        }
    }
    Text(
        if (days.size != count) "Pick $count days for this program's $count workouts a week."
        else if (days != current) "Workouts keep their order."
        else schedule.days.filter { it.weekday != null }.sortedBy { it.weekday }.joinToString(" · ") { "${ScheduleText.weekdays[it.weekday!!]}: ${it.title}" },
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    if (days != current) {
        Button(onClick = { onChange(ScheduleChoice.Weekdays(days), "Training days saved") }, enabled = days.size == count, modifier = Modifier.testTag("schedule_save_days")) { Text("Save days") }
    }
}

@Composable
private fun SessionRow(session: ScheduledSession, detail: String, actions: @Composable () -> Unit) {
    Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Column(modifier = Modifier.weight(1f)) {
            Text(session.title, style = MaterialTheme.typography.titleSmall)
            Text(detail, style = MaterialTheme.typography.bodySmall, color = if (session.missed) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant)
        }
        actions()
    }
}

@Composable
private fun MoveDialog(session: ScheduledSession, today: String, onDismiss: () -> Unit, onMove: (String, Boolean) -> Unit) {
    // The picker works in UTC milliseconds at the start of a day.
    val first = LocalDate.parse(today).toEpochDay()
    val state = rememberDatePickerState(initialSelectedDateMillis = maxOf(first, session.date?.let { LocalDate.parse(it).toEpochDay() } ?: first) * DAY_MS)
    var rest by remember { mutableStateOf(false) }
    val picked = state.selectedDateMillis?.let { LocalDate.ofEpochDay(it / DAY_MS) }
    DatePickerDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            TextButton(
                onClick = { picked?.let { onMove(it.toString(), rest) } },
                enabled = picked != null && picked.toEpochDay() >= first && picked.toString() != session.date,
                modifier = Modifier.testTag("schedule_move_confirm"),
            ) { Text("Move") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    ) {
        DatePicker(state = state, title = { Text("Move ${session.title}", modifier = Modifier.padding(start = 24.dp, top = 16.dp)) }, modifier = Modifier.weight(1f, fill = false))
        Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 24.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Move later workouts too", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
            Switch(checked = rest, onCheckedChange = { rest = it }, modifier = Modifier.testTag("schedule_move_rest").called("Move later workouts too"))
        }
    }
}

@Composable
private fun Card(content: @Composable ColumnScope.() -> Unit) {
    Surface(shape = MaterialTheme.shapes.extraLarge, color = MaterialTheme.colorScheme.surfaceContainerLow, modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp), content = content)
    }
}

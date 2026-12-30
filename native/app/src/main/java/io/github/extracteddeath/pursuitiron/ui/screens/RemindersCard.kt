// Pursuit Iron — ui/screens/RemindersCard.kt
//
// Settings › Reminders and widget: the workout reminder (platform/WorkoutReminder.kt)
// and the home screen widget (platform/TodayWidget.kt). Android only.

package io.github.extracteddeath.pursuitiron.ui.screens

import android.Manifest
import android.os.Build
import android.text.format.DateFormat
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import io.github.extracteddeath.pursuitiron.model.clockText
import io.github.extracteddeath.pursuitiron.platform.TodayWidget
import io.github.extracteddeath.pursuitiron.platform.WorkoutReminder
import io.github.extracteddeath.pursuitiron.ui.components.called
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape

/** The times offered: before work, midday, after work and evening. */
private val REMINDER_TIMES = listOf(6 * 60, 12 * 60, 18 * 60, 20 * 60)

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun RemindersCard(on: Boolean, minuteOfDay: Int, days: String, onChange: (on: Boolean, minuteOfDay: Int) -> Unit) {
    val context = LocalContext.current
    var allowed by remember { mutableStateOf(WorkoutReminder.allowed(context)) }
    // Back from Android's own settings page, the answer may be another one.
    LifecycleResumeEffect(Unit) {
        allowed = WorkoutReminder.allowed(context)
        onPauseOrDispose { }
    }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { allowed = WorkoutReminder.allowed(context) }
    fun askIfNeeded() { if (!allowed && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) ask.launch(Manifest.permission.POST_NOTIFICATIONS) }

    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        val canPin = remember { TodayWidget.canPin(context) }
        val cards = if (canPin) 2 else 1
        Surface(shape = groupedCardShape(0, cards, outer = 22.dp, inner = 6.dp), color = MaterialTheme.colorScheme.surfaceContainerLow, modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                        Text("Workout reminder", style = MaterialTheme.typography.titleSmall)
                        Text(
                            if (on) "$days. Never after you've trained." else "Follows your plan: only on days with a workout, and never after you've trained",
                            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Switch(checked = on, onCheckedChange = { if (it) askIfNeeded(); onChange(it, minuteOfDay) }, modifier = Modifier.testTag("settings_reminder_switch").called("Workout reminder"))
                }
                if (on) {
                    val use24 = DateFormat.is24HourFormat(context)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        REMINDER_TIMES.forEach { at ->
                            FilterChip(selected = at == minuteOfDay, onClick = { onChange(true, at) }, label = { Text(clockText(at, use24).replace(":00 ", " ")) }, modifier = Modifier.testTag("settings_reminder_${at / 60}"))
                        }
                    }
                    if (!allowed) {
                        Text("Notifications are off for Pursuit Iron. Allow them once and your reminder starts working.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
                        FilledTonalButton(onClick = { runCatching { context.startActivity(WorkoutReminder.settings(context)) } }, modifier = Modifier.testTag("settings_reminder_allow")) { Text("Allow notifications") }
                    }
                }
            }
        }
        if (canPin) Surface(shape = groupedCardShape(1, 2, outer = 22.dp, inner = 6.dp), color = MaterialTheme.colorScheme.surfaceContainerLow, modifier = Modifier.fillMaxWidth()) {
            Row(modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                    Text("Home screen widget", style = MaterialTheme.typography.titleSmall)
                    Text("Your next workout, or the one you're in", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                FilledTonalButton(onClick = { TodayWidget.pin(context) }, modifier = Modifier.testTag("settings_widget_add")) { Text("Add") }
            }
        }
    }
}

// Pursuit Iron — ui/screens/SecondaryScreens.kt
//
// Secondary full-screen pages: Settings, Tools, Search, Strength standards and
// Injury journal.

package io.github.extracteddeath.pursuitiron.ui.screens

import io.github.extracteddeath.pursuitiron.model.EffortScale
import io.github.extracteddeath.pursuitiron.ui.LocalEffortScale
import io.github.extracteddeath.pursuitiron.ui.EffortScaleBar
import io.github.extracteddeath.pursuitiron.ui.components.ActionListRow

import androidx.compose.material3.TextButton

import androidx.compose.material3.AlertDialog

import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Restore

import androidx.compose.material.icons.filled.Upload

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Palette
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.ExerciseCatalog
import io.github.extracteddeath.pursuitiron.model.ProgressionMethod
import io.github.extracteddeath.pursuitiron.model.ToolsTab
import io.github.extracteddeath.pursuitiron.model.TrainingPreferences
import io.github.extracteddeath.pursuitiron.model.WarmupPreset
import io.github.extracteddeath.pursuitiron.model.TodaySnapshot
import io.github.extracteddeath.pursuitiron.model.WeightUnit
import io.github.extracteddeath.pursuitiron.model.estimateOneRepMax
import io.github.extracteddeath.pursuitiron.model.rirAdjustedWeight
import io.github.extracteddeath.pursuitiron.model.weekdayLabels
import io.github.extracteddeath.pursuitiron.ui.components.AnimatedStatText
import io.github.extracteddeath.pursuitiron.ui.components.AppearanceThemePicker
import io.github.extracteddeath.pursuitiron.ui.components.CircularScoreRing
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveBadgeShape
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.InlineBarbellPlates
import io.github.extracteddeath.pursuitiron.ui.components.InteractivePlateLoader
import io.github.extracteddeath.pursuitiron.ui.components.MorphingShapeBadge
import io.github.extracteddeath.pursuitiron.ui.components.SegmentedPillBar
import io.github.extracteddeath.pursuitiron.ui.components.WavyExpressiveProgressBar
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.ui.components.called
import io.github.extracteddeath.pursuitiron.ui.components.chosen
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatLarge
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatMedium
import io.github.extracteddeath.pursuitiron.ui.theme.ThemePalette
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.engine.ScheduleText
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import iron.shared.ScheduleView

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen(
    uiState: PursuitUiState,
    onBack: () -> Unit,
    onSelectPalette: (ThemePalette) -> Unit,
    onSetDarkTheme: (Boolean) -> Unit,
    onToggleSetting: (String) -> Unit,
    /** Next-set coaching and adaptive rest belong to the program, so the engine keeps them. */
    onToggleReview: (String) -> Unit,
    onSetWeightUnit: (WeightUnit) -> Unit,
    onUpdateTrainingPrefs: ((TrainingPreferences) -> TrainingPreferences) -> Unit,
    schedule: ScheduleView?,
    onOpenSchedule: () -> Unit,
    onToggleWeekday: (Int) -> Unit,
    onSetFlexibleSchedule: (Boolean) -> Unit,
    onReplayOnboarding: () -> Unit,
    engineProblem: @Composable () -> Unit = {},
    onOpenAbout: () -> Unit = {},
    onBackup: () -> Unit = {},
    onRestore: () -> Unit = {},
    onImportHistory: () -> Unit = {},
    /** The automatic copies on this phone (shared auto-backup-plan.mjs); null until the engine has read them. */
    autoCopies: iron.shared.BackupPlan? = null,
    onRestoreCopy: (String) -> Unit = {},
    onSetReminder: (Boolean, Int) -> Unit = { _, _ -> },
    modifier: Modifier = Modifier,
) {
    val prefs = uiState.trainingPrefs
    var confirmRestore by remember { mutableStateOf(false) }
    var copy by remember { mutableStateOf<iron.shared.BackupRow?>(null) }
    copy?.let { c ->
        AlertDialog(
            onDismissRequest = { copy = null },
            title = { Text("Restore ${c.title}?") },
            text = { Text("This copy: ${c.detail}. On this phone now: ${some(uiState.workoutHistory.size, "workout")} · ${some(uiState.savedPrograms.size, "program")}. Everything here is replaced by the copy. What is here now is kept in the list first, so you can go back.") },
            confirmButton = { TextButton(onClick = { copy = null; onRestoreCopy(c.id) }, modifier = Modifier.testTag("settings_copy_confirm")) { Text("Restore") } },
            dismissButton = { TextButton(onClick = { copy = null }) { Text("Cancel") } },
        )
    }
    if (confirmRestore) {
        AlertDialog(
            onDismissRequest = { confirmRestore = false },
            title = { Text("Restore a backup?") },
            text = { Text("Everything on this device is replaced by the backup: programs, gyms, settings and workout history. You can undo right after.") },
            confirmButton = {
                TextButton(onClick = { confirmRestore = false; onRestore() }, modifier = Modifier.testTag("settings_restore_confirm")) { Text("Choose file") }
            },
            dismissButton = { TextButton(onClick = { confirmRestore = false }) { Text("Cancel") } },
        )
    }
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onBack, modifier = Modifier.testTag("settings_back_button")) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.cd_back))
                }
                Text("Appearance & Settings", style = MaterialTheme.typography.headlineMedium, modifier = Modifier.asHeading())
            }
        },
        modifier = modifier,
    ) { innerPadding ->
        Box(modifier = Modifier.fillMaxSize().padding(innerPadding), contentAlignment = Alignment.TopCenter) {
            LazyColumn(
                modifier = Modifier.fillMaxSize().widthIn(max = 720.dp),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                item {
                    Text("APPEARANCE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }

                item {
                    AppearanceThemePicker(
                        selectedPalette = uiState.themePalette,
                        isDarkTheme = uiState.isDarkTheme,
                        onSelectPalette = onSelectPalette,
                        onSetDarkTheme = onSetDarkTheme,
                        collapsible = true,
                        initiallyExpanded = true,
                        testTagPrefix = "settings",
                    )
                }

                item {
                    SettingsSwitchCard(
                        title = "Comfort motion",
                        subtitle = "Reduces spring motion and morphs",
                        checked = uiState.comfortMotion,
                        onToggle = { onToggleSetting("comfort") },
                        tag = "settings_comfort_motion_switch",
                    )
                }

                item {
                    Text("UNITS & ROUNDING", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }

                item {
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(14.dp),
                        ) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("Weight unit", style = MaterialTheme.typography.titleSmall)
                                SegmentedPillBar(
                                    options = listOf("Pounds (lb)", "Kilograms (kg)"),
                                    selectedIndex = if (prefs.weightUnit == WeightUnit.Lb) 0 else 1,
                                    onSelect = { idx ->
                                        onSetWeightUnit(if (idx == 0) WeightUnit.Lb else WeightUnit.Kg)
                                    },
                                    testTagPrefix = "settings_unit",
                                )
                            }

                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("Effort scale", style = MaterialTheme.typography.titleSmall)
                                EffortScaleBar("settings_effort") { scale -> onUpdateTrainingPrefs { it.copy(effortScale = scale) } }
                                Text("Reps in reserve, or RPE: 2 RIR is RPE 8. You can also switch it from a workout's lineup.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }

                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("Plate rounding increment", style = MaterialTheme.typography.titleSmall)
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    listOf(2.5f, 5f, 10f).forEach { step ->
                                        val selected = prefs.plateRoundingStepLbs == step
                                        val label = if (step % 1f == 0f) "${step.toInt()} lb" else "$step lb"
                                        FilterChip(
                                            selected = selected,
                                            onClick = { onUpdateTrainingPrefs { it.copy(plateRoundingStepLbs = step) } },
                                            label = { Text(label) },
                                            modifier = Modifier.testTag("settings_round_${step.toString().replace('.', '_')}"),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                item {
                    Text("PRESCRIPTION DEFAULTS", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }

                item {
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Text(
                                text = "Applied when generating new programs & templates",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            AnimatedStatText(
                                text = "Preview: 4 × ${prefs.defaultRepLow}–${prefs.defaultRepHigh} @ ${LocalEffortScale.current.named(prefs.defaultRirLow, prefs.defaultRirHigh)}",
                                style = MaterialTheme.typography.labelLarge,
                                color = MaterialTheme.colorScheme.primary,
                            )
                            SettingsStepperRow(
                                label = "Default rep floor",
                                valueLabel = "${prefs.defaultRepLow} reps",
                                onMinus = {
                                    onUpdateTrainingPrefs {
                                        val low = (it.defaultRepLow - 1).coerceIn(3, 18)
                                        it.copy(defaultRepLow = low, defaultRepHigh = it.defaultRepHigh.coerceAtLeast(low + 1))
                                    }
                                },
                                onPlus = {
                                    onUpdateTrainingPrefs {
                                        val low = (it.defaultRepLow + 1).coerceIn(3, 18)
                                        it.copy(defaultRepLow = low, defaultRepHigh = it.defaultRepHigh.coerceAtLeast(low + 1))
                                    }
                                },
                                tagPrefix = "settings_rep_low",
                            )
                            SettingsStepperRow(
                                label = "Default rep ceiling",
                                valueLabel = "${prefs.defaultRepHigh} reps",
                                onMinus = {
                                    onUpdateTrainingPrefs {
                                        it.copy(defaultRepHigh = (it.defaultRepHigh - 1).coerceAtLeast(it.defaultRepLow + 1))
                                    }
                                },
                                onPlus = {
                                    onUpdateTrainingPrefs {
                                        it.copy(defaultRepHigh = (it.defaultRepHigh + 1).coerceAtMost(25))
                                    }
                                },
                                tagPrefix = "settings_rep_high",
                            )
                            val scale = LocalEffortScale.current
                            // A higher RPE is fewer reps in reserve.
                            fun moveEffort(by: Int) = onUpdateTrainingPrefs {
                                val low = (it.defaultRirLow + if (scale == EffortScale.Rpe) -by else by).coerceIn(0, 3)
                                it.copy(defaultRirLow = low, defaultRirHigh = (low + 2).coerceAtMost(5))
                            }
                            SettingsStepperRow(
                                label = "Default ${scale.label} range",
                                valueLabel = scale.named(prefs.defaultRirLow, prefs.defaultRirHigh),
                                onMinus = { moveEffort(-1) },
                                onPlus = { moveEffort(1) },
                                tagPrefix = "settings_rir",
                            )

                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("Default progression rule", style = MaterialTheme.typography.titleSmall)
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    listOf(
                                        ProgressionMethod.Auto,
                                        ProgressionMethod.DoubleProgression,
                                        ProgressionMethod.LinearLp,
                                        ProgressionMethod.WaveLoading,
                                    ).forEach { method ->
                                        FilterChip(
                                            selected = prefs.defaultProgression == method,
                                            onClick = { onUpdateTrainingPrefs { it.copy(defaultProgression = method) } },
                                            label = { Text(method.title) },
                                            modifier = Modifier.testTag("settings_prog_${method.name.lowercase()}"),
                                        )
                                    }
                                }
                            }

                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("Warmup protocol", style = MaterialTheme.typography.titleSmall)
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    WarmupPreset.entries.forEach { preset ->
                                        FilterChip(
                                            selected = prefs.warmupPreset == preset,
                                            onClick = { onUpdateTrainingPrefs { it.copy(warmupPreset = preset) } },
                                            label = { Text(preset.label) },
                                            modifier = Modifier.testTag("settings_warmup_${preset.name.lowercase()}"),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                item {
                    SettingsSwitchCard(
                        title = "Include empty bar warmup",
                        subtitle = "Always start barbell ramps with the empty bar",
                        checked = prefs.includeBarOnlyWarmup,
                        onToggle = { onUpdateTrainingPrefs { it.copy(includeBarOnlyWarmup = !it.includeBarOnlyWarmup) } },
                        tag = "settings_bar_warmup_switch",
                    )
                }

                item {
                    Text("TRAINING SCHEDULE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }

                item {
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            // A program in the engine has one schedule: its own.
                            if (schedule != null) {
                                Text("Training days", style = MaterialTheme.typography.titleSmall)
                                Text(ScheduleText.summary(schedule), style = MaterialTheme.typography.bodyMedium)
                                OutlinedButton(onClick = onOpenSchedule, modifier = Modifier.testTag("settings_open_schedule")) { Text("Change schedule") }
                                return@Column
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text("Schedule style", style = MaterialTheme.typography.titleSmall)
                                Text(
                                    text = if (prefs.flexibleSchedule) "Flexible" else "${prefs.trainingWeekdays.size} days / wk",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.primary,
                                )
                            }
                            SegmentedPillBar(
                                options = listOf("Fixed days", "Flexible"),
                                selectedIndex = if (prefs.flexibleSchedule) 1 else 0,
                                onSelect = { idx -> onSetFlexibleSchedule(idx == 1) },
                                testTagPrefix = "settings_schedule_mode",
                            )
                            if (prefs.flexibleSchedule) {
                                Text(
                                    text = "No fixed weekdays assigned. Plan and Today display your workouts as a rotating queue so you lift whenever you're ready.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            } else {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    (1..7).forEach { day ->
                                        val selected = day in prefs.trainingWeekdays
                                        Surface(
                                            onClick = { onToggleWeekday(day) },
                                            shape = RoundedCornerShape(14.dp),
                                            color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerHighest,
                                            modifier = Modifier
                                                .weight(1f)
                                                .height(48.dp)
                                                .testTag("settings_weekday_$day").chosen(selected),
                                        ) {
                                            Box(contentAlignment = Alignment.Center) {
                                                Text(
                                                    text = weekdayLabels[day - 1].second,
                                                    style = MaterialTheme.typography.labelLarge,
                                                    fontWeight = FontWeight.Bold,
                                                    color = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                                                )
                                            }
                                        }
                                    }
                                }
                                Text(
                                    text = "Unselected days act as recovery & rest slots across Plan and new programs.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }

                item {
                    Text("REST TIMERS & WORKOUT", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }

                item {
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            SettingsStepperRow(
                                label = "Compound rest",
                                valueLabel = "${prefs.compoundRestSec}s",
                                onMinus = { onUpdateTrainingPrefs { it.copy(compoundRestSec = (it.compoundRestSec - 15).coerceAtLeast(60)) } },
                                onPlus = { onUpdateTrainingPrefs { it.copy(compoundRestSec = (it.compoundRestSec + 15).coerceAtMost(360)) } },
                                tagPrefix = "settings_rest_compound",
                            )
                            SettingsStepperRow(
                                label = "Accessory rest",
                                valueLabel = "${prefs.accessoryRestSec}s",
                                onMinus = { onUpdateTrainingPrefs { it.copy(accessoryRestSec = (it.accessoryRestSec - 15).coerceAtLeast(45)) } },
                                onPlus = { onUpdateTrainingPrefs { it.copy(accessoryRestSec = (it.accessoryRestSec + 15).coerceAtMost(240)) } },
                                tagPrefix = "settings_rest_accessory",
                            )
                            SettingsStepperRow(
                                label = "Isolation rest",
                                valueLabel = "${prefs.isolationRestSec}s",
                                onMinus = { onUpdateTrainingPrefs { it.copy(isolationRestSec = (it.isolationRestSec - 15).coerceAtLeast(30)) } },
                                onPlus = { onUpdateTrainingPrefs { it.copy(isolationRestSec = (it.isolationRestSec + 15).coerceAtMost(180)) } },
                                tagPrefix = "settings_rest_isolation",
                            )
                        }
                    }
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        SettingsSwitchCard(
                            title = "Auto-start rest timer",
                            subtitle = "Starts countdown as soon as you log a set",
                            checked = prefs.autoStartRestTimer,
                            onToggle = { onUpdateTrainingPrefs { it.copy(autoStartRestTimer = !it.autoStartRestTimer) } },
                            tag = "settings_auto_rest_switch",
                            shape = groupedCardShape(0, 8, outer = 22.dp, inner = 6.dp),
                        )
                        SettingsSwitchCard(
                            title = "Rest timer in the status bar",
                            subtitle = "Pause, +30 s and Skip from any app, and an alert when rest is over",
                            checked = prefs.restNotification,
                            onToggle = { onUpdateTrainingPrefs { it.copy(restNotification = !it.restNotification) } },
                            tag = "settings_rest_notification_switch",
                            shape = groupedCardShape(1, 8, outer = 22.dp, inner = 6.dp),
                        )
                        SettingsSwitchCard(
                            title = "Rest haptics",
                            subtitle = "Gentle tap when rest timer hits zero",
                            checked = prefs.restAlertHaptics,
                            onToggle = { onUpdateTrainingPrefs { it.copy(restAlertHaptics = !it.restAlertHaptics) } },
                            tag = "settings_rest_haptics_switch",
                            shape = groupedCardShape(2, 8, outer = 22.dp, inner = 6.dp),
                        )
                        SettingsSwitchCard(
                            title = "Keep screen on",
                            subtitle = "While a workout is open",
                            checked = uiState.keepScreenOn,
                            onToggle = { onToggleSetting("keepScreenOn") },
                            tag = "settings_keep_screen_switch",
                            shape = groupedCardShape(3, 8, outer = 22.dp, inner = 6.dp),
                        )
                        SettingsSwitchCard(
                            title = "Next-set coaching",
                            subtitle = "Suggests a change mid-workout when a set misses or is easier than planned; you approve",
                            checked = uiState.nextSetCoaching,
                            onToggle = { onToggleReview("nextSetCoaching") },
                            tag = "settings_next_set_switch",
                            shape = groupedCardShape(4, 8, outer = 22.dp, inner = 6.dp),
                        )
                        SettingsSwitchCard(
                            title = "Lighter weights",
                            subtitle = "Lets next-set coaching go under the weight double progression set",
                            checked = uiState.lighterWeights,
                            onToggle = { onToggleReview("lighterWeights") },
                            tag = "settings_lighter_switch",
                            shape = groupedCardShape(5, 8, outer = 22.dp, inner = 6.dp),
                        )
                        SettingsSwitchCard(
                            title = "Adaptive rest",
                            subtitle = "Suggests longer or shorter rest from your sets; you approve",
                            checked = uiState.adaptiveRest,
                            onToggle = { onToggleReview("adaptiveRest") },
                            tag = "settings_adaptive_rest_switch",
                            shape = groupedCardShape(6, 8, outer = 22.dp, inner = 6.dp),
                        )
                        SettingsSwitchCard(
                            title = "+/- weight entry",
                            subtitle = "Steppers instead of the keyboard",
                            checked = uiState.stepperWeightEntry,
                            onToggle = { onToggleSetting("stepperEntry") },
                            tag = "settings_stepper_entry_switch",
                            shape = groupedCardShape(7, 8, outer = 22.dp, inner = 6.dp),
                        )
                    }
                }

                item {
                    Text("REMINDERS & WIDGET", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }

                item {
                    RemindersCard(uiState.workoutReminder, uiState.reminderMinute, TodaySnapshot.daysText(schedule), onSetReminder)
                }

                item {
                    Text("YOUR DATA", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        ActionListRow(
                            badgeText = null,
                            icon = Icons.Filled.Upload,
                            title = "Back up to a file",
                            subtitle = "Programs, gyms, settings and ${uiState.workoutHistory.size} workout${if (uiState.workoutHistory.size == 1) "" else "s"}",
                            trailingText = "Save",
                            onClick = onBackup,
                            testTag = "settings_backup_row",
                            shape = groupedCardShape(0, 3, outer = 22.dp, inner = 6.dp),
                        )
                        ActionListRow(
                            badgeText = null,
                            icon = Icons.Filled.Download,
                            title = "Restore from a file",
                            subtitle = "Replaces what's on this device",
                            trailingText = "Open",
                            onClick = { confirmRestore = true },
                            testTag = "settings_restore_row",
                            shape = groupedCardShape(1, 3, outer = 22.dp, inner = 6.dp),
                        )
                        ActionListRow(
                            badgeText = null,
                            icon = Icons.Filled.Download,
                            title = "Import from another app",
                            subtitle = "A CSV file from Hevy, Strong or Boostcamp",
                            trailingText = "Open",
                            onClick = onImportHistory,
                            testTag = "settings_import_row",
                            shape = groupedCardShape(2, 3, outer = 22.dp, inner = 6.dp),
                        )
                    }
                }

                item {
                    Text("AUTOMATIC COPIES", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        val rows = autoCopies?.rows.orEmpty()
                        rows.forEachIndexed { i, c ->
                            ActionListRow(
                                badgeText = null, icon = Icons.Filled.Restore, title = c.title, subtitle = c.detail, trailingText = "Restore", onClick = { copy = c },
                                testTag = "settings_copy_${c.id}", shape = groupedCardShape(i, rows.size, outer = 22.dp, inner = 6.dp),
                            )
                        }
                        autoCopies?.let { plan ->
                            if (rows.isEmpty()) Text(plan.latest, style = MaterialTheme.typography.bodyMedium)
                            Text("${plan.file} ${plan.note}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(horizontal = 4.dp, vertical = 8.dp).testTag("settings_copies_note"))
                        }
                    }
                }

                item {
                    Text("SETUP & PROFILE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }

                item {
                    Surface(
                        onClick = onReplayOnboarding,
                        shape = MaterialTheme.shapes.large,
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("settings_replay_onboarding_button"),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 16.dp, vertical = 14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Replay onboarding", style = MaterialTheme.typography.titleSmall)
                                Text(
                                    text = "Update theme, gender, bodyweight, gym & starting cycle",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            Text(
                                text = "Open",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.primary,
                            )
                        }
                    }
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        engineProblem()
                        ActionListRow(
                            badgeText = null,
                            icon = Icons.Filled.Info,
                            title = AboutText.title,
                            subtitle = "Report a problem · privacy · health note",
                            trailingText = "Open",
                            onClick = onOpenAbout,
                            testTag = "settings_about_row",
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun SettingsStepperRow(
    label: String,
    valueLabel: String,
    onMinus: () -> Unit,
    onPlus: () -> Unit,
    tagPrefix: String,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            IconButton(
                onClick = onMinus,
                modifier = Modifier.testTag("${tagPrefix}_minus"),
            ) {
                Icon(Icons.Filled.Remove, contentDescription = "Decrease $label")
            }
            Text(
                text = valueLabel,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.primary,
                modifier = Modifier.widthIn(min = 66.dp),
            )
            IconButton(
                onClick = onPlus,
                modifier = Modifier.testTag("${tagPrefix}_plus"),
            ) {
                Icon(Icons.Filled.Add, contentDescription = "Increase $label")
            }
        }
    }
}

@Composable
private fun SettingsSwitchCard(
    title: String,
    subtitle: String,
    checked: Boolean,
    onToggle: () -> Unit,
    tag: String,
    shape: androidx.compose.ui.graphics.Shape = MaterialTheme.shapes.large,
) {
    Surface(
        shape = shape,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                Text(title, style = MaterialTheme.typography.titleSmall)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Switch(
                checked = checked,
                onCheckedChange = { onToggle() },
                modifier = Modifier.testTag(tag).called(title),
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ToolsScreen(
    uiState: PursuitUiState,
    onBack: () -> Unit,
    onOpenGyms: () -> Unit,
    onSelectTab: (ToolsTab) -> Unit,
    onAdjustTargetLoad: (Int) -> Unit,
    onSelectBarWeight: (Int) -> Unit,
    onAdjustOneRm: (Int, Int) -> Unit,
    modifier: Modifier = Modifier,
    onSetTargetLoad: (Int) -> Unit = {},
) {
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                    IconButton(onClick = onBack, modifier = Modifier.testTag("tools_back_button")) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.cd_back))
                    }
                    Column {
                        Text("Tools", style = MaterialTheme.typography.headlineMedium, modifier = Modifier.asHeading())
                        Text(
                            text = "${uiState.activeGym.name} · max ${uiState.activeGym.maxLoadLbs(uiState.toolsBarWeight)} lb",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                OutlinedButton(
                    onClick = onOpenGyms,
                    shape = RoundedCornerShape(50),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                    modifier = Modifier.testTag("tools_configure_gym_button"),
                ) {
                    Text("Configure gym", style = MaterialTheme.typography.labelSmall)
                }
            }
        },
        modifier = modifier,
    ) { innerPadding ->
        Box(modifier = Modifier.fillMaxSize().padding(innerPadding), contentAlignment = Alignment.TopCenter) {
            LazyColumn(
                modifier = Modifier.fillMaxSize().widthIn(max = 720.dp),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                item {
                    SegmentedPillBar(
                        options = ToolsTab.entries.map { it.label },
                        selectedIndex = ToolsTab.entries.indexOf(uiState.toolsTab),
                        onSelect = { onSelectTab(ToolsTab.entries[it]) },
                        testTagPrefix = "tools_tab",
                    )
                }

                when (uiState.toolsTab) {
                    ToolsTab.Plates -> {
                        item {
                            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                Text("TARGET LOAD · LB", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Surface(
                                    shape = MaterialTheme.shapes.extraLarge,
                                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                    ) {
                                        Surface(
                                            onClick = { onAdjustTargetLoad(-5) },
                                            shape = CircleShape,
                                            color = MaterialTheme.colorScheme.surfaceContainerHighest,
                                            modifier = Modifier.size(48.dp).testTag("tools_plate_minus"),
                                        ) {
                                            Box(contentAlignment = Alignment.Center) { Icon(Icons.Filled.Remove, contentDescription = "Decrease") }
                                        }
                                        AnimatedStatText("${uiState.toolsTargetLoadText}", style = MonoStatLarge, color = MaterialTheme.colorScheme.onSurface)
                                        Surface(
                                            onClick = { onAdjustTargetLoad(5) },
                                            shape = CircleShape,
                                            color = MaterialTheme.colorScheme.surfaceContainerHighest,
                                            modifier = Modifier.size(48.dp).testTag("tools_plate_plus"),
                                        ) {
                                            Box(contentAlignment = Alignment.Center) { Icon(Icons.Filled.Add, contentDescription = "Increase") }
                                        }
                                    }
                                }

                                val bars = uiState.activeGym.barWeights
                                val barOptions = listOf(
                                    Triple("barbell", "Barbell ${bars.barbellLbs} lb", bars.barbellLbs),
                                    Triple("womens", "Women's ${bars.womensBarLbs} lb", bars.womensBarLbs),
                                    Triple("ez", "EZ ${bars.ezCurlBarLbs} lb", bars.ezCurlBarLbs),
                                    Triple("smith", "Smith ${bars.smithBarLbs} lb", bars.smithBarLbs),
                                    Triple("trap", "Trap ${bars.trapBarLbs} lb", bars.trapBarLbs),
                                    Triple("ssb", "SSB ${bars.ssbBarLbs} lb", bars.ssbBarLbs),
                                )
                                var selectedBarKey by remember { mutableStateOf("barbell") }
                                val activeBarKey = if (barOptions.any { it.first == selectedBarKey && it.third == uiState.toolsBarWeight }) {
                                    selectedBarKey
                                } else {
                                    barOptions.firstOrNull { it.third == uiState.toolsBarWeight }?.first ?: "barbell"
                                }
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    barOptions.forEach { (key, label, w) ->
                                        FilterChip(
                                            selected = activeBarKey == key,
                                            onClick = {
                                                selectedBarKey = key
                                                onSelectBarWeight(w)
                                            },
                                            label = { Text(label) },
                                            modifier = Modifier.testTag("tools_bar_chip_$key"),
                                            colors = FilterChipDefaults.filterChipColors(
                                                selectedContainerColor = MaterialTheme.colorScheme.primary,
                                                selectedLabelColor = MaterialTheme.colorScheme.onPrimary,
                                            ),
                                        )
                                    }
                                }

                                Surface(
                                    shape = MaterialTheme.shapes.extraLarge,
                                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(
                                        modifier = Modifier.padding(18.dp),
                                        verticalArrangement = Arrangement.spacedBy(18.dp),
                                    ) {
                                        InlineBarbellPlates(
                                            totalWeightLbs = uiState.toolsTargetLoadText,
                                            barWeightLbs = uiState.toolsBarWeight,
                                            platePairsOwned = uiState.activeGym.platePairsOwned,
                                            centered = true,
                                        )
                                        InteractivePlateLoader(
                                            totalWeightLbs = uiState.toolsTargetLoadText,
                                            barWeightLbs = uiState.toolsBarWeight,
                                            platePairsOwned = uiState.activeGym.platePairsOwned,
                                            onSetTotalLoad = onSetTargetLoad,
                                        )
                                    }
                                }
                            }
                        }
                    }

                    ToolsTab.OneRm -> {
                        val est = estimateOneRepMax(uiState.oneRmTestWeight, uiState.oneRmTestReps)
                        item {
                            Surface(
                                shape = MaterialTheme.shapes.extraLarge,
                                color = MaterialTheme.colorScheme.primaryContainer,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(
                                    modifier = Modifier.padding(20.dp),
                                    verticalArrangement = Arrangement.spacedBy(12.dp),
                                ) {
                                    Text("ESTIMATED 1RM", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onPrimaryContainer)
                                    AnimatedStatText("$est lb", style = MonoStatLarge, color = MaterialTheme.colorScheme.onPrimaryContainer)
                                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                                        ToolsCounter("Weight", "${uiState.oneRmTestWeight} lb", { onAdjustOneRm(-5, 0) }, { onAdjustOneRm(5, 0) }, Modifier.weight(1f))
                                        ToolsCounter("Reps", "${uiState.oneRmTestReps}", { onAdjustOneRm(0, -1) }, { onAdjustOneRm(0, 1) }, Modifier.weight(1f))
                                    }
                                }
                            }
                        }
                    }

                    ToolsTab.RirLoads -> {
                        val est = estimateOneRepMax(uiState.oneRmTestWeight, uiState.oneRmTestReps)
                        item {
                            Surface(
                                shape = MaterialTheme.shapes.large,
                                color = MaterialTheme.colorScheme.surface,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                    Text("Based on e1RM $est lb · 8 reps", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
                                    listOf(0, 1, 2, 3, 4).forEach { rir ->
                                        val load = rirAdjustedWeight(est, 8, rir)
                                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                            Text("RIR $rir", style = MaterialTheme.typography.bodyMedium)
                                            Text("$load lb", style = MonoStatMedium, color = MaterialTheme.colorScheme.primary)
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
}

@Composable
private fun ToolsCounter(
    label: String,
    value: String,
    onMinus: () -> Unit,
    onPlus: () -> Unit,
    modifier: Modifier,
) {
    Surface(modifier = modifier, shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surface.copy(alpha = 0.8f)) {
        Column(modifier = Modifier.padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(label, style = MaterialTheme.typography.labelSmall)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Surface(onClick = onMinus, shape = CircleShape, color = MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.minimumInteractiveComponentSize().size(36.dp)) {
                    Box(contentAlignment = Alignment.Center) { Icon(Icons.Filled.Remove, contentDescription = "Decrease $label", modifier = Modifier.size(16.dp)) }
                }
                Text(value, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                Surface(onClick = onPlus, shape = CircleShape, color = MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.minimumInteractiveComponentSize().size(36.dp)) {
                    Box(contentAlignment = Alignment.Center) { Icon(Icons.Filled.Add, contentDescription = "Increase $label", modifier = Modifier.size(16.dp)) }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SearchScreen(
    uiState: PursuitUiState,
    onBack: () -> Unit,
    onQueryChange: (String) -> Unit,
    onSelectFilter: (String) -> Unit,
    onInspectExercise: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val faqs = listOf(
        "How does Auto Coach decide changes?" to "When a block ends it compares what you logged with the plan (sets done, effort, hard misses) and drafts the next block. You approve every draft.",
        "What happens when I skip a workout?" to "It is dropped and counts as passed for the week. Progression, volume and streaks ignore it, and nothing is doubled up later.",
        "Why is a weight marked \"can't be loaded\"?" to "The prescribed weight cannot be built using the plates configured in your active gym.",
        "Is my data stored anywhere else?" to "Your training is kept on this phone. If Android's own backup is on, a copy also goes to your Google account with your other apps' backups; progress photos don't. Settings › Your data saves a copy to a file you choose.",
        AboutText.healthTitle to AboutText.health,
    )
    var expandedFaq by remember { mutableStateOf(1) }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                IconButton(onClick = onBack, modifier = Modifier.testTag("search_back_button")) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.cd_back))
                }
                OutlinedTextField(
                    value = uiState.searchQuery,
                    onValueChange = onQueryChange,
                    placeholder = { Text("Search ${ExerciseCatalog.all.size} lifts, patterns, help") },
                    leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                    singleLine = true,
                    shape = RoundedCornerShape(50),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedContainerColor = MaterialTheme.colorScheme.surface,
                        unfocusedContainerColor = MaterialTheme.colorScheme.surface,
                    ),
                    modifier = Modifier.weight(1f),
                )
            }
        },
        modifier = modifier,
    ) { innerPadding ->
        Box(modifier = Modifier.fillMaxSize().padding(innerPadding), contentAlignment = Alignment.TopCenter) {
            LazyColumn(
                modifier = Modifier.fillMaxSize().widthIn(max = 720.dp),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("All", "Exercises", "History", "Settings", "Help").forEach { tab ->
                            FilterChip(
                                selected = uiState.searchFilter == tab,
                                onClick = { onSelectFilter(tab) },
                                label = { Text(tab) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = MaterialTheme.colorScheme.primary,
                                    selectedLabelColor = MaterialTheme.colorScheme.onPrimary,
                                ),
                            )
                        }
                    }
                }

                item {
                    Text("TRY", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 6.dp)) {
                        listOf("incline", "plates", "row").forEach { term ->
                            Surface(
                                onClick = { onQueryChange(term) },
                                shape = RoundedCornerShape(50),
                                color = MaterialTheme.colorScheme.surface,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier.minimumInteractiveComponentSize(),
                            ) {
                                Text(term, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp))
                            }
                        }
                    }
                }

                if (uiState.searchQuery.isNotBlank()) {
                    val q = uiState.searchQuery.trim()
                    val matches = uiState.allExercises.filter {
                        it.name.contains(q, ignoreCase = true) ||
                            it.equipment.contains(q, ignoreCase = true) ||
                            it.subtitle.contains(q, ignoreCase = true) ||
                            it.pattern?.label?.contains(q, ignoreCase = true) == true ||
                            it.attachment.label.contains(q, ignoreCase = true) ||
                            it.benchAngle.label.contains(q, ignoreCase = true)
                    }
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            matches.forEachIndexed { idx, ex ->
                                val badgeShape = when (idx % 3) {
                                    0 -> ExpressiveBadgeShape.Cookie9
                                    1 -> ExpressiveBadgeShape.Clover4
                                    else -> ExpressiveBadgeShape.SoftBurst
                                }
                                Surface(
                                    onClick = { onInspectExercise(ex.id) },
                                    shape = groupedCardShape(idx, matches.size, outer = 22.dp, inner = 6.dp),
                                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        MorphingShapeBadge(
                                            badgeShape = badgeShape,
                                            size = 38.dp,
                                            containerColor = MaterialTheme.colorScheme.primaryContainer,
                                        ) {
                                            Text(
                                                text = ex.name.take(2).uppercase(),
                                                style = MaterialTheme.typography.labelMedium,
                                                fontWeight = FontWeight.Bold,
                                                color = MaterialTheme.colorScheme.onPrimaryContainer,
                                            )
                                        }
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(ex.name, style = MaterialTheme.typography.titleSmall)
                                            Text(ex.subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        }
                                        Text(
                                            text = uiState.recordFor(ex)?.let { "e1RM ${it.bestE1rmLbs} lb" } ?: ex.pattern?.label ?: ex.equipment,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.primary,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                item {
                    Text("HELP · WORKS OFFLINE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        faqs.forEachIndexed { idx, (q, a) ->
                            val open = expandedFaq == idx
                            Surface(
                                onClick = { expandedFaq = if (open) -1 else idx },
                                shape = groupedCardShape(idx, faqs.size, outer = 22.dp, inner = 6.dp),
                                color = MaterialTheme.colorScheme.surfaceContainerLow,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Text(q, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                                        Icon(if (open) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore, contentDescription = null)
                                    }
                                    AnimatedVisibility(visible = open) {
                                        Text(a, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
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

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun InjuryJournalScreen(
    uiState: PursuitUiState,
    onBack: () -> Unit,
    onToggleInjury: (String) -> Unit,
    onOpenAddInjury: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val active = uiState.injuries.filter { it.isActive }
    val resolved = uiState.injuries.filter { !it.isActive }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f),
                ) {
                    IconButton(onClick = onBack, modifier = Modifier.testTag("injury_back_button")) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.cd_back))
                    }
                    Column {
                        Text("Injury journal", style = MaterialTheme.typography.headlineMedium, modifier = Modifier.asHeading())
                        Text("Protects your training while something heals", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                Button(
                    onClick = onOpenAddInjury,
                    shape = RoundedCornerShape(50),
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("injury_add_button"),
                ) {
                    Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                    Text("Log", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(start = 4.dp))
                }
            }
        },
        modifier = modifier,
    ) { innerPadding ->
        Box(modifier = Modifier.fillMaxSize().padding(innerPadding), contentAlignment = Alignment.TopCenter) {
            LazyColumn(
                modifier = Modifier.fillMaxSize().widthIn(max = 720.dp),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item {
                    Text("ACTIVE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }

                items(active.size) { i ->
                    val entry = active[i]
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = extended.dangerContainer,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(entry.location, style = MaterialTheme.typography.titleMedium, color = extended.onDangerContainer)
                                Text(entry.dateRange, style = MaterialTheme.typography.bodySmall, color = extended.onDangerContainer)
                            }
                            Text(entry.summary, style = MaterialTheme.typography.bodyMedium, color = extended.onDangerContainer)
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                entry.tags.forEach { tag ->
                                    ExpressiveChipBadge(
                                        text = tag,
                                        containerColor = MaterialTheme.colorScheme.surface.copy(alpha = 0.85f),
                                        contentColor = MaterialTheme.colorScheme.onSurface,
                                    )
                                }
                            }
                            Button(
                                onClick = { onToggleInjury(entry.id) },
                                shape = RoundedCornerShape(50),
                                modifier = Modifier.fillMaxWidth().testTag("injury_resolve_${entry.id}"),
                            ) {
                                Text("Feels fine now")
                            }
                        }
                    }
                }

                item {
                    Text("RESOLVED", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        resolved.forEachIndexed { idx, entry ->
                            Surface(
                                shape = groupedCardShape(idx, resolved.size, outer = 22.dp, inner = 6.dp),
                                color = MaterialTheme.colorScheme.surfaceContainerLow,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(14.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(entry.location, style = MaterialTheme.typography.titleSmall)
                                        Text(entry.dateRange, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    OutlinedButton(
                                        onClick = { onToggleInjury(entry.id) },
                                        shape = RoundedCornerShape(50),
                                    ) {
                                        Text("Reopen")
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

private fun some(n: Int, one: String) = "$n $one" + if (n == 1) "" else "s"

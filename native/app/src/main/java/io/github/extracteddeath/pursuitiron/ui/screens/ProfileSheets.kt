// Pursuit Iron — ui/screens/ProfileSheets.kt
//
// You-tab sheets: log bodyweight and add injury.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Healing
import androidx.compose.material.icons.filled.MonitorWeight
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.model.BodyweightEntry
import io.github.extracteddeath.pursuitiron.ui.components.SparklineCanvas
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatLarge
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatSmall
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun LogBodyweightSheet(
    currentWeightLbs: Float,
    rollingAvgLbs: Float,
    history: List<BodyweightEntry>,
    onSave: (weightLbs: Float, note: String) -> Unit,
    onDismiss: () -> Unit,
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var weight by remember(currentWeightLbs) { mutableFloatStateOf(currentWeightLbs) }
    var note by remember { mutableStateOf("") }

    val previewPoints = remember(history, weight) {
        (history.map { it.weightLbs } + weight).takeLast(8)
    }
    val deltaFromAvg = weight - rollingAvgLbs

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        scrimColor = MaterialTheme.colorScheme.scrim.copy(alpha = 0.55f),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.primaryContainer,
                    modifier = Modifier.size(40.dp),
                ) {
                    Icon(
                        imageVector = Icons.Filled.MonitorWeight,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.padding(9.dp),
                    )
                }
                Column {
                    Text("Log bodyweight", style = MaterialTheme.typography.headlineSmall)
                    Text(
                        text = "Drives strength ratios and weekly trend",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            // Big readout + steppers
            Surface(
                shape = MaterialTheme.shapes.extraLarge,
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column {
                            Text(
                                text = "%.1f lb".format(weight),
                                style = MonoStatLarge,
                                color = MaterialTheme.colorScheme.primary,
                            )
                            Text(
                                text = "7-day avg %.1f lb (%+.1f)".format(rollingAvgLbs, deltaFromAvg),
                                style = MaterialTheme.typography.bodySmall,
                                color = if (kotlin.math.abs(deltaFromAvg) <= 0.6f) extended.successAccent
                                else MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        SparklineCanvas(
                            points = previewPoints,
                            lineColor = MaterialTheme.colorScheme.primary,
                            modifier = Modifier
                                .widthIn(min = 96.dp)
                                .height(38.dp),
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        OutlinedButton(
                            onClick = {
                                haptics.tick()
                                weight = (weight - 1.0f).coerceIn(80f, 400f)
                            },
                            shape = RoundedCornerShape(50),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp),
                            modifier = Modifier
                                .weight(1f)
                                .minimumInteractiveComponentSize()
                                .testTag("bw_minus_1"),
                        ) {
                            Text("-1.0", style = MonoStatSmall)
                        }
                        OutlinedButton(
                            onClick = {
                                haptics.tick()
                                weight = (weight - 0.5f).coerceIn(80f, 400f)
                            },
                            shape = RoundedCornerShape(50),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp),
                            modifier = Modifier
                                .weight(1f)
                                .minimumInteractiveComponentSize()
                                .testTag("bw_minus_half"),
                        ) {
                            Text("-0.5", style = MonoStatSmall)
                        }
                        OutlinedButton(
                            onClick = {
                                haptics.tick()
                                weight = (weight + 0.5f).coerceIn(80f, 400f)
                            },
                            shape = RoundedCornerShape(50),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp),
                            modifier = Modifier
                                .weight(1f)
                                .minimumInteractiveComponentSize()
                                .testTag("bw_plus_half"),
                        ) {
                            Text("+0.5", style = MonoStatSmall)
                        }
                        OutlinedButton(
                            onClick = {
                                haptics.tick()
                                weight = (weight + 1.0f).coerceIn(80f, 400f)
                            },
                            shape = RoundedCornerShape(50),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp),
                            modifier = Modifier
                                .weight(1f)
                                .minimumInteractiveComponentSize()
                                .testTag("bw_plus_1"),
                        ) {
                            Text("+1.0", style = MonoStatSmall)
                        }
                    }

                    // Quick relative presets
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        val presets = listOf(
                            "-0.5" to (currentWeightLbs - 0.5f),
                            "Hold" to currentWeightLbs,
                            "+0.5" to (currentWeightLbs + 0.5f),
                        )
                        presets.forEach { (label, target) ->
                            val selected = kotlin.math.abs(weight - target) < 0.05f
                            FilterChip(
                                selected = selected,
                                onClick = {
                                    haptics.tick()
                                    weight = target.coerceIn(80f, 400f)
                                },
                                label = { Text("$label (%.1f)".format(target)) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = MaterialTheme.colorScheme.primaryContainer,
                                    selectedLabelColor = MaterialTheme.colorScheme.onPrimaryContainer,
                                ),
                                modifier = Modifier.minimumInteractiveComponentSize(),
                            )
                        }
                    }
                }
            }

            OutlinedTextField(
                value = note,
                onValueChange = { note = it },
                label = { Text("Context note (optional)") },
                placeholder = { Text("e.g. Fasted morning, post-travel") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedContainerColor = MaterialTheme.colorScheme.surface,
                    unfocusedContainerColor = MaterialTheme.colorScheme.surface,
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("bw_note_input"),
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedButton(
                    onClick = onDismiss,
                    shape = RoundedCornerShape(50),
                    modifier = Modifier.height(50.dp),
                ) {
                    Text("Cancel")
                }
                Button(
                    onClick = {
                        haptics.confirm()
                        onSave(weight, note)
                    },
                    shape = RoundedCornerShape(50),
                    modifier = Modifier
                        .weight(1f)
                        .height(50.dp)
                        .testTag("bw_save_button"),
                ) {
                    Text("Save weight", style = MaterialTheme.typography.labelLarge)
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun AddInjurySheet(
    onSave: (location: String, severity: String, action: String, note: String) -> Unit,
    onDismiss: () -> Unit,
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    // The engine's injury journal: where, how bad, and what it does to the lifts that use that place.
    val locations = io.github.extracteddeath.pursuitiron.viewmodel.INJURY_REGIONS.keys.toList()
    val severities = listOf("Mild", "Moderate", "Sharp")
    val actions = listOf("Keep training", "Fewer sets", "Stop the lift")

    var selectedLocation by remember { mutableStateOf("Knee") }
    var selectedSeverity by remember { mutableStateOf("Moderate") }
    var selectedAction by remember { mutableStateOf("Fewer sets") }
    var note by remember { mutableStateOf("") }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        scrimColor = MaterialTheme.colorScheme.scrim.copy(alpha = 0.55f),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = extended.dangerContainer,
                    modifier = Modifier.size(40.dp),
                ) {
                    Icon(
                        imageVector = Icons.Filled.Healing,
                        contentDescription = null,
                        tint = extended.onDangerContainer,
                        modifier = Modifier.padding(9.dp),
                    )
                }
                Column {
                    Text("Log injury", style = MaterialTheme.typography.headlineSmall)
                    Text(
                        text = "Flags Auto Coach to protect affected patterns",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("BODY AREA", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    locations.forEach { loc ->
                        val selected = selectedLocation == loc
                        FilterChip(
                            selected = selected,
                            onClick = {
                                haptics.tick()
                                selectedLocation = loc
                            },
                            label = { Text(loc) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = MaterialTheme.colorScheme.primary,
                                selectedLabelColor = MaterialTheme.colorScheme.onPrimary,
                            ),
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("injury_loc_${loc.lowercase().replace(" ", "_")}"),
                        )
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("SEVERITY", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    severities.forEach { sev ->
                        val selected = selectedSeverity == sev
                        val bg = when {
                            selected && sev == "Sharp" -> extended.dangerContainer
                            selected && sev == "Moderate" -> extended.amberContainer
                            selected -> MaterialTheme.colorScheme.primaryContainer
                            else -> MaterialTheme.colorScheme.surface
                        }
                        val fg = when {
                            selected && sev == "Sharp" -> extended.onDangerContainer
                            selected && sev == "Moderate" -> extended.onAmberContainer
                            selected -> MaterialTheme.colorScheme.onPrimaryContainer
                            else -> MaterialTheme.colorScheme.onSurface
                        }
                        Surface(
                            onClick = {
                                haptics.tick()
                                selectedSeverity = sev
                            },
                            shape = RoundedCornerShape(50),
                            color = bg,
                            border = BorderStroke(
                                width = if (selected) 1.5.dp else 1.dp,
                                color = if (selected) fg.copy(alpha = 0.55f) else MaterialTheme.colorScheme.outlineVariant,
                            ),
                            modifier = Modifier
                                .weight(1f)
                                .minimumInteractiveComponentSize()
                                .testTag("injury_sev_${sev.lowercase()}"),
                        ) {
                            Row(
                                modifier = Modifier.padding(vertical = 10.dp),
                                horizontalArrangement = Arrangement.Center,
                            ) {
                                Text(
                                    text = sev,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                    color = fg,
                                )
                            }
                        }
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("PROTECTIVE ACTION", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    actions.forEach { act ->
                        val selected = selectedAction == act
                        FilterChip(
                            selected = selected,
                            onClick = {
                                haptics.tick()
                                selectedAction = act
                            },
                            label = { Text(act) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = extended.amberContainer,
                                selectedLabelColor = extended.onAmberContainer,
                            ),
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("injury_action_${act.lowercase().replace(" ", "_")}"),
                        )
                    }
                }
            }

            OutlinedTextField(
                value = note,
                onValueChange = { note = it },
                label = { Text("Note (optional)") },
                placeholder = { Text("e.g. Felt tight at bottom of squat") },
                singleLine = false,
                minLines = 2,
                maxLines = 3,
                shape = RoundedCornerShape(16.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedContainerColor = MaterialTheme.colorScheme.surface,
                    unfocusedContainerColor = MaterialTheme.colorScheme.surface,
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("injury_note_input"),
            )

            Spacer(modifier = Modifier.height(2.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedButton(
                    onClick = onDismiss,
                    shape = RoundedCornerShape(50),
                    modifier = Modifier.height(50.dp),
                ) {
                    Text("Cancel")
                }
                Button(
                    onClick = {
                        haptics.confirm()
                        onSave(selectedLocation, selectedSeverity, selectedAction, note)
                    },
                    shape = RoundedCornerShape(50),
                    modifier = Modifier
                        .weight(1f)
                        .height(50.dp)
                        .testTag("injury_save_button"),
                ) {
                    Text("Log injury", style = MaterialTheme.typography.labelLarge)
                }
            }
        }
    }
}

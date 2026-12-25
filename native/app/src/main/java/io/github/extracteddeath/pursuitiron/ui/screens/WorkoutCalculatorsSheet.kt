// Pursuit Iron — ui/screens/WorkoutCalculatorsSheet.kt
//
// In-workout calculators opened from the plate strip: plate loading for six bar
// presets and a 1RM calculator.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.BarWeightConfig
import io.github.extracteddeath.pursuitiron.model.GymProfile
import io.github.extracteddeath.pursuitiron.model.PercentageScheme
import io.github.extracteddeath.pursuitiron.model.PercentageSchemeConfig
import io.github.extracteddeath.pursuitiron.model.ProgressionMethod
import io.github.extracteddeath.pursuitiron.model.RewriteEngineRules
import io.github.extracteddeath.pursuitiron.model.StrengthSchemes
import io.github.extracteddeath.pursuitiron.model.TexasDayType
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import io.github.extracteddeath.pursuitiron.model.calculateInventoryBarbellPlates
import io.github.extracteddeath.pursuitiron.model.estimateOneRepMax
import io.github.extracteddeath.pursuitiron.ui.components.AnimatedStatText
import io.github.extracteddeath.pursuitiron.ui.components.InlineBarbellPlates
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatLarge
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatMedium
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatSmall
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import kotlin.math.roundToInt

/**
 * In-workout Calculators Quick Sheet launched when tapping the inline barbell plate strip.
 * Includes Plates tab (6 bar presets: Barbell, Women's, EZ, Smith, Trap, SSB) and 1RM tab.
 */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
internal fun WorkoutCalculatorsSheet(
    initialWeightLbs: Int,
    initialReps: Int,
    initialBarWeightLbs: Int,
    barWeights: BarWeightConfig,
    platePairsOwned: Map<Double, Int>,
    onApplyWeight: (Int) -> Unit,
    onDismiss: () -> Unit,
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val haptics = rememberPursuitHaptics()
    val extended = LocalPursuitColors.current

    var activeTab by remember { mutableIntStateOf(0) } // 0 = Plates, 1 = 1RM
    val barPresets = remember(barWeights) {
        listOf(
            Triple("barbell", "Barbell", barWeights.barbellLbs),
            Triple("womens", "Women's", barWeights.womensBarLbs),
            Triple("ez", "EZ bar", barWeights.ezCurlBarLbs),
            Triple("smith", "Smith", barWeights.smithBarLbs),
            Triple("trap", "Trap bar", barWeights.trapBarLbs),
            Triple("ssb", "SSB", barWeights.ssbBarLbs),
        )
    }
    var selectedBarKey by remember {
        mutableStateOf(barPresets.firstOrNull { it.third == initialBarWeightLbs }?.first ?: "barbell")
    }
    val selectedBarWeight = barPresets.firstOrNull { it.first == selectedBarKey }?.third ?: barWeights.barbellLbs
    var targetLoad by remember { mutableIntStateOf(initialWeightLbs.coerceAtLeast(selectedBarWeight)) }
    var oneRmWeight by remember { mutableIntStateOf(initialWeightLbs.coerceAtLeast(45)) }
    var oneRmReps by remember { mutableIntStateOf(initialReps.coerceIn(1, 20)) }

    val plateResult = remember(targetLoad, selectedBarWeight, platePairsOwned) {
        calculateInventoryBarbellPlates(
            totalWeightLbs = targetLoad,
            barWeightLbs = selectedBarWeight,
            platePairsOwned = platePairsOwned,
        )
    }
    val est1Rm = remember(oneRmWeight, oneRmReps) { estimateOneRepMax(oneRmWeight, oneRmReps) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        scrimColor = MaterialTheme.colorScheme.scrim.copy(alpha = 0.55f),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text("Calculators", style = MaterialTheme.typography.headlineMedium)
                    Text("Quick math without leaving your set", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = onDismiss, modifier = Modifier.testTag("calc_sheet_close")) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
            }

            SlimSegmentedToggle(
                options = listOf("Plates", "1RM estimate"),
                selectedIndex = activeTab,
                onSelect = { activeTab = it },
                fillWidth = true,
                testTagPrefix = "calc_tab",
            )

            if (activeTab == 0) {
                // 6 Bar Presets (2 rows × 3 columns cleanly proportioned)
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    barPresets.chunked(2).forEach { rowItems ->
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            rowItems.forEach { (key, label, weight) ->
                                val selected = key == selectedBarKey
                                Surface(
                                    onClick = {
                                        haptics.tick()
                                        selectedBarKey = key
                                        if (targetLoad < weight) targetLoad = weight
                                    },
                                    shape = MaterialTheme.shapes.medium,
                                    color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(
                                        width = if (selected) 1.5.dp else 1.dp,
                                        color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                                    ),
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(54.dp)
                                        .testTag("calc_bar_$key"),
                                ) {
                                    Column(
                                        modifier = Modifier.padding(horizontal = 12.dp),
                                        verticalArrangement = Arrangement.Center,
                                        horizontalAlignment = Alignment.Start,
                                    ) {
                                        Text(
                                            text = label,
                                            style = MaterialTheme.typography.titleSmall,
                                            color = if (selected) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface,
                                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                        )
                                        Text(
                                            text = "$weight lb empty",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = if (selected) MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f) else MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                // Target weight stepper
                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Surface(
                            onClick = { haptics.tick(); targetLoad = (targetLoad - 5).coerceAtLeast(selectedBarWeight) },
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.surfaceContainerHighest,
                            modifier = Modifier.minimumInteractiveComponentSize().size(48.dp).testTag("calc_plate_minus"),
                        ) {
                            Box(contentAlignment = Alignment.Center) { Icon(Icons.Filled.Remove, contentDescription = "Decrease weight") }
                        }
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("Target weight (lb)", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            AnimatedStatText("$targetLoad", style = MonoStatLarge, color = MaterialTheme.colorScheme.onSurface)
                        }
                        Surface(
                            onClick = { haptics.tick(); targetLoad = (targetLoad + 5).coerceAtMost(1200) },
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.surfaceContainerHighest,
                            modifier = Modifier.minimumInteractiveComponentSize().size(48.dp).testTag("calc_plate_plus"),
                        ) {
                            Box(contentAlignment = Alignment.Center) { Icon(Icons.Filled.Add, contentDescription = "Increase weight") }
                        }
                    }
                }

                // Sleeve graphic + per-side plate chips
                Surface(
                    shape = MaterialTheme.shapes.extraLarge,
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        InlineBarbellPlates(
                            totalWeightLbs = targetLoad,
                            barWeightLbs = selectedBarWeight,
                            platePairsOwned = platePairsOwned,
                            centered = true,
                            showSummaryText = false,
                        )
                        if (plateResult.platesPerSide.isNotEmpty()) {
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
                                verticalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                plateResult.platesPerSide.forEach { p ->
                                    val label = if (p % 1.0 == 0.0) "${p.toInt()} lb" else "$p lb"
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = MaterialTheme.colorScheme.primaryContainer,
                                    ) {
                                        Text(
                                            text = label,
                                            style = MonoStatSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                                        )
                                    }
                                }
                            }
                        }
                        Text(
                            text = if (plateResult.platesPerSide.isEmpty()) {
                                "$selectedBarWeight lb bar only"
                            } else {
                                "$selectedBarWeight lb bar · ${plateResult.platesPerSide.size} per side"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }

                Button(
                    onClick = {
                        haptics.confirm()
                        onApplyWeight(plateResult.loadedTotalLbs)
                    },
                    shape = RoundedCornerShape(50),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(52.dp)
                        .testTag("calc_apply_plate_weight"),
                ) {
                    Icon(Icons.Filled.Check, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = if (plateResult.isExact) "Apply ${plateResult.loadedTotalLbs} lb to set" else "Apply closest (${plateResult.loadedTotalLbs} lb)",
                        style = MaterialTheme.typography.labelLarge,
                    )
                }
            } else {
                // 1RM Estimate Tab
                Surface(
                    shape = MaterialTheme.shapes.extraLarge,
                    color = MaterialTheme.colorScheme.primaryContainer,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        Text("ESTIMATED 1RM", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f), fontWeight = FontWeight.Bold)
                        AnimatedStatText("$est1Rm lb", style = MaterialTheme.typography.displayMedium, color = MaterialTheme.colorScheme.onPrimaryContainer)
                        Text("From $oneRmWeight lb × $oneRmReps reps", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f))
                    }
                }

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surface, modifier = Modifier.weight(1.1f)) {
                        Column(modifier = Modifier.padding(8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("Weight · lb", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                                IconButton(onClick = { haptics.tick(); oneRmWeight = (oneRmWeight - 5).coerceAtLeast(10) }, modifier = Modifier.testTag("calc_1rm_w_minus")) { Icon(Icons.Filled.Remove, contentDescription = "Decrease weight") }
                                Text("$oneRmWeight", style = MonoStatMedium)
                                IconButton(onClick = { haptics.tick(); oneRmWeight = (oneRmWeight + 5).coerceAtMost(1200) }, modifier = Modifier.testTag("calc_1rm_w_plus")) { Icon(Icons.Filled.Add, contentDescription = "Increase weight") }
                            }
                        }
                    }
                    Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surface, modifier = Modifier.weight(0.9f)) {
                        Column(modifier = Modifier.padding(8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("Reps", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                                IconButton(onClick = { haptics.tick(); oneRmReps = (oneRmReps - 1).coerceAtLeast(1) }, modifier = Modifier.testTag("calc_1rm_r_minus")) { Icon(Icons.Filled.Remove, contentDescription = "Decrease reps") }
                                Text("$oneRmReps", style = MonoStatMedium)
                                IconButton(onClick = { haptics.tick(); oneRmReps = (oneRmReps + 1).coerceAtMost(20) }, modifier = Modifier.testTag("calc_1rm_r_plus")) { Icon(Icons.Filled.Add, contentDescription = "Increase reps") }
                            }
                        }
                    }
                }

                // Training zone table (3RM / 5RM / 8RM / 10RM / 12RM)
                val zones = listOf(
                    Triple("3RM", 0.93, "Peak strength"),
                    Triple("5RM", 0.87, "Heavy strength"),
                    Triple("8RM", 0.80, "Strength-hypertrophy"),
                    Triple("10RM", 0.75, "Hypertrophy"),
                    Triple("12RM", 0.70, "Volume / metabolic"),
                )
                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("TRAINING ZONES", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.Bold)
                        zones.forEach { (rmLabel, pct, desc) ->
                            val roundedLoad = (((est1Rm * pct) / 5.0).roundToInt() * 5).coerceAtLeast(5)
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = MaterialTheme.colorScheme.surfaceContainerLow,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(start = 12.dp, end = 6.dp, top = 4.dp, bottom = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                        Text(rmLabel, style = MonoStatSmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                        Column {
                                            Text("$roundedLoad lb", style = MonoStatSmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
                                            Text("${(pct * 100).toInt()}% · $desc", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        }
                                    }
                                    SlimActionChip(
                                        selected = false,
                                        onClick = { haptics.confirm(); onApplyWeight(roundedLoad) },
                                        containerColor = extended.successContainer,
                                        border = null,
                                        modifier = Modifier.testTag("calc_use_${rmLabel.lowercase()}"),
                                    ) {
                                        Text("Use", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = extended.onSuccessContainer)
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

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

/**
 * Interactive Progression Rules & Engine Switcher Sheet launched from the tappable
 * progression badge in the workout logger header.
 */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
internal fun ProgressionRulesSheet(
    exercise: WorkoutExercise,
    /** From logged sets; 0 before any. */
    bestE1rmLbs: Int,
    gym: GymProfile,
    activeMethod: ProgressionMethod,
    whyDetail: String,
    onSelectMethod: (ProgressionMethod) -> Unit,
    onApplyScheme: (PercentageSchemeConfig) -> Unit,
    onClearScheme: () -> Unit,
    onDismiss: () -> Unit,
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val haptics = rememberPursuitHaptics()
    val existingScheme = exercise.percentageScheme
    var selectedTab by remember(existingScheme) { mutableIntStateOf(if (existingScheme != null) 1 else 0) }
    val inventory = remember(exercise.id, gym.id) { RewriteEngineRules.buildLoadInventory(exercise, gym) }
    val fallbackWorking = remember(exercise.id) {
        exercise.sets.firstOrNull { it.type.countsTowardProgression && it.weightLbs > 0 }?.weightLbs ?: 135
    }
    var draftScheme by remember(existingScheme) {
        mutableStateOf(existingScheme?.scheme ?: PercentageScheme.FiveThreeOne)
    }
    var draftBasis by remember(existingScheme, draftScheme) {
        mutableIntStateOf(
            if (existingScheme != null && existingScheme.scheme == draftScheme) {
                existingScheme.basisLbs
            } else {
                StrengthSchemes.suggestBasisLbs(draftScheme, bestE1rmLbs, fallbackWorking, inventory)
            }
        )
    }
    var draftWeek by remember(existingScheme, draftScheme) {
        mutableIntStateOf((existingScheme?.week ?: 1).coerceIn(1, draftScheme.maxWeeks))
    }
    var draftStage by remember(existingScheme) {
        mutableIntStateOf(existingScheme?.safeStage ?: 1)
    }
    var draftTexasDay by remember(existingScheme) {
        mutableStateOf(existingScheme?.texasDay ?: TexasDayType.Volume)
    }
    var draftIsT2 by remember(existingScheme, draftScheme) {
        mutableStateOf(draftScheme.supportsT2 && (existingScheme?.isT2 == true))
    }

    val previewConfig = remember(draftScheme, draftBasis, draftWeek, draftStage, draftTexasDay, draftIsT2) {
        PercentageSchemeConfig(
            scheme = draftScheme,
            basisLbs = draftBasis.coerceAtLeast(45),
            week = draftWeek.coerceIn(1, draftScheme.maxWeeks),
            gzclpStage = draftStage.coerceIn(1, 3),
            texasDay = draftTexasDay,
            isT2 = draftIsT2 && draftScheme.supportsT2,
        )
    }
    val previewTargets = remember(previewConfig, inventory) {
        StrengthSchemes.resolveTargets(previewConfig, inventory)
    }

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
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Progression engine", style = MaterialTheme.typography.headlineMedium)
                    Text("${exercise.name} · updates unlogged sets live", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = onDismiss, modifier = Modifier.testTag("progression_sheet_close")) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
            }

            // 2-segment mode toggle: Standard vs Percentage Strength Schemes
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = MaterialTheme.colorScheme.surfaceContainerHigh,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier.padding(4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    listOf("Standard" to 0, "Strength schemes" to 1).forEach { (label, idx) ->
                        val active = selectedTab == idx
                        Surface(
                            onClick = {
                                haptics.tick()
                                selectedTab = idx
                            },
                            shape = RoundedCornerShape(10.dp),
                            color = if (active) MaterialTheme.colorScheme.surface else androidx.compose.ui.graphics.Color.Transparent,
                            modifier = Modifier
                                .weight(1f)
                                .testTag("progression_tab_$idx"),
                        ) {
                            Box(
                                contentAlignment = Alignment.Center,
                                modifier = Modifier.padding(vertical = 10.dp),
                            ) {
                                Text(
                                    text = label,
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                                    color = if (active) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
            }

            if (selectedTab == 0) {
                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.Top,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(16.dp))
                        Text(whyDetail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onPrimaryContainer)
                    }
                }

                ProgressionMethod.entries.forEach { method ->
                    val selected = existingScheme == null && method == activeMethod
                    Surface(
                        onClick = {
                            haptics.confirm()
                            onSelectMethod(method)
                        },
                        shape = MaterialTheme.shapes.large,
                        color = if (selected) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.7f) else MaterialTheme.colorScheme.surface,
                        border = BorderStroke(
                            width = if (selected) 1.5.dp else 1.dp,
                            color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("progression_option_${method.name.lowercase()}"),
                    ) {
                        Row(
                            modifier = Modifier.padding(14.dp),
                            verticalAlignment = Alignment.Top,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text(method.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                    if (selected) {
                                        Surface(shape = RoundedCornerShape(6.dp), color = MaterialTheme.colorScheme.primary) {
                                            Text(
                                                text = "Active",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onPrimary,
                                                fontWeight = FontWeight.Bold,
                                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                            )
                                        }
                                    }
                                }
                                Text(method.description, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface)
                                Text(method.ruleSummary, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            if (selected) {
                                Icon(Icons.Filled.Check, contentDescription = "Selected", tint = MaterialTheme.colorScheme.primary)
                            }
                        }
                    }
                }
            } else {
                // Strength Schemes & Percentage Loading (Wave 2)
                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(draftScheme.basisKind.fullLabel, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                Text(
                                    text = "Rounded down to ${gym.name} plates/rack",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            if (bestE1rmLbs > 0) {
                                FilledTonalButton(
                                    onClick = {
                                        haptics.tick()
                                        draftBasis = StrengthSchemes.suggestBasisLbs(draftScheme, bestE1rmLbs, fallbackWorking, inventory)
                                    },
                                    modifier = Modifier.testTag("scheme_auto_basis_button"),
                                ) {
                                    val label = when (draftScheme.basisKind) {
                                        io.github.extracteddeath.pursuitiron.model.SchemeBasisKind.TrainingMax -> "90% e1RM"
                                        io.github.extracteddeath.pursuitiron.model.SchemeBasisKind.OneRepMax -> "Use e1RM"
                                        io.github.extracteddeath.pursuitiron.model.SchemeBasisKind.WorkingWeight -> "Current wt"
                                    }
                                    Text(label, style = MaterialTheme.typography.labelMedium)
                                }
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center,
                        ) {
                            IconButton(
                                onClick = {
                                    haptics.tick()
                                    draftBasis = (draftBasis - 5).coerceAtLeast(45)
                                },
                                modifier = Modifier.testTag("scheme_basis_minus"),
                            ) {
                                Icon(Icons.Filled.Remove, contentDescription = "Decrease basis 5 lb")
                            }
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                modifier = Modifier.padding(horizontal = 16.dp),
                            ) {
                                AnimatedStatText(
                                    text = "$draftBasis lb",
                                    style = MonoStatLarge,
                                    color = MaterialTheme.colorScheme.onSurface,
                                )
                                Text(
                                    text = draftScheme.basisKind.shortLabel,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            IconButton(
                                onClick = {
                                    haptics.tick()
                                    draftBasis = (draftBasis + 5).coerceAtMost(1000)
                                },
                                modifier = Modifier.testTag("scheme_basis_plus"),
                            ) {
                                Icon(Icons.Filled.Add, contentDescription = "Increase basis 5 lb")
                            }
                        }

                        // Contextual wave/week, stage, day, and T2 selectors
                        if (draftScheme.maxWeeks > 1) {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text("Week / wave", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    for (w in 1..draftScheme.maxWeeks) {
                                        FilterChip(
                                            selected = draftWeek == w,
                                            onClick = {
                                                haptics.tick()
                                                draftWeek = w
                                            },
                                            label = { Text(if (draftScheme.maxWeeks == 4 && w == 4) "W4 Deload" else "Week $w") },
                                            modifier = Modifier.testTag("scheme_week_$w"),
                                        )
                                    }
                                }
                            }
                        }
                        if (draftScheme == PercentageScheme.Gzclp) {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text("GZCLP stage", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    listOf(1 to "S1 · 5×3+", 2 to "S2 · 6×2+", 3 to "S3 · 10×1+").forEach { (s, label) ->
                                        FilterChip(
                                            selected = draftStage == s,
                                            onClick = {
                                                haptics.tick()
                                                draftStage = s
                                            },
                                            label = { Text(label) },
                                            modifier = Modifier.testTag("scheme_stage_$s"),
                                        )
                                    }
                                }
                            }
                        }
                        if (draftScheme == PercentageScheme.Texas) {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text("Texas day", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    TexasDayType.entries.forEach { day ->
                                        FilterChip(
                                            selected = draftTexasDay == day,
                                            onClick = {
                                                haptics.tick()
                                                draftTexasDay = day
                                            },
                                            label = { Text(day.shortLabel) },
                                            modifier = Modifier.testTag("scheme_texas_${day.name.lowercase()}"),
                                        )
                                    }
                                }
                            }
                        }
                        if (draftScheme.supportsT2) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                FilterChip(
                                    selected = !draftIsT2,
                                    onClick = { draftIsT2 = false },
                                    label = { Text("T1 main") },
                                )
                                FilterChip(
                                    selected = draftIsT2,
                                    onClick = { draftIsT2 = true },
                                    label = { Text("T2 supplemental") },
                                )
                            }
                        }

                        // Live inventory-rounded set table preview
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerHigh,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(
                                modifier = Modifier.padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Text(
                                    text = "Preview · ${previewConfig.shortTag} (${previewTargets.size} sets)",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    previewTargets.forEach { row ->
                                        Surface(
                                            shape = RoundedCornerShape(8.dp),
                                            color = if (row.amrap) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
                                        ) {
                                            Text(
                                                text = "${row.weightLbs}×${row.targetLabel} (${row.percentLabel})",
                                                style = MonoStatSmall,
                                                color = if (row.amrap) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            if (existingScheme != null) {
                                OutlinedButton(
                                    onClick = {
                                        haptics.tick()
                                        onClearScheme()
                                    },
                                    modifier = Modifier
                                        .weight(1f)
                                        .testTag("scheme_clear_button"),
                                ) {
                                    Text("Clear scheme")
                                }
                            }
                            Button(
                                onClick = {
                                    haptics.confirm()
                                    onApplyScheme(previewConfig)
                                },
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("scheme_apply_button"),
                            ) {
                                Text("Apply ${draftScheme.shortTitle}")
                            }
                        }
                    }
                }

                Text(
                    text = "Available schemes",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(top = 4.dp),
                )

                PercentageScheme.entries.forEach { scheme ->
                    val isDraft = draftScheme == scheme
                    val isActive = existingScheme?.scheme == scheme
                    Surface(
                        onClick = {
                            haptics.tick()
                            draftScheme = scheme
                            draftWeek = 1
                            draftIsT2 = false
                            draftBasis = StrengthSchemes.suggestBasisLbs(scheme, bestE1rmLbs, fallbackWorking, inventory)
                        },
                        shape = MaterialTheme.shapes.large,
                        color = if (isDraft) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.65f) else MaterialTheme.colorScheme.surface,
                        border = BorderStroke(
                            width = if (isDraft) 1.5.dp else 1.dp,
                            color = if (isDraft) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("scheme_option_${scheme.id}"),
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.Top,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text(scheme.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                    Surface(shape = RoundedCornerShape(6.dp), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
                                        Text(
                                            text = scheme.basisKind.shortLabel,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                        )
                                    }
                                    if (isActive) {
                                        Surface(shape = RoundedCornerShape(6.dp), color = MaterialTheme.colorScheme.primary) {
                                            Text(
                                                text = "Active",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onPrimary,
                                                fontWeight = FontWeight.Bold,
                                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                            )
                                        }
                                    }
                                }
                                Text(scheme.summary, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            if (isDraft) {
                                Icon(Icons.Filled.Check, contentDescription = "Selected", tint = MaterialTheme.colorScheme.primary)
                            }
                        }
                    }
                }
            }
        }
    }
}

// Pursuit Iron — ui/screens/GymEditorScreen.kt
//
// Gyms and equipment: gym list, gym type, bar weights, dumbbells, plate pairs and
// machine stations. This inventory decides which loads the engine may prescribe.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.FitnessCenter
import androidx.compose.material.icons.filled.Remove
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
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.BarWeightConfig
import io.github.extracteddeath.pursuitiron.model.DumbbellInventory
import io.github.extracteddeath.pursuitiron.model.GymGear
import io.github.extracteddeath.pursuitiron.model.GymProfile
import io.github.extracteddeath.pursuitiron.model.GymStations
import io.github.extracteddeath.pursuitiron.model.GymType
import io.github.extracteddeath.pursuitiron.model.MachineToggleItem
import io.github.extracteddeath.pursuitiron.model.WeightStack
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.ui.components.chosen
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatMedium
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatSmall
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun GymsAndEquipmentScreen(
    uiState: PursuitUiState,
    onBack: () -> Unit,
    onSelectGym: (String) -> Unit,
    onAddGym: () -> Unit,
    onDeleteGym: (String) -> Unit,
    onRenameGym: (String) -> Unit,
    onSelectGymType: (GymType) -> Unit,
    onUpdateBarWeights: (BarWeightConfig) -> Unit,
    onUpdateDumbbells: (DumbbellInventory) -> Unit,
    onAdjustPlatePairs: (Double, Int) -> Unit,
    onToggleMachine: (String) -> Unit,
    onApplyGymPreset: (String) -> Unit,
    onAddCustomMachine: (String, String) -> Unit,
    modifier: Modifier = Modifier,
    onUpdateMachine: (MachineToggleItem) -> Unit = {},
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val gym = uiState.activeGym
    val denominations = listOf(45.0, 35.0, 25.0, 10.0, 5.0, 2.5)
    var newMachineName by remember { mutableStateOf("") }
    var newMachineCategory by remember { mutableStateOf("Machines") }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f),
                ) {
                    IconButton(onClick = onBack, modifier = Modifier.testTag("gyms_back_button")) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.cd_back))
                    }
                    Column {
                        Text("Gyms & equipment", style = MaterialTheme.typography.headlineMedium, modifier = Modifier.asHeading())
                        Text(
                            text = "${gym.gymType.label} · barbell ${gym.barWeights.barbellLbs} lb · plates to ${gym.maxLoadLbs()} lb",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                if (uiState.gyms.size > 1) {
                    IconButton(
                        onClick = { onDeleteGym(gym.id) },
                        modifier = Modifier.testTag("gym_delete_button"),
                    ) {
                        Icon(
                            imageVector = Icons.Filled.DeleteOutline,
                            contentDescription = "Delete gym",
                            tint = extended.dangerAccent,
                        )
                    }
                }
            }
        },
        modifier = modifier,
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter,
        ) {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = 720.dp),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                // Gym switcher row + Add gym
                item {
                    LazyRow(
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        items(uiState.gyms, key = { it.id }) { profile ->
                            val selected = profile.id == gym.id
                            GymSwitcherChipCard(
                                profile = profile,
                                selected = selected,
                                onClick = {
                                    haptics.confirm()
                                    onSelectGym(profile.id)
                                },
                            )
                        }
                        item {
                            Surface(
                                onClick = {
                                    haptics.confirm()
                                    onAddGym()
                                },
                                shape = MaterialTheme.shapes.large,
                                color = MaterialTheme.colorScheme.surfaceContainerLow,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("gym_add_button"),
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 18.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    Icon(Icons.Filled.Add, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                    Text("New gym", style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary)
                                }
                            }
                        }
                    }
                }

                // Gym identity: Name & Type
                item {
                    GymProfileIdentityCard(
                        gym = gym,
                        onRenameGym = onRenameGym,
                        onSelectGymType = onSelectGymType,
                    )
                }

                // Bar weights configurator
                item {
                    BarWeightsCard(
                        bars = gym.barWeights,
                        onUpdate = onUpdateBarWeights,
                    )
                }

                // Dumbbell inventory configurator
                item {
                    DumbbellInventoryCard(
                        dumbbells = gym.dumbbells,
                        onUpdate = onUpdateDumbbells,
                    )
                }

                // Plate inventory steppers
                item {
                    PlateInventoryCard(
                        gym = gym,
                        onAdjustPlatePairs = onAdjustPlatePairs,
                    )
                }

                // What the gym has, then the weight stacks of what is switched on
                item {
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text("EQUIPMENT", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(
                                "Programs only use exercises this list allows.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            GymGearPicker(gym = gym, onPreset = onApplyGymPreset, onToggle = onToggleMachine, tagPrefix = "gym")
                        }
                    }
                }
                items(gym.machines.filter { it.enabled && GymStations.takesStack(it) }, key = { "${gym.id}_${it.id}" }) { machine ->
                    Surface(
                        shape = MaterialTheme.shapes.large,
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column {
                            Text(
                                machine.name,
                                style = MaterialTheme.typography.titleSmall,
                                modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp),
                            )
                            StationStackSection(machine = machine, onUpdate = onUpdateMachine)
                        }
                    }
                }

                // Add custom machine / equipment
                item {
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Text("ADD CUSTOM EQUIPMENT", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            OutlinedTextField(
                                value = newMachineName,
                                onValueChange = { newMachineName = it.take(36) },
                                placeholder = { Text("e.g. Belt squat, Pendulum squat") },
                                singleLine = true,
                                shape = MaterialTheme.shapes.large,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("gym_custom_machine_input"),
                            )
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                listOf("Racks & Free Weights", "Machines", "Cables & Attachments").forEach { cat ->
                                    SelectablePill(
                                        label = cat,
                                        selected = newMachineCategory == cat,
                                        onClick = { newMachineCategory = cat },
                                        tag = "gym_new_cat_${cat.lowercase().replace(" ", "_")}",
                                    )
                                }
                            }
                            OutlinedButton(
                                onClick = {
                                    if (newMachineName.isNotBlank()) {
                                        onAddCustomMachine(newMachineName.trim(), newMachineCategory)
                                        newMachineName = ""
                                    }
                                },
                                shape = RoundedCornerShape(50),
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                                    .testTag("gym_add_machine_button"),
                            ) {
                                Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                                Text("  Add station", style = MaterialTheme.typography.labelLarge)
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
internal fun GymProfileIdentityCard(
    gym: GymProfile,
    onRenameGym: (String) -> Unit,
    onSelectGymType: (GymType) -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text("GYM PROFILE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            OutlinedTextField(
                value = gym.name,
                onValueChange = { onRenameGym(it.take(30)) },
                label = { Text("Gym name") },
                singleLine = true,
                shape = MaterialTheme.shapes.large,
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = MaterialTheme.colorScheme.primary,
                    unfocusedBorderColor = MaterialTheme.colorScheme.outlineVariant,
                    focusedContainerColor = MaterialTheme.colorScheme.surface,
                    unfocusedContainerColor = MaterialTheme.colorScheme.surface,
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("gym_name_input"),
            )
            Text("Gym type", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                GymType.entries.forEach { type ->
                    SelectablePill(
                        label = type.label,
                        selected = gym.gymType == type,
                        onClick = { onSelectGymType(type) },
                        tag = "gym_type_${type.name.lowercase()}",
                    )
                }
            }
        }
    }
}

@Composable
internal fun PlateInventoryCard(
    gym: GymProfile,
    onAdjustPlatePairs: (Double, Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val denominations = listOf(45.0, 35.0, 25.0, 10.0, 5.0, 2.5)
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("PLATE INVENTORY · PAIRS", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    text = "Max ${gym.maxLoadLbs()} lb",
                    style = MonoStatSmall,
                    color = MaterialTheme.colorScheme.primary,
                )
            }

            denominations.forEach { denom ->
                val pairs = gym.platePairsOwned[denom] ?: 0
                val label = if (denom % 1.0 == 0.0) "${denom.toInt()} lb" else "$denom lb"
                val barColor = when (denom) {
                    45.0 -> extended.plate45
                    35.0 -> extended.plate35
                    25.0 -> extended.plate25
                    10.0 -> extended.plate10
                    5.0 -> extended.plate10.copy(alpha = 0.78f)
                    else -> extended.amberAccent
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .width(8.dp)
                                .height(28.dp)
                                .clip(RoundedCornerShape(4.dp))
                                .background(barColor),
                        )
                        Column {
                            Text(label, style = MaterialTheme.typography.titleSmall)
                            Text(
                                text = "$pairs ${if (pairs == 1) "pair" else "pairs"}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }

                    CompactStepper(
                        valueText = "$pairs",
                        onMinus = {
                            if (pairs <= 0) haptics.reject() else haptics.tick()
                            onAdjustPlatePairs(denom, -1)
                        },
                        onPlus = {
                            haptics.tick()
                            onAdjustPlatePairs(denom, 1)
                        },
                        minusTag = "plate_minus_$denom",
                        plusTag = "plate_plus_$denom",
                    )
                }
            }
        }
    }
}

@Composable
internal fun GymSwitcherChipCard(
    profile: GymProfile,
    selected: Boolean,
    onClick: () -> Unit,
) {
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.large,
        color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(
            width = if (selected) 1.5.dp else 1.dp,
            color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
        ),
        modifier = Modifier
            .widthIn(min = 148.dp)
            .testTag("gym_profile_${profile.id}").chosen(selected),
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Icon(
                    imageVector = Icons.Filled.FitnessCenter,
                    contentDescription = null,
                    tint = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(16.dp),
                )
                Text(
                    text = profile.name,
                    style = MaterialTheme.typography.titleSmall,
                    color = if (selected) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface,
                )
            }
            Text(
                text = "${profile.gymType.label} · ${profile.maxLoadLbs()} lb",
                style = MonoStatSmall,
                color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun BarWeightsCard(
    bars: BarWeightConfig,
    onUpdate: (BarWeightConfig) -> Unit,
) {
    val haptics = rememberPursuitHaptics()
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text("BAR WEIGHTS", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    text = "Used automatically by plate math in the logger & calculator",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            BarWeightRow(
                title = "Barbell",
                value = bars.barbellLbs,
                presets = listOf(15, 25, 35, 45),
                onChange = { next -> onUpdate(bars.copy(barbellLbs = next.coerceIn(0, 100))) },
                tagPrefix = "bar_barbell",
            )
            BarWeightRow(
                title = "Smith machine bar",
                value = bars.smithBarLbs,
                presets = listOf(0, 15, 20, 25, 30, 45),
                onChange = { next -> onUpdate(bars.copy(smithBarLbs = next.coerceIn(0, 80))) },
                tagPrefix = "bar_smith",
            )
            BarWeightRow(
                title = "EZ curl bar",
                value = bars.ezCurlBarLbs,
                presets = listOf(15, 20, 25, 30, 35),
                onChange = { next -> onUpdate(bars.copy(ezCurlBarLbs = next.coerceIn(0, 60))) },
                tagPrefix = "bar_ez",
            )
            BarWeightRow(
                title = "Trap / Hex bar",
                value = bars.trapBarLbs,
                presets = listOf(35, 45, 55, 65),
                onChange = { next -> onUpdate(bars.copy(trapBarLbs = next.coerceIn(0, 100))) },
                tagPrefix = "bar_trap",
            )
            BarWeightRow(
                title = "Women's bar",
                value = bars.womensBarLbs,
                presets = listOf(25, 33, 35, 40),
                onChange = { next -> onUpdate(bars.copy(womensBarLbs = next.coerceIn(0, 80))) },
                tagPrefix = "bar_womens",
            )
            BarWeightRow(
                title = "SSB (Safety squat bar)",
                value = bars.ssbBarLbs,
                presets = listOf(45, 55, 60, 65, 70),
                onChange = { next -> onUpdate(bars.copy(ssbBarLbs = next.coerceIn(0, 120))) },
                tagPrefix = "bar_ssb",
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun BarWeightRow(
    title: String,
    value: Int,
    presets: List<Int>,
    onChange: (Int) -> Unit,
    tagPrefix: String,
) {
    val haptics = rememberPursuitHaptics()
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(title, style = MaterialTheme.typography.titleSmall)
            CompactStepper(
                valueText = "$value lb",
                onMinus = {
                    haptics.tick()
                    onChange(value - 5)
                },
                onPlus = {
                    haptics.tick()
                    onChange(value + 5)
                },
                minusTag = "${tagPrefix}_minus",
                plusTag = "${tagPrefix}_plus",
            )
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            presets.forEach { preset ->
                val selected = value == preset
                Surface(
                    onClick = {
                        haptics.tick()
                        onChange(preset)
                    },
                    shape = RoundedCornerShape(50),
                    color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("${tagPrefix}_preset_$preset").chosen(selected),
                ) {
                    Text(
                        text = "$preset lb",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        color = if (selected) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun DumbbellInventoryCard(
    dumbbells: DumbbellInventory,
    onUpdate: (DumbbellInventory) -> Unit,
) {
    val haptics = rememberPursuitHaptics()
    val presets = listOf(
        Triple("5–30", 5, 30),
        Triple("5–50", 5, 50),
        Triple("5–80", 5, 80),
        Triple("5–100", 5, 100),
        Triple("5–120", 5, 120),
    )

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("DUMBBELL INVENTORY", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                ExpressiveChipBadge(
                    text = "${dumbbells.pairCount} pairs",
                    containerColor = MaterialTheme.colorScheme.primaryContainer,
                    contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                )
            }

            Text(
                text = dumbbells.summaryLabel,
                style = MonoStatSmall,
                color = MaterialTheme.colorScheme.primary,
            )

            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                presets.forEach { (label, minW, maxW) ->
                    SelectablePill(
                        label = "$label lb",
                        selected = dumbbells.minLbs == minW && dumbbells.maxLbs == maxW,
                        onClick = { onUpdate(dumbbells.copy(minLbs = minW, maxLbs = maxW)) },
                        tag = "db_preset_${minW}_$maxW",
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Lightest pair", style = MaterialTheme.typography.titleSmall)
                CompactStepper(
                    valueText = "${dumbbells.minLbs} lb",
                    onMinus = {
                        haptics.tick()
                        onUpdate(dumbbells.copy(minLbs = (dumbbells.minLbs - 5).coerceIn(5, dumbbells.maxLbs)))
                    },
                    onPlus = {
                        haptics.tick()
                        onUpdate(dumbbells.copy(minLbs = (dumbbells.minLbs + 5).coerceIn(5, dumbbells.maxLbs)))
                    },
                    minusTag = "db_min_minus",
                    plusTag = "db_min_plus",
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Heaviest pair", style = MaterialTheme.typography.titleSmall)
                CompactStepper(
                    valueText = "${dumbbells.maxLbs} lb",
                    onMinus = {
                        haptics.tick()
                        onUpdate(dumbbells.copy(maxLbs = (dumbbells.maxLbs - 5).coerceIn(dumbbells.minLbs, 160)))
                    },
                    onPlus = {
                        haptics.tick()
                        onUpdate(dumbbells.copy(maxLbs = (dumbbells.maxLbs + 5).coerceIn(dumbbells.minLbs, 160)))
                    },
                    minusTag = "db_max_minus",
                    plusTag = "db_max_plus",
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Increment step", style = MaterialTheme.typography.titleSmall)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(2, 5, 10).forEach { step ->
                        SelectablePill(
                            label = if (step == 2) "2.5 lb" else "$step lb",
                            selected = dumbbells.stepLbs == step,
                            onClick = { onUpdate(dumbbells.copy(stepLbs = step)) },
                            tag = "db_step_$step",
                        )
                    }
                }
            }

            ConstraintToggleRow(
                title = "Micro / fractional DB plates",
                subtitle = "Enables smaller +2.5 lb jumps on dumbbells",
                checked = dumbbells.hasFractional,
                onToggle = {
                    haptics.tick()
                    onUpdate(dumbbells.copy(hasFractional = !dumbbells.hasFractional))
                },
                tag = "db_fractional_switch",
            )
        }
    }
}

/**
 * The weight stack of a cable station or machine, and a cable station's
 * attachments. Target weights for its lifts come from the stack; without one
 * the lifter enters the weight.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun StationStackSection(
    machine: MachineToggleItem,
    onUpdate: (MachineToggleItem) -> Unit,
) {
    val haptics = rememberPursuitHaptics()
    val stack = machine.stack
    val cable = GymStations.isCable(machine)
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(start = 16.dp, end = 16.dp, bottom = 14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        if (stack == null) {
            Text(
                text = if (cable) "Set the weight stack to get target weights on cable lifts."
                else "Set the weight range to get target weights on this machine.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            OutlinedButton(
                onClick = {
                    haptics.tick()
                    onUpdate(machine.copy(stack = GymStations.defaultStack(machine)))
                },
                shape = RoundedCornerShape(50),
                modifier = Modifier.testTag("station_stack_set_${machine.id}"),
            ) {
                Text(if (cable) "Set weight stack" else "Set weight range", style = MaterialTheme.typography.labelLarge)
            }
        } else {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(if (cable) "WEIGHT STACK" else "WEIGHT RANGE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(stack.summaryLabel, style = MonoStatSmall, color = MaterialTheme.colorScheme.primary)
            }
            fun set(next: WeightStack) { haptics.tick(); onUpdate(machine.copy(stack = next)) }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Lightest", style = MaterialTheme.typography.titleSmall)
                CompactStepper(
                    valueText = "${stack.minLbs} lb",
                    onMinus = { set(stack.copy(minLbs = (stack.minLbs - stack.stepLbs).coerceIn(0, stack.maxLbs))) },
                    onPlus = { set(stack.copy(minLbs = (stack.minLbs + stack.stepLbs).coerceIn(0, stack.maxLbs))) },
                    minusTag = "station_min_minus_${machine.id}",
                    plusTag = "station_min_plus_${machine.id}",
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Heaviest", style = MaterialTheme.typography.titleSmall)
                CompactStepper(
                    valueText = "${stack.maxLbs} lb",
                    onMinus = { set(stack.copy(maxLbs = (stack.maxLbs - stack.stepLbs).coerceIn(stack.minLbs, 1000))) },
                    onPlus = { set(stack.copy(maxLbs = (stack.maxLbs + stack.stepLbs).coerceIn(stack.minLbs, 1000))) },
                    minusTag = "station_max_minus_${machine.id}",
                    plusTag = "station_max_plus_${machine.id}",
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Step", style = MaterialTheme.typography.titleSmall)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(5, 10, 15, 20).forEach { step ->
                        SelectablePill(
                            label = "$step lb",
                            selected = stack.stepLbs == step,
                            onClick = { set(stack.copy(stepLbs = step)) },
                            tag = "station_step_${step}_${machine.id}",
                        )
                    }
                }
            }
            if (cable) {
                Text("ATTACHMENTS", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    GymStations.ATTACHMENTS.forEach { (id, label) ->
                        val on = id in machine.attachments
                        SelectablePill(
                            label = label,
                            selected = on,
                            onClick = { onUpdate(machine.copy(attachments = if (on) machine.attachments - id else machine.attachments + id)) },
                            tag = "station_attachment_${id}_${machine.id}",
                        )
                    }
                }
            }
            TextButton(
                onClick = {
                    haptics.tick()
                    onUpdate(machine.copy(stack = null))
                },
                modifier = Modifier.testTag("station_stack_clear_${machine.id}"),
            ) {
                Text("Enter weights myself", style = MaterialTheme.typography.labelLarge)
            }
        }
    }
}

@Composable
private fun CompactStepper(
    valueText: String,
    onMinus: () -> Unit,
    onPlus: () -> Unit,
    minusTag: String,
    plusTag: String,
) {
    Surface(
        shape = RoundedCornerShape(50),
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            modifier = Modifier.padding(horizontal = 2.dp),
        ) {
            IconButton(
                onClick = onMinus,
                modifier = Modifier.testTag(minusTag),
            ) {
                Icon(Icons.Filled.Remove, contentDescription = "Decrease")
            }
            Text(
                text = valueText,
                style = MonoStatMedium,
                color = MaterialTheme.colorScheme.onSurface,
            )
            IconButton(
                onClick = onPlus,
                modifier = Modifier.testTag(plusTag),
            ) {
                Icon(Icons.Filled.Add, contentDescription = "Increase")
            }
        }
    }
}

/** Starting points, then every item as a pill, grouped (GymGear). Used in setup and in the gym editor. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun GymGearPicker(gym: GymProfile, onPreset: (String) -> Unit, onToggle: (String) -> Unit, tagPrefix: String) {
    val on = GymGear.of(gym).toSet()
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("START FROM", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            GymGear.PRESET_CHOICES.forEach { (key, label, _) ->
                SelectablePill(
                    label = label,
                    selected = on == GymGear.PRESETS.getValue(key).toSet(),
                    onClick = { onPreset(key) },
                    tag = "${tagPrefix}_preset_$key",
                )
            }
        }
        GymGear.shown(gym).forEach { (group, items) ->
            Text(
                text = "${group.uppercase()} · ${items.count { it.enabled }} OF ${items.size}",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items.forEach { item ->
                    SelectablePill(label = item.name, selected = item.enabled, onClick = { onToggle(item.id) }, tag = "${tagPrefix}_machine_${item.id}")
                }
            }
        }
        GymGear.hint(gym)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error) }
    }
}

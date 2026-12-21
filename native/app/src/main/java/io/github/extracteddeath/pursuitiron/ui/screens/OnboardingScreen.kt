// Pursuit Iron — ui/screens/OnboardingScreen.kt
//
// Five-step onboarding: look, baseline (including kg or lb), gym setup, training
// profile and first cycle.

package io.github.extracteddeath.pursuitiron.ui.screens

import io.github.extracteddeath.pursuitiron.ui.components.PursuitHeroArt

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.FitnessCenter
import androidx.compose.material.icons.filled.Palette
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import io.github.extracteddeath.pursuitiron.model.BarWeightConfig
import io.github.extracteddeath.pursuitiron.model.BuilderDraft
import io.github.extracteddeath.pursuitiron.model.DumbbellInventory
import io.github.extracteddeath.pursuitiron.model.ExperienceLevel
import io.github.extracteddeath.pursuitiron.model.GymType
import io.github.extracteddeath.pursuitiron.model.ProgramCatalog
import io.github.extracteddeath.pursuitiron.model.ProgramMode
import io.github.extracteddeath.pursuitiron.model.TrainingGoal
import io.github.extracteddeath.pursuitiron.model.UserGender
import io.github.extracteddeath.pursuitiron.model.UserProfile
import io.github.extracteddeath.pursuitiron.model.WeightUnit
import io.github.extracteddeath.pursuitiron.ui.components.AppearanceThemePicker
import io.github.extracteddeath.pursuitiron.ui.components.CookieBadge
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.SegmentedPillBar
import io.github.extracteddeath.pursuitiron.ui.components.WavyExpressiveProgressBar
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitMotion
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatLarge
import io.github.extracteddeath.pursuitiron.ui.theme.ThemePalette
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState

private val onboardingTitles = listOf(
    "Pick your look",
    "Your baseline",
    "Gym setup",
    "Training profile",
    "Your first cycle",
)

@Composable
fun OnboardingScreen(
    uiState: PursuitUiState,
    onStepChange: (Int) -> Unit,
    onSelectPalette: (ThemePalette) -> Unit,
    onToggleDarkTheme: () -> Unit,
    onToggleComfortMotion: () -> Unit,
    onUpdateProfile: ((UserProfile) -> UserProfile) -> Unit,
    onSetBodyweight: (Int) -> Unit,
    onSelectGym: (String) -> Unit,
    onAddGym: () -> Unit,
    onRenameGym: (String) -> Unit,
    onSelectGymType: (GymType) -> Unit,
    onUpdateBarWeights: (BarWeightConfig) -> Unit,
    onUpdateDumbbells: (DumbbellInventory) -> Unit,
    onAdjustPlatePairs: (Double, Int) -> Unit,
    onToggleMachine: (String) -> Unit,
    onAddCustomMachine: (String, String) -> Unit,
    onOpenCycleBuilder: () -> Unit,
    onComplete: (ProgramMode?, String?) -> Unit,
    onSkip: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val step = uiState.onboardingStep.coerceIn(0, 3)
    val motion = LocalPursuitMotion.current
    val haptics = rememberPursuitHaptics()

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        contentWindowInsets = WindowInsets.safeDrawing,
        topBar = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        if (step > 0) {
                            IconButton(
                                onClick = {
                                    haptics.tick()
                                    onStepChange(step - 1)
                                },
                                modifier = Modifier.testTag("onboarding_back_button"),
                            ) {
                                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Previous step")
                            }
                        }
                        Text(
                            text = "STEP ${step + 1} OF 5",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    TextButton(
                        onClick = onSkip,
                        modifier = Modifier.testTag("onboarding_skip_button"),
                    ) {
                        Text("Skip", style = MaterialTheme.typography.labelLarge)
                    }
                }
                WavyExpressiveProgressBar(
                    progress = (step + 1) / 5f,
                    height = 10.dp,
                )
            }
        },
        bottomBar = {
            Surface(
                color = MaterialTheme.colorScheme.surfaceContainerLow,
                tonalElevation = 0.dp,
            ) {
                Column(modifier = Modifier.fillMaxWidth()) {
                    HorizontalDivider(
                        thickness = 1.dp,
                        color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f),
                    )
                    if (step == 3) {
                        Text(
                            text = "Fixed weekdays are optional — you can pick Flexible inside.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 10.dp),
                        )
                    }
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp, vertical = 14.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        if (step > 0) {
                            OutlinedButton(
                                onClick = {
                                    haptics.tick()
                                    onStepChange(step - 1)
                                },
                                shape = RoundedCornerShape(50),
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                                modifier = Modifier
                                    .height(52.dp)
                                    .testTag("onboarding_prev_button"),
                            ) {
                                Text("Back", style = MaterialTheme.typography.labelLarge)
                            }
                        }
                        Button(
                            onClick = {
                                haptics.confirm()
                                if (step < 3) onStepChange(step + 1)
                                else onOpenCycleBuilder()
                            },
                            shape = RoundedCornerShape(50),
                            modifier = Modifier
                                .weight(1f)
                                .height(52.dp)
                                .testTag(if (step < 3) "onboarding_continue_button" else "onboarding_open_builder_button"),
                        ) {
                            Text(
                                text = when {
                                    step < 3 -> "Continue"
                                    else -> "Build your first cycle"
                                },
                                style = MaterialTheme.typography.labelLarge,
                            )
                        }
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
            AnimatedContent(
                targetState = step,
                transitionSpec = {
                    if (motion.comfortMode) {
                        fadeIn(tween(80)) togetherWith fadeOut(tween(80))
                    } else {
                        val forward = targetState >= initialState
                        (slideInHorizontally(motion.defaultSpatial()) { w -> if (forward) w / 6 else -w / 6 } + fadeIn(motion.effects())) togetherWith
                            (slideOutHorizontally(motion.fastSpatial()) { w -> if (forward) -w / 6 else w / 6 } + fadeOut(motion.effects()))
                    }
                },
                label = "onboardingStepTransition",
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = 720.dp),
            ) { currentStep ->
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = 20.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    if (currentStep == 0) item { PursuitHeroArt() }
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(
                                text = onboardingTitles[currentStep],
                                style = MaterialTheme.typography.displayMedium,
                                color = MaterialTheme.colorScheme.onBackground,
                            )
                            Text(
                                text = when (currentStep) {
                                    0 -> "Pick a color accent and motion feel. It updates live."
                                    1 -> "Calibrates strength standards, bodyweight tracking & units."
                                    2 -> "Configure bars, dumbbells, plates & machines — or skip and finish later."
                                    else -> "Set your lifting background, then launch the full Cycle Builder."
                                },
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }

                    when (currentStep) {
                        0 -> item {
                            ThemeOnboardingStep(
                                uiState = uiState,
                                onSelectPalette = onSelectPalette,
                                onToggleDarkTheme = onToggleDarkTheme,
                                onToggleComfortMotion = onToggleComfortMotion,
                            )
                        }
                        1 -> item {
                            BodyStandardsOnboardingStep(
                                uiState = uiState,
                                onUpdateProfile = onUpdateProfile,
                                onSetBodyweight = onSetBodyweight,
                            )
                        }
                        2 -> item {
                            GymOnboardingStep(
                                uiState = uiState,
                                onSelectGym = onSelectGym,
                                onAddGym = onAddGym,
                                onRenameGym = onRenameGym,
                                onSelectGymType = onSelectGymType,
                                onUpdateBarWeights = onUpdateBarWeights,
                                onUpdateDumbbells = onUpdateDumbbells,
                                onAdjustPlatePairs = onAdjustPlatePairs,
                                onToggleMachine = onToggleMachine,
                                onAddCustomMachine = onAddCustomMachine,
                                onSkipGymSetup = {
                                    haptics.tick()
                                    onStepChange(3)
                                },
                            )
                        }
                        else -> item {
                            PreferencesOnboardingStep(
                                uiState = uiState,
                                onUpdateProfile = onUpdateProfile,
                                onPickTemplate = { tplId -> onComplete(null, tplId) },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ThemeOnboardingStep(
    uiState: PursuitUiState,
    onSelectPalette: (ThemePalette) -> Unit,
    onToggleDarkTheme: () -> Unit,
    onToggleComfortMotion: () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Surface(
            shape = MaterialTheme.shapes.extraLarge,
            color = MaterialTheme.colorScheme.primaryContainer,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Row(
                modifier = Modifier.padding(18.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                CookieBadge(size = 56.dp, containerColor = MaterialTheme.colorScheme.primary) {
                    Icon(
                        imageVector = Icons.Filled.FitnessCenter,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onPrimary,
                        modifier = Modifier.size(26.dp),
                    )
                }
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = "PURSUIT IRON",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f),
                    )
                    Text(
                        text = "${uiState.themePalette.label} · ${if (uiState.isDarkTheme) "Dark" else "Light"}",
                        style = MaterialTheme.typography.titleLarge,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                    )
                    Text(
                        text = "Warm tonal surfaces built for focused lifting.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                    )
                }
            }
        }

        AppearanceThemePicker(
            selectedPalette = uiState.themePalette,
            isDarkTheme = uiState.isDarkTheme,
            onSelectPalette = onSelectPalette,
            onSetDarkTheme = { dark ->
                if (dark != uiState.isDarkTheme) onToggleDarkTheme()
            },
            collapsible = false,
            initiallyExpanded = true,
            testTagPrefix = "onboarding",
        )

        OnboardingSwitchRow(
            title = "Comfort motion",
            subtitle = "Reduces spring bounce and shape morphs",
            checked = uiState.comfortMotion,
            onToggle = onToggleComfortMotion,
            tag = "onboarding_comfort_motion_switch",
        )
    }
}

@Composable
private fun BodyStandardsOnboardingStep(
    uiState: PursuitUiState,
    onUpdateProfile: ((UserProfile) -> UserProfile) -> Unit,
    onSetBodyweight: (Int) -> Unit,
) {
    val profile = uiState.userProfile
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val displayBw = if (profile.unit == WeightUnit.Lb) {
        "${uiState.bodyweightLbs} lb"
    } else {
        "${(uiState.bodyweightLbs * 0.4536f).toInt()} kg"
    }

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        OutlinedTextField(
            value = profile.displayName,
            onValueChange = { v -> onUpdateProfile { it.copy(displayName = v.take(24)) } },
            label = { Text("First name") },
            singleLine = true,
            shape = MaterialTheme.shapes.large,
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = MaterialTheme.colorScheme.primary,
                unfocusedBorderColor = MaterialTheme.colorScheme.outlineVariant,
                focusedContainerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                unfocusedContainerColor = MaterialTheme.colorScheme.surfaceContainerLow,
            ),
            modifier = Modifier
                .fillMaxWidth()
                .testTag("onboarding_name_input"),
        )

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = "STRENGTH STANDARDS CATEGORY",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            val genders = UserGender.entries
            SegmentedPillBar(
                options = genders.map { it.label },
                selectedIndex = genders.indexOf(profile.gender).coerceAtLeast(0),
                onSelect = { idx -> onUpdateProfile { it.copy(gender = genders[idx]) } },
                testTagPrefix = "onboarding_gender",
            )
        }

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = "WEIGHT UNIT",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            val units = WeightUnit.entries
            SegmentedPillBar(
                options = units.map { if (it == WeightUnit.Lb) "Pounds (lb)" else "Kilograms (kg)" },
                selectedIndex = units.indexOf(profile.unit).coerceAtLeast(0),
                onSelect = { idx -> onUpdateProfile { it.copy(unit = units[idx]) } },
                testTagPrefix = "onboarding_unit",
            )
        }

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
                Text("Current bodyweight", style = MaterialTheme.typography.titleSmall)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        StepButton("-5", onClick = {
                            haptics.tick()
                            onSetBodyweight(uiState.bodyweightLbs - 5)
                        }, tag = "onboarding_bw_minus5")
                        StepButton("-1", onClick = {
                            haptics.tick()
                            onSetBodyweight(uiState.bodyweightLbs - 1)
                        }, tag = "onboarding_bw_minus1")
                    }
                    Text(
                        text = displayBw,
                        style = MonoStatLarge,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        StepButton("+1", onClick = {
                            haptics.tick()
                            onSetBodyweight(uiState.bodyweightLbs + 1)
                        }, tag = "onboarding_bw_plus1")
                        StepButton("+5", onClick = {
                            haptics.tick()
                            onSetBodyweight(uiState.bodyweightLbs + 5)
                        }, tag = "onboarding_bw_plus5")
                    }
                }
            }
        }

        Surface(
            shape = MaterialTheme.shapes.large,
            color = MaterialTheme.colorScheme.surfaceContainerLow,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text("Age", style = MaterialTheme.typography.titleSmall)
                    Text(
                        text = "Used with gender & bodyweight for standards",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    IconButton(
                        onClick = { onUpdateProfile { it.copy(age = (it.age - 1).coerceIn(14, 90)) } },
                        modifier = Modifier.testTag("onboarding_age_minus"),
                    ) {
                        Icon(Icons.Filled.Remove, contentDescription = "Decrease age")
                    }
                    Text("${profile.age}", style = MaterialTheme.typography.titleMedium)
                    IconButton(
                        onClick = { onUpdateProfile { it.copy(age = (it.age + 1).coerceIn(14, 90)) } },
                        modifier = Modifier.testTag("onboarding_age_plus"),
                    ) {
                        Icon(Icons.Filled.Add, contentDescription = "Increase age")
                    }
                }
            }
        }

        Surface(
            shape = MaterialTheme.shapes.large,
            color = extended.amberContainer,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = "LIVE CALIBRATION PREVIEW",
                    style = MaterialTheme.typography.labelSmall,
                    color = extended.onAmberContainer,
                )
                Text(
                    text = "${profile.gender.standardLabel}, age ${profile.age}, $displayBw · ${uiState.computedStrengthTier} (${uiState.computedStrengthScore})",
                    style = MaterialTheme.typography.titleSmall,
                    color = extended.onAmberContainer,
                )
            }
        }
    }
}

@Composable
private fun StepButton(label: String, onClick: () -> Unit, tag: String) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
        modifier = Modifier
            .minimumInteractiveComponentSize()
            .testTag(tag),
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun GymOnboardingStep(
    uiState: PursuitUiState,
    onSelectGym: (String) -> Unit,
    onAddGym: () -> Unit,
    onRenameGym: (String) -> Unit,
    onSelectGymType: (GymType) -> Unit,
    onUpdateBarWeights: (BarWeightConfig) -> Unit,
    onUpdateDumbbells: (DumbbellInventory) -> Unit,
    onAdjustPlatePairs: (Double, Int) -> Unit,
    onToggleMachine: (String) -> Unit,
    onAddCustomMachine: (String, String) -> Unit,
    onSkipGymSetup: () -> Unit,
) {
    val activeGym = uiState.activeGym
    val haptics = rememberPursuitHaptics()
    var showBars by remember { mutableStateOf(true) }
    var showDumbbells by remember { mutableStateOf(false) }
    var showPlates by remember { mutableStateOf(false) }
    var showMachines by remember { mutableStateOf(false) }
    var newStationName by remember { mutableStateOf("") }

    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        // Skip & set up later banner
        Surface(
            shape = MaterialTheme.shapes.large,
            color = MaterialTheme.colorScheme.surfaceContainerLow,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "In a rush? Use defaults for now.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.weight(1f),
                )
                TextButton(
                    onClick = onSkipGymSetup,
                    modifier = Modifier.testTag("onboarding_gym_skip_button"),
                ) {
                    Text("Skip & set up later", style = MaterialTheme.typography.labelLarge)
                }
            }
        }

        // Gym switcher row + Add gym
        LazyRow(
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            items(uiState.gyms, key = { it.id }) { gym ->
                GymSwitcherChipCard(
                    profile = gym,
                    selected = gym.id == uiState.activeGymId,
                    onClick = {
                        haptics.confirm()
                        onSelectGym(gym.id)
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
                        .testTag("onboarding_gym_add_button"),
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

        // Gym name & type
        GymProfileIdentityCard(
            gym = activeGym,
            onRenameGym = onRenameGym,
            onSelectGymType = onSelectGymType,
        )

        // Collapsible Bar Weights
        CollapsibleGymSection(
            title = "Bar weights",
            summary = "BB ${activeGym.barWeights.barbellLbs} · Smith ${activeGym.barWeights.smithBarLbs} · EZ ${activeGym.barWeights.ezCurlBarLbs} lb",
            expanded = showBars,
            onToggle = { showBars = !showBars },
            tag = "onboarding_gym_bars_toggle",
        ) {
            BarWeightsCard(
                bars = activeGym.barWeights,
                onUpdate = onUpdateBarWeights,
            )
        }

        // Collapsible Dumbbells
        CollapsibleGymSection(
            title = "Dumbbell inventory",
            summary = activeGym.dumbbells.summaryLabel,
            expanded = showDumbbells,
            onToggle = { showDumbbells = !showDumbbells },
            tag = "onboarding_gym_db_toggle",
        ) {
            DumbbellInventoryCard(
                dumbbells = activeGym.dumbbells,
                onUpdate = onUpdateDumbbells,
            )
        }

        // Collapsible Plate Inventory
        CollapsibleGymSection(
            title = "Plate inventory",
            summary = "Plates up to ${activeGym.maxLoadLbs()} lb",
            expanded = showPlates,
            onToggle = { showPlates = !showPlates },
            tag = "onboarding_gym_plates_toggle",
        ) {
            PlateInventoryCard(
                gym = activeGym,
                onAdjustPlatePairs = onAdjustPlatePairs,
            )
        }

        // Collapsible Machines & Equipment
        CollapsibleGymSection(
            title = "Machines & equipment",
            summary = "${activeGym.machines.count { it.enabled }} of ${activeGym.machines.size} enabled",
            expanded = showMachines,
            onToggle = { showMachines = !showMachines },
            tag = "onboarding_gym_machines_toggle",
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                activeGym.machines.groupBy { it.category }.forEach { (category, machines) ->
                    Text(
                        text = category.uppercase(),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        machines.forEach { machine ->
                            SelectablePill(
                                label = machine.name,
                                selected = machine.enabled,
                                onClick = { onToggleMachine(machine.id) },
                                tag = "onboarding_machine_${machine.id}",
                            )
                        }
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    OutlinedTextField(
                        value = newStationName,
                        onValueChange = { newStationName = it.take(30) },
                        placeholder = { Text("Add station (e.g. Belt squat)") },
                        singleLine = true,
                        shape = MaterialTheme.shapes.large,
                        modifier = Modifier
                            .weight(1f)
                            .testTag("onboarding_gym_custom_station_input"),
                    )
                    Button(
                        onClick = {
                            if (newStationName.isNotBlank()) {
                                onAddCustomMachine(newStationName.trim(), "Machines")
                                newStationName = ""
                            }
                        },
                        shape = RoundedCornerShape(50),
                        modifier = Modifier
                            .height(48.dp)
                            .testTag("onboarding_gym_add_station_button"),
                    ) {
                        Text("Add")
                    }
                }
            }
        }
    }
}

@Composable
private fun CollapsibleGymSection(
    title: String,
    summary: String,
    expanded: Boolean,
    onToggle: () -> Unit,
    tag: String,
    content: @Composable () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Surface(
            onClick = onToggle,
            shape = MaterialTheme.shapes.large,
            color = MaterialTheme.colorScheme.surfaceContainerLow,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier
                .fillMaxWidth()
                .testTag(tag),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 14.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(title, style = MaterialTheme.typography.titleSmall)
                    Text(
                        text = summary,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Icon(
                    imageVector = if (expanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                    contentDescription = if (expanded) "Collapse" else "Expand",
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        AnimatedVisibility(visible = expanded) {
            content()
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PreferencesOnboardingStep(
    uiState: PursuitUiState,
    onUpdateProfile: ((UserProfile) -> UserProfile) -> Unit,
    onPickTemplate: (String) -> Unit,
) {
    val profile = uiState.userProfile
    val extended = LocalPursuitColors.current
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = "EXPERIENCE LEVEL",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            ExperienceLevel.entries.forEach { level ->
                val selected = profile.experience == level
                Surface(
                    onClick = { onUpdateProfile { it.copy(experience = level) } },
                    shape = MaterialTheme.shapes.large,
                    color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerLow,
                    border = BorderStroke(
                        if (selected) 1.5.dp else 1.dp,
                        if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("onboarding_exp_${level.name.lowercase()}"),
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column {
                            Text(level.label, style = MaterialTheme.typography.titleSmall)
                            Text(
                                text = level.subtitle,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        if (selected) {
                            Icon(Icons.Filled.Check, contentDescription = "Selected", tint = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = "PRIMARY GOAL",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                TrainingGoal.entries.forEach { goal ->
                    SelectablePill(
                        label = goal.label,
                        selected = profile.goal == goal,
                        onClick = { onUpdateProfile { it.copy(goal = goal) } },
                        tag = "onboarding_goal_${goal.name.lowercase()}",
                    )
                }
            }
        }

        Surface(
            shape = MaterialTheme.shapes.extraLarge,
            color = extended.amberContainer,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Row(
                modifier = Modifier.padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = extended.onAmberContainer)
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = "NEXT: FULL CYCLE BUILDER",
                        style = MaterialTheme.typography.labelSmall,
                        color = extended.onAmberContainer,
                    )
                    Text(
                        text = "Pick Cycle, Auto Coach or Single Program, Standard vs Minimalist volume, ranked splits, focus points, barbell caps, supersets & deload week.",
                        style = MaterialTheme.typography.bodySmall,
                        color = extended.onAmberContainer,
                    )
                }
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = "OR QUICK-START FROM A TEMPLATE",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            ProgramCatalog.templates.take(3).forEach { tpl ->
                Surface(
                    onClick = { onPickTemplate(tpl.id) },
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("onboarding_template_${tpl.id}"),
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(tpl.name, style = MaterialTheme.typography.titleSmall)
                            Text(
                                text = "${tpl.constraints.daysPerWeek}d/wk · ${tpl.constraints.sessionLength.shortLabel} · ${tpl.constraints.barbellLimit.label}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        ExpressiveChipBadge(
                            text = "Start",
                            containerColor = MaterialTheme.colorScheme.primaryContainer,
                            contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun OnboardingSwitchRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onToggle: () -> Unit,
    tag: String,
) {
    Surface(
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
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
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Switch(
                checked = checked,
                onCheckedChange = { onToggle() },
                modifier = Modifier.testTag(tag),
            )
        }
    }
}

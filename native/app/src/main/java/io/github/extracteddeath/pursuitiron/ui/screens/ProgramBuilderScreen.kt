// Pursuit Iron — ui/screens/ProgramBuilderScreen.kt
//
// Program builder: split, days, session length, barbell limits and per-day
// exercise drafts, with live volume feedback.

package io.github.extracteddeath.pursuitiron.ui.screens

import io.github.extracteddeath.pursuitiron.model.CUSTOM_MAX_MAX_MINUTES

import io.github.extracteddeath.pursuitiron.model.CUSTOM_MAX_MIN_MINUTES

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.FitnessCenter
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.Button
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
import androidx.compose.runtime.mutableIntStateOf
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
import io.github.extracteddeath.pursuitiron.model.BarbellLimit
import io.github.extracteddeath.pursuitiron.model.BlockGoalPrescription
import io.github.extracteddeath.pursuitiron.model.BuilderDraft
import io.github.extracteddeath.pursuitiron.model.CyclePhase
import io.github.extracteddeath.pursuitiron.model.CyclePreset
import io.github.extracteddeath.pursuitiron.model.GoalPrescriptionEngine
import io.github.extracteddeath.pursuitiron.model.MuscleFocusState
import io.github.extracteddeath.pursuitiron.model.MuscleGroupOption
import io.github.extracteddeath.pursuitiron.model.ProgramCatalog
import io.github.extracteddeath.pursuitiron.model.ProgramConstraints
import io.github.extracteddeath.pursuitiron.model.ProgramDayDraft
import io.github.extracteddeath.pursuitiron.model.ProgramMode
import io.github.extracteddeath.pursuitiron.model.ProgramSplit
import io.github.extracteddeath.pursuitiron.model.ProgressionMethod
import io.github.extracteddeath.pursuitiron.model.RolePrescription
import io.github.extracteddeath.pursuitiron.model.SessionLengthPool
import io.github.extracteddeath.pursuitiron.model.TrainingGoal
import io.github.extracteddeath.pursuitiron.model.TrainingProgram
import io.github.extracteddeath.pursuitiron.model.TrainingVolume
import io.github.extracteddeath.pursuitiron.model.WarmupPreset
import io.github.extracteddeath.pursuitiron.model.formatRestDuration
import io.github.extracteddeath.pursuitiron.model.weekdayFullNames
import io.github.extracteddeath.pursuitiron.model.weekdayLabels
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveBadgeShape
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.MorphingShapeBadge
import io.github.extracteddeath.pursuitiron.ui.components.SegmentedPillBar
import io.github.extracteddeath.pursuitiron.ui.components.WavyExpressiveProgressBar
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitMotion
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState

private val knownBarbellKeywords = listOf(
    "back squat", "front squat", "bench press", "deadlift",
    "romanian deadlift", "overhead press", "barbell row", "hip thrust", "ez-bar", "barbell curl",
)

internal fun countBarbellLifts(day: ProgramDayDraft): Int = day.exercises.count { ex ->
    val lower = ex.name.lowercase()
    knownBarbellKeywords.any { lower.contains(it) } &&
        !lower.contains("db ") &&
        !lower.contains("hack") &&
        !lower.contains("goblet") &&
        !lower.contains("leg press") &&
        !lower.contains("machine") &&
        !lower.contains("cable")
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProgramBuilderScreen(
    uiState: PursuitUiState,
    onBack: () -> Unit,
    onUpdateDraft: ((BuilderDraft) -> BuilderDraft) -> Unit,
    onSave: () -> Unit,
    finalCtaLabel: String = "Create & Activate",
    footerNote: String = "Cycle setup saves on this device",
    modifier: Modifier = Modifier,
) {
    val draft = uiState.builderDraft
    val preview = uiState.builderPreviewProgram
    val motion = LocalPursuitMotion.current
    val haptics = rememberPursuitHaptics()
    val totalSteps = 6
    val reviewStep = totalSteps - 1
    var step by remember { mutableIntStateOf(0) }
    var editingFromReview by remember { mutableStateOf(false) }

    val jumpFromReview: (Int) -> Unit = { target ->
        haptics.tick()
        editingFromReview = true
        step = target.coerceIn(0, reviewStep - 1)
    }
    val returnToReview: () -> Unit = {
        haptics.confirm()
        editingFromReview = false
        step = reviewStep
    }
    val handleBack: () -> Unit = {
        haptics.tick()
        when {
            editingFromReview -> {
                editingFromReview = false
                step = reviewStep
            }
            step > 0 -> step--
            else -> onBack()
        }
    }

    BackHandler(enabled = editingFromReview || step > 0) {
        handleBack()
    }

    val screenTitle = when (draft.mode) {
        ProgramMode.TrainingCycle -> "Create Cycle"
        ProgramMode.AutoCoach -> "Auto Coach"
        ProgramMode.CustomProgram -> "Single Program"
    }

    val stepShortLabels = remember(draft.mode) {
        listOf(
            if (draft.mode == ProgramMode.TrainingCycle) "Cycle" else "Goal",
            "Volume",
            "Split",
            "Focus",
            "Rules",
            "Review",
        )
    }

    val compatibleSplits = remember(
        draft.constraints.daysPerWeek,
        draft.goal,
        draft.constraints.volumeStyle,
        draft.constraints.muscleFocus,
    ) {
        ProgramCatalog.compatibleSplitsFor(
            daysPerWeek = draft.constraints.daysPerWeek,
            goal = draft.goal,
            volumeStyle = draft.constraints.volumeStyle,
            muscleFocus = draft.constraints.muscleFocus,
        )
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    IconButton(
                        onClick = handleBack,
                        modifier = Modifier.testTag("program_builder_back_button"),
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = if (editingFromReview) "Back to review" else stringResource(R.string.cd_back),
                        )
                    }
                    Text(
                        text = screenTitle,
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        text = if (editingFromReview) "Editing" else "${step + 1}/$totalSteps",
                        style = MaterialTheme.typography.labelLarge,
                        color = if (editingFromReview) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                        fontWeight = if (editingFromReview) FontWeight.Bold else FontWeight.Medium,
                        modifier = Modifier.padding(end = 10.dp),
                    )
                }
                // Wavy expressive progress bar + tappable step labels for quick jumps
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    WavyExpressiveProgressBar(
                        progress = (step + 1).toFloat() / totalSteps.toFloat(),
                        height = 10.dp,
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        stepShortLabels.forEachIndexed { idx, label ->
                            val isCurrent = idx == step
                            val isCompleted = idx < step
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .minimumInteractiveComponentSize()
                                    .clip(RoundedCornerShape(50))
                                    .clickable {
                                        if (step == reviewStep && idx < reviewStep) {
                                            jumpFromReview(idx)
                                        } else {
                                            editingFromReview = false
                                            step = idx
                                        }
                                    }
                                    .padding(vertical = 4.dp)
                                    .testTag("program_builder_step_dot_$idx"),
                                contentAlignment = Alignment.Center,
                            ) {
                                Text(
                                    text = label,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = if (isCurrent) FontWeight.Bold else FontWeight.Medium,
                                    color = when {
                                        isCurrent -> MaterialTheme.colorScheme.primary
                                        isCompleted -> MaterialTheme.colorScheme.onSurface
                                        else -> MaterialTheme.colorScheme.onSurfaceVariant
                                    },
                                    maxLines = 1,
                                )
                            }
                        }
                    }
                }
            }
        },
        bottomBar = {
            Surface(
                color = MaterialTheme.colorScheme.surfaceContainerLow,
                tonalElevation = 2.dp,
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        if (!editingFromReview) {
                            OutlinedButton(
                                onClick = handleBack,
                                shape = RoundedCornerShape(50),
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier
                                    .height(52.dp)
                                    .testTag("program_builder_prev_button"),
                            ) {
                                Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, contentDescription = null, modifier = Modifier.size(18.dp))
                                Text("Back", style = MaterialTheme.typography.labelLarge)
                            }
                        }
                        Button(
                            onClick = {
                                when {
                                    editingFromReview -> returnToReview()
                                    step < reviewStep -> {
                                        haptics.confirm()
                                        step++
                                    }
                                    else -> {
                                        haptics.confirm()
                                        onSave()
                                    }
                                }
                            },
                            shape = RoundedCornerShape(50),
                            modifier = Modifier
                                .weight(1f)
                                .height(52.dp)
                                .testTag(
                                    when {
                                        editingFromReview -> "program_builder_return_review_button"
                                        step < reviewStep -> "program_builder_next_button"
                                        else -> "program_builder_save_button"
                                    },
                                ),
                        ) {
                            if (editingFromReview) {
                                Icon(
                                    imageVector = Icons.Filled.Check,
                                    contentDescription = null,
                                    modifier = Modifier
                                        .padding(end = 6.dp)
                                        .size(18.dp),
                                )
                            }
                            Text(
                                text = when {
                                    editingFromReview -> "Back to Review"
                                    step < reviewStep -> "Next"
                                    else -> finalCtaLabel
                                },
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                    Text(
                        text = if (editingFromReview) "Changes update your review preview immediately" else footerNote,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(start = 4.dp),
                    )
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
                label = "builderWizardStep",
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = 760.dp),
            ) { activeStep ->
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    when (activeStep) {
                        0 -> {
                            item {
                                BuilderModeStrip(
                                    selectedMode = draft.mode,
                                    onSelectMode = { mode ->
                                        onUpdateDraft {
                                            it.copy(
                                                mode = mode,
                                                constraints = it.constraints.copy(
                                                    autoCoachEnabled = mode == ProgramMode.AutoCoach,
                                                ),
                                            )
                                        }
                                    },
                                )
                            }
                            if (draft.mode == ProgramMode.TrainingCycle) {
                                item {
                                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                        ProgramCatalog.cyclePresets.forEach { preset ->
                                            val selected = draft.cyclePresetId == preset.id
                                            CyclePresetCard(
                                                preset = preset,
                                                selected = selected,
                                                onClick = {
                                                    haptics.tick()
                                                    onUpdateDraft {
                                                        it.copy(
                                                            cyclePresetId = preset.id,
                                                            name = if (preset.isCustom) "Custom Cycle" else "${preset.name} Cycle",
                                                        )
                                                    }
                                                },
                                            )
                                        }
                                        if (draft.cyclePresetId == "custom_cycle") {
                                            CustomPhasesEditorCard(
                                                phases = draft.customPhases,
                                                onUpdatePhases = { next ->
                                                    onUpdateDraft { it.copy(customPhases = next) }
                                                },
                                            )
                                        }
                                        CycleAdaptTogglesCard(
                                            constraints = draft.constraints,
                                            onUpdate = { next -> onUpdateDraft { it.copy(constraints = next) } },
                                        )
                                    }
                                }
                            } else {
                                item {
                                    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                                        OutlinedTextField(
                                            value = draft.name,
                                            onValueChange = { text -> onUpdateDraft { it.copy(name = text.take(40)) } },
                                            label = { Text("Program name") },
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
                                                .testTag("program_builder_name_input"),
                                        )
                                        Text(
                                            text = "PRIMARY GOAL",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                        TrainingGoal.entries.forEach { goal ->
                                            val selected = draft.goal == goal
                                            Surface(
                                                onClick = {
                                                    haptics.tick()
                                                    onUpdateDraft { it.copy(goal = goal) }
                                                },
                                                shape = MaterialTheme.shapes.extraLarge,
                                                color = if (selected) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.25f) else MaterialTheme.colorScheme.surfaceContainerLow,
                                                border = BorderStroke(
                                                    if (selected) 1.5.dp else 1.dp,
                                                    if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                                                ),
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .testTag("builder_goal_${goal.name.lowercase()}"),
                                            ) {
                                                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                                    Text(goal.label, style = MaterialTheme.typography.titleMedium)
                                                    Text(goal.subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                                }
                                            }
                                        }
                                        if (draft.offersCoachBlocks) {
                                            ConstraintToggleRow(
                                                title = "Use three blocks",
                                                subtitle = if (draft.goal == TrainingGoal.Strength) "Strength 4 weeks, intensification 4, peak 2. Off repeats one block with a review."
                                                    else "Muscle 4 weeks, strength 4, peak 2. Off repeats one block with a review.",
                                                checked = draft.coachThreeBlocks,
                                                onToggle = {
                                                    haptics.tick()
                                                    onUpdateDraft { it.copy(coachThreeBlocks = !it.coachThreeBlocks) }
                                                },
                                                tag = "builder_coach_blocks_switch",
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        1 -> item {
                            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                                WizardStepHeader(
                                    title = "Volume & weekly days",
                                    subtitle = "Pick Standard volume or Minimalist sets taken closer to failure, then your weekly schedule.",
                                )
                                VolumeStyleSelector(
                                    selected = draft.constraints.volumeStyle,
                                    onSelect = { style ->
                                        onUpdateDraft {
                                            it.copy(constraints = it.constraints.copy(volumeStyle = style))
                                        }
                                    },
                                )
                                DaysPerWeekWithCompatCard(
                                    daysPerWeek = draft.constraints.daysPerWeek,
                                    compatibleCount = compatibleSplits.size,
                                    onSelectDays = { days ->
                                        val splitsForDay = ProgramCatalog.compatibleSplitsFor(
                                            days,
                                            draft.goal,
                                            draft.constraints.volumeStyle,
                                            draft.constraints.muscleFocus,
                                        )
                                        val nextSplit = if (splitsForDay.any { it.split == draft.split }) draft.split else splitsForDay.first().split
                                        onUpdateDraft {
                                            it.copy(
                                                split = nextSplit,
                                                constraints = it.constraints.copy(
                                                    daysPerWeek = days,
                                                    trainingWeekdays = ProgramCatalog.defaultWeekdaysFor(days),
                                                ),
                                            )
                                        }
                                    },
                                )
                                WeekdaySchedulePickerCard(
                                    selectedWeekdays = draft.constraints.trainingWeekdays,
                                    targetDays = draft.constraints.daysPerWeek,
                                    flexibleSchedule = draft.constraints.flexibleSchedule,
                                    onSetFlexible = { flexible ->
                                        onUpdateDraft { cur ->
                                            cur.copy(
                                                constraints = cur.constraints.copy(flexibleSchedule = flexible),
                                            )
                                        }
                                    },
                                    onToggleDay = { day ->
                                        onUpdateDraft { cur ->
                                            val next = cur.constraints.trainingWeekdays.toMutableSet()
                                            if (day in next) {
                                                if (next.size > 1) next.remove(day)
                                            } else {
                                                next.add(day)
                                            }
                                            val nextCount = next.size.coerceIn(2, 6)
                                            cur.copy(
                                                constraints = cur.constraints.copy(
                                                    trainingWeekdays = next.toSortedSet(),
                                                    daysPerWeek = nextCount,
                                                    flexibleSchedule = false,
                                                ),
                                            )
                                        }
                                    },
                                )
                            }
                        }

                        2 -> item {
                            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                                WizardStepHeader(
                                    title = "Choose your split",
                                    subtitle = "${compatibleSplits.size} compatible splits ranked for ${draft.constraints.daysPerWeek} days/week.",
                                )
                                RankedSplitSelector(
                                    options = compatibleSplits,
                                    selectedSplit = draft.split,
                                    onSelect = { split -> onUpdateDraft { it.copy(split = split) } },
                                )
                            }
                        }

                        3 -> item {
                            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                                WizardStepHeader(
                                    title = "Focus & reduction points",
                                    subtitle = "Bias extra sets to lagging muscles or dial back areas you want to maintain.",
                                )
                                MuscleFocusSelectorCard(
                                    muscleFocus = draft.constraints.muscleFocus,
                                    onSetFocus = { muscle, state ->
                                        onUpdateDraft {
                                            val next = it.constraints.muscleFocus.toMutableMap()
                                            if (state == MuscleFocusState.Normal) next.remove(muscle) else next[muscle] = state
                                            it.copy(constraints = it.constraints.copy(muscleFocus = next))
                                        }
                                    },
                                )
                            }
                        }

                        4 -> item {
                            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                                WizardStepHeader(
                                    title = "Constraints & deload",
                                    subtitle = "Dial in session length pools, daily barbell caps, supersets, and end-of-block recovery.",
                                )
                                ProgramConstraintsEditor(
                                    constraints = draft.constraints,
                                    showBlockWeeks = draft.mode != ProgramMode.TrainingCycle && !draft.usesCoachBlocks,
                                    onUpdate = { next -> onUpdateDraft { it.copy(constraints = next) } },
                                )
                                BuilderPrescriptionDefaultsCard(
                                    draft = draft,
                                    constraints = draft.constraints,
                                    onUpdate = { next -> onUpdateDraft { it.copy(constraints = next) } },
                                )
                            }
                        }

                        else -> item {
                            val extended = LocalPursuitColors.current
                            val totalWeeks = if (preview.phases.isNotEmpty()) {
                                preview.phases.sumOf { it.weeks } + if (draft.constraints.deloadAtEndOfBlock) preview.phases.size else 0
                            } else {
                                draft.constraints.blockWeeks + if (draft.constraints.deloadAtEndOfBlock) 1 else 0
                            }
                            val focusCount = draft.constraints.muscleFocus.count { it.value == MuscleFocusState.Focus }
                            val reduceCount = draft.constraints.muscleFocus.count { it.value == MuscleFocusState.Reduce }
                            val focusSummary = buildList {
                                if (focusCount > 0) add("+$focusCount focused")
                                if (reduceCount > 0) add("−$reduceCount reduced")
                            }.ifEmpty { listOf("Balanced across all muscles") }.joinToString(" · ")
                            val timeFrameValue = if (draft.mode == ProgramMode.TrainingCycle) {
                                val presetLabel = ProgramCatalog.cyclePresets.find { it.id == draft.cyclePresetId }?.name ?: "Custom cycle"
                                "$presetLabel · $totalWeeks wks total"
                            } else {
                                if (draft.usesCoachBlocks) "${draft.goal.label} · three blocks, 10 weeks"
                                else "${draft.goal.label} · ${draft.constraints.blockWeeks}-wk block" + if (draft.constraints.deloadAtEndOfBlock) " + deload" else ""
                            }

                            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                                WizardStepHeader(
                                    title = "Review your plan",
                                    subtitle = "Tap any section below to jump straight there and edit without losing your place.",
                                )
                                OutlinedTextField(
                                    value = draft.name,
                                    onValueChange = { text -> onUpdateDraft { it.copy(name = text.take(40)) } },
                                    label = { Text("Program or cycle name") },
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
                                        .testTag("program_builder_review_name_input"),
                                )

                                // Quick-edit setup summary card — tap any row to jump directly to that step
                                Surface(
                                    shape = MaterialTheme.shapes.extraLarge,
                                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(
                                        modifier = Modifier.padding(vertical = 8.dp),
                                        verticalArrangement = Arrangement.spacedBy(2.dp),
                                    ) {
                                        Text(
                                            text = "QUICK EDIT SECTIONS",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp),
                                        )
                                        ReviewJumpRow(
                                            label = if (draft.mode == ProgramMode.TrainingCycle) "Cycle & time frame" else "Mode, goal & time frame",
                                            value = timeFrameValue,
                                            onClick = { jumpFromReview(if (draft.mode == ProgramMode.TrainingCycle) 0 else 4) },
                                            testTag = "review_edit_timeframe",
                                        )
                                        ReviewJumpRow(
                                            label = "Volume & schedule",
                                            value = if (draft.constraints.flexibleSchedule) {
                                                "${draft.constraints.volumeStyle.label} · Flexible (${draft.constraints.daysPerWeek}x/wk)"
                                            } else {
                                                "${draft.constraints.volumeStyle.label} · ${
                                                    draft.constraints.trainingWeekdays.sorted().joinToString("/") { weekdayFullNames[it] ?: "" }
                                                }"
                                            },
                                            onClick = { jumpFromReview(1) },
                                            testTag = "review_edit_volume",
                                        )
                                        ReviewJumpRow(
                                            label = "Training split",
                                            value = draft.split.label,
                                            onClick = { jumpFromReview(2) },
                                            testTag = "review_edit_split",
                                        )
                                        ReviewJumpRow(
                                            label = "Focus & reductions",
                                            value = focusSummary,
                                            onClick = { jumpFromReview(3) },
                                            testTag = "review_edit_focus",
                                        )
                                        ReviewJumpRow(
                                            label = "Rules, targets & deload",
                                            value = buildList {
                                                if (draft.constraints.autoSetRepTargets) {
                                                    val blockCount = GoalPrescriptionEngine.buildBlockPreviews(draft).size
                                                    add(if (blockCount > 1) "Auto by goal ($blockCount blocks)" else "Auto by goal")
                                                } else {
                                                    add("Custom ${draft.constraints.defaultRepLow}–${draft.constraints.defaultRepHigh} @ ${draft.constraints.defaultRirLow}–${draft.constraints.defaultRirHigh} RIR")
                                                }
                                                add(draft.constraints.sessionLength.shortLabel)
                                                add(draft.constraints.barbellLimit.label)
                                                if (draft.constraints.deloadAtEndOfBlock) add("Deload")
                                                if (draft.constraints.allowSupersets) add("Supersets")
                                                if (!draft.constraints.allowBodyweight) add("No BW")
                                            }.joinToString(" · "),
                                            onClick = { jumpFromReview(4) },
                                            testTag = "review_edit_rules",
                                        )
                                    }
                                }

                                if (preview.phases.isNotEmpty()) {
                                    Surface(
                                        onClick = { jumpFromReview(0) },
                                        shape = MaterialTheme.shapes.extraLarge,
                                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .testTag("review_cycle_roadmap_card"),
                                    ) {
                                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically,
                                            ) {
                                                Text(
                                                    text = "CYCLE ROADMAP · $totalWeeks WKS TOTAL",
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                )
                                                Row(
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                                ) {
                                                    Icon(
                                                        imageVector = Icons.Filled.Edit,
                                                        contentDescription = "Edit cycle roadmap",
                                                        tint = MaterialTheme.colorScheme.primary,
                                                        modifier = Modifier.size(14.dp),
                                                    )
                                                    Text(
                                                        text = "Edit",
                                                        style = MaterialTheme.typography.labelSmall,
                                                        color = MaterialTheme.colorScheme.primary,
                                                        fontWeight = FontWeight.SemiBold,
                                                    )
                                                }
                                            }
                                            FlowRow(
                                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                                verticalArrangement = Arrangement.spacedBy(8.dp),
                                            ) {
                                                preview.phases.forEach { phase ->
                                                    ExpressiveChipBadge(
                                                        text = "${phase.name} · ${phase.weeks}w",
                                                        containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                                                        contentColor = MaterialTheme.colorScheme.onSurface,
                                                    )
                                                }
                                                if (draft.constraints.deloadAtEndOfBlock) {
                                                    ExpressiveChipBadge(
                                                        text = "+Deload / block",
                                                        containerColor = extended.amberContainer,
                                                        contentColor = extended.onAmberContainer,
                                                    )
                                                }
                                            }
                                            val flags = buildList {
                                                if (draft.constraints.adaptExercisesPerPhase) add("Adapts exercises per phase")
                                                if (draft.constraints.adaptTrainingSplit) add("Adapts split between blocks")
                                            }
                                            if (flags.isNotEmpty()) {
                                                Text(
                                                    text = flags.joinToString(" · "),
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.primary,
                                                )
                                            }
                                        }
                                    }
                                }
                                ProgramPreviewCard(
                                    program = preview,
                                    expandable = true,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun WizardStepHeader(title: String, subtitle: String) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
            text = title,
            style = MaterialTheme.typography.headlineMedium,
            color = MaterialTheme.colorScheme.onBackground,
        )
        Text(
            text = subtitle,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun ReviewJumpRow(
    label: String,
    value: String,
    onClick: () -> Unit,
    testTag: String,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .minimumInteractiveComponentSize()
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 10.dp)
            .testTag(testTag),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(
                text = value,
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onSurface,
            )
        }
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(
                text = "Change",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.primary,
                fontWeight = FontWeight.SemiBold,
            )
            Icon(
                imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                contentDescription = "Edit $label",
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(18.dp),
            )
        }
    }
}

@Composable
private fun BuilderModeStrip(
    selectedMode: ProgramMode,
    onSelectMode: (ProgramMode) -> Unit,
) {
    val modes = listOf(ProgramMode.TrainingCycle, ProgramMode.AutoCoach, ProgramMode.CustomProgram)
    SegmentedPillBar(
        options = listOf("Cycle", "Auto Coach", "Single"),
        selectedIndex = modes.indexOf(selectedMode).coerceAtLeast(0),
        onSelect = { idx -> onSelectMode(modes[idx]) },
        testTagPrefix = "builder_mode",
    )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CyclePresetCard(
    preset: CyclePreset,
    selected: Boolean,
    onClick: () -> Unit,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(22.dp),
        color = if (selected) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.2f) else MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(
            width = if (selected) 1.5.dp else 1.dp,
            color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
        ),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("cycle_preset_${preset.id}"),
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = preset.name,
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Text(
                    text = "${preset.totalWeeks} wks · ${preset.blockCount} blocks",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Text(
                text = preset.flowLabel,
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.primary,
                fontWeight = FontWeight.SemiBold,
            )
            Text(
                text = preset.description,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                preset.phases.forEach { phase ->
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = MaterialTheme.colorScheme.surfaceContainerHigh,
                    ) {
                        Text(
                            text = "${phase.name} · ${phase.weeks}w",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun CustomPhasesEditorCard(
    phases: List<CyclePhase>,
    onUpdatePhases: (List<CyclePhase>) -> Unit,
) {
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("CUSTOM BLOCKS", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                OutlinedButton(
                    onClick = {
                        if (phases.size < 5) {
                            onUpdatePhases(
                                phases + CyclePhase(
                                    id = "cust_${System.currentTimeMillis()}",
                                    name = "Phase ${phases.size + 1}",
                                    weeks = 4,
                                    focusTag = "Mixed",
                                    rirTarget = 2,
                                ),
                            )
                        }
                    },
                    shape = RoundedCornerShape(50),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                    modifier = Modifier.testTag("custom_phase_add_button"),
                ) {
                    Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                    Text(" Add block", style = MaterialTheme.typography.labelSmall)
                }
            }

            phases.forEachIndexed { idx, phase ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    OutlinedTextField(
                        value = phase.name,
                        onValueChange = { v ->
                            onUpdatePhases(phases.mapIndexed { i, p -> if (i == idx) p.copy(name = v.take(18)) else p })
                        },
                        singleLine = true,
                        shape = MaterialTheme.shapes.medium,
                        modifier = Modifier.weight(1f),
                    )
                    IconButton(
                        onClick = {
                            onUpdatePhases(phases.mapIndexed { i, p -> if (i == idx) p.copy(weeks = (p.weeks - 1).coerceIn(2, 10)) else p })
                        },
                    ) {
                        Icon(Icons.Filled.Remove, contentDescription = "Fewer weeks")
                    }
                    Text("${phase.weeks}w", style = MaterialTheme.typography.titleSmall)
                    IconButton(
                        onClick = {
                            onUpdatePhases(phases.mapIndexed { i, p -> if (i == idx) p.copy(weeks = (p.weeks + 1).coerceIn(2, 10)) else p })
                        },
                    ) {
                        Icon(Icons.Filled.Add, contentDescription = "More weeks")
                    }
                }
            }
        }
    }
}

@Composable
private fun CycleAdaptTogglesCard(
    constraints: ProgramConstraints,
    onUpdate: (ProgramConstraints) -> Unit,
) {
    val haptics = rememberPursuitHaptics()
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("PHASE ADAPTATION", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            ConstraintToggleRow(
                title = "Adapt exercises per phase",
                subtitle = "Shifts exercise selection from broad hypertrophy to specific strength/peak lifts",
                checked = constraints.adaptExercisesPerPhase,
                onToggle = {
                    haptics.tick()
                    onUpdate(constraints.copy(adaptExercisesPerPhase = !constraints.adaptExercisesPerPhase))
                },
                tag = "cycle_adapt_exercises_switch",
            )
            ConstraintToggleRow(
                title = "Adapt training split",
                subtitle = "Allows changing weekly split structure between phases when helpful",
                checked = constraints.adaptTrainingSplit,
                onToggle = {
                    haptics.tick()
                    onUpdate(constraints.copy(adaptTrainingSplit = !constraints.adaptTrainingSplit))
                },
                tag = "cycle_adapt_split_switch",
            )
        }
    }
}

@Composable
fun VolumeStyleSelector(
    selected: TrainingVolume,
    onSelect: (TrainingVolume) -> Unit,
    modifier: Modifier = Modifier,
) {
    val haptics = rememberPursuitHaptics()
    val extended = LocalPursuitColors.current
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("TRAINING VOLUME", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        TrainingVolume.entries.forEach { style ->
            val isSelected = selected == style
            Surface(
                onClick = {
                    haptics.tick()
                    onSelect(style)
                },
                shape = MaterialTheme.shapes.extraLarge,
                color = if (isSelected) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.25f) else MaterialTheme.colorScheme.surfaceContainerLow,
                border = BorderStroke(
                    if (isSelected) 1.5.dp else 1.dp,
                    if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("volume_style_${style.name.lowercase()}"),
            ) {
                Row(
                    modifier = Modifier.padding(16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text(style.label, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            ExpressiveChipBadge(
                                text = when (style) {
                                    TrainingVolume.Minimalist -> "0–1 RIR · −1 set"
                                    TrainingVolume.Standard -> "1–3 RIR buffer"
                                    TrainingVolume.High -> "More sets"
                                },
                                containerColor = if (style == TrainingVolume.Minimalist) extended.amberContainer else MaterialTheme.colorScheme.surfaceContainerHigh,
                                contentColor = if (style == TrainingVolume.Minimalist) extended.onAmberContainer else MaterialTheme.colorScheme.onSurface,
                            )
                        }
                        Text(
                            text = style.subtitle,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    if (isSelected) {
                        Icon(Icons.Filled.Check, contentDescription = "Selected", tint = MaterialTheme.colorScheme.primary)
                    }
                }
            }
        }
    }
}

@Composable
fun DaysPerWeekWithCompatCard(
    daysPerWeek: Int,
    compatibleCount: Int,
    onSelectDays: (Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Days per week", style = MaterialTheme.typography.titleSmall)
                ExpressiveChipBadge(
                    text = "$compatibleCount compatible splits",
                    containerColor = extended.successContainer,
                    contentColor = extended.onSuccessContainer,
                )
            }
            val dayOptions = listOf(2, 3, 4, 5, 6)
            SegmentedPillBar(
                options = dayOptions.map { "${it}d" },
                selectedIndex = dayOptions.indexOf(daysPerWeek).coerceAtLeast(0),
                onSelect = { idx -> onSelectDays(dayOptions[idx]) },
                testTagPrefix = "builder_days",
            )
            Text(
                text = "Next step ranks the best splits for $daysPerWeek days a week.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
fun RankedSplitSelector(
    options: List<io.github.extracteddeath.pursuitiron.model.RankedSplitOption>,
    selectedSplit: ProgramSplit,
    onSelect: (ProgramSplit) -> Unit,
    modifier: Modifier = Modifier,
) {
    val haptics = rememberPursuitHaptics()
    val extended = LocalPursuitColors.current
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        options.forEach { option ->
            val selected = option.split == selectedSplit
            Surface(
                onClick = {
                    haptics.tick()
                    onSelect(option.split)
                },
                shape = MaterialTheme.shapes.extraLarge,
                color = if (selected) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.25f) else MaterialTheme.colorScheme.surfaceContainerLow,
                border = BorderStroke(
                    if (selected) 1.5.dp else 1.dp,
                    if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("ranked_split_${option.split.name.lowercase()}"),
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(option.split.label, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        ExpressiveChipBadge(
                            text = "${option.rankLabel} · ${option.score}%",
                            containerColor = if (option.isRecommended) extended.amberContainer else MaterialTheme.colorScheme.surfaceContainerHigh,
                            contentColor = if (option.isRecommended) extended.onAmberContainer else MaterialTheme.colorScheme.onSurface,
                        )
                    }
                    Text(option.reason, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

@Composable
fun MuscleFocusSelectorCard(
    muscleFocus: Map<MuscleGroupOption, MuscleFocusState>,
    onSetFocus: (MuscleGroupOption, MuscleFocusState) -> Unit,
    modifier: Modifier = Modifier,
) {
    val haptics = rememberPursuitHaptics()
    val extended = LocalPursuitColors.current
    val focused = muscleFocus.filterValues { it == MuscleFocusState.Focus }.keys.map { it.label }
    val reduced = muscleFocus.filterValues { it == MuscleFocusState.Reduce }.keys.map { it.label }

    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (focused.isNotEmpty() || reduced.isNotEmpty()) {
            Surface(
                shape = MaterialTheme.shapes.large,
                color = extended.amberContainer,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    if (focused.isNotEmpty()) {
                        Text("More volume: ${focused.joinToString(", ")}", style = MaterialTheme.typography.labelMedium, color = extended.onAmberContainer)
                    }
                    if (reduced.isNotEmpty()) {
                        Text("Reduced volume: ${reduced.joinToString(", ")}", style = MaterialTheme.typography.labelMedium, color = extended.onAmberContainer)
                    }
                }
            }
        }

        Surface(
            shape = MaterialTheme.shapes.extraLarge,
            color = MaterialTheme.colorScheme.surfaceContainerLow,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                MuscleGroupOption.entries.forEach { muscle ->
                    val current = muscleFocus[muscle] ?: MuscleFocusState.Normal
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(muscle.label, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            MuscleFocusState.entries.forEach { state ->
                                val selected = current == state
                                val bg = when {
                                    selected && state == MuscleFocusState.Focus -> MaterialTheme.colorScheme.primary
                                    selected && state == MuscleFocusState.Reduce -> extended.dangerContainer
                                    selected -> MaterialTheme.colorScheme.surfaceContainerHighest
                                    else -> MaterialTheme.colorScheme.surface
                                }
                                val fg = when {
                                    selected && state == MuscleFocusState.Focus -> MaterialTheme.colorScheme.onPrimary
                                    selected && state == MuscleFocusState.Reduce -> extended.onDangerContainer
                                    else -> MaterialTheme.colorScheme.onSurfaceVariant
                                }
                                Surface(
                                    onClick = {
                                        haptics.tick()
                                        onSetFocus(muscle, state)
                                    },
                                    shape = RoundedCornerShape(50),
                                    color = bg,
                                    border = if (!selected) BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant) else null,
                                    modifier = Modifier
                                        .minimumInteractiveComponentSize()
                                        .testTag("muscle_${muscle.id}_${state.name.lowercase()}"),
                                ) {
                                    Text(
                                        text = if (state == MuscleFocusState.Normal) "Std" else state.label,
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                        color = fg,
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                    )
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
fun ProgramConstraintsEditor(
    constraints: ProgramConstraints,
    showBlockWeeks: Boolean,
    onUpdate: (ProgramConstraints) -> Unit,
    modifier: Modifier = Modifier,
) {
    val haptics = rememberPursuitHaptics()
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(
                    imageVector = Icons.Filled.Tune,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(18.dp),
                )
                Text("Training rules & constraints", style = MaterialTheme.typography.titleMedium)
            }

            if (showBlockWeeks) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = "Block length",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    val weekOptions = listOf(4, 5, 6, 8)
                    SegmentedPillBar(
                        options = weekOptions.map { "$it wks" },
                        selectedIndex = weekOptions.indexOf(constraints.blockWeeks).coerceAtLeast(0),
                        onSelect = { idx -> onUpdate(constraints.copy(blockWeeks = weekOptions[idx])) },
                        testTagPrefix = "constraint_weeks",
                    )
                }
            }

            // Session length pool
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(
                        imageVector = Icons.Filled.Schedule,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(15.dp),
                    )
                    Text(
                        text = "Session length pool",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                val lengths = SessionLengthPool.current
                SegmentedPillBar(
                    options = lengths.map { it.shortLabel },
                    // An older saved range matches none of these, so nothing is
                    // highlighted until the lifter picks one.
                    selectedIndex = lengths.indexOf(constraints.sessionLength),
                    onSelect = { idx -> onUpdate(constraints.copy(sessionLength = lengths[idx])) },
                    testTagPrefix = "constraint_length",
                )
                if (constraints.sessionLength.isLegacy) {
                    Text(
                        text = "Saved as ${constraints.sessionLength.label}. Pick one of the ranges above; nothing changes until you do.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error,
                        modifier = Modifier.testTag("constraint_length_legacy_note"),
                    )
                }
                val bounds = constraints.sessionBounds
                Text(
                    text = "Planned days stay within ${bounds.label.replaceFirstChar { it.lowercase() }} · ~${constraints.sessionLength.liftsPerDay} lifts/day",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.testTag("constraint_length_bounds"),
                )
                // An explicit ceiling below the range, only when the lifter sets one.
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = constraints.customMaxMinutes?.let { "Your max: $it min" } ?: "No max of your own",
                        style = MaterialTheme.typography.labelLarge,
                        modifier = Modifier.weight(1f),
                    )
                    val cur = constraints.customMaxMinutes
                    OutlinedButton(
                        onClick = {
                            val next = (cur ?: constraints.sessionLength.maxMinutes) - 5
                            onUpdate(constraints.copy(customMaxMinutes = next.coerceAtLeast(CUSTOM_MAX_MIN_MINUTES)))
                        },
                        modifier = Modifier.testTag("constraint_custom_max_minus"),
                    ) { Text("−5") }
                    OutlinedButton(
                        onClick = {
                            val next = (cur ?: constraints.sessionLength.maxMinutes) + 5
                            onUpdate(constraints.copy(customMaxMinutes = next.coerceAtMost(CUSTOM_MAX_MAX_MINUTES)))
                        },
                        enabled = cur != null,
                        modifier = Modifier.testTag("constraint_custom_max_plus"),
                    ) { Text("+5") }
                    if (cur != null) {
                        TextButton(
                            onClick = { onUpdate(constraints.copy(customMaxMinutes = null)) },
                            modifier = Modifier.testTag("constraint_custom_max_clear"),
                        ) { Text("Clear") }
                    }
                }
            }

            // Barbell movements per day
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(
                        imageVector = Icons.Filled.FitnessCenter,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(15.dp),
                    )
                    Text(
                        text = "Barbell movements per day",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    BarbellLimit.entries.forEach { limit ->
                        val selected = constraints.barbellLimit == limit
                        SelectablePill(
                            label = limit.label,
                            selected = selected,
                            onClick = { onUpdate(constraints.copy(barbellLimit = limit)) },
                            tag = "constraint_bb_${limit.name.lowercase()}",
                        )
                    }
                }
            }

            ConstraintToggleRow(
                title = "Deload week at end of block",
                subtitle = if (constraints.deloadAtEndOfBlock) "Adds 1 low-fatigue recovery week after each block" else "No automatic deload week appended",
                checked = constraints.deloadAtEndOfBlock,
                onToggle = {
                    haptics.tick()
                    onUpdate(constraints.copy(deloadAtEndOfBlock = !constraints.deloadAtEndOfBlock))
                },
                tag = "constraint_deload_switch",
            )

            ConstraintToggleRow(
                title = "Bodyweight exercises",
                subtitle = if (constraints.allowBodyweight) "Includes pull-ups, dips & planks" else "Swapped to cable/machine alternatives",
                checked = constraints.allowBodyweight,
                onToggle = {
                    haptics.tick()
                    onUpdate(constraints.copy(allowBodyweight = !constraints.allowBodyweight))
                },
                tag = "constraint_bodyweight_switch",
            )

            ConstraintToggleRow(
                title = "Supersets",
                subtitle = if (constraints.allowSupersets) "Pairs isolations to save ~4–8 min" else "Straight sets only with full rest",
                checked = constraints.allowSupersets,
                onToggle = {
                    haptics.tick()
                    onUpdate(constraints.copy(allowSupersets = !constraints.allowSupersets))
                },
                tag = "constraint_supersets_switch",
            )

            ConstraintToggleRow(
                title = "Auto Coach",
                subtitle = if (constraints.autoCoachEnabled) "Adapts loads, rest & deloads automatically" else "Manual progression control",
                checked = constraints.autoCoachEnabled,
                onToggle = {
                    haptics.tick()
                    onUpdate(constraints.copy(autoCoachEnabled = !constraints.autoCoachEnabled))
                },
                tag = "constraint_autocoach_switch",
            )
        }
    }
}

@Composable
internal fun ConstraintToggleRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onToggle: () -> Unit,
    tag: String,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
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

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProgramPreviewCard(
    program: TrainingProgram,
    expandable: Boolean = false,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    var expandedDayIdx by remember(program.id, program.split) { mutableStateOf(0) }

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
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top,
            ) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(program.name, style = MaterialTheme.typography.titleLarge)
                    Text(
                        text = "${program.subtitle} · ${program.constraints.blockWeeks}-week block",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                if (program.constraints.autoCoachEnabled) {
                    Icon(
                        imageVector = Icons.Filled.AutoAwesome,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(20.dp),
                    )
                }
            }

            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                program.badgeSummary.forEach { badge ->
                    ExpressiveChipBadge(
                        text = badge,
                        containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                        contentColor = MaterialTheme.colorScheme.onSurface,
                    )
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                program.dayDrafts.forEachIndexed { idx, day ->
                    val bbCount = countBarbellLifts(day)
                    val bbCap = program.constraints.barbellLimit.maxPerDay
                    val bbLabel = if (bbCap != null) "$bbCount/$bbCap BB" else "$bbCount BB"
                    val isOpen = !expandable || expandedDayIdx == idx

                    Surface(
                        onClick = { if (expandable) expandedDayIdx = if (isOpen) -1 else idx },
                        shape = MaterialTheme.shapes.large,
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(day.name, style = MaterialTheme.typography.titleSmall)
                                    Text(
                                        text = "${day.exercises.size} lifts · ${day.exercises.sumOf { it.sets }} sets",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    ExpressiveChipBadge(
                                        text = bbLabel,
                                        containerColor = if (bbCount == 0 && bbCap == 0) extended.successContainer else MaterialTheme.colorScheme.primaryContainer,
                                        contentColor = if (bbCount == 0 && bbCap == 0) extended.onSuccessContainer else MaterialTheme.colorScheme.onPrimaryContainer,
                                    )
                                    if (expandable) {
                                        Icon(
                                            imageVector = if (isOpen) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.size(18.dp),
                                        )
                                    }
                                }
                            }

                            AnimatedVisibility(visible = isOpen) {
                                Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                    day.exercises.forEach { ex ->
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Text(
                                                text = ex.name,
                                                style = MaterialTheme.typography.bodySmall,
                                                modifier = Modifier.weight(1f),
                                            )
                                            Text(
                                                text = "${ex.prescriptionLabel} · ${formatRestDuration(ex.restSeconds)}",
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = FontWeight.Medium,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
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
internal fun SelectablePill(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    tag: String,
    modifier: Modifier = Modifier,
) {
    val haptics = rememberPursuitHaptics()
    Surface(
        onClick = {
            if (!selected) haptics.tick()
            onClick()
        },
        shape = RoundedCornerShape(50),
        color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerHigh,
        border = if (!selected) BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant) else null,
        modifier = modifier
            .minimumInteractiveComponentSize()
            .testTag(tag),
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
            color = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
        )
    }
}

@Composable
private fun WeekdaySchedulePickerCard(
    selectedWeekdays: Set<Int>,
    targetDays: Int,
    flexibleSchedule: Boolean,
    onSetFlexible: (Boolean) -> Unit,
    onToggleDay: (Int) -> Unit,
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val sorted = selectedWeekdays.sorted()
    val maxStreak = remember(sorted) {
        var best = 0
        var run = 0
        var prev = -2
        sorted.forEach { d ->
            run = if (d == prev + 1) run + 1 else 1
            if (run > best) best = run
            prev = d
        }
        best
    }
    val restDaysCount = (7 - selectedWeekdays.size).coerceAtLeast(0)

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
                Column(modifier = Modifier.weight(1f)) {
                    Text("Weekly schedule", style = MaterialTheme.typography.titleMedium)
                    Text(
                        text = if (flexibleSchedule) "Optional · rotating queue without fixed days" else "Pick which weekdays you lift & place rest days",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Text(
                    text = if (flexibleSchedule) "Flexible" else "$targetDays on · $restDaysCount off",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.SemiBold,
                )
            }

            SegmentedPillBar(
                options = listOf("Fixed days", "Flexible"),
                selectedIndex = if (flexibleSchedule) 1 else 0,
                onSelect = { idx ->
                    haptics.tick()
                    onSetFlexible(idx == 1)
                },
                testTagPrefix = "builder_schedule_mode",
            )

            AnimatedVisibility(visible = flexibleSchedule) {
                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.primaryContainer,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Text(
                            text = "$targetDays sessions per rotation · No fixed days",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                        )
                        Text(
                            text = "Sessions appear as Day 1 to Day $targetDays in your Plan queue. Train whenever you're ready — no missed calendar days.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                        )
                    }
                }
            }

            AnimatedVisibility(visible = !flexibleSchedule) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        (1..7).forEach { day ->
                            val selected = day in selectedWeekdays
                            Surface(
                                onClick = {
                                    haptics.tick()
                                    onToggleDay(day)
                                },
                                shape = RoundedCornerShape(14.dp),
                                color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerHighest,
                                modifier = Modifier
                                    .weight(1f)
                                    .height(52.dp)
                                    .testTag("builder_weekday_$day"),
                            ) {
                                Column(
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.Center,
                                ) {
                                    Text(
                                        text = weekdayLabels[day - 1].second,
                                        style = MaterialTheme.typography.labelLarge,
                                        fontWeight = FontWeight.Bold,
                                        color = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                    Text(
                                        text = if (selected) "Lift" else "Rest",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = if (selected) MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.85f) else MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.7f),
                                    )
                                }
                            }
                        }
                    }

                    if (maxStreak >= 4) {
                        Surface(
                            shape = MaterialTheme.shapes.medium,
                            color = extended.amberContainer,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(
                                text = "$maxStreak consecutive lifting days — spacing a mid-week rest day can boost recovery.",
                                style = MaterialTheme.typography.bodySmall,
                                color = extended.onAmberContainer,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.End,
                    ) {
                        TextButton(
                            onClick = {
                                haptics.tick()
                                onSetFlexible(true)
                            },
                            modifier = Modifier.testTag("builder_skip_fixed_days_button"),
                        ) {
                            Text("No fixed days? Skip this", style = MaterialTheme.typography.labelMedium)
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun BuilderPrescriptionDefaultsCard(
    draft: BuilderDraft,
    constraints: ProgramConstraints,
    onUpdate: (ProgramConstraints) -> Unit,
) {
    val extended = LocalPursuitColors.current
    val motion = LocalPursuitMotion.current
    val haptics = rememberPursuitHaptics()
    val blockPreviews = remember(
        draft.goal,
        draft.mode,
        draft.activePhases,
        constraints.volumeStyle,
        constraints.autoCoachEnabled,
        constraints.deloadAtEndOfBlock,
        constraints.blockWeeks,
    ) {
        GoalPrescriptionEngine.buildBlockPreviews(draft)
    }
    val manualOverride = !constraints.autoSetRepTargets

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Goal-driven auto targets card with live per-block preview & optional override
        Surface(
            shape = MaterialTheme.shapes.extraLarge,
            color = MaterialTheme.colorScheme.surfaceContainerLow,
            modifier = Modifier.fillMaxWidth().testTag("builder_auto_targets_card"),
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
                    Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                        Text("Targets & progression", style = MaterialTheme.typography.titleMedium)
                        Text(
                            text = if (manualOverride) {
                                "Using custom global rep & progression rules"
                            } else {
                                "Set automatically by block goal and lift role"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    ExpressiveChipBadge(
                        text = if (manualOverride) {
                            "${constraints.defaultRepLow}–${constraints.defaultRepHigh} @ ${constraints.defaultRirLow}–${constraints.defaultRirHigh}"
                        } else {
                            "Auto by goal"
                        },
                        containerColor = if (manualOverride) extended.amberContainer else MaterialTheme.colorScheme.primaryContainer,
                        contentColor = if (manualOverride) extended.onAmberContainer else MaterialTheme.colorScheme.onPrimaryContainer,
                    )
                }

                AnimatedVisibility(
                    visible = !manualOverride,
                    enter = expandVertically(motion.fastSpatial()) + fadeIn(motion.effects()),
                    exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects()),
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            blockPreviews.forEachIndexed { idx, block ->
                                BlockGoalPreviewRow(
                                    block = block,
                                    shape = groupedCardShape(idx, blockPreviews.size, outer = 20.dp, inner = 6.dp),
                                )
                            }
                        }
                        Text(
                            text = "Calves, core & forearms keep their natural catalog ranges.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(top = 2.dp),
                        )
                    }
                }

                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                            Text("Customize global targets", style = MaterialTheme.typography.titleSmall)
                            Text(
                                text = "Override automatic per-block reps, RIR & progression",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Switch(
                            checked = manualOverride,
                            onCheckedChange = { overrideEnabled ->
                                haptics.tick()
                                onUpdate(constraints.copy(autoSetRepTargets = !overrideEnabled))
                            },
                            modifier = Modifier.testTag("builder_manual_override_switch"),
                        )
                    }
                }

                AnimatedVisibility(
                    visible = manualOverride,
                    enter = expandVertically(motion.fastSpatial()) + fadeIn(motion.effects()),
                    exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects()),
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        BuilderMiniStepperRow(
                            label = "Default rep floor",
                            valueLabel = "${constraints.defaultRepLow} reps",
                            onMinus = {
                                val low = (constraints.defaultRepLow - 1).coerceIn(3, 18)
                                onUpdate(constraints.copy(defaultRepLow = low, defaultRepHigh = constraints.defaultRepHigh.coerceAtLeast(low + 1)))
                            },
                            onPlus = {
                                val low = (constraints.defaultRepLow + 1).coerceIn(3, 18)
                                onUpdate(constraints.copy(defaultRepLow = low, defaultRepHigh = constraints.defaultRepHigh.coerceAtLeast(low + 1)))
                            },
                            tagPrefix = "builder_rep_low",
                        )
                        BuilderMiniStepperRow(
                            label = "Default rep ceiling",
                            valueLabel = "${constraints.defaultRepHigh} reps",
                            onMinus = {
                                onUpdate(constraints.copy(defaultRepHigh = (constraints.defaultRepHigh - 1).coerceAtLeast(constraints.defaultRepLow + 1)))
                            },
                            onPlus = {
                                onUpdate(constraints.copy(defaultRepHigh = (constraints.defaultRepHigh + 1).coerceAtMost(25)))
                            },
                            tagPrefix = "builder_rep_high",
                        )
                        BuilderMiniStepperRow(
                            label = "Default RIR bounds",
                            valueLabel = "${constraints.defaultRirLow}–${constraints.defaultRirHigh} RIR",
                            onMinus = {
                                val low = (constraints.defaultRirLow - 1).coerceIn(0, 3)
                                onUpdate(constraints.copy(defaultRirLow = low, defaultRirHigh = (low + 2).coerceAtMost(5)))
                            },
                            onPlus = {
                                val low = (constraints.defaultRirLow + 1).coerceIn(0, 3)
                                onUpdate(constraints.copy(defaultRirLow = low, defaultRirHigh = (low + 2).coerceAtMost(5)))
                            },
                            tagPrefix = "builder_rir",
                        )

                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("Progression rule", style = MaterialTheme.typography.titleSmall)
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
                                    SelectablePill(
                                        label = method.title,
                                        selected = constraints.defaultProgression == method,
                                        onClick = { onUpdate(constraints.copy(defaultProgression = method)) },
                                        tag = "builder_prog_${method.name.lowercase()}",
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // Always-available warmup & rest pacing card
        Surface(
            shape = MaterialTheme.shapes.extraLarge,
            color = MaterialTheme.colorScheme.surfaceContainerLow,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text("Warmup & rest timing", style = MaterialTheme.typography.titleMedium)

                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Warmup ramp", style = MaterialTheme.typography.titleSmall)
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        WarmupPreset.entries.forEach { preset ->
                            SelectablePill(
                                label = preset.label,
                                selected = constraints.warmupPreset == preset,
                                onClick = { onUpdate(constraints.copy(warmupPreset = preset)) },
                                tag = "builder_warmup_${preset.name.lowercase()}",
                            )
                        }
                    }
                }

                BuilderMiniStepperRow(
                    label = "Compound rest",
                    valueLabel = formatRestDuration(constraints.compoundRestSec),
                    onMinus = { onUpdate(constraints.copy(compoundRestSec = (constraints.compoundRestSec - 15).coerceAtLeast(60))) },
                    onPlus = { onUpdate(constraints.copy(compoundRestSec = (constraints.compoundRestSec + 15).coerceAtMost(360))) },
                    tagPrefix = "builder_rest_compound",
                )
                BuilderMiniStepperRow(
                    label = "Isolation rest",
                    valueLabel = formatRestDuration(constraints.isolationRestSec),
                    onMinus = { onUpdate(constraints.copy(isolationRestSec = (constraints.isolationRestSec - 15).coerceAtLeast(30))) },
                    onPlus = { onUpdate(constraints.copy(isolationRestSec = (constraints.isolationRestSec + 15).coerceAtMost(180))) },
                    tagPrefix = "builder_rest_isolation",
                )
            }
        }
    }
}

@Composable
private fun BlockGoalPreviewRow(
    block: BlockGoalPrescription,
    shape: androidx.compose.ui.graphics.Shape,
) {
    val extended = LocalPursuitColors.current
    val tagLower = block.focusTag.lowercase()
    val badgeShape = when {
        block.isDeload -> ExpressiveBadgeShape.Clover4
        tagLower.contains("strength") || tagLower.contains("peak") -> ExpressiveBadgeShape.SoftBurst
        tagLower.contains("hyper") || tagLower.contains("power") || tagLower.contains("accum") -> ExpressiveBadgeShape.Cookie9
        else -> ExpressiveBadgeShape.Pill
    }
    val badgeBg = when {
        block.isDeload -> extended.successContainer
        tagLower.contains("strength") || tagLower.contains("peak") -> extended.amberContainer
        else -> MaterialTheme.colorScheme.primaryContainer
    }
    val badgeFg = when {
        block.isDeload -> extended.onSuccessContainer
        tagLower.contains("strength") || tagLower.contains("peak") -> extended.onAmberContainer
        else -> MaterialTheme.colorScheme.onPrimaryContainer
    }

    Surface(
        shape = shape,
        color = MaterialTheme.colorScheme.surface,
        modifier = Modifier.fillMaxWidth().testTag("builder_block_preview_${block.label.lowercase().replace(" ", "_")}"),
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f),
                ) {
                    MorphingShapeBadge(
                        badgeShape = badgeShape,
                        size = 30.dp,
                        containerColor = badgeBg,
                    ) {
                        Text(
                            text = block.focusTag.take(1).uppercase(),
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = badgeFg,
                        )
                    }
                    Text(
                        text = "${block.label} · ${block.weeks}w",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                }
                ExpressiveChipBadge(
                    text = block.focusTag,
                    containerColor = badgeBg,
                    contentColor = badgeFg,
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                RoleTargetChip(block.primary, Modifier.weight(1f))
                RoleTargetChip(block.accessory, Modifier.weight(1f))
                RoleTargetChip(block.isolation, Modifier.weight(1f))
            }

            Text(
                text = "Progression: ${block.progressionSummary}",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun RoleTargetChip(
    spec: RolePrescription,
    modifier: Modifier = Modifier,
) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = modifier,
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(1.dp),
        ) {
            Text(
                text = spec.role.label,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
            )
            Text(
                text = "${spec.repRangeLabel} reps",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
            )
            Text(
                text = spec.rirLabel,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.primary,
                maxLines = 1,
            )
        }
    }
}

@Composable
private fun BuilderMiniStepperRow(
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
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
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
                modifier = Modifier.widthIn(min = 64.dp),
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

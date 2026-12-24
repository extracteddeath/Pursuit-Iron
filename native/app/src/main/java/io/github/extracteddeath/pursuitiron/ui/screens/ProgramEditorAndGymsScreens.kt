// Pursuit Iron — ui/screens/ProgramEditorAndGymsScreens.kt
//
// Program editor: block tabs, day selection, per-exercise sets/reps/RIR, live
// muscle volume, progression picker and the exercise action menu.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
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
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowDownward
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.HelpOutline
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Insights
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.LinkOff
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.TrendingUp
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.rememberModalBottomSheetState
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
import io.github.extracteddeath.pursuitiron.model.BarbellLimit
import io.github.extracteddeath.pursuitiron.model.CyclePhase
import io.github.extracteddeath.pursuitiron.model.DayMuscleHits
import io.github.extracteddeath.pursuitiron.model.ExerciseCatalog
import io.github.extracteddeath.pursuitiron.model.ProgramDayDraft
import io.github.extracteddeath.pursuitiron.model.ProgramExerciseDraft
import io.github.extracteddeath.pursuitiron.model.ProgramVolumeEngine
import io.github.extracteddeath.pursuitiron.model.ProgressionMethod
import io.github.extracteddeath.pursuitiron.model.TrainingGoal
import io.github.extracteddeath.pursuitiron.model.TrainingVolume
import io.github.extracteddeath.pursuitiron.model.formatCredits
import io.github.extracteddeath.pursuitiron.model.formatRestDuration
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.SegmentedPillBar
import io.github.extracteddeath.pursuitiron.ui.components.WavyExpressiveProgressBar
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitMotion
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatSmall
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProgramEditorScreen(
    uiState: PursuitUiState,
    /** The engine's weeks of this program; empty for one it didn't build. */
    engineWeeks: List<iron.shared.PlanWeek>,
    /** The engine's Program detail for the main lift at that index, as the web shows it. */
    programDetail: suspend (Int) -> iron.shared.ProgramDetail? = { null },
    onBack: () -> Unit,
    onSelectBlockTab: (Int) -> Unit,
    onSelectDay: (String) -> Unit,
    onToggleExpandExercise: (String) -> Unit,
    onAdjustExercise: (
        exId: String,
        setsDelta: Int,
        repsLowDelta: Int,
        repsHighDelta: Int,
        rirLowDelta: Int,
        rirHighDelta: Int,
        restDelta: Int,
    ) -> Unit,
    onOpenProgressionPicker: (String) -> Unit,
    onResetExercise: (String) -> Unit,
    onAddDay: (String) -> Unit,
    onRenameDay: (String, String) -> Unit,
    onDuplicateDay: (String) -> Unit,
    onDeleteDay: (String) -> Unit,
    onMoveDay: (String, Int) -> Unit,
    onOpenAddExercise: () -> Unit,
    onOpenSwapExercise: (ProgramExerciseDraft) -> Unit,
    onMoveExercise: (String, Int) -> Unit,
    onDuplicateExercise: (String) -> Unit,
    onDeleteExercise: (String) -> Unit,
    onToggleSuperset: (String) -> Unit,
    onUndoAll: () -> Unit,
    onSave: () -> Unit,
    onInspectExercise: (String) -> Unit = {},
    onBanExerciseGlobally: (ProgramExerciseDraft) -> Unit = {},
    onUnbanExercise: (String) -> Unit = {},
    onClearAllBans: () -> Unit = {},
    onSavePinnedNote: (String, String) -> Unit = { _, _ -> },
    onApplyProgramSettings: (
        goal: TrainingGoal,
        updatedPhases: List<CyclePhase>,
        blockWeeks: Int,
        autoSetRepTargets: Boolean,
        volumeStyle: TrainingVolume,
        barbellLimit: BarbellLimit,
        allowSupersets: Boolean,
        deloadAtEnd: Boolean,
    ) -> Unit = { _, _, _, _, _, _, _, _ -> },
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val motion = LocalPursuitMotion.current
    val haptics = rememberPursuitHaptics()
    val selectedDay = uiState.selectedEditorDay
    val selectedDayIdx = uiState.programDayDrafts.indexOfFirst { it.id == selectedDay.id }.coerceAtLeast(0)
    val totalWeeklySets = remember(uiState.programDayDrafts) {
        uiState.programDayDrafts.sumOf { d -> d.exercises.sumOf { it.sets } }
    }
    val dayMuscleHits = remember(selectedDay) {
        ProgramVolumeEngine.computeDayMuscleHits(selectedDay)
    }

    var showAddDayDialog by remember { mutableStateOf(false) }
    var newDayName by remember { mutableStateOf("") }
    var showRenameDayDialog by remember { mutableStateOf(false) }
    var renameText by remember { mutableStateOf("") }
    var showDetailsSheet by remember { mutableStateOf(false) }
    var showSettingsSheet by remember { mutableStateOf(false) }
    var selectedMuscleHit by remember(selectedDay.id) { mutableStateOf<String?>(null) }
    var menuExercise by remember { mutableStateOf<ProgramExerciseDraft?>(null) }
    var noteExercise by remember { mutableStateOf<ProgramExerciseDraft?>(null) }
    var noteInputText by remember { mutableStateOf("") }
    var whyExercise by remember { mutableStateOf<ProgramExerciseDraft?>(null) }

    if (showAddDayDialog) {
        AlertDialog(
            onDismissRequest = { showAddDayDialog = false },
            title = { Text("Add training day") },
            text = {
                OutlinedTextField(
                    value = newDayName,
                    onValueChange = { newDayName = it.take(24) },
                    label = { Text("Day name (e.g. Upper C)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth().testTag("editor_add_day_input"),
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        onAddDay(newDayName)
                        newDayName = ""
                        showAddDayDialog = false
                    },
                    modifier = Modifier.testTag("editor_add_day_confirm"),
                ) { Text("Add") }
            },
            dismissButton = {
                TextButton(onClick = { showAddDayDialog = false }) { Text("Cancel") }
            },
        )
    }

    if (showRenameDayDialog) {
        AlertDialog(
            onDismissRequest = { showRenameDayDialog = false },
            title = { Text("Rename day") },
            text = {
                OutlinedTextField(
                    value = renameText,
                    onValueChange = { renameText = it.take(24) },
                    label = { Text("Day name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth().testTag("editor_rename_day_input"),
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        onRenameDay(selectedDay.id, renameText)
                        showRenameDayDialog = false
                    },
                    modifier = Modifier.testTag("editor_rename_day_confirm"),
                ) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { showRenameDayDialog = false }) { Text("Cancel") }
            },
        )
    }

    if (showDetailsSheet && engineWeeks.isNotEmpty()) {
        EngineProgramDetailsSheet(
            programName = uiState.activeProgram.name,
            weeks = engineWeeks,
            unsaved = uiState.programDirty,
            choices = ProgramVolumeEngine.howBuilt(uiState.activeProgram, engineWeeks.first().days.size).filter { it.first !in setOf("BLOCK", "DELOAD") },
            detail = programDetail,
            onDismiss = { showDetailsSheet = false },
        )
    } else if (showDetailsSheet) {
        ProgramDetailsSheet(
            program = uiState.activeProgram,
            dayDrafts = uiState.programDayDrafts,
            onDismiss = { showDetailsSheet = false },
        )
    }

    if (showSettingsSheet) {
        ProgramSettingsSheet(
            program = uiState.activeProgram,
            bannedExerciseIds = uiState.bannedExerciseIds,
            onUnbanExercise = onUnbanExercise,
            onClearAllBans = onClearAllBans,
            onApply = onApplyProgramSettings,
            onDismiss = { showSettingsSheet = false },
        )
    }

    menuExercise?.let { target ->
        ExerciseActionMenuSheet(
            exercise = target,
            hasPinnedNote = !uiState.pinnedSetupNotes[target.catalogId ?: target.id].isNullOrBlank(),
            onEditPinnedNote = {
                menuExercise = null
                noteExercise = target
                noteInputText = uiState.pinnedSetupNotes[target.catalogId ?: target.id].orEmpty()
            },
            onWhyThisLift = {
                menuExercise = null
                whyExercise = target
            },
            onExerciseInfo = {
                menuExercise = null
                val resolved = ExerciseCatalog.findByIdOrName(target.catalogId, target.name)?.id ?: target.catalogId ?: target.id
                onInspectExercise(resolved)
            },
            onBanExercise = {
                menuExercise = null
                onBanExerciseGlobally(target)
            },
            onRemoveFromDay = {
                menuExercise = null
                onDeleteExercise(target.id)
            },
            onDismiss = { menuExercise = null },
        )
    }

    noteExercise?.let { target ->
        val noteKey = target.catalogId ?: target.id
        AlertDialog(
            onDismissRequest = { noteExercise = null },
            title = { Text("Pinned note · ${target.name}") },
            text = {
                OutlinedTextField(
                    value = noteInputText,
                    onValueChange = { noteInputText = it.take(160) },
                    label = { Text("Setup cue, pin height, or strap note") },
                    minLines = 2,
                    maxLines = 4,
                    modifier = Modifier.fillMaxWidth().testTag("editor_pinned_note_input"),
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        onSavePinnedNote(noteKey, noteInputText)
                        noteExercise = null
                    },
                    modifier = Modifier.testTag("editor_pinned_note_save"),
                ) { Text("Save note") }
            },
            dismissButton = {
                TextButton(onClick = { noteExercise = null }) { Text("Cancel") }
            },
        )
    }

    whyExercise?.let { target ->
        AlertDialog(
            onDismissRequest = { whyExercise = null },
            icon = { Icon(Icons.Filled.HelpOutline, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
            title = { Text("Why ${target.name}?") },
            text = {
                Text(
                    text = ProgramVolumeEngine.whyThisLift(target, selectedDay.name, uiState.activeProgram.goal),
                    style = MaterialTheme.typography.bodyMedium,
                )
            },
            confirmButton = {
                Button(onClick = { whyExercise = null }) { Text("Got it") }
            },
        )
    }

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
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                    IconButton(onClick = onBack, modifier = Modifier.testTag("program_editor_back_button")) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.cd_back))
                    }
                    Column {
                        Text(uiState.activeProgram.name, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                        Text(
                            text = "${uiState.programDayDrafts.size} days · $totalWeeklySets weekly sets",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    if (uiState.programDirty) {
                        IconButton(
                            onClick = {
                                haptics.tick()
                                onUndoAll()
                            },
                            modifier = Modifier.testTag("program_editor_undo_icon"),
                        ) {
                            Icon(Icons.AutoMirrored.Filled.Undo, contentDescription = "Undo program edits")
                        }
                    }
                    IconButton(
                        onClick = {
                            haptics.tick()
                            showDetailsSheet = true
                        },
                        modifier = Modifier.testTag("program_editor_details_button"),
                    ) {
                        Icon(
                            Icons.Filled.Insights,
                            contentDescription = "Program details",
                            tint = MaterialTheme.colorScheme.primary,
                        )
                    }
                    Box {
                        IconButton(
                            onClick = {
                                haptics.tick()
                                showSettingsSheet = true
                            },
                            modifier = Modifier.testTag("program_editor_settings_button"),
                        ) {
                            Icon(
                                Icons.Filled.Tune,
                                contentDescription = "Program settings",
                                tint = MaterialTheme.colorScheme.onSurface,
                            )
                        }
                        if (uiState.bannedExerciseIds.isNotEmpty()) {
                            Box(
                                modifier = Modifier
                                    .align(Alignment.TopEnd)
                                    .padding(top = 6.dp, end = 6.dp)
                                    .clip(RoundedCornerShape(50))
                                    .background(extended.dangerAccent)
                                    .padding(horizontal = 5.dp, vertical = 1.dp),
                            ) {
                                Text(
                                    text = "${uiState.bannedExerciseIds.size}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color.White,
                                )
                            }
                        }
                    }
                }
            }
        },
        bottomBar = {
            Surface(
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    OutlinedButton(
                        onClick = {
                            haptics.tick()
                            onUndoAll()
                        },
                        enabled = uiState.programDirty,
                        shape = RoundedCornerShape(50),
                        modifier = Modifier
                            .height(50.dp)
                            .testTag("program_editor_undo_button"),
                    ) {
                        Text("Undo")
                    }
                    Button(
                        onClick = {
                            haptics.confirm()
                            onSave()
                        },
                        shape = RoundedCornerShape(50),
                        modifier = Modifier
                            .weight(1f)
                            .height(50.dp)
                            .testTag("program_editor_save_button"),
                    ) {
                        Text("Save changes", style = MaterialTheme.typography.labelLarge)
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
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item {
                    SegmentedPillBar(
                        options = listOf("Current block", "Next block draft"),
                        selectedIndex = uiState.programBlockTab,
                        onSelect = {
                            haptics.tick()
                            onSelectBlockTab(it)
                        },
                        testTagPrefix = "program_block_tab",
                    )
                }

                // Live weekly muscle volume heat-strip
                item {
                    LiveMuscleVolumeBar(days = uiState.programDayDrafts)
                }

                // Day strip with + Day button
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(uiState.programDayDrafts, key = { it.id }) { day ->
                                val selected = day.id == selectedDay.id
                                FilterChip(
                                    selected = selected,
                                    onClick = {
                                        haptics.tick()
                                        onSelectDay(day.id)
                                    },
                                    label = { Text("${day.name} · ${day.exercises.size}") },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = MaterialTheme.colorScheme.primary,
                                        selectedLabelColor = MaterialTheme.colorScheme.onPrimary,
                                    ),
                                    modifier = Modifier.testTag("program_day_chip_${day.id}"),
                                )
                            }
                            item {
                                FilterChip(
                                    selected = false,
                                    onClick = {
                                        newDayName = ""
                                        showAddDayDialog = true
                                    },
                                    leadingIcon = { Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp)) },
                                    label = { Text("Add day") },
                                    modifier = Modifier.testTag("editor_add_day_chip"),
                                )
                            }
                        }

                        // Active Day Power Action Bar (Rename, Move L/R, Duplicate, Delete)
                        Surface(
                            shape = MaterialTheme.shapes.large,
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            FlowRow(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 8.dp, vertical = 4.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalArrangement = Arrangement.Center,
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                    ExpressiveChipBadge(
                                        text = "${selectedDay.exercises.sumOf { it.sets }} sets",
                                        containerColor = MaterialTheme.colorScheme.primaryContainer,
                                        contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                                    )
                                    if (uiState.programEditsDiff.isNotEmpty()) {
                                        ExpressiveChipBadge(
                                            text = "${uiState.programEditsDiff.size} edited",
                                            containerColor = extended.amberContainer,
                                            contentColor = extended.onAmberContainer,
                                        )
                                    }
                                }
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    IconButton(
                                        onClick = { onMoveDay(selectedDay.id, -1) },
                                        enabled = selectedDayIdx > 0,
                                        modifier = Modifier.testTag("editor_move_day_left"),
                                    ) {
                                        Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, contentDescription = "Move day left", modifier = Modifier.size(20.dp))
                                    }
                                    IconButton(
                                        onClick = { onMoveDay(selectedDay.id, 1) },
                                        enabled = selectedDayIdx < uiState.programDayDrafts.lastIndex,
                                        modifier = Modifier.testTag("editor_move_day_right"),
                                    ) {
                                        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = "Move day right", modifier = Modifier.size(20.dp))
                                    }
                                    IconButton(
                                        onClick = {
                                            renameText = selectedDay.name
                                            showRenameDayDialog = true
                                        },
                                        modifier = Modifier.testTag("editor_rename_day_button"),
                                    ) {
                                        Icon(Icons.Filled.Edit, contentDescription = "Rename day", modifier = Modifier.size(18.dp))
                                    }
                                    IconButton(
                                        onClick = { onDuplicateDay(selectedDay.id) },
                                        modifier = Modifier.testTag("editor_duplicate_day_button"),
                                    ) {
                                        Icon(Icons.Filled.ContentCopy, contentDescription = "Duplicate day", modifier = Modifier.size(18.dp))
                                    }
                                    IconButton(
                                        onClick = { onDeleteDay(selectedDay.id) },
                                        enabled = uiState.programDayDrafts.size > 1,
                                        modifier = Modifier.testTag("editor_delete_day_button"),
                                    ) {
                                        Icon(Icons.Filled.Delete, contentDescription = "Delete day", modifier = Modifier.size(18.dp))
                                    }
                                }
                            }
                        }
                    }
                }

                if (selectedDay.exercises.isNotEmpty() && dayMuscleHits.isNotEmpty()) {
                    item {
                        DayMuscleHitsSection(
                            hits = dayMuscleHits,
                            selectedMuscle = selectedMuscleHit,
                            onSelectMuscle = { muscle ->
                                haptics.tick()
                                selectedMuscleHit = if (selectedMuscleHit == muscle) null else muscle
                            },
                        )
                    }
                }

                if (selectedDay.exercises.isEmpty()) {
                    item {
                        Surface(
                            shape = MaterialTheme.shapes.extraLarge,
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(
                                modifier = Modifier.padding(24.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Text("No lifts on ${selectedDay.name} yet", style = MaterialTheme.typography.titleMedium)
                                Text(
                                    text = "Add exercises from the 100+ lift catalog with contextual filters.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                } else {
                    item(key = "editor_exercises_group_${selectedDay.id}") {
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            selectedDay.exercises.forEachIndexed { idx, ex ->
                                val expanded = uiState.expandedEditorExerciseId == ex.id
                                val supersetSlot = ex.supersetGroupId?.let { grp ->
                                    val pos = selectedDay.exercises.filter { it.supersetGroupId == grp }.indexOfFirst { it.id == ex.id } + 1
                                    "$grp$pos"
                                }
                                val pinnedNote = uiState.pinnedSetupNotes[ex.catalogId ?: ex.id]
                                ProgramExerciseEditorCard(
                                    exercise = ex,
                                    expanded = expanded,
                                    canMoveUp = idx > 0,
                                    canMoveDown = idx < selectedDay.exercises.lastIndex,
                                    supersetSlot = supersetSlot,
                                    pinnedNote = pinnedNote,
                                    shape = groupedCardShape(idx, selectedDay.exercises.size, outer = 24.dp, inner = 8.dp),
                                    motion = motion,
                                    extended = extended,
                                    onToggleExpand = {
                                        haptics.tick()
                                        onToggleExpandExercise(ex.id)
                                    },
                                    onOpenMenu = {
                                        haptics.tick()
                                        menuExercise = ex
                                    },
                                    onAdjust = { setsD, lowD, highD, rirLowD, rirHighD, restD ->
                                        haptics.tick()
                                        onAdjustExercise(ex.id, setsD, lowD, highD, rirLowD, rirHighD, restD)
                                    },
                                    onMoveUp = { onMoveExercise(ex.id, -1) },
                                    onMoveDown = { onMoveExercise(ex.id, 1) },
                                    onSwap = { onOpenSwapExercise(ex) },
                                    onDuplicate = { onDuplicateExercise(ex.id) },
                                    onDelete = { onDeleteExercise(ex.id) },
                                    onToggleSuperset = { onToggleSuperset(ex.id) },
                                    onOpenProgression = { onOpenProgressionPicker(ex.id) },
                                    onResetExercise = {
                                        haptics.tick()
                                        onResetExercise(ex.id)
                                    },
                                )
                            }
                        }
                    }
                }

                item {
                    OutlinedButton(
                        onClick = onOpenAddExercise,
                        shape = RoundedCornerShape(50),
                        border = BorderStroke(1.5.dp, MaterialTheme.colorScheme.primary),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                            .testTag("editor_add_exercise_button"),
                    ) {
                        Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Add exercise to ${selectedDay.name}", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}

@Composable
private fun LiveMuscleVolumeBar(days: List<ProgramDayDraft>) {
    val extended = LocalPursuitColors.current
    val targets = remember {
        listOf(
            "Chest" to 10,
            "Back" to 12,
            "Quads" to 10,
            "Hamstrings" to 8,
            "Glutes" to 8,
            "Side delts" to 10,
            "Biceps" to 8,
            "Triceps" to 8,
        )
    }
    val weeklyCounts = remember(days) {
        val counts = mutableMapOf<String, Int>()
        days.forEach { day ->
            day.exercises.forEach { ex ->
                val cat = ExerciseCatalog.findByIdOrName(ex.catalogId, ex.name)
                cat?.primaryMuscles?.forEach { m ->
                    counts[m] = (counts[m] ?: 0) + ex.sets
                }
            }
        }
        counts
    }

    val mevMetCount = targets.count { (muscle, mev) -> (weeklyCounts[muscle] ?: 0) >= mev }
    val mevProgress = if (targets.isEmpty()) 0f else mevMetCount.toFloat() / targets.size.toFloat()

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth().testTag("editor_live_volume_bar"),
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("LIVE WEEKLY VOLUME VS MEV", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text("$mevMetCount/${targets.size} at MEV", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary)
            }
            WavyExpressiveProgressBar(
                progress = mevProgress,
                height = 10.dp,
            )
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(targets, key = { it.first }) { (muscle, mev) ->
                    val sets = weeklyCounts[muscle] ?: 0
                    val bg = when {
                        sets == 0 -> MaterialTheme.colorScheme.surface
                        sets < mev -> extended.amberContainer
                        else -> extended.successContainer
                    }
                    val fg = when {
                        sets == 0 -> MaterialTheme.colorScheme.onSurfaceVariant
                        sets < mev -> extended.onAmberContainer
                        else -> extended.onSuccessContainer
                    }
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = bg,
                        border = if (sets == 0) BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant) else null,
                    ) {
                        Column(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                        ) {
                            Text(muscle, style = MaterialTheme.typography.labelSmall, color = fg)
                            Text("$sets/$mev", style = MonoStatSmall, fontWeight = FontWeight.Bold, color = fg)
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ProgramExerciseEditorCard(
    exercise: ProgramExerciseDraft,
    expanded: Boolean,
    canMoveUp: Boolean,
    canMoveDown: Boolean,
    supersetSlot: String?,
    pinnedNote: String?,
    shape: androidx.compose.ui.graphics.Shape = MaterialTheme.shapes.extraLarge,
    motion: io.github.extracteddeath.pursuitiron.ui.theme.PursuitMotion,
    extended: io.github.extracteddeath.pursuitiron.ui.theme.PursuitExtendedColors,
    onToggleExpand: () -> Unit,
    onOpenMenu: () -> Unit,
    onAdjust: (Int, Int, Int, Int, Int, Int) -> Unit,
    onMoveUp: () -> Unit,
    onMoveDown: () -> Unit,
    onSwap: () -> Unit,
    onDuplicate: () -> Unit,
    onDelete: () -> Unit,
    onToggleSuperset: () -> Unit,
    onOpenProgression: () -> Unit,
    onResetExercise: () -> Unit,
) {
    Surface(
        shape = shape,
        color = if (expanded) MaterialTheme.colorScheme.surfaceContainer else MaterialTheme.colorScheme.surfaceContainerLow,
        border = when {
            supersetSlot != null -> BorderStroke(1.5.dp, extended.amplifierAccent.copy(alpha = 0.75f))
            expanded -> BorderStroke(1.5.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.55f))
            else -> null
        },
        modifier = Modifier
            .fillMaxWidth()
            .testTag("program_exercise_card_${exercise.id}"),
    ) {
        Column {
            Surface(
                onClick = onToggleExpand,
                color = Color.Transparent,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 16.dp, end = 4.dp, top = 12.dp, bottom = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(3.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            if (supersetSlot != null) {
                                ExpressiveChipBadge(
                                    text = supersetSlot,
                                    containerColor = extended.amplifierContainer,
                                    contentColor = extended.onAmplifierContainer,
                                )
                            }
                            Text(
                                text = exercise.name,
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface,
                            )
                            if (exercise.isEdited) {
                                ExpressiveChipBadge(
                                    text = "EDITED",
                                    containerColor = extended.amberContainer,
                                    contentColor = extended.onAmberContainer,
                                )
                            }
                        }
                        Text(
                            text = "${exercise.prescriptionLabel} · Rest ${formatRestDuration(exercise.restSeconds)}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        if (!pinnedNote.isNullOrBlank()) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Icon(
                                    Icons.Filled.PushPin,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(12.dp),
                                )
                                Text(
                                    text = pinnedNote,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.primary,
                                    maxLines = 1,
                                )
                            }
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = if (expanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        IconButton(
                            onClick = onOpenMenu,
                            modifier = Modifier.testTag("editor_menu_${exercise.id}"),
                        ) {
                            Icon(
                                imageVector = Icons.Filled.MoreVert,
                                contentDescription = "More options for ${exercise.name}",
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }

            AnimatedVisibility(
                visible = expanded,
                enter = expandVertically(motion.defaultSpatial()) + fadeIn(motion.effects()),
                exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects()),
            ) {
                Column(
                    modifier = Modifier.padding(start = 16.dp, end = 16.dp, bottom = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    // Quick Power Action Bar: Move up/down, Superset, Swap, Duplicate, Delete
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        OutlinedButton(
                            onClick = onSwap,
                            shape = RoundedCornerShape(50),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                            modifier = Modifier.testTag("editor_swap_${exercise.id}"),
                        ) {
                            Icon(Icons.Filled.SwapHoriz, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Swap", style = MaterialTheme.typography.labelSmall)
                        }
                        OutlinedButton(
                            onClick = onToggleSuperset,
                            shape = RoundedCornerShape(50),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                            modifier = Modifier.testTag("editor_superset_${exercise.id}"),
                        ) {
                            Icon(
                                imageVector = if (supersetSlot != null) Icons.Filled.LinkOff else Icons.Filled.Link,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp),
                            )
                            Spacer(Modifier.width(4.dp))
                            Text(if (supersetSlot != null) "Unpair" else "Superset", style = MaterialTheme.typography.labelSmall)
                        }
                        OutlinedButton(
                            onClick = onDuplicate,
                            shape = RoundedCornerShape(50),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                            modifier = Modifier.testTag("editor_duplicate_${exercise.id}"),
                        ) {
                            Icon(Icons.Filled.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Copy", style = MaterialTheme.typography.labelSmall)
                        }
                        IconButton(onClick = onMoveUp, enabled = canMoveUp, modifier = Modifier.testTag("editor_move_up_${exercise.id}")) {
                            Icon(Icons.Filled.ArrowUpward, contentDescription = "Move up", modifier = Modifier.size(18.dp))
                        }
                        IconButton(onClick = onMoveDown, enabled = canMoveDown, modifier = Modifier.testTag("editor_move_down_${exercise.id}")) {
                            Icon(Icons.Filled.ArrowDownward, contentDescription = "Move down", modifier = Modifier.size(18.dp))
                        }
                        IconButton(onClick = onDelete, modifier = Modifier.testTag("editor_delete_${exercise.id}")) {
                            Icon(Icons.Filled.Delete, contentDescription = "Delete lift", tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(18.dp))
                        }
                    }

                    EditorStepperRow("Sets", "${exercise.sets}", { onAdjust(-1, 0, 0, 0, 0, 0) }, { onAdjust(1, 0, 0, 0, 0, 0) }, "${exercise.id}_sets")
                    EditorStepperRow("Reps low", "${exercise.repsLow}", { onAdjust(0, -1, 0, 0, 0, 0) }, { onAdjust(0, 1, 0, 0, 0, 0) }, "${exercise.id}_reps_low")
                    EditorStepperRow("Reps high", "${exercise.repsHigh}", { onAdjust(0, 0, -1, 0, 0, 0) }, { onAdjust(0, 0, 1, 0, 0, 0) }, "${exercise.id}_reps_high")
                    EditorStepperRow("RIR low", "${exercise.rirLow}", { onAdjust(0, 0, 0, -1, 0, 0) }, { onAdjust(0, 0, 0, 1, 0, 0) }, "${exercise.id}_rir_low")
                    EditorStepperRow("RIR high", "${exercise.rirHigh}", { onAdjust(0, 0, 0, 0, -1, 0) }, { onAdjust(0, 0, 0, 0, 1, 0) }, "${exercise.id}_rir_high")
                    EditorStepperRow("Rest", formatRestDuration(exercise.restSeconds), { onAdjust(0, 0, 0, 0, 0, -15) }, { onAdjust(0, 0, 0, 0, 0, 15) }, "${exercise.id}_rest")

                    Surface(
                        onClick = onOpenProgression,
                        shape = MaterialTheme.shapes.large,
                        color = MaterialTheme.colorScheme.primaryContainer,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("program_progression_button_${exercise.id}"),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Icon(Icons.Filled.TrendingUp, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
                                Column {
                                    Text("PROGRESSION", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                                    Text(exercise.progression.title, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onPrimaryContainer)
                                }
                            }
                            Text("Change", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                        }
                    }

                    if (exercise.isEdited) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.End,
                        ) {
                            TextButton(
                                onClick = onResetExercise,
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("program_reset_${exercise.id}"),
                            ) {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Filled.Undo,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp),
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Reset to default", style = MaterialTheme.typography.labelMedium)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun EditorStepperRow(
    label: String,
    value: String,
    onMinus: () -> Unit,
    onPlus: () -> Unit,
    tagPrefix: String,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurface,
        )
        Surface(
            shape = RoundedCornerShape(50),
            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.7f),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.padding(horizontal = 4.dp),
            ) {
                IconButton(
                    onClick = onMinus,
                    modifier = Modifier.testTag("${tagPrefix}_minus"),
                ) {
                    Icon(Icons.Filled.Remove, contentDescription = "Decrease $label", modifier = Modifier.size(18.dp))
                }
                Text(
                    text = value,
                    style = MonoStatSmall,
                    color = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.widthIn(min = 38.dp),
                )
                IconButton(
                    onClick = onPlus,
                    modifier = Modifier.testTag("${tagPrefix}_plus"),
                ) {
                    Icon(Icons.Filled.Add, contentDescription = "Increase $label", modifier = Modifier.size(18.dp))
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProgressionPickerSheet(
    exerciseName: String,
    selectedMethod: ProgressionMethod,
    onSelect: (ProgressionMethod) -> Unit,
    onDismiss: () -> Unit,
) {
    val haptics = rememberPursuitHaptics()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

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
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text("Progression · $exerciseName", style = MaterialTheme.typography.headlineSmall)
            Text(
                text = "Auto Coach respects manual selections between blocks.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            ProgressionMethod.entries.forEach { method ->
                val isSelected = method == selectedMethod
                Surface(
                    onClick = {
                        haptics.confirm()
                        onSelect(method)
                    },
                    shape = MaterialTheme.shapes.large,
                    color = if (isSelected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
                    border = BorderStroke(
                        width = if (isSelected) 1.5.dp else 1.dp,
                        color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("progression_option_${method.name.lowercase()}"),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                            Text(
                                text = method.title,
                                style = MaterialTheme.typography.titleSmall,
                                color = if (isSelected) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface,
                            )
                            Text(
                                text = method.description,
                                style = MaterialTheme.typography.bodySmall,
                                color = if (isSelected) MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f) else MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        if (isSelected) {
                            Icon(
                                imageVector = Icons.Filled.Check,
                                contentDescription = "Selected",
                                tint = MaterialTheme.colorScheme.primary,
                            )
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DayMuscleHitsSection(
    hits: List<DayMuscleHits>,
    selectedMuscle: String?,
    onSelectMuscle: (String) -> Unit,
) {
    val motion = LocalPursuitMotion.current
    val activeHit = hits.find { it.muscle == selectedMuscle }

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth().testTag("editor_day_hits_section"),
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "THIS DAY HITS",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(
                    text = if (selectedMuscle != null) "Tap pill to close" else "Tap a muscle for breakdown",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.primary,
                )
            }
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                hits.forEach { hit ->
                    val isSelected = hit.muscle == selectedMuscle
                    Surface(
                        onClick = { onSelectMuscle(hit.muscle) },
                        shape = RoundedCornerShape(50),
                        color = if (isSelected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
                        border = BorderStroke(
                            width = if (isSelected) 1.5.dp else 1.dp,
                            color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                        ),
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("day_hit_pill_${hit.muscle.lowercase().replace(' ', '_')}"),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = hit.muscle,
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.SemiBold,
                                color = if (isSelected) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface,
                            )
                            Text(
                                text = formatCredits(hit.totalCredits),
                                style = MonoStatSmall,
                                fontWeight = FontWeight.Bold,
                                color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }

            AnimatedVisibility(
                visible = activeHit != null,
                enter = expandVertically(motion.fastSpatial()) + fadeIn(motion.effects()),
                exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects()),
            ) {
                activeHit?.let { hit ->
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.45f)),
                        modifier = Modifier.fillMaxWidth().padding(top = 2.dp),
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    text = "${hit.muscle} · ${formatCredits(hit.totalCredits)} credited sets",
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold,
                                )
                                Text(
                                    text = "Direct 1.0 · Sec 0.5",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))
                            hit.contributors.forEach { row ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        modifier = Modifier.weight(1f),
                                    ) {
                                        Text(
                                            text = row.exerciseName,
                                            style = MaterialTheme.typography.bodySmall,
                                            fontWeight = FontWeight.Medium,
                                            color = MaterialTheme.colorScheme.onSurface,
                                        )
                                        ExpressiveChipBadge(
                                            text = if (row.isDirect) "Direct" else "Secondary",
                                            containerColor = if (row.isDirect) {
                                                MaterialTheme.colorScheme.primaryContainer
                                            } else {
                                                MaterialTheme.colorScheme.surfaceContainerHigh
                                            },
                                            contentColor = if (row.isDirect) {
                                                MaterialTheme.colorScheme.onPrimaryContainer
                                            } else {
                                                MaterialTheme.colorScheme.onSurfaceVariant
                                            },
                                        )
                                    }
                                    Text(
                                        text = if (row.isDirect) {
                                            "${formatCredits(row.creditedSets)}"
                                        } else {
                                            "${row.totalSets} × 0.5 = ${formatCredits(row.creditedSets)}"
                                        },
                                        style = MonoStatSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = if (row.isDirect) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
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

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ExerciseActionMenuSheet(
    exercise: ProgramExerciseDraft,
    hasPinnedNote: Boolean,
    onEditPinnedNote: () -> Unit,
    onWhyThisLift: () -> Unit,
    onExerciseInfo: () -> Unit,
    onBanExercise: () -> Unit,
    onRemoveFromDay: () -> Unit,
    onDismiss: () -> Unit,
) {
    val extended = LocalPursuitColors.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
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
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text(exercise.name, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Text(
                text = "${exercise.prescriptionLabel} · Rest ${formatRestDuration(exercise.restSeconds)}",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(4.dp))

            ActionMenuRow(
                icon = Icons.Filled.PushPin,
                title = if (hasPinnedNote) "Edit pinned note" else "Add pinned note",
                subtitle = "Setup cue, bench angle, or pin position",
                onClick = onEditPinnedNote,
                testTag = "action_menu_pinned_note",
            )
            ActionMenuRow(
                icon = Icons.Filled.HelpOutline,
                title = "Why this lift?",
                subtitle = "See how it fits today's movement pattern & goal",
                onClick = onWhyThisLift,
                testTag = "action_menu_why",
            )
            ActionMenuRow(
                icon = Icons.Filled.Info,
                title = "Exercise info",
                subtitle = "Records, standards, cues & muscle breakdown",
                onClick = onExerciseInfo,
                testTag = "action_menu_info",
            )
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))
            ActionMenuRow(
                icon = Icons.Filled.Block,
                title = "Ban exercise",
                subtitle = "Exclude globally & auto-swap to best match",
                tint = extended.dangerAccent,
                containerColor = extended.dangerContainer,
                onClick = onBanExercise,
                testTag = "action_menu_ban",
            )
            ActionMenuRow(
                icon = Icons.Filled.Delete,
                title = "Remove from day",
                subtitle = "Delete from this training day only",
                tint = MaterialTheme.colorScheme.error,
                onClick = onRemoveFromDay,
                testTag = "action_menu_remove",
            )
        }
    }
}

@Composable
private fun ActionMenuRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    title: String,
    subtitle: String,
    onClick: () -> Unit,
    testTag: String,
    tint: Color = MaterialTheme.colorScheme.onSurface,
    containerColor: Color = MaterialTheme.colorScheme.surface,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        color = containerColor,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.65f)),
        modifier = Modifier.fillMaxWidth().testTag(testTag),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(22.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = tint)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = tint.copy(alpha = 0.78f))
            }
        }
    }
}

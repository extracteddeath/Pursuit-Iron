// Pursuit Iron — ui/screens/WorkoutSheets.kt
//
// Logger bottom sheets: level remaining sets, pinned setup, set type menu, today's
// lineup, something hurt, finish early (with muscle feedback) and add set block.

package io.github.extracteddeath.pursuitiron.ui.screens

import io.github.extracteddeath.pursuitiron.ui.EffortScaleBar
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.gestures.detectDragGestures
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
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.DragHandle
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.ShortSession
import io.github.extracteddeath.pursuitiron.model.ExerciseSet
import io.github.extracteddeath.pursuitiron.model.GymProfile
import io.github.extracteddeath.pursuitiron.model.PinnedSetup
import io.github.extracteddeath.pursuitiron.model.RewriteEngineRules
import io.github.extracteddeath.pursuitiron.model.SetType
import io.github.extracteddeath.pursuitiron.model.SetTypeGroup
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import io.github.extracteddeath.pursuitiron.ui.components.SegmentedPillBar
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatMedium
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun LevelRemainingSetsSheet(
    exercise: WorkoutExercise,
    targetLoad: Int,
    onAdjustTarget: (Int) -> Unit,
    onSetExact: (Int) -> Unit,
    onApply: () -> Unit,
    onDismiss: () -> Unit,
) {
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
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text("Level remaining sets", style = MaterialTheme.typography.headlineMedium)
                    Text(exercise.name, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = onDismiss) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
            }

            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                val topWeight = exercise.sets.firstOrNull()?.weightLbs ?: 245
                listOf("Next set · $targetLoad" to targetLoad, "Top set · $topWeight" to topWeight, "Back-off · 220" to 220).forEach { (label, w) ->
                    FilterChip(
                        selected = targetLoad == w,
                        onClick = { onSetExact(w) },
                        label = { Text(label) },
                    )
                }
            }

            Surface(
                shape = MaterialTheme.shapes.large,
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text("Load for remaining\nsets", style = MaterialTheme.typography.titleSmall)
                    val haptics = rememberPursuitHaptics()
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Surface(
                            onClick = {
                                haptics.tick()
                                onAdjustTarget(-5)
                            },
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            modifier = Modifier.size(48.dp),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(Icons.Filled.Remove, contentDescription = "Decrease load")
                            }
                        }
                        Text("$targetLoad", style = MonoStatMedium)
                        Surface(
                            onClick = {
                                haptics.tick()
                                onAdjustTarget(5)
                            },
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            modifier = Modifier.size(48.dp),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(Icons.Filled.Add, contentDescription = "Increase load")
                            }
                        }
                    }
                }
            }

            Surface(
                shape = MaterialTheme.shapes.large,
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    val eligibleSets = exercise.sets.filter { !it.isLogged && it.type == SetType.Working }
                    if (eligibleSets.isEmpty()) {
                        Text(
                            text = "No unlogged working sets remaining.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    } else {
                        eligibleSets.forEach { set ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text("Set ${set.number}", style = MaterialTheme.typography.titleSmall)
                                Text("${set.weightLbs}  →  $targetLoad", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }
            }

            Text(
                text = "Only unlogged working sets change. Reps and RIR targets stay; logged sets, warm-ups and amplifiers are untouched.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            Button(
                onClick = onApply,
                shape = RoundedCornerShape(50),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp)
                    .testTag("level_sets_apply_button"),
            ) {
                Text("Level sets", style = MaterialTheme.typography.labelLarge)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PinnedSetupSheet(
    exerciseName: String,
    setup: PinnedSetup,
    onSave: (String?, String?, String?, String?, String) -> Unit,
    onDismiss: () -> Unit,
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var rack by remember { mutableStateOf(setup.rack ?: "4") }
    var safeties by remember { mutableStateOf(setup.safeties ?: "9") }
    var note by remember { mutableStateOf(setup.note) }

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
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text("Pinned for $exerciseName", style = MaterialTheme.typography.headlineMedium)
                    Text("Setup and a note", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = onDismiss) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
            }

            OutlinedTextField(
                value = rack,
                onValueChange = { rack = it },
                label = { Text("Rack / Seat") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = safeties,
                onValueChange = { safeties = it },
                label = { Text("Safeties / Pin") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = note,
                onValueChange = { note = it },
                label = { Text("Note") },
                modifier = Modifier.fillMaxWidth(),
            )

            Text(
                text = "Pinned items show above the sets every time you start $exerciseName, at every gym.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            Button(
                onClick = {
                    onSave(
                        rack.ifBlank { null },
                        safeties.ifBlank { null },
                        setup.bench,
                        setup.pulley,
                        note,
                    )
                },
                shape = RoundedCornerShape(50),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp)
                    .testTag("pinned_setup_done_button"),
            ) {
                Text("Done", style = MaterialTheme.typography.labelLarge)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SetTypeMenuSheet(
    exerciseName: String,
    set: ExerciseSet,
    onSelectType: (SetType) -> Unit,
    onRemoveSet: (() -> Unit)? = null,
    onDismiss: () -> Unit,
) {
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
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text("Set ${set.number}", style = MaterialTheme.typography.headlineMedium)
                    Text("$exerciseName · change type", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = onDismiss) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                io.github.extracteddeath.pursuitiron.model.SetTypeGroup.entries.forEach { group ->
                    val items = SetType.entries.filter { it.group == group }
                    if (items.isNotEmpty()) {
                        Text(
                            text = group.label.uppercase(),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(top = 4.dp),
                        )
                        items.forEach { type ->
                            val selected = set.type == type
                            Surface(
                                onClick = { onSelectType(type) },
                                shape = MaterialTheme.shapes.large,
                                color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
                                border = BorderStroke(1.dp, if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier.fillMaxWidth().testTag("set_type_option_${type.name.lowercase()}"),
                            ) {
                                Row(
                                    modifier = Modifier.padding(12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                                ) {
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant,
                                        modifier = Modifier.size(36.dp),
                                    ) {
                                        Box(contentAlignment = Alignment.Center) {
                                            Text(
                                                text = type.code,
                                                style = MaterialTheme.typography.labelMedium,
                                                color = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
                                            )
                                        }
                                    }
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(type.title, style = MaterialTheme.typography.titleSmall)
                                        Text(type.description, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    if (selected) {
                                        Icon(Icons.Filled.Check, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                    }
                                }
                            }
                        }
                    }
                }

                Text(
                    text = "Changing a set's type immediately adapts its logging controls without losing entered weight or reps.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )

                if (set.isUserAdded && onRemoveSet != null) {
                    Spacer(modifier = Modifier.height(4.dp))
                    OutlinedButton(
                        onClick = onRemoveSet,
                        shape = RoundedCornerShape(50),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.55f)),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                            .testTag("set_type_remove_added_set_button"),
                    ) {
                        Icon(Icons.Filled.DeleteOutline, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Remove added set", style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun TodayLineupSheet(
    exercises: List<WorkoutExercise>,
    activeIndex: Int,
    onMoveExercise: (Int, Int) -> Unit,
    onReorderExercise: (Int, Int) -> Unit = { from, to -> onMoveExercise(from, to - from) },
    onSelectExercise: (Int) -> Unit,
    onAddExercise: () -> Unit = {},
    onSwapExercise: (WorkoutExercise) -> Unit = {},
    onApplyShortSession: (ShortSession.ShortSessionPlan) -> Unit = {},
    /** The engine planned this workout, so what fits in less time is its answer. */
    engineWorkout: Boolean = false,
    preview: iron.shared.SessionPreview? = null,
    onSelectScale: (io.github.extracteddeath.pursuitiron.model.EffortScale) -> Unit = {},
    onDismiss: () -> Unit,
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val density = LocalDensity.current
    val spacingPx = with(density) { 10.dp.toPx() }
    var draggingId by remember { mutableStateOf<String?>(null) }
    var dragOffsetY by remember { mutableFloatStateOf(0f) }
    var itemHeightPx by remember { mutableFloatStateOf(with(density) { 68.dp.toPx() }) }
    var selectedBudgetMinutes by remember { mutableStateOf<Int?>(null) }
    val shortPlan = remember(exercises, selectedBudgetMinutes, preview) {
        selectedBudgetMinutes?.let { min ->
            // Only the engine shortens a workout, from its own plan, as on the web.
            if (!engineWorkout) null
            else preview?.lengths?.find { it.minutes == min }?.let { io.github.extracteddeath.pursuitiron.engine.EngineTargets.shorter(exercises, preview, it) }
        }
    }
    val budgets = if (engineWorkout) preview?.lengths.orEmpty().map { it.minutes }.sorted() else emptyList()
    val latestExercises by rememberUpdatedState(exercises)
    val latestReorder by rememberUpdatedState(onReorderExercise)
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
                Column {
                    Text("Today's lineup", style = MaterialTheme.typography.headlineMedium)
                    Text(
                        text = "Drag the handle to reorder exercises",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Button(onClick = onDismiss, shape = RoundedCornerShape(50)) {
                    Text("Done")
                }
            }

            // Short on time: the engine's shorter versions for its own workout.
            if (budgets.isNotEmpty()) Surface(
                shape = MaterialTheme.shapes.large,
                color = MaterialTheme.colorScheme.surfaceContainerHigh.copy(alpha = 0.7f),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = "Short on time? Trim lineup",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold,
                    )
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        budgets.forEach { mins ->
                            FilterChip(
                                selected = selectedBudgetMinutes == mins,
                                onClick = {
                                    haptics.tick()
                                    selectedBudgetMinutes = if (selectedBudgetMinutes == mins) null else mins
                                },
                                label = { Text("${mins}m") },
                                modifier = Modifier.testTag("short_session_chip_$mins"),
                            )
                        }
                    }
                    if (shortPlan != null) {
                        val summary = when {
                            engineWorkout && shortPlan.exceedsBudgetWithProtectedOnly -> "This workout can't be done in ${shortPlan.maximumMinutes}m."
                            engineWorkout && shortPlan.omittedSets > 0 ->
                                "~${shortPlan.originalMinutes}m → ~${shortPlan.estimatedMinutes}m · keeps ${shortPlan.protectedCount} lift(s), leaves out ${shortPlan.omittedSets} set(s). Logged sets stay."
                            shortPlan.exceedsBudgetWithProtectedOnly ->
                                "Protected lifts alone need ~${shortPlan.estimatedMinutes}m (over ${shortPlan.maximumMinutes}m)."
                            shortPlan.omittedSets > 0 ->
                                "~${shortPlan.originalMinutes}m → ~${shortPlan.estimatedMinutes}m · keeps ${shortPlan.protectedCount} key lift(s), trims ${shortPlan.omittedSets} set(s)."
                            else ->
                                "Current lineup already fits inside ${shortPlan.maximumMinutes}m (~${shortPlan.originalMinutes}m)."
                        }
                        Text(
                            text = summary,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        if (shortPlan.omittedSets > 0) {
                            Button(
                                onClick = {
                                    haptics.confirm()
                                    onApplyShortSession(shortPlan)
                                },
                                shape = RoundedCornerShape(50),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("short_session_apply_button"),
                            ) {
                                Text("Trim to ~${shortPlan.estimatedMinutes}m (−${shortPlan.omittedSets} sets)")
                            }
                        }
                    }
                }
            }

            exercises.forEachIndexed { idx, ex ->
                val isCurrent = idx == activeIndex
                val isDragging = draggingId == ex.id
                Surface(
                    onClick = {
                        onSelectExercise(idx)
                        onDismiss()
                    },
                    shape = MaterialTheme.shapes.large,
                    color = when {
                        isDragging -> MaterialTheme.colorScheme.surfaceContainerHigh
                        isCurrent -> MaterialTheme.colorScheme.primaryContainer
                        else -> MaterialTheme.colorScheme.surface
                    },
                    shadowElevation = if (isDragging) 8.dp else 0.dp,
                    border = BorderStroke(
                        width = if (isDragging) 1.5.dp else 1.dp,
                        color = if (isDragging) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .zIndex(if (isDragging) 1f else 0f)
                        .graphicsLayer {
                            if (isDragging) {
                                translationY = dragOffsetY
                                scaleX = 1.02f
                                scaleY = 1.02f
                            }
                        }
                        .onSizeChanged { size ->
                            if (size.height > 0) itemHeightPx = size.height.toFloat()
                        }
                        .testTag("lineup_item_${ex.id}"),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(start = 6.dp, end = 10.dp, top = 8.dp, bottom = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Box(
                            contentAlignment = Alignment.Center,
                            modifier = Modifier
                                .size(48.dp)
                                .pointerInput(ex.id) {
                                    detectDragGestures(
                                        onDragStart = {
                                            haptics.tick()
                                            draggingId = ex.id
                                            dragOffsetY = 0f
                                        },
                                        onDragEnd = {
                                            draggingId = null
                                            dragOffsetY = 0f
                                        },
                                        onDragCancel = {
                                            draggingId = null
                                            dragOffsetY = 0f
                                        },
                                        onDrag = { change, dragAmount ->
                                            change.consume()
                                            dragOffsetY += dragAmount.y
                                            val rowSpan = (itemHeightPx + spacingPx).coerceAtLeast(1f)
                                            val currentIdx = latestExercises.indexOfFirst { it.id == ex.id }
                                            if (currentIdx >= 0) {
                                                if (dragOffsetY > rowSpan * 0.55f && currentIdx < latestExercises.lastIndex) {
                                                    latestReorder(currentIdx, currentIdx + 1)
                                                    dragOffsetY -= rowSpan
                                                    haptics.tick()
                                                } else if (dragOffsetY < -rowSpan * 0.55f && currentIdx > 0) {
                                                    latestReorder(currentIdx, currentIdx - 1)
                                                    dragOffsetY += rowSpan
                                                    haptics.tick()
                                                }
                                            }
                                        },
                                    )
                                }
                                .testTag("lineup_drag_handle_${ex.id}"),
                        ) {
                            Icon(
                                imageVector = Icons.Filled.DragHandle,
                                contentDescription = "Drag to reorder ${ex.name}",
                                tint = if (isDragging) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(22.dp),
                            )
                        }
                        Text(
                            "${idx + 1}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            fontWeight = FontWeight.Medium,
                        )
                        Column(modifier = Modifier.weight(1f)) {
                            Text(ex.name, style = MaterialTheme.typography.titleSmall)
                            Text(
                                text = "${ex.sets.count { it.isLogged }}/${ex.sets.size} sets · ${if (isCurrent) "current" else "up next"}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        IconButton(
                            onClick = { onSwapExercise(ex) },
                            modifier = Modifier.testTag("lineup_swap_${ex.id}"),
                        ) {
                            Icon(Icons.Filled.SwapHoriz, contentDescription = "Swap ${ex.name}", tint = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
            }

            OutlinedButton(
                onClick = onAddExercise,
                shape = RoundedCornerShape(50),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp)
                    .testTag("lineup_add_exercise_button"),
            ) {
                Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(modifier = Modifier.width(6.dp))
                Text("Add exercise to today")
            }

            Text("Effort scale", style = MaterialTheme.typography.titleSmall)
            EffortScaleBar("lineup_effort", onSelectScale)

            Surface(
                shape = MaterialTheme.shapes.large,
                color = extended.amberContainer,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = "Tip: Tap Swap on any lift to pick a same-pattern alternative with bench angle or cable attachment filters.",
                    style = MaterialTheme.typography.bodySmall,
                    color = extended.onAmberContainer,
                    modifier = Modifier.padding(14.dp),
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun SomethingHurtSheet(
    exerciseName: String,
    selectedPart: String,
    selectedSeverity: String,
    selectedAction: String,
    lighterLbs: Int?,
    onSelect: (String?, String?, String?) -> Unit,
    onLighter: (Int?) -> Unit,
    onSubmit: () -> Unit,
    onDismiss: () -> Unit,
) {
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
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text("Something hurt?", style = MaterialTheme.typography.headlineMedium)
                    Text(exerciseName, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = onDismiss) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
            }

            Text("WHERE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                io.github.extracteddeath.pursuitiron.viewmodel.INJURY_REGIONS.keys.forEach { part ->
                    FilterChip(
                        selected = selectedPart == part,
                        onClick = { onSelect(part, null, null) },
                        label = { Text(part) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = MaterialTheme.colorScheme.primary,
                            selectedLabelColor = MaterialTheme.colorScheme.onPrimary,
                        ),
                    )
                }
            }

            Text("HOW BAD", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            val severities = listOf("Mild", "Moderate", "Sharp")
            SegmentedPillBar(
                options = severities,
                selectedIndex = severities.indexOf(selectedSeverity).coerceAtLeast(0),
                onSelect = { onSelect(null, severities[it], null) },
                testTagPrefix = "hurt_severity",
            )

            Text("FOR THE REST OF THIS LIFT", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            // The web's choices; the engine makes each change (shared host protectLift).
            val actions = listOf(
                "Keep going" to "Logged only. This lift stays as planned.",
                "Fewer sets" to "Keeps about half of what's left; the rest are skipped, not failed.",
                "Lighter today" to "Logged, then the rest of this lift at the weight you enter.",
                "Swap for today" to "Logged, then pick a ranked alternative.",
                "Stop this lift" to "The remaining sets are skipped, not failed.",
            )
            actions.forEach { (title, sub) ->
                val active = selectedAction == title
                Surface(
                    onClick = { onSelect(null, null, title) },
                    shape = MaterialTheme.shapes.large,
                    color = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Text(title, style = MaterialTheme.typography.titleSmall, color = if (active) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface)
                        Text(sub, style = MaterialTheme.typography.bodySmall, color = if (active) MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.85f) else MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }

            if (selectedAction == "Lighter today") {
                OutlinedTextField(
                    value = lighterLbs?.toString().orEmpty(),
                    onValueChange = { v -> onLighter(v.filter(Char::isDigit).take(4).toIntOrNull()) },
                    label = { Text("Weight for the rest (lb)") },
                    supportingText = { Text("Below your last set of this lift") },
                    singleLine = true,
                    keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Number),
                    modifier = Modifier.fillMaxWidth().testTag("hurt_lighter_input"),
                )
            }

            Button(
                onClick = onSubmit,
                shape = RoundedCornerShape(50),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp)
                    .testTag("hurt_submit_button"),
            ) {
                Text("Log it", style = MaterialTheme.typography.labelLarge)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FinishEarlySheet(
    workoutTitle: String,
    elapsedSeconds: Int,
    loggedSets: Int,
    totalSets: Int,
    volumeLbs: Int,
    prCount: Int,
    onKeepGoing: () -> Unit,
    onSaveWorkout: () -> Unit,
) {
    val extended = LocalPursuitColors.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val unlogged = (totalSets - loggedSets).coerceAtLeast(0)
    val mins = elapsedSeconds / 60
    val secs = elapsedSeconds % 60

    ModalBottomSheet(
        onDismissRequest = onKeepGoing,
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
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text(if (unlogged > 0) "Finish early?" else "Finish workout?", style = MaterialTheme.typography.headlineMedium)
                    Text("$workoutTitle · %02d:%02d".format(mins, secs), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = onKeepGoing) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                FinishStatTile("$loggedSets/$totalSets", "working sets", Modifier.weight(1f))
                FinishStatTile("%.1fk".format(volumeLbs / 1000f), "lb moved", Modifier.weight(1f))
                FinishStatTile("$prCount", if (prCount == 1) "PR" else "PRs", Modifier.weight(1f))
            }

            if (unlogged > 0) {
                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = extended.amberContainer,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "$unlogged sets not logged will be saved as skipped. Progression, volume and streaks ignore them.",
                        style = MaterialTheme.typography.bodySmall,
                        color = extended.onAmberContainer,
                        modifier = Modifier.padding(14.dp),
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedButton(
                    onClick = onKeepGoing,
                    shape = RoundedCornerShape(50),
                    modifier = Modifier
                        .weight(1f)
                        .height(50.dp),
                ) {
                    Text("Keep going")
                }
                Button(
                    onClick = onSaveWorkout,
                    shape = RoundedCornerShape(50),
                    modifier = Modifier
                        .weight(1.4f)
                        .height(50.dp)
                        .testTag("finish_early_save_button"),
                ) {
                    Text("Save workout")
                }
            }
        }
    }
}

@Composable
private fun FinishStatTile(value: String, label: String, modifier: Modifier) {
    Surface(
        modifier = modifier,
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.primaryContainer,
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Text(value, style = MonoStatMedium, color = MaterialTheme.colorScheme.onPrimaryContainer)
            Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun AddSetBlockSheet(
    exercise: WorkoutExercise,
    gym: GymProfile? = null,
    onAddSet: (SetType, Int) -> Unit,
    onDismiss: () -> Unit,
) {
    val haptics = rememberPursuitHaptics()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var selectedDropCount by remember { mutableIntStateOf(2) }
    var dropExpanded by remember { mutableStateOf(false) }

    val baseWeight = (exercise.sets.lastOrNull { it.type != SetType.WarmUp } ?: exercise.sets.lastOrNull())?.weightLbs
        ?: if (exercise.usesBarbell) exercise.barWeightLbs else 25

    val dropPreviewLoads = remember(baseWeight, selectedDropCount, exercise, gym) {
        val inventory = gym?.let { RewriteEngineRules.buildLoadInventory(exercise, it) }
            ?: (5..600 step 5).toList()
        RewriteEngineRules.buildDropSetLoads(baseWeight, selectedDropCount, inventory)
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
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text("Add set or block", style = MaterialTheme.typography.headlineMedium)
                    Text(
                        text = "${exercise.name} · base ${baseWeight} lb",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                IconButton(onClick = onDismiss) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                SetTypeGroup.entries.forEach { group ->
                    val items = SetType.entries.filter { it.group == group }
                    if (items.isNotEmpty()) {
                        Text(
                            text = group.label.uppercase(),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(top = 4.dp),
                        )
                        items.forEach { type ->
                            val isDrop = type == SetType.DropSet
                            val subtitle = when (type) {
                                SetType.MyoReps -> "Starts with 3 mini-sets (3–5 reps). Drops off below 3 reps or expands up to 5."
                                SetType.DropSet -> "Auto-scaled drops (80% / 60%...) rounded to your gym's weights. Tap to choose 2–4 drops."
                                SetType.LengthenedPartials ->
                                    if (RewriteEngineRules.isEligibleForLengthenedPartials(exercise.name)) {
                                        "Recommended for ${exercise.name} · 4–6 stretched partials · 0s rest."
                                    } else {
                                        type.description
                                    }
                                SetType.Working -> "Adds 1 straight working set matching your latest load."
                                SetType.WarmUp -> "Adds 1 light warm-up set at ~60% load."
                                else -> type.description
                            }

                            Surface(
                                onClick = {
                                    haptics.tick()
                                    if (isDrop) {
                                        dropExpanded = !dropExpanded
                                    } else {
                                        onAddSet(type, 1)
                                    }
                                },
                                shape = MaterialTheme.shapes.large,
                                color = if (isDrop && dropExpanded) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.5f) else MaterialTheme.colorScheme.surface,
                                border = BorderStroke(
                                    1.dp,
                                    if (isDrop && dropExpanded) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                                ),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("add_set_option_${type.name.lowercase()}"),
                            ) {
                                Column(
                                    modifier = Modifier.padding(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                                    ) {
                                        Surface(
                                            shape = RoundedCornerShape(10.dp),
                                            color = MaterialTheme.colorScheme.surfaceVariant,
                                            modifier = Modifier.size(36.dp),
                                        ) {
                                            Box(contentAlignment = Alignment.Center) {
                                                Text(
                                                    text = type.code,
                                                    style = MaterialTheme.typography.labelMedium,
                                                    color = MaterialTheme.colorScheme.onSurface,
                                                )
                                            }
                                        }
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(type.title, style = MaterialTheme.typography.titleSmall)
                                            Text(
                                                text = subtitle,
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
                                        }
                                        if (!isDrop) {
                                            Icon(
                                                Icons.Filled.Add,
                                                contentDescription = "Add ${type.title}",
                                                tint = MaterialTheme.colorScheme.primary,
                                            )
                                        }
                                    }

                                    if (isDrop && dropExpanded) {
                                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                            Text(
                                                text = "How many scaled drops?",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
                                            FlowRow(
                                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                                verticalArrangement = Arrangement.spacedBy(6.dp),
                                            ) {
                                                listOf(2, 3, 4).forEach { count ->
                                                    val selected = selectedDropCount == count
                                                    FilterChip(
                                                        selected = selected,
                                                        onClick = { haptics.tick(); selectedDropCount = count },
                                                        label = { Text("$count drops") },
                                                        modifier = Modifier.testTag("add_drop_count_$count"),
                                                    )
                                                }
                                            }
                                            Text(
                                                text = "$baseWeight lb → ${dropPreviewLoads.joinToString(" → ") { "$it lb" }}",
                                                style = MonoStatMedium,
                                                color = MaterialTheme.colorScheme.primary,
                                            )
                                            Button(
                                                onClick = {
                                                    haptics.confirm()
                                                    onAddSet(SetType.DropSet, selectedDropCount)
                                                },
                                                shape = RoundedCornerShape(50),
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .height(48.dp)
                                                    .testTag("add_drop_set_confirm_button"),
                                            ) {
                                                Text("Add drop set ($selectedDropCount drops)", style = MaterialTheme.typography.labelLarge)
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
}


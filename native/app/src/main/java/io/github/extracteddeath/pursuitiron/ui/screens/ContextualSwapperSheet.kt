// Pursuit Iron — ui/screens/ContextualSwapperSheet.kt
//
// Exercise swap sheet with search and in-gym, bench angle, attachment and
// equipment filters. Respects banned exercises.

package io.github.extracteddeath.pursuitiron.ui.screens

import io.github.extracteddeath.pursuitiron.ui.LocalEffortScale
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.ui.theme.GlassSheet
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitViewModel
import iron.shared.CatalogLift
import iron.shared.CustomLift
import iron.shared.SwapOption
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SearchOff
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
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
import io.github.extracteddeath.pursuitiron.model.BenchAngle
import io.github.extracteddeath.pursuitiron.model.CableAttachment
import io.github.extracteddeath.pursuitiron.model.CatalogExercise
import io.github.extracteddeath.pursuitiron.model.ContextualSwapEngine
import io.github.extracteddeath.pursuitiron.model.EquipmentType
import io.github.extracteddeath.pursuitiron.model.ExerciseCatalog
import io.github.extracteddeath.pursuitiron.model.GymProfile
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.SegmentedPillBar
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import io.github.extracteddeath.pursuitiron.viewmodel.SwapperMode
import io.github.extracteddeath.pursuitiron.viewmodel.SwapperSheetState

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun ContextualSwapperSheet(
    state: SwapperSheetState,
    activeGym: GymProfile,
    onQueryChange: (String) -> Unit,
    onToggleOnlyInGym: () -> Unit,
    onToggleBenchAngle: (BenchAngle) -> Unit,
    onToggleAttachment: (CableAttachment) -> Unit,
    onToggleEquipment: (EquipmentType) -> Unit,
    onSelectExercise: (CatalogExercise, Boolean) -> Unit,
    onDismiss: () -> Unit,
    bannedIds: Set<String> = emptySet(),
    /** What the engine takes for a lift it planned; null for any other lift. */
    engineChoices: PursuitViewModel.EngineSwapChoices? = null,
    /** The second value: change the program too, not only this workout. */
    onSelectEngineOption: (SwapOption, Boolean) -> Unit = { _, _ -> },
    /** The lifter's own lifts, when adding to a workout the engine planned. */
    customLifts: PursuitViewModel.CustomLifts? = null,
    onAddCustom: (CustomLift, CatalogLift) -> Unit = { _, _ -> },
    onCreateCustom: (String, CatalogLift) -> Unit = { _, _ -> },
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val haptics = rememberPursuitHaptics()
    var permanentSwap by remember(state.mode) { mutableStateOf(false) }

    val source = remember(state.sourceExerciseId, state.sourceExerciseName) {
        ExerciseCatalog.findByIdOrName(state.sourceExerciseId, state.sourceExerciseName)
    }

    val grouped = remember(
        source,
        state.query,
        activeGym,
        state.onlyInGym,
        state.selectedBenchAngles,
        state.selectedAttachments,
        state.selectedEquipment,
        bannedIds,
    ) {
        ContextualSwapEngine.rankSwapOptions(
            source = source,
            query = state.query,
            activeGym = activeGym,
            onlyInGym = state.onlyInGym,
            selectedBenchAngles = state.selectedBenchAngles,
            selectedAttachments = state.selectedAttachments,
            selectedEquipment = state.selectedEquipment,
            bannedIds = bannedIds,
        )
    }

    val isAdding = state.mode == SwapperMode.AddToLogger
    val title = when (state.mode) {
        SwapperMode.SwapInLogger -> "Swap lift"
        SwapperMode.AddToLogger -> "Add to workout"
        SwapperMode.SwapInPreview -> "Swap lift"
    }
    val subtitle = when {
        state.mode == SwapperMode.SwapInPreview -> "Replacing ${state.sourceExerciseName}"
        source != null -> "Replacing ${source.name} · ${source.pattern.label}"
        else -> "${ExerciseCatalog.all.size} exercises · ${ExerciseCatalog.availableCountInGym(activeGym)} in ${activeGym.name}"
    }

    GlassSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.88f)
                .padding(horizontal = 20.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(title, style = MaterialTheme.typography.headlineMedium, modifier = Modifier.asHeading())
                    Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = onDismiss, modifier = Modifier.testTag("swapper_close_button")) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
            }

            if (state.mode == SwapperMode.AddToLogger && customLifts != null) CustomLiftSection(customLifts, onAddCustom, onCreateCustom)
            if (engineChoices != null) {
                // The engine planned this lift, so only what it takes can stand in, as on the web.
                val inPreview = state.mode == SwapperMode.SwapInPreview
                if (inPreview) {
                    SwapScope(permanentSwap) { permanentSwap = it }
                    val lastWeek = permanentSwap && engineChoices.options != null && !engineChoices.program
                    Text(
                        when {
                            !permanentSwap -> "For this workout only, with the same sets. Your program stays as it is."
                            engineChoices.mainLift -> "For this workout and the same day in the rest of your program. Your other lifts stay the same."
                            lastWeek -> "This is the last week of the block with this lift, so there are no later weeks to change."
                            else -> "For this workout and the same day in the rest of this block, with the same sets."
                        },
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (lastWeek) return@Column
                }
                EngineOptions(engineChoices.options, Modifier.weight(1f)) { haptics.confirm(); onSelectEngineOption(it, inPreview && permanentSwap) }
                return@Column
            }
            if (state.mode == SwapperMode.SwapInLogger && !state.todayOnly) {
                SwapScope(permanentSwap) { permanentSwap = it }
            }

            OutlinedTextField(
                value = state.query,
                onValueChange = onQueryChange,
                placeholder = { Text("Search name, muscle, angle, attachment...") },
                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                trailingIcon = {
                    if (state.query.isNotEmpty()) {
                        IconButton(onClick = { onQueryChange("") }) {
                            Icon(Icons.Filled.Close, contentDescription = "Clear search")
                        }
                    }
                },
                singleLine = true,
                shape = RoundedCornerShape(50),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedContainerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                    unfocusedContainerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                    focusedBorderColor = MaterialTheme.colorScheme.primary,
                    unfocusedBorderColor = MaterialTheme.colorScheme.outlineVariant,
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("swapper_search_input"),
            )

            // Always-on + contextual filters (bench angle appears for bench lifts; attachments for cable lifts)
            LazyRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                contentPadding = PaddingValues(vertical = 2.dp),
            ) {
                item {
                    FilterChip(
                        selected = state.onlyInGym,
                        onClick = {
                            haptics.tick()
                            onToggleOnlyInGym()
                        },
                        leadingIcon = if (state.onlyInGym) {
                            { Icon(Icons.Filled.Check, contentDescription = null, modifier = Modifier.size(16.dp)) }
                        } else null,
                        label = { Text("In ${activeGym.name}") },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = MaterialTheme.colorScheme.primary,
                            selectedLabelColor = MaterialTheme.colorScheme.onPrimary,
                            selectedLeadingIconColor = MaterialTheme.colorScheme.onPrimary,
                        ),
                        modifier = Modifier.testTag("swapper_filter_in_gym"),
                    )
                }

                // Contextual Bench Angle chips
                items(grouped.contextualBenchAngles, key = { "angle_${it.name}" }) { angle ->
                    val selected = angle in state.selectedBenchAngles
                    FilterChip(
                        selected = selected,
                        onClick = {
                            haptics.tick()
                            onToggleBenchAngle(angle)
                        },
                        label = { Text(angle.label) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = MaterialTheme.colorScheme.primaryContainer,
                            selectedLabelColor = MaterialTheme.colorScheme.onPrimaryContainer,
                        ),
                        modifier = Modifier.testTag("swapper_angle_${angle.name.lowercase()}"),
                    )
                }

                // Contextual Cable Attachment chips
                items(grouped.contextualAttachments, key = { "att_${it.name}" }) { att ->
                    val selected = att in state.selectedAttachments
                    FilterChip(
                        selected = selected,
                        onClick = {
                            haptics.tick()
                            onToggleAttachment(att)
                        },
                        label = { Text(att.label) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = MaterialTheme.colorScheme.secondaryContainer,
                            selectedLabelColor = MaterialTheme.colorScheme.onSecondaryContainer,
                        ),
                        modifier = Modifier.testTag("swapper_attachment_${att.name.lowercase()}"),
                    )
                }

                // Equipment filter chips
                items(EquipmentType.entries, key = { "eq_${it.name}" }) { eq ->
                    val selected = eq in state.selectedEquipment
                    FilterChip(
                        selected = selected,
                        onClick = {
                            haptics.tick()
                            onToggleEquipment(eq)
                        },
                        label = { Text(eq.label) },
                        modifier = Modifier.testTag("swapper_equip_${eq.name.lowercase()}"),
                    )
                }
            }

            if (grouped.totalCount == 0) {
                Surface(
                    shape = MaterialTheme.shapes.extraLarge,
                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                ) {
                    Column(
                        modifier = Modifier.padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(Icons.Filled.SearchOff, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("No matching exercises", style = MaterialTheme.typography.titleMedium)
                        Text(
                            text = "Try removing a bench angle, attachment, or gym filter.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        OutlinedButton(
                            onClick = { onQueryChange("") },
                            shape = RoundedCornerShape(50),
                        ) {
                            Text("Clear search")
                        }
                    }
                }
            } else {
                LazyColumn(
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(bottom = 28.dp, top = 4.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    if (grouped.samePattern.isNotEmpty()) {
                        item {
                            SwapSectionLabel(
                                title = "SAME PATTERN · ${grouped.samePattern.size}",
                                subtitle = "Closest biomechanical match first",
                                emphasized = true,
                            )
                        }
                        items(grouped.samePattern, key = { "sp_${it.id}" }) { ex ->
                            SwapExerciseRow(
                                exercise = ex,
                                activeGym = activeGym,
                                isSamePattern = true,
                                isAdding = isAdding,
                                onClick = {
                                    haptics.confirm()
                                    onSelectExercise(ex, permanentSwap)
                                },
                            )
                        }
                    }

                    if (grouped.samePrimaryMuscle.isNotEmpty()) {
                        item {
                            SwapSectionLabel(
                                title = "SAME PRIMARY MUSCLE · ${grouped.samePrimaryMuscle.size}",
                                subtitle = "Different movement pattern, shared target muscle",
                                emphasized = false,
                            )
                        }
                        items(grouped.samePrimaryMuscle, key = { "sm_${it.id}" }) { ex ->
                            SwapExerciseRow(
                                exercise = ex,
                                activeGym = activeGym,
                                isSamePattern = false,
                                isAdding = isAdding,
                                onClick = {
                                    haptics.confirm()
                                    onSelectExercise(ex, permanentSwap)
                                },
                            )
                        }
                    }

                    if (grouped.otherAlternatives.isNotEmpty()) {
                        item {
                            SwapSectionLabel(
                                title = if (source != null) "OTHER ALTERNATIVES · ${grouped.otherAlternatives.size}" else "ALL EXERCISES · ${grouped.otherAlternatives.size}",
                                subtitle = if (source != null) "Browse the full catalog" else "Tap any exercise to add",
                                emphasized = false,
                            )
                        }
                        items(grouped.otherAlternatives, key = { "ot_${it.id}" }) { ex ->
                            SwapExerciseRow(
                                exercise = ex,
                                activeGym = activeGym,
                                isSamePattern = false,
                                isAdding = isAdding,
                                onClick = {
                                    haptics.confirm()
                                    onSelectExercise(ex, permanentSwap)
                                },
                            )
                        }
                    }
                }
            }
        }
    }
}

/** Lifts the program counts in place of this one. */
// Haiden, Dec 29: "There's also the option to update today only or update the program".
@Composable
private fun SwapScope(program: Boolean, onChange: (Boolean) -> Unit) = SegmentedPillBar(
    options = listOf("Today only", "Also update program"),
    selectedIndex = if (program) 1 else 0,
    onSelect = { onChange(it == 1) },
    testTagPrefix = "swapper_scope",
)

@Composable
private fun EngineOptions(options: List<SwapOption>?, modifier: Modifier, onPick: (SwapOption) -> Unit) {
    if (options.isNullOrEmpty()) {
        Text(
            if (options == null) "Finding lifts your program can use here…" else "Your program has no other lift for this slot with this gym's equipment.",
            style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(vertical = 8.dp),
        )
        return
    }
    LazyColumn(modifier = modifier, verticalArrangement = Arrangement.spacedBy(6.dp), contentPadding = PaddingValues(bottom = 12.dp)) {
        item { SwapSectionLabel(title = "COUNTS TOWARD YOUR PROGRAM · ${options.count { !it.back }}", subtitle = "Same muscles, sets and reps. Best match first", emphasized = true) }
        items(options, key = { "en_${it.back}_${it.exerciseId}" }) { option ->
            Surface(
                onClick = { onPick(option) }, shape = MaterialTheme.shapes.large, color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.22f),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.5f)), modifier = Modifier.fillMaxWidth().testTag(if (option.back) "swapper_back" else "swapper_engine_${option.exerciseId}"),
            ) {
                Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp)) {
                    Text(option.name, style = MaterialTheme.typography.titleSmall)
                    Text(
                        if (option.back) "Puts its sets back" else if (option.planned) "Your program's lift" else listOfNotNull(option.muscle ?: option.equipment.joinToString(" · ") { it.replace('_', ' ') }.ifEmpty { null }, option.last?.text?.let { "last $it" } ?: "new to you").joinToString(" · "),
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

@Composable
private fun SwapSectionLabel(title: String, subtitle: String, emphasized: Boolean) {
    Column(modifier = Modifier.padding(top = 6.dp, bottom = 2.dp)) {
        Text(
            text = title,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.Bold,
            color = if (emphasized) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(
            text = subtitle,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SwapExerciseRow(
    exercise: CatalogExercise,
    activeGym: GymProfile,
    isSamePattern: Boolean,
    isAdding: Boolean,
    onClick: () -> Unit,
) {
    val extended = LocalPursuitColors.current
    val inGym = remember(exercise.id, activeGym) { ExerciseCatalog.isAvailableInGym(exercise, activeGym) }

    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.extraLarge,
        color = if (isSamePattern) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.22f) else MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(
            width = if (isSamePattern) 1.5.dp else 1.dp,
            color = if (isSamePattern) MaterialTheme.colorScheme.primary.copy(alpha = 0.5f) else MaterialTheme.colorScheme.outlineVariant,
        ),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("swapper_option_${exercise.id}"),
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Text(exercise.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Text(
                    text = "${LocalEffortScale.current.text(exercise.defaultPrescription)} · ${exercise.pattern.label}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    ExpressiveChipBadge(
                        text = exercise.gearWord,
                        containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                        contentColor = MaterialTheme.colorScheme.onSurface,
                    )
                    if (exercise.benchAngle != BenchAngle.None) {
                        ExpressiveChipBadge(
                            text = exercise.benchAngle.label,
                            containerColor = MaterialTheme.colorScheme.primaryContainer,
                            contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                        )
                    }
                    if (exercise.attachment != CableAttachment.None) {
                        ExpressiveChipBadge(
                            text = exercise.attachment.label,
                            containerColor = MaterialTheme.colorScheme.secondaryContainer,
                            contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                        )
                    }
                    ExpressiveChipBadge(
                        text = if (inGym) "In gym" else "Needs eq",
                        containerColor = if (inGym) extended.successContainer else extended.amberContainer,
                        contentColor = if (inGym) extended.onSuccessContainer else extended.onAmberContainer,
                    )
                }
            }
            Surface(
                shape = RoundedCornerShape(50),
                color = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(36.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = if (isAdding) Icons.Filled.Add else Icons.Filled.SwapHoriz,
                        contentDescription = if (isAdding) "Add" else "Swap",
                        tint = MaterialTheme.colorScheme.onPrimary,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }
        }
    }
}

/** The lifter's own lifts, and a form for a new one based on a lift this gym can do. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun CustomLiftSection(custom: PursuitViewModel.CustomLifts, onAdd: (CustomLift, CatalogLift) -> Unit, onCreate: (String, CatalogLift) -> Unit) {
    var making by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    var search by remember { mutableStateOf("") }
    var base by remember { mutableStateOf<CatalogLift?>(null) }
    if (!making) {
        androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            custom.lifts.forEach { lift ->
                val like = custom.bases.find { it.id == lift.baseExerciseId }
                if (like != null) androidx.compose.material3.AssistChip(onClick = { onAdd(lift, like) }, label = { Text(lift.name) })
            }
            androidx.compose.material3.AssistChip(onClick = { making = true }, label = { Text("New custom lift") }, modifier = Modifier.testTag("custom_lift_new"))
        }
        return
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("New custom lift", style = MaterialTheme.typography.titleMedium)
        Text("Your own name for a lift. It moves and loads like the lift it's based on and keeps its own history.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        OutlinedTextField(value = name, onValueChange = { name = it.take(60) }, label = { Text("Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = base?.name ?: search, onValueChange = { base = null; search = it }, label = { Text("Based on") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        if (base == null && search.isNotBlank()) androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val words = search.trim().lowercase().split(' ')
            custom.bases.filter { b -> words.all { it in b.name.lowercase() } }.take(6).forEach { b -> androidx.compose.material3.AssistChip(onClick = { base = b }, label = { Text(b.name) }) }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { making = false }) { Text("Cancel") }
            androidx.compose.material3.Button(onClick = { base?.let { onCreate(name, it) } }, enabled = name.isNotBlank() && base != null) { Text("Create and add") }
        }
    }
}

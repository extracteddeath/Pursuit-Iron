// Pursuit Iron — ui/screens/ExercisesScreen.kt
//
// Exercises tab: catalog search, category and filter chips, favourites, and the
// lift detail view with its tabs.

package io.github.extracteddeath.pursuitiron.ui.screens

import io.github.extracteddeath.pursuitiron.ui.LocalEffortScale
import io.github.extracteddeath.pursuitiron.model.CompletedWorkout

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SearchOff
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.material3.Button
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
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Button
import io.github.extracteddeath.pursuitiron.model.BenchAngle
import io.github.extracteddeath.pursuitiron.model.CableAttachment
import io.github.extracteddeath.pursuitiron.model.ExerciseCatalog
import io.github.extracteddeath.pursuitiron.model.ExerciseCategory
import io.github.extracteddeath.pursuitiron.model.GymProfile
import io.github.extracteddeath.pursuitiron.model.LiftAnalyticsEngine
import io.github.extracteddeath.pursuitiron.model.LiftRecordProfile
import iron.shared.StrengthView
import io.github.extracteddeath.pursuitiron.model.SetType
import io.github.extracteddeath.pursuitiron.model.RirDrift
import io.github.extracteddeath.pursuitiron.model.TrainingPreferences
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import io.github.extracteddeath.pursuitiron.model.formatPrescription
import io.github.extracteddeath.pursuitiron.model.formatRestDuration
import io.github.extracteddeath.pursuitiron.model.formatRirRange
import io.github.extracteddeath.pursuitiron.model.formatLoadDisplay
import io.github.extracteddeath.pursuitiron.model.formatWeightDisplay
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveBadgeShape
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.MorphingShapeBadge
import io.github.extracteddeath.pursuitiron.ui.components.SegmentedPillBar
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatMedium
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatSmall
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState

@Composable
fun ExercisesScreen(
    uiState: PursuitUiState,
    strength: StrengthView?,
    warmups: WarmupLookup,
    liftInfo: LiftInfoLookup,
    extras: LiftExtrasHost? = null,
    onSearchChanged: (String) -> Unit,
    onClearSearch: () -> Unit,
    onSelectCategory: (ExerciseCategory) -> Unit,
    onSelectBenchFilter: (BenchAngle?) -> Unit,
    onSelectAttachmentFilter: (CableAttachment?) -> Unit,
    onToggleOnlyInGym: () -> Unit,
    onToggleFavorite: (String) -> Unit,
    onSelectExercise: (String, Boolean) -> Unit,
    onSelectDetailTab: (Int) -> Unit,
    onSwapLift: (WorkoutExercise) -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val exercises = uiState.filteredLibraryExercises
    val detailExercise = uiState.inspectedExercise ?: exercises.firstOrNull()

    BoxWithConstraints(modifier = modifier.fillMaxSize()) {
        val isWide = maxWidth >= 680.dp

        if (isWide) {
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 20.dp, vertical = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(18.dp),
            ) {
                Column(
                    modifier = Modifier
                        .weight(0.45f)
                        .fillMaxHeight(),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    ExercisesHeaderAndFilter(
                        query = uiState.exerciseSearchQuery,
                        category = uiState.exerciseCategory,
                        benchFilter = uiState.exerciseBenchFilter,
                        attachmentFilter = uiState.exerciseAttachmentFilter,
                        onlyInGym = uiState.exerciseOnlyInGym,
                        availableInGymCount = uiState.availableExercisesInGymCount,
                        totalCatalogCount = ExerciseCatalog.all.size,
                        activeGymName = uiState.activeGym.name,
                        onSearchChanged = onSearchChanged,
                        onSelectCategory = onSelectCategory,
                        onSelectBenchFilter = onSelectBenchFilter,
                        onSelectAttachmentFilter = onSelectAttachmentFilter,
                        onToggleOnlyInGym = onToggleOnlyInGym,
                    )
                    LazyColumn(
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                        contentPadding = PaddingValues(bottom = 104.dp),
                    ) {
                        if (exercises.isEmpty()) {
                            item {
                                ExercisesEmptyState(
                                    query = uiState.exerciseSearchQuery,
                                    category = uiState.exerciseCategory,
                                    onClear = onClearSearch,
                                )
                            }
                        } else {
                            items(exercises.size, key = { exercises[it].id }) { idx ->
                                val ex = exercises[idx]
                                ExerciseLibraryRow(
                                    exercise = ex,
                                    selected = detailExercise?.id == ex.id,
                                    bestE1rmLbs = uiState.recordFor(ex)?.bestE1rmLbs ?: 0,
                                    index = idx,
                                    count = exercises.size,
                                    onToggleFavorite = { onToggleFavorite(ex.id) },
                                    onClick = { onSelectExercise(ex.id, true) },
                                )
                            }
                        }
                    }
                }

                if (detailExercise != null) {
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier
                            .weight(0.55f)
                            .fillMaxHeight(),
                    ) {
                        LazyColumn(
                            contentPadding = PaddingValues(20.dp),
                            verticalArrangement = Arrangement.spacedBy(14.dp),
                        ) {
                            item {
                                val profile = uiState.recordFor(detailExercise)
                                ExerciseDetailContent(
                                    exercise = detailExercise,
                                    recordProfile = profile,
                                    selectedTab = uiState.exerciseSheetTab,
                                    onSelectTab = onSelectDetailTab,
                                    onToggleFavorite = { onToggleFavorite(detailExercise.id) },
                                    strength = strength,
                                    warmups = warmups,
                                    liftInfo = liftInfo,
                                    trainingPrefs = uiState.trainingPrefs,
                                    activeGym = uiState.activeGym,
                                    history = uiState.workoutHistory,
                                    extras = extras,
                                    onSwapLift = { onSwapLift(detailExercise) },
                                )
                            }
                        }
                    }
                }
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 112.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                item {
                    ExercisesHeaderAndFilter(
                        query = uiState.exerciseSearchQuery,
                        category = uiState.exerciseCategory,
                        benchFilter = uiState.exerciseBenchFilter,
                        attachmentFilter = uiState.exerciseAttachmentFilter,
                        onlyInGym = uiState.exerciseOnlyInGym,
                        availableInGymCount = uiState.availableExercisesInGymCount,
                        totalCatalogCount = ExerciseCatalog.all.size,
                        activeGymName = uiState.activeGym.name,
                        onSearchChanged = onSearchChanged,
                        onSelectCategory = onSelectCategory,
                        onSelectBenchFilter = onSelectBenchFilter,
                        onSelectAttachmentFilter = onSelectAttachmentFilter,
                        onToggleOnlyInGym = onToggleOnlyInGym,
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                }

                if (exercises.isEmpty()) {
                    item {
                        ExercisesEmptyState(
                            query = uiState.exerciseSearchQuery,
                            category = uiState.exerciseCategory,
                            onClear = onClearSearch,
                        )
                    }
                } else {
                    items(exercises.size, key = { exercises[it].id }) { idx ->
                        val ex = exercises[idx]
                        ExerciseLibraryRow(
                            exercise = ex,
                            selected = false,
                            bestE1rmLbs = null,
                            index = idx,
                            count = exercises.size,
                            onToggleFavorite = { onToggleFavorite(ex.id) },
                            onClick = { onSelectExercise(ex.id, false) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ExercisesEmptyState(
    query: String,
    category: ExerciseCategory,
    onClear: () -> Unit,
) {
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Surface(
                shape = CircleShape,
                color = MaterialTheme.colorScheme.surfaceVariant,
                modifier = Modifier.size(52.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = Icons.Filled.SearchOff,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            Text(
                text = if (query.isNotBlank()) "No matches for \"$query\"" else "No ${category.label.lowercase()} lifts",
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onSurface,
            )
            Text(
                text = "Try a different keyword or reset the filter to browse all exercises.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            OutlinedButton(
                onClick = onClear,
                shape = RoundedCornerShape(50),
                modifier = Modifier.testTag("exercises_clear_filter_button"),
            ) {
                Text("Clear filters")
            }
        }
    }
}

@Composable
private fun ExercisesHeaderAndFilter(
    query: String,
    category: ExerciseCategory,
    benchFilter: BenchAngle?,
    attachmentFilter: CableAttachment?,
    onlyInGym: Boolean,
    availableInGymCount: Int,
    totalCatalogCount: Int,
    activeGymName: String,
    onSearchChanged: (String) -> Unit,
    onSelectCategory: (ExerciseCategory) -> Unit,
    onSelectBenchFilter: (BenchAngle?) -> Unit,
    onSelectAttachmentFilter: (CableAttachment?) -> Unit,
    onToggleOnlyInGym: () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
            text = "Exercises",
            style = MaterialTheme.typography.displayLarge,
            color = MaterialTheme.colorScheme.onBackground,
        )

        OutlinedTextField(
            value = query,
            onValueChange = onSearchChanged,
            placeholder = { Text("Search $totalCatalogCount exercises") },
            leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
            trailingIcon = {
                if (query.isNotEmpty()) {
                    IconButton(
                        onClick = { onSearchChanged("") },
                        modifier = Modifier.testTag("exercises_search_clear"),
                    ) {
                        Icon(Icons.Filled.Close, contentDescription = "Clear search")
                    }
                }
            },
            singleLine = true,
            shape = RoundedCornerShape(50),
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = MaterialTheme.colorScheme.surface,
                unfocusedContainerColor = MaterialTheme.colorScheme.surface,
                focusedBorderColor = MaterialTheme.colorScheme.primary,
                unfocusedBorderColor = MaterialTheme.colorScheme.outlineVariant,
            ),
            modifier = Modifier
                .fillMaxWidth()
                .testTag("exercises_search_input"),
        )

        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ExerciseCategory.entries) { cat ->
                val selected = category == cat
                FilterChip(
                    selected = selected,
                    onClick = { onSelectCategory(cat) },
                    label = { Text(cat.label, style = MaterialTheme.typography.labelMedium) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = MaterialTheme.colorScheme.primary,
                        selectedLabelColor = MaterialTheme.colorScheme.onPrimary,
                    ),
                    modifier = Modifier.testTag("exercises_filter_${cat.name.lowercase()}"),
                )
            }
        }

        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            item {
                FilterChip(
                    selected = onlyInGym,
                    onClick = onToggleOnlyInGym,
                    label = { Text("In $activeGymName", style = MaterialTheme.typography.labelSmall) },
                    leadingIcon = if (onlyInGym) {
                        { Icon(Icons.Filled.Check, contentDescription = null, modifier = Modifier.size(16.dp)) }
                    } else null,
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = MaterialTheme.colorScheme.primaryContainer,
                        selectedLabelColor = MaterialTheme.colorScheme.primary,
                    ),
                    modifier = Modifier.testTag("exercises_filter_in_gym"),
                )
            }
            items(BenchAngle.entries.filter { it != BenchAngle.None }) { angle ->
                val selected = benchFilter == angle
                FilterChip(
                    selected = selected,
                    onClick = { onSelectBenchFilter(if (selected) null else angle) },
                    label = { Text(angle.label, style = MaterialTheme.typography.labelSmall) },
                    modifier = Modifier.testTag("exercises_filter_bench_${angle.name.lowercase()}"),
                )
            }
            items(CableAttachment.entries.filter { it != CableAttachment.None }) { att ->
                val selected = attachmentFilter == att
                FilterChip(
                    selected = selected,
                    onClick = { onSelectAttachmentFilter(if (selected) null else att) },
                    label = { Text(att.label, style = MaterialTheme.typography.labelSmall) },
                    modifier = Modifier.testTag("exercises_filter_att_${att.name.lowercase()}"),
                )
            }
        }

        Text(
            text = "$availableInGymCount of $totalCatalogCount available in $activeGymName",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun ExerciseLibraryRow(
    exercise: WorkoutExercise,
    selected: Boolean,
    /** Shown in place of the star when set; 0 means nothing is logged. */
    bestE1rmLbs: Int?,
    index: Int = 0,
    count: Int = 1,
    onToggleFavorite: () -> Unit,
    onClick: () -> Unit,
) {
    val haptics = rememberPursuitHaptics()
    val extended = LocalPursuitColors.current
    val avatarShape = when (exercise.category) {
        ExerciseCategory.Legs -> ExpressiveBadgeShape.Cookie9
        ExerciseCategory.Chest, ExerciseCategory.Shoulders -> ExpressiveBadgeShape.Clover4
        ExerciseCategory.UpperBack, ExerciseCategory.Lats, ExerciseCategory.LowerBack -> ExpressiveBadgeShape.Sunny
        ExerciseCategory.Arms, ExerciseCategory.Core -> ExpressiveBadgeShape.Pill
        else -> ExpressiveBadgeShape.Cookie9
    }
    val avatarBg = when (exercise.category) {
        ExerciseCategory.Legs -> MaterialTheme.colorScheme.primaryContainer
        ExerciseCategory.Chest, ExerciseCategory.Shoulders -> extended.amberContainer
        ExerciseCategory.UpperBack, ExerciseCategory.Lats, ExerciseCategory.LowerBack -> extended.amplifierContainer
        ExerciseCategory.Arms, ExerciseCategory.Core -> extended.successContainer
        else -> MaterialTheme.colorScheme.surfaceContainerHighest
    }
    val avatarFg = when (exercise.category) {
        ExerciseCategory.Legs -> MaterialTheme.colorScheme.onPrimaryContainer
        ExerciseCategory.Chest, ExerciseCategory.Shoulders -> extended.onAmberContainer
        ExerciseCategory.UpperBack, ExerciseCategory.Lats, ExerciseCategory.LowerBack -> extended.onAmplifierContainer
        ExerciseCategory.Arms, ExerciseCategory.Core -> extended.onSuccessContainer
        else -> MaterialTheme.colorScheme.primary
    }

    Surface(
        onClick = onClick,
        shape = if (selected) MaterialTheme.shapes.large else groupedCardShape(index, count, outer = 22.dp, inner = 6.dp),
        color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerLow,
        border = if (selected) BorderStroke(1.5.dp, MaterialTheme.colorScheme.primary) else null,
        modifier = Modifier
            .fillMaxWidth()
            .testTag("exercise_library_row_${exercise.id}"),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 14.dp, end = 6.dp, top = 10.dp, bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            MorphingShapeBadge(
                badgeShape = avatarShape,
                size = 42.dp,
                containerColor = avatarBg,
                active = selected || exercise.isToday,
            ) {
                Text(
                    text = exercise.initials,
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Bold,
                    color = avatarFg,
                )
            }

            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = exercise.name,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = exercise.subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            if (exercise.isToday) {
                ExpressiveChipBadge(
                    text = "TODAY",
                    containerColor = MaterialTheme.colorScheme.primaryContainer,
                    contentColor = MaterialTheme.colorScheme.primary,
                )
            }

            if (bestE1rmLbs != null) {
                Text(
                    text = if (bestE1rmLbs > 0) "$bestE1rmLbs" else "—",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(end = 8.dp),
                )
            } else {
                IconButton(
                    onClick = {
                        haptics.tick()
                        onToggleFavorite()
                    },
                    modifier = Modifier.testTag("exercise_fav_${exercise.id}"),
                ) {
                    Icon(
                        imageVector = if (exercise.isFavorite) Icons.Filled.Star else Icons.Outlined.StarOutline,
                        contentDescription = if (exercise.isFavorite) "Remove favorite" else "Add favorite",
                        tint = if (exercise.isFavorite) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(20.dp),
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ExerciseDetailContent(
    exercise: WorkoutExercise,
    recordProfile: LiftRecordProfile? = null,
    selectedTab: Int,
    onSelectTab: (Int) -> Unit,
    onToggleFavorite: () -> Unit = {},
    strength: StrengthView? = null,
    warmups: WarmupLookup,
    liftInfo: LiftInfoLookup,
    /** The lift's own notes that show now. */
    notes: List<String> = emptyList(),
    trainingPrefs: TrainingPreferences = TrainingPreferences(),
    activeGym: GymProfile? = null,
    history: List<CompletedWorkout> = emptyList(),
    /** The lift's goal and machines, for a lift the engine knows. */
    extras: LiftExtrasHost? = null,
    onSwapLift: (() -> Unit)? = null,
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    var showAllReps by remember(exercise.id) { mutableStateOf(false) }

    val phone = remember(exercise.id, exercise.sets, recordProfile, history) {
        LiftAnalyticsEngine.buildSnapshot(
            exercise = exercise,
            history = history,
            recordProfile = recordProfile,
        )
    }
    // The engine's records and trend, once it answers, for a lift it has every workout of.
    val info by androidx.compose.runtime.produceState<iron.shared.LiftInfo?>(null, exercise.id, history.size) { value = null; value = liftInfo(exercise) }
    val engine = remember(info, phone) { info?.let { io.github.extracteddeath.pursuitiron.engine.EngineHistory.snapshot(it, phone) } }
    val analytics = engine ?: phone
    @Suppress("NAME_SHADOWING")
    val recordProfile = info?.takeIf { engine != null }?.let { io.github.extracteddeath.pursuitiron.engine.EngineHistory.records(it, exercise.id, exercise.name) } ?: recordProfile

    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = exercise.name,
                    style = MaterialTheme.typography.headlineLarge,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                val metaParts = buildList {
                    add(exercise.equipment)
                    if (exercise.benchAngle != BenchAngle.None) add(exercise.benchAngle.label)
                    if (exercise.attachment != CableAttachment.None) add(exercise.attachment.label)
                    add(exercise.progressionMethod)
                }
                Text(
                    text = metaParts.joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            IconButton(
                onClick = {
                    haptics.tick()
                    onToggleFavorite()
                },
                modifier = Modifier.testTag("exercise_detail_fav_button"),
            ) {
                Icon(
                    imageVector = if (exercise.isFavorite) Icons.Filled.Star else Icons.Outlined.StarOutline,
                    contentDescription = if (exercise.isFavorite) "Remove favorite" else "Add favorite",
                    tint = if (exercise.isFavorite) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        SegmentedPillBar(
            options = listOf("Overview", "Charts", "History", "About"),
            selectedIndex = selectedTab.coerceIn(0, 3),
            onSelect = onSelectTab,
            testTagPrefix = "exercise_detail_tab",
        )

        when (selectedTab.coerceIn(0, 3)) {
            0 -> {
                val rirLow = exercise.sets.minOfOrNull { it.targetRirLow } ?: trainingPrefs.defaultRirLow
                val rirHigh = exercise.sets.maxOfOrNull { it.targetRirHigh } ?: trainingPrefs.defaultRirHigh
                val repsText = exercise.sets.firstOrNull()?.targetLabel?.substringBefore(" @")?.trim()
                    ?: "${trainingPrefs.defaultRepLow}–${trainingPrefs.defaultRepHigh}"
                val repLowParsed = repsText.substringBefore("–").substringBefore("-").filter { it.isDigit() }.toIntOrNull() ?: trainingPrefs.defaultRepLow
                val repHighParsed = if (repsText.contains("–") || repsText.contains("-")) {
                    repsText.substringAfter("–").substringAfter("-").filter { it.isDigit() }.toIntOrNull() ?: repLowParsed
                } else repLowParsed
                val setCount = exercise.sets.size.coerceAtLeast(3)
                val prescription = formatPrescription(setCount, repLowParsed, repHighParsed, rirLow, rirHigh)
                val restLabel = formatRestDuration(exercise.defaultRestSeconds)
                // An engine lift's own planned load, else the last session's heaviest set.
                val startingLoad = exercise.sets.firstOrNull { it.type != SetType.WarmUp }?.load?.takeIf { it > 0 && ':' in exercise.id }
                    ?: analytics.sessionHistory.firstOrNull { !it.isToday }?.sets?.maxOfOrNull { it.loadLbs }?.takeIf { it > 0 }

                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column {
                            Text("PRESCRIPTION", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(LocalEffortScale.current.text(prescription), style = MonoStatMedium, color = MaterialTheme.colorScheme.primary)
                        }
                        ExpressiveChipBadge(
                            text = "Rest $restLabel",
                            containerColor = MaterialTheme.colorScheme.surface,
                            contentColor = MaterialTheme.colorScheme.onSurface,
                        )
                    }
                }

                LiftLevelCard(strength = strength, exercise = exercise, prefs = trainingPrefs)

                if (extras != null) {
                    LiftGoalCard(exercise, extras, history.size)
                    LiftMachinesCard(exercise, extras, history.size)
                }

                // Quick Overview metrics
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    DetailMiniStat("${analytics.totalLoggedSets}", "Sets logged", Modifier.weight(1f))
                    DetailMiniStat(formatWeightDisplay(analytics.totalTonnageLbs, trainingPrefs.weightUnit), "Tonnage", Modifier.weight(1f))
                    DetailMiniStat("${"%.1f".format(analytics.avgRepsPerSet)}", "Avg reps", Modifier.weight(1f))
                }

                // Interactive Warmup Calculator + Plate Breakdown
                LiftWarmupCalculatorCard(
                    exercise = exercise,
                    startingLoadLbs = startingLoad,
                    activeGym = activeGym,
                    prefs = trainingPrefs,
                    warmups = warmups,
                )

                if (onSwapLift != null) {
                    Button(
                        onClick = onSwapLift,
                        shape = RoundedCornerShape(50),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                            .testTag("exercise_detail_swap_button"),
                    ) {
                        Icon(Icons.Filled.SwapHoriz, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Find similar / swap lift", fontWeight = FontWeight.SemiBold)
                    }
                }
            }

            1 -> {
                // Interactive e1RM / Volume / Rep-Range Charts
                LiftChartsSection(
                    e1rmPoints = analytics.e1rmPoints,
                    volumePoints = analytics.volumePoints,
                    repBuckets = analytics.repBuckets,
                    trendDeltaLbs = analytics.trendDeltaLbs,
                    trendDeltaPct = analytics.trendDeltaPct,
                    prefs = trainingPrefs,
                )

                val heaviest = info?.heaviest?.takeIf { engine != null }?.let { formatLoadDisplay(it.value, trainingPrefs.weightUnit) }
                    ?: recordProfile?.heaviestWeightLbs?.takeIf { it > 0 }?.let { formatWeightDisplay(it, trainingPrefs.weightUnit) } ?: "—"
                val bestE1rm = recordProfile?.bestE1rmLbs?.takeIf { it > 0 }?.let { formatWeightDisplay(it, trainingPrefs.weightUnit) } ?: "—"
                val bestSetVol = recordProfile?.bestSetVolume?.takeIf { it > 0 }?.let { "$it lb" } ?: "—"
                val bestSessionVol = recordProfile?.bestSessionVolume?.takeIf { it > 0 }?.let {
                    if (it >= 1000) "%.1fk".format(it / 1000f) else "$it"
                } ?: "—"

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    DetailMiniStat(heaviest, "Heaviest", Modifier.weight(1f))
                    DetailMiniStat(bestE1rm, "Best e1RM", Modifier.weight(1f))
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    DetailMiniStat(bestSetVol, "Best set vol", Modifier.weight(1f))
                    DetailMiniStat(bestSessionVol, "Best session", Modifier.weight(1f))
                }

                // Highest Weight per Rep Count Table (1RM..15RM+)
                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth().testTag("exercise_rep_best_table"),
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
                            Column {
                                Text("Best weight by rep count", style = MaterialTheme.typography.titleSmall)
                                Text("All-time 1RM–15RM+ personal records", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            if (recordProfile != null && recordProfile.bestByRepCount.isNotEmpty()) {
                                TextButton(onClick = { showAllReps = !showAllReps }) {
                                    Text(if (showAllReps) "Logged only" else "1–15 RM")
                                    Icon(
                                        imageVector = if (showAllReps) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                                        contentDescription = null,
                                        modifier = Modifier.size(16.dp),
                                    )
                                }
                            }
                        }

                        if (recordProfile == null || recordProfile.bestByRepCount.isEmpty()) {
                            Text(
                                text = "Log your first working set of ${exercise.name} to start tracking rep-count PRs.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        } else {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text("REPS", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.width(50.dp))
                                Text("WEIGHT", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
                                Text("SET VOL", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.width(64.dp))
                                Text("e1RM", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.width(56.dp))
                            }
                            val rows = if (showAllReps) {
                                val keys = (1..15).toList() + recordProfile.bestByRepCount.keys.filter { it > 15 }.sorted()
                                keys.distinct()
                            } else {
                                recordProfile.bestByRepCount.keys.sorted()
                            }
                            rows.forEach { rep ->
                                val entry = recordProfile.bestByRepCount[rep]
                                Surface(
                                    shape = MaterialTheme.shapes.small,
                                    color = if (entry != null) MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f)
                                    else Color.Transparent,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 7.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Surface(
                                            shape = RoundedCornerShape(6.dp),
                                            color = if (entry != null) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant,
                                            modifier = Modifier.width(44.dp),
                                        ) {
                                            Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 2.dp)) {
                                                Text(
                                                    text = if (rep == 15 && engine != null) "15RM+" else "${rep}RM",
                                                    style = MaterialTheme.typography.labelSmall,
                                                    fontWeight = FontWeight.Bold,
                                                    color = if (entry != null) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                                                )
                                            }
                                        }
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = entry?.let { it.exactLbs?.let { lb -> formatLoadDisplay(lb, trainingPrefs.weightUnit) } ?: "${it.weightLbs} lb" } ?: "—",
                                                style = MonoStatSmall,
                                                fontWeight = if (entry != null) FontWeight.Bold else FontWeight.Normal,
                                                color = if (entry != null) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
                                            if (entry != null) {
                                                Text(
                                                    text = entry.dateLabel,
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                )
                                            }
                                        }
                                        Text(
                                            text = entry?.let { "${it.volumeLbs}" } ?: "—",
                                            style = MonoStatSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.width(64.dp),
                                        )
                                        Text(
                                            text = entry?.e1rm?.takeIf { it > 0 }?.toString() ?: "—",
                                            style = MonoStatSmall,
                                            fontWeight = if (entry != null) FontWeight.SemiBold else FontWeight.Normal,
                                            color = if (entry != null) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.width(56.dp),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                val loggedToday = exercise.sets.filter { it.isLogged }
                if (loggedToday.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Logged today", style = MaterialTheme.typography.titleSmall)
                        loggedToday.forEach { set ->
                            val scale = LocalEffortScale.current
                            val drift = set.driftInfo(scale)
                            val (bg, fg) = when (drift.drift) {
                                RirDrift.OnTarget -> extended.successContainer to extended.onSuccessContainer
                                RirDrift.Easier -> extended.amberContainer to extended.onAmberContainer
                                RirDrift.Harder, RirDrift.EarlyFailure -> extended.dangerContainer to extended.onDangerContainer
                            }
                            Surface(
                                shape = MaterialTheme.shapes.medium,
                                color = MaterialTheme.colorScheme.surface,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 12.dp, vertical = 10.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column {
                                        Text(
                                            text = "Set ${set.number} · ${set.loadText} lb × ${set.reps}",
                                            style = MaterialTheme.typography.bodyMedium,
                                            fontWeight = FontWeight.SemiBold,
                                        )
                                        if (set.prTypes.isNotEmpty()) {
                                            FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                                set.prTypes.forEach { pr ->
                                                    ExpressiveChipBadge(
                                                        text = pr.shortBadge,
                                                        containerColor = extended.amberContainer,
                                                        contentColor = extended.onAmberContainer,
                                                    )
                                                }
                                            }
                                        }
                                    }
                                    ExpressiveChipBadge(
                                        text = "${scale.label} ${drift.shortBadge}",
                                        containerColor = bg,
                                        contentColor = fg,
                                    )
                                }
                            }
                        }
                    }
                }
            }

            2 -> {
                LiftSessionHistoryList(
                    sessions = analytics.sessionHistory,
                    prefs = trainingPrefs,
                )
            }

            else -> {
                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.primaryContainer,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("PROGRESSION", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                        Text(exercise.progressionMethod, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onPrimaryContainer)
                        Text(exercise.coachingCue, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f))
                    }
                }

                if (notes.isNotEmpty()) {
                    Surface(
                        shape = MaterialTheme.shapes.large,
                        color = extended.amberContainer,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Icon(Icons.Filled.PushPin, contentDescription = null, tint = extended.onAmberContainer, modifier = Modifier.size(16.dp))
                                Text("Your notes", style = MaterialTheme.typography.titleSmall, color = extended.onAmberContainer)
                            }
                            notes.forEach { Text(it, style = MaterialTheme.typography.bodySmall, color = extended.onAmberContainer) }
                        }
                    }
                }

                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Muscles", style = MaterialTheme.typography.titleMedium)
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            exercise.primaryMuscles.forEach {
                                ExpressiveChipBadge(
                                    text = it,
                                    containerColor = MaterialTheme.colorScheme.primary,
                                    contentColor = MaterialTheme.colorScheme.onPrimary,
                                )
                            }
                            exercise.secondaryMuscles.forEach {
                                ExpressiveChipBadge(
                                    text = it,
                                    containerColor = MaterialTheme.colorScheme.surface,
                                    contentColor = MaterialTheme.colorScheme.onSurface,
                                )
                            }
                        }
                        Text(
                            text = "Filled: direct work. Neutral: secondary, credited at half volume.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }

                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Technique", style = MaterialTheme.typography.titleMedium)
                        exercise.techniqueCues.forEachIndexed { idx, cue ->
                            Row(
                                verticalAlignment = Alignment.Top,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Surface(
                                    shape = CircleShape,
                                    color = MaterialTheme.colorScheme.primaryContainer,
                                    modifier = Modifier.size(22.dp),
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Text("${idx + 1}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                                    }
                                }
                                Text(cue, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DetailMiniStat(value: String, label: String, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier,
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f),
    ) {
        Column(
            modifier = Modifier.padding(vertical = 10.dp, horizontal = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(value, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

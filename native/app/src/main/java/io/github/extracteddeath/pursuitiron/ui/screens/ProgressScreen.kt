// Pursuit Iron — ui/screens/ProgressScreen.kt
//
// Progress tab: volume by week, PR list with filters, bodyweight and strength
// standards.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.model.LiftTrend
import io.github.extracteddeath.pursuitiron.model.PrEvent
import io.github.extracteddeath.pursuitiron.model.PrType
import io.github.extracteddeath.pursuitiron.model.ProgressSubTab
import io.github.extracteddeath.pursuitiron.model.WorkoutHistory
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.MilitaryTech
import io.github.extracteddeath.pursuitiron.ui.components.CircularScoreRing
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveBadgeShape
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.MorphingShapeBadge
import io.github.extracteddeath.pursuitiron.ui.components.SegmentedPillBar
import io.github.extracteddeath.pursuitiron.ui.components.SparklineCanvas
import io.github.extracteddeath.pursuitiron.engine.currentWeek
import io.github.extracteddeath.pursuitiron.engine.volumePoints
import io.github.extracteddeath.pursuitiron.ui.components.TermChips
import io.github.extracteddeath.pursuitiron.ui.components.VolumeUnavailableCard
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.ui.components.called
import io.github.extracteddeath.pursuitiron.ui.components.chosen
import iron.shared.PlanWeek
import iron.shared.StrengthView
import androidx.compose.material3.IconButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.TextButton
import androidx.compose.foundation.Canvas
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Share
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.StrokeJoin
import io.github.extracteddeath.pursuitiron.platform.ShareCard
import io.github.extracteddeath.pursuitiron.engine.missingText
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatLarge
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatMedium
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState

@Composable
fun ProgressScreen(
    uiState: PursuitUiState,
    engineWeeks: List<PlanWeek>,
    strength: StrengthView?,
    onSelectSubTab: (ProgressSubTab) -> Unit,
    onSelectPrFilter: (PrType?) -> Unit,
    onOpenBodyweightSheet: () -> Unit,
    measurements: List<iron.shared.MeasuredSite>,
    onLoadMeasurements: () -> Unit,
    onLogMeasurement: (String, Double, String) -> Unit,
    onRemoveMeasurement: (String) -> Unit,
    onOpenStrengthStandards: () -> Unit,
    onInspectExercise: (String) -> Unit,
    muscleMap: iron.shared.MuscleMap?,
    onLoadMuscleMap: () -> Unit,
    onOpenLift: (String) -> Unit,
    /** Every workout, with edits, deletes and imports: Progress › History is its one way in. */
    onOpenHistory: () -> Unit = {},
    photos: List<io.github.extracteddeath.pursuitiron.data.ProgressPhoto>,
    photoActions: PhotoActions,
    modifier: Modifier = Modifier,
) {
    val listState = rememberLazyListState()
    val headerCollapse by remember {
        derivedStateOf {
            if (listState.firstVisibleItemIndex > 0) 1f
            else (listState.firstVisibleItemScrollOffset / 160f).coerceIn(0f, 1f)
        }
    }

    BoxWithConstraints(modifier = modifier.fillMaxSize()) {
        val isWide = maxWidth >= 680.dp

        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 14.dp, bottom = 112.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            item {
                Text(
                    text = "Progress",
                    style = MaterialTheme.typography.displayLarge,
                    color = MaterialTheme.colorScheme.onBackground,
                    modifier = Modifier.graphicsLayer {
                        val s = 1f - (headerCollapse * 0.14f)
                        scaleX = s
                        scaleY = s
                        alpha = 1f - (headerCollapse * 0.25f)
                        transformOrigin = TransformOrigin(0f, 0.5f)
                    }.asHeading(),
                )
            }

            item {
                SegmentedPillBar(
                    options = ProgressSubTab.entries.map { it.label },
                    selectedIndex = ProgressSubTab.entries.indexOf(uiState.progressSubTab),
                    onSelect = { idx -> onSelectSubTab(ProgressSubTab.entries[idx]) },
                    testTagPrefix = "progress_subtab",
                )
            }

            when (uiState.progressSubTab) {
                ProgressSubTab.Overview -> {
                    if (isWide) {
                        item {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(16.dp),
                                verticalAlignment = Alignment.Top,
                            ) {
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(16.dp),
                                ) {
                                    ClubAndStrengthCard(
                                        strength = strength,
                                        onOpenStrengthStandards = onOpenStrengthStandards,
                                    )
                                    StrengthStandardsCard(strength, onOpenStrengthStandards)
                                    WorkingSetsPerWeekCard(engineWeeks)
                                }
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(16.dp),
                                ) {
                                    PrVaultSection(
                                        starts = startingPoints(uiState),
                                        events = uiState.prEvents,
                                        selectedFilter = uiState.prFilterType,
                                        onSelectFilter = onSelectPrFilter,
                                        onInspectExercise = onInspectExercise,
                                    )
                                    LiftTrendsSection(
                                        trends = WorkoutHistory.trends(uiState.workoutHistory),
                                        onInspectExercise = onInspectExercise,
                                    )
                                }
                            }
                        }
                    } else {
                        item {
                            ClubAndStrengthCard(
                                strength = strength,
                                onOpenStrengthStandards = onOpenStrengthStandards,
                            )
                        }
                        item {
                            StrengthStandardsCard(strength, onOpenStrengthStandards)
                        }
                        // The program's weeks first, then records and trends (Haiden's audit, Dec 29).
                        item {
                            WorkingSetsPerWeekCard(engineWeeks)
                        }
                        item {
                            PrVaultSection(
                                starts = startingPoints(uiState),
                                events = uiState.prEvents,
                                selectedFilter = uiState.prFilterType,
                                onSelectFilter = onSelectPrFilter,
                                onInspectExercise = onInspectExercise,
                            )
                        }
                        item {
                            LiftTrendsSection(
                                trends = WorkoutHistory.trends(uiState.workoutHistory),
                                onInspectExercise = onInspectExercise,
                            )
                        }
                    }
                }

                ProgressSubTab.Volume -> {
                    item {
                        MuscleMapCard(muscleMap, onLoadMuscleMap, onOpenLift)
                    }
                    item {
                        WorkingSetsPerWeekCard(engineWeeks)
                    }
                }

                ProgressSubTab.Body -> {
                    item {
                        val extended = LocalPursuitColors.current
                        val latest = uiState.bodyweightHistory.lastOrNull()
                        val avg = uiState.rollingBodyweightAvg
                        Surface(
                            shape = MaterialTheme.shapes.extraLarge,
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(
                                modifier = Modifier.padding(18.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.Top,
                                ) {
                                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        Text("Bodyweight trend", style = MaterialTheme.typography.titleLarge, modifier = Modifier.asHeading())
                                        Text(
                                            text = latest?.let { "%.1f lb".format(it.weightLbs) } ?: "Not logged yet",
                                            style = MonoStatLarge,
                                            color = MaterialTheme.colorScheme.primary,
                                        )
                                    }
                                    if (latest != null) ExpressiveChipBadge(
                                        text = "7d avg %.1f lb".format(avg),
                                        containerColor = extended.successContainer,
                                        contentColor = extended.onSuccessContainer,
                                    )
                                }

                                SparklineCanvas(
                                    points = uiState.bodyweightHistory.map { it.weightLbs },
                                    lineColor = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(68.dp),
                                )

                                Text(
                                    text = "Rolling 7-day average drives strength standard ratios without single-day water noise.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )

                                Button(
                                    onClick = onOpenBodyweightSheet,
                                    shape = RoundedCornerShape(50),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(48.dp)
                                        .testTag("progress_log_weight_button"),
                                ) {
                                    Text("Log weight", style = MaterialTheme.typography.labelLarge)
                                }
                            }
                        }
                    }

                    item {
                        androidx.compose.runtime.LaunchedEffect(Unit) { onLoadMeasurements() }
                        BodyMeasurementsCard(measurements, if (uiState.trainingPrefs.weightUnit == io.github.extracteddeath.pursuitiron.model.WeightUnit.Kg) "cm" else "in", onLogMeasurement, onRemoveMeasurement)
                    }

                    item { ProgressPhotosCard(photos, uiState.trainingPrefs.weightUnit, photoActions) }

                    if (uiState.bodyweightHistory.isNotEmpty()) item {
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text("Recent weigh-ins", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(bottom = 6.dp).asHeading())
                            val recent = uiState.bodyweightHistory.reversed().take(4)
                            recent.forEachIndexed { idx, entry ->
                                Surface(
                                    shape = groupedCardShape(idx, recent.size, outer = 22.dp, inner = 6.dp),
                                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(horizontal = 16.dp, vertical = 12.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Column {
                                            Text(entry.dateLabel, style = MaterialTheme.typography.titleSmall)
                                            if (entry.note.isNotBlank()) {
                                                Text(
                                                    text = entry.note,
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                )
                                            }
                                        }
                                        Text(
                                            text = "%.1f lb".format(entry.weightLbs),
                                            style = MonoStatMedium,
                                            color = MaterialTheme.colorScheme.onSurface,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                ProgressSubTab.History -> {
                    item { ConsistencyCard(uiState.workoutHistory) }
                    item {
                        androidx.compose.material3.FilledTonalButton(
                            onClick = onOpenHistory,
                            modifier = Modifier.fillMaxWidth().testTag("progress_full_history"),
                        ) { Text("All workouts: edit, delete and imports") }
                    }
                    val workouts = uiState.workoutHistory.sortedByDescending { it.epochDay }
                    if (workouts.isEmpty()) item {
                        Text(
                            "No workouts yet. Finished workouts are listed here.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    items(workouts.size, key = { workouts[it].id }) { n ->
                        val w = workouts[n]
                        val sets = w.exercises.sumOf { it.sets.size }
                        Surface(
                            shape = MaterialTheme.shapes.large,
                            color = MaterialTheme.colorScheme.surface,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Text("${w.dateLabel} · ${w.title}", style = MaterialTheme.typography.titleMedium)
                                Text(
                                    "${w.exercises.size} ${if (w.exercises.size == 1) "lift" else "lifts"} · $sets ${if (sets == 1) "set" else "sets"} · ${w.durationSeconds / 60} min",
                                    style = MaterialTheme.typography.bodySmall,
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

@Composable
private fun ConsistencyCard(history: List<io.github.extracteddeath.pursuitiron.model.CompletedWorkout>) {
    val c = remember(history) { io.github.extracteddeath.pursuitiron.model.Consistency.of(history) }
    val on = MaterialTheme.colorScheme.primary
    val off = MaterialTheme.colorScheme.surfaceContainerHigh
    Surface(shape = MaterialTheme.shapes.extraLarge, color = MaterialTheme.colorScheme.surface, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Consistency", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
                    Text(c.sub, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                ExpressiveChipBadge(text = c.badge, containerColor = MaterialTheme.colorScheme.primaryContainer, contentColor = MaterialTheme.colorScheme.onPrimaryContainer)
            }
            // The badge and the line above say what the squares show.
            androidx.compose.foundation.Canvas(modifier = Modifier.fillMaxWidth().height(182.dp)) {
                val cell = 20.dp.toPx(); val step = 27.dp.toPx(); val radius = androidx.compose.ui.geometry.CornerRadius(5.dp.toPx())
                val across = if (c.weeks.size > 1) (size.width - cell) / (c.weeks.size - 1) else 0f
                c.weeks.forEachIndexed { w, days -> days.forEachIndexed { d, count ->
                    if (count != null) drawRoundRect(
                        color = when { count >= 2 -> on; count == 1 -> on.copy(alpha = 0.65f); else -> off },
                        topLeft = androidx.compose.ui.geometry.Offset(w * minOf(across, step * 1.4f), d * step), size = androidx.compose.ui.geometry.Size(cell, cell), cornerRadius = radius,
                    )
                } }
            }
            Text(io.github.extracteddeath.pursuitiron.model.Consistency.NOTE, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun ClubAndStrengthCard(
    strength: StrengthView?,
    onOpenStrengthStandards: () -> Unit,
) {
    val total = strength?.clubEstimated ?: 0
    val pct = (total / 1000f).coerceIn(0f, 1f)
    val weakest = strength?.lifts?.find { it.weakest }
    // Each part shows once it has numbers; your details are asked for in You only (Haiden's audit, Dec 29).
    val clubAny = total > 0 || (strength?.clubLifted ?: 0) > 0
    // The score is on the strength standards card below (build 1186).
    val scoreOk = false
    if (!clubAny) return

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.primaryContainer,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            if (clubAny) Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                CircularScoreRing(
                    fraction = pct,
                    centerText = "${(pct * 100).toInt()}%",
                    size = 78.dp,
                )
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = "1,000 LB CLUB",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f),
                    )
                    Text(
                        text = if (total > 0) "%,d lb".format(total) else "No total yet",
                        style = MonoStatLarge,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                    )
                    Text(
                        text = when {
                            total == 0 -> "Log a squat, bench press and deadlift to start your total."
                            strength?.clubComplete != true -> "Estimated from ${strength?.club.orEmpty().filter { it.estimated != null }.joinToString(" + ") { it.label }} so far. Log all three lifts to complete it."
                            else -> "Estimated squat, bench press and deadlift.\nHeaviest lifted: %,d lb".format(strength.clubLifted)
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                    )
                }
            }

            if (scoreOk) Surface(
                onClick = onOpenStrengthStandards,
                shape = MaterialTheme.shapes.medium,
                color = MaterialTheme.colorScheme.surface.copy(alpha = 0.72f),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("progress_strength_standards_button"),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text(
                        text = strength?.score?.toString() ?: "—",
                        style = MonoStatMedium,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Strength score" + (strength?.level?.let { " · $it" } ?: ""),
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        Text(
                            text = weakest?.let { "${it.name} has the most room to grow" } ?: strength.missingText(),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
/** First logged sets of lifts with no record yet (model/StartingPoints.kt, as the web's). */
@Composable
private fun startingPoints(uiState: io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState) =
    remember(uiState.workoutHistory, uiState.prEvents) {
        io.github.extracteddeath.pursuitiron.model.StartingPoints.of(uiState.workoutHistory, uiState.prEvents.flatMap { listOf(it.exerciseId, it.exerciseName) }.toSet())
    }

@Composable
private fun PrVaultSection(
    starts: List<io.github.extracteddeath.pursuitiron.model.StartingPoint>,
    events: List<PrEvent>,
    selectedFilter: PrType?,
    onSelectFilter: (PrType?) -> Unit,
    onInspectExercise: (String) -> Unit,
) {
    val extended = LocalPursuitColors.current
    // The web's PR Vault filters, in its words and order (audit, Dec 29): each chip stands for a kind of record.
    val chips = listOf(
        Triple("e1RM", PrType.E1rm, setOf(PrType.E1rm)),
        Triple("Weight", PrType.Weight, setOf(PrType.Weight)),
        Triple("Reps", PrType.RepPr, setOf(PrType.RepPr, PrType.RepCountBest)),
        Triple("Volume", PrType.SetVolume, setOf(PrType.SetVolume, PrType.SessionVolume)),
    )
    val filtered = remember(events, selectedFilter) {
        val kinds = chips.firstOrNull { it.second == selectedFilter }?.third
        if (selectedFilter == null) events else events.filter { it.type in (kinds ?: setOf(selectedFilter)) }
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("PR Vault", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
            Text(
                text = "${filtered.size} shown · ${events.size} all-time",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            item {
                FilterChip(
                    selected = selectedFilter == null,
                    onClick = { onSelectFilter(null) },
                    label = { Text("All", style = MaterialTheme.typography.labelSmall) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = MaterialTheme.colorScheme.primary,
                        selectedLabelColor = MaterialTheme.colorScheme.onPrimary,
                    ),
                    modifier = Modifier.testTag("pr_filter_all"),
                )
            }
            items(chips) { (label, type, _) ->
                val selected = selectedFilter == type
                FilterChip(
                    selected = selected,
                    onClick = { onSelectFilter(if (selected) null else type) },
                    label = { Text(label, style = MaterialTheme.typography.labelSmall) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = MaterialTheme.colorScheme.primary,
                        selectedLabelColor = MaterialTheme.colorScheme.onPrimary,
                    ),
                    modifier = Modifier.testTag("pr_filter_${type.name.lowercase()}"),
                )
            }
        }

        if (filtered.isEmpty()) {
            Surface(
                shape = MaterialTheme.shapes.large,
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = when {
                        selectedFilter != null -> "No ${chips.firstOrNull { it.second == selectedFilter }?.first ?: selectedFilter.label} records yet."
                        starts.isNotEmpty() -> "No records yet. Beat a starting point below to set one."
                        else -> "No records yet. Records come once a lift beats its first session."
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(16.dp),
                )
            }
        } else {
            val shownPrs = filtered.take(10)
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                shownPrs.forEachIndexed { idx, pr ->
                    val (badgeBg, badgeFg) = when (pr.type) {
                        PrType.Weight, PrType.E1rm -> extended.amberContainer to extended.onAmberContainer
                        PrType.SetVolume, PrType.SessionVolume -> extended.successContainer to extended.onSuccessContainer
                        PrType.RepPr, PrType.RepCountBest -> MaterialTheme.colorScheme.primaryContainer to MaterialTheme.colorScheme.primary
                    }
                    val badgeShape = when (pr.type) {
                        PrType.Weight, PrType.E1rm -> ExpressiveBadgeShape.SoftBurst
                        PrType.SetVolume, PrType.SessionVolume -> ExpressiveBadgeShape.Clover4
                        PrType.RepPr, PrType.RepCountBest -> ExpressiveBadgeShape.Cookie9
                    }
                    Surface(
                        onClick = { onInspectExercise(pr.exerciseId) },
                        shape = groupedCardShape(idx, shownPrs.size, outer = 24.dp, inner = 6.dp),
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("pr_event_${pr.id}"),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            MorphingShapeBadge(
                                badgeShape = badgeShape,
                                size = 44.dp,
                                containerColor = badgeBg,
                                active = idx == 0,
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.MilitaryTech,
                                    contentDescription = null,
                                    tint = badgeFg,
                                    modifier = Modifier.size(20.dp),
                                )
                            }
                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        text = pr.exerciseName,
                                        style = MaterialTheme.typography.titleMedium,
                                        modifier = Modifier.weight(1f),
                                    )
                                    Text(
                                        text = pr.dateLabel,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = pr.headline,
                                            style = MaterialTheme.typography.bodyMedium,
                                            fontWeight = FontWeight.SemiBold,
                                        )
                                        Text(
                                            text = pr.detail,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text(
                                            text = pr.valueLabel,
                                            style = MonoStatMedium,
                                            color = MaterialTheme.colorScheme.primary,
                                        )
                                        if (pr.deltaLabel.isNotBlank()) {
                                            Text(
                                                text = pr.deltaLabel,
                                                style = MaterialTheme.typography.labelSmall,
                                                color = extended.successAccent,
                                            )
                                        }
                                    }
                                }
                                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    ExpressiveChipBadge(
                                        text = pr.type.shortBadge,
                                        containerColor = badgeBg,
                                        contentColor = badgeFg,
                                    )
                                    if (pr.reps > 0) {
                                        ExpressiveChipBadge(
                                            text = "${pr.reps}RM table",
                                            containerColor = MaterialTheme.colorScheme.surfaceVariant,
                                            contentColor = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        if (starts.isNotEmpty()) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(top = 6.dp).testTag("starting_points"),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Starting points", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
                Text("Beat one to set a record", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            var allStarts by remember { mutableStateOf(false) }
            val shownStarts = if (allStarts) starts else starts.take(3)
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                shownStarts.forEachIndexed { idx, p ->
                    Surface(
                        onClick = { onInspectExercise(p.exerciseId) },
                        shape = groupedCardShape(idx, shownStarts.size, outer = 24.dp, inner = 6.dp),
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        modifier = Modifier.fillMaxWidth().testTag("starting_point_${p.exerciseId}"),
                    ) {
                        Row(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            MorphingShapeBadge(badgeShape = ExpressiveBadgeShape.Cookie9, size = 44.dp, containerColor = MaterialTheme.colorScheme.surfaceContainerHighest, active = false) {
                                Icon(imageVector = Icons.Rounded.Flag, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(20.dp))
                            }
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                    Text(p.name, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                                    Text(p.dateLabel, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                Text(p.headline, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                                if (p.detail.isNotEmpty()) Text(p.detail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                ExpressiveChipBadge(text = "First logged", containerColor = MaterialTheme.colorScheme.surfaceContainerHighest, contentColor = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
            }
            if (starts.size > 3) androidx.compose.material3.FilledTonalButton(
                onClick = { allStarts = !allStarts },
                modifier = Modifier.fillMaxWidth().testTag("starting_points_more"),
            ) { Text(if (allStarts) "Show fewer" else "Show all ${starts.size}") }
        }
    }
}

@Composable
private fun LiftTrendsSection(
    trends: List<LiftTrend>,
    onInspectExercise: (String) -> Unit,
) {
    val extended = LocalPursuitColors.current
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Lift trends", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
        TermChips("e1rm" to null, "top_set" to null, "deload" to null)

        if (trends.isNotEmpty()) Surface(
            shape = MaterialTheme.shapes.large,
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(vertical = 6.dp)) {
                trends.forEach { trend ->
                    val up = trend.changeLbs > 0
                    val lineColor = if (up) extended.successAccent else MaterialTheme.colorScheme.onSurfaceVariant

                    Surface(
                        onClick = { onInspectExercise(trend.exerciseId) },
                        color = Color.Transparent,
                        modifier = Modifier
                            .fillMaxWidth()
                            .minimumInteractiveComponentSize()
                            .testTag("progress_trend_${trend.exerciseId}"),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 16.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(trend.name, style = MaterialTheme.typography.titleSmall)
                                Text(
                                    text = "e1RM ${trend.e1rm}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            SparklineCanvas(
                                points = trend.points,
                                lineColor = lineColor,
                                modifier = Modifier
                                    .width(56.dp)
                                    .height(26.dp),
                            )
                            ExpressiveChipBadge(
                                text = if (trend.changeLbs == 0) "No change" else "%+d lb".format(trend.changeLbs),
                                containerColor = if (up) extended.successContainer else MaterialTheme.colorScheme.surfaceVariant,
                                contentColor = if (up) extended.onSuccessContainer else MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Icon(
                                imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                                contentDescription = "Open ${trend.name} history",
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(18.dp),
                            )
                        }
                    }
                }
            }
        }

        Text(
            text = if (trends.isEmpty()) "Log a lift in two workouts to see its trend."
                else "Estimated max from your logged sets, first workout to latest. Tap a lift for its history.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun WorkingSetsPerWeekCard(
    engineWeeks: List<PlanWeek>,
) {
    if (engineWeeks.isEmpty()) return VolumeUnavailableCard()
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val weeks = engineWeeks.volumePoints()
    val currentIndex = engineWeeks.indexOf(engineWeeks.currentWeek())
    var picked by rememberSaveable { mutableStateOf<Int?>(null) }
    val safeIndex = (picked ?: currentIndex).coerceIn(0, weeks.lastIndex)
    val selected = weeks[safeIndex]
    val delta = selected.actualSets - selected.plannedSets
    val ahead = safeIndex > currentIndex
    // The week under way isn't short of its plan until it ends: say so far (build 1183, as the web).
    val underWay = safeIndex == currentIndex && delta < 0
    val deltaStr = when {
        ahead -> "planned"
        underWay -> "so far"
        delta == 0 -> "on plan"
        delta > 0 -> "+$delta vs plan"
        else -> "$delta vs plan"
    }
    val deltaBg = if (ahead || underWay) MaterialTheme.colorScheme.surfaceContainerHigh else if (delta >= 0) extended.successContainer else extended.amberContainer
    val deltaFg = if (ahead || underWay) MaterialTheme.colorScheme.onSurfaceVariant else if (delta >= 0) extended.onSuccessContainer else extended.onAmberContainer

    Surface(
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Working sets per week", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
                Text("Tap a bar", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }

            // Selected week live readout
            Surface(
                shape = MaterialTheme.shapes.medium,
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 9.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                        Text(
                            text = "${selected.weekLabel} · ${selected.phase}",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Text(
                            text = "${selected.actualSets}/${selected.plannedSets} sets",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                    }
                    ExpressiveChipBadge(
                        text = deltaStr,
                        containerColor = deltaBg,
                        contentColor = deltaFg,
                    )
                }
            }

            val maxSets = weeks.maxOf { maxOf(it.actualSets, it.plannedSets) }.coerceAtLeast(1)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(120.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.Bottom,
            ) {
                weeks.forEachIndexed { idx, pt ->
                    val isSelected = idx == safeIndex
                    val actualFraction = (pt.actualSets.toFloat() / maxSets).coerceIn(0f, 1f)
                    val plannedOffsetDp = (64f * (pt.plannedSets.toFloat() / maxSets).coerceIn(0f, 1f)).dp
                    Surface(
                        onClick = {
                            haptics.tick()
                            picked = idx
                        },
                        color = if (isSelected) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.35f) else Color.Transparent,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .weight(1f)
                            .minimumInteractiveComponentSize()
                            .testTag("volume_week_bar_$idx").chosen(isSelected).called("${pt.weekLabel}, ${pt.actualSets} of ${pt.plannedSets} sets"),
                    ) {
                        Column(
                            modifier = Modifier.padding(horizontal = 4.dp, vertical = 6.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.Bottom,
                        ) {
                            Text(
                                text = "${pt.actualSets}",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                                color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Box(
                                modifier = Modifier
                                    .padding(vertical = 4.dp)
                                    .fillMaxWidth()
                                    .height(64.dp),
                                contentAlignment = Alignment.BottomCenter,
                            ) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height((64f * actualFraction).dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(
                                            when {
                                                isSelected -> MaterialTheme.colorScheme.primary
                                                pt.actualSets >= pt.plannedSets -> extended.successAccent.copy(alpha = 0.52f)
                                                else -> MaterialTheme.colorScheme.primaryContainer
                                            },
                                        ),
                                )
                                // Planned reference tick
                                Box(
                                    modifier = Modifier
                                        .align(Alignment.BottomCenter)
                                        .padding(bottom = plannedOffsetDp)
                                        .fillMaxWidth()
                                        .height(2.dp)
                                        .background(
                                            if (isSelected) MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.9f)
                                            else MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.5f),
                                        ),
                                )
                            }
                            Text(
                                text = pt.weekLabel,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.SemiBold,
                                color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }
        }
    }
}

// Strength standards, as the old app's Progress card showed them (Haiden, Dec 29): each
// lift on a six-step ladder colored by its level, times bodyweight and the e1RM to the
// next level; then the score over time over the level bands. Same values as the web
// (rewrite-engine/strength-view.mjs, ui-next/models/strength-card.mjs).
private val LEVEL_HUE = listOf(0xFF8C96A8, 0xFF6F9CFF, 0xFF4CC2B4, 0xFF9BD36A, 0xFFFFB54C, 0xFFF06BA9).map { Color(it) }

private fun num(v: Double): String = if (v % 1.0 == 0.0) "%,d".format(v.toLong()) else "%,.1f".format(v)

@Composable
private fun StrengthStandardsCard(strength: StrengthView?, onOpenStrengthStandards: () -> Unit) {
    val s = strength ?: return
    var sharing by remember { mutableStateOf<ShareCard?>(null) }
    val bodyWeight = s.bodyWeight
    val who = if (s.reference != null && s.reference != "unadjusted" && bodyWeight != null)
        "Compared with " + (if (s.reference == "female") "women" else "men") + (s.age?.let { ", age $it" } ?: "") + ", " + num(bodyWeight) + " lb" else null
    val missing = listOfNotNull("bodyweight".takeIf { s.needsBodyWeight }, "standards choice (men or women)".takeIf { s.needsSex })
    val empty = when {
        missing.isNotEmpty() -> "Add your " + missing.joinToString(" and ") + " to compare your lifts with strength standards."
        s.levels.isEmpty() -> "Log a barbell squat, bench press, deadlift, overhead press or row, or a dumbbell press or row, to see your levels here."
        else -> null
    }
    val lifts = s.levels.sortedByDescending { it.score }
    Surface(shape = MaterialTheme.shapes.extraLarge, color = MaterialTheme.colorScheme.surfaceContainerLow, modifier = Modifier.fillMaxWidth().testTag("progress_strength_card")) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Strength standards", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f).asHeading())
                if (lifts.isNotEmpty()) IconButton(
                    onClick = {
                        sharing = ShareCard(
                            kicker = "Pursuit Iron · Strength standards",
                            title = s.level?.let { "$it · ${s.score}/100" } ?: "Strength standards",
                            line = who ?: "",
                            rows = lifts.map { ShareCard.Row(it.name, it.level + (it.ratio?.let { r -> " · %.2f×BW".format(r) } ?: ""), it.level) },
                        )
                    },
                    modifier = Modifier.testTag("progress_strength_share"),
                ) { Icon(Icons.Rounded.Share, contentDescription = "Share strength standards") }
                IconButton(onClick = onOpenStrengthStandards, modifier = Modifier.testTag("progress_strength_edit")) {
                    Icon(Icons.Rounded.Edit, contentDescription = "Edit bodyweight, sex and age")
                }
            }
            who?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
            if (empty != null) Text(empty, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.testTag("progress_strength_empty"))
            else {
                lifts.forEach { x ->
                    val step = x.levelIndex.coerceIn(0, 5)
                    val hue = LEVEL_HUE[step]
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.testTag("progress_strength_lift")) {
                        Row(verticalAlignment = Alignment.Bottom) {
                            Text(x.name, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                            Text(x.level, style = MaterialTheme.typography.labelLarge, color = hue)
                            x.ratio?.let { Text(" %.2f×BW".format(it), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.fillMaxWidth()) {
                            repeat(6) { i ->
                                Box(Modifier.weight(1f).height(8.dp).clip(RoundedCornerShape(50))
                                    .background(when { i < step -> hue.copy(alpha = 0.5f); i == step -> hue; else -> MaterialTheme.colorScheme.surfaceContainerHighest }))
                            }
                        }
                        val next = when {
                            x.nextLevel != null && x.toGo != null -> "+${"%,d".format(x.toGo)} lb e1RM → ${x.nextLevel}"
                            step == 5 -> "Top level"
                            else -> null
                        }
                        val line = listOfNotNull(next, x.related?.let { "from your $it" }).joinToString(" · ")
                        if (line.isNotEmpty()) Text(line, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                if (s.score != null) {
                    HorizontalDivider()
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text("Score over time", style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                        s.trendChange?.let { Text((if (it >= 0) "+" else "") + "$it since you started", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    }
                    Text("${s.level ?: ""} · ${s.score}/100 now", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    if (s.trend.size > 1) {
                        val line = MaterialTheme.colorScheme.primary
                        Canvas(Modifier.fillMaxWidth().height(120.dp).testTag("progress_strength_chart")) {
                            val w = size.width; val h = size.height
                            fun y(v: Int) = h - 4f - v.coerceIn(0, 100) / 100f * (h - 8f)
                            s.bands.forEachIndexed { i, b -> if (b.to > b.from) drawRect(LEVEL_HUE[i.coerceIn(0, 5)].copy(alpha = 0.12f), Offset(0f, y(b.to)), Size(w, y(b.from) - y(b.to))) }
                            val pts = s.trend.mapIndexed { i, p -> Offset(8f + i * (w - 16f) / (s.trend.size - 1), y(p.score)) }
                            val path = Path().apply { moveTo(pts[0].x, pts[0].y); pts.drop(1).forEach { lineTo(it.x, it.y) } }
                            drawPath(path, line, style = Stroke(width = 2.5.dp.toPx(), join = StrokeJoin.Round))
                            drawCircle(line, 4.5.dp.toPx(), pts.last())
                        }
                        Row { s.bands.filter { it.to > it.from }.forEachIndexed { i, b -> Text(b.name, style = MaterialTheme.typography.labelSmall, color = LEVEL_HUE[i], modifier = Modifier.weight(1f)) } }
                    } else Text("The line starts after your next workout with these lifts.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    TextButton(onClick = onOpenStrengthStandards, contentPadding = PaddingValues(0.dp), modifier = Modifier.testTag("progress_strength_all")) { Text("See every lift and equipment") }
                    Text("Each band is a level. Your score, 0 to 100, is how your best estimated 1RMs compare with strength standards for your bodyweight: untrained at 0, elite near 100.",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
    sharing?.let { ShareCardSheet(it) { sharing = null } }
}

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
import io.github.extracteddeath.pursuitiron.model.PursuitSeedData
import androidx.compose.material.icons.rounded.MilitaryTech
import io.github.extracteddeath.pursuitiron.ui.components.CircularScoreRing
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveBadgeShape
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.MorphingShapeBadge
import io.github.extracteddeath.pursuitiron.ui.components.SegmentedPillBar
import io.github.extracteddeath.pursuitiron.ui.components.SparklineCanvas
import io.github.extracteddeath.pursuitiron.engine.currentWeek
import io.github.extracteddeath.pursuitiron.engine.muscleVolumes
import io.github.extracteddeath.pursuitiron.engine.volumePoints
import io.github.extracteddeath.pursuitiron.ui.components.VolumeUnavailableCard
import io.github.extracteddeath.pursuitiron.ui.components.WeeklySetsVolumeCard
import iron.shared.PlanWeek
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
    onSelectSubTab: (ProgressSubTab) -> Unit,
    onSelectPrFilter: (PrType?) -> Unit,
    onOpenBodyweightSheet: () -> Unit,
    onOpenStrengthStandards: () -> Unit,
    onInspectExercise: (String) -> Unit,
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
                    },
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
                                        uiState = uiState,
                                        onOpenStrengthStandards = onOpenStrengthStandards,
                                    )
                                    PrVaultSection(
                                        events = uiState.prEvents,
                                        selectedFilter = uiState.prFilterType,
                                        onSelectFilter = onSelectPrFilter,
                                        onInspectExercise = onInspectExercise,
                                    )
                                }
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(16.dp),
                                ) {
                                    LiftTrendsSection(
                                        trends = PursuitSeedData.liftTrends,
                                        onInspectExercise = onInspectExercise,
                                    )
                                    WorkingSetsPerWeekCard(engineWeeks)
                                }
                            }
                        }
                    } else {
                        item {
                            ClubAndStrengthCard(
                                uiState = uiState,
                                onOpenStrengthStandards = onOpenStrengthStandards,
                            )
                        }
                        item {
                            PrVaultSection(
                                events = uiState.prEvents,
                                selectedFilter = uiState.prFilterType,
                                onSelectFilter = onSelectPrFilter,
                                onInspectExercise = onInspectExercise,
                            )
                        }
                        item {
                            LiftTrendsSection(
                                trends = PursuitSeedData.liftTrends,
                                onInspectExercise = onInspectExercise,
                            )
                        }
                        item {
                            WorkingSetsPerWeekCard(engineWeeks)
                        }
                    }
                }

                ProgressSubTab.Volume -> {
                    item {
                        WorkingSetsPerWeekCard(engineWeeks)
                    }
                    item {
                        val week = engineWeeks.currentWeek()
                        if (week != null) WeeklySetsVolumeCard(
                            title = "Weekly sets by muscle",
                            subtitle = "Direct · Credited",
                            volumes = week.muscleVolumes(),
                            showTodaySplit = false,
                            footerText = "Planned for week ${week.week}. Tick = the week's minimum. Credited sets come from other lifts.",
                        )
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
                                        Text("Bodyweight trend", style = MaterialTheme.typography.titleLarge)
                                        Text(
                                            text = "%.1f lb".format(latest?.weightLbs ?: uiState.bodyweightLbs.toFloat()),
                                            style = MonoStatLarge,
                                            color = MaterialTheme.colorScheme.primary,
                                        )
                                    }
                                    ExpressiveChipBadge(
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
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text("Recent weigh-ins", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(bottom = 6.dp))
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
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            uiState.planDays.filter { it.isDone }.reversed().forEach { day ->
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
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Column {
                                            Text("${day.dayName} Dec ${day.dateNum} · ${day.title}", style = MaterialTheme.typography.titleMedium)
                                            Text(
                                                text = "${day.liftsCount} lifts · ${day.setsCount} sets · ${day.durationMin} min · ${uiState.activeGym.name}",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
                                        }
                                        val extended = LocalPursuitColors.current
                                        ExpressiveChipBadge(
                                            text = "Logged",
                                            containerColor = extended.successContainer,
                                            contentColor = extended.onSuccessContainer,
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

@Composable
private fun ClubAndStrengthCard(
    uiState: PursuitUiState,
    onOpenStrengthStandards: () -> Unit,
) {
    val bigThreeProfiles = remember(uiState.recordProfiles) {
        val sq = uiState.recordProfiles.values.find { it.exerciseName.contains("Squat", ignoreCase = true) }
        val bp = uiState.recordProfiles.values.find { it.exerciseName.contains("Bench", ignoreCase = true) && !it.exerciseName.contains("Incline", ignoreCase = true) }
        val dl = uiState.recordProfiles.values.find { it.exerciseName.contains("Deadlift", ignoreCase = true) && !it.exerciseName.contains("Romanian", ignoreCase = true) }
        Triple(sq, bp, dl)
    }
    val heaviestTotal = (bigThreeProfiles.first?.heaviestWeightLbs ?: 265) +
        (bigThreeProfiles.second?.heaviestWeightLbs ?: 205) +
        (bigThreeProfiles.third?.heaviestWeightLbs ?: 335)
    val estimatedTotal = (bigThreeProfiles.first?.bestE1rmLbs ?: 320) +
        (bigThreeProfiles.second?.bestE1rmLbs ?: 245) +
        (bigThreeProfiles.third?.bestE1rmLbs ?: 410)
    val pct = (estimatedTotal / 1000f).coerceIn(0f, 1f)
    val weakest = uiState.computedStrengthStandards.minByOrNull { it.progressFraction }

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.primaryContainer,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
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
                        text = "%,d lb".format(estimatedTotal),
                        style = MonoStatLarge,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                    )
                    Text(
                        text = "Estimated from Squat + Bench + Deadlift e1RM\nHeaviest logged singles/reps: %,d lb".format(heaviestTotal),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                    )
                }
            }

            Surface(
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
                        text = "${uiState.computedStrengthScore}",
                        style = MonoStatMedium,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Strength Score · ${uiState.computedStrengthTier}",
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        Text(
                            text = weakest?.let { "${it.name} is the weakest pattern" } ?: "Tap to view all ratios",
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
@Composable
private fun PrVaultSection(
    events: List<PrEvent>,
    selectedFilter: PrType?,
    onSelectFilter: (PrType?) -> Unit,
    onInspectExercise: (String) -> Unit,
) {
    val extended = LocalPursuitColors.current
    val filtered = remember(events, selectedFilter) {
        if (selectedFilter == null) events else events.filter { it.type == selectedFilter }
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("PR Vault", style = MaterialTheme.typography.titleMedium)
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
            items(PrType.entries) { type ->
                val selected = selectedFilter == type
                FilterChip(
                    selected = selected,
                    onClick = { onSelectFilter(if (selected) null else type) },
                    label = { Text(type.shortBadge, style = MaterialTheme.typography.labelSmall) },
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
                    text = "No ${selectedFilter?.label?.lowercase() ?: "PR"} records logged yet. Complete a working set to add one.",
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
    }
}

@Composable
private fun LiftTrendsSection(
    trends: List<LiftTrend>,
    onInspectExercise: (String) -> Unit,
) {
    val extended = LocalPursuitColors.current
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Lift trends", style = MaterialTheme.typography.titleMedium)

        Surface(
            shape = MaterialTheme.shapes.large,
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(vertical = 6.dp)) {
                trends.forEach { trend ->
                    val statusColor = when (trend.status) {
                        "Progressing" -> extended.successAccent
                        "Plateau" -> extended.amberAccent
                        else -> MaterialTheme.colorScheme.onSurfaceVariant
                    }
                    val statusBg = when (trend.status) {
                        "Progressing" -> extended.successContainer
                        "Plateau" -> extended.amberContainer
                        else -> MaterialTheme.colorScheme.surfaceVariant
                    }
                    val statusFg = when (trend.status) {
                        "Progressing" -> extended.onSuccessContainer
                        "Plateau" -> extended.onAmberContainer
                        else -> MaterialTheme.colorScheme.onSurfaceVariant
                    }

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
                                lineColor = statusColor,
                                modifier = Modifier
                                    .width(56.dp)
                                    .height(26.dp),
                            )
                            ExpressiveChipBadge(
                                text = trend.status,
                                containerColor = statusBg,
                                contentColor = statusFg,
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
            text = "Tap any lift to view full e1RM history. Deload and shortened weeks are excluded.",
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
    val deltaStr = when {
        ahead -> "planned"
        delta == 0 -> "on plan"
        delta > 0 -> "+$delta vs plan"
        else -> "$delta vs plan"
    }
    val deltaBg = if (ahead) MaterialTheme.colorScheme.surfaceContainerHigh else if (delta >= 0) extended.successContainer else extended.amberContainer
    val deltaFg = if (ahead) MaterialTheme.colorScheme.onSurfaceVariant else if (delta >= 0) extended.onSuccessContainer else extended.onAmberContainer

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
                Text("Working sets per week", style = MaterialTheme.typography.titleMedium)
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
                            .testTag("volume_week_bar_$idx"),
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

// Pursuit Iron — ui/screens/PlanScreen.kt
//
// Plan tab: week selector, day cards and entry points to the editor, switcher,
// builder, templates and coach review.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import android.content.Intent
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.GridView
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.UnfoldMore
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.model.PlanDayItem
import io.github.extracteddeath.pursuitiron.model.TrainingProgram
import androidx.compose.material.icons.filled.Edit
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveBadgeShape
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveSplitActionButton
import io.github.extracteddeath.pursuitiron.ui.components.MorphingShapeBadge
import io.github.extracteddeath.pursuitiron.ui.components.SplitMenuAction
import io.github.extracteddeath.pursuitiron.ui.components.WavyExpressiveProgressBar
import io.github.extracteddeath.pursuitiron.engine.ScheduleText
import io.github.extracteddeath.pursuitiron.engine.currentWeek
import io.github.extracteddeath.pursuitiron.engine.muscleVolumes
import io.github.extracteddeath.pursuitiron.engine.planDay
import io.github.extracteddeath.pursuitiron.ui.components.VolumeUnavailableCard
import io.github.extracteddeath.pursuitiron.ui.components.WeeklySetsVolumeCard
import iron.shared.PlanWeek
import iron.shared.ScheduleView
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState

@Composable
fun PlanScreen(
    uiState: PursuitUiState,
    engineWeeks: List<PlanWeek>,
    schedule: ScheduleView?,
    onOpenSchedule: () -> Unit,
    onSelectWeek: (Int) -> Unit,
    onSelectPlanDay: (String) -> Unit,
    onStartWorkout: () -> Unit,
    onOpenProgramEditor: () -> Unit,
    onOpenCoachReview: () -> Unit,
    onOpenProgramSwitcher: () -> Unit,
    onOpenProgramBuilder: () -> Unit,
    onOpenTemplates: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val activeProgram = uiState.activeProgram
    // The engine's weeks when it built this program: open on the current one,
    // any other can be browsed. Otherwise the program's own days, without volume.
    val linked = engineWeeks.isNotEmpty()
    val weekCount = if (linked) engineWeeks.size else activeProgram.constraints.blockWeeks.coerceIn(4, 8)
    var browsedWeek by rememberSaveable(activeProgram.id) { mutableStateOf<Int?>(null) }
    val weekNumber = (if (linked) browsedWeek ?: engineWeeks.currentWeek()?.week ?: 1 else uiState.selectedWeek).coerceIn(1, weekCount)
    val shownWeek = engineWeeks.getOrNull(weekNumber - 1)
    val planDays = shownWeek?.days?.mapIndexed { i, d -> d.planDay(i, schedule?.today?.takeIf { schedule.fixed }) } ?: uiState.planDays
    val selectedDay = planDays.find { it.id == uiState.selectedPlanDayId } ?: planDays.find { it.isToday } ?: planDays.first()
    val phaseLabel = (shownWeek?.phase ?: activeProgram.phases.getOrNull(activeProgram.currentBlock - 1)?.name ?: activeProgram.goal.label).uppercase()
    val isFlexible = if (linked) schedule?.fixed != true else activeProgram.constraints.flexibleSchedule || uiState.trainingPrefs.flexibleSchedule
    val weekHeading = if (isFlexible && !linked) "FLEXIBLE ROTATION · $phaseLabel" else "$phaseLabel · WEEK $weekNumber"
    val extended = LocalPursuitColors.current

    BoxWithConstraints(modifier = modifier.fillMaxSize()) {
        val isWide = maxWidth >= 680.dp

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 112.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            item {
                PlanTopHeader(
                    program = activeProgram,
                    savedCount = uiState.savedPrograms.size,
                    onSwitchProgram = onOpenProgramSwitcher,
                    onNewProgram = onOpenProgramBuilder,
                    onOpenTemplates = onOpenTemplates,
                    onOptimize = onOpenCoachReview,
                    onEditProgram = onOpenProgramEditor,
                )
            }

            if (activeProgram.phases.isNotEmpty()) {
                item {
                    Surface(
                        shape = MaterialTheme.shapes.large,
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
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
                                    text = "CYCLE ROADMAP · ${activeProgram.phases.sumOf { it.weeks }} WKS",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                if (activeProgram.constraints.deloadAtEndOfBlock) {
                                    ExpressiveChipBadge(
                                        text = "+Deload",
                                        containerColor = extended.amberContainer,
                                        contentColor = extended.onAmberContainer,
                                    )
                                }
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                activeProgram.phases.forEachIndexed { idx, phase ->
                                    val isCurrent = idx == (activeProgram.currentBlock - 1).coerceIn(0, activeProgram.phases.lastIndex)
                                    Surface(
                                        shape = RoundedCornerShape(14.dp),
                                        color = if (isCurrent) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerHigh,
                                        border = if (isCurrent) BorderStroke(1.dp, MaterialTheme.colorScheme.primary) else null,
                                        modifier = Modifier.weight(phase.weeks.toFloat().coerceAtLeast(1f)),
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 8.dp),
                                            horizontalAlignment = Alignment.CenterHorizontally,
                                        ) {
                                            Text(
                                                text = phase.name,
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = if (isCurrent) FontWeight.Bold else FontWeight.Medium,
                                                color = if (isCurrent) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface,
                                                maxLines = 1,
                                            )
                                            Text(
                                                text = "${phase.weeks}w",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = if (isCurrent) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
                                        }
                                    }
                                }
                            }
                            WavyExpressiveProgressBar(
                                progress = (weekNumber.toFloat() / weekCount.coerceAtLeast(1)).coerceIn(0f, 1f),
                                height = 10.dp,
                                activeColor = MaterialTheme.colorScheme.primary,
                                trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
                                modifier = Modifier.padding(top = 4.dp),
                            )
                        }
                    }
                }
            }

            item {
                WeekSelectorRow(
                    selectedWeek = weekNumber,
                    weekCount = weekCount,
                    weeks = engineWeeks,
                    onSelectWeek = { if (linked) browsedWeek = it else onSelectWeek(it) },
                )
            }

            if (isWide) {
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(16.dp),
                        verticalAlignment = Alignment.Top,
                    ) {
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    text = weekHeading,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                if (shownWeek != null) {
                                    ExpressiveChipBadge(
                                        text = "${shownWeek.done}/${shownWeek.planned} sets",
                                        containerColor = if (shownWeek.done >= shownWeek.planned) extended.successContainer else extended.amberContainer,
                                        contentColor = if (shownWeek.done >= shownWeek.planned) extended.onSuccessContainer else extended.onAmberContainer,
                                    )
                                }
                            }
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                planDays.forEachIndexed { idx, day ->
                                    PlanDayCompactRow(
                                        day = day,
                                        selected = selectedDay.id == day.id,
                                        flexibleMode = isFlexible,
                                        queueIndex = idx + 1,
                                        index = idx,
                                        count = planDays.size,
                                        onClick = { onSelectPlanDay(day.id) },
                                    )
                                }
                            }
                            if (!linked) RoutinesRow(onStartRoutine = onStartWorkout)
                        }

                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(16.dp),
                        ) {
                            val selectedIdx = planDays.indexOfFirst { it.id == selectedDay.id }.coerceAtLeast(0)
                            SelectedDayDetailCard(
                                day = selectedDay,
                                flexibleMode = isFlexible,
                                queueIndex = selectedIdx + 1,
                                canStart = !linked || selectedDay.isToday,
                                onStartWorkout = onStartWorkout,
                            )
                            if (shownWeek == null) VolumeUnavailableCard() else WeeklySetsVolumeCard(
                                title = "Weekly sets",
                                subtitle = "Direct · Credited",
                                volumes = shownWeek.muscleVolumes(),
                                showTodaySplit = false,
                                footerText = "Planned for week $weekNumber. Tick = the week's minimum. Credited sets come from other lifts.",
                            )
                            ScheduleCard(schedule, onOpenSchedule)
                        }
                    }
                }
            } else {
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = weekHeading,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        if (shownWeek != null) {
                            ExpressiveChipBadge(
                                text = "${shownWeek.done}/${shownWeek.planned} sets",
                                containerColor = if (shownWeek.done >= shownWeek.planned) extended.successContainer else extended.amberContainer,
                                contentColor = if (shownWeek.done >= shownWeek.planned) extended.onSuccessContainer else extended.onAmberContainer,
                            )
                        }
                    }
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        planDays.forEachIndexed { idx, day ->
                            if (selectedDay.id == day.id) {
                                SelectedDayDetailCard(
                                    day = day,
                                    flexibleMode = isFlexible,
                                    queueIndex = idx + 1,
                                    canStart = !linked || selectedDay.isToday,
                                onStartWorkout = onStartWorkout,
                                )
                            } else {
                                PlanDayCompactRow(
                                    day = day,
                                    selected = false,
                                    flexibleMode = isFlexible,
                                    queueIndex = idx + 1,
                                    index = idx,
                                    count = planDays.size,
                                    onClick = { onSelectPlanDay(day.id) },
                                )
                            }
                        }
                    }
                }

                item {
                    if (shownWeek == null) VolumeUnavailableCard() else WeeklySetsVolumeCard(
                        title = "Weekly sets",
                        subtitle = "Direct · Credited",
                        volumes = shownWeek.muscleVolumes(),
                        showTodaySplit = false,
                        footerText = "Planned for week $weekNumber. Tick = the week's minimum. Credited sets come from other lifts.",
                    )
                }

                if (!linked) item {
                    RoutinesRow(onStartRoutine = onStartWorkout)
                }

                item {
                    TemplatesAndBuilderPromoCard(
                        onOpenTemplates = onOpenTemplates,
                        onOpenBuilder = onOpenProgramBuilder,
                    )
                }

                item {
                    ScheduleCard(schedule, onOpenSchedule)
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PlanTopHeader(
    program: TrainingProgram,
    savedCount: Int,
    onSwitchProgram: () -> Unit,
    onNewProgram: () -> Unit,
    onOpenTemplates: () -> Unit,
    onEditProgram: () -> Unit,
    onOptimize: () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "Plan",
                style = MaterialTheme.typography.displayLarge,
                color = MaterialTheme.colorScheme.onBackground,
            )
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                val context = LocalContext.current
                val haptics = rememberPursuitHaptics()
                val shareProgram: () -> Unit = {
                    val shareText = buildString {
                        appendLine("${program.name} — ${program.split.label}")
                        appendLine("${program.durationWeeks} weeks · ${program.dayDrafts.size} days/wk · Block ${program.currentBlock}")
                        if (program.phases.isNotEmpty()) {
                            appendLine("Phases: ${program.phases.joinToString(" → ") { "${it.name} (${it.weeks}w)" }}")
                        }
                        program.dayDrafts.forEach { day ->
                            appendLine("• ${day.name}: ${day.exercises.take(4).joinToString(", ") { "${it.name} (${it.prescriptionLabel})" }}")
                        }
                    }
                    val intent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_SUBJECT, "${program.name} program")
                        putExtra(Intent.EXTRA_TEXT, shareText.trim())
                    }
                    context.startActivity(Intent.createChooser(intent, "Share program"))
                }
                ExpressiveSplitActionButton(
                    label = "Edit",
                    leadingIcon = Icons.Filled.Edit,
                    onPrimaryClick = onEditProgram,
                    primaryTestTag = "plan_edit_program_button",
                    menuTestTag = "plan_edit_split_menu_button",
                    containerColor = MaterialTheme.colorScheme.primaryContainer,
                    contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                    menuActions = listOf(
                        SplitMenuAction(
                            label = "Switch program",
                            icon = Icons.Filled.UnfoldMore,
                            testTag = "plan_split_switch",
                            onClick = onSwitchProgram,
                        ),
                        SplitMenuAction(
                            label = "New cycle",
                            icon = Icons.Filled.Add,
                            testTag = "plan_split_new",
                            onClick = onNewProgram,
                        ),
                        SplitMenuAction(
                            label = "Templates",
                            icon = Icons.Filled.GridView,
                            testTag = "plan_split_templates",
                            onClick = onOpenTemplates,
                        ),
                        SplitMenuAction(
                            label = "Share plan",
                            icon = Icons.Filled.Share,
                            testTag = "plan_share_program_button",
                            onClick = {
                                haptics.tick()
                                shareProgram()
                            },
                        ),
                    ),
                )
                OutlinedButton(
                    onClick = onOptimize,
                    shape = RoundedCornerShape(50),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                    modifier = Modifier
                        .height(48.dp)
                        .testTag("plan_optimize_button"),
                ) {
                    Text("Optimize", style = MaterialTheme.typography.labelMedium)
                }
            }
        }

        // Active Program Switcher Card
        Surface(
            onClick = onSwitchProgram,
            shape = MaterialTheme.shapes.extraLarge,
            color = MaterialTheme.colorScheme.surfaceContainerLow,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier
                .fillMaxWidth()
                .testTag("plan_program_switcher_card"),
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
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = program.name,
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onBackground,
                        )
                        Text(
                            text = "${program.subtitle} · Block ${program.currentBlock}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        if (savedCount > 1) {
                            ExpressiveChipBadge(
                                text = "$savedCount saved",
                                containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                                contentColor = MaterialTheme.colorScheme.onSurface,
                            )
                        }
                        Icon(
                            imageVector = Icons.Filled.UnfoldMore,
                            contentDescription = "Switch program",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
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
            }
        }

        // Quick Actions: New cycle & Templates
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            OutlinedButton(
                onClick = onNewProgram,
                shape = RoundedCornerShape(50),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier
                    .weight(1f)
                    .height(48.dp)
                    .testTag("plan_new_program_button"),
            ) {
                Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                Text("  New cycle", style = MaterialTheme.typography.labelMedium)
            }
            OutlinedButton(
                onClick = onOpenTemplates,
                shape = RoundedCornerShape(50),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier
                    .weight(1f)
                    .height(48.dp)
                    .testTag("plan_templates_button"),
            ) {
                Icon(Icons.Filled.GridView, contentDescription = null, modifier = Modifier.size(16.dp))
                Text("  Templates", style = MaterialTheme.typography.labelMedium)
            }
        }
    }
}

@Composable
private fun TemplatesAndBuilderPromoCard(
    onOpenTemplates: () -> Unit,
    onOpenBuilder: () -> Unit,
) {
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
            Text("Program library", style = MaterialTheme.typography.titleMedium)
            Text(
                text = "Start from proven templates or generate a custom cycle with barbell caps, length pools, bodyweight & superset toggles.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Button(
                    onClick = onOpenTemplates,
                    shape = RoundedCornerShape(50),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("plan_promo_templates_button"),
                ) {
                    Text("Browse templates", style = MaterialTheme.typography.labelMedium)
                }
                OutlinedButton(
                    onClick = onOpenBuilder,
                    shape = RoundedCornerShape(50),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("plan_promo_builder_button"),
                ) {
                    Text("Build new", style = MaterialTheme.typography.labelMedium)
                }
            }
        }
    }
}

@Composable
private fun WeekSelectorRow(
    selectedWeek: Int,
    weekCount: Int,
    weeks: List<PlanWeek>,
    onSelectWeek: (Int) -> Unit,
) {
    val haptics = rememberPursuitHaptics()
    // Up to eight weeks share the width; a longer program scrolls.
    val scrolls = weekCount > 8
    Row(
        modifier = Modifier.fillMaxWidth().then(if (scrolls) Modifier.horizontalScroll(rememberScrollState()) else Modifier),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        (1..weekCount).forEach { week ->
            val selected = week == selectedWeek
            Surface(
                onClick = {
                    haptics.tick()
                    onSelectWeek(week)
                },
                shape = RoundedCornerShape(16.dp),
                color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface,
                border = if (!selected) BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant) else null,
                modifier = (if (scrolls) Modifier.width(48.dp) else Modifier.weight(1f))
                    .minimumInteractiveComponentSize()
                    .testTag("plan_week_$week"),
            ) {
                Column(
                    modifier = Modifier.padding(vertical = 10.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = "W$week",
                        style = MaterialTheme.typography.titleSmall,
                        color = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                        // One dot per training day, filled once it's done.
                        weeks.getOrNull(week - 1)?.days.orEmpty().map { it.done }.sortedDescending().forEach { filled ->
                            Box(
                                modifier = Modifier
                                    .size(5.dp)
                                    .clip(CircleShape)
                                    .background(
                                        when {
                                            selected && filled -> MaterialTheme.colorScheme.onPrimary
                                            selected -> MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.4f)
                                            filled -> MaterialTheme.colorScheme.primary
                                            else -> MaterialTheme.colorScheme.outline
                                        },
                                    ),
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PlanDayCompactRow(
    day: PlanDayItem,
    selected: Boolean,
    flexibleMode: Boolean = false,
    queueIndex: Int = 1,
    index: Int = 0,
    count: Int = 1,
    onClick: () -> Unit,
) {
    val badgeText = when {
        day.badge != null -> day.badge
        day.isDone -> "Done"
        day.isToday && flexibleMode -> "Next"
        day.isToday -> "Today"
        flexibleMode -> "Queued"
        else -> "Up next"
    }
    Surface(
        onClick = onClick,
        shape = if (selected) MaterialTheme.shapes.large else groupedCardShape(index, count, outer = 22.dp, inner = 6.dp),
        color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerLow,
        border = if (selected) BorderStroke(1.5.dp, MaterialTheme.colorScheme.primary) else null,
        modifier = Modifier
            .fillMaxWidth()
            .testTag("plan_day_${day.id}"),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            if (day.isToday && flexibleMode) {
                MorphingShapeBadge(
                    badgeShape = ExpressiveBadgeShape.Cookie9,
                    size = 42.dp,
                    containerColor = MaterialTheme.colorScheme.primary,
                    active = true,
                ) {
                    Text(
                        text = "$queueIndex",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.ExtraBold,
                        color = MaterialTheme.colorScheme.onPrimary,
                    )
                }
            } else {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier.width(38.dp),
                ) {
                    Text(
                        text = if (flexibleMode) "DAY" else day.dayName,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(
                        text = if (flexibleMode) "$queueIndex" else day.dateNum,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                }
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = day.title,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Text(
                    text = "${day.liftsCount} lifts · ${day.setsCount} sets · ${day.durationMin} min",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            ExpressiveChipBadge(
                text = badgeText,
                containerColor = if (day.isToday) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant,
                contentColor = if (day.isToday) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun SelectedDayDetailCard(
    day: PlanDayItem,
    flexibleMode: Boolean = false,
    queueIndex: Int = 1,
    canStart: Boolean = true,
    onStartWorkout: () -> Unit,
) {
    val badgeText = when {
        day.badge != null -> day.badge
        day.isDone -> "Done"
        day.isToday && flexibleMode -> "Next"
        day.isToday -> "Today"
        flexibleMode -> "Queued"
        else -> "Up next"
    }
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.primaryContainer,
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
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(
                            if (flexibleMode) "DAY" else day.dayName,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f),
                        )
                        Text(
                            if (flexibleMode) "$queueIndex" else day.dateNum,
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                        )
                    }
                    Column {
                        Text(day.title, style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onPrimaryContainer)
                        Text(
                            text = "${day.liftsCount} lifts · ${day.setsCount} sets · ${day.durationMin} min",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                        )
                    }
                }
                ExpressiveChipBadge(
                    text = badgeText,
                    containerColor = MaterialTheme.colorScheme.surface,
                    contentColor = MaterialTheme.colorScheme.onSurface,
                )
            }

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                day.previewLifts.forEach { (lift, prescription) ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            text = lift,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                        )
                        Text(
                            text = prescription,
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                        )
                    }
                }
            }

            // The engine runs sessions in order, so only the next one can start.
            if (canStart) Button(
                onClick = onStartWorkout,
                shape = RoundedCornerShape(50),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp)
                    .testTag("plan_start_workout_button"),
            ) {
                Text(
                    if (flexibleMode && day.isToday) "Start next session" else "Start workout",
                    style = MaterialTheme.typography.labelLarge,
                )
            }
        }
    }
}

@Composable
private fun RoutinesRow(onStartRoutine: () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text("Routines", style = MaterialTheme.typography.titleMedium)
            Text("Outside the plan", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            RoutineQuickCard("Arm pump", "4 lifts · ~25 min", onStartRoutine, Modifier.weight(1f), "routine_arm_pump")
            RoutineQuickCard("Hotel gym", "5 lifts · dumbbells only", onStartRoutine, Modifier.weight(1f), "routine_hotel_gym")
        }
    }
}

@Composable
private fun RoutineQuickCard(
    title: String,
    subtitle: String,
    onStart: () -> Unit,
    modifier: Modifier,
    tag: String,
) {
    Surface(
        modifier = modifier,
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Column {
                Text(title, style = MaterialTheme.typography.titleMedium)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Button(
                onClick = onStart,
                shape = RoundedCornerShape(50),
                contentPadding = PaddingValues(horizontal = 18.dp, vertical = 8.dp),
                modifier = Modifier.testTag(tag),
            ) {
                Text("Start", style = MaterialTheme.typography.labelMedium)
            }
        }
    }
}

@Composable
private fun ScheduleCard(schedule: ScheduleView?, onOpen: () -> Unit) {
    Surface(
        onClick = onOpen,
        enabled = schedule != null,
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth().testTag("plan_schedule_card"),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Schedule", style = MaterialTheme.typography.titleMedium)
                if (schedule != null) Text(ScheduleText.summary(schedule), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Text(
                text = if (schedule == null) "Create a program to schedule its workouts." else "Change training days, or move and skip workouts.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

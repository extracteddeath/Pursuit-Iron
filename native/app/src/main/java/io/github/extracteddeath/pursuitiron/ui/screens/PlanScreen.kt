// Pursuit Iron — ui/screens/PlanScreen.kt
//
// Plan tab: week selector, day cards and entry points to the editor, switcher,
// builder, templates and coach review.

package io.github.extracteddeath.pursuitiron.ui.screens

import io.github.extracteddeath.pursuitiron.ui.LocalEffortScale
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
import androidx.compose.material.icons.filled.Info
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
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.ui.components.chosen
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
    /** The engine's Program detail for the main lift at that index, as the web shows it. */
    programDetail: suspend (Int) -> iron.shared.ProgramDetail? = { null },
    /** The engine's calls for lifts the lifter adds to a day (web: Program editor › Add your own lift); null hides it. */
    ownLifts: OwnLiftHost? = null,
    onOwnLiftSaved: (String) -> Unit = {},
    modifier: Modifier = Modifier,
) {
    if (!uiState.hasProgram) {
        Column(modifier = modifier.fillMaxSize().padding(horizontal = 20.dp, vertical = 16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Text("Plan", style = MaterialTheme.typography.displayLarge, modifier = Modifier.asHeading(), color = MaterialTheme.colorScheme.onBackground)
            NoProgramCard(onOpenProgramBuilder, onOpenTemplates)
        }
        return
    }
    val activeProgram = uiState.activeProgram
    // The engine's weeks when it built this program: open on the current one,
    // any other can be browsed. Otherwise the program's own days, without volume.
    val linked = engineWeeks.isNotEmpty()
    if (!linked && uiState.planDays.isEmpty()) {
        // Only the engine plans a program's days, as on the web: until it holds this one, there are none to show.
        val refused = uiState.activeProgramId in uiState.engineRefused
        Column(modifier = modifier.fillMaxSize().padding(horizontal = 20.dp, vertical = 16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Text("Plan", style = MaterialTheme.typography.displayLarge, modifier = Modifier.asHeading(), color = MaterialTheme.colorScheme.onBackground)
            Text(activeProgram.name, style = MaterialTheme.typography.titleLarge, modifier = Modifier.asHeading(), color = MaterialTheme.colorScheme.onBackground)
            Text(
                if (refused) "The engine can't build this program from its settings. Create a program it can build, or pick another of yours."
                else "The engine is setting this program up. Its weeks show here once it's ready.",
                style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.testTag("plan_not_in_engine"),
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = onOpenProgramSwitcher) { Text("Your programs") }
                OutlinedButton(onClick = onOpenProgramBuilder) { Text("Create a program") }
            }
        }
        return
    }
    val weekCount = if (linked) engineWeeks.size else activeProgram.constraints.blockWeeks.coerceIn(4, 8)
    var browsedWeek by rememberSaveable(activeProgram.id) { mutableStateOf<Int?>(null) }
    var showDetails by rememberSaveable(activeProgram.id) { mutableStateOf(false) }
    var showOwnLifts by rememberSaveable(activeProgram.id) { mutableStateOf(false) }
    if (showDetails && engineWeeks.isNotEmpty()) {
        // Program details, from the engine's weeks, as the web's Plan menu opens them.
        EngineProgramDetailsSheet(
            programName = activeProgram.name,
            weeks = engineWeeks,
            unsaved = false,
            choices = io.github.extracteddeath.pursuitiron.model.ProgramVolumeEngine.howBuilt(activeProgram, engineWeeks.first().days.size).filter { it.first !in setOf("BLOCK", "DELOAD") },
            detail = programDetail,
            onDismiss = { showDetails = false },
        )
    }
    if (showOwnLifts && ownLifts != null && engineWeeks.isNotEmpty()) {
        val today = engineWeeks.currentWeek()?.days?.indexOfFirst { it.dayId == uiState.selectedPlanDayId }?.takeIf { it >= 0 } ?: 0
        OwnLiftsSheet(host = ownLifts, firstDay = today, onSaved = { showOwnLifts = false; onOwnLiftSaved(it) }, onDismiss = { showOwnLifts = false })
    }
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
                    shownWeek = shownWeek,
                    onDetails = if (linked) ({ showDetails = true }) else null,
                    onOwnLifts = if (linked && ownLifts != null) ({ showOwnLifts = true }) else null,
                    savedCount = uiState.savedPrograms.size,
                    onSwitchProgram = onOpenProgramSwitcher,
                    onNewProgram = onOpenProgramBuilder,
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
    /** The engine's week on show; null for a program it doesn't hold, which has no days to share. */
    shownWeek: PlanWeek?,
    /** Opens Program details; null for a program the engine doesn't hold. */
    onDetails: (() -> Unit)?,
    /** Opens Your own lifts; null for a program the engine doesn't hold. */
    onOwnLifts: (() -> Unit)? = null,
    savedCount: Int,
    onSwitchProgram: () -> Unit,
    onNewProgram: () -> Unit,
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
                style = MaterialTheme.typography.displayLarge, modifier = Modifier.asHeading(),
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
                        // What the engine plans, as Plan shows it: the phone keeps no days of its own.
                        appendLine(program.name)
                        if (shownWeek != null) {
                            appendLine("Week ${shownWeek.week} of ${program.durationWeeks} · ${shownWeek.phase} · ${shownWeek.days.size} days")
                            shownWeek.days.forEach { day ->
                                appendLine("• ${day.title}: ${day.preview.take(4).joinToString(", ") { (name, dose) -> "$name ($dose)" }}")
                            }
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
                    menuActions = listOfNotNull(
                        onDetails?.let {
                            SplitMenuAction(
                                label = "Program details",
                                icon = Icons.Filled.Info,
                                testTag = "plan_split_details",
                                onClick = it,
                            )
                        },
                        onOwnLifts?.let {
                            SplitMenuAction(
                                label = "Add your own lift",
                                icon = Icons.Filled.Add,
                                testTag = "plan_split_own_lifts",
                                onClick = it,
                            )
                        },
                        SplitMenuAction(
                            label = "Your programs",
                            icon = Icons.Filled.UnfoldMore,
                            testTag = "plan_split_switch",
                            onClick = onSwitchProgram,
                        ),
                        SplitMenuAction(
                            label = "Create a program",
                            icon = Icons.Filled.Add,
                            testTag = "plan_split_new",
                            onClick = onNewProgram,
                        ),
                        SplitMenuAction(
                            label = "Share program",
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
    // The engine's blocks over their weeks: each block's name sits above the
    // weeks it holds (web: the same bands over the week chips).
    val blocks = weeks.planBlocks().ifEmpty { listOf(PlanBlock(0, "", 1, weekCount, false)) }
    Row(
        modifier = Modifier.fillMaxWidth().then(if (scrolls) Modifier.horizontalScroll(rememberScrollState()) else Modifier),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        blocks.forEach { block ->
            val span = block.toWeek - block.fromWeek + 1
            Column(
                modifier = if (scrolls) Modifier else Modifier.weight(span.toFloat()),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                if (block.title.isNotEmpty()) {
                    Text(
                        text = if (span == 1 && block.n > 1) block.title else "Block ${block.n} · ${block.title}",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = if (block.current) FontWeight.Bold else FontWeight.Medium,
                        color = if (block.current) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        modifier = Modifier.testTag("plan_block_${block.n}"),
                    )
                    Box(Modifier.fillMaxWidth().height(3.dp).clip(RoundedCornerShape(2.dp))
                        .background(if (block.current) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant))
                }
                Row(modifier = if (scrolls) Modifier else Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    (block.fromWeek..block.toWeek).forEach { week ->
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
                            .testTag("plan_week_$week").chosen(selected),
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
        }
    }
}

/** A block of the engine's weeks: its number, title (the phase), first and last week, and whether it holds the current week. */
internal data class PlanBlock(val n: Int, val title: String, val fromWeek: Int, val toWeek: Int, val current: Boolean)

/** The engine's weeks grouped into their blocks, in order (shared-host planWeeks' blockId and phase). */
internal fun List<PlanWeek>.planBlocks(): List<PlanBlock> {
    val out = mutableListOf<PlanBlock>()
    forEach { w ->
        val last = out.lastOrNull()
        val same = last != null && w.blockId != null && w.blockId == this[last.toWeek - 1].blockId
        if (same) out[out.lastIndex] = last!!.copy(toWeek = w.week, current = last.current || w.current)
        else out += PlanBlock(out.size + 1, if (w.phase == "Recovery") "Deload" else w.phase, w.week, w.week, w.current)
    }
    return out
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
            .testTag("plan_day_${day.id}").chosen(selected),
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
                            text = LocalEffortScale.current.text(prescription),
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

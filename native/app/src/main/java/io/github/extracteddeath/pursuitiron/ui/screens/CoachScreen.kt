// Pursuit Iron — ui/screens/CoachScreen.kt
//
// Coach and the next-block review, drawn from the shared engine (EngineCoach.kt).
// The engine observes, drafts and refuses; these screens show it and send the
// lifter's answer back. A value the engine doesn't know shows as a dash.
@file:OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class, ExperimentalMaterial3ExpressiveApi::class)

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.material3.RadioButton
import androidx.compose.material3.TextButton
import androidx.compose.material3.FilterChip
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.engine.CoachText
import io.github.extracteddeath.pursuitiron.engine.DraftState
import io.github.extracteddeath.pursuitiron.engine.currentWeek
import io.github.extracteddeath.pursuitiron.engine.muscleVolumes
import io.github.extracteddeath.pursuitiron.engine.volumePoints
import io.github.extracteddeath.pursuitiron.model.WeeklyVolumePoint
import io.github.extracteddeath.pursuitiron.ui.components.AnimatedStatText
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.VolumeUnavailableCard
import io.github.extracteddeath.pursuitiron.ui.components.WavyExpressiveProgressBar
import io.github.extracteddeath.pursuitiron.ui.components.WeeklySetsVolumeCard
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.ui.components.called
import io.github.extracteddeath.pursuitiron.ui.components.chosen
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatMedium
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import iron.shared.CoachDraft
import io.github.extracteddeath.pursuitiron.model.MuscleFocusState
import io.github.extracteddeath.pursuitiron.model.MuscleGroupOption
import iron.shared.CoachView
import iron.shared.PlanWeek
import java.text.DateFormat
import java.util.Date

@Composable
fun CoachScreen(
    coach: CoachView?,
    engineWeeks: List<PlanWeek>,
    onBack: () -> Unit,
    onReview: () -> Unit,
    onSetAutoCoach: (Boolean) -> Unit,
    onSetSize: (String?) -> Unit,
    onSetFocus: (String) -> Unit,
    onSetPermission: (String, Boolean) -> Unit,
    onUndoDecision: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    CoachScaffold("Coach", Icons.AutoMirrored.Filled.ArrowBack, onBack, "coach_back_button", modifier) {
        if (coach == null) {
            item { CoachNote("Create a program to use Coach", "Coach reads the workouts you log for a program and drafts its next block.") }
            return@CoachScaffold
        }
        item { ModeCard(coach, onSetAutoCoach) }
        item { FocusCard(coach, onSetFocus) }
        item { NextDecisionCard(coach, onReview) }
        item { ObservedSection(coach) }
        if (engineWeeks.isNotEmpty()) {
            item { CoachVolumeTrendCard(points = engineWeeks.volumePoints(), current = engineWeeks.indexOf(engineWeeks.currentWeek())) }
        }
        item {
            val week = engineWeeks.currentWeek()
            if (week == null) VolumeUnavailableCard() else WeeklySetsVolumeCard(
                title = "Weekly sets",
                subtitle = "Direct · Credited",
                volumes = week.muscleVolumes(),
                showTodaySplit = false,
                footerText = "Planned for week ${week.week}. Tick = the week's minimum. Credited sets come from other lifts.",
            )
        }
        item { RulesCard() }
        // What Auto Coach may propose shows only in Auto Coach (Haiden's audit, Dec 29).
        if (coach.auto && coach.permissions.isNotEmpty()) item { PermissionsSection(coach, onSetPermission) }
        if (coach.sizes.isNotEmpty()) item { ChangeSizeSection(coach, onSetSize) }
        if (coach.history.isNotEmpty()) item { DecisionsSection(coach, onUndoDecision) }
    }
}

/** The next block's draft: approve it, decline it, or see why there isn't one. */
@Composable
fun CoachReviewScreen(
    coach: CoachView?,
    state: DraftState?,
    onDraft: (String?) -> Unit,
    /** The program's muscle focus now, and drafting around another. */
    focus: Map<MuscleGroupOption, MuscleFocusState>,
    onFocus: (Map<MuscleGroupOption, MuscleFocusState>) -> Unit,
    onClose: () -> Unit,
    onAnswer: (CoachDraft.Ready, Boolean) -> Unit,
    modifier: Modifier = Modifier,
) {
    LaunchedEffect(coach?.planId) { if (coach != null) onDraft(null) }
    CoachScaffold("Next block", Icons.Filled.Close, onClose, "coach_review_close", modifier) {
        val draft = state?.draft
        when {
            coach == null -> item { CoachNote("No next block", "Create a program first.") }
            draft == null || state.loading -> item {
                Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 24.dp)) {
                    CircularProgressIndicator(modifier = Modifier.size(28.dp))
                    Text("Drafting from your logged workouts", style = MaterialTheme.typography.bodyMedium)
                }
            }
            draft is CoachDraft.Unavailable -> {
                item { CoachNote("No draft yet", CoachText.unavailable(draft)) }
                if (coach.blockDone) item { MuscleFocusCard(focus, onFocus) }
            }
            draft is CoachDraft.Ready -> {
                if (coach.focusNote.isNotBlank()) item { CoachNote("Your focus", coach.focusNote) }
                item {
                    CoachNote(
                        "Block ${draft.block}: ${draft.phase}",
                        listOfNotNull("${draft.weeks} week${if (draft.weeks == 1) "" else "s"}", draft.days?.let { "$it days a week" }).joinToString(" · ") +
                            CoachText.reason(draft.reason)?.let { "\n$it" }.orEmpty() +
                            CoachText.phaseReason(draft.phaseReason)?.let { "\n$it" }.orEmpty() +
                            if (draft.reconsiders != null) "\nThis is the draft you declined." else "",
                    )
                }
                val declined = coach.declinedId
                if (declined != null && draft.reconsiders == null) item {
                    TextButton(onClick = { onDraft(declined) }, modifier = Modifier.testTag("coach_reopen_button")) { Text("Reopen the draft you declined") }
                }
                item {
                    CoachCard {
                        Text("What changes", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
                        if (draft.fromPhase != draft.phase) ChangeRow("Phase", "${draft.fromPhase} → ${draft.phase}")
                        if (draft.setsBefore != null && draft.setsAfter != null) ChangeRow("Weekly sets", "${draft.setsBefore} → ${draft.setsAfter}")
                        if (draft.added.isNotEmpty()) ChangeRow("Added", draft.added.joinToString(", "))
                        if (draft.removed.isNotEmpty()) ChangeRow("Removed", draft.removed.joinToString(", "))
                        if (draft.changed.isNotEmpty()) ChangeRow("Sets, reps or load adjusted", draft.changed.joinToString(", "))
                        if (draft.added.isEmpty() && draft.removed.isEmpty() && draft.changed.isEmpty()) ChangeRow("Exercises", "Unchanged")
                    }
                }
                if (draft.muscles.isNotEmpty()) item { DraftMusclesCard(coach.block, draft) }
                if (draft.reconsiders == null) item { MuscleFocusCard(focus, onFocus) }
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Button(onClick = { onAnswer(draft, true) }, modifier = Modifier.fillMaxWidth().height(52.dp).testTag("coach_approve_button")) { Text("Approve block ${draft.block}") }
                        OutlinedButton(onClick = { onAnswer(draft, false) }, modifier = Modifier.fillMaxWidth().height(52.dp).testTag("coach_decline_button")) { Text("Decline") }
                        Text(
                            "Workouts you've logged don't change. Declining is saved in your decisions and leaves the program as it is.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

private fun plain(n: Double) = if (n % 1.0 == 0.0) "${n.toInt()}" else "%.1f".format(n)

/** Weekly direct sets for every muscle, this block against the draft, as the web shows them. */
@Composable
private fun DraftMusclesCard(block: Int, draft: CoachDraft.Ready) = CoachCard {
    Column(modifier = Modifier.testTag("coach_draft_muscles"), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Weekly sets: block $block → block ${draft.block}", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
        draft.muscles.forEach { m ->
            val moved = m.before != m.after
            Row(modifier = Modifier.fillMaxWidth().testTag("coach_draft_muscle_${m.id}"), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(m.label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                Text(
                    if (moved) "${plain(m.before)} → ${plain(m.after)}" else plain(m.after),
                    style = MaterialTheme.typography.labelLarge, color = if (moved) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

/** More or less for each muscle in the next block, on the same split and days. */
@Composable
private fun MuscleFocusCard(focus: Map<MuscleGroupOption, MuscleFocusState>, onFocus: (Map<MuscleGroupOption, MuscleFocusState>) -> Unit) = CoachCard {
    var open by remember { mutableStateOf(false) }
    var picks by remember(focus) { mutableStateOf(MuscleGroupOption.split(focus)) }
    Text("Muscle focus", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
    Text("Draft this block again with more or less for the muscles you choose. Same split and days.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    if (!open) { OutlinedButton(onClick = { open = true }, modifier = Modifier.testTag("coach_change_focus")) { Text("Change muscle focus") }; return@CoachCard }
    MuscleGroupOption.choices.forEach { muscle ->
        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(muscle.label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
            listOf(MuscleFocusState.Reduce to "Less", MuscleFocusState.Normal to "Std", MuscleFocusState.Focus to "More").forEach { (state, label) ->
                androidx.compose.material3.FilterChip(selected = (picks[muscle] ?: MuscleFocusState.Normal) == state, onClick = { picks = picks + (muscle to state) }, label = { Text(label) })
            }
        }
    }
    Button(onClick = { onFocus(picks.filterValues { it != MuscleFocusState.Normal }) }, modifier = Modifier.fillMaxWidth().testTag("coach_draft_focus")) { Text("Draft with this focus") }
}

@Composable
private fun CoachScaffold(title: String, icon: ImageVector, onBack: () -> Unit, backTag: String, modifier: Modifier, content: LazyListScope.() -> Unit) {
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack, modifier = Modifier.testTag(backTag)) { Icon(icon, contentDescription = stringResource(R.string.cd_back)) }
                Text(title, style = MaterialTheme.typography.headlineMedium, modifier = Modifier.asHeading())
            }
        },
        modifier = modifier,
    ) { inner ->
        Box(modifier = Modifier.fillMaxSize().padding(inner), contentAlignment = Alignment.TopCenter) {
            LazyColumn(
                modifier = Modifier.fillMaxSize().widthIn(max = 720.dp),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
                content = content,
            )
        }
    }
}

@Composable
private fun CoachCard(content: @Composable ColumnScope.() -> Unit) {
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) { Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp), content = content) }
}

@Composable
private fun CoachNote(title: String, text: String) = CoachCard {
    Text(title, style = MaterialTheme.typography.titleLarge, modifier = Modifier.asHeading())
    Text(text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable
private fun ChangeRow(label: String, value: String) {
    Column {
        Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value, style = MaterialTheme.typography.bodyMedium)
    }
}

/** Guided or Auto Coach, with what each one does. */
@Composable
private fun ModeCard(coach: CoachView, onSetAutoCoach: (Boolean) -> Unit) = CoachCard {
    Text("Coaching mode", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
    ModeChoice("Guided", "Your program runs exactly as written. Coach shows how it's going and changes nothing.", !coach.auto, "coach_mode_guided") { if (coach.auto) onSetAutoCoach(false) }
    ModeChoice("Auto Coach", "When a block ends, Coach drafts the next one from your results. You approve it before anything changes.", coach.auto, "coach_mode_auto") { if (!coach.auto) onSetAutoCoach(true) }
    Text(
        "In both modes, your next weights and reps come from what you log.",
        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

@Composable
private fun ModeChoice(name: String, what: String, selected: Boolean, tag: String, onClick: () -> Unit) {
    Surface(
        onClick = onClick, shape = MaterialTheme.shapes.large,
        color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerHigh,
        modifier = Modifier.fillMaxWidth().testTag(tag).chosen(selected),
    ) {
        Row(modifier = Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            RadioButton(selected = selected, onClick = null)
            Column {
                Text(name, style = MaterialTheme.typography.titleSmall)
                Text(what, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
private fun NextDecisionCard(coach: CoachView, onReview: () -> Unit) = CoachCard {
    Text(
        "BLOCK ${coach.block} · ${coach.phase.uppercase()} · WEEK ${coach.week} OF ${coach.weeks}",
        style = MaterialTheme.typography.labelSmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    WavyExpressiveProgressBar(progress = if (coach.blockDone) 1f else (coach.week - 1f) / coach.weeks, height = 10.dp)
    val left = coach.remaining
    Text(
        when {
            coach.auto && coach.blockDone -> "Next block is ready to draft"
            left == null -> "Block in progress"
            else -> "$left workout${if (left == 1) "" else "s"} left in this block"
        },
        style = MaterialTheme.typography.titleLarge,
    )
    Text(
        when {
            !coach.auto -> "The rest of this program runs as written."
            coach.blockDone -> "Coach drafts it from the workouts you logged. Nothing changes until you approve it."
            else -> "Coach drafts the next block after the last workout."
        },
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    if (coach.auto && coach.blockDone) Button(onClick = onReview, modifier = Modifier.fillMaxWidth().height(48.dp).testTag("coach_review_button")) { Text("Review next block") }
}

/** What the engine goes by (coach-assessment, performance-records, coach-proposal-limits). None of it can be tuned yet. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun FocusCard(coach: CoachView, onSave: (String) -> Unit) = CoachCard {
    var draft by remember(coach.planId, coach.focusNote) { mutableStateOf(coach.focusNote) }
    Text("Block focus note", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
    androidx.compose.material3.OutlinedTextField(
        value = draft, onValueChange = { draft = it.take(120) },
        placeholder = { Text("e.g. Bring up upper chest and lockouts") },
        supportingText = { Text("Shown with your next block's draft. It doesn't change the plan.") },
        singleLine = true,
        modifier = Modifier.fillMaxWidth().testTag("coach_focus_input"),
    )
    if (draft.trim() != coach.focusNote) Button(onClick = { onSave(draft) }, modifier = Modifier.testTag("coach_focus_save")) { Text("Save focus") }
}

@Composable
private fun RulesCard() = CoachCard {
    Text("How Coach decides", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
    ChangeRow("Lighter week", "Suggested when at least 25% of comparable sets miss their reps, two training weeks in a row, on two or more lifts.")
    ChangeRow("Stalled lift", "Four comparable workouts of a lift with no gain.")
    ChangeRow("Never swapped", "Lifts you edited yourself, and your favorites.")
}

@Composable
private fun ObservedSection(coach: CoachView) {
    val o = coach.observed
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Planned vs observed", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            CoachStatTile(
                if (o == null) "—" else "${o.performed} / ${o.planned}",
                "sets done of the sets planned" + if (o != null && o.skippedSessions > 0) " · ${o.skippedSessions} skipped" else "",
                Modifier.weight(1f),
            )
            CoachStatTile(
                o?.rirDifference?.let { "%+.1f".format(it) } ?: "—",
                "reps in reserve against the plan, on average" + if (o != null && o.rirSets > 0) " · ${o.rirSets} sets" else "",
                Modifier.weight(1f),
            )
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            CoachStatTile(o?.records?.toString() ?: "—", "new records this block", Modifier.weight(1f))
            CoachStatTile(
                o?.hardMisses?.toString() ?: "—",
                "sets short of the rep range at full effort" + if (!o?.missWeeks.isNullOrEmpty()) " · weeks ${o!!.missWeeks.joinToString(" & ")}" else "",
                Modifier.weight(1f),
            )
        }
        CoachText.reason(o?.reason)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
    }
}

@Composable
private fun PermissionsSection(coach: CoachView, onSet: (String, Boolean) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("What Auto Coach may propose", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
        Text("You still approve every block. Logged workouts are never changed.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            coach.permissions.forEachIndexed { i, p ->
                val (title, detail) = CoachText.permissions[p.id] ?: (p.id to "")
                Surface(shape = groupedCardShape(i, coach.permissions.size, outer = 22.dp, inner = 6.dp), color = MaterialTheme.colorScheme.surfaceContainerLow, modifier = Modifier.fillMaxWidth()) {
                    Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                            Text(title, style = MaterialTheme.typography.titleSmall)
                            Text(detail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Switch(checked = p.on, onCheckedChange = { onSet(p.id, it) }, modifier = Modifier.testTag("coach_rule_${p.id}").called(title))
                    }
                }
            }
        }
    }
}

@Composable
private fun ChangeSizeSection(coach: CoachView, onSet: (String?) -> Unit) {
    val chosen = coach.sizes.find { it.id == coach.size }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("How much a block may change", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(selected = chosen == null, onClick = { if (chosen != null) onSet(null) }, label = { Text("No limit") }, modifier = Modifier.testTag("coach_size_none"))
            coach.sizes.forEach { size ->
                FilterChip(
                    selected = size == chosen,
                    onClick = { if (size != chosen) onSet(size.id) },
                    label = { Text(CoachText.sizes[size.id] ?: size.id) },
                    modifier = Modifier.testTag("coach_size_${size.id}"),
                )
            }
        }
        Text(
            if (chosen == null) "Every change still waits for your approval."
            else "Up to about ${chosen.percent}% of a muscle's weekly sets and ${chosen.swaps} exercise swap${if (chosen.swaps == 1) "" else "s"} per block." +
                (chosen.mainLiftSets?.let { " Main lifts change by $it set${if (it == 1) "" else "s"} at most." } ?: ""),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun DecisionsSection(coach: CoachView, onUndo: (String) -> Unit) {
    val dates = remember { DateFormat.getDateInstance(DateFormat.MEDIUM) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Decisions", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            coach.history.forEachIndexed { i, d ->
                Surface(
                    shape = groupedCardShape(i, coach.history.size, outer = 22.dp, inner = 6.dp),
                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                    modifier = Modifier.fillMaxWidth().testTag("coach_decision_${d.id}"),
                ) {
                    Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(CoachText.decision(d), style = MaterialTheme.typography.titleSmall)
                            d.at?.let { Text(dates.format(Date(it)), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        }
                        if (d.canUndo) OutlinedButton(onClick = { onUndo(d.id) }, modifier = Modifier.testTag("coach_undo_${d.id}")) { Text("Undo") }
                    }
                }
            }
        }
    }
}

@Composable
private fun CoachStatTile(value: String, subtitle: String, modifier: Modifier) {
    Surface(
        modifier = modifier,
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            AnimatedStatText(value, style = MonoStatMedium, color = MaterialTheme.colorScheme.onSurface)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
internal fun CoachVolumeTrendCard(
    points: List<WeeklyVolumePoint>,
    current: Int,
    modifier: Modifier = Modifier,
) {
    val haptics = rememberPursuitHaptics()
    var selectedIdx by remember(points) { mutableIntStateOf(current.coerceIn(0, points.lastIndex.coerceAtLeast(0))) }
    val selected = points.getOrNull(selectedIdx) ?: return
    val maxSets = remember(points) { points.maxOf { maxOf(it.plannedSets, it.actualSets) }.coerceAtLeast(1) }
    val completionPct = ((selected.actualSets.toFloat() / selected.plannedSets.coerceAtLeast(1)) * 100f).toInt()
    val primary = MaterialTheme.colorScheme.primary
    val track = MaterialTheme.colorScheme.surfaceContainerHighest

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
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text("Volume & adherence curve", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
                    Text("Tap a week to inspect planned vs actual sets", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                ExpressiveChipBadge(
                    text = "${selected.weekLabel} · $completionPct%",
                    containerColor = MaterialTheme.colorScheme.primaryContainer,
                    contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                )
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(106.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.Bottom,
            ) {
                points.forEachIndexed { idx, pt ->
                    val isSelected = idx == selectedIdx
                    val plannedFrac = (pt.plannedSets.toFloat() / maxSets).coerceIn(0.1f, 1f)
                    val actualFrac = (pt.actualSets.toFloat() / maxSets).coerceIn(0.08f, 1f)
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .clip(MaterialTheme.shapes.medium)
                            .clickable(role = Role.Button) {
                                haptics.tick()
                                selectedIdx = idx
                            }
                            .padding(vertical = 4.dp)
                            .testTag("coach_week_bar_${pt.weekLabel.lowercase()}").chosen(isSelected),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Row(
                            modifier = Modifier.height(72.dp),
                            horizontalArrangement = Arrangement.spacedBy(3.dp),
                            verticalAlignment = Alignment.Bottom,
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(width = 10.dp, height = (72 * plannedFrac).dp)
                                    .clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp))
                                    .background(track),
                            )
                            Box(
                                modifier = Modifier
                                    .size(width = 12.dp, height = (72 * actualFrac).dp)
                                    .clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp))
                                    .background(if (isSelected) primary else primary.copy(alpha = 0.52f)),
                            )
                        }
                        Text(
                            text = pt.weekLabel,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                            color = if (isSelected) primary else MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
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
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "${selected.weekLabel} · ${selected.phase}",
                        style = MaterialTheme.typography.titleSmall,
                    )
                    Text(
                        text = "${selected.actualSets} done / ${selected.plannedSets} planned",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

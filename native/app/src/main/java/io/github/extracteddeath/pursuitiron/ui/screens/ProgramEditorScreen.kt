// Pursuit Iron — ui/screens/ProgramEditorScreen.kt
//
// Edit program, as the web shows it (ui-next/screens/program-editor.js): a
// week's days, what each day trains, and each lift with its last set, its
// progression and its buttons. The view and every change are the shared
// engine's (iron/shared/SharedProgramEditor.kt). A change saves right away
// with Undo, for the rest of the block unless "this week only" is picked.
@file:OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.TrendingUp
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.activity.compose.BackHandler
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.ui.components.ReorderColumn
import io.github.extracteddeath.pursuitiron.ui.components.TermChips
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitViewModel
import iron.shared.DraftReview
import iron.shared.DraftWeeks
import iron.shared.EditorChange
import iron.shared.EditorDay
import iron.shared.EditorEquipment
import iron.shared.EditorHit
import iron.shared.EditorLift
import iron.shared.EditorMuscle
import iron.shared.EditorPlace
import iron.shared.LiftMoves
import iron.shared.LiftToAdd
import iron.shared.PairPicks
import iron.shared.ProgramEditor
import iron.shared.ProgressionChange
import iron.shared.SharedEngine
import iron.shared.SwapPicks
import iron.shared.changeProgramLifts
import iron.shared.moveProgramLift
import iron.shared.pairProgramLifts
import iron.shared.programLiftMoves
import iron.shared.programPairOptions
import iron.shared.programSwapOptions
import iron.shared.resetProgramTargets
import iron.shared.setMuscleSets
import iron.shared.setProgramTargets
import iron.shared.swapProgramLift
import iron.shared.unpairProgramLifts
import kotlinx.coroutines.launch

/** The engine for the editor. change runs one change, shows it with Undo when it saved, and answers what it came to. */
class ProgramEditorHost(
    val read: suspend (weekId: String?) -> ProgramEditor?,
    val change: suspend (suspend SharedEngine.() -> EditorChange) -> EditorChange,
    val swaps: suspend (EditorPlace) -> SwapPicks,
    val pairs: suspend (weekId: String, dayId: String, slotId: String?, wholeBlock: Boolean) -> PairPicks,
    val moves: suspend (weekId: String) -> LiftMoves,
    /** Opens the editor's draft: changes wait there until Save (editor-draft.mjs). */
    val start: suspend () -> Boolean = { false },
    val review: suspend () -> DraftReview? = { null },
    val save: suspend () -> EditorChange = { EditorChange("program_not_changed") },
    /** A muscle's week with other sets for some of its lifts, changing nothing. */
    val previewMuscle: suspend (EditorMuscle, Map<String, Int>) -> EditorMuscle? = { _, _ -> null },
)

private sealed interface EditorSheet {
    data class Targets(val lift: EditorLift) : EditorSheet
    data class Swap(val lift: EditorLift) : EditorSheet
    data class Progression(val lift: EditorLift) : EditorSheet
    data class More(val lift: EditorLift) : EditorSheet
    data class Pair(val first: String?) : EditorSheet
    /** [day] and [muscle] when a muscle's sheet asked for a lift. */
    data class Own(val day: String? = null, val muscle: EditorMuscle? = null, val replacing: String? = null) : EditorSheet
    /** The week's sets for one muscle. */
    data class Muscle(val key: String) : EditorSheet
    data object Moves : EditorSheet
    /** The draft's changes and what they do, before Save; [leaving] when Back was pressed with changes. */
    data class Review(val leaving: Boolean) : EditorSheet
}

private fun clock(s: Int) = "${s / 60}:${(s % 60).toString().padStart(2, '0')}"
private fun short(x: Double) = if (x == Math.floor(x)) x.toLong().toString() else x.toString()
private fun some(n: Int, one: String) = "$n $one${if (n == 1) "" else "s"}"

@Composable
fun ProgramEditorScreen(
    host: ProgramEditorHost,
    ownLifts: OwnLiftHost,
    /** Changes when the program does, so the page reads it again. */
    revision: Int,
    workoutOpen: Boolean,
    waiting: ProgressionChange?,
    progression: PursuitViewModel.EngineProgression?,
    onLoadProgression: (String) -> Unit,
    onChangeProgression: (ProgressionChange) -> Unit,
    onRemoveOwnLift: suspend (EditorLift) -> EditorChange,
    /** Bans the lift: it is swapped out of this program where the engine can, and left out of new ones. */
    onBanLift: (EditorLift) -> Unit = {},
    /** Changes waiting in the editor's draft, not saved yet; null with no draft open. */
    draftChanges: Int? = null,
    /** Drops the draft unsaved (Discard, or the editor closing). */
    onDiscardDraft: () -> Unit = {},
    onNotice: (String) -> Unit,
    onOpenLift: (String) -> Unit,
    // Null on a generated program (Haiden, Dec 30, "Hide it for now"): Change
    // anything rewrites it as one hand-written week. Any other lift is added as
    // the lifter's own, and the planned one left out under Move or remove lifts.
    onChangeAnything: (() -> Unit)?,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val scope = rememberCoroutineScope()
    var weekId by rememberSaveable { mutableStateOf<String?>(null) }
    var dayId by rememberSaveable { mutableStateOf<String?>(null) }
    var view by remember { mutableStateOf<ProgramEditor?>(null) }
    var missing by remember { mutableStateOf(false) }
    var sheet by remember { mutableStateOf<EditorSheet?>(null) }
    var busy by remember { mutableStateOf(false) }
    var problem by remember { mutableStateOf<String?>(null) }
    // The note sits over the lifts, so it comes into view when there is one.
    val list = rememberLazyListState()
    LaunchedEffect(problem) { if (problem != null) list.animateScrollToItem(0) }
    // Haiden, Dec 28: "While editing, there should be a review before saving". The
    // page reads the draft; a bar counts its changes; Review shows them before Save.
    var opened by remember { mutableStateOf(false) }
    // A draft already open (the screen made again, as on rotation) is kept.
    LaunchedEffect(Unit) { host.start(); opened = true }
    val pending = draftChanges ?: 0
    val back = { if (pending > 0) sheet = EditorSheet.Review(leaving = true) else onBack() }
    BackHandler(enabled = pending > 0) { sheet = EditorSheet.Review(leaving = true) }
    LaunchedEffect(weekId, revision, opened) { if (opened) host.read(weekId).let { if (it != null) view = it; missing = it == null && view == null } }
    // One change: do it, close the sheet, and say so here when a week stays as planned or nothing changed.
    val run: (suspend SharedEngine.() -> EditorChange) -> Unit = { change ->
        if (!busy) scope.launch {
            val before = view
            busy = true; problem = null
            val r = host.change(change)
            if (r.changed) host.read(weekId)?.let { view = it }
            busy = false; sheet = null
            problem = if (r.changed) r.keptText else r.why ?: "It wasn't saved. Try again."
            if (!r.changed) view = before
        }
    }
    // A refused swap says so on its row, so another can be picked.
    val swap: suspend (EditorPlace, String) -> String? = { at, id ->
        busy = true; problem = null
        val r = host.change { swapProgramLift(at, id) }
        if (r.changed) { host.read(weekId)?.let { view = it }; sheet = null }
        busy = false
        if (r.changed) null else r.why ?: "It wasn't saved. Try again."
    }
    val v = view
    val day = v?.days?.let { days -> days.find { it.dayId == dayId } ?: days.find { it.next } ?: days.firstOrNull() }
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = back, modifier = Modifier.testTag("editor_back")) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.cd_back)) }
                Column {
                    Text(v?.name ?: "Edit program", style = MaterialTheme.typography.headlineSmall, modifier = Modifier.asHeading(), maxLines = 1)
                    if (v != null) Text(if (v.weekInBlock > 0) "Block ${v.blocks.indexOf(v.block) + 1} · ${v.phase} · week ${v.weekInBlock} of ${v.blockWeeks}" else "${v.phase} · week ${v.week} of ${v.weeks.size}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        },
        bottomBar = {
            if (pending > 0) Surface(color = MaterialTheme.colorScheme.surfaceContainer, shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)) {
                Row(modifier = Modifier.fillMaxWidth().navigationBarsPadding().padding(start = 20.dp, end = 12.dp, top = 10.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(if (pending == 1) "1 change not saved" else "$pending changes not saved", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                    Button(onClick = { sheet = EditorSheet.Review(leaving = false) }, enabled = !busy, modifier = Modifier.heightIn(min = 44.dp).testTag("editor_review")) { Text("Review") }
                }
            }
        },
        modifier = modifier,
    ) { inner ->
        Box(modifier = Modifier.fillMaxSize().padding(inner), contentAlignment = Alignment.TopCenter) {
            if (v == null || day == null) {
                if (missing) Text("This program can't be read right now. Go back and open it again.", modifier = Modifier.padding(20.dp)) else LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                return@Box
            }
            val free = v.locked == null && !busy
            val at = { lift: EditorLift -> EditorPlace(v.weekId, day.dayId, lift.slotId) }
            LazyColumn(
                state = list,
                modifier = Modifier.fillMaxSize().widthIn(max = 720.dp).testTag("program_editor"),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 40.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                if (v.weeks.size > 1) item { Weeks(v) { weekId = it; problem = null } }
                if (v.muscles.isNotEmpty()) item { WeekMuscles(v) { problem = null; sheet = EditorSheet.Muscle(it) } }
                item {
                    Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        v.days.forEach { d -> SelectablePill(d.label, d.dayId == day.dayId, { dayId = d.dayId }, "editor_day_${d.n}") }
                    }
                }
                v.locked?.let { item { Notice { Text(it, style = MaterialTheme.typography.bodyMedium) } } }
                v.underWay?.let { item { Quiet("Week $it is under way. Its days still to come take the changes you make here.") } }
                problem?.let {
                    item {
                        Notice {
                            Text(it, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.testTag("editor_problem"))
                            OutlinedButton(onClick = { problem = null }) { Text("OK") }
                        }
                    }
                }
                item { DaySum(day) }
                if (busy) item { LinearProgressIndicator(modifier = Modifier.fillMaxWidth()) }
                if (day.hits.isNotEmpty()) item(key = "hits_${v.weekId}_${day.dayId}") { Hits(day.hits) }
                item {
                    ReorderColumn(
                        items = day.rows, id = { it.slotId }, name = { it.name }, movable = { free && it.can.move },
                        onMove = { from, to ->
                            val lift = day.rows[from]
                            val rows = day.rows.toMutableList().apply { add(to, removeAt(from)) }
                            val old = view
                            view = v.copy(days = v.days.map { if (it.dayId == day.dayId) it.copy(rows = rows) else it })
                            scope.launch {
                                busy = true; problem = null
                                val r = host.change { moveProgramLift(at(lift), to) }
                                if (r.changed) host.read(weekId)?.let { view = it }
                                busy = false
                                problem = if (r.changed) r.keptText else r.why
                                if (!r.changed) view = old
                            }
                        },
                    ) { i, lift, handle ->
                        LiftRow(
                            lift, i, day.rows.size, free, handle, onOpen = { sheet = EditorSheet.Targets(lift) }, onSwap = { sheet = EditorSheet.Swap(lift) },
                            onProgression = { onLoadProgression(lift.slotId); sheet = EditorSheet.Progression(lift) }, onMore = { sheet = EditorSheet.More(lift) },
                        )
                    }
                }
                item {
                    FilledTonalButton(onClick = { sheet = EditorSheet.Own() }, enabled = !v.workoutOpen && !busy, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp).testTag("editor_add_lift")) { Text("Add a lift to ${day.label}") }
                }
                day.equipment?.let { item { Equipment(it) } }
                item { Text("More changes", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(start = 4.dp)) }
                item {
                    val rows = listOfNotNull(
                        Triple("Pair two lifts", "Alternate their sets to save time", { if (free) sheet = EditorSheet.Pair(null) }),
                        if (v.moves) Triple("Move or remove lifts", "Changes that keep this block's volume", { if (free) sheet = EditorSheet.Moves }) else null,
                        onChangeAnything?.let { Triple("Change anything", "Any lift, day or order, saved as a new version", it) },
                    )
                    Links(rows)
                }
            }
        }
    }
    if (v == null || day == null) return
    val close = { sheet = null }
    val at = { lift: EditorLift -> EditorPlace(v.weekId, day.dayId, lift.slotId) }
    when (val open = sheet) {
        null -> Unit
        is EditorSheet.Targets -> TargetsSheet(open.lift, v, busy, onSwap = { sheet = EditorSheet.Swap(open.lift) },
            onProgression = { onLoadProgression(open.lift.slotId); sheet = EditorSheet.Progression(open.lift) },
            onReset = { run { resetProgramTargets(at(open.lift)) } }, onSave = { block, sets, reps, rir, rest -> run { setProgramTargets(at(open.lift), block, sets, reps, rir, rest) } }, onClose = close)
        is EditorSheet.Swap -> SwapSheet(open.lift, busy, load = { host.swaps(at(open.lift)) }, onPick = { id -> swap(at(open.lift), id) }, onAnything = onChangeAnything ?: { sheet = EditorSheet.Own(day.dayId, replacing = open.lift.name) }, onClose = close)
        is EditorSheet.Progression -> EngineProgressionSheet(
            name = open.lift.name, slot = open.lift.slotId, planId = v.planId, afterWorkout = workoutOpen, waiting = waiting, progression = progression,
            onChange = { sheet = null; onChangeProgression(it) }, onDismiss = close,
        )
        is EditorSheet.More -> HandSheetFrame(open.lift.name, close) {
            val lift = open.lift
            Links(listOfNotNull(
                if (!lift.own) Triple("Sets, reps, effort and rest", "${lift.sets} × ${lift.repsText} · RIR ${lift.rir} · ${clock(lift.restSeconds)}", { sheet = EditorSheet.Targets(lift) }) else null,
                if (lift.can.swap) Triple("Swap for another lift", "", { sheet = EditorSheet.Swap(lift) }) else null,
                lift.progression?.let { p -> Triple("Progression", p.label, { onLoadProgression(lift.slotId); sheet = EditorSheet.Progression(lift) }) },
                if (!lift.own && v.locked == null) Triple("Pair with another lift", "", { sheet = EditorSheet.Pair(lift.slotId) }) else null,
                Triple("History, charts and records", "", { sheet = null; onOpenLift(lift.exerciseId) }),
                if (!lift.banned) Triple("Ban ${lift.name}", "Swaps it out of this program where it can, and leaves it out of new ones", { sheet = null; onBanLift(lift) }) else null,
                when {
                    lift.own -> Triple("Remove", "You added this lift yourself", { run { onRemoveOwnLift(lift) } })
                    v.locked != null -> null
                    v.moves -> Triple("Move to another day or remove", "", { sheet = EditorSheet.Moves })
                    else -> onChangeAnything?.let { Triple("Move to another day or remove", "In Change anything, saved as a new version", it) }
                },
            ))
        }
        is EditorSheet.Pair -> PairSheet(v, day, open.first, busy, load = { slot, block -> host.pairs(v.weekId, day.dayId, slot, block) },
            onPair = { a, b, kind, block -> run { pairProgramLifts(EditorPlace(v.weekId, day.dayId, a), b, kind, block) } },
            onUnpair = { group, block -> run { unpairProgramLifts(v.weekId, day.dayId, group, block) } }, onClose = close)
        is EditorSheet.Own -> OwnLiftsSheet(
            host = ownLifts, firstDay = v.days.indexOfFirst { it.dayId == (open.day ?: day.dayId) }.coerceAtLeast(0), muscle = open.muscle?.let { it.key to it.label }, replacing = open.replacing,
            onSaved = { sheet = null; onNotice(it) }, onDismiss = close,
        )
        is EditorSheet.Muscle -> v.muscles.find { it.key == open.key }?.let { m ->
            EditorMuscleSheet(
                v, m, busy, preview = host.previewMuscle,
                onSave = { changes ->
                    busy = true; problem = null
                    val r = host.change { setMuscleSets(v.weekId, m.label, changes) }
                    if (r.changed) { host.read(weekId)?.let { view = it }; problem = r.keptText } else if (r.refused.isEmpty()) { sheet = null; problem = r.why ?: "It wasn't changed. Try again." }
                    busy = false
                    r.refused
                },
                onAdd = { d -> sheet = EditorSheet.Own(d.dayId, m) }, onPick = { sheet = EditorSheet.Muscle(it) }, onClose = close,
            )
        }
        EditorSheet.Moves -> MovesSheet(busy, load = { host.moves(v.weekId) }, onAnything = onChangeAnything,
            onChange = { label, edit, sets -> run { changeProgramLifts(v.weekId, label, edit, sets) } }, onClose = close)
        is EditorSheet.Review -> ReviewSheet(
            count = pending, leaving = open.leaving, busy = busy, load = { host.review() },
            onSave = {
                scope.launch {
                    busy = true; problem = null
                    val r = host.save()
                    busy = false; sheet = null
                    if (!r.changed) { problem = r.why ?: "It wasn't saved. Try again."; return@launch }
                    if (open.leaving) { onBack(); return@launch }
                    host.start(); host.read(weekId)?.let { view = it }
                }
            },
            onDiscard = {
                sheet = null; onDiscardDraft(); onNotice("Changes discarded")
                if (open.leaving) onBack() else scope.launch { host.start(); host.read(weekId)?.let { view = it } }
            },
            onClose = close,
        )
    }
}

private fun signed(n: Double) = (if (n > 0) "+" else "") + short(n)
private fun weeksText(ws: List<Int>) = when {
    ws.isEmpty() -> ""
    ws.size == 1 -> "Week ${ws[0]}"
    ws.last() - ws.first() == ws.size - 1 -> "Weeks ${ws.first()}–${ws.last()}"
    else -> "Weeks ${ws.joinToString(", ")}"
}

/** The draft's changes and what they do to each week, as the web's review shows them. */
@Composable
private fun ReviewSheet(count: Int, leaving: Boolean, busy: Boolean, load: suspend () -> DraftReview?, onSave: () -> Unit, onDiscard: () -> Unit, onClose: () -> Unit) {
    var r by remember { mutableStateOf<DraftReview?>(null) }
    var failed by remember { mutableStateOf(false) }
    LaunchedEffect(count) { r = load(); failed = r == null }
    HandSheetFrame(if (leaving) "Save your changes?" else "Review changes", onClose) {
        Quiet("Nothing is saved until you press Save.")
        val review = r
        if (review == null) {
            if (failed) Quiet("The changes can't be read right now.") else LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
        } else {
            Text(if (count == 1) "1 change" else "$count changes", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Column(verticalArrangement = Arrangement.spacedBy(2.dp), modifier = Modifier.testTag("editor_review_changes")) {
                review.changes.forEachIndexed { i, c ->
                    val sub = listOfNotNull(c.weeks.takeIf { it.isNotEmpty() }?.let(::weeksText),
                        c.kept.takeIf { it.isNotEmpty() }?.let { k -> "${if (k.size == 1) "Week" else "Weeks"} ${k.joinToString(", ") { it.week.toString() }} ${if (k.size == 1) "stays" else "stay"} as planned: ${k.first().why}" }).joinToString(" · ")
                    ReviewRow(c.label, sub, i, review.changes.size)
                }
            }
            if (review.effect.isNotEmpty()) Text("What it does", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            review.effect.take(6).forEach { w -> ReviewWeeks(w) }
            if (review.effect.size > 6) Quiet("Later weeks change too.")
        }
        Button(onClick = onSave, enabled = !busy && r != null, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp).testTag("editor_review_save")) { Text(if (count == 1) "Save change" else "Save $count changes") }
        OutlinedButton(onClick = onClose, enabled = !busy, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text("Keep editing") }
        OutlinedButton(onClick = onDiscard, enabled = !busy, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp).testTag("editor_review_discard")) { Text(if (leaving) "Discard and leave" else "Discard changes") }
    }
}

@Composable
private fun ReviewRow(title: String, sub: String, i: Int, n: Int) =
    Surface(shape = groupedCardShape(i, n, outer = 24.dp, inner = 6.dp), color = MaterialTheme.colorScheme.surfaceContainer, modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.heightIn(min = 52.dp).padding(horizontal = 16.dp, vertical = 10.dp), verticalArrangement = Arrangement.Center) {
            Text(title, style = MaterialTheme.typography.bodyLarge)
            if (sub.isNotEmpty()) Text(sub, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }

/** One week, or weeks in a row that change the same way: before → after for one week, the change each week for several. */
@Composable
private fun ReviewWeeks(w: DraftWeeks) {
    val one = w.weeks.size == 1
    val muscles = if (w.muscles.isEmpty()) "Weekly sets stay the same" else (if (one) "Weekly sets: " else "Weekly sets, each week: ") +
        w.muscles.joinToString(", ") { m -> if (one) "${m.name} ${short(m.before)} → ${short(m.after)}" else "${m.name} ${signed(m.change)}" }
    val rows = listOf(weeksText(w.weeks) + (if (w.underWay) " · the days not done yet" else "") to muscles) + w.days.map { d ->
        d.title to listOfNotNull(
            d.removed.takeIf { it.isNotEmpty() }?.let { it.joinToString(", ") + " out" }, d.added.takeIf { it.isNotEmpty() }?.let { it.joinToString(", ") + " in" },
            if (d.reordered) "new order" else null,
            if (d.setsChange != 0) (if (one) "${d.setsBefore} → ${d.setsAfter} sets" else "${signed(d.setsChange.toDouble())} sets") else null,
            d.minutesChange?.takeIf { it != 0 }?.let { if (one) "${d.minutesBefore} → ${d.minutesAfter} min" else "${signed(it.toDouble())} min" },
        ).joinToString(" · ")
    }
    Column(verticalArrangement = Arrangement.spacedBy(2.dp), modifier = Modifier.testTag("editor_review_weeks_${w.weeks.first()}")) {
        rows.forEachIndexed { i, (t, sub) -> ReviewRow(t, sub, i, rows.size) }
    }
}

@Composable
private fun Quiet(text: String, modifier: Modifier = Modifier) = Text(text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = modifier)

/** The weeks under their blocks. */
@Composable
private fun Weeks(v: ProgramEditor, onPick: (String) -> Unit) {
    val here = remember { BringIntoViewRequester() }
    LaunchedEffect(v.weekId) { here.bringIntoView() }
    Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        v.blocks.forEach { b ->
            val on = b == v.block
            Column(modifier = Modifier.width(IntrinsicSize.Max), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(b.title, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, maxLines = 1, color = if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)
                HorizontalDivider(thickness = 3.dp, color = if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerHigh)
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    v.weeks.filter { it.blockId == b.id }.forEach { w ->
                        val sel = w.id == v.weekId
                        Surface(
                            onClick = { onPick(w.id) }, shape = RoundedCornerShape(14.dp), color = if (sel) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerHigh,
                            modifier = Modifier.testTag("editor_week_${w.week}").semantics { selected = sel; contentDescription = "Week ${w.week}, ${b.title}" }.then(if (sel) Modifier.bringIntoViewRequester(here) else Modifier),
                        ) {
                            Box(modifier = Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                                Text("W${w.week}", style = MaterialTheme.typography.labelLarge, color = if (sel) MaterialTheme.colorScheme.onPrimary else if (w.status == "completed") MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DaySum(day: EditorDay) {
    val over = day.minutes != null && day.limitMinutes != null && day.minutes!! > day.limitMinutes!!
    Text(
        listOfNotNull(some(day.rows.size, "lift"), some(day.sets, "set"), day.minutes?.let { m -> if (day.limitMinutes != null) "$m of ${day.limitMinutes} min" else "$m min" }).joinToString(" · "),
        style = MaterialTheme.typography.titleSmall, color = if (over) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface, modifier = Modifier.padding(horizontal = 4.dp).testTag("editor_day_sum"),
    )
}

/** What the day trains; a muscle opens the lifts that add up to its number. */
@Composable
private fun Hits(hits: List<EditorHit>) {
    var open by remember { mutableStateOf<String?>(null) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(horizontal = 4.dp)) {
        Text("This day trains", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        // The chips' touch areas already keep the lines apart.
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            hits.forEach { h ->
                val on = open == h.muscle
                Surface(
                    onClick = { open = if (on) null else h.muscle }, shape = RoundedCornerShape(12.dp), color = if (h.strong) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerLow,
                    border = if (on) BorderStroke(2.dp, MaterialTheme.colorScheme.primary) else if (h.strong) null else BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant), modifier = Modifier.testTag("editor_hit_${h.muscle}"),
                ) {
                    Text(buildAnnotatedString { append("${h.label} "); withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(short(h.sets)) } }, style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp))
                }
            }
        }
        hits.find { it.muscle == open }?.let { h ->
            Surface(color = MaterialTheme.colorScheme.surfaceContainerLow, shape = MaterialTheme.shapes.large, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp)) {
                    h.from.forEach { l ->
                        Row(modifier = Modifier.padding(vertical = 5.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            Text(l.name, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                            Text(if (l.direct) some(l.sets, "set") else "${l.sets} × ${short(l.credit)} = ${short(l.counts)}", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LiftRow(
    r: EditorLift, i: Int, count: Int, free: Boolean, handle: (@Composable () -> Unit)?,
    onOpen: () -> Unit, onSwap: () -> Unit, onProgression: () -> Unit, onMore: () -> Unit,
) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Surface(shape = groupedCardShape(i, count, outer = 24.dp, inner = 6.dp), color = MaterialTheme.colorScheme.surfaceContainerLow, modifier = Modifier.fillMaxWidth().testTag("editor_lift_${r.exerciseId}")) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(modifier = Modifier.width(44.dp), contentAlignment = Alignment.Center) { if (handle != null) handle() else Text(r.pair ?: "${r.n}", style = MaterialTheme.typography.labelLarge, color = muted) }
            Column(modifier = Modifier.weight(1f).padding(top = 10.dp, end = 4.dp)) {
                Row(modifier = Modifier.fillMaxWidth().clickable(role = Role.Button, onClickLabel = "Change ${r.name}", onClick = onOpen).padding(end = 8.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(r.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                            if (r.mainLift) Badge("Main lift")
                            if (r.own) Badge("Yours")
                            if (r.banned) Badge("Banned", warn = true)
                            if (r.notInGym) Badge("Not in your gym", warn = true)
                        }
                        Text(buildAnnotatedString {
                            append(listOfNotNull(r.muscle, r.kind.ifEmpty { null }).joinToString(" · "))
                            r.last?.text?.let { append(" · last "); withStyle(SpanStyle(color = MaterialTheme.colorScheme.onSurface, fontWeight = FontWeight.SemiBold)) { append(it) } }
                        }, style = MaterialTheme.typography.bodySmall, color = muted)
                        r.once?.let { Text("Your next workout has $it instead", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary, modifier = Modifier.testTag("editor_once_${r.exerciseId}")) }
                    }
                    Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text("${r.sets} × ${r.repsText}", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        Text("RIR ${r.rir} · ${clock(r.restSeconds)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    val p = r.progression
                    if (p != null) TextButton(onClick = onProgression, enabled = free, contentPadding = PaddingValues(end = 8.dp), modifier = Modifier.testTag("editor_progression_${r.exerciseId}")) {
                        Icon(Icons.AutoMirrored.Filled.TrendingUp, contentDescription = null, modifier = Modifier.padding(end = 6.dp).size(16.dp))
                        Text("${if (p.chosenBy == "you") "Set by you" else "Auto"} · ${p.label}", style = MaterialTheme.typography.labelLarge, maxLines = 1)
                    } else Quiet("Added by you", Modifier.padding(vertical = 14.dp))
                    Box(modifier = Modifier.weight(1f))
                    if (r.can.swap) IconButton(onClick = onSwap, enabled = free, modifier = Modifier.testTag("editor_swap_${r.exerciseId}")) { Icon(Icons.Filled.SwapHoriz, contentDescription = "Swap ${r.name}") }
                    IconButton(onClick = onMore, enabled = free, modifier = Modifier.testTag("editor_more_${r.exerciseId}")) { Icon(Icons.Filled.MoreVert, contentDescription = "More for ${r.name}") }
                }
            }
        }
    }
}

@Composable
private fun Badge(text: String, warn: Boolean = false) = Surface(color = if (warn) MaterialTheme.colorScheme.errorContainer else MaterialTheme.colorScheme.primaryContainer, shape = RoundedCornerShape(8.dp)) {
    Text(text, style = MaterialTheme.typography.labelSmall, color = if (warn) MaterialTheme.colorScheme.onErrorContainer else MaterialTheme.colorScheme.onPrimaryContainer, modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp))
}

/** One line until opened; then what the plan has to work with, in the groups a gym is set up with. */
@Composable
private fun Equipment(e: EditorEquipment) {
    var open by rememberSaveable { mutableStateOf(false) }
    Surface(color = MaterialTheme.colorScheme.surfaceContainerLow, shape = MaterialTheme.shapes.extraLarge, modifier = Modifier.fillMaxWidth()) {
        Column {
            Row(modifier = Modifier.fillMaxWidth().clickable(role = Role.Button) { open = !open }.padding(horizontal = 16.dp, vertical = 14.dp).testTag("editor_equipment"), verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Equipment", style = MaterialTheme.typography.titleSmall)
                    Quiet(e.groups.joinToString(", ") { it.label })
                }
                Icon(if (open) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore, contentDescription = if (open) "Hide" else "Show")
            }
            if (open) Column(modifier = Modifier.padding(start = 16.dp, end = 16.dp, bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                e.groups.forEach { Tags(it.label, it.items, true) }
                if (e.without.isNotEmpty()) Tags("Left out of this plan", e.without, false)
                e.barbell?.let { Quiet("Barbell lifts this day: ${it.today} of ${it.most} at most") }
            }
        }
    }
}

@Composable
private fun Tags(title: String, items: List<String>, filled: Boolean) = Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
    Text(title, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        items.forEach {
            Surface(color = if (filled) MaterialTheme.colorScheme.surfaceContainerHigh else MaterialTheme.colorScheme.surfaceContainerLow, shape = RoundedCornerShape(10.dp), border = if (filled) null else BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
                Text(it, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
            }
        }
    }
}

/** Rows that open something: a title, a word under it, and the act. */
@Composable
private fun Links(rows: List<Triple<String, String, () -> Unit>>) = Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
    rows.forEachIndexed { i, (title, sub, go) ->
        Surface(onClick = go, shape = groupedCardShape(i, rows.size, outer = 24.dp, inner = 6.dp), color = MaterialTheme.colorScheme.surfaceContainer, modifier = Modifier.fillMaxWidth().testTag("editor_link_$i")) {
            Column(modifier = Modifier.heightIn(min = 52.dp).padding(horizontal = 16.dp, vertical = 10.dp), verticalArrangement = Arrangement.Center) {
                Text(title, style = MaterialTheme.typography.titleSmall)
                if (sub.isNotEmpty()) Quiet(sub)
            }
        }
    }
}

/** Sets, reps, effort and rest of one lift, changed together and saved once. */
@Composable
private fun TargetsSheet(
    r: EditorLift, v: ProgramEditor, busy: Boolean, onSwap: () -> Unit, onProgression: () -> Unit, onReset: () -> Unit,
    onSave: (block: Boolean, sets: Int?, reps: List<Int>?, rir: Int?, rest: Int?) -> Unit, onClose: () -> Unit,
) {
    val t = r.can.targets
    var sets by remember { mutableIntStateOf(r.sets) }
    var reps by remember { mutableStateOf(r.reps) }
    var rir by remember { mutableIntStateOf(r.rir) }
    var rest by remember { mutableIntStateOf(r.restSeconds) }
    var block by remember { mutableStateOf(true) }
    val (lo, hi) = reps
    // A peak changes effort only; without limits nothing here moves.
    val dose = t?.takeIf { !it.effortOnly }
    val changed = sets != r.sets || reps != r.reps || rir != r.rir || rest != r.restSeconds
    val more = v.week < v.block.to
    HandSheetFrame(r.name, onClose) {
        when {
            v.locked != null -> Notice { Text(v.locked!!) }
            r.own -> Notice { Text("You added this lift. Its reps, effort and rest follow the week. To change its sets, remove it and add it again.") }
            t == null && r.can.rest == null -> Notice { Text(if (r.mainLift) "The program sets this main lift's sets, reps and effort. Its progression can still be changed." else "This lift's targets are fixed for this week.") }
            t?.effortOnly == true -> Quiet("In a peak only the effort can change, so you stay fresh for the test.")
        }
        if (t != null || r.can.rest != null) {
            StepRow("Sets", "$sets", dose != null && sets > dose.sets.first(), dose != null && sets < dose.sets.last(), "editor_sets") { sets += it }
            StepRow("Reps, low", "$lo", dose != null && lo > dose.reps.first(), dose != null && lo < hi, "editor_reps_low") { reps = listOf(lo + it, hi) }
            StepRow("Reps, high", "$hi", dose != null && hi > lo, dose != null && hi < dose.reps.last(), "editor_reps_high") { reps = listOf(lo, hi + it) }
            StepRow("Reps in reserve (RIR)", "$rir", t != null && rir > t.rir.first(), t != null && rir < t.rir.last(), "editor_rir") { rir += it }
            val span = r.can.rest
            StepRow("Rest", clock(rest), span != null && rest - 15 >= span.first(), span != null && rest + 15 <= span.last(), "editor_rest") { rest += 15 * it }
            if (more) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SelectablePill("Weeks ${v.week}–${v.block.to}", block, { block = true }, "editor_scope_block")
                SelectablePill("Week ${v.week} only", !block, { block = false }, "editor_scope_week")
            }
            if (more && block && (sets != r.sets || rir != r.rir)) Quiet("Sets and RIR move by the same amount in each week, so the program still builds up.")
            TermChips("rir" to null, "rest" to null, "working_set" to null)
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (r.can.swap) OutlinedButton(onClick = onSwap) { Text("Swap") }
            if (r.can.progression) OutlinedButton(onClick = onProgression) { Text("Progression") }
            if (r.can.reset) OutlinedButton(onClick = onReset, enabled = !busy) { Text("Back to automatic") }
        }
        if (t != null || r.can.rest != null) Button(
            onClick = { onSave(block && more, sets.takeIf { it != r.sets }, reps.takeIf { it != r.reps }, rir.takeIf { it != r.rir }, rest.takeIf { it != r.restSeconds }) },
            enabled = changed && !busy, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp),
        ) { Text(if (busy) "Saving…" else "Save") }
    }
}

@Composable
private fun SwapSheet(r: EditorLift, busy: Boolean, load: suspend () -> SwapPicks, onPick: suspend (String) -> String?, onAnything: () -> Unit, onClose: () -> Unit) {
    var picks by remember { mutableStateOf<SwapPicks?>(null) }
    var query by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    var refused by remember { mutableStateOf(emptyMap<String, String>()) }
    LaunchedEffect(Unit) { picks = load() }
    HandSheetFrame("Swap ${r.name}", onClose) {
        val o = picks
        if (o == null) { Quiet("Finding lifts that fit…"); LinearProgressIndicator(modifier = Modifier.fillMaxWidth()); return@HandSheetFrame }
        if (o.options.isEmpty()) Notice { Text(o.why ?: "No lift does the same job with your gym's equipment.") }
        else {
            Quiet(if (r.mainLift) "A main lift changes to another version of it, on this day for the rest of the program." else "Best match first. The new lift keeps your ${some(r.sets, "set")} for the rest of this block.")
            if (o.options.size > 8) OutlinedTextField(value = query, onValueChange = { query = it }, label = { Text("Search") }, singleLine = true, shape = MaterialTheme.shapes.large, modifier = Modifier.fillMaxWidth())
            if (busy) LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
            Links(o.options.filter { it.name.contains(query.trim(), ignoreCase = true) }.map { x ->
                Triple(x.name, refused[x.exerciseId]?.let { "Not here: $it" } ?: listOfNotNull(x.muscle, x.kind.ifEmpty { null }, x.last?.text?.let { "last $it" } ?: "new to you").joinToString(" · ")) {
                    if (!busy && x.exerciseId !in refused) scope.launch { onPick(x.exerciseId)?.let { why -> refused = refused + (x.exerciseId to why) } }
                }
            })
        }
        OutlinedButton(onClick = onAnything) { Text("Use any other lift") }
    }
}

@Composable
private fun PairSheet(
    v: ProgramEditor, day: EditorDay, first: String?, busy: Boolean, load: suspend (slotId: String?, block: Boolean) -> PairPicks,
    onPair: (first: String, second: String, kind: String, block: Boolean) -> Unit, onUnpair: (group: String, block: Boolean) -> Unit, onClose: () -> Unit,
) {
    var a by remember { mutableStateOf(first) }
    var b by remember { mutableStateOf<String?>(null) }
    var kind by remember { mutableStateOf<String?>(null) }
    var block by remember { mutableStateOf(true) }
    var here by remember { mutableStateOf<PairPicks?>(null) }
    var fits by remember { mutableStateOf<PairPicks?>(null) }
    val more = v.week < v.block.to
    LaunchedEffect(a, block) {
        b = null; kind = null; fits = null
        if (here == null) here = load(null, true)
        a?.let { fits = load(it, block && more) }
    }
    HandSheetFrame("Pair lifts", onClose) {
        val now = here ?: run { Quiet("Reading ${day.label}…"); return@HandSheetFrame }
        now.pairs.forEach { p ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) { Text(p.label, style = MaterialTheme.typography.titleSmall); Quiet(p.how) }
                OutlinedButton(onClick = { onUnpair(p.groupId, block && more) }, enabled = !busy) { Text("Unpair") }
            }
        }
        if (more) Choose("Applies to", listOf("block" to "Weeks ${v.week}–${v.block.to}", "week" to "Week ${v.week} only"), if (block) "block" else "week") { block = it == "block" }
        Choose("First", now.free.map { it.slotId to it.name }, a) { a = it }
        val f = fits
        if (a != null && f == null) Quiet("Checking which lifts fit with it…")
        f?.why?.let { Notice { Text(it) } }
        val with = f?.with.orEmpty()
        if (with.isNotEmpty()) Choose("Second", with.map { it.slotId to it.name }, b) { id -> b = id; kind = with.first { it.slotId == id }.ways.first().kind }
        val ways = with.find { it.slotId == b }?.ways.orEmpty()
        if (ways.size > 1) Choose("How", ways.map { it.kind to it.label }, kind) { kind = it } else ways.firstOrNull()?.let { Quiet(it.label) }
        Button(onClick = { onPair(a!!, b!!, kind!!, block && more) }, enabled = a != null && b != null && kind != null && !busy, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp)) { Text("Pair") }
    }
}

@Composable
private fun Choose(title: String, options: List<Pair<String, String>>, value: String?, onPick: (String) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
    Text(title, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) { options.forEach { (id, label) -> SelectablePill(label, value == id, { onPick(id) }, "editor_pick_$id") } }
}

/** Move a program lift to another day, take it out or put one in: exactly what the engine would accept for this block. */
@Composable
private fun MovesSheet(busy: Boolean, load: suspend () -> LiftMoves, onAnything: (() -> Unit)?, onChange: (String, kotlinx.serialization.json.JsonObject, Int?) -> Unit, onClose: () -> Unit) {
    var moves by remember { mutableStateOf<LiftMoves?>(null) }
    var into by remember { mutableStateOf<String?>(null) }
    var pick by remember { mutableStateOf<LiftToAdd?>(null) }
    var query by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { moves = load() }
    HandSheetFrame("Move or remove lifts", onClose) {
        val o = moves
        val to = o?.days?.find { it.dayId == into }
        when {
            o == null -> { Quiet("Checking what fits this block… this can take a few seconds."); LinearProgressIndicator(modifier = Modifier.fillMaxWidth()) }
            o.why != null -> { Notice { Text(o.why!!) }; onAnything?.let { OutlinedButton(onClick = it) { Text("Change anything") } } }
            to != null -> {
                val chosen = pick
                if (chosen == null) {
                    OutlinedButton(onClick = { into = null }) { Text("Back") }
                    Text("Add to ${to.label}", style = MaterialTheme.typography.titleSmall)
                    OutlinedTextField(value = query, onValueChange = { query = it }, label = { Text("Search") }, singleLine = true, shape = MaterialTheme.shapes.large, modifier = Modifier.fillMaxWidth())
                    Links(to.add.filter { it.name.contains(query.trim(), ignoreCase = true) }.map { x -> Triple(x.name, x.sets.joinToString(", ") + " sets") { pick = x } })
                } else {
                    var sets by remember(chosen) { mutableIntStateOf(chosen.sets.first()) }
                    Text(chosen.name, style = MaterialTheme.typography.titleSmall)
                    Choose("Sets", chosen.sets.map { "$it" to some(it, "set") }, "$sets") { sets = it.toInt() }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { pick = null }) { Text("Back") }
                        Button(onClick = { onChange(chosen.label, chosen.edit, sets) }, enabled = !busy, modifier = Modifier.weight(1f)) { Text("Add to ${to.label}") }
                    }
                }
            }
            else -> {
                Quiet("For every week of this block. Only changes that keep its volume and time are shown.")
                o.days.filter { it.lifts.isNotEmpty() || it.add.isNotEmpty() }.forEach { d ->
                    Text(d.label, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 8.dp))
                    d.lifts.forEach { l ->
                        Text(l.name, style = MaterialTheme.typography.titleSmall)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            l.to.forEach { m -> OutlinedButton(onClick = { onChange(m.label, m.edit, null) }, enabled = !busy) { Text("To ${m.day}") } }
                            l.remove?.let { m -> OutlinedButton(onClick = { onChange(m.label, m.edit, null) }, enabled = !busy) { Text("Remove") } }
                        }
                    }
                    if (d.add.isNotEmpty()) TextButton(onClick = { into = d.dayId; query = "" }) { Text("Add a program lift · ${d.add.size} fit this day") }
                }
            }
        }
    }
}

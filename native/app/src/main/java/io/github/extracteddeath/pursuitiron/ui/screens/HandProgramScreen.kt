// Pursuit Iron — ui/screens/HandProgramScreen.kt
//
// Build a program by hand, or change anything in the one you have: the web's
// screen (ui-next/screens/hand-program.js). The engine checks the draft, times
// each day and saves it (iron/shared/SharedHandProgram.kt).
@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class, androidx.compose.ui.ExperimentalComposeUiApi::class)

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.engine.HandState
import io.github.extracteddeath.pursuitiron.model.ExerciseCatalog
import io.github.extracteddeath.pursuitiron.model.ExerciseCategory
import io.github.extracteddeath.pursuitiron.model.GymProfile
import io.github.extracteddeath.pursuitiron.ui.components.ReorderColumn
import io.github.extracteddeath.pursuitiron.ui.theme.GlassSheet
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import iron.shared.HandDraft
import iron.shared.HandLift
import iron.shared.HandLiftInfo

// HAND_LIMITS and HAND_GOALS in rewrite-engine/hand-program.mjs.
private const val MAX_DAYS = 7
private const val MAX_LIFTS = 16
private const val MAX_SETS = 10
private const val MAX_WEEKS = 16
private const val MAX_RIR = 5
private const val MAX_REST = 600
private const val MAX_NAME = 80
private const val MAX_LABEL = 40
private val goals = listOf("size" to "Size", "strength" to "Strength", "both" to "Both")
private val how = mapOf(
    "double" to "Add a rep each time. At the top of the range, add weight.",
    "dynamic" to "Like double progression, but each set moves up on its own.",
    "linear" to "Add weight whenever every set is done.",
    "ladder" to "Add reps from workout to workout.",
)

private fun nameOf(id: String) = ExerciseCatalog.findByIdOrName(id)?.name ?: id
private fun restText(seconds: Int) = if (seconds < 60) "$seconds s" else "${seconds / 60}:${(seconds % 60).toString().padStart(2, '0')}"
private fun repsText(r: List<Int>) = if (r.first() == r.last()) "${r.first()}" else "${r.first()}–${r.last()}"
private fun count(n: Int, one: String) = "$n $one${if (n == 1) "" else "s"}"

private sealed interface HandSheet {
    data object Add : HandSheet
    data class Lift(val at: Int) : HandSheet
    data class Swap(val at: Int) : HandSheet
}

@Composable
fun HandProgramScreen(
    draft: HandDraft,
    state: HandState,
    gym: GymProfile,
    workoutOpen: Boolean,
    onBack: () -> Unit,
    onChange: ((HandDraft) -> HandDraft) -> Unit,
    guide: suspend (HandDraft, Int) -> iron.shared.HandGuide,
    onAdd: (day: Int, exerciseId: String) -> Unit,
    onSwap: (day: Int, at: Int, exerciseId: String) -> Unit,
    onKeepGoing: () -> Unit,
    onStartOver: () -> Unit,
    onSave: () -> Unit,
    modifier: Modifier = Modifier,
) {
    var picked by rememberSaveable { mutableIntStateOf(0) }
    var sheet by remember { mutableStateOf<HandSheet?>(null) }
    val i = picked.coerceIn(0, draft.days.lastIndex)
    val day = draft.days[i]
    var guidance by remember(draft, i) { mutableStateOf<iron.shared.HandGuide?>(null) }
    var unavailable by remember(draft, i) { mutableStateOf(false) }
    LaunchedEffect(draft, i) {
        if (draft.guided) {
            kotlinx.coroutines.delay(200)
            guidance = runCatching { guide(draft, i) }.getOrNull()
            unavailable = guidance == null
        }
    }
    var showBalance by rememberSaveable { mutableStateOf(false) }
    val edit = draft.replaces != null
    val problems = state.review.problems.filter { it.day == i && it.lift != null }
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack, modifier = Modifier.testTag("hand_back_button")) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.cd_back))
                }
                Column {
                    Text(if (edit) "Change anything" else "Build by hand", style = MaterialTheme.typography.headlineMedium)
                    Text("${count(draft.days.size, "day")} · ${draft.days.sumOf { d -> d.lifts.sumOf { it.sets } }} sets a week",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        },
        bottomBar = {
            Surface(color = MaterialTheme.colorScheme.surfaceContainerLow, tonalElevation = 2.dp) {
                Button(
                    onClick = onSave, enabled = !state.busy && !workoutOpen,
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 12.dp).heightIn(min = 52.dp).testTag("hand_save_button"),
                ) {
                    Text(if (workoutOpen) "Finish your workout to save" else if (state.busy) "Saving…" else if (edit) "Save new version" else "Save program", style = MaterialTheme.typography.labelLarge)
                }
            }
        },
        modifier = modifier,
    ) { inner ->
        Box(modifier = Modifier.fillMaxSize().padding(inner), contentAlignment = Alignment.TopCenter) {
            LazyColumn(
                modifier = Modifier.fillMaxSize().widthIn(max = 720.dp).testTag("hand_program"),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                if (state.shown.isNotEmpty()) item {
                    Notice(MaterialTheme.colorScheme.errorContainer, MaterialTheme.colorScheme.onErrorContainer) {
                        Text(if (state.review.ready) "Not saved" else "Before you can save", style = MaterialTheme.typography.titleSmall)
                        state.shown.forEach { Text(it, style = MaterialTheme.typography.bodyMedium) }
                    }
                }
                if (state.resumed) item {
                    Notice {
                        Text("Picked up where you left off", style = MaterialTheme.typography.titleSmall)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = onKeepGoing) { Text("Keep going") }
                            OutlinedButton(onClick = { picked = 0; onStartOver() }, modifier = Modifier.testTag("hand_start_over")) { Text("Start over") }
                        }
                    }
                }
                if (edit) item {
                    Notice {
                        Text((if (draft.copyOnly) "This makes a repeating copy. The original cycle and history stay in your library." else "Saving makes a new version that starts at week 1, with every week the same. Your last weights carry over, and your workouts stay in history.") +
                            (if (draft.simplified) " Percentages and top sets become plain sets and reps." else "") +
                            (if (draft.leftOut.isNotEmpty()) " ${count(draft.leftOut.size, "exercise")} of your own can't be written here and ${if (draft.leftOut.size == 1) "is" else "are"} left out." else ""),
                            style = MaterialTheme.typography.bodyMedium)
                    }
                }
                item {
                    OutlinedTextField(
                        value = draft.name, onValueChange = { text -> onChange { it.copy(name = text.take(MAX_NAME)) } },
                        label = { Text("Program name") }, singleLine = true, shape = MaterialTheme.shapes.large,
                        modifier = Modifier.fillMaxWidth().testTag("hand_name"),
                    )
                }
                item {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        goals.forEach { (id, label) -> SelectablePill(label, draft.goal == id, { onChange { it.copy(goal = id) } }, "hand_goal_$id") }
                    }
                }
                item {
                    Column {
                        StepRow("Weeks", "${draft.weeks}", draft.weeks > 1, draft.weeks < MAX_WEEKS, "hand_weeks") { by -> onChange { it.copy(weeks = it.weeks + by) } }
                        SwitchRow("Deload week at the end", "Fewer sets, lighter", draft.deload, "hand_deload") { on -> onChange { it.copy(deload = on) } }
                    }
                }
                item {
                    Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        draft.days.forEachIndexed { k, d ->
                            val flag = state.tried && state.review.problems.any { it.day == k }
                            SelectablePill(d.label.trim().ifEmpty { "Day ${k + 1}" } + if (flag) " !" else "", k == i, { picked = k }, "hand_day_$k")
                        }
                        if (draft.days.size < MAX_DAYS) OutlinedButton(onClick = { picked = draft.days.size; onChange { it.addDay() } }, modifier = Modifier.testTag("hand_add_day")) { Text("+ Day") }
                    }
                }
                item {
                    SwitchRow("Guide my exercise choices", "Set reps, sets and progression for new lifts only.", draft.guided, "hand_guided") { on ->
                        onChange { it.copy(guided = on) }
                    }
                }
                if (draft.guided) item {
                    Column {
                        Text("Training experience")
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf("novice", "intermediate", "advanced").forEach { level ->
                                SelectablePill(level.replaceFirstChar { it.uppercase() }, draft.experience == level,
                                    { onChange { it.copy(experience = level) } }, "hand_$level")
                            }
                        }
                        if (unavailable) Text("Suggestions unavailable. You can still edit your program.")
                        guidance?.suggestions?.forEach { suggestion ->
                            val row = suggestion.row
                            OutlinedButton(onClick = { onAdd(i, row.exerciseId) }, enabled = !state.busy) {
                                Text("+ " + nameOf(row.exerciseId) + " · " + suggestion.muscle.name +
                                    " · " + row.sets + " × " + row.reps.joinToString("–") + " · " + row.method)
                            }
                        }
                    }
                }
                item {
                    Column {
                        TextButton(onClick = { showBalance = !showBalance }) { Text("Weekly muscle balance") }
                        if (showBalance) (guidance?.bands ?: state.review.muscles).forEach { m ->
                            val range = m.range?.let { " · target ${kotlin.math.ceil(it.min).toInt()}–${it.max.toInt()}" }.orEmpty()
                            val status = if (m.excess > 0) " · above range" else if (m.gap > 0) " · low direct work" else ""
                            Text("${m.name} · ${m.direct} direct + ${m.assisted} assisted$range$status")
                        }
                    }
                }
                item { DayName(day.label, i, draft.days.size, onChange) { picked = it } }
                state.review.days.getOrNull(i)?.takeIf { day.lifts.isNotEmpty() }?.let { sum ->
                    item {
                        Text("${count(day.lifts.size, "exercise")} · ${count(sum.sets, "set")} · about ${sum.minutes} min",
                            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.testTag("hand_day_sum"))
                    }
                }
                if (day.lifts.isNotEmpty()) item {
                    ReorderColumn(items = day.lifts, id = { "${i}_${it.exerciseId}" }, name = { nameOf(it.exerciseId) }, movable = { true }, onMove = { from, to -> onChange { it.moveLift(i, from, to) } }) { j, l, handle ->
                        val paired = if (l.withNext) " · Superset with the next" else if (day.lifts.getOrNull(j - 1)?.withNext == true) " · Superset with the one above" else ""
                        val bad = problems.any { it.lift == j }
                        Surface(
                            onClick = { sheet = HandSheet.Lift(j) }, shape = groupedCardShape(j, day.lifts.size, outer = 24.dp, inner = 6.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow, modifier = Modifier.fillMaxWidth().testTag("hand_lift_${l.exerciseId}"),
                        ) {
                            Row(modifier = Modifier.heightIn(min = 60.dp).padding(end = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                                Box(modifier = Modifier.width(48.dp), contentAlignment = Alignment.Center) { if (handle != null) handle() else Text("${j + 1}", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                                Column(modifier = Modifier.weight(1f).padding(vertical = 10.dp)) {
                                    Text(nameOf(l.exerciseId), style = MaterialTheme.typography.titleSmall)
                                    Text(if (bad) "Needs a change" else "${l.sets} × ${repsText(l.reps)} · RIR ${l.rir} · ${restText(l.rest)}$paired",
                                        style = MaterialTheme.typography.bodySmall, color = if (bad) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                }
                if (day.lifts.size < MAX_LIFTS) item {
                    FilledTonalButton(onClick = { sheet = HandSheet.Add }, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp).testTag("hand_add_lifts")) { Text("Add exercises") }
                }
            }
        }
    }
    val used = day.lifts.map { it.exerciseId }.toSet()
    when (val open = sheet) {
        null -> Unit
        HandSheet.Add -> LiftPicker("Add to ${day.label.trim().ifEmpty { "Day ${i + 1}" }}", gym, used, one = false, onPick = { onAdd(i, it) }, onClose = { sheet = null })
        is HandSheet.Swap -> LiftPicker("Swap ${day.lifts.getOrNull(open.at)?.let { nameOf(it.exerciseId) }.orEmpty()}", gym, used, one = true,
            onPick = { onSwap(i, open.at, it); sheet = HandSheet.Lift(open.at) }, onClose = { sheet = null })
        is HandSheet.Lift -> day.lifts.getOrNull(open.at)?.let { lift ->
            LiftSheet(
                lift = lift, info = state.lifts[lift.exerciseId],
                next = day.lifts.getOrNull(open.at + 1)?.takeIf {
                    day.lifts.getOrNull(open.at - 1)?.withNext != true && (lift.withNext || state.review.supersets.getOrNull(i)?.getOrNull(open.at) == true)
                },
                problems = problems.filter { it.lift == open.at }.map { it.text },
                onPut = { change -> onChange { it.setLift(i, open.at, change) } },
                onSwap = { sheet = HandSheet.Swap(open.at) },
                onRemove = { sheet = null; onChange { it.removeLift(i, open.at) } },
                onClose = { sheet = null },
            )
        }
    }
}

@Composable
private fun DayName(label: String, i: Int, days: Int, onChange: ((HandDraft) -> HandDraft) -> Unit, onPick: (Int) -> Unit) {
    var menu by remember { mutableStateOf(false) }
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        OutlinedTextField(
            value = label, onValueChange = { text -> onChange { it.nameDay(i, text.take(MAX_LABEL)) } }, label = { Text("Day name") }, placeholder = { Text("Day ${i + 1}") },
            singleLine = true, shape = MaterialTheme.shapes.large, modifier = Modifier.weight(1f).testTag("hand_day_name"),
        )
        Box {
            IconButton(onClick = { menu = true }, modifier = Modifier.testTag("hand_day_options")) { Icon(Icons.Filled.MoreVert, contentDescription = "Day options") }
            DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                @Composable
                fun entry(text: String, to: Int, change: (HandDraft) -> HandDraft) = DropdownMenuItem(text = { Text(text) }, onClick = { menu = false; onPick(to.coerceAtLeast(0)); onChange(change) })
                if (days < MAX_DAYS) entry("Copy this day", i + 1) { it.copyDay(i) }
                if (i > 0) entry("Move earlier", i - 1) { it.moveDay(i, i - 1) }
                if (i < days - 1) entry("Move later", i + 1) { it.moveDay(i, i + 1) }
                entry("Delete this day", i - 1) { it.removeDay(i) }
            }
        }
    }
}

@Composable
private fun LiftSheet(
    lift: HandLift, info: HandLiftInfo?, next: HandLift?, problems: List<String>,
    onPut: ((HandLift) -> HandLift) -> Unit, onSwap: () -> Unit, onRemove: () -> Unit, onClose: () -> Unit,
) {
    val lo = lift.reps.first()
    val hi = lift.reps.last()
    val min = info?.reps?.first() ?: 1
    val max = info?.reps?.last() ?: 30
    HandSheetFrame(nameOf(lift.exerciseId), onClose) {
        problems.forEach { Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error) }
        StepRow("Sets", "${lift.sets}", lift.sets > 1, lift.sets < MAX_SETS, "hand_sets") { by -> onPut { it.copy(sets = it.sets + by) } }
        StepRow("Reps, low", "$lo", lo > min, lo < max, "hand_reps_low") { by -> onPut { it.copy(reps = listOf(lo + by, maxOf(lo + by, hi))) } }
        StepRow("Reps, high", "$hi", hi > min, hi < max, "hand_reps_high") { by -> onPut { it.copy(reps = listOf(minOf(hi + by, lo), hi + by)) } }
        StepRow("Reps in reserve (RIR)", "${lift.rir}", lift.rir > 0, lift.rir < MAX_RIR, "hand_rir") { by -> onPut { it.copy(rir = it.rir + by) } }
        StepRow("Rest", restText(lift.rest), lift.rest >= 15, lift.rest <= MAX_REST - 15, "hand_rest") { by -> onPut { it.copy(rest = it.rest + 15 * by) } }
        val methods = info?.methods.orEmpty()
        if (methods.size > 1) {
            Text("How it progresses", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                methods.forEach { m -> SelectablePill(m.last(), lift.method == m.first(), { onPut { it.copy(method = m.first()) } }, "hand_method_${m.first()}") }
            }
        }
        how[lift.method]?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        if (next != null) SwitchRow("Superset with ${nameOf(next.exerciseId)}", "Alternate their sets", lift.withNext, "hand_superset") { on -> onPut { it.copy(withNext = on) } }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            OutlinedButton(onClick = onSwap, modifier = Modifier.testTag("hand_swap")) { Text("Swap") }
            OutlinedButton(onClick = onRemove, modifier = Modifier.testTag("hand_remove")) { Text("Remove") }
        }
        Button(onClick = onClose, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp).testTag("hand_lift_done")) { Text("Done") }
    }
}

/** Search the whole library. Tapping adds, and the sheet stays open for the next one unless [one]. */
@Composable
private fun LiftPicker(title: String, gym: GymProfile, used: Set<String>, one: Boolean, onPick: (String) -> Unit, onClose: () -> Unit) {
    var query by remember { mutableStateOf("") }
    var part by remember { mutableStateOf(ExerciseCategory.All) }
    var mine by remember { mutableStateOf(true) }
    val inPart = remember(query, part) { ExerciseCatalog.search(query).filter { part == ExerciseCategory.All || it.category == part } }
    val shown = remember(inPart, mine, gym) { if (mine) inPart.filter { ExerciseCatalog.isAvailableInGym(it, gym) } else inPart }
    // New results start from the best match, not where the last list was.
    val list = rememberLazyListState()
    LaunchedEffect(shown) { list.scrollToItem(0) }
    GlassSheet(onDismissRequest = onClose) {
        Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(title, style = MaterialTheme.typography.headlineSmall, modifier = Modifier.weight(1f))
                TextButton(onClick = onClose, modifier = Modifier.testTag("hand_picker_done")) { Text(if (one) "Cancel" else "Done") }
            }
            OutlinedTextField(value = query, onValueChange = { query = it }, label = { Text("Search exercises") }, singleLine = true, shape = MaterialTheme.shapes.large,
                modifier = Modifier.fillMaxWidth().testTag("hand_search"))
            Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                ExerciseCategory.entries.filterNot { it == ExerciseCategory.Today || it == ExerciseCategory.Favorites }.forEach { c -> SelectablePill(c.label, part == c, { part = c }, "hand_part_${c.name.lowercase()}") }
            }
            SwitchRow("Only what my gym has", null, mine, "hand_only_gym") { mine = it }
            LazyColumn(state = list, modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(bottom = 28.dp)) {
                items(shown, key = { it.id }) { ex ->
                    val has = ex.id in used
                    Row(modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable(enabled = !has) { onPick(ex.id) }.padding(vertical = 8.dp).testTag("hand_pick_${ex.id}"), verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(ex.name, style = MaterialTheme.typography.titleSmall, color = if (has) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface)
                            Text(ex.primaryMuscles.joinToString(", "), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        if (has) Icon(Icons.Filled.Check, contentDescription = "Added") else if (!one) Icon(Icons.Filled.Add, contentDescription = "Add")
                    }
                }
                // A search never hides a match without saying so.
                val hidden = inPart.size - shown.size
                if (shown.isEmpty() || query.isNotBlank() && hidden > 0) item {
                    Text(listOfNotNull(
                        "No exercise matches.".takeIf { shown.isEmpty() },
                        "${if (hidden == 1) "1 match needs" else "$hidden matches need"} equipment your gym doesn't have. Turn off “Only what my gym has” to see ${if (hidden == 1) "it" else "them"}.".takeIf { hidden > 0 },
                    ).joinToString(" "), style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(vertical = 16.dp))
                }
            }
        }
    }
}

@Composable
internal fun HandSheetFrame(title: String, onClose: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    GlassSheet(onDismissRequest = onClose) {
        // A sheet is its own window, so the app's test ids are switched on here too.
        Column(modifier = Modifier.fillMaxWidth().semantics { testTagsAsResourceId = true }.verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 28.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(title, style = MaterialTheme.typography.headlineSmall)
            content()
        }
    }
}

@Composable
internal fun Notice(color: Color = MaterialTheme.colorScheme.surfaceContainerLow, ink: Color = MaterialTheme.colorScheme.onSurface, content: @Composable ColumnScope.() -> Unit) {
    Surface(color = color, contentColor = ink, shape = MaterialTheme.shapes.large, modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp), content = content)
    }
}

@Composable
internal fun StepRow(label: String, value: String, less: Boolean, more: Boolean, tag: String, onStep: (Int) -> Unit) {
    Row(modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
        IconButton(onClick = { onStep(-1) }, enabled = less, modifier = Modifier.testTag("${tag}_minus")) { Icon(Icons.Filled.Remove, contentDescription = "Less $label") }
        Text(value, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center, modifier = Modifier.widthIn(min = 52.dp))
        IconButton(onClick = { onStep(1) }, enabled = more, modifier = Modifier.testTag("${tag}_plus")) { Icon(Icons.Filled.Add, contentDescription = "More $label") }
    }
}

@Composable
private fun SwitchRow(label: String, sub: String?, on: Boolean, tag: String, onChange: (Boolean) -> Unit) {
    Row(modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(modifier = Modifier.weight(1f)) {
            Text(label, style = MaterialTheme.typography.bodyLarge)
            if (sub != null) Text(sub, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Switch(checked = on, onCheckedChange = onChange, modifier = Modifier.testTag(tag))
    }
}

/** The other two ways to make a program, at the start of the builder. */
@Composable
internal fun OtherWaysToBuild(onBuildByHand: () -> Unit, onOpenTemplates: () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        listOf(
            Triple("Build by hand", "Already have a program? Write your own days, exercises, sets and reps.", onBuildByHand) to "builder_by_hand",
            Triple("Start from a template", "Pick a ready-made program and make it yours.", onOpenTemplates) to "builder_templates",
        ).forEachIndexed { k, (row, tag) ->
            Surface(onClick = row.third, shape = groupedCardShape(k, 2, outer = 24.dp, inner = 6.dp), color = MaterialTheme.colorScheme.surfaceContainerLow,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth().testTag(tag)) {
                Column(modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp)) {
                    Text(row.first, style = MaterialTheme.typography.titleSmall)
                    Text(row.second, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

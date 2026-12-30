// Pursuit Iron — ui/screens/LiftExtrasCards.kt
//
// On a lift's page: the one-rep max goal, and the machines the lift is done on.
// Each machine keeps its own weights and records; the engine holds both and
// writes their texts, the same ones the web shows.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import iron.shared.ExtrasChange
import iron.shared.LiftGoal
import iron.shared.LiftMachine
import iron.shared.LiftMachines
import iron.shared.MachineWeights
import kotlinx.coroutines.launch

/** The engine's side of the two cards. A null view is one it can't give now; the card then stays away. */
class LiftExtrasHost(
    val goal: suspend (WorkoutExercise) -> LiftGoal?,
    val saveGoal: suspend (WorkoutExercise, Double?) -> ExtrasChange<LiftGoal>,
    val machines: suspend (WorkoutExercise) -> LiftMachines?,
    val saveMachine: suspend (WorkoutExercise, id: String?, label: String, MachineWeights?) -> ExtrasChange<LiftMachines>,
    val useMachine: suspend (WorkoutExercise, id: String, load: Double?) -> ExtrasChange<LiftMachines>,
    val removeMachine: suspend (WorkoutExercise, id: String) -> ExtrasChange<LiftMachines>,
)

private fun plain(v: Double) = if (v % 1.0 == 0.0) "${v.toInt()}" else "$v"
private fun number(text: String) = text.replace(',', '.').toDoubleOrNull()?.takeIf { it > 0 && it <= 2000 }

@Composable
private fun NumberField(value: String, label: String, tag: String, modifier: Modifier = Modifier, onChange: (String) -> Unit) = OutlinedTextField(
    value = value, onValueChange = { onChange(it.filter { c -> c.isDigit() || c == '.' || c == ',' }.take(6)) }, singleLine = true, label = { Text(label, maxLines = 1) },
    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = modifier.testTag(tag),
)

@Composable
private fun ExtrasCard(tag: String, content: @Composable () -> Unit) = Surface(
    shape = MaterialTheme.shapes.large, color = MaterialTheme.colorScheme.surfaceContainerLow,
    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth().testTag(tag),
) { Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) { content() } }

/** [logged] changes when a workout is finished, which can move the goal. */
@Composable
fun LiftGoalCard(exercise: WorkoutExercise, host: LiftExtrasHost, logged: Int) {
    val scope = rememberCoroutineScope()
    var goal by remember(exercise.id) { mutableStateOf<LiftGoal?>(null) }
    var editing by remember(exercise.id) { mutableStateOf(false) }
    var text by remember(exercise.id) { mutableStateOf("") }
    var wrong by remember(exercise.id) { mutableStateOf<String?>(null) }
    LaunchedEffect(exercise.id, logged) { goal = host.goal(exercise) }
    val g = goal ?: return
    fun save(target: Double?) {
        scope.launch {
            val r = host.saveGoal(exercise, target)
            if (r.view != null) { goal = r.view; editing = false; wrong = null } else wrong = r.message
        }
    }
    ExtrasCard("lift_goal_card") {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(g.title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f).asHeading())
            if (g.reached) ExpressiveChipBadge(text = "REACHED", containerColor = LocalPursuitColors.current.successContainer, contentColor = LocalPursuitColors.current.onSuccessContainer)
            else g.percent?.let { Text("$it%", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary) }
        }
        g.percent?.let { p -> LinearProgressIndicator(progress = { p / 100f }, modifier = Modifier.fillMaxWidth().height(8.dp)) }
        Text(g.text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (!g.can) return@ExtrasCard
        if (editing) {
            val target = number(text)
            NumberField(text, "One-rep max goal (${g.unit ?: "lb"})", "lift_goal_value", Modifier.fillMaxWidth()) { text = it; wrong = null }
            wrong?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { editing = false; wrong = null }) { Text("Cancel") }
                Button(onClick = { target?.let(::save) }, enabled = target != null, modifier = Modifier.testTag("lift_goal_save")) { Text("Save goal") }
            }
        } else Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { text = (g.target ?: g.suggestion)?.let(::plain).orEmpty(); editing = true }, modifier = Modifier.testTag("lift_goal_edit")) {
                Text(if (g.target == null) "Set a goal" else "Change goal")
            }
            if (g.target != null) TextButton(onClick = { save(null) }, modifier = Modifier.testTag("lift_goal_remove")) { Text("Remove") }
        }
    }
}

/** Nothing for a lift without machines, such as a barbell or dumbbell lift. */
@Composable
fun LiftMachinesCard(exercise: WorkoutExercise, host: LiftExtrasHost, logged: Int) {
    val scope = rememberCoroutineScope()
    var view by remember(exercise.id) { mutableStateOf<LiftMachines?>(null) }
    // The machine being changed; "" is a new one.
    var editing by remember(exercise.id) { mutableStateOf<String?>(null) }
    var name by remember(exercise.id) { mutableStateOf("") }
    var low by remember(exercise.id) { mutableStateOf("") }
    var high by remember(exercise.id) { mutableStateOf("") }
    var step by remember(exercise.id) { mutableStateOf("") }
    var needsWeight by remember(exercise.id) { mutableStateOf<String?>(null) }
    var first by remember(exercise.id) { mutableStateOf("") }
    var wrong by remember(exercise.id) { mutableStateOf<String?>(null) }
    LaunchedEffect(exercise.id, logged) { view = host.machines(exercise) }
    val v = view?.takeIf { it.can } ?: return
    val unit = v.start?.unit ?: "lb"

    fun change(ask: suspend () -> ExtrasChange<LiftMachines>) {
        scope.launch {
            val r = ask()
            if (r.view != null) { view = r.view; editing = null; needsWeight = null; first = ""; wrong = null } else wrong = r.message
        }
    }
    fun use(id: String, load: Double? = null) {
        scope.launch {
            val r = host.useMachine(exercise, id, load)
            when {
                r.view != null -> { view = r.view; needsWeight = null; first = ""; wrong = null }
                r.reason == "NEEDS_WEIGHT" -> { needsWeight = id; wrong = null }
                else -> { needsWeight = null; wrong = r.message }
            }
        }
    }
    fun edit(m: LiftMachine?) {
        val w = if (m == null) v.start else m.weights
        editing = m?.id ?: ""; name = m?.label.orEmpty(); wrong = null; needsWeight = null
        low = w?.let { plain(it.minimum) }.orEmpty(); high = w?.let { plain(it.maximum) }.orEmpty(); step = w?.let { plain(it.increment) }.orEmpty()
    }

    ExtrasCard("lift_machines_card") {
        Text("Machines", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
        Text(
            if (v.machines.size > 1) "Each keeps its own weights and records. The next workout is on the one in use."
            else "Do this lift on more than one machine? Add each, and it keeps its own weights and records.",
            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        v.machines.forEach { m ->
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(m.label, style = MaterialTheme.typography.titleSmall)
                    Text(m.text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                if (m.using) ExpressiveChipBadge(text = "IN USE", containerColor = MaterialTheme.colorScheme.primaryContainer, contentColor = MaterialTheme.colorScheme.onPrimaryContainer)
                else OutlinedButton(onClick = { use(m.id) }, modifier = Modifier.testTag("machine_use_${m.label}")) { Text("Use") }
                IconButton(onClick = { edit(m) }, modifier = Modifier.testTag("machine_edit_${m.label}")) { Icon(Icons.Filled.Edit, contentDescription = "Change ${m.label}") }
            }
            if (needsWeight == m.id) {
                Text("No history on that machine yet. What will you start with?", style = MaterialTheme.typography.bodySmall)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NumberField(first, "First weight ($unit)", "machine_first_weight", Modifier.weight(1f)) { first = it }
                    Button(onClick = { use(m.id, number(first)) }, enabled = number(first) != null, modifier = Modifier.testTag("machine_first_use")) { Text("Switch") }
                }
            }
        }
        val id = editing
        if (id != null) {
            val old = v.machines.find { it.id == id }
            // A plate-loaded machine has no range of its own to change.
            val ranged = old == null || old.weights != null
            val weights = number(low)?.let { a -> number(high)?.let { b -> number(step)?.let { s -> MachineWeights(a, b, s, unit) } } }
            OutlinedTextField(
                value = name, onValueChange = { name = it.take(40); wrong = null }, singleLine = true, label = { Text("Name") },
                supportingText = { Text("Something you'll recognize, like the maker or where it stands.") }, modifier = Modifier.fillMaxWidth().testTag("machine_name"),
            )
            if (ranged) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                NumberField(low, "Lightest", "machine_low", Modifier.weight(1f)) { low = it; wrong = null }
                NumberField(high, "Heaviest", "machine_high", Modifier.weight(1f)) { high = it; wrong = null }
                NumberField(step, "Step ($unit)", "machine_step", Modifier.weight(1f)) { step = it; wrong = null }
            }
            wrong?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { editing = null; wrong = null }) { Text("Cancel") }
                Button(
                    onClick = { change { host.saveMachine(exercise, old?.id, name.trim(), weights.takeIf { ranged }) } },
                    enabled = name.isNotBlank() && (!ranged || weights != null), modifier = Modifier.testTag("machine_save"),
                ) { Text(if (old == null) "Add machine" else "Save") }
                if (old?.own == true) TextButton(onClick = { change { host.removeMachine(exercise, old.id) } }, modifier = Modifier.testTag("machine_remove")) { Text("Remove") }
            }
        } else {
            wrong?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error) }
            OutlinedButton(onClick = { edit(null) }, modifier = Modifier.fillMaxWidth().testTag("machine_add")) { Text("Add a machine") }
        }
    }
}

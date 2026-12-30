// Pursuit Iron — ui/screens/BuilderAdvancedCard.kt
//
// The builder's advanced options: the web's Advanced screen. Every row reaches
// the engine; one that doesn't fit the program being built isn't shown.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.engine.EngineBuilder
import io.github.extracteddeath.pursuitiron.model.AdvancedOptions
import io.github.extracteddeath.pursuitiron.model.BuilderDraft
import io.github.extracteddeath.pursuitiron.model.ExerciseCatalog
import io.github.extracteddeath.pursuitiron.model.ProgramConstraints
import io.github.extracteddeath.pursuitiron.ui.components.asHeading

private val CAP_MUSCLES = listOf(
    "chest" to "Chest", "back" to "Back", "quads" to "Quads", "hamstrings" to "Hamstrings", "glutes" to "Glutes", "side_delts" to "Side delts",
    "rear_delts" to "Rear delts", "front_delts" to "Front delts", "biceps" to "Biceps", "triceps" to "Triceps", "calves" to "Calves", "core" to "Core",
)
private val MINIMUM_MUSCLES = listOf("lats" to "Lats", "upper_back" to "Upper back", "traps" to "Traps", "forearms" to "Forearms") + CAP_MUSCLES
private val PAIRINGS = listOf("none" to "Off, you choose", "superset" to "Supersets", "ordered_sequence" to "Ordered sequence")

@Composable
internal fun BuilderAdvancedCard(
    draft: BuilderDraft,
    constraints: ProgramConstraints,
    onUpdate: (ProgramConstraints) -> Unit,
    /** Lifts the engine leaves out of every program, as the web's Exclude exercises. */
    excluded: Set<String> = emptySet(),
    onExclude: (String) -> Unit = {},
    onInclude: (String) -> Unit = {},
) {
    val a = constraints.advanced
    fun set(next: AdvancedOptions) = onUpdate(constraints.copy(advanced = next))
    var open by rememberSaveable { mutableStateOf(false) }
    val limits = EngineBuilder.takesSetLimits(draft)
    val minimums = EngineBuilder.takesMinimums(draft)

    Surface(shape = MaterialTheme.shapes.extraLarge, color = MaterialTheme.colorScheme.surfaceContainerLow, modifier = Modifier.fillMaxWidth().testTag("builder_advanced_card")) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Advanced options", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
            Text(
                "Reps, effort, rest and progression are set for each lift from your goal. The last step shows the whole program.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            TextButton(onClick = { open = !open }, modifier = Modifier.testTag("builder_advanced_toggle")) { Text(if (open) "Hide options" else "Show options") }
            if (!open) return@Column

            Option("Balance sets and time", "Moves accessories between days while keeping the weekly amount", a.balanceSessions, "adv_balance") { set(a.copy(balanceSessions = it)) }
            Option("Forearms on lower days", "Eases crowded upper days", a.forearmsOnLower, "adv_forearms") { set(a.copy(forearmsOnLower = it)) }
            Option("Triceps on lower days", "Balances upper-day time", a.tricepsOnLower, "adv_triceps") { set(a.copy(tricepsOnLower = it)) }
            Option("Warm-up sets", "Before the first working set of main lifts", a.warmups, "adv_warmups") { set(a.copy(warmups = it)) }
            Choice("Main-lift loading", listOf(false to "Top set + back-off", true to "Straight sets"), a.straightSets, "adv_loading") { set(a.copy(straightSets = it)) }
            if (constraints.allowSupersets) Choice("Automatic pairing", PAIRINGS, a.pairing, "adv_pairing") { set(a.copy(pairing = it)) }

            if (limits) {
                val paired = constraints.allowSupersets && a.pairing != "none"
                Choice("Weekly ramp", listOf(false to "Adds sets week to week", true to "Same sets every week"), a.flatRamp, "adv_ramp") { set(a.copy(flatRamp = it)) }
                if (paired) Note("Turn automatic pairing off to cap sets.")
                else {
                    Choice("Sets per accessory, per session", listOf(null to "Automatic") + listOf(2, 3, 4, 5, 6, 8).map { it to "Up to $it" }, a.maxAccessorySets, "adv_accessory") { set(a.copy(maxAccessorySets = it)) }
                    MuscleSets("Session caps", "The most direct sets for a muscle in one session. Up to 4 muscles.", CAP_MUSCLES, a.sessionCaps, "adv_cap") { set(a.copy(sessionCaps = it)) }
                }
            } else Note("Weekly ramp and set caps need a fixed Hypertrophy program without a deload week.")
            if (minimums) MuscleSets("Weekly minimums", "The fewest direct sets a week for a muscle. Up to 4 muscles.", MINIMUM_MUSCLES, a.minimumSets, "adv_min") { set(a.copy(minimumSets = it)) }
            Excluded(excluded, onExclude, onInclude)
            if (a != AdvancedOptions()) TextButton(onClick = { set(AdvancedOptions()) }, modifier = Modifier.testTag("adv_reset")) { Text("Reset advanced options") }
        }
    }
}

@Composable
private fun Option(title: String, detail: String, on: Boolean, tag: String, onChange: (Boolean) -> Unit) =
    ConstraintToggleRow(title = title, subtitle = detail, checked = on, onToggle = { onChange(!on) }, tag = tag)

@Composable
private fun Note(text: String) = Text(text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun <T> Choice(title: String, options: List<Pair<T, String>>, picked: T, tag: String, onPick: (T) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
    Text(title, style = MaterialTheme.typography.titleSmall)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEachIndexed { i, (value, label) -> SelectablePill(label = label, selected = value == picked, onClick = { onPick(value) }, tag = "${tag}_$i") }
    }
}

/** A number of sets for up to four muscles, 2 to 20 each. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MuscleSets(title: String, detail: String, muscles: List<Pair<String, String>>, sets: Map<String, Int>, tag: String, onChange: (Map<String, Int>) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
    Text(title, style = MaterialTheme.typography.titleSmall)
    Note(detail)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        muscles.forEach { (id, name) ->
            SelectablePill(label = name, selected = id in sets, tag = "${tag}_$id", onClick = { if (id in sets) onChange(sets - id) else if (sets.size < 4) onChange(sets + (id to 6)) })
        }
    }
    muscles.filter { it.first in sets }.forEach { (id, name) ->
        val n = sets.getValue(id)
        BuilderMiniStepperRow(
            label = name, valueLabel = "$n sets", tagPrefix = "${tag}_$id",
            onMinus = { onChange(sets + (id to (n - 1).coerceAtLeast(2))) }, onPlus = { onChange(sets + (id to (n + 1).coerceAtMost(20))) },
        )
    }
}

/** The web's Exclude exercises: search the catalog, leave a lift out, or bring it back. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Excluded(excluded: Set<String>, onExclude: (String) -> Unit, onInclude: (String) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
    var query by rememberSaveable { mutableStateOf("") }
    val names = excluded.associateWith { ExerciseCatalog.findByIdOrName(it, it)?.name ?: it }
    Text("Exclude exercises", style = MaterialTheme.typography.titleSmall)
    Note(if (excluded.isEmpty()) "Search the catalog to leave out a specific exercise." else "${excluded.size} excluded from your programs")
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        names.entries.sortedBy { it.value }.forEach { (id, name) ->
            TextButton(onClick = { onInclude(id) }, modifier = Modifier.testTag("adv_include_$id")) { Text("Remove exclusion · $name") }
        }
    }
    OutlinedTextField(
        value = query, onValueChange = { query = it }, singleLine = true,
        label = { Text("Search exercises") }, modifier = Modifier.fillMaxWidth().testTag("adv_exclude_search"),
    )
    val results = if (query.isBlank()) emptyList() else ExerciseCatalog.search(query.trim()).filter { it.id !in excluded }.take(20)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        results.forEach { lift ->
            TextButton(onClick = { onExclude(lift.id); query = "" }, enabled = excluded.size < 100, modifier = Modifier.testTag("adv_exclude_${lift.id}")) { Text("Exclude ${lift.name}") }
        }
    }
}

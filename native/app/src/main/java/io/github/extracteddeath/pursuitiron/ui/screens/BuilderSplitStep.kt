// Pursuit Iron — ui/screens/BuilderSplitStep.kt
//
// The builder's split step: the engine's splits for the days picked, best fit
// first, and which of the big four run as main lifts (the web's Main lifts
// screen). The ranking, the days and every sentence about them are the
// engine's (builder-guide.mjs); this only draws them.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.material3.Icon
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.model.MainLiftChoice
import io.github.extracteddeath.pursuitiron.model.ProgramSplit
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.chosen
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import iron.shared.BuilderLift
import iron.shared.LiftChoices
import iron.shared.SplitChoice

/** Before the engine's first answer the splits show by name, unranked. */
@Composable
internal fun RankedSplitSelector(options: List<SplitChoice>, days: Int, selected: ProgramSplit, onSelect: (ProgramSplit) -> Unit) {
    val extended = LocalPursuitColors.current
    // An answer for other days is about to be replaced.
    val ranked = options.mapNotNull { o -> ProgramSplit.ofEngine(o.id)?.takeIf { days in it.days }?.let { it to o } }
    val rows = ranked.ifEmpty { ProgramSplit.forDays(days).map { it to null } }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        rows.forEachIndexed { i, (split, choice) ->
            val on = split == selected
            Surface(
                onClick = { onSelect(split) },
                shape = MaterialTheme.shapes.extraLarge,
                color = if (on) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.25f) else MaterialTheme.colorScheme.surfaceContainerLow,
                border = BorderStroke(if (on) 1.5.dp else 1.dp, if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth().testTag("ranked_split_${split.engineId}").chosen(on),
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            if (choice == null) split.label else "${i + 1}. ${split.label}",
                            style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f),
                        )
                        if (choice?.recommended == true) {
                            ExpressiveChipBadge(text = "Recommended", containerColor = extended.amberContainer, contentColor = extended.onAmberContainer)
                        }
                    }
                    if (choice != null) {
                        Text((if (choice.method) "Named method · " else "") + choice.days.joinToString(" · "), style = MaterialTheme.typography.bodySmall)
                        Text(
                            choice.reason, style = MaterialTheme.typography.bodySmall,
                            color = if (choice.issue.isBlank()) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.error,
                        )
                    }
                }
            }
        }
    }
}

/** [onChange] gets every lift's choices, or null to follow the goal again. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun BuilderLiftsCard(lifts: LiftChoices?, onChange: (Map<String, MainLiftChoice>?) -> Unit, edited: Boolean) {
    var open by rememberSaveable { mutableStateOf(false) }
    // Colored, so it isn't missed among the splits (Haiden, Dec 29).
    Surface(
        shape = MaterialTheme.shapes.extraLarge, color = if (open) MaterialTheme.colorScheme.surfaceContainerLow else MaterialTheme.colorScheme.primaryContainer,
        modifier = Modifier.fillMaxWidth().testTag("builder_lifts_card"),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.fillMaxWidth().let { if (lifts == null || lifts.method) it else it.clickable(role = Role.Button) { open = !open }.testTag("builder_lifts_toggle") },
            ) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(if (lifts?.method == true) "Main lifts" else "Choose your main lifts", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Text(lifts?.summary ?: "Checking your lifts…", style = MaterialTheme.typography.bodySmall)
                }
                if (lifts?.method == false) Icon(if (open) Icons.Filled.KeyboardArrowUp else Icons.Filled.KeyboardArrowDown, contentDescription = if (open) "Hide lifts" else "Choose lifts")
            }
            if (lifts == null) return@Column
            if (lifts.method) {
                Small("This method decides which lifts are trained heavy and on which day. Pick a general split to choose them yourself.")
                return@Column
            }
            // Worth seeing without opening: the program can't be built like this.
            lifts.warnings.forEach { Small(it, error = true) }
            lifts.refused?.let { Small("${it.title}. ${it.text}", error = true) }
            if (!open) return@Column

            Small("Pick which of the big four you train as main lifts. None are required.")
            fun set(key: String, next: BuilderLift) = onChange((lifts.chosen + (key to next)).mapValues { (_, x) -> MainLiftChoice(x.on, x.importance, x.perWeek, x.variant, x.first) })
            lifts.lifts.forEach { lift ->
                val now = lifts.chosen.getValue(lift.key)
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                ConstraintToggleRow(title = lift.name, subtitle = lift.detail, checked = now.on, onToggle = { set(lift.key, now.copy(on = !now.on)) }, tag = "lift_${lift.key}")
                if (now.on) {
                    Pills("Importance", lifts.importance, now.importance, "lift_${lift.key}_importance") { set(lift.key, now.copy(importance = it)) }
                    Pills("Per week", listOf(1, 2, 3).map { it to "$it×" }, now.perWeek, "lift_${lift.key}_per_week") { set(lift.key, now.copy(perWeek = it)) }
                    // Flat, incline or close-grip, picked for each of its days.
                    lift.versions.forEach { (key, day) ->
                        Pills(day, lift.variants.mapIndexed { i, name -> i to name }, if (key == "first") now.first else now.variant, "lift_${lift.key}_$key") {
                            set(lift.key, if (key == "first") now.copy(first = it) else now.copy(variant = it))
                        }
                    }
                    lift.note?.let { Small(it) }
                }
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            lifts.days.forEach { (day, what) ->
                Column { Text(day, style = MaterialTheme.typography.titleSmall); Small(what) }
            }
            if (edited) TextButton(onClick = { onChange(null) }, modifier = Modifier.testTag("builder_lifts_reset")) { Text("Follow my goal") }
        }
    }
}

@Composable
private fun Small(text: String, error: Boolean = false) =
    Text(text, style = MaterialTheme.typography.bodySmall, color = if (error) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun <T> Pills(title: String, options: List<Pair<T, String>>, picked: T, tag: String, onPick: (T) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
    Text(title, style = MaterialTheme.typography.labelMedium)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEachIndexed { i, (value, label) -> SelectablePill(label = label, selected = value == picked, onClick = { onPick(value) }, tag = "${tag}_$i") }
    }
}

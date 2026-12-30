// Pursuit Iron — ui/screens/BuilderLiftsCard.kt
//
// The builder's last step: the swaps picked and the sheet to swap or ban a lift
// (Haiden, Dec 27); the cycle review's days are where a lift is tapped (Dec 28).
// A swap is made when the program is built; a ban leaves the lift out of this
// program and every new one. Both come back from the engine, and a swap the
// program can no longer keep says why.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.ui.theme.GlassSheet
import iron.shared.CreationSwapOption
import iron.shared.CreationSwapOptions
import iron.shared.LiftSwapResult
import iron.shared.PlanWeeks

internal data class PickedLift(val dayId: String, val slotId: String, val exerciseId: String, val name: String)

@OptIn(ExperimentalMaterial3Api::class, androidx.compose.ui.ExperimentalComposeUiApi::class)
@Composable
internal fun BuilderLiftsCard(
    plan: PlanWeeks,
    swaps: List<LiftSwapResult>,
    loadOptions: suspend (dayId: String, slotId: String) -> CreationSwapOptions,
    onSwap: (dayId: String, slotId: String, exerciseId: String) -> Unit,
    onUndoSwap: (Int) -> Unit,
    onBan: (exerciseId: String, name: String) -> Unit,
    // The cycle review above lists the lifts to tap (Haiden, Dec 28: one list,
    // not two); this card then holds the swaps made and the sheet. [showDays]
    // draws the days here only when there is no cycle review to tap.
    showDays: Boolean = true,
    picked: PickedLift? = null,
    onPick: (PickedLift?) -> Unit = {},
    updating: Boolean = false,
) {
    var shown by remember(plan.weeks.size) { mutableIntStateOf(0) }
    val week = plan.weeks.getOrNull(shown) ?: plan.weeks.firstOrNull() ?: return
    val swappedIn = swaps.filter { it.kept }.map { it.swap.exerciseId }.toSet()
    if (showDays || swaps.isNotEmpty() || updating) Surface(
        shape = MaterialTheme.shapes.extraLarge, color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth().testTag("builder_lifts"),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (showDays) {
                Text("Your lifts", style = MaterialTheme.typography.titleLarge, modifier = Modifier.asHeading())
                Text("Tap a lift to swap it or ban it.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            } else Text("Your swaps", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
            if (updating) LinearProgressIndicator(modifier = Modifier.fillMaxWidth().testTag("builder_swap_updating"))
            swaps.forEachIndexed { i, s ->
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().testTag("builder_swap_$i")) {
                    Text(
                        if (s.kept) "You swapped ${s.from} for ${s.to}." else "Your swap of ${s.from ?: "a lift"} can't be kept. ${s.why.orEmpty()}",
                        style = MaterialTheme.typography.bodySmall,
                        color = if (s.kept) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.error,
                        modifier = Modifier.weight(1f),
                    )
                    TextButton(onClick = { onUndoSwap(i) }, enabled = !updating) { Text(if (s.kept) "Undo" else "Remove") }
                }
            }
            if (showDays && plan.weeks.size > 1) Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                plan.weeks.forEachIndexed { i, w -> FilterChip(selected = i == shown, onClick = { shown = i }, label = { Text("Week ${w.week}") }) }
            }
            if (showDays) week.days.forEach { day ->
                Surface(shape = MaterialTheme.shapes.large, color = MaterialTheme.colorScheme.surface, modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(vertical = 8.dp)) {
                        Text(day.title, style = MaterialTheme.typography.titleSmall, modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp))
                        day.preview.forEachIndexed { i, (name, dose) ->
                            val (slotId, exerciseId) = day.slots.getOrNull(i) ?: ("" to "")
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                modifier = Modifier.fillMaxWidth()
                                    .clickable(enabled = slotId.isNotEmpty() && !slotId.startsWith("own:"), role = Role.Button) { onPick(PickedLift(day.dayId, slotId, exerciseId, name)) }
                                    .padding(horizontal = 12.dp, vertical = 10.dp)
                                    .testTag("builder_lift_${day.dayId}_$i"),
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(name, style = MaterialTheme.typography.bodyMedium)
                                    if (exerciseId in swappedIn) Text("Your swap", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                                }
                                Text(dose, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
            }
        }
    }
    picked?.let { lift ->
        var options by remember(lift) { mutableStateOf<CreationSwapOptions?>(null) }
        LaunchedEffect(lift) { options = loadOptions(lift.dayId, lift.slotId) }
        GlassSheet(onDismissRequest = { onPick(null) }, sheetState = rememberModalBottomSheetState()) {
            // A sheet is its own window, so the app's test ids are switched on here too.
            Column(
                modifier = Modifier.semantics { testTagsAsResourceId = true }.verticalScroll(rememberScrollState()).padding(horizontal = 24.dp).padding(bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(lift.name, style = MaterialTheme.typography.titleLarge, modifier = Modifier.asHeading())
                Text("Swap it for · closest first", style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                when (val found = options) {
                    null -> LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                    // The engine's reason when nothing can be offered, as on the web.
                    else -> if (found.options.isEmpty()) Text(found.why ?: "Nothing can take its place in this program.", style = MaterialTheme.typography.bodyMedium)
                    else found.options.forEach { o ->
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.fillMaxWidth().clickable(role = Role.Button) { onSwap(lift.dayId, lift.slotId, o.exerciseId); onPick(null) }
                                .padding(vertical = 12.dp).testTag("builder_swap_option_${o.exerciseId}"),
                        ) {
                            Text(o.name, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
                            o.muscle?.let { Text(it, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        }
                    }
                }
                OutlinedButton(
                    onClick = { onBan(lift.exerciseId, lift.name); onPick(null) },
                    modifier = Modifier.fillMaxWidth().padding(top = 8.dp).testTag("builder_ban"),
                ) { Text("Ban ${lift.name}") }
                Text("A banned lift is left out of this program and every new one. You can bring it back in Advanced settings.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

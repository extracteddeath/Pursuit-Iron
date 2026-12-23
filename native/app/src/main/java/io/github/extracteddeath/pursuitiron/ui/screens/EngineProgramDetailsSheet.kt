// Pursuit Iron — ui/screens/EngineProgramDetailsSheet.kt
//
// Program details for a program the engine built, one block at a time: weekly
// sets, each muscle's sets, and every lift's dose, all from the engine's plan.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.engine.EngineDetails
import io.github.extracteddeath.pursuitiron.engine.currentWeek
import io.github.extracteddeath.pursuitiron.engine.muscleVolumes
import io.github.extracteddeath.pursuitiron.ui.components.WeeklySetsVolumeCard
import iron.shared.PlanWeek

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
internal fun EngineProgramDetailsSheet(
    programName: String,
    weeks: List<PlanWeek>,
    /** The editor holds changes that aren't in the program yet. */
    unsaved: Boolean,
    /** What the lifter asked for in the builder. */
    choices: List<Pair<String, String>>,
    onDismiss: () -> Unit,
) {
    val blocks = remember(weeks) { EngineDetails.blocks(weeks) }
    var week by remember(weeks) { mutableIntStateOf(weeks.currentWeek()?.week ?: 1) }
    val block = blocks.find { b -> b.weeks.any { it.week == week } } ?: blocks.first()
    var choicesOpen by remember { mutableStateOf(false) }
    var musclesOpen by remember { mutableStateOf(true) }
    var liftsOpen by remember { mutableStateOf(true) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        scrimColor = MaterialTheme.colorScheme.scrim.copy(alpha = 0.55f),
    ) {
        Column(modifier = Modifier.fillMaxWidth().fillMaxHeight(0.92f)) {
            Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Program details", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                    Text(
                        "$programName · ${weeks.size} weeks" + if (unsaved) " · your unsaved edits aren't counted" else "",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                IconButton(onClick = onDismiss, modifier = Modifier.testTag("program_details_close")) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
            }
            LazyColumn(
                modifier = Modifier.fillMaxWidth().weight(1f),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 14.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (blocks.size > 1) item {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        blocks.forEach { b ->
                            val first = b.weeks.first().week; val last = b.weeks.last().week
                            FilterChip(selected = b == block, onClick = { week = first }, label = { Text("${b.title} · ${if (first == last) "W$first" else "W$first–$last"}") })
                        }
                    }
                }
                item { VolumeLoadWaveCard(wavePoints = block.wave, selectedWeek = week, onSelectWeek = { week = it }) }
                item {
                    val shown = block.weeks.first { it.week == week }
                    WeeklySetsVolumeCard(
                        title = "Weekly sets", subtitle = "Direct · Credited", volumes = shown.muscleVolumes(), showTodaySplit = false,
                        footerText = "Planned for week $week. Tick = the week's minimum. Credited sets come from other lifts.",
                    )
                }
                item {
                    ExpandableAnalyticsCard(
                        title = "Volume across the block", subtitle = "Direct and credited sets. Amber: direct sets under the week's minimum",
                        expanded = musclesOpen, onToggle = { musclesOpen = !musclesOpen }, testTag = "details_block_matrix_card",
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(modifier = Modifier.fillMaxWidth()) {
                                Text("Muscle", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.width(86.dp))
                                block.wave.forEach {
                                    Text("W${it.week}", style = MaterialTheme.typography.labelSmall, textAlign = TextAlign.Center, fontWeight = if (it.week == week) FontWeight.Bold else FontWeight.Medium, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
                                }
                            }
                            block.muscles.forEach { BlockMatrixGridRow(row = it, hasDeload = block.hasRecovery, selectedWeek = block.weeks.indexOfFirst { w -> w.week == week } + 1) }
                        }
                    }
                }
                item {
                    ExpandableAnalyticsCard(
                        title = "Lift progression", subtitle = "Week $week of ${weeks.size}, against the week before",
                        expanded = liftsOpen, onToggle = { liftsOpen = !liftsOpen }, testTag = "details_lift_progression_card",
                    ) {
                        val at = block.weeks.indexOfFirst { it.week == week }
                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            block.lifts.filter { it.weeks[at] != "—" }.groupBy { it.day }.forEach { (day, lifts) ->
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text(day, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                                    lifts.forEach { lift ->
                                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                            Text(lift.name, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                                            Column(horizontalAlignment = Alignment.End) {
                                                Text(lift.weeks[at], style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold)
                                                lift.weeks.getOrNull(at - 1)?.takeIf { it != "—" && it != lift.weeks[at] }?.let {
                                                    Text("was $it", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                            Text("Weights come from what you log.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
                item {
                    ExpandableAnalyticsCard(
                        title = "How this was built", subtitle = "Your choices in the builder",
                        expanded = choicesOpen, onToggle = { choicesOpen = !choicesOpen }, testTag = "details_how_built_card",
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            choices.forEach { (name, value) ->
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    Text(name.lowercase().replaceFirstChar { it.uppercase() }, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.width(110.dp))
                                    Text(value, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

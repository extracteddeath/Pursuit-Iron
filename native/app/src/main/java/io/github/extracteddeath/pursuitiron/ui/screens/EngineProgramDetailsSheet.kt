// Pursuit Iron — ui/screens/EngineProgramDetailsSheet.kt
//
// Program details for a program the engine built. The Overview, Lifts and
// Muscles tabs are the web Program detail screen's own values (shared-host
// programDetail, rewrite-engine/program-detail-view.mjs). Below them, Android
// adds the block's muscle matrix and each lift's dose by day, from the
// engine's weeks.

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
import iron.shared.PlanWeek
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.runtime.LaunchedEffect
import io.github.extracteddeath.pursuitiron.model.BlockWeekWavePoint
import iron.shared.DetailBar
import iron.shared.ProgramDetail

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
internal fun EngineProgramDetailsSheet(
    programName: String,
    weeks: List<PlanWeek>,
    /** The editor holds changes that aren't in the program yet. */
    unsaved: Boolean,
    /** What the lifter asked for in the builder. */
    choices: List<Pair<String, String>>,
    /** The engine's Program detail for the main lift at that index; null without one. */
    detail: suspend (Int) -> ProgramDetail?,
    onDismiss: () -> Unit,
) {
    val blocks = remember(weeks) { EngineDetails.blocks(weeks) }
    var week by remember(weeks) { mutableIntStateOf(weeks.currentWeek()?.week ?: 1) }
    val block = blocks.find { b -> b.weeks.any { it.week == week } } ?: blocks.first()
    var tab by remember { mutableIntStateOf(0) }
    var lift by remember { mutableIntStateOf(0) }
    var shown by remember { mutableStateOf<ProgramDetail?>(null) }
    LaunchedEffect(weeks, lift) { shown = runCatching { detail(lift) }.getOrNull() ?: shown }
    var choicesOpen by remember { mutableStateOf(false) }
    var musclesOpen by remember { mutableStateOf(false) }
    var liftsOpen by remember { mutableStateOf(false) }
    val d = shown

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        scrimColor = MaterialTheme.colorScheme.scrim.copy(alpha = 0.55f),
    ) {
        Column(modifier = Modifier.fillMaxWidth().fillMaxHeight(0.92f)) {
            Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(d?.name ?: programName, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                    Text(
                        (d?.subtitle ?: "${weeks.size} weeks") + if (unsaved) " · your unsaved edits aren't counted" else "",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                IconButton(onClick = onDismiss, modifier = Modifier.testTag("program_details_close")) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
            }
            val tabs = d?.tabs?.takeIf { it.isNotEmpty() } ?: listOf("Overview", "Lifts", "Muscles")
            PrimaryTabRow(selectedTabIndex = tab, containerColor = MaterialTheme.colorScheme.surfaceContainerLow) {
                tabs.forEachIndexed { i, t -> Tab(selected = tab == i, onClick = { tab = i }, text = { Text(t) }, modifier = Modifier.testTag("details_tab_$i")) }
            }
            LazyColumn(
                modifier = Modifier.fillMaxWidth().weight(1f),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 14.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (d == null) item {
                    Text("Reading the program…", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else when (tab) {
                    0 -> {
                        item {
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                d.tags.forEachIndexed { i, t -> DetailTag(t, current = i == 0) }
                            }
                        }
                        item {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(d.heroTitle, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                                Text(d.heroDetail, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                        item {
                            VolumeLoadWaveCard(
                                wavePoints = block.weeks.zip(d.wave).map { (w, b) -> BlockWeekWavePoint(w.week, b.value.toInt(), w.phase == "Recovery" || w.phase == "Deload") },
                                selectedWeek = week, onSelectWeek = { week = it },
                            )
                        }
                        item { DetailNote(d.waveNote) }
                        item {
                            DetailSection("This block's progression") {
                                d.methods.forEach { DetailRow(it.group, it.methods, now = false) }
                            }
                        }
                        item {
                            DetailSection("Per week: planned / done") {
                                d.weeks.forEach { DetailRow(it.label, it.value, now = it.current) }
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
                    1 -> {
                        if (d.lifts.isNotEmpty()) item {
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                d.lifts.forEachIndexed { i, l -> FilterChip(selected = i == d.selectedLift, onClick = { lift = i }, label = { Text(l.name) }) }
                            }
                        }
                        item {
                            DetailSection(d.liftTitle) { DetailBars(d.liftBars) }
                        }
                        item { DetailNote(d.liftNote) }
                        item {
                            ExpandableAnalyticsCard(
                                title = "Every lift by day", subtitle = "Week $week of ${weeks.size}, against the week before",
                                expanded = liftsOpen, onToggle = { liftsOpen = !liftsOpen }, testTag = "details_lift_progression_card",
                            ) {
                                val at = block.weeks.indexOfFirst { it.week == week }
                                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                    block.lifts.filter { it.weeks[at] != "—" }.groupBy { it.day }.forEach { (day, lifts) ->
                                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                            Text(day, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                                            lifts.forEach { l ->
                                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                                    Text(l.name, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                                                    Column(horizontalAlignment = Alignment.End) {
                                                        Text(l.weeks[at], style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold)
                                                        l.weeks.getOrNull(at - 1)?.takeIf { it != "—" && it != l.weeks[at] }?.let {
                                                            Text("was $it", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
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
                    else -> {
                        item {
                            DetailSection(d.musclesTitle) {
                                d.muscles.forEach { m -> DetailMuscleRow(m.muscle, m.text, m.directShare, m.creditedShare) }
                            }
                        }
                        item { DetailNote(d.musclesNote) }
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
                    }
                }
            }
        }
    }
}

@Composable
private fun DetailTag(text: String, current: Boolean) {
    Surface(
        shape = RoundedCornerShape(999.dp),
        color = if (current) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerHigh,
    ) {
        Text(
            text, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold,
            color = if (current) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
        )
    }
}

@Composable
private fun DetailNote(text: String) {
    if (text.isNotEmpty()) Text(text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable
private fun DetailSection(title: String, content: @Composable () -> Unit) {
    Surface(shape = MaterialTheme.shapes.extraLarge, color = MaterialTheme.colorScheme.surfaceContainer) {
        Column(modifier = Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(title.uppercase(), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant)
            content()
        }
    }
}

@Composable
private fun DetailRow(label: String, value: String, now: Boolean) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = MaterialTheme.typography.bodyMedium, fontWeight = if (now) FontWeight.Bold else FontWeight.Normal, modifier = Modifier.weight(1f))
        Text(value, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.End)
        if (now) DetailTag("Now", current = true)
    }
}

/** Bars scaled by the engine (height 0–1); the current week in the primary colour. */
@Composable
private fun DetailBars(bars: List<DetailBar>) {
    Row(modifier = Modifier.fillMaxWidth().height(120.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
        bars.forEach { b ->
            Column(modifier = Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(b.text, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
                Box(
                    modifier = Modifier.fillMaxWidth().height((6 + 74 * b.height).dp).background(
                        when { b.current -> MaterialTheme.colorScheme.primary; b.future -> MaterialTheme.colorScheme.surfaceContainerHighest; else -> MaterialTheme.colorScheme.primaryContainer },
                        RoundedCornerShape(8.dp),
                    ),
                )
                Text(b.label, style = MaterialTheme.typography.labelSmall, fontWeight = if (b.current) FontWeight.ExtraBold else FontWeight.Normal,
                    color = if (b.current) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

/** Direct then credited, each a share of the card's scale, as on the web. */
@Composable
private fun DetailMuscleRow(muscle: String, text: String, direct: Float, credited: Float) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(muscle, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.width(96.dp))
        Row(modifier = Modifier.weight(1f).height(10.dp).background(MaterialTheme.colorScheme.surfaceContainerHighest, RoundedCornerShape(5.dp))) {
            if (direct > 0f) Box(modifier = Modifier.weight(direct.coerceIn(0.001f, 1f)).fillMaxSize().background(MaterialTheme.colorScheme.primary, RoundedCornerShape(5.dp)))
            if (credited > 0f) Box(modifier = Modifier.weight(credited.coerceIn(0.001f, 1f)).fillMaxSize().background(MaterialTheme.colorScheme.tertiary, RoundedCornerShape(5.dp)))
            val rest = (1f - direct - credited).coerceAtLeast(0f)
            if (rest > 0f) Box(modifier = Modifier.weight(rest))
        }
        Text(text, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.width(56.dp), textAlign = TextAlign.End)
    }
}

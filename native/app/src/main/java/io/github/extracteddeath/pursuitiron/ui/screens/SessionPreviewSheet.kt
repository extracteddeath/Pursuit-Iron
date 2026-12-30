// Pursuit Iron — ui/screens/SessionPreviewSheet.kt
//
// The workout at a glance before starting: how long it takes, each lift's time
// and rest, and a shorter version for less time. Times and what a shorter
// workout keeps come from the shared engine (iron.shared.SessionPreview).

package io.github.extracteddeath.pursuitiron.ui.screens

import io.github.extracteddeath.pursuitiron.ui.LocalEffortScale
import androidx.compose.material.icons.filled.SwapHoriz
import io.github.extracteddeath.pursuitiron.engine.slotId
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.material3.TextButton
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.ui.components.chosen
import io.github.extracteddeath.pursuitiron.viewmodel.SnackbarNotice
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import io.github.extracteddeath.pursuitiron.model.formatRestDuration
import io.github.extracteddeath.pursuitiron.ui.components.TermChips
import io.github.extracteddeath.pursuitiron.ui.theme.GlassSheet
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import iron.shared.SessionLength
import iron.shared.SessionPreview
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

/** "Done around 6:20 PM", in the phone's own time format. */
internal fun doneAround(seconds: Int, now: LocalTime = LocalTime.now()): String =
    "Done around " + now.plusSeconds(seconds.toLong()).format(DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT))

internal fun minutes(seconds: Int) = (seconds + 59) / 60

/** Words for a time choice: its sets, or why it can't be used. */
internal fun SessionLength.note(): String = when (status) {
    "fits" -> "all of it"
    "shorter" -> "$sets sets"
    "too_short" -> "too short"
    else -> "not available"
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SessionPreviewSheet(
    title: String,
    exercises: List<WorkoutExercise>,
    /** Null for a workout the engine didn't plan: it shows without times. */
    preview: SessionPreview?,
    inProgress: Boolean,
    /** A rest day shows the next workout whole; the engine shortens one only on its own day. */
    restDay: Boolean,
    onStart: (Int?) -> Unit,
    onInspect: (String) -> Unit,
    onSwap: (WorkoutExercise) -> Unit,
    /** The slots the engine can swap for this workout. */
    swappable: Set<String>,
    /** The slots with a main lift, which stays the same lift all program. */
    mainLifts: Set<String>,
    /** By slot, the program's lift that a swapped one stands in for. */
    swapped: Map<String, String>,
    /** What a swap made here just did, with its Undo: the app's own notice is behind the sheet. */
    notice: SnackbarNotice?,
    onNoticeAction: () -> Unit,
    onDismiss: () -> Unit,
) {
    var picked by remember { mutableStateOf<Int?>(null) }
    val length = preview?.lengths?.find { it.minutes == picked && it.status == "shorter" }
    val seconds = length?.seconds ?: preview?.seconds
    val sets = length?.sets ?: exercises.sumOf { it.sets.size }

    GlassSheet(
        onDismissRequest = onDismiss,
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp).padding(bottom = 20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("SESSION PREVIEW", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                    Text(title, style = MaterialTheme.typography.headlineMedium, modifier = Modifier.asHeading())
                    Text("${exercises.count { length?.keep?.get(it.slotId) != 0 }} exercises", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = onDismiss) { Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close)) }
            }
            Surface(shape = MaterialTheme.shapes.extraLarge, color = MaterialTheme.colorScheme.primaryContainer, contentColor = MaterialTheme.colorScheme.onPrimaryContainer, modifier = Modifier.fillMaxWidth()) {
                Row(modifier = Modifier.padding(20.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(if (seconds == null) "$sets sets" else "${minutes(seconds)} min", style = MaterialTheme.typography.displaySmall)
                        Text(if (seconds == null) "No time estimate for this program" else "$sets working sets", style = MaterialTheme.typography.bodyMedium)
                    }
                    if (seconds != null && !inProgress && !restDay) Text(doneAround(seconds), style = MaterialTheme.typography.bodyMedium)
                }
            }
            if (preview != null && !inProgress && !restDay) TimeChoices(preview, picked) { picked = it }
            val swaps = !inProgress && exercises.any { it.slotId in swappable }
            if (swaps) Text(
                buildAnnotatedString {
                    append("Tap "); appendInlineContent("swap", "the swap button"); append(" to swap a lift.")
                    if (exercises.any { it.slotId in mainLifts }) append(" This program's method sets its main lifts, so they stay.")
                },
                inlineContent = mapOf("swap" to InlineTextContent(Placeholder(16.sp, 16.sp, PlaceholderVerticalAlign.TextCenter)) {
                    Icon(Icons.Filled.SwapHoriz, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                }),
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.testTag("preview_swap_hint"),
            )
            LazyColumn(modifier = Modifier.weight(1f, fill = false), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                itemsIndexed(exercises, key = { _, ex -> ex.id }) { i, ex ->
                    LiftRow(i, exercises.size, ex, preview, swapped[ex.slotId], swaps && ex.slotId in mainLifts, length?.keep?.get(ex.slotId), if (inProgress || ex.slotId !in swappable) null else ({ onSwap(ex) })) { onInspect(ex.id) }
                }
            }
            if (!inProgress) TermChips("rir" to null, "rest" to null)
            if (length != null) Text(
                "Today only. Keeps your main lifts and focus muscles first, with the same rest.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            if (notice != null && !inProgress) Surface(
                shape = RoundedCornerShape(16.dp), color = MaterialTheme.colorScheme.inverseSurface, contentColor = MaterialTheme.colorScheme.inverseOnSurface,
                modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite }.testTag("preview_notice"),
            ) {
                Row(modifier = Modifier.padding(start = 16.dp, end = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(notice.message, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f).padding(vertical = 14.dp))
                    if (notice.actionLabel != null) TextButton(onClick = onNoticeAction, modifier = Modifier.testTag("preview_notice_action")) {
                        Text(notice.actionLabel, color = MaterialTheme.colorScheme.inversePrimary)
                    }
                }
            }
            Button(onClick = { onStart(length?.minutes) }, modifier = Modifier.fillMaxWidth().height(56.dp).testTag("preview_start_button")) {
                Icon(Icons.Filled.PlayArrow, contentDescription = null)
                Text(if (inProgress) "Resume workout" else if (length != null) "Start ${length.minutes}-minute workout" else if (restDay) "Train today anyway" else "Start workout", style = MaterialTheme.typography.titleMedium)
            }
        }
    }
}

@Composable
private fun TimeChoices(preview: SessionPreview, picked: Int?, onPick: (Int?) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("TIME AVAILABLE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TimeChoice("Full", "~${minutes(preview.seconds)} min", picked == null, true, Modifier.weight(1f)) { onPick(null) }
            listOf(45, 30, 20).forEach { m ->
                val option = preview.lengths.find { it.minutes == m }
                TimeChoice("$m min", option?.note().orEmpty(), picked == m, option?.status == "shorter", Modifier.weight(1f)) { onPick(m) }
            }
        }
    }
}

@Composable
private fun TimeChoice(label: String, note: String, selected: Boolean, enabled: Boolean, modifier: Modifier, onClick: () -> Unit) {
    Surface(
        onClick = onClick, enabled = enabled, shape = RoundedCornerShape(18.dp),
        color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerHigh,
        contentColor = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
        modifier = modifier.alpha(if (enabled) 1f else 0.5f).testTag("preview_time_${label.substringBefore(' ').lowercase()}").chosen(selected),
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(horizontal = 4.dp, vertical = 10.dp)) {
            Text(label, style = MaterialTheme.typography.titleSmall, maxLines = 1)
            Text(note, style = MaterialTheme.typography.labelSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** [keep]: the sets a shorter workout leaves of this lift; null shows all of it. */
@Composable
private fun LiftRow(index: Int, count: Int, ex: WorkoutExercise, preview: SessionPreview?, swapped: String?, main: Boolean, keep: Int?, onSwap: (() -> Unit)?, onClick: () -> Unit) {
    val scale = LocalEffortScale.current
    val planned = preview?.lifts?.find { it.slotId == ex.slotId }
    val done = ex.sets.count { it.isLogged }
    Surface(
        onClick = onClick, shape = groupedCardShape(index, count, outer = 22.dp, inner = 6.dp), color = MaterialTheme.colorScheme.surfaceContainer,
        modifier = Modifier.fillMaxWidth().alpha(if (keep == 0) 0.45f else 1f),
    ) {
        Row(modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Surface(shape = RoundedCornerShape(10.dp), color = MaterialTheme.colorScheme.surfaceContainerHighest, modifier = Modifier.size(30.dp)) {
                Box(contentAlignment = Alignment.Center) { Text("${index + 1}", style = MaterialTheme.typography.labelLarge) }
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(ex.name, style = MaterialTheme.typography.titleSmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
                if (swapped != null) Text("In for $swapped this workout", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                if (main) Text("Main lift, set by the program's method", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    when {
                        keep == 0 -> "Left out today"
                        keep != null && keep < ex.sets.size -> "$keep of ${ex.sets.size} sets"
                        done > 0 -> "${scale.text(ex.setSummary)} · $done/${ex.sets.size} done"
                        else -> scale.text(ex.setSummary) + (planned?.rir?.let { if ("RIR" in ex.setSummary) "" else " · ${scale.named(it)}" } ?: "")
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = if (done > 0) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            if (planned != null && keep != 0) Column(horizontalAlignment = Alignment.End) {
                if (keep == null || keep == ex.sets.size) Text("~${minutes(planned.seconds)} min", style = MaterialTheme.typography.titleMedium)
                Text("rest ${formatRestDuration(planned.restSeconds)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (onSwap != null && keep != 0) IconButton(onClick = onSwap, modifier = Modifier.testTag("preview_swap_${ex.slotId}")) {
                Icon(Icons.Filled.SwapHoriz, contentDescription = "Swap ${ex.name}", tint = MaterialTheme.colorScheme.primary)
            }
        }
    }
}

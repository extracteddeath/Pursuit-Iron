// Pursuit Iron — ui/screens/OwnLiftsSheet.kt
//
// Your own lifts: lifts added to a program's day by hand, such as neck work,
// as the web Program editor's "Add your own lift" sheet shows them (shared
// engine: rewrite-engine/own-lifts.mjs, own-lifts-host.mjs). The engine keeps
// them beside its weeks and puts each into its day's workout from the next
// week not yet done. Nothing is refused for length: the sheet shows how long
// the day becomes against the session length, and the lifter decides.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.ui.theme.GlassSheet
import iron.shared.OwnLiftOption
import iron.shared.OwnLiftReview
import iron.shared.OwnLifts
import kotlinx.coroutines.launch

/** The engine calls the sheet uses; each answers on the active program. Save calls answer null when saved, otherwise the engine's reason. */
class OwnLiftHost(
    val read: suspend () -> OwnLifts?,
    val options: suspend (String) -> List<OwnLiftOption>,
    val review: suspend (String, String, Int) -> OwnLiftReview,
    val add: suspend (String, String, Int) -> String?,
    val remove: suspend (String) -> String?,
)

private val ownWhy = mapOf(
    "OWN_LIFT_ALREADY_ADDED" to "It's already added to this day.",
    "LIFT_ALREADY_ON_THIS_DAY" to "This day already has it.",
    "OWN_LIFT_EXERCISE_NOT_ALLOWED" to "A lift you made without a catalog lift under it, or from a barbell or bodyweight lift, is added in a workout instead.",
    "OWN_LIFT_NOT_IN_GYM" to "Your gym doesn't have the equipment for it.",
    "OWN_LIFT_LIMIT_REACHED" to "This program already has 64 of your own lifts.",
    "PROGRAM_FINISHED" to "Every week of this program is done.",
    "ACTIVE_WORKOUT_LOCK" to "Finish or discard the workout in progress first.",
)
private fun why(reason: String) = ownWhy[reason] ?: "Not saved: ${reason.lowercase().replace('_', ' ')}."
private fun clock(s: Int) = "${s / 60}:${(s % 60).toString().padStart(2, '0')}"

/** [muscle] (its key and name): only lifts that mainly train it, when a muscle's sheet asked. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun OwnLiftsSheet(host: OwnLiftHost, firstDay: Int, muscle: Pair<String, String>? = null, replacing: String? = null, canMove: Boolean = false, onSaved: (String) -> Unit, onDismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    var own by remember { mutableStateOf<OwnLifts?>(null) }
    var dayIndex by remember { mutableIntStateOf(firstDay) }
    var options by remember { mutableStateOf<List<OwnLiftOption>?>(null) }
    var query by remember { mutableStateOf("") }
    var only by remember { mutableStateOf(muscle) }
    var pick by remember { mutableStateOf<OwnLiftOption?>(null) }
    var sets by remember { mutableIntStateOf(3) }
    var review by remember { mutableStateOf<OwnLiftReview?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { own = runCatching { host.read() }.getOrNull(); dayIndex = dayIndex.coerceIn(0, ((own?.days?.size ?: 1) - 1).coerceAtLeast(0)) }
    val day = own?.days?.getOrNull(dayIndex)
    LaunchedEffect(day?.dayId) { options = null; pick = null; day?.let { options = runCatching { host.options(it.dayId) }.getOrDefault(emptyList()) } }
    LaunchedEffect(day?.dayId, pick, sets) {
        review = null
        val p = pick ?: return@LaunchedEffect
        review = runCatching { host.review(day!!.dayId, p.exerciseId, sets) }.getOrNull()
    }
    val save: (suspend () -> String?, String) -> Unit = { call, label ->
        scope.launch {
            busy = true; error = null
            val reason = runCatching { call() }.getOrDefault("REFUSED")
            busy = false
            if (reason == null) onSaved(label) else error = why(reason)
        }
    }

    GlassSheet(
        onDismissRequest = onDismiss,
    ) {
        Column(modifier = Modifier.fillMaxWidth().fillMaxHeight(0.92f).padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Your own lifts", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                IconButton(onClick = onDismiss, modifier = Modifier.testTag("own_lifts_close")) { Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close)) }
            }
            val o = own
            if (o == null || day == null) {
                Text("Reading this program…", color = MaterialTheme.colorScheme.onSurfaceVariant)
                return@Column
            }
            if (replacing != null) Text(
                if (canMove) "Pick any lift to do in place of $replacing. Then leave $replacing out under More changes, Move or remove lifts."
                else "Pick any lift to do in place of $replacing. $replacing stays in this cycle for now. To have it swapped for the closest lift in every block, ban it.",
                style = MaterialTheme.typography.bodyMedium,
            )
            Text(
                "Lifts you add join this day's workout from the next week not yet done, after the program's lifts. They keep through Refresh, Optimize and Restart. A deload week takes half the sets.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                o.days.forEachIndexed { i, d ->
                    FilterChip(selected = i == dayIndex, onClick = { dayIndex = i }, label = { Text("Day ${d.day} · ${d.label}") }, modifier = Modifier.testTag("own_day_$i"))
                }
            }
            error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.testTag("own_error")) }
            LazyColumn(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (day.lifts.isNotEmpty()) item { Text("ADDED TO THIS DAY", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                items(day.lifts, key = { it.slotId }) { l ->
                    Row(modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp).testTag("own_row_${l.exerciseId}"), verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(l.name, style = MaterialTheme.typography.titleMedium)
                            Text(l.next?.let { "${it.sets} × ${it.repsLow}–${it.repsHigh} · RIR ${it.rir} · ${clock(it.restSeconds)} rest" } ?: "${l.sets} sets",
                                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        OutlinedButton(enabled = !busy && o.editable, onClick = { save({ host.remove(l.slotId) }, "${l.name} removed") }, modifier = Modifier.testTag("own_remove_${l.exerciseId}")) { Text("Remove") }
                    }
                }
                if (!o.editable) {
                    item { Text("Lifts can be added when no workout is in progress and the program has weeks left.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
                } else {
                    item { Text("ADD A LIFT", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 8.dp)) }
                    item {
                        only?.let { (_, name) -> FilterChip(selected = true, onClick = { only = null }, label = { Text(name) }, trailingIcon = { Icon(Icons.Filled.Close, contentDescription = "Show every lift") }, modifier = Modifier.testTag("own_muscle")) }
                        OutlinedTextField(value = query, onValueChange = { query = it }, singleLine = true, label = { Text("Exercise name, like neck") },
                            modifier = Modifier.fillMaxWidth().testTag("own_search"))
                    }
                    val shown = options.orEmpty().filter { it.name.contains(query.trim(), ignoreCase = true) && (only == null || only?.first in it.muscles) }.take(40)
                    if (options == null) item { Text("Reading your gym…", color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    items(shown, key = { "opt_" + it.exerciseId }) { x ->
                        Row(modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp).clickable { pick = x }.testTag("own_cand_${x.exerciseId}"), verticalAlignment = Alignment.CenterVertically) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(x.name, style = MaterialTheme.typography.bodyLarge)
                                val sub = listOfNotNull(if (x.mine) "Your lift" else null, x.muscles.joinToString(", ") { it.replace('_', ' ').replaceFirstChar(Char::uppercase) }.ifEmpty { null }, x.barbellNote).joinToString(" · ")
                                if (sub.isNotEmpty()) Text(sub, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            if (pick?.exerciseId == x.exerciseId) Icon(Icons.Filled.Check, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
            }
            val p = pick
            if (o.editable && p != null) {
                Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    (1..6).forEach { n -> FilterChip(selected = sets == n, onClick = { sets = n }, label = { Text(if (n == 1) "1 set" else "$n sets") }, modifier = Modifier.testTag("own_sets_$n")) }
                }
                val r = review
                when {
                    r == null -> Text("Checking the day's length…", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    r.refused != null -> Text(why(r.refused!!), color = MaterialTheme.colorScheme.error)
                    else -> r.weeks.firstOrNull()?.let { first ->
                        val over = r.weeks.filter { w -> w.limitMinutes != null && (w.afterMinutes ?: 0) > w.limitMinutes!! }
                        val span = if (over.isEmpty()) "" else if (over.first().week == over.last().week) "week ${over.first().week}" else "weeks ${over.first().week}–${over.last().week}"
                        Text(
                            "Day ${day.day} · ${day.label} goes from about ${first.beforeMinutes} to ${first.afterMinutes} min" +
                                (first.limitMinutes?.let { " (session length $it min)" } ?: "") + " in week ${first.week}." +
                                (if (over.isNotEmpty()) " It runs past your session length in $span. You can still add it." else ""),
                            style = MaterialTheme.typography.bodySmall,
                            color = if (over.isNotEmpty()) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.testTag("own_length"),
                        )
                    }
                }
                r?.barbellNote?.let { note ->
                    Text("$note You can still add it.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error, modifier = Modifier.testTag("own_barbell"))
                }
                Button(
                    enabled = !busy && r != null && r.refused == null,
                    onClick = { save({ host.add(day.dayId, p.exerciseId, sets) }, "${r?.name ?: p.name} added to Day ${day.day} · ${day.label}") },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp).padding(bottom = 12.dp).testTag("own_add"),
                ) { Text("Add ${r?.name ?: p.name} · $sets ${if (sets == 1) "set" else "sets"}") }
            }
        }
    }
}

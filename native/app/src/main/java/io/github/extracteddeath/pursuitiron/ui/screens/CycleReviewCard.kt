// Pursuit Iron — ui/screens/CycleReviewCard.kt
//
// The builder's last step: what the cycle will create, drawn from the shared
// engine's cycle review (rewrite-engine/cycle-review.mjs), the same view the
// web builder shows. Sets each week, the selected week's days, sets by muscle
// against its range with the lifts behind each number, and the audit's notes.
// Nothing here is worked out on the phone.

package io.github.extracteddeath.pursuitiron.ui.screens

import io.github.extracteddeath.pursuitiron.ui.LocalEffortScale
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import iron.shared.CycleReview
import iron.shared.ReviewMuscle

private fun fmt(x: Double) = if (x % 1.0 == 0.0) x.toInt().toString() else "%.1f".format(x)

/**
 * [onSelect]: show another week (index) or Groups / Heads. [priorities]: muscle keys the lifter raised.
 * [slotOf]: the place in the first week a lift is swapped by (null when it can't be);
 * with [onLift], a lift here is the one tapped to swap or ban (Haiden, Dec 28: one list, not two).
 */
@Composable
internal fun CycleReviewCard(
    review: CycleReview,
    onSelect: (week: Int, byHead: Boolean) -> Unit,
    priorities: Set<String> = emptySet(),
    note: String? = null,
    slotOf: (dayId: String, exerciseId: String) -> String? = { _, _ -> null },
    swapped: Set<String> = emptySet(),
    onLift: ((dayId: String, slotId: String, exerciseId: String, name: String) -> Unit)? = null,
) {
    val cs = MaterialTheme.colorScheme
    val sel = review.weeks.getOrNull(review.selected) ?: return
    var open by remember(review.selected, review.byHead) { mutableStateOf<String?>(null) }
    val card = Modifier.fillMaxWidth().background(cs.surfaceContainerLow, RoundedCornerShape(18.dp))
    Column(modifier = Modifier.fillMaxWidth().testTag("builder_cycle_review"), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Sets each week", style = MaterialTheme.typography.titleMedium)
        Row(
            modifier = card.height(132.dp).horizontalScroll(rememberScrollState()).padding(horizontal = 10.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.Bottom,
        ) {
            review.weeks.forEach { w ->
                val on = w.index == review.selected
                Column(
                    modifier = Modifier.width(22.dp).fillMaxHeight()
                        .clickable { onSelect(w.index, review.byHead) }
                        .semantics { selected = on; contentDescription = "Week ${w.week} · ${w.phaseLabel} · ${w.total} sets" }
                        .testTag("builder_review_week_${w.index}"),
                    verticalArrangement = Arrangement.Bottom, horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    if (w.blockStart && w.index > 0) Box(Modifier.width(1.dp).height(4.dp).background(cs.outlineVariant))
                    Box(
                        Modifier.width(14.dp).height((88f * w.total / review.maxTotal).coerceAtLeast(6f).dp)
                            .alpha(if (on) 1f else .75f)
                            .background(if (on) cs.primary else if (w.taper || w.deload) cs.outline else cs.onSurfaceVariant, RoundedCornerShape(6.dp)),
                    )
                    Text(
                        if (w.taper) "P" else if (w.deload) "D" else w.week.toString(),
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = if (on) FontWeight.Bold else FontWeight.Normal,
                        color = if (on) cs.onSurface else cs.onSurfaceVariant, modifier = Modifier.padding(top = 4.dp),
                    )
                }
            }
        }
        Text("Week ${sel.week} · ${sel.phaseLabel} · ${sel.total} sets", style = MaterialTheme.typography.titleSmall)
        Text(if (onLift != null) "Tap a day for its lifts, then a lift to swap or ban it." else "Tap a day for exercises, sets and reps.", style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
        review.days.forEachIndexed { di, d ->
            var shown by remember(review.selected, d.day) { mutableStateOf(onLift != null && di == 0) }
            Column(modifier = card.padding(vertical = 4.dp).testTag("builder_review_day_${d.day}")) {
                Column(Modifier.fillMaxWidth().clickable { shown = !shown }.padding(horizontal = 14.dp, vertical = 8.dp)) {
                    Text("${d.day} · ${d.label}", style = MaterialTheme.typography.titleSmall)
                    Text("${d.lifts.size} lifts · ${d.sets} sets · ${kotlin.math.ceil(d.minutes).toInt()} min", style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
                }
                if (shown) d.lifts.forEachIndexed { li, l ->
                    HorizontalDivider(color = cs.outlineVariant, modifier = Modifier.padding(horizontal = 14.dp))
                    val slot = if (onLift != null && l.exerciseId.isNotEmpty()) slotOf(d.dayId, l.exerciseId)?.takeUnless { it.startsWith("own:") } else null
                    Row(
                        Modifier.fillMaxWidth()
                            .then(if (slot != null) Modifier.clickable { onLift?.invoke(d.dayId, slot, l.exerciseId, l.name) } else Modifier)
                            .padding(horizontal = 14.dp, vertical = 10.dp).testTag("builder_lift_${d.dayId}_$li"),
                        horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(l.name, style = MaterialTheme.typography.bodyMedium, fontWeight = if (l.main) FontWeight.SemiBold else FontWeight.Normal)
                            if (l.exerciseId in swapped) Text("Your swap", style = MaterialTheme.typography.labelSmall, color = cs.primary)
                        }
                        Text("${l.sets} × ${l.reps}" + (l.rir?.let { " · ${LocalEffortScale.current.text("RIR $it")}" } ?: ""), style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }
        note?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant) }
        Row(Modifier.fillMaxWidth().padding(top = 12.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Sets by muscle", style = MaterialTheme.typography.titleMedium)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                FilterChip(selected = !review.byHead, onClick = { onSelect(review.selected, false) }, label = { Text("Groups") }, modifier = Modifier.testTag("builder_review_groups"))
                FilterChip(selected = review.byHead, onClick = { onSelect(review.selected, true) }, label = { Text("Heads") }, modifier = Modifier.testTag("builder_review_heads"))
            }
        }
        Text(
            "Week ${sel.week} · the shaded band is the range for your experience and goal; the mark is the target. Partial lifts count by how much they train the muscle.",
            style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant,
        )
        Column(card.padding(horizontal = 14.dp, vertical = 6.dp)) {
            review.muscles.forEach { m ->
                MuscleRow(m, review.scale, m.key in priorities, open == m.key) { open = if (open == m.key) null else m.key }
            }
        }
        if (review.notes.isNotEmpty()) {
            var notes by remember(review) { mutableStateOf(false) }
            Column(card.clickable { notes = !notes }.padding(horizontal = 14.dp, vertical = 12.dp).testTag("builder_review_notes")) {
                Text("Notes · ${review.notes.size}", style = MaterialTheme.typography.titleSmall)
                if (notes) review.notes.take(30).forEach { Text(it.text, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 2.dp)) }
            }
        }
    }
}

@Composable
private fun MuscleRow(m: ReviewMuscle, scale: Double, raised: Boolean, open: Boolean, onToggle: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    val tone: Color = when (m.status) { "low", "high" -> cs.error; "ok" -> cs.primary; else -> cs.onSurfaceVariant }
    Row(
        modifier = Modifier.fillMaxWidth().height(40.dp).clickable(onClick = onToggle)
            .semantics { contentDescription = "${m.label} ${fmt(m.sets)} sets" }.testTag("builder_review_muscle_${m.key}"),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(m.label, style = MaterialTheme.typography.bodyMedium, fontWeight = if (raised) FontWeight.Bold else FontWeight.Normal, modifier = Modifier.widthIn(min = 95.dp).weight(.34f))
        BoxWithConstraints(Modifier.weight(.66f).height(10.dp).background(cs.surfaceContainerHighest, RoundedCornerShape(9.dp))) {
            val w = maxWidth
            fun at(x: Double) = w * (x / scale).toFloat().coerceIn(0f, 1f)
            m.range?.let { r ->
                Box(Modifier.offset(x = at(r.min)).width(at(r.max) - at(r.min)).fillMaxHeight().alpha(.7f).background(cs.outlineVariant, RoundedCornerShape(9.dp)))
            }
            Box(Modifier.padding(vertical = 2.dp).width(at(m.sets)).fillMaxHeight().background(tone, RoundedCornerShape(9.dp)))
            m.range?.let { r -> Box(Modifier.offset(x = at(r.target) - 1.dp, y = (-3).dp).width(2.dp).height(16.dp).background(cs.onSurface)) }
        }
        Text(fmt(m.sets), style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold,
            color = if (m.status == "low" || m.status == "high") cs.error else cs.onSurface, modifier = Modifier.width(40.dp))
    }
    // Under Biceps: how many of its curl sets are brachialis curls (Dec 28).
    m.share?.let { sh ->
        Text("${sh.label}: ${fmt(sh.sets)} of ${fmt(sh.of)} curl sets", style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant,
            modifier = Modifier.padding(bottom = 6.dp).testTag("builder_review_share_${m.key}"))
    }
    if (open) Column(Modifier.padding(start = 8.dp, bottom = 10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        val small = MaterialTheme.typography.bodySmall
        m.range?.let { r ->
            Text("Range ${fmt(r.min)}–${fmt(r.max)} sets · target ${fmt(r.target)}" +
                (if (m.status == "low") " · below range" else if (m.status == "high") " · above range" else ""), style = small, color = cs.onSurfaceVariant)
        }
        if (m.heads.isNotEmpty()) Text(m.heads.joinToString(" · ") { "${it.label} ${fmt(it.sets)}" }, style = small, color = cs.onSurfaceVariant)
        m.lifts.forEach { l ->
            Text("${l.name} · day ${l.day} · ${l.sets} sets" + if (l.direct || l.credit >= 1) " · direct" else " · helps ×${fmt(l.credit)} = ${fmt(l.counts)}",
                style = small, color = cs.onSurfaceVariant)
        }
    }
}

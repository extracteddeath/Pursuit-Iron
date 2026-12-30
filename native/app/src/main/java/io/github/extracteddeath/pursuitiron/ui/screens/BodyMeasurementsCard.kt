// Pursuit Iron — ui/screens/BodyMeasurementsCard.kt
//
// Progress › Body: waist, chest, arms and more, each with its own history. The
// engine keeps them; the same sites and advice as the web's Body screen.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.ui.components.SparklineCanvas
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatLarge
import iron.shared.MeasuredSite
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt

private val SITES = listOf(
    "waist" to "Waist", "chest" to "Chest", "arms" to "Arm", "thighs" to "Thigh", "hips" to "Hips",
    "shoulders" to "Shoulders", "calves" to "Calf", "neck" to "Neck", "body_fat" to "Body fat",
)

private fun siteName(id: String) = SITES.find { it.first == id }?.second ?: id.replace('_', ' ').replaceFirstChar { it.uppercase() }
private fun short(v: Double) = ((v * 10).roundToInt() / 10.0).let { if (it % 1.0 == 0.0) "${it.toInt()}" else "$it" }
private fun unitText(unit: String) = if (unit == "percent") "%" else unit
private fun day(at: Long) = DateTimeFormatter.ofPattern("MMM d", Locale.getDefault()).format(Instant.ofEpochMilli(at).atZone(ZoneId.systemDefault()))

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun BodyMeasurementsCard(
    sites: List<MeasuredSite>,
    /** in or cm, to match the lifter's weight unit. */
    lengthUnit: String,
    onLog: (site: String, value: Double, unit: String) -> Unit,
    onRemove: (String) -> Unit,
) {
    var picked by remember { mutableStateOf<String?>(null) }
    var adding by remember { mutableStateOf(false) }
    var newSite by remember { mutableStateOf("waist") }
    var text by remember { mutableStateOf("") }
    var removing by remember { mutableStateOf<String?>(null) }
    val shown = sites.find { it.site == picked } ?: sites.firstOrNull()

    Surface(
        shape = MaterialTheme.shapes.extraLarge, color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Measurements", style = MaterialTheme.typography.titleLarge, modifier = Modifier.asHeading())
            if (adding) {
                val unit = if (newSite == "body_fat") "percent" else lengthUnit
                val value = text.replace(',', '.').toDoubleOrNull()?.takeIf { it > 0 && it < if (unit == "percent") 100.0 else 390.0 }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SITES.forEach { (id, name) -> FilterChip(selected = newSite == id, onClick = { newSite = id }, label = { Text(name) }) }
                }
                OutlinedTextField(
                    value = text, onValueChange = { text = it.take(6) }, singleLine = true, label = { Text("${siteName(newSite)} (${unitText(unit)})") },
                    supportingText = { Text("Measure the same way each time, relaxed, at the same time of day.") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth().testTag("measurement_value"),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { adding = false }) { Text("Cancel") }
                    Button(onClick = { value?.let { onLog(newSite, it, unit); picked = newSite; text = ""; adding = false } }, enabled = value != null) { Text("Save measurement") }
                }
                return@Column
            }
            if (shown == null) Text("Track waist, chest, arms and more. Each site keeps its own history.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            else {
                if (sites.size > 1) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    sites.forEach { s -> FilterChip(selected = s == shown, onClick = { picked = s.site; removing = null }, label = { Text(siteName(s.site)) }) }
                }
                val unit = unitText(shown.unit)
                val first = shown.rows.first(); val last = shown.rows.last()
                Text("${short(last.value)} $unit", style = MonoStatLarge, color = MaterialTheme.colorScheme.primary)
                val moved = last.value - first.value
                Text(
                    siteName(shown.site) + if (shown.rows.size > 1) " · ${if (moved >= 0) "+" else "−"}${short(abs(moved))} since ${day(first.at)}" else " · ${day(last.at)}",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (shown.rows.size > 1) SparklineCanvas(points = shown.rows.map { it.value.toFloat() }, lineColor = MaterialTheme.colorScheme.primary, modifier = Modifier.fillMaxWidth().height(56.dp))
                shown.rows.reversed().take(8).forEach { m ->
                    Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text(day(m.at), style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                        Text("${short(m.value)} $unit", style = MaterialTheme.typography.bodyMedium)
                        TextButton(onClick = { if (removing == m.id) { onRemove(m.id); removing = null } else removing = m.id }) { Text(if (removing == m.id) "Tap again to remove" else "Remove") }
                    }
                }
            }
            Button(onClick = { newSite = shown?.site ?: "waist"; adding = true }, modifier = Modifier.fillMaxWidth().height(48.dp).testTag("measurement_add")) { Text("Add measurement") }
        }
    }
}

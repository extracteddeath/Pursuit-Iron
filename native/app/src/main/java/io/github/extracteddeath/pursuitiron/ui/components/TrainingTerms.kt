// Pursuit Iron — ui/components/TrainingTerms.kt
//
// Training terms: a small "RIR?" chip beside a word opens what it means, with
// an example, how the app uses it and where the meaning comes from. You ›
// Training terms lists them all. The words are the shared engine's
// (rewrite-engine/training-terms.mjs), as on the web (ui-next/screens/terms.js).
@file:OptIn(ExperimentalLayoutApi::class)

package io.github.extracteddeath.pursuitiron.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.ui.screens.HandSheetFrame
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import iron.shared.TrainingTerm
import iron.shared.TrainingTerms

/** The terms, once the engine has given them; chips show nothing until then. */
val LocalTrainingTerms = staticCompositionLocalOf<TrainingTerms?> { null }

/** Chips for [terms] (id, and its own words when the chip says something else than the term's short name). */
@Composable
fun TermChips(vararg terms: Pair<String, String?>, modifier: Modifier = Modifier) {
    val all = LocalTrainingTerms.current ?: return
    var open by remember { mutableStateOf<TrainingTerm?>(null) }
    FlowRow(modifier = modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        terms.forEach { (id, label) ->
            val t = all.find(id) ?: return@forEach
            Surface(
                onClick = { open = t }, shape = RoundedCornerShape(50), color = MaterialTheme.colorScheme.surfaceContainerHigh, contentColor = MaterialTheme.colorScheme.primary,
                modifier = Modifier.testTag("term_$id").semantics { contentDescription = "What does ${label ?: t.name} mean?" },
            ) { Text("${label ?: t.short ?: t.name}?", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) }
        }
    }
    open?.let { TermSheet(it) { open = null } }
}

@Composable
fun TermSheet(t: TrainingTerm, onClose: () -> Unit) {
    val links = LocalUriHandler.current
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant
    HandSheetFrame(t.name, onClose) {
        t.short?.let { Text("Also written $it", style = MaterialTheme.typography.bodySmall, color = quiet) }
        Text(t.what, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.testTag("term_what"))
        Surface(shape = RoundedCornerShape(20.dp), color = MaterialTheme.colorScheme.primaryContainer, contentColor = MaterialTheme.colorScheme.onPrimaryContainer, modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(horizontal = 16.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("EXAMPLE", style = MaterialTheme.typography.labelSmall)
                Text(t.example, style = MaterialTheme.typography.bodyMedium)
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("IN THIS APP", style = MaterialTheme.typography.labelSmall, color = quiet)
            Text(t.app, style = MaterialTheme.typography.bodyMedium)
        }
        t.source?.let { s -> TextButton(onClick = { runCatching { links.openUri(s.url) } }) { Text("Source: ${s.label}", style = MaterialTheme.typography.bodySmall) } }
    }
}

/** Every term, by group. */
@Composable
fun TrainingTermsSheet(onClose: () -> Unit) {
    val all = LocalTrainingTerms.current
    var open by remember { mutableStateOf<TrainingTerm?>(null) }
    HandSheetFrame(all?.title ?: "Training terms", onClose) {
        if (all == null) { Text("The engine is still starting. Try again in a moment."); return@HandSheetFrame }
        Text(all.note, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        all.groups.forEach { g ->
            Text(g.name, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                g.terms.forEachIndexed { i, t ->
                    Surface(onClick = { open = t }, shape = groupedCardShape(i, g.terms.size, outer = 24.dp, inner = 6.dp), color = MaterialTheme.colorScheme.surfaceContainer, modifier = Modifier.fillMaxWidth().testTag("terms_row_${t.id}")) {
                        Column(modifier = Modifier.heightIn(min = 56.dp).padding(horizontal = 16.dp, vertical = 10.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.Start) {
                            Text(t.name + (t.short?.let { " ($it)" } ?: ""), style = MaterialTheme.typography.titleSmall)
                            Text(t.what, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }
    }
    open?.let { TermSheet(it) { open = null } }
}

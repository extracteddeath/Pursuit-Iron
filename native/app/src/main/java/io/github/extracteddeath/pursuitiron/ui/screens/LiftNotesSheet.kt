// Pursuit Iron — ui/screens/LiftNotesSheet.kt
//
// A lift's own notes: what each says and how long it shows (always, until the
// next session, or while an injury is open). The list, the choices and their
// words are the engine's (rewrite-engine/lift-notes-view.mjs), as on the web.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import iron.shared.LiftNotes

private const val LONGEST_NOTE = 4000

/** onSave takes the note's id, or null for a new one. The list follows once the engine has it. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LiftNotesSheet(name: String, view: LiftNotes, onSave: (id: String?, text: String, lasts: String) -> Unit, onDelete: (id: String) -> Unit, onDismiss: () -> Unit) {
    // Straight to a new note when the lift has none.
    var editing by rememberSaveable { mutableStateOf(view.notes.isEmpty()) }
    var id by rememberSaveable { mutableStateOf<String?>(null) }
    var text by rememberSaveable { mutableStateOf("") }
    var lasts by rememberSaveable { mutableStateOf("always") }
    fun edit(noteId: String?, words: String, how: String) { id = noteId; text = words; lasts = how; editing = true }
    val saved = view.notes.find { it.id == id }
    val changed = editing && text.isNotBlank() && (text.trim() != saved?.text.orEmpty() || lasts != (saved?.lasts ?: "always"))

    ModalBottomSheet(
        // Closing keeps words typed but not saved.
        onDismissRequest = { if (changed) onSave(id, text.trim(), lasts); onDismiss() },
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.surfaceContainerLow, scrimColor = MaterialTheme.colorScheme.scrim.copy(alpha = 0.55f),
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(if (!editing) "Notes for $name" else if (id == null) "New note" else "Edit note", style = MaterialTheme.typography.headlineMedium)
            if (!editing) {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    view.notes.forEachIndexed { i, n ->
                        Line(n.text, n.label, i, view.notes.size, dim = !n.showing, modifier = Modifier.testTag("lift_note_$i")) { edit(n.id, n.text, n.lasts) }
                    }
                }
                FilledTonalButton(onClick = { edit(null, "", "always") }, modifier = Modifier.fillMaxWidth().height(50.dp).testTag("lift_note_new")) { Text("Add a note") }
            } else {
                OutlinedTextField(
                    value = text, onValueChange = { text = it.take(LONGEST_NOTE) }, label = { Text(name) },
                    placeholder = { Text("Seat height, grip, a cue to remember") }, minLines = 3, modifier = Modifier.fillMaxWidth().testTag("lift_note_text"),
                )
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    view.choices.forEachIndexed { i, c ->
                        Line(c.label, c.hint, i, view.choices.size, chosen = c.id == lasts, modifier = Modifier.testTag("lift_note_lasts_$i")) { lasts = c.id }
                    }
                }
                if (lasts.startsWith("injury:")) view.injuryNote?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    val note = id
                    if (note != null) OutlinedButton(onClick = { onDelete(note); editing = false }, modifier = Modifier.height(50.dp).testTag("lift_note_delete")) { Text("Delete") }
                    else if (view.notes.isNotEmpty()) OutlinedButton(onClick = { editing = false }, modifier = Modifier.height(50.dp)) { Text("Back") }
                    Button(
                        onClick = { onSave(note, text.trim(), lasts); editing = false }, enabled = text.isNotBlank(),
                        modifier = Modifier.weight(1f).height(50.dp).testTag("lift_note_save"),
                    ) { Text(if (note == null) "Save note" else "Update note") }
                }
            }
        }
    }
}

@Composable
private fun Line(title: String, sub: String, index: Int, count: Int, modifier: Modifier, chosen: Boolean? = null, dim: Boolean = false, onClick: () -> Unit) {
    val shape = groupedCardShape(index, count, outer = 22.dp, inner = 6.dp)
    val on = chosen == true
    val fg = if (on) MaterialTheme.colorScheme.onPrimaryContainer else Color.Unspecified
    Surface(
        shape = shape, color = if (on) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerHigh,
        modifier = modifier.fillMaxWidth().clip(shape).selectable(selected = on, role = if (chosen == null) Role.Button else Role.RadioButton, onClick = onClick),
    ) {
        Column(modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp)) {
            Text(title, style = MaterialTheme.typography.titleSmall, color = if (dim) MaterialTheme.colorScheme.onSurfaceVariant else fg)
            Text(sub, style = MaterialTheme.typography.bodySmall, color = if (on) fg else MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

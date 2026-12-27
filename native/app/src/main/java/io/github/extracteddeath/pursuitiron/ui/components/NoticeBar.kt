// Pursuit Iron — ui/components/NoticeBar.kt
//
// The short message under the screen, with its Undo. Material draws it in the
// opposite of the theme (a light bar in dark mode); here it takes the theme's own
// surface, with a hairline to lift it off the screen, and a swipe to either side
// puts it away.
package io.github.extracteddeath.pursuitiron.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarData
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.SwipeToDismissBox
import androidx.compose.material3.SwipeToDismissBoxValue
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberSwipeToDismissBoxState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.dismiss
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

@Composable
fun NoticeHost(state: SnackbarHostState, modifier: Modifier = Modifier) {
    // Each message starts in place, however the last one left.
    SnackbarHost(hostState = state, modifier = modifier) { data -> key(data) { NoticeBar(data) } }
}

@Composable
private fun NoticeBar(data: SnackbarData) {
    val swipe = rememberSwipeToDismissBoxState()
    LaunchedEffect(swipe.currentValue) { if (swipe.currentValue != SwipeToDismissBoxValue.Settled) data.dismiss() }
    SwipeToDismissBox(
        state = swipe,
        backgroundContent = {},
        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp).semantics { dismiss { data.dismiss(); true } },
    ) {
        Surface(
            color = MaterialTheme.colorScheme.surfaceContainerHighest,
            contentColor = MaterialTheme.colorScheme.onSurface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            shape = RoundedCornerShape(16.dp),
            shadowElevation = 6.dp,
            modifier = Modifier.fillMaxWidth().testTag("notice_bar"),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.heightIn(min = 52.dp).padding(start = 16.dp, end = if (data.visuals.actionLabel == null) 16.dp else 6.dp),
            ) {
                Text(data.visuals.message, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f).padding(vertical = 12.dp))
                data.visuals.actionLabel?.let { label -> TextButton(onClick = data::performAction) { Text(label) } }
            }
        }
    }
}

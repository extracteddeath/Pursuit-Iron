// Pursuit Iron — ui/screens/ShareCardSheet.kt
//
// Share card: Story or Square, with or without weights, as the web's. What
// shows here is the picture that is shared.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.platform.ShareCard
import io.github.extracteddeath.pursuitiron.platform.ShareCardPicture
import io.github.extracteddeath.pursuitiron.ui.components.SegmentedPillBar
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ShareCardSheet(card: ShareCard, onDismiss: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var square by remember { mutableStateOf(false) }
    var weights by remember { mutableStateOf(true) }
    val picture = remember(card, square, weights) { ShareCardPicture.draw(card, story = !square, weights = weights) }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = MaterialTheme.colorScheme.surfaceContainerLow) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp).padding(bottom = 28.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text("Share card", style = MaterialTheme.typography.headlineMedium, modifier = Modifier.fillMaxWidth())
            SegmentedPillBar(options = listOf("Story", "Square"), selectedIndex = if (square) 1 else 0, onSelect = { square = it == 1 }, testTagPrefix = "share_format")
            Image(
                bitmap = picture.asImageBitmap(), contentDescription = card.caption(weights),
                modifier = Modifier.height(if (square) 260.dp else 340.dp).clip(RoundedCornerShape(24.dp)).testTag("share_card_picture"),
            )
            Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text("Show weights", style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                Switch(checked = weights, onCheckedChange = { weights = it }, modifier = Modifier.testTag("share_weights"))
            }
            Button(
                onClick = {
                    scope.launch {
                        val intent = withContext(Dispatchers.IO) { ShareCardPicture.intent(context, picture, card.caption(weights)) }
                        context.startActivity(intent)
                    }
                },
                modifier = Modifier.fillMaxWidth().height(50.dp).testTag("share_card_send"),
            ) { Text("Share picture") }
        }
    }
}

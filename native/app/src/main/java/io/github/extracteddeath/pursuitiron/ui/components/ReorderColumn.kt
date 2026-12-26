// Pursuit Iron — ui/components/ReorderColumn.kt
//
// Rows you put in another order by dragging a handle. A row that can't move
// stays where it is, and others can't pass it.

package io.github.extracteddeath.pursuitiron.ui.components

import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.DragIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics

/** Where a row dragged by [dy] pixels lands: it passes a neighbour once it covers half of it. */
internal fun dropIndex(from: Int, dy: Float, heights: List<Int>, movable: List<Boolean>): Int {
    var to = from
    var left = dy
    if (dy > 0) while (to < heights.lastIndex && movable[to + 1] && left > heights[to + 1] / 2f) { to++; left -= heights[to] }
    else while (to > 0 && movable[to - 1] && -left > heights[to - 1] / 2f) { to--; left += heights[to] }
    return to
}

/** [row] draws one item; its last argument is the drag handle, or null for a row that keeps its place. */
@Composable
fun <T> ReorderColumn(
    items: List<T>, id: (T) -> String, name: (T) -> String, movable: (T) -> Boolean, onMove: (from: Int, to: Int) -> Unit, modifier: Modifier = Modifier,
    row: @Composable (index: Int, item: T, handle: (@Composable () -> Unit)?) -> Unit,
) {
    val haptics = rememberPursuitHaptics()
    val heights = remember { mutableStateMapOf<String, Int>() }
    var from by remember(items.map(id)) { mutableIntStateOf(-1) }
    var dy by remember(items.map(id)) { mutableFloatStateOf(0f) }
    val move by rememberUpdatedState(onMove)
    val can = items.map(movable)
    val tall = items.map { heights[id(it)] ?: 0 }
    val to = if (from in items.indices) dropIndex(from, dy, tall, can) else -1
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
        items.forEachIndexed { i, item ->
            val k = id(item)
            key(k) {
                // The others make room for the row being dragged.
                val shift = when {
                    from < 0 -> 0f
                    i == from -> dy
                    i in (from + 1)..to -> -tall[from].toFloat()
                    i in to..<from -> tall[from].toFloat()
                    else -> 0f
                }
                val at by rememberUpdatedState(i)
                val all by rememberUpdatedState(tall)
                val free by rememberUpdatedState(can)
                val drags = can[i] && (can.getOrNull(i - 1) == true || can.getOrNull(i + 1) == true)
                val handle: (@Composable () -> Unit)? = if (!drags) null else ({
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier.size(48.dp).testTag("drag_$k")
                            .semantics {
                                customActions = listOfNotNull(
                                    if (can.getOrNull(i - 1) == true) CustomAccessibilityAction("Move up") { move(i, i - 1); true } else null,
                                    if (can.getOrNull(i + 1) == true) CustomAccessibilityAction("Move down") { move(i, i + 1); true } else null,
                                )
                            }
                            .pointerInput(k) {
                                detectDragGestures(
                                    onDragStart = { haptics.tick(); from = at; dy = 0f },
                                    onDragEnd = {
                                        val a = from
                                        val b = if (a >= 0) dropIndex(a, dy, all, free) else a
                                        from = -1; dy = 0f
                                        if (a >= 0 && a != b) { haptics.confirm(); move(a, b) }
                                    },
                                    onDragCancel = { from = -1; dy = 0f },
                                    onDrag = { change, by -> change.consume(); dy += by.y },
                                )
                            },
                    ) {
                        Icon(Icons.Filled.DragIndicator, contentDescription = "Drag to move ${name(item)}", tint = if (from == i) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                })
                Box(modifier = Modifier.onSizeChanged { heights[k] = it.height }.zIndex(if (from == i) 1f else 0f).graphicsLayer { translationY = shift; if (from == i) { scaleX = 1.02f; scaleY = 1.02f } }) {
                    row(i, item, handle)
                }
            }
        }
    }
}

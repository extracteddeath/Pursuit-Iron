// Pursuit Iron — ui/screens/EngineAdviceCard.kt
//
// The engine's suggestions between sets: a change to the next set, or another
// rest length. Each says why, and nothing changes until the lifter taps Apply.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.engine.LoggerAdvice
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import kotlin.math.roundToInt

private fun load(lbs: Double) = ((lbs * 10).roundToInt() / 10.0).let { if (it % 1.0 == 0.0) "${it.toInt()}" else "$it" }
private fun clock(seconds: Int) = "${seconds / 60}:${"%02d".format(seconds % 60)}"

@Composable
internal fun EngineAdviceCard(advice: LoggerAdvice, exercise: WorkoutExercise, onUse: (nextSet: Boolean) -> Unit, onKeep: (nextSet: Boolean) -> Unit) {
    // A set logged since the suggestion was made needs none.
    fun open(id: String?) = exercise.sets.any { it.id == id && !it.isLogged }
    val next = advice.advice.nextSet?.takeIf { open(advice.nextSetId) }
    val rest = advice.advice.rest?.takeIf { open(advice.restSetId) }
    if (next != null) Suggestion(
        "Next set: ${load(next.toLbs)} lb × ${next.toReps}", "Planned ${load(next.fromLbs)} lb × ${next.fromReps}. ${next.why}", "engine_advice_set",
        onUse = { onUse(true) }, onKeep = { onKeep(true) },
    )
    if (rest != null) Suggestion(
        "Rest ${clock(rest.proposedSeconds)} this time", "Planned ${clock(rest.plannedSeconds)}. ${rest.why}", "engine_advice_rest",
        onUse = { onUse(false) }, onKeep = { onKeep(false) },
    )
}

@Composable
private fun Suggestion(title: String, why: String, tag: String, onUse: () -> Unit, onKeep: () -> Unit) = Surface(
    shape = MaterialTheme.shapes.large, color = MaterialTheme.colorScheme.secondaryContainer,
    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth().testTag(tag),
) {
    Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(title, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSecondaryContainer)
        Text(why, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSecondaryContainer)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = onUse) { Text("Apply") }
            TextButton(onClick = onKeep) { Text("Keep planned") }
        }
    }
}

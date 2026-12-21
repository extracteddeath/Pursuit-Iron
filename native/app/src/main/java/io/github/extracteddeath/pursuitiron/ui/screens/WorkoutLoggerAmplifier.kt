// Pursuit Iron — ui/screens/WorkoutLoggerAmplifier.kt
//
// Amplifier card in the logger: myo-reps, drop sets and partials, stage by stage.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.model.AmplifierState
import io.github.extracteddeath.pursuitiron.model.AmplifierStatus
import io.github.extracteddeath.pursuitiron.model.AmplifierType
import io.github.extracteddeath.pursuitiron.model.formatRestDuration
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitMotion
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatMedium
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatSmall

@Composable
internal fun AmplifierSectionCard(
    amplifier: AmplifierState,
    onStart: () -> Unit,
    onDismiss: () -> Unit,
    onAdjustReps: (Int) -> Unit,
    onLogStage: () -> Unit,
    onToggleStages: () -> Unit,
) {
    val extended = LocalPursuitColors.current
    val motion = LocalPursuitMotion.current
    val typeNoun = when (amplifier.type) {
        AmplifierType.MyoReps -> "mini"
        AmplifierType.DropSet -> "drop"
        AmplifierType.RestPause -> "cluster"
    }

    when (amplifier.status) {
        AmplifierStatus.Unavailable -> {
            Surface(
                shape = MaterialTheme.shapes.large,
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth().testTag("amplifier_unavailable_card"),
            ) {
                Row(modifier = Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Icon(Icons.Filled.Info, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(18.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(amplifier.summary, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
                        Text(amplifier.detailNote, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }

        AmplifierStatus.Planned -> {
            Surface(
                shape = MaterialTheme.shapes.extraLarge,
                color = extended.amplifierContainer,
                border = BorderStroke(1.dp, extended.amplifierAccent.copy(alpha = 0.4f)),
                modifier = Modifier.fillMaxWidth().testTag("amplifier_planned_card"),
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Surface(shape = RoundedCornerShape(10.dp), color = extended.amplifierAccent, modifier = Modifier.size(32.dp)) {
                            Box(contentAlignment = Alignment.Center) { Text(amplifier.type.badge, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.surface) }
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(amplifier.summary, style = MaterialTheme.typography.titleMedium, color = extended.onAmplifierContainer)
                            Text(amplifier.detailNote, style = MaterialTheme.typography.bodySmall, color = extended.onAmplifierContainer.copy(alpha = 0.85f))
                        }
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = onDismiss, shape = RoundedCornerShape(50), border = BorderStroke(1.dp, extended.onAmplifierContainer.copy(alpha = 0.35f)), modifier = Modifier.weight(1f).height(48.dp).testTag("amplifier_dismiss_button")) {
                            Text("Not today", color = extended.onAmplifierContainer)
                        }
                        Button(onClick = onStart, shape = RoundedCornerShape(50), colors = ButtonDefaults.buttonColors(containerColor = extended.amplifierAccent, contentColor = MaterialTheme.colorScheme.surface), modifier = Modifier.weight(1f).height(48.dp).testTag("amplifier_start_button")) {
                            Icon(Icons.Filled.Bolt, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Start")
                        }
                    }
                }
            }
        }

        AmplifierStatus.Active -> {
            val currentStage = amplifier.stages.getOrNull(amplifier.currentStageIndex)
            Surface(
                shape = MaterialTheme.shapes.extraLarge,
                color = extended.amplifierContainer,
                border = BorderStroke(1.5.dp, extended.amplifierAccent),
                modifier = Modifier.fillMaxWidth().testTag("amplifier_active_card"),
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column {
                            Text("${amplifier.type.title.uppercase()} · ACTIVE", style = MaterialTheme.typography.labelSmall, color = extended.onAmplifierContainer.copy(alpha = 0.8f))
                            Text(currentStage?.label ?: "Stage", style = MaterialTheme.typography.titleLarge, color = extended.onAmplifierContainer)
                        }
                        Surface(shape = RoundedCornerShape(50), color = MaterialTheme.colorScheme.surface.copy(alpha = 0.85f)) {
                            Row(modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                Icon(Icons.Filled.Timer, contentDescription = null, tint = extended.amplifierAccent, modifier = Modifier.size(15.dp))
                                Text(formatRestDuration(amplifier.interStageSecondsRemaining), style = MonoStatSmall, color = MaterialTheme.colorScheme.onSurface)
                            }
                        }
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        amplifier.stages.forEachIndexed { idx, st ->
                            val isCurrent = idx == amplifier.currentStageIndex
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = when {
                                    st.isCompleted -> extended.successContainer
                                    isCurrent -> MaterialTheme.colorScheme.surface
                                    else -> MaterialTheme.colorScheme.surface.copy(alpha = 0.45f)
                                },
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("${st.label} · ${st.weightLbs} lb", style = MaterialTheme.typography.titleSmall, color = if (st.isCompleted) extended.onSuccessContainer else MaterialTheme.colorScheme.onSurface)
                                    Text(if (st.isCompleted) "${st.actualReps} reps ✓" else "target ${st.targetRepsLabel}", style = MaterialTheme.typography.labelSmall, color = if (st.isCompleted) extended.onSuccessContainer else MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }

                    if (currentStage != null) {
                        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Surface(shape = RoundedCornerShape(14.dp), color = MaterialTheme.colorScheme.surface) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.padding(horizontal = 4.dp)) {
                                    IconButton(onClick = { onAdjustReps(-1) }, modifier = Modifier.testTag("amplifier_reps_minus")) { Icon(Icons.Filled.Remove, contentDescription = "Decrease stage reps") }
                                    Text("${currentStage.actualReps}", style = MonoStatMedium, color = MaterialTheme.colorScheme.onSurface)
                                    IconButton(onClick = { onAdjustReps(1) }, modifier = Modifier.testTag("amplifier_reps_plus")) { Icon(Icons.Filled.Add, contentDescription = "Increase stage reps") }
                                }
                            }
                            Button(onClick = onLogStage, shape = RoundedCornerShape(50), colors = ButtonDefaults.buttonColors(containerColor = extended.amplifierAccent, contentColor = MaterialTheme.colorScheme.surface), modifier = Modifier.weight(1f).height(48.dp).testTag("amplifier_log_stage_button")) {
                                Text("Log $typeNoun ${amplifier.currentStageIndex + 1}", style = MaterialTheme.typography.labelLarge)
                            }
                        }
                    }

                    TextButton(onClick = onDismiss, modifier = Modifier.align(Alignment.End).testTag("amplifier_stop_button")) {
                        Text("Stop", color = extended.onAmplifierContainer)
                    }
                }
            }
        }

        AmplifierStatus.Completed -> {
            val totalReps = amplifier.stages.sumOf { it.actualReps }
            Surface(onClick = onToggleStages, shape = MaterialTheme.shapes.large, color = extended.successContainer, modifier = Modifier.fillMaxWidth().testTag("amplifier_completed_card")) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Icon(Icons.Filled.Check, contentDescription = null, tint = extended.onSuccessContainer, modifier = Modifier.size(18.dp))
                            Text("${amplifier.type.title} complete · $totalReps effective reps", style = MaterialTheme.typography.titleSmall, color = extended.onSuccessContainer)
                        }
                        Icon(if (amplifier.stagesExpanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore, contentDescription = null, tint = extended.onSuccessContainer)
                    }
                    AnimatedVisibility(visible = amplifier.stagesExpanded, enter = expandVertically(motion.fastSpatial()) + fadeIn(motion.effects()), exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects())) {
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            amplifier.stages.forEach { st ->
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("${st.label} · ${st.weightLbs} lb", style = MaterialTheme.typography.bodySmall, color = extended.onSuccessContainer.copy(alpha = 0.9f))
                                    Text("${st.actualReps} reps", style = MonoStatSmall, color = extended.onSuccessContainer)
                                }
                            }
                        }
                    }
                }
            }
        }

        AmplifierStatus.Dismissed -> Unit
    }
}

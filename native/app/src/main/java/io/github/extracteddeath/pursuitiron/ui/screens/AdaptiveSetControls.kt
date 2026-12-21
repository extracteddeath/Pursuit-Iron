// Pursuit Iron — ui/screens/AdaptiveSetControls.kt
//
// Logger set controls: the Target / Why / PR-in-reach strip above the set list
// (the only place PR-in-reach appears) and the adaptive weight/reps/RIR inputs.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.LocalFireDepartment
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.extracteddeath.pursuitiron.model.AdviceTone
import io.github.extracteddeath.pursuitiron.model.DropStage
import io.github.extracteddeath.pursuitiron.model.EngineEvaluation
import io.github.extracteddeath.pursuitiron.model.ExerciseSet
import io.github.extracteddeath.pursuitiron.model.ProgressionSetAdvice
import io.github.extracteddeath.pursuitiron.model.SetType
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitMotion
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatLarge
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatMedium
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatSmall
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import kotlinx.coroutines.delay

/**
 * Single authoritative Target / Why / PR-in-reach context strip above the set list.
 * PR-in-reach lives exclusively here so neither the top bar nor active set card repeats it.
 */
@Composable
internal fun TargetContextWhyStrip(
    evaluation: EngineEvaluation,
    expanded: Boolean,
    onToggleExpanded: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val motion = LocalPursuitMotion.current
    val haptics = rememberPursuitHaptics()
    val pr = evaluation.prInReach

    Surface(
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(
            width = 1.dp,
            color = if (pr != null) extended.amberAccent.copy(alpha = 0.45f)
            else MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.65f),
        ),
        modifier = modifier
            .fillMaxWidth()
            .testTag("target_context_why_strip"),
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 12.dp, end = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = evaluation.loadRangeLabel,
                        style = MonoStatSmall,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                    )
                    if (pr != null) {
                        Surface(
                            shape = RoundedCornerShape(50),
                            color = extended.amberContainer,
                            modifier = Modifier.testTag("target_pr_in_reach_chip"),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(3.dp),
                            ) {
                                Icon(
                                    Icons.Filled.Bolt,
                                    contentDescription = null,
                                    tint = extended.amberAccent,
                                    modifier = Modifier.size(12.dp),
                                )
                                Text(
                                    text = "PR in reach · ${pr.summaryText}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = extended.onAmberContainer,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                    } else {
                        Text(
                            text = evaluation.whyHeadline,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f, fill = false),
                        )
                    }
                }

                SlimActionChip(
                    selected = expanded,
                    onClick = { haptics.tick(); onToggleExpanded() },
                    containerColor = if (expanded) MaterialTheme.colorScheme.primaryContainer else Color.Transparent,
                    border = null,
                    modifier = Modifier.testTag("target_why_toggle"),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        Text(
                            text = "Why",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = if (expanded) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.primary,
                        )
                        Icon(
                            imageVector = if (expanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                            contentDescription = if (expanded) "Hide explanation" else "Explain target",
                            tint = if (expanded) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(15.dp),
                        )
                    }
                }
            }

            AnimatedVisibility(
                visible = expanded,
                enter = expandVertically(motion.fastSpatial()) + fadeIn(motion.effects()),
                exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects()),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 12.dp, end = 12.dp, bottom = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(
                            Icons.Filled.AutoAwesome,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(14.dp),
                        )
                        Text(
                            text = "${evaluation.method.title} · ${evaluation.whyHeadline}",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                    }
                    Text(
                        text = evaluation.whyDetail,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@Composable
internal fun ProgressionMicroBadge(
    advice: ProgressionSetAdvice,
    modifier: Modifier = Modifier,
) {
    val badge = advice.badge ?: return
    val extended = LocalPursuitColors.current
    val bg = when (advice.tone) {
        AdviceTone.Positive -> extended.successContainer
        AdviceTone.Amber -> extended.amberContainer
        AdviceTone.Accent -> MaterialTheme.colorScheme.primaryContainer
        AdviceTone.Neutral -> MaterialTheme.colorScheme.surfaceContainerHighest
    }
    val fg = when (advice.tone) {
        AdviceTone.Positive -> extended.onSuccessContainer
        AdviceTone.Amber -> extended.onAmberContainer
        AdviceTone.Accent -> MaterialTheme.colorScheme.onPrimaryContainer
        AdviceTone.Neutral -> MaterialTheme.colorScheme.onSurfaceVariant
    }
    Surface(
        shape = RoundedCornerShape(6.dp),
        color = bg,
        modifier = modifier,
    ) {
        Text(
            text = badge,
            style = MaterialTheme.typography.labelSmall.copy(fontSize = 9.sp, letterSpacing = 0.25.sp),
            color = fg,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
            modifier = Modifier.padding(horizontal = 5.dp, vertical = 2.dp),
        )
    }
}

/**
 * Locked 0 RIR / All-out indicator used exclusively on To-failure / AMRAP sets.
 */
@Composable
internal fun FailureAmrapBanner(
    set: ExerciseSet,
    liveE1rm: Int,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    Surface(
        shape = MaterialTheme.shapes.medium,
        color = extended.dangerContainer.copy(alpha = 0.72f),
        border = BorderStroke(1.dp, extended.dangerAccent.copy(alpha = 0.45f)),
        modifier = modifier
            .fillMaxWidth()
            .testTag("failure_amrap_banner"),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(
                    Icons.Filled.LocalFireDepartment,
                    contentDescription = null,
                    tint = extended.dangerAccent,
                    modifier = Modifier.size(18.dp),
                )
                Column {
                    Text(
                        text = if (set.isAmrap) "AMRAP · All-out (0 RIR locked)" else "To failure · 0 RIR locked",
                        style = MaterialTheme.typography.labelMedium,
                        color = extended.onDangerContainer,
                        fontWeight = FontWeight.Bold,
                    )
                    val target = set.amrapTargetReps ?: set.lastReps
                    if (target > 0) {
                        val delta = set.reps - target
                        Text(
                            text = when {
                                delta > 0 -> "+$delta reps above last ($target)"
                                delta == 0 -> "Matching target ($target reps)"
                                else -> "Beat $target reps today"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = extended.onDangerContainer.copy(alpha = 0.85f),
                        )
                    }
                }
            }
            Text(
                text = "e1RM $liveE1rm lb",
                style = MonoStatSmall,
                color = extended.onDangerContainer,
                fontWeight = FontWeight.Bold,
            )
        }
    }
}

/**
 * Inline Rest-Pause / Myo-Reps cluster tracker embedded directly INSIDE the active set card.
 * Keeps mini-rest timers separate from the bottom between-set sticky rest pill.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun InlineClusterTracker(
    set: ExerciseSet,
    isMyo: Boolean,
    onSetDuration: (Int) -> Unit,
    onAddCluster: (Int) -> Unit,
    onRemoveLastCluster: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val duration = set.restPauseSeconds.coerceIn(10, 30)
    var remaining by remember(set.id, duration) { mutableIntStateOf(duration) }
    var running by remember(set.id) { mutableStateOf(false) }

    LaunchedEffect(running, remaining) {
        if (running && remaining > 0) {
            delay(1000L)
            remaining -= 1
            if (remaining == 0) {
                running = false
                haptics.confirm()
            }
        }
    }

    val progress by animateFloatAsState(
        targetValue = if (duration == 0) 0f else (remaining.toFloat() / duration.toFloat()).coerceIn(0f, 1f),
        label = "inlineClusterProgress",
    )
    val clusterSum = set.restPauseClusters.sum()
    val totalReps = set.reps + clusterSum
    val isMyoStopped = isMyo && set.myoStoppedReason != null
    val isMyoMaxed = isMyo && set.restPauseClusters.size >= set.myoMaxMiniSets
    val title = if (isMyo) {
        "MYO-REPS · ${set.restPauseClusters.size}/${set.myoTargetMiniSets} (max ${set.myoMaxMiniSets}) · ${set.myoMinReps}–${set.myoMaxReps}r"
    } else {
        "REST-PAUSE CLUSTERS"
    }
    val clusterPrefix = if (isMyo) "Mini" else "RP"

    Surface(
        shape = MaterialTheme.shapes.large,
        color = extended.amplifierContainer.copy(alpha = 0.72f),
        border = BorderStroke(1.dp, extended.amplifierAccent.copy(alpha = 0.45f)),
        modifier = modifier
            .fillMaxWidth()
            .testTag("inline_cluster_tracker"),
    ) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = title,
                        style = MaterialTheme.typography.labelSmall,
                        color = extended.onAmplifierContainer.copy(alpha = 0.85f),
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        text = when {
                            set.restPauseClusters.isEmpty() && isMyo ->
                                "Activation ${set.reps}r · start with ${set.myoTargetMiniSets} mini-sets (${set.myoMinReps}–${set.myoMaxReps}r)"
                            set.restPauseClusters.isEmpty() ->
                                "Activation ${set.reps} reps · tap + to log follow-up"
                            else ->
                                "${set.reps} + ${set.restPauseClusters.joinToString(" + ")} = $totalReps total reps"
                        },
                        style = MonoStatSmall,
                        color = extended.onAmplifierContainer,
                        fontWeight = FontWeight.Bold,
                    )
                }
                if (set.restPauseClusters.isNotEmpty()) {
                    TextButton(
                        onClick = { haptics.tick(); onRemoveLastCluster() },
                        modifier = Modifier.testTag("inline_cluster_undo"),
                    ) {
                        Text("Undo", color = extended.onAmplifierContainer, style = MaterialTheme.typography.labelSmall)
                    }
                }
            }

            if (isMyoStopped) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = extended.amberContainer,
                    modifier = Modifier.fillMaxWidth().testTag("myo_stopped_banner"),
                ) {
                    Text(
                        text = set.myoStoppedReason ?: "Dropped off below ${set.myoMinReps}–${set.myoMaxReps} range",
                        style = MaterialTheme.typography.labelSmall,
                        color = extended.onAmberContainer,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    )
                }
            } else if (isMyoMaxed) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.72f),
                    modifier = Modifier.fillMaxWidth().testTag("myo_maxed_banner"),
                ) {
                    Text(
                        text = "All ${set.myoMaxMiniSets} mini-sets complete · log the set when ready",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    )
                }
            }

            // Built-in mini-rest bar
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Surface(
                    onClick = {
                        haptics.tick()
                        if (running) {
                            running = false
                        } else {
                            if (remaining == 0) remaining = duration
                            running = true
                        }
                    },
                    shape = RoundedCornerShape(50),
                    color = if (running) extended.amplifierAccent else MaterialTheme.colorScheme.surface,
                    modifier = Modifier
                        .height(48.dp)
                        .testTag("inline_cluster_timer_toggle"),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                    ) {
                        Icon(
                            imageVector = if (running) Icons.Filled.Pause else Icons.Filled.Timer,
                            contentDescription = "Start mini-rest timer",
                            tint = if (running) MaterialTheme.colorScheme.surface else extended.amplifierAccent,
                            modifier = Modifier.size(16.dp),
                        )
                        Text(
                            text = if (remaining == 0) "Go!" else "${remaining}s",
                            style = MonoStatSmall,
                            fontWeight = FontWeight.Bold,
                            color = if (running) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.onSurface,
                        )
                    }
                }

                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        listOf(10, 15, 20).forEach { sec ->
                            val active = duration == sec
                            Surface(
                                onClick = {
                                    haptics.tick()
                                    onSetDuration(sec)
                                    remaining = sec
                                    running = false
                                },
                                shape = RoundedCornerShape(50),
                                color = if (active) extended.amplifierAccent else MaterialTheme.colorScheme.surface.copy(alpha = 0.7f),
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("inline_cluster_sec_$sec"),
                            ) {
                                Text(
                                    text = "${sec}s",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (active) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.onSurface,
                                    fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                )
                            }
                        }
                    }
                    LinearProgressIndicator(
                        progress = { progress },
                        color = extended.amplifierAccent,
                        trackColor = MaterialTheme.colorScheme.surface.copy(alpha = 0.45f),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(5.dp)
                            .clip(RoundedCornerShape(50)),
                    )
                }
            }

            if (set.restPauseClusters.isNotEmpty()) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    set.restPauseClusters.forEachIndexed { idx, reps ->
                        Surface(shape = RoundedCornerShape(8.dp), color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.72f)) {
                            Text(
                                text = "$clusterPrefix ${idx + 1} · +$reps",
                                style = MonoStatSmall,
                                color = MaterialTheme.colorScheme.onPrimaryContainer,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                            )
                        }
                    }
                }
            }

            // One-tap cluster rep buttons (auto-starts next mini-rest)
            val buttonsEnabled = !isMyoStopped && !isMyoMaxed
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                listOf(2, 3, 4, 5, 6).forEach { reps ->
                    val dropsOff = isMyo && reps < set.myoMinReps
                    Surface(
                        onClick = {
                            if (buttonsEnabled) {
                                if (dropsOff) haptics.reject() else haptics.confirm()
                                onAddCluster(reps)
                                if (!dropsOff) {
                                    remaining = duration
                                    running = true
                                } else {
                                    running = false
                                }
                            }
                        },
                        enabled = buttonsEnabled,
                        shape = RoundedCornerShape(12.dp),
                        color = when {
                            !buttonsEnabled -> MaterialTheme.colorScheme.surface.copy(alpha = 0.35f)
                            dropsOff -> MaterialTheme.colorScheme.surfaceContainerHigh
                            else -> MaterialTheme.colorScheme.surface
                        },
                        border = BorderStroke(
                            1.dp,
                            when {
                                !buttonsEnabled -> MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.3f)
                                dropsOff -> extended.amberAccent.copy(alpha = 0.45f)
                                else -> extended.amplifierAccent.copy(alpha = 0.35f)
                            },
                        ),
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp)
                            .testTag("inline_cluster_add_$reps"),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text(
                                text = "+$reps",
                                style = MonoStatSmall,
                                fontWeight = FontWeight.Bold,
                                color = when {
                                    !buttonsEnabled -> MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.45f)
                                    dropsOff -> extended.amberAccent
                                    else -> MaterialTheme.colorScheme.onSurface
                                },
                            )
                        }
                    }
                }
            }
        }
    }
}

/**
 * Stacked inline Drop Set editor inside the active set card with automatic -20% drops
 * and a quick 10s swap countdown.
 */
@Composable
internal fun InlineDropSetStack(
    set: ExerciseSet,
    onAddDrop: () -> Unit,
    onRemoveDrop: (String) -> Unit,
    onAdjustDropWeight: (String, Int) -> Unit,
    onAdjustDropReps: (String, Int) -> Unit,
    onToggleDropLogged: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val swapDuration = set.dropRestSeconds.coerceIn(5, 30)
    var remaining by remember(set.id, swapDuration) { mutableIntStateOf(swapDuration) }
    var running by remember(set.id) { mutableStateOf(false) }

    LaunchedEffect(running, remaining) {
        if (running && remaining > 0) {
            delay(1000L)
            remaining -= 1
            if (remaining == 0) {
                running = false
                haptics.confirm()
            }
        }
    }

    Surface(
        shape = MaterialTheme.shapes.large,
        color = extended.amplifierContainer.copy(alpha = 0.65f),
        border = BorderStroke(1.dp, extended.amplifierAccent.copy(alpha = 0.45f)),
        modifier = modifier
            .fillMaxWidth()
            .testTag("inline_drop_stack"),
    ) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text(
                        text = "DROP STAGES",
                        style = MaterialTheme.typography.labelSmall,
                        color = extended.onAmplifierContainer.copy(alpha = 0.85f),
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        text = "${set.dropStages.count { it.isLogged }}/${set.dropStages.size} drops done · quick −20% steps",
                        style = MaterialTheme.typography.bodySmall,
                        color = extended.onAmplifierContainer,
                    )
                }
                SlimActionChip(
                    selected = running,
                    onClick = {
                        haptics.tick()
                        if (running) running = false
                        else {
                            if (remaining == 0) remaining = swapDuration
                            running = true
                        }
                    },
                    containerColor = if (running) extended.amplifierAccent else MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, extended.amplifierAccent.copy(alpha = 0.4f)),
                    modifier = Modifier.testTag("inline_drop_timer_toggle"),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        Icon(
                            if (running) Icons.Filled.Pause else Icons.Filled.Timer,
                            contentDescription = "Drop swap timer",
                            tint = if (running) MaterialTheme.colorScheme.surface else extended.amplifierAccent,
                            modifier = Modifier.size(14.dp),
                        )
                        Text(
                            text = if (remaining == 0) "Go!" else "${remaining}s",
                            style = MonoStatSmall,
                            color = if (running) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.onSurface,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
            }

            set.dropStages.forEachIndexed { idx, drop ->
                DropStageRow(
                    index = idx + 1,
                    drop = drop,
                    onAdjustWeight = { d -> onAdjustDropWeight(drop.id, d) },
                    onAdjustReps = { d -> onAdjustDropReps(drop.id, d) },
                    onToggleLogged = {
                        haptics.confirm()
                        onToggleDropLogged(drop.id)
                        if (!drop.isLogged) {
                            remaining = swapDuration
                            running = true
                        }
                    },
                    onRemove = { haptics.tick(); onRemoveDrop(drop.id) },
                )
            }

            OutlinedButton(
                onClick = { haptics.tick(); onAddDrop() },
                shape = RoundedCornerShape(50),
                border = BorderStroke(1.dp, extended.amplifierAccent.copy(alpha = 0.5f)),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp)
                    .testTag("inline_drop_add_button"),
            ) {
                Icon(Icons.Filled.Add, contentDescription = null, tint = extended.onAmplifierContainer, modifier = Modifier.size(16.dp))
                Spacer(modifier = Modifier.width(6.dp))
                Text("Add −20% drop", color = extended.onAmplifierContainer, style = MaterialTheme.typography.labelMedium)
            }
        }
    }
}

@Composable
private fun DropStageRow(
    index: Int,
    drop: DropStage,
    onAdjustWeight: (Int) -> Unit,
    onAdjustReps: (Int) -> Unit,
    onToggleLogged: () -> Unit,
    onRemove: () -> Unit,
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val bg by animateColorAsState(
        targetValue = if (drop.isLogged) MaterialTheme.colorScheme.surfaceContainerHighest.copy(alpha = 0.68f) else MaterialTheme.colorScheme.surface,
        label = "dropStageBg",
    )

    Surface(
        shape = RoundedCornerShape(14.dp),
        color = bg,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(
                text = "D$index",
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.Bold,
                color = if (drop.isLogged) extended.onSuccessContainer else extended.amplifierAccent,
                modifier = Modifier.width(24.dp),
            )
            // Weight stepper mini
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                IconButton(onClick = { haptics.tick(); onAdjustWeight(-5) }, modifier = Modifier.testTag("drop_${drop.id}_w_minus")) {
                    Icon(Icons.Filled.Remove, contentDescription = "Decrease drop weight", modifier = Modifier.size(15.dp))
                }
                Text("${drop.weightLbs}", style = MonoStatSmall, fontWeight = FontWeight.Bold)
                IconButton(onClick = { haptics.tick(); onAdjustWeight(5) }, modifier = Modifier.testTag("drop_${drop.id}_w_plus")) {
                    Icon(Icons.Filled.Add, contentDescription = "Increase drop weight", modifier = Modifier.size(15.dp))
                }
            }
            // Reps stepper mini
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = { haptics.tick(); onAdjustReps(-1) }, modifier = Modifier.testTag("drop_${drop.id}_r_minus")) {
                    Icon(Icons.Filled.Remove, contentDescription = "Decrease drop reps", modifier = Modifier.size(15.dp))
                }
                Text("${drop.reps}r", style = MonoStatSmall, fontWeight = FontWeight.Bold)
                IconButton(onClick = { haptics.tick(); onAdjustReps(1) }, modifier = Modifier.testTag("drop_${drop.id}_r_plus")) {
                    Icon(Icons.Filled.Add, contentDescription = "Increase drop reps", modifier = Modifier.size(15.dp))
                }
            }
            IconButton(onClick = onToggleLogged, modifier = Modifier.testTag("drop_${drop.id}_check")) {
                Icon(
                    Icons.Filled.Check,
                    contentDescription = "Mark drop done",
                    tint = if (drop.isLogged) extended.successAccent else MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(18.dp),
                )
            }
            IconButton(onClick = onRemove, modifier = Modifier.testTag("drop_${drop.id}_remove")) {
                Icon(
                    Icons.Filled.Close,
                    contentDescription = "Remove drop",
                    tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.7f),
                    modifier = Modifier.size(16.dp),
                )
            }
        }
    }
}

/**
 * Timed Hold / Isometric countdown clock embedded in TimedHold active set cards.
 */
@Composable
internal fun InlineTimedHoldControl(
    set: ExerciseSet,
    onAdjustTargetSeconds: (Int) -> Unit,
    onRecordActualSeconds: (Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val target = set.targetHoldSeconds.coerceIn(5, 300)
    var remaining by remember(set.id, target) { mutableIntStateOf(target) }
    var running by remember(set.id) { mutableStateOf(false) }

    LaunchedEffect(running, remaining) {
        if (running && remaining > 0) {
            delay(1000L)
            remaining -= 1
            val elapsed = (target - remaining).coerceAtLeast(0)
            onRecordActualSeconds(elapsed)
            if (remaining == 0) {
                running = false
                haptics.confirm()
            }
        }
    }

    val progress by animateFloatAsState(
        targetValue = if (target == 0) 0f else ((target - remaining).toFloat() / target.toFloat()).coerceIn(0f, 1f),
        label = "holdProgress",
    )

    Surface(
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.tertiaryContainer.copy(alpha = 0.55f),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.tertiary.copy(alpha = 0.4f)),
        modifier = modifier
            .fillMaxWidth()
            .testTag("inline_timed_hold_control"),
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text(
                        text = "HOLD COUNTDOWN",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onTertiaryContainer.copy(alpha = 0.85f),
                    )
                    Text(
                        text = if (remaining == 0) "Target reached · ${target}s" else "Target ${target}s hold",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onTertiaryContainer,
                    )
                }
                Text(
                    text = "${remaining}s",
                    style = MonoStatLarge,
                    color = if (remaining == 0) extended.successAccent else MaterialTheme.colorScheme.onTertiaryContainer,
                )
            }

            LinearProgressIndicator(
                progress = { progress },
                color = if (remaining == 0) extended.successAccent else MaterialTheme.colorScheme.tertiary,
                trackColor = MaterialTheme.colorScheme.surface.copy(alpha = 0.5f),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(8.dp)
                    .clip(RoundedCornerShape(50)),
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Surface(
                    onClick = { haptics.tick(); onAdjustTargetSeconds(-5) },
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier.minimumInteractiveComponentSize().size(44.dp).testTag("hold_target_minus"),
                ) {
                    Box(contentAlignment = Alignment.Center) { Icon(Icons.Filled.Remove, contentDescription = "Decrease target seconds", modifier = Modifier.size(18.dp)) }
                }
                Button(
                    onClick = {
                        haptics.confirm()
                        if (running) running = false
                        else {
                            if (remaining == 0) remaining = target
                            running = true
                        }
                    },
                    shape = RoundedCornerShape(50),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (running) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.primary,
                    ),
                    modifier = Modifier.weight(1f).height(48.dp).testTag("hold_start_pause_button"),
                ) {
                    Icon(if (running) Icons.Filled.Pause else Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(if (running) "Pause" else if (remaining == 0) "Restart" else "Start hold", style = MaterialTheme.typography.labelLarge)
                }
                Surface(
                    onClick = {
                        haptics.tick()
                        running = false
                        remaining = target
                        onRecordActualSeconds(target)
                    },
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier.minimumInteractiveComponentSize().size(44.dp).testTag("hold_reset_button"),
                ) {
                    Box(contentAlignment = Alignment.Center) { Icon(Icons.Filled.Refresh, contentDescription = "Reset hold timer", modifier = Modifier.size(18.dp)) }
                }
                Surface(
                    onClick = { haptics.tick(); onAdjustTargetSeconds(5) },
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier.minimumInteractiveComponentSize().size(44.dp).testTag("hold_target_plus"),
                ) {
                    Box(contentAlignment = Alignment.Center) { Icon(Icons.Filled.Add, contentDescription = "Increase target seconds", modifier = Modifier.size(18.dp)) }
                }
            }
        }
    }
}

/**
 * Tempo cadence selector + optional animated phase cue for Tempo sets.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun InlineTempoControl(
    set: ExerciseSet,
    onSelectTempo: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val haptics = rememberPursuitHaptics()
    val presets = listOf("3-1-1-0", "4-0-1-0", "3-2-1-0", "2-1-2-0")
    val parts = set.tempoCode.split("-").map { it.toIntOrNull() ?: 1 }.let {
        if (it.size == 4) it else listOf(3, 1, 1, 0)
    }
    val labels = listOf("Lower", "Pause", "Lift", "Top")
    var cueRunning by remember(set.id) { mutableStateOf(false) }
    var activePhase by remember(set.id) { mutableIntStateOf(-1) }

    LaunchedEffect(cueRunning, set.tempoCode) {
        if (!cueRunning) {
            activePhase = -1
            return@LaunchedEffect
        }
        while (cueRunning) {
            for (idx in parts.indices) {
                val sec = parts[idx]
                if (sec <= 0) continue
                activePhase = idx
                delay(sec * 1000L)
            }
            haptics.tick()
        }
    }

    Surface(
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f)),
        modifier = modifier
            .fillMaxWidth()
            .testTag("inline_tempo_control"),
    ) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Filled.Tune, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(16.dp))
                    Text("TEMPO · ${set.tempoCode}", style = MonoStatSmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
                }
                SlimActionChip(
                    selected = cueRunning,
                    onClick = { haptics.tick(); cueRunning = !cueRunning },
                    modifier = Modifier.testTag("tempo_cue_toggle"),
                ) {
                    Text(
                        text = if (cueRunning) "Stop cue" else "Pace cue",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (cueRunning) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.primary,
                    )
                }
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                parts.forEachIndexed { idx, sec ->
                    val isNow = cueRunning && activePhase == idx
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = if (isNow) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface,
                        modifier = Modifier.weight(1f),
                    ) {
                        Column(
                            modifier = Modifier.padding(vertical = 6.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                        ) {
                            Text(
                                text = "${sec}s",
                                style = MonoStatMedium,
                                color = if (isNow) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
                                fontWeight = FontWeight.Bold,
                            )
                            Text(
                                text = labels[idx],
                                style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp),
                                color = if (isNow) MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.85f) else MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }

            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                presets.forEach { code ->
                    val selected = set.tempoCode == code
                    Surface(
                        onClick = { haptics.tick(); onSelectTempo(code) },
                        shape = RoundedCornerShape(50),
                        color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
                        border = if (selected) BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.55f)) else null,
                        modifier = Modifier.minimumInteractiveComponentSize().testTag("tempo_preset_$code"),
                    ) {
                        Text(
                            text = code,
                            style = MonoStatSmall,
                            color = if (selected) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurfaceVariant,
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                        )
                    }
                }
            }
        }
    }
}

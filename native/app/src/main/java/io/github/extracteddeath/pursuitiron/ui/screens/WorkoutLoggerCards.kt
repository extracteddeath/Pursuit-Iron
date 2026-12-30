// Pursuit Iron — ui/screens/WorkoutLoggerCards.kt
//
// Logger cards: the expanded active set card, the sticky rest timer pill and
// compact set rows.

package io.github.extracteddeath.pursuitiron.ui.screens

import io.github.extracteddeath.pursuitiron.ui.LocalEffortScale
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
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
import androidx.compose.foundation.layout.fillMaxSize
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
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.SwipeToDismissBox
import androidx.compose.material3.SwipeToDismissBoxValue
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.rememberSwipeToDismissBoxState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.extracteddeath.pursuitiron.model.ExerciseSet
import io.github.extracteddeath.pursuitiron.model.LiftRecordProfile
import io.github.extracteddeath.pursuitiron.model.RirDrift
import io.github.extracteddeath.pursuitiron.model.SetType
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import io.github.extracteddeath.pursuitiron.model.LoggerSetCard
import io.github.extracteddeath.pursuitiron.model.PrRecordEngine
import io.github.extracteddeath.pursuitiron.model.formatRestDuration
import io.github.extracteddeath.pursuitiron.model.weightText
import io.github.extracteddeath.pursuitiron.ui.components.AnimatedStatText
import io.github.extracteddeath.pursuitiron.ui.components.InlineBarbellPlates
import io.github.extracteddeath.pursuitiron.ui.components.chosen
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitMotion
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatLarge
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatSmall
import io.github.extracteddeath.pursuitiron.ui.theme.amberText
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import kotlinx.coroutines.delay
import kotlin.math.roundToInt

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ActiveSetExpandedCard(
    set: ExerciseSet,
    exercise: WorkoutExercise,
    platePairsOwned: Map<Double, Int>,
    barWeightLbsOverride: Int = exercise.barWeightLbs,
    recordProfile: LiftRecordProfile? = null,
    /** In the engine's workout the engine names the record ([engineRecord], null for none), not the phone. */
    askEngine: Boolean = false,
    engineRecord: String? = null,
    onOpenCalculators: () -> Unit = {},
    onOpenSetType: () -> Unit,
    onToggleLog: () -> Unit,
    onAdjustWeight: (Int) -> Unit,
    onAdjustReps: (Int) -> Unit,
    onSetRir: (Int) -> Unit,
    onSetExactLoadReps: (Int, Int) -> Unit,
    onApplySuggestion: () -> Unit,
    onDismissSuggestion: () -> Unit,
    onSetClusterDuration: (Int) -> Unit = {},
    onAddClusterReps: (Int) -> Unit = {},
    onUndoLastCluster: () -> Unit = {},
    onAddDropStage: () -> Unit = {},
    onRemoveDropStage: (String) -> Unit = {},
    onAdjustDropWeight: (String, Int) -> Unit = { _, _ -> },
    onAdjustDropReps: (String, Int) -> Unit = { _, _ -> },
    onToggleDropLogged: (String) -> Unit = {},
    onAdjustHoldTarget: (Int) -> Unit = {},
    onRecordHoldActual: (Int) -> Unit = {},
    onSelectTempo: (String) -> Unit = {},
) {
    val extended = LocalPursuitColors.current
    val motion = LocalPursuitMotion.current
    val haptics = rememberPursuitHaptics()
    val backoff10 = ((set.weightLbs * 0.9f) / 5).toInt() * 5
    val scale = LocalEffortScale.current
    val driftInfo = set.driftInfo(scale)
    var logPulsed by remember(set.id) { mutableStateOf(false) }

    val logScale by animateFloatAsState(
        targetValue = if (logPulsed) 0.92f else 1f,
        animationSpec = motion.fastSpatial(),
        label = "logBtnScale",
    )

    LaunchedEffect(logPulsed) {
        if (logPulsed) {
            delay(110L)
            onToggleLog()
            logPulsed = false
        }
    }

    val driftBg = when (driftInfo.drift) {
        RirDrift.OnTarget -> extended.successContainer
        RirDrift.Easier -> extended.amberContainer
        RirDrift.Harder, RirDrift.EarlyFailure -> extended.dangerContainer
    }
    val driftFg = when (driftInfo.drift) {
        RirDrift.OnTarget -> extended.onSuccessContainer
        RirDrift.Easier -> extended.onAmberContainer
        RirDrift.Harder, RirDrift.EarlyFailure -> extended.onDangerContainer
    }
    val driftIcon = when (driftInfo.drift) {
        RirDrift.OnTarget -> Icons.Filled.Check
        RirDrift.Easier -> Icons.Filled.Flag
        RirDrift.Harder, RirDrift.EarlyFailure -> Icons.Filled.WarningAmber
    }

    val cardSurfaceColor = when (set.type) {
        SetType.WarmUp -> MaterialTheme.colorScheme.surfaceContainerLow
        else -> MaterialTheme.colorScheme.surface
    }
    val cardBorderColor = when (set.type) {
        SetType.WarmUp -> MaterialTheme.colorScheme.outlineVariant
        SetType.ToFailure -> extended.dangerAccent.copy(alpha = 0.7f)
        SetType.RestPause, SetType.MyoReps, SetType.DropSet -> extended.amplifierAccent.copy(alpha = 0.75f)
        SetType.TimedHold -> MaterialTheme.colorScheme.tertiary.copy(alpha = 0.7f)
        else -> MaterialTheme.colorScheme.primary.copy(alpha = 0.78f)
    }

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = cardSurfaceColor,
        shadowElevation = if (set.type == SetType.WarmUp) 0.dp else 2.dp,
        border = BorderStroke(1.5.dp, cardBorderColor),
        modifier = Modifier.fillMaxWidth().testTag("active_set_card_${set.type.name.lowercase()}"),
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            // Compact top row: Set badge + target + progression micro-badge + single Log action
            Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.weight(1f)) {
                    Surface(
                        onClick = onOpenSetType,
                        shape = RoundedCornerShape(12.dp),
                        color = when (set.type) {
                            SetType.WarmUp -> MaterialTheme.colorScheme.surfaceVariant
                            SetType.ToFailure -> extended.dangerContainer
                            SetType.RestPause, SetType.MyoReps, SetType.DropSet -> extended.amplifierContainer
                            SetType.TimedHold -> MaterialTheme.colorScheme.tertiaryContainer
                            else -> MaterialTheme.colorScheme.primaryContainer
                        },
                        modifier = Modifier.minimumInteractiveComponentSize().testTag("active_set_type_button"),
                    ) {
                        Row(modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = if (set.type == SetType.Working) "S${set.number}" else set.type.code,
                                style = MaterialTheme.typography.titleSmall,
                                color = when (set.type) {
                                    SetType.WarmUp -> MaterialTheme.colorScheme.onSurfaceVariant
                                    SetType.ToFailure -> extended.onDangerContainer
                                    SetType.RestPause, SetType.MyoReps, SetType.DropSet -> extended.onAmplifierContainer
                                    SetType.TimedHold -> MaterialTheme.colorScheme.onTertiaryContainer
                                    else -> MaterialTheme.colorScheme.onPrimaryContainer
                                },
                            )
                            Icon(
                                Icons.Filled.ExpandMore,
                                contentDescription = "Set type",
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(16.dp),
                            )
                        }
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(scale.text(set.targetLabel), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        Text(
                            text = set.note ?: set.type.title,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }

                Button(
                    onClick = { haptics.confirm(); logPulsed = true },
                    shape = RoundedCornerShape(50),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (logPulsed) extended.successAccent else MaterialTheme.colorScheme.primary,
                        contentColor = MaterialTheme.colorScheme.onPrimary,
                    ),
                    modifier = Modifier
                        .height(48.dp)
                        .graphicsLayer {
                            scaleX = logScale
                            scaleY = logScale
                        }
                        .testTag("active_set_log_button"),
                ) {
                    Icon(Icons.Filled.Check, contentDescription = null, modifier = Modifier.size(17.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Log", style = MaterialTheme.typography.labelLarge)
                }
            }

            // Inline Auto Coach Suggestion Card
            val suggestion = set.suggestion
            AnimatedVisibility(
                visible = suggestion != null && !suggestion.resolved,
                enter = expandVertically(motion.defaultSpatial()) + fadeIn(motion.effects()),
                exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects()),
            ) {
                if (suggestion != null) {
                    Surface(
                        shape = MaterialTheme.shapes.large,
                        color = extended.amberContainer,
                        border = BorderStroke(1.dp, extended.amberAccent.copy(alpha = 0.45f)),
                        modifier = Modifier.fillMaxWidth().testTag("active_set_suggestion_card"),
                    ) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = extended.onAmberContainer, modifier = Modifier.size(16.dp))
                                Text(suggestion.deltaLabel, style = MaterialTheme.typography.titleSmall, color = extended.onAmberContainer)
                            }
                            Text(suggestion.reason, style = MaterialTheme.typography.bodySmall, color = extended.onAmberContainer.copy(alpha = 0.9f))
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(
                                    onClick = { haptics.tick(); onDismissSuggestion() },
                                    shape = RoundedCornerShape(50),
                                    border = BorderStroke(1.dp, extended.onAmberContainer.copy(alpha = 0.4f)),
                                    modifier = Modifier.weight(1f).height(48.dp).testTag("suggestion_keep_plan_button"),
                                ) { Text("Keep plan", color = extended.onAmberContainer, style = MaterialTheme.typography.labelMedium) }
                                Button(
                                    onClick = { haptics.confirm(); onApplySuggestion() },
                                    shape = RoundedCornerShape(50),
                                    colors = ButtonDefaults.buttonColors(containerColor = extended.amberAccent, contentColor = MaterialTheme.colorScheme.surface),
                                    modifier = Modifier.weight(1f).height(48.dp).testTag("suggestion_apply_button"),
                                ) { Text("Apply", style = MaterialTheme.typography.labelMedium) }
                            }
                        }
                    }
                }
            }

            // Adaptive Steppers: TimedHold replaces Reps stepper with hold-seconds countdown
            if (set.type == SetType.TimedHold) {
                StepperBox(
                    label = if (set.weightLbs == 0) "Load · Bodyweight (lb)" else "Load · lb",
                    value = exercise.weightText(set),
                    onMinus = { if (set.weightLbs <= 0) haptics.reject() else haptics.tick(); onAdjustWeight(-5) },
                    onPlus = { haptics.tick(); onAdjustWeight(5) },
                    testTagPrefix = "active_weight",
                    modifier = Modifier.fillMaxWidth(),
                )
            } else {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StepperBox(
                        label = "Weight · lb",
                        value = exercise.weightText(set),
                        onMinus = { if (set.weightLbs <= 0) haptics.reject() else haptics.tick(); onAdjustWeight(-5) },
                        onPlus = { haptics.tick(); onAdjustWeight(5) },
                        testTagPrefix = "active_weight",
                        modifier = Modifier.weight(1.1f),
                    )
                    StepperBox(
                        label = when (set.type) {
                            SetType.RestPause, SetType.MyoReps -> "Activation"
                            else -> "Reps"
                        },
                        value = "${set.reps}",
                        onMinus = { if (set.reps <= 1) haptics.reject() else haptics.tick(); onAdjustReps(-1) },
                        onPlus = { haptics.tick(); onAdjustReps(1) },
                        testTagPrefix = "active_reps",
                        modifier = Modifier.weight(0.9f),
                    )
                }
            }

            // Tappable inline barbell plate breakdown -> opens Calculators Quick Sheet
            if (exercise.usesBarbell) {
                Surface(
                    onClick = { haptics.tick(); onOpenCalculators() },
                    shape = MaterialTheme.shapes.medium,
                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                    modifier = Modifier
                        .fillMaxWidth()
                        .minimumInteractiveComponentSize()
                        .testTag("active_set_plate_calculator_trigger"),
                ) {
                    InlineBarbellPlates(
                        totalWeightLbs = set.weightLbs,
                        exactLoadLbs = set.load,
                        barWeightLbs = barWeightLbsOverride,
                        platePairsOwned = platePairsOwned,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    )
                }
            }

            val totalRepsForE1rm = set.reps + set.restPauseClusters.sum()
            val liveE1rm = LoggerSetCard.e1rm(set.load, totalRepsForE1rm)?.roundToInt() ?: 0

            // Type-specific middle section
            when (set.type) {
                SetType.WarmUp -> {
                    Text(
                        text = "Warm-up set · no ${scale.label} tracked",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }

                SetType.TimedHold -> {
                    InlineTimedHoldControl(
                        set = set,
                        onAdjustTargetSeconds = onAdjustHoldTarget,
                        onRecordActualSeconds = onRecordHoldActual,
                    )
                }

                SetType.ToFailure -> {
                    FailureAmrapBanner(set = set, liveE1rm = liveE1rm)
                }

                SetType.RestPause, SetType.MyoReps -> {
                    InlineClusterTracker(
                        set = set,
                        isMyo = set.type == SetType.MyoReps,
                        onSetDuration = onSetClusterDuration,
                        onAddCluster = onAddClusterReps,
                        onRemoveLastCluster = onUndoLastCluster,
                    )
                }

                SetType.DropSet -> {
                    InlineDropSetStack(
                        set = set,
                        onAddDrop = onAddDropStage,
                        onRemoveDrop = onRemoveDropStage,
                        onAdjustDropWeight = onAdjustDropWeight,
                        onAdjustDropReps = onAdjustDropReps,
                        onToggleDropLogged = onToggleDropLogged,
                    )
                }

                SetType.LengthenedPartials -> {
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = extended.amplifierContainer.copy(alpha = 0.65f),
                        border = BorderStroke(1.dp, extended.amplifierAccent.copy(alpha = 0.45f)),
                        modifier = Modifier.fillMaxWidth().testTag("lengthened_partials_banner"),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = "LENGTHENED PARTIALS · 0s REST",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = extended.onAmplifierContainer,
                                    fontWeight = FontWeight.Bold,
                                )
                                Text(
                                    text = "Finish full reps, then add 4–6 controlled partials in the stretched range. Stop on form breakdown.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = extended.onAmplifierContainer.copy(alpha = 0.85f),
                                )
                            }
                            Text(
                                text = if (liveE1rm > 0) "e1RM $liveE1rm" else "e1RM —",
                                style = MonoStatSmall,
                                color = extended.onAmplifierContainer,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                }

                SetType.Tempo, SetType.Working -> {
                    if (set.type == SetType.Tempo) {
                        InlineTempoControl(
                            set = set,
                            onSelectTempo = onSelectTempo,
                        )
                    }

                    // RIR header with live e1RM and live PR badge when load/reps beats a record
                    val bestE1rm = recordProfile?.bestE1rmLbs ?: 0
                    val heaviest = recordProfile?.heaviestWeightLbs ?: 0
                    val bestAtReps = recordProfile?.bestByRepCount?.get(totalRepsForE1rm)?.weightLbs ?: 0
                    val livePrLabel = if (askEngine) engineRecord else when {
                        set.weightLbs <= 0 || totalRepsForE1rm <= 0 -> null
                        heaviest > 0 && set.weightLbs > heaviest -> "Weight PR"
                        bestAtReps > 0 && set.weightLbs > bestAtReps -> "${totalRepsForE1rm}RM PR"
                        bestE1rm > 0 && PrRecordEngine.estimateE1rm(set.load, totalRepsForE1rm) > bestE1rm -> "e1RM PR"
                        set.isPr -> "PR"
                        else -> null
                    }
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = if (set.shownRir == null) "${scale.label} · TAP TO RATE" else scale.label,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                if (livePrLabel != null) {
                                    Surface(
                                        shape = RoundedCornerShape(50),
                                        color = extended.amberContainer,
                                        border = BorderStroke(1.dp, extended.amberAccent.copy(alpha = 0.5f)),
                                        modifier = Modifier.testTag("active_set_pr_badge"),
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp),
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
                                                text = livePrLabel,
                                                style = MaterialTheme.typography.labelSmall,
                                                color = extended.onAmberContainer,
                                                fontWeight = FontWeight.Bold,
                                            )
                                        }
                                    }
                                }
                                Text(
                                    text = LoggerSetCard.e1rmText(set.load, totalRepsForE1rm),
                                    style = MonoStatSmall,
                                    color = if (livePrLabel != null) extended.amberText else MaterialTheme.colorScheme.primary,
                                    fontWeight = if (livePrLabel != null) FontWeight.Bold else FontWeight.Medium,
                                )
                            }
                        }

                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                            (0..4).forEach { rir ->
                                val selected = set.shownRir == rir
                                val isGoal = set.targetRir == rir
                                val startRadius by animateDpAsState(
                                    targetValue = if (selected || rir == 0) 22.dp else 8.dp,
                                    animationSpec = motion.fastSpatial(),
                                    label = "rirStart_$rir",
                                )
                                val endRadius by animateDpAsState(
                                    targetValue = if (selected || rir == 4) 22.dp else 8.dp,
                                    animationSpec = motion.fastSpatial(),
                                    label = "rirEnd_$rir",
                                )
                                val chipBg by animateColorAsState(
                                    targetValue = when {
                                        selected && rir == 0 && set.targetRir >= 1 -> extended.dangerContainer
                                        selected && rir == set.targetRir -> MaterialTheme.colorScheme.primaryContainer
                                        selected && rir > set.targetRir -> extended.amberContainer
                                        selected && rir < set.targetRir -> extended.dangerContainer
                                        else -> MaterialTheme.colorScheme.surfaceContainerHigh
                                    },
                                    animationSpec = motion.effects(),
                                    label = "rirChipBg_$rir",
                                )
                                val chipBorder = when {
                                    selected -> BorderStroke(1.5.dp, when {
                                        rir == set.targetRir -> MaterialTheme.colorScheme.primary
                                        rir > set.targetRir -> extended.amberAccent
                                        else -> extended.dangerAccent
                                    })
                                    isGoal -> BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.55f))
                                    else -> null
                                }
                                val chipFg = when {
                                    selected && rir == set.targetRir -> MaterialTheme.colorScheme.onPrimaryContainer
                                    selected && rir > set.targetRir -> extended.onAmberContainer
                                    selected -> extended.onDangerContainer
                                    isGoal -> MaterialTheme.colorScheme.primary
                                    else -> MaterialTheme.colorScheme.onSurfaceVariant
                                }

                                Surface(
                                    onClick = {
                                        if (rir == 0 && set.targetRir >= 1) haptics.reject() else haptics.tick()
                                        onSetRir(rir)
                                    },
                                    shape = RoundedCornerShape(
                                        topStart = startRadius,
                                        bottomStart = startRadius,
                                        topEnd = endRadius,
                                        bottomEnd = endRadius,
                                    ),
                                    color = chipBg,
                                    border = chipBorder,
                                    modifier = Modifier
                                        .weight(if (selected) 1.16f else 1f)
                                        .height(52.dp)
                                        .testTag("active_rir_$rir"),
                                ) {
                                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                                        if (isGoal) {
                                            Text(
                                                text = "GOAL",
                                                style = MaterialTheme.typography.labelSmall.copy(fontSize = 8.sp, letterSpacing = 0.4.sp),
                                                color = if (selected) chipFg else MaterialTheme.colorScheme.primary,
                                                fontWeight = FontWeight.Bold,
                                            )
                                        }
                                        Text(scale.value(rir), style = MaterialTheme.typography.titleSmall, color = chipFg, fontWeight = if (selected || isGoal) FontWeight.Bold else FontWeight.Medium)
                                    }
                                }
                            }
                        }

                        // Conditional drift hint: silent when on target!
                        AnimatedVisibility(
                            visible = driftInfo.drift != RirDrift.OnTarget,
                            enter = expandVertically(motion.fastSpatial()) + fadeIn(motion.effects()),
                            exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects()),
                        ) {
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = driftBg,
                                modifier = Modifier.fillMaxWidth().testTag("active_rir_drift_banner"),
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    Icon(driftIcon, contentDescription = null, tint = driftFg, modifier = Modifier.size(14.dp))
                                    Text(driftInfo.label, style = MaterialTheme.typography.labelSmall, color = driftFg, fontWeight = FontWeight.Medium)
                                }
                            }
                        }
                    }
                }
            }

            // Clean quick-fill row (no detached RP button!)
            if (set.type != SetType.TimedHold) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (set.lastReps > 0) QuickFillPill("Last ${set.lastReps} × ${set.lastWeightLbs}") { haptics.tick(); onSetExactLoadReps(set.lastWeightLbs, set.lastReps) }
                    if (set.weightLbs >= 20) {
                        QuickFillPill("-10% · $backoff10") { haptics.tick(); onSetExactLoadReps(backoff10, set.reps) }
                    }
                }
            }
        }
    }
}

@Composable
internal fun StickyRestTimerPill(
    clocks: State<WorkoutClocks>,
    nextTargetLabel: String,
    expanded: Boolean,
    isRunning: Boolean,
    onToggleExpand: () -> Unit,
    onAdjustRest: (Int) -> Unit,
    onSkipRest: () -> Unit,
    onPauseRest: () -> Unit,
    modifier: Modifier = Modifier,
    totalRestSeconds: Int = 165,
    onSetRestPreset: (Int) -> Unit = {},
    supersetTransitionNote: String? = null,
) {
    val motion = LocalPursuitMotion.current
    val haptics = rememberPursuitHaptics()
    val containerColor by animateColorAsState(
        targetValue = if (isRunning) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant,
        animationSpec = motion.effects(),
        label = "restPillBg",
    )
    val contentColor = if (isRunning) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurfaceVariant
    val restSecondsRemaining = clocks.value.restSeconds
    val safeTotal = maxOf(totalRestSeconds, restSecondsRemaining, 1)
    val arcActiveColor = if (isRunning) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
    val headerText = when {
        isRunning && supersetTransitionNote != null -> "SUPERSET · ${supersetTransitionNote.uppercase()}"
        isRunning -> "RESTING"
        restSecondsRemaining == 0 -> "REST OVER"
        else -> "REST PAUSED"
    }

    Surface(
        onClick = { haptics.tick(); onToggleExpand() },
        shape = if (expanded) RoundedCornerShape(24.dp) else RoundedCornerShape(50),
        color = containerColor,
        shadowElevation = 6.dp,
        border = BorderStroke(1.dp, arcActiveColor.copy(alpha = 0.45f)),
        modifier = modifier.fillMaxWidth().testTag("sticky_rest_timer_pill"),
    ) {
        val restFraction by animateFloatAsState(
            targetValue = (restSecondsRemaining.toFloat() / safeTotal.toFloat()).coerceIn(0f, 1f),
            animationSpec = motion.effects(),
            label = "restBarFraction",
        )
        Column(
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.weight(1f),
                ) {
                    Text(
                        text = formatRestDuration(restSecondsRemaining),
                        style = MonoStatLarge.copy(fontSize = 28.sp, lineHeight = 32.sp),
                        fontWeight = FontWeight.Bold,
                        color = if (isRunning) MaterialTheme.colorScheme.primary else contentColor,
                        modifier = Modifier.testTag("sticky_rest_countdown_text"),
                    )
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                        Text(
                            text = headerText,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = contentColor.copy(alpha = 0.88f),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            text = nextTargetLabel,
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.Medium,
                            color = contentColor,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                Icon(
                    if (expanded) Icons.Filled.ExpandMore else Icons.Filled.ExpandLess,
                    contentDescription = "Expand rest timer",
                    tint = contentColor,
                    modifier = Modifier.size(20.dp),
                )
            }
            LinearProgressIndicator(
                progress = { restFraction },
                color = arcActiveColor,
                trackColor = MaterialTheme.colorScheme.surface.copy(alpha = 0.45f),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(10.dp)
                    .clip(RoundedCornerShape(50))
                    .testTag("sticky_rest_progress_bar"),
            )
            AnimatedVisibility(visible = expanded, enter = expandVertically(motion.fastSpatial()) + fadeIn(motion.effects()), exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects())) {
                Column(
                    modifier = Modifier.fillMaxWidth().padding(top = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(3.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        val presets = listOf(60 to "60s", 90 to "90s", 120 to "2:00", 180 to "3:00", 240 to "4:00")
                        presets.forEachIndexed { idx, (sec, label) ->
                            val isSelected = totalRestSeconds == sec && isRunning
                            val pillShape = when (idx) {
                                0 -> RoundedCornerShape(topStart = 20.dp, bottomStart = 20.dp, topEnd = 6.dp, bottomEnd = 6.dp)
                                presets.lastIndex -> RoundedCornerShape(topStart = 6.dp, bottomStart = 6.dp, topEnd = 20.dp, bottomEnd = 20.dp)
                                else -> RoundedCornerShape(6.dp)
                            }
                            Surface(
                                onClick = { haptics.tick(); onSetRestPreset(sec) },
                                shape = pillShape,
                                color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface.copy(alpha = 0.72f),
                                modifier = Modifier
                                    .weight(1f)
                                    .minimumInteractiveComponentSize()
                                    .height(48.dp)
                                    .testTag("rest_preset_$sec").chosen(isSelected),
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Text(
                                        text = label,
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                                        color = if (isSelected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
                                        maxLines = 1,
                                    )
                                }
                            }
                        }
                    }
                    Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                        Surface(
                            onClick = { haptics.tick(); onAdjustRest(-15) },
                            shape = RoundedCornerShape(topStart = 24.dp, bottomStart = 24.dp, topEnd = 8.dp, bottomEnd = 8.dp),
                            color = MaterialTheme.colorScheme.surface.copy(alpha = 0.85f),
                            modifier = Modifier.weight(1f).height(48.dp).testTag("rest_minus_15"),
                        ) {
                            Box(contentAlignment = Alignment.Center) { Text("−15s", style = MaterialTheme.typography.labelLarge) }
                        }
                        Surface(
                            onClick = { haptics.tick(); onAdjustRest(15) },
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surface.copy(alpha = 0.85f),
                            modifier = Modifier.weight(1f).height(48.dp).testTag("rest_plus_15"),
                        ) {
                            Box(contentAlignment = Alignment.Center) { Text("+15s", style = MaterialTheme.typography.labelLarge) }
                        }
                        if (restSecondsRemaining > 0) Surface(
                            onClick = { haptics.tick(); onPauseRest() },
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surface.copy(alpha = 0.85f),
                            modifier = Modifier.weight(1.1f).height(48.dp).testTag("rest_pause_button"),
                        ) {
                            Box(contentAlignment = Alignment.Center) { Text(if (isRunning) "Pause" else "Start", style = MaterialTheme.typography.labelLarge) }
                        }
                        Button(
                            onClick = { haptics.tick(); onSkipRest() },
                            shape = RoundedCornerShape(topStart = 8.dp, bottomStart = 8.dp, topEnd = 24.dp, bottomEnd = 24.dp),
                            modifier = Modifier.weight(1.1f).height(48.dp).testTag("rest_skip_button"),
                        ) {
                            Icon(Icons.Filled.Close, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Skip", style = MaterialTheme.typography.labelLarge)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun StepperBox(
    label: String,
    value: String,
    onMinus: () -> Unit,
    onPlus: () -> Unit,
    testTagPrefix: String,
    modifier: Modifier = Modifier,
) {
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.68f), modifier = Modifier.fillMaxWidth()) {
            Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                Surface(onClick = onMinus, shape = CircleShape, color = MaterialTheme.colorScheme.surface, modifier = Modifier.minimumInteractiveComponentSize().size(44.dp).testTag("${testTagPrefix}_minus")) {
                    Box(contentAlignment = Alignment.Center) { Icon(Icons.Filled.Remove, contentDescription = "Decrease $label", modifier = Modifier.size(18.dp)) }
                }
                AnimatedStatText(value, style = MonoStatLarge, color = MaterialTheme.colorScheme.onSurface)
                Surface(onClick = onPlus, shape = CircleShape, color = MaterialTheme.colorScheme.surface, modifier = Modifier.minimumInteractiveComponentSize().size(44.dp).testTag("${testTagPrefix}_plus")) {
                    Box(contentAlignment = Alignment.Center) { Icon(Icons.Filled.Add, contentDescription = "Increase $label", modifier = Modifier.size(18.dp)) }
                }
            }
        }
    }
}

@Composable
private fun QuickFillPill(text: String, onClick: () -> Unit) {
    SlimActionChip(
        selected = false,
        onClick = onClick,
        containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
    ) {
        Text(text, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurface, maxLines = 1)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun CompactSetRow(
    set: ExerciseSet,
    /** Blank while the set waits for the weight the lifter used. */
    weightText: String,
    showLast: Boolean,
    onClickRow: () -> Unit,
    onToggleLog: () -> Unit,
    onOpenSetType: () -> Unit = {},
) {
    val extended = LocalPursuitColors.current
    val motion = LocalPursuitMotion.current
    val haptics = rememberPursuitHaptics()
    val scale = LocalEffortScale.current
    val drift = set.driftInfo(scale)

    val bg by animateColorAsState(
        targetValue = if (set.isLogged) {
            MaterialTheme.colorScheme.surfaceContainerLow.copy(alpha = 0.60f)
        } else {
            MaterialTheme.colorScheme.surfaceContainerLow
        },
        animationSpec = motion.effects(),
        label = "compactSetBg",
    )

    // Color restraint: RIR badge stays calm neutral unless actually off-target
    val rirBadgeBg = when {
        !set.isLogged -> MaterialTheme.colorScheme.surface.copy(alpha = 0.88f)
        drift.drift == RirDrift.OnTarget -> MaterialTheme.colorScheme.surfaceContainerHighest.copy(alpha = 0.72f)
        drift.drift == RirDrift.Easier -> extended.amberContainer
        else -> extended.dangerContainer
    }
    val rirBadgeFg = when {
        !set.isLogged -> MaterialTheme.colorScheme.onSurface
        drift.drift == RirDrift.OnTarget -> MaterialTheme.colorScheme.onSurfaceVariant
        drift.drift == RirDrift.Easier -> extended.onAmberContainer
        else -> extended.onDangerContainer
    }

    val dismissState = rememberSwipeToDismissBoxState(
        confirmValueChange = { value ->
            when (value) {
                SwipeToDismissBoxValue.StartToEnd -> {
                    if (!set.isLogged) haptics.confirm() else haptics.tick()
                    onToggleLog()
                    false
                }
                SwipeToDismissBoxValue.EndToStart -> {
                    haptics.tick()
                    onOpenSetType()
                    false
                }
                SwipeToDismissBoxValue.Settled -> false
            }
        },
    )

    SwipeToDismissBox(
        state = dismissState,
        modifier = Modifier
            .fillMaxWidth()
            .clip(MaterialTheme.shapes.large),
        backgroundContent = {
            val direction = dismissState.dismissDirection
            val bgColor = when (direction) {
                SwipeToDismissBoxValue.StartToEnd -> if (set.isLogged) MaterialTheme.colorScheme.surfaceContainerHighest else MaterialTheme.colorScheme.primaryContainer
                SwipeToDismissBoxValue.EndToStart -> extended.amberContainer
                SwipeToDismissBoxValue.Settled -> Color.Transparent
            }
            val fgColor = when (direction) {
                SwipeToDismissBoxValue.StartToEnd -> if (set.isLogged) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onPrimaryContainer
                SwipeToDismissBoxValue.EndToStart -> extended.onAmberContainer
                SwipeToDismissBoxValue.Settled -> Color.Transparent
            }
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(bgColor)
                    .padding(horizontal = 20.dp),
            ) {
                if (direction == SwipeToDismissBoxValue.StartToEnd) {
                    Row(
                        modifier = Modifier.align(Alignment.CenterStart),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(Icons.Filled.Check, contentDescription = null, tint = fgColor, modifier = Modifier.size(18.dp))
                        Text(if (set.isLogged) "Unlog set" else "Quick log", style = MaterialTheme.typography.labelLarge, color = fgColor)
                    }
                } else if (direction == SwipeToDismissBoxValue.EndToStart) {
                    Row(
                        modifier = Modifier.align(Alignment.CenterEnd),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text("Set type", style = MaterialTheme.typography.labelLarge, color = fgColor)
                        Icon(Icons.Filled.Tune, contentDescription = null, tint = fgColor, modifier = Modifier.size(18.dp))
                    }
                }
            }
        },
    ) {
        Surface(
            onClick = onClickRow,
            shape = MaterialTheme.shapes.large,
            color = bg,
            modifier = Modifier.fillMaxWidth().testTag("compact_set_row_${set.id}"),
        ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = SetTableMetrics.rowHorizontalPadding, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = if (set.type.code == "W") "${set.number}" else set.type.code,
                style = MaterialTheme.typography.titleSmall,
                color = if (set.isLogged) MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.72f) else MaterialTheme.colorScheme.onSurface,
                modifier = Modifier.width(SetTableMetrics.setCodeWidth),
            )
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = if (showLast) if (set.lastReps == 0) "First time" else "${set.lastReps} @ ${set.lastWeightLbs}" else scale.text(set.targetLabel),
                        style = MaterialTheme.typography.titleSmall,
                        color = if (set.isLogged) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false),
                    )
                }
                val prTagText = if (set.prTypes.isNotEmpty()) {
                    set.prTypes.joinToString(" · ") { it.shortBadge }
                } else null
                val typeTagText = when (set.type) {
                    SetType.WarmUp -> "Warm-up"
                    SetType.ToFailure -> "${scale.named(0)} · All-out"
                    SetType.RestPause -> if (set.restPauseClusters.isNotEmpty()) "RP +${set.restPauseClusters.joinToString("+")}" else "Rest-pause"
                    SetType.MyoReps -> if (set.restPauseClusters.isNotEmpty()) "Myo +${set.restPauseClusters.joinToString("+")}" else "Myo-reps"
                    SetType.DropSet -> if (set.dropStages.isNotEmpty()) "${set.dropStages.size} drops" else "Drop set"
                    SetType.LengthenedPartials -> "4–6 partials · 0s"
                    SetType.TimedHold -> "${set.targetHoldSeconds}s hold"
                    SetType.Tempo -> "Tempo ${set.tempoCode}"
                    SetType.Working -> null
                }
                val subText = when {
                    prTagText != null && typeTagText != null -> "★ $prTagText · $typeTagText"
                    prTagText != null -> "★ $prTagText"
                    typeTagText != null -> typeTagText
                    set.note != null -> if (set.isPr) "★ ${set.note}" else set.note
                    else -> "Goal ${scale.named(set.targetRirLow, set.targetRirHigh)}"
                }
                Text(
                    text = subText,
                    style = MaterialTheme.typography.bodySmall,
                    color = when {
                        set.isPr || prTagText != null -> extended.amberText
                        set.type in listOf(SetType.RestPause, SetType.MyoReps, SetType.DropSet) -> extended.amplifierAccent
                        set.type == SetType.ToFailure -> extended.dangerAccent
                        set.isLogged -> MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.72f)
                        else -> MaterialTheme.colorScheme.onSurfaceVariant
                    },
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            SmallSetBadge(weightText, Modifier.width(SetTableMetrics.weightWidth))
            Spacer(modifier = Modifier.width(SetTableMetrics.colGap))
            SmallSetBadge(
                text = if (set.type == SetType.TimedHold) "${set.actualHoldSeconds}s" else "${set.reps}",
                modifier = Modifier.width(SetTableMetrics.repsWidth),
            )
            Spacer(modifier = Modifier.width(SetTableMetrics.colGap))
            // Actual/Goal RIR badge (hidden/neutralized for Warm-up and Timed Hold)
            val rirDisplay = when (set.type) {
                SetType.WarmUp -> "Wu"
                SetType.TimedHold -> "T"
                SetType.ToFailure -> scale.value(0)
                else -> if (!set.isLogged) "g${scale.value(set.targetRir)}" else if (set.shownRir == null) "–/${scale.value(set.targetRir)}" else drift.shortBadge
            }
            Surface(
                modifier = Modifier.width(SetTableMetrics.rirWidth),
                shape = RoundedCornerShape(8.dp),
                color = if (set.type == SetType.WarmUp || set.type == SetType.TimedHold) MaterialTheme.colorScheme.surface.copy(alpha = 0.6f) else rirBadgeBg,
            ) {
                Box(modifier = Modifier.padding(vertical = 6.dp), contentAlignment = Alignment.Center) {
                    Text(
                        text = rirDisplay,
                        style = MonoStatSmall,
                        color = if (set.type == SetType.WarmUp || set.type == SetType.TimedHold) MaterialTheme.colorScheme.onSurfaceVariant else rirBadgeFg,
                        fontWeight = if (set.isLogged) FontWeight.Bold else FontWeight.Normal,
                    )
                }
            }
            Spacer(modifier = Modifier.width(SetTableMetrics.checkGap))

            Box(
                modifier = Modifier
                    .width(SetTableMetrics.checkSlotWidth)
                    .height(48.dp)
                    .minimumInteractiveComponentSize()
                    .testTag("compact_set_check_${set.id}"),
                contentAlignment = Alignment.Center,
            ) {
                Surface(
                    onClick = onToggleLog,
                    shape = RoundedCornerShape(10.dp),
                    color = if (set.isLogged) MaterialTheme.colorScheme.primary.copy(alpha = 0.16f) else MaterialTheme.colorScheme.surfaceContainerHigh,
                    border = if (set.isLogged) BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.4f)) else null,
                    modifier = Modifier.size(SetTableMetrics.checkVisualSize),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            Icons.Filled.Check,
                            contentDescription = if (set.isLogged) "Logged" else "Log set",
                            tint = if (set.isLogged) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(16.dp),
                        )
                    }
                }
            }
        }
        }
    }
}

@Composable
private fun SmallSetBadge(text: String, modifier: Modifier) {
    Surface(modifier = modifier, shape = RoundedCornerShape(8.dp), color = MaterialTheme.colorScheme.surface.copy(alpha = 0.88f)) {
        Box(modifier = Modifier.padding(vertical = 6.dp), contentAlignment = Alignment.Center) {
            Text(text, style = MonoStatSmall, color = MaterialTheme.colorScheme.onSurface)
        }
    }
}

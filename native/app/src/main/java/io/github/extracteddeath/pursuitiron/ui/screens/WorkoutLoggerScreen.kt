// Pursuit Iron — ui/screens/WorkoutLoggerScreen.kt
//
// Workout logger, the most curated screen in the app: exercise pager, set list,
// warm-ups, setup and cue chips, set type and exercise sheets, rest and finish.

package io.github.extracteddeath.pursuitiron.ui.screens

import io.github.extracteddeath.pursuitiron.model.formatLoadDisplay
import androidx.compose.animation.AnimatedContentScope
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionScope
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Healing
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.TrendingUp
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import android.app.Activity
import android.view.WindowManager
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.AmplifierStatus
import io.github.extracteddeath.pursuitiron.model.ExerciseSet
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.FloatingActionButtonDefaults
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Bolt
import io.github.extracteddeath.pursuitiron.model.CoachGuardrails
import io.github.extracteddeath.pursuitiron.model.PercentageSchemeConfig
import io.github.extracteddeath.pursuitiron.model.ProgressionEngine
import io.github.extracteddeath.pursuitiron.model.ProgressionMethod
import io.github.extracteddeath.pursuitiron.model.RewriteEngineRules
import io.github.extracteddeath.pursuitiron.model.SmartAlertAction
import io.github.extracteddeath.pursuitiron.model.StrengthSchemes
import io.github.extracteddeath.pursuitiron.ui.components.AnimatedStatText
import io.github.extracteddeath.pursuitiron.ui.components.PrCelebrationBurstOverlay
import io.github.extracteddeath.pursuitiron.ui.components.WavyExpressiveProgressBar
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitMotion
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatLarge
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatMedium
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatSmall
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState

@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
fun WorkoutLoggerScreen(
    uiState: PursuitUiState,
    liveRecord: suspend (WorkoutExercise, ExerciseSet) -> String?,
    onCollapse: () -> Unit,
    onSelectExercise: (Int) -> Unit,
    onStepExercise: (Int) -> Unit,
    onOpenExerciseSheet: (String, Int) -> Unit,
    onToggleTargetOrLast: (Boolean) -> Unit,
    onToggleWarmups: () -> Unit,
    onToggleSetupChip: () -> Unit,
    onToggleCueChip: () -> Unit,
    onSelectSet: (Int) -> Unit,
    onToggleLogSet: (String) -> Unit,
    onAdjustWeight: (String, Int) -> Unit,
    onAdjustReps: (String, Int) -> Unit,
    onSetRir: (String, Int) -> Unit,
    onSetExactLoadReps: (String, Int, Int) -> Unit,
    onApplySuggestion: (String) -> Unit,
    onDismissSuggestion: (String) -> Unit,
    onStartAmplifier: () -> Unit,
    onDismissAmplifier: () -> Unit,
    onAdjustAmplifierReps: (Int) -> Unit,
    onLogAmplifierStage: () -> Unit,
    onToggleAmplifierStages: () -> Unit,
    onAddSet: () -> Unit,
    onOpenLevelSheet: () -> Unit,
    onOpenPinnedSetup: () -> Unit,
    onOpenSetTypeSheet: (String) -> Unit,
    onOpenLineup: () -> Unit,
    onOpenHurt: () -> Unit,
    onToggleRestPillExpanded: () -> Unit,
    onAdjustRest: (Int) -> Unit,
    onSkipRest: () -> Unit,
    onOpenFinishEarly: () -> Unit,
    onOpenSwapExercise: (WorkoutExercise) -> Unit = {},
    onOpenAddExercise: () -> Unit = {},
    onDismissPrCelebration: () -> Unit = {},
    onSetRestPreset: (Int) -> Unit = {},
    onToggleSparkline: () -> Unit = {},
    onJumpToSupersetPartner: () -> Unit = {},
    onApplySmartAlertAction: (SmartAlertAction) -> Unit = {},
    onDismissSmartAlert: (String) -> Unit = {},
    onToggleTargetWhy: () -> Unit = {},
    onOpenProgressionRules: () -> Unit = {},
    onCloseProgressionRules: () -> Unit = {},
    onSelectProgressionMethod: (ProgressionMethod) -> Unit = {},
    engineProgression: io.github.extracteddeath.pursuitiron.viewmodel.PursuitViewModel.EngineProgression? = null,
    onChangeEngineProgression: (iron.shared.ProgressionChange) -> Unit = {},
    onOpenCalculatorsForSet: (String) -> Unit = {},
    onCloseCalculators: () -> Unit = {},
    onApplyCalculatorWeight: (String, Int) -> Unit = { _, _ -> },
    onApplyAverageLoad: () -> Unit = {},
    onSetClusterDuration: (String, Int) -> Unit = { _, _ -> },
    onAddClusterReps: (String, Int) -> Unit = { _, _ -> },
    onUndoLastCluster: (String) -> Unit = {},
    onAddDropStage: (String) -> Unit = {},
    onRemoveDropStage: (String, String) -> Unit = { _, _ -> },
    onAdjustDropWeight: (String, String, Int) -> Unit = { _, _, _ -> },
    onAdjustDropReps: (String, String, Int) -> Unit = { _, _, _ -> },
    onToggleDropLogged: (String, String) -> Unit = { _, _ -> },
    onAdjustHoldTarget: (String, Int) -> Unit = { _, _ -> },
    onRecordHoldActual: (String, Int) -> Unit = { _, _ -> },
    onSelectTempo: (String, String) -> Unit = { _, _ -> },
    onToggleTimerPaused: () -> Unit = {},
    onOpenResetTimerDialog: (Boolean) -> Unit = {},
    onConfirmResetTimer: () -> Unit = {},
    onApplyLiveAdjustment: (RewriteEngineRules.LiveAdjustmentAdvice) -> Unit = {},
    onApplyAdaptiveRest: (Int) -> Unit = {},
    advice: io.github.extracteddeath.pursuitiron.engine.LoggerAdvice? = null,
    onUseAdvice: (nextSet: Boolean) -> Unit = {},
    onKeepAsPlanned: (nextSet: Boolean) -> Unit = {},
    onApplyPercentageScheme: (PercentageSchemeConfig) -> Unit = {},
    onClearPercentageScheme: () -> Unit = {},
    onApplySchemeReview: (StrengthSchemes.SchemeReview) -> Unit = {},
    onApplyInjuryLightenLoad: (Int) -> Unit = {},
    onApplyReadinessRirBuffer: (Int) -> Unit = {},
    modifier: Modifier = Modifier,
    sharedTransitionScope: SharedTransitionScope? = null,
    animatedContentScope: AnimatedContentScope? = null,
) {
    if (uiState.workoutExercises.isEmpty()) {
        Column(
            modifier = modifier.fillMaxSize().padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterVertically),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(uiState.workoutTitle, style = MaterialTheme.typography.headlineMedium)
            Text("Add your first exercise to start logging.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            androidx.compose.material3.Button(onClick = onOpenAddExercise, modifier = Modifier.testTag("workout_empty_add")) { Text("Add exercise") }
            androidx.compose.material3.TextButton(onClick = onCollapse) { Text("Back") }
        }
        return
    }
    val activeExercise = uiState.activeExercise
    val liveMetrics = uiState.liveSessionMetrics
    val engineEval = uiState.activeEngineEvaluation
    val progress = if (uiState.totalSetsCount == 0) 0f else uiState.loggedSetsCount.toFloat() / uiState.totalSetsCount.toFloat()
    val mins = uiState.workoutClockSeconds / 60
    val secs = uiState.workoutClockSeconds % 60
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val view = LocalView.current

    // Native Android keep-screen-on binding while live workout logger is visible
    DisposableEffect(uiState.keepScreenOn, view) {
        val window = (view.context as? Activity)?.window
        if (uiState.keepScreenOn && window != null) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
        onDispose {
            if (uiState.keepScreenOn && window != null) {
                window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }
    }

    // Fire crisp confirmation haptic when rest timer finishes (respecting restAlertHaptics)
    var previousRestSeconds by remember { mutableIntStateOf(uiState.restSecondsRemaining) }
    LaunchedEffect(uiState.restSecondsRemaining, uiState.restPillVisible) {
        if (uiState.restPillVisible &&
            previousRestSeconds > 0 &&
            uiState.restSecondsRemaining == 0 &&
            uiState.trainingPrefs.restAlertHaptics
        ) {
            haptics.confirm()
        }
        previousRestSeconds = uiState.restSecondsRemaining
    }
    val sharedHeroTitleModifier = if (sharedTransitionScope != null && animatedContentScope != null) {
        with(sharedTransitionScope) {
            Modifier.sharedBounds(
                sharedContentState = rememberSharedContentState(key = "workout_title_hero"),
                animatedVisibilityScope = animatedContentScope,
            )
        }
    } else Modifier

    BoxWithConstraints(modifier = modifier.fillMaxSize()) {
        val isTablet = maxWidth >= 680.dp

        if (isTablet) {
            Row(modifier = Modifier.fillMaxSize()) {
                Surface(
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.width(248.dp).fillMaxHeight(),
                ) {
                    Column(
                        modifier = Modifier.fillMaxHeight().padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = "${uiState.workoutTitle} · ${uiState.activeExerciseIndex + 1}/${uiState.workoutExercises.size}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                SessionTimerPill(
                                    mins = mins,
                                    secs = secs,
                                    isPaused = uiState.isWorkoutPaused,
                                    large = true,
                                    onTogglePause = { haptics.tick(); onToggleTimerPaused() },
                                    onLongPressReset = { haptics.confirm(); onOpenResetTimerDialog(true) },
                                )
                            }
                            IconButton(onClick = onCollapse, modifier = Modifier.testTag("workout_collapse_button")) {
                                Icon(Icons.Filled.KeyboardArrowDown, contentDescription = stringResource(R.string.cd_collapse))
                            }
                        }

                        WavyExpressiveProgressBar(progress = progress, height = 8.dp)
                        LivePrPaceVolumeStrip(metrics = liveMetrics)

                        LazyColumn(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            itemsIndexed(uiState.workoutExercises) { idx, ex ->
                                val selected = idx == uiState.activeExerciseIndex
                                val logged = ex.sets.count { it.isLogged }
                                val allDone = ex.sets.isNotEmpty() && logged == ex.sets.size
                                val bg = when {
                                    selected -> MaterialTheme.colorScheme.primary
                                    allDone -> MaterialTheme.colorScheme.surfaceContainerHigh
                                    else -> Color.Transparent
                                }
                                val fg = when {
                                    selected -> MaterialTheme.colorScheme.onPrimary
                                    allDone -> MaterialTheme.colorScheme.onSurfaceVariant
                                    else -> MaterialTheme.colorScheme.onSurface
                                }
                                Surface(
                                    onClick = { onSelectExercise(idx) },
                                    shape = RoundedCornerShape(14.dp),
                                    color = bg,
                                    modifier = Modifier.fillMaxWidth().testTag("workout_sidebar_${ex.id}"),
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        Surface(
                                            shape = RoundedCornerShape(6.dp),
                                            color = if (selected) MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.2f)
                                            else MaterialTheme.colorScheme.surfaceVariant,
                                        ) {
                                            Text(
                                                text = ex.supersetBadge ?: "${idx + 1}",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = if (selected) MaterialTheme.colorScheme.onPrimary
                                                else MaterialTheme.colorScheme.onSurfaceVariant,
                                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                            )
                                        }
                                        Text(
                                            text = ex.name,
                                            style = MaterialTheme.typography.titleSmall,
                                            color = fg,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.weight(1f),
                                        )
                                        Text("$logged/${ex.sets.size}", style = MaterialTheme.typography.labelSmall, color = fg.copy(alpha = 0.85f))
                                    }
                                }
                            }
                        }

                        OutlinedButton(
                            onClick = onOpenLineup,
                            shape = RoundedCornerShape(50),
                            modifier = Modifier.fillMaxWidth().height(48.dp).testTag("workout_lineup_button"),
                        ) { Text("Reorder or add", style = MaterialTheme.typography.labelMedium) }

                        Surface(
                            onClick = onOpenFinishEarly,
                            shape = RoundedCornerShape(50),
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            modifier = Modifier.fillMaxWidth().height(48.dp).testTag("workout_finish_early_button"),
                        ) { Box(contentAlignment = Alignment.Center) { Text("Finish early", style = MaterialTheme.typography.labelLarge) } }
                    }
                }

                Scaffold(
                    containerColor = MaterialTheme.colorScheme.background,
                    bottomBar = {
                        WorkoutBottomBar(
                            uiState = uiState,
                            onPrev = { onStepExercise(-1) },
                            onNext = { onStepExercise(1) },
                            onSwap = { onOpenSwapExercise(activeExercise) },
                            onPin = onOpenPinnedSetup,
                            onLineup = onOpenLineup,
                            onHurt = onOpenHurt,
                            onFinish = onOpenFinishEarly,
                        )
                    },
                    modifier = Modifier.weight(1f),
                ) { innerPadding ->
                    Box(modifier = Modifier.fillMaxSize().padding(innerPadding), contentAlignment = Alignment.TopCenter) {
                        WorkoutLoggerBody(
                            uiState = uiState,
                            liveRecord = liveRecord,
                            activeExercise = activeExercise,
                            onOpenExerciseSheet = onOpenExerciseSheet,
                            onToggleTargetOrLast = onToggleTargetOrLast,
                            onToggleWarmups = onToggleWarmups,
                            onToggleSparkline = onToggleSparkline,
                            onJumpToSupersetPartner = onJumpToSupersetPartner,
                            onApplySmartAlertAction = onApplySmartAlertAction,
                            onDismissSmartAlert = onDismissSmartAlert,
                            onSelectSet = onSelectSet,
                            onToggleLogSet = onToggleLogSet,
                            onAdjustWeight = onAdjustWeight,
                            onAdjustReps = onAdjustReps,
                            onSetRir = onSetRir,
                            onSetExactLoadReps = onSetExactLoadReps,
                            onApplySuggestion = onApplySuggestion,
                            onDismissSuggestion = onDismissSuggestion,
                            onToggleTargetWhy = onToggleTargetWhy,
                            onOpenProgressionRules = onOpenProgressionRules,
                            onOpenCalculatorsForSet = onOpenCalculatorsForSet,
                            onApplyAverageLoad = onApplyAverageLoad,
                            onSetClusterDuration = onSetClusterDuration,
                            onAddClusterReps = onAddClusterReps,
                            onUndoLastCluster = onUndoLastCluster,
                            onAddDropStage = onAddDropStage,
                            onRemoveDropStage = onRemoveDropStage,
                            onAdjustDropWeight = onAdjustDropWeight,
                            onAdjustDropReps = onAdjustDropReps,
                            onToggleDropLogged = onToggleDropLogged,
                            onAdjustHoldTarget = onAdjustHoldTarget,
                            onRecordHoldActual = onRecordHoldActual,
                            onSelectTempo = onSelectTempo,
                            onStartAmplifier = onStartAmplifier,
                            onDismissAmplifier = onDismissAmplifier,
                            onAdjustAmplifierReps = onAdjustAmplifierReps,
                            onLogAmplifierStage = onLogAmplifierStage,
                            onToggleAmplifierStages = onToggleAmplifierStages,
                            onAddSet = onAddSet,
                            onOpenLevelSheet = onOpenLevelSheet,
                            onOpenPinnedSetup = onOpenPinnedSetup,
                            onToggleSetupChip = onToggleSetupChip,
                            onOpenSetTypeSheet = onOpenSetTypeSheet,
                            onApplyLiveAdjustment = onApplyLiveAdjustment,
                            onApplyAdaptiveRest = onApplyAdaptiveRest,
                            advice = advice,
                            onUseAdvice = onUseAdvice,
                            onKeepAsPlanned = onKeepAsPlanned,
                            onApplySchemeReview = onApplySchemeReview,
                            onApplyInjuryLightenLoad = onApplyInjuryLightenLoad,
                            onApplyReadinessRirBuffer = onApplyReadinessRirBuffer,
                            onOpenSwapExercise = onOpenSwapExercise,
                            modifier = Modifier.fillMaxSize().widthIn(max = 680.dp),
                        )
                        if (uiState.restPillVisible) {
                            StickyRestTimerPill(
                                restSecondsRemaining = uiState.restSecondsRemaining,
                                nextTargetLabel = activeExercise.sets.getOrNull(uiState.activeSetIndex)?.let { "${it.targetLabel} · Goal ${it.targetRirText}" } ?: "Next set",
                                expanded = uiState.restPillExpanded,
                                isRunning = uiState.isRestRunning,
                                onToggleExpand = onToggleRestPillExpanded,
                                onAdjustRest = onAdjustRest,
                                onSkipRest = onSkipRest,
                                totalRestSeconds = uiState.restTotalSeconds,
                                onSetRestPreset = onSetRestPreset,
                                supersetTransitionNote = uiState.supersetTransitionNote,
                                modifier = Modifier.align(Alignment.BottomCenter).padding(horizontal = 16.dp, vertical = 10.dp).widthIn(max = 640.dp),
                            )
                        }
                        PrCelebrationBurstOverlay(
                            visible = uiState.prCelebrationEvent != null,
                            liftName = uiState.prCelebrationEvent?.liftName.orEmpty(),
                            badgeText = uiState.prCelebrationEvent?.badgeText ?: "New PR",
                            valueLabel = uiState.prCelebrationEvent?.valueLabel.orEmpty(),
                            eventKey = uiState.prCelebrationEvent?.id,
                            onDismiss = onDismissPrCelebration,
                            modifier = Modifier.align(Alignment.TopCenter).padding(top = 12.dp),
                        )
                    }
                }
            }
        } else {
            Scaffold(
                containerColor = MaterialTheme.colorScheme.background,
                topBar = {
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        tonalElevation = 0.dp,
                    ) {
                        Column(modifier = Modifier.fillMaxWidth()) {
                            Column(
                                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    IconButton(onClick = onCollapse, modifier = Modifier.testTag("workout_collapse_button")) {
                                        Icon(Icons.Filled.KeyboardArrowDown, contentDescription = stringResource(R.string.cd_collapse))
                                    }
                                    Column(
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.spacedBy(2.dp),
                                        modifier = Modifier.weight(1f).padding(horizontal = 4.dp),
                                    ) {
                                        SessionTimerPill(
                                            mins = mins,
                                            secs = secs,
                                            isPaused = uiState.isWorkoutPaused,
                                            large = false,
                                            onTogglePause = { haptics.tick(); onToggleTimerPaused() },
                                            onLongPressReset = { haptics.confirm(); onOpenResetTimerDialog(true) },
                                        )
                                        Text(
                                            text = "${uiState.workoutTitle} · ${uiState.activeExerciseIndex + 1}/${uiState.workoutExercises.size}",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = sharedHeroTitleModifier,
                                        )
                                    }
                                    IconButton(onClick = onOpenLineup, modifier = Modifier.testTag("workout_lineup_button")) {
                                        Icon(Icons.Filled.Tune, contentDescription = stringResource(R.string.cd_lineup))
                                    }
                                }

                                WavyExpressiveProgressBar(progress = progress, height = 7.dp)
                                LivePrPaceVolumeStrip(metrics = liveMetrics, modifier = Modifier.padding(horizontal = 4.dp))

                                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(horizontal = 4.dp)) {
                                    itemsIndexed(uiState.workoutExercises) { idx, ex ->
                                        val selected = idx == uiState.activeExerciseIndex
                                        val logged = ex.sets.count { it.isLogged }
                                        val allDone = ex.sets.isNotEmpty() && logged == ex.sets.size
                                        val pillBg = when {
                                            selected -> MaterialTheme.colorScheme.primary
                                            allDone -> MaterialTheme.colorScheme.surfaceContainerHigh
                                            else -> MaterialTheme.colorScheme.surfaceContainerHighest
                                        }
                                        val pillFg = when {
                                            selected -> MaterialTheme.colorScheme.onPrimary
                                            allDone -> MaterialTheme.colorScheme.onSurfaceVariant
                                            else -> MaterialTheme.colorScheme.onSurfaceVariant
                                        }
                                        Surface(
                                            onClick = {
                                                if (!selected) haptics.tick()
                                                onSelectExercise(idx)
                                            },
                                            shape = RoundedCornerShape(50),
                                            color = pillBg,
                                            modifier = Modifier.minimumInteractiveComponentSize().testTag("workout_pill_${ex.id}"),
                                        ) {
                                            Text(
                                                text = "${if (allDone && !selected) "✓ " else ""}${ex.supersetBadge?.let { "$it · " } ?: ""}${ex.name} $logged/${ex.sets.size}",
                                                style = MaterialTheme.typography.labelMedium,
                                                color = pillFg,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                                modifier = Modifier.padding(horizontal = 13.dp, vertical = 8.dp),
                                            )
                                        }
                                    }
                                }
                            }
                            HorizontalDivider(
                                thickness = 1.dp,
                                color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f),
                            )
                        }
                    }
                },
                bottomBar = {
                    WorkoutBottomBar(
                        uiState = uiState,
                        onPrev = { onStepExercise(-1) },
                        onNext = { onStepExercise(1) },
                        onSwap = { onOpenSwapExercise(activeExercise) },
                        onPin = onOpenPinnedSetup,
                        onLineup = onOpenLineup,
                        onHurt = onOpenHurt,
                        onFinish = onOpenFinishEarly,
                    )
                },
            ) { innerPadding ->
                Box(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
                    WorkoutLoggerBody(
                        uiState = uiState,
                        liveRecord = liveRecord,
                        activeExercise = activeExercise,
                        onOpenExerciseSheet = onOpenExerciseSheet,
                        onToggleTargetOrLast = onToggleTargetOrLast,
                        onToggleWarmups = onToggleWarmups,
                        onToggleSparkline = onToggleSparkline,
                        onJumpToSupersetPartner = onJumpToSupersetPartner,
                        onApplySmartAlertAction = onApplySmartAlertAction,
                        onDismissSmartAlert = onDismissSmartAlert,
                        onSelectSet = onSelectSet,
                        onToggleLogSet = onToggleLogSet,
                        onAdjustWeight = onAdjustWeight,
                        onAdjustReps = onAdjustReps,
                        onSetRir = onSetRir,
                        onSetExactLoadReps = onSetExactLoadReps,
                        onApplySuggestion = onApplySuggestion,
                        onDismissSuggestion = onDismissSuggestion,
                        onToggleTargetWhy = onToggleTargetWhy,
                        onOpenProgressionRules = onOpenProgressionRules,
                        onOpenCalculatorsForSet = onOpenCalculatorsForSet,
                        onApplyAverageLoad = onApplyAverageLoad,
                        onSetClusterDuration = onSetClusterDuration,
                        onAddClusterReps = onAddClusterReps,
                        onUndoLastCluster = onUndoLastCluster,
                        onAddDropStage = onAddDropStage,
                        onRemoveDropStage = onRemoveDropStage,
                        onAdjustDropWeight = onAdjustDropWeight,
                        onAdjustDropReps = onAdjustDropReps,
                        onToggleDropLogged = onToggleDropLogged,
                        onAdjustHoldTarget = onAdjustHoldTarget,
                        onRecordHoldActual = onRecordHoldActual,
                        onSelectTempo = onSelectTempo,
                        onStartAmplifier = onStartAmplifier,
                        onDismissAmplifier = onDismissAmplifier,
                        onAdjustAmplifierReps = onAdjustAmplifierReps,
                        onLogAmplifierStage = onLogAmplifierStage,
                        onToggleAmplifierStages = onToggleAmplifierStages,
                        onAddSet = onAddSet,
                        onOpenLevelSheet = onOpenLevelSheet,
                        onOpenPinnedSetup = onOpenPinnedSetup,
                        onToggleSetupChip = onToggleSetupChip,
                        onOpenSetTypeSheet = onOpenSetTypeSheet,
                        onApplyLiveAdjustment = onApplyLiveAdjustment,
                        onApplyAdaptiveRest = onApplyAdaptiveRest,
                        advice = advice,
                        onUseAdvice = onUseAdvice,
                        onKeepAsPlanned = onKeepAsPlanned,
                        onApplySchemeReview = onApplySchemeReview,
                        onApplyInjuryLightenLoad = onApplyInjuryLightenLoad,
                        onApplyReadinessRirBuffer = onApplyReadinessRirBuffer,
                        onOpenSwapExercise = onOpenSwapExercise,
                        modifier = Modifier.fillMaxSize(),
                    )
                    if (uiState.restPillVisible) {
                        StickyRestTimerPill(
                            restSecondsRemaining = uiState.restSecondsRemaining,
                            nextTargetLabel = activeExercise.sets.getOrNull(uiState.activeSetIndex)?.let { "${it.targetLabel} · Goal ${it.targetRirText}" } ?: "Next set",
                            expanded = uiState.restPillExpanded,
                            isRunning = uiState.isRestRunning,
                            onToggleExpand = onToggleRestPillExpanded,
                            onAdjustRest = onAdjustRest,
                            onSkipRest = onSkipRest,
                            totalRestSeconds = uiState.restTotalSeconds,
                            onSetRestPreset = onSetRestPreset,
                            supersetTransitionNote = uiState.supersetTransitionNote,
                            modifier = Modifier.align(Alignment.BottomCenter).padding(horizontal = 14.dp, vertical = 10.dp),
                        )
                    }
                    PrCelebrationBurstOverlay(
                        visible = uiState.prCelebrationEvent != null,
                        liftName = uiState.prCelebrationEvent?.liftName.orEmpty(),
                        badgeText = uiState.prCelebrationEvent?.badgeText ?: "New PR",
                        valueLabel = uiState.prCelebrationEvent?.valueLabel.orEmpty(),
                        eventKey = uiState.prCelebrationEvent?.id,
                        onDismiss = onDismissPrCelebration,
                        modifier = Modifier.align(Alignment.TopCenter).padding(top = 12.dp),
                    )
                }
            }
        }

        // Quick Calculators Sheet (Plates w/ 6 bar presets + 1RM tab)
        val calcSetId = uiState.showCalculatorsSheetForSetId
        if (calcSetId != null) {
            val calcSet = activeExercise.sets.find { it.id == calcSetId }
            if (calcSet != null) {
                val resolvedBar = ProgressionEngine.resolveBarWeightLbs(activeExercise, uiState.activeGym.barWeights)
                WorkoutCalculatorsSheet(
                    initialWeightLbs = calcSet.weightLbs,
                    initialReps = calcSet.reps,
                    initialBarWeightLbs = resolvedBar,
                    barWeights = uiState.activeGym.barWeights,
                    platePairsOwned = uiState.activeGym.platePairsOwned,
                    onApplyWeight = { w -> onApplyCalculatorWeight(calcSet.id, w) },
                    onDismiss = onCloseCalculators,
                )
            }
        }

        // Interactive Progression Rules & Engine Switcher Sheet
        if (uiState.showProgressionRulesSheet && uiState.isEngineLift(activeExercise)) {
            EngineProgressionSheet(
                exercise = activeExercise,
                planId = uiState.engineWorkoutPlanId.orEmpty(),
                afterWorkout = uiState.hasActiveWorkout,
                waiting = uiState.pendingProgression,
                progression = engineProgression,
                onChange = onChangeEngineProgression,
                onDismiss = onCloseProgressionRules,
            )
        } else if (uiState.showProgressionRulesSheet) {
            ProgressionRulesSheet(
                exercise = activeExercise,
                bestE1rmLbs = uiState.recordFor(activeExercise)?.bestE1rmLbs ?: 0,
                gym = uiState.activeGym,
                activeMethod = engineEval.method,
                whyDetail = engineEval.whyDetail,
                onSelectMethod = onSelectProgressionMethod,
                onApplyScheme = onApplyPercentageScheme,
                onClearScheme = onClearPercentageScheme,
                onDismiss = onCloseProgressionRules,
            )
        }

        if (uiState.showResetTimerDialog) {
            AlertDialog(
                onDismissRequest = { onOpenResetTimerDialog(false) },
                containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                title = {
                    Text("Reset session timer?", style = MaterialTheme.typography.headlineSmall)
                },
                text = {
                    Text(
                        text = "This resets the elapsed workout clock back to 00:00. Your logged sets and PRs won't be changed.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                },
                confirmButton = {
                    TextButton(
                        onClick = { haptics.confirm(); onConfirmResetTimer() },
                        colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error),
                        modifier = Modifier.testTag("reset_timer_confirm_button"),
                    ) {
                        Text("Reset to 00:00", fontWeight = FontWeight.Bold)
                    }
                },
                dismissButton = {
                    TextButton(
                        onClick = { onOpenResetTimerDialog(false) },
                        modifier = Modifier.testTag("reset_timer_cancel_button"),
                    ) {
                        Text("Cancel")
                    }
                },
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun WorkoutLoggerBody(
    uiState: PursuitUiState,
    liveRecord: suspend (WorkoutExercise, ExerciseSet) -> String?,
    activeExercise: WorkoutExercise,
    onOpenExerciseSheet: (String, Int) -> Unit,
    onToggleTargetOrLast: (Boolean) -> Unit,
    onToggleWarmups: () -> Unit,
    onToggleSparkline: () -> Unit,
    onJumpToSupersetPartner: () -> Unit,
    onApplySmartAlertAction: (SmartAlertAction) -> Unit,
    onDismissSmartAlert: (String) -> Unit,
    onSelectSet: (Int) -> Unit,
    onToggleLogSet: (String) -> Unit,
    onAdjustWeight: (String, Int) -> Unit,
    onAdjustReps: (String, Int) -> Unit,
    onSetRir: (String, Int) -> Unit,
    onSetExactLoadReps: (String, Int, Int) -> Unit,
    onApplySuggestion: (String) -> Unit,
    onDismissSuggestion: (String) -> Unit,
    onToggleTargetWhy: () -> Unit,
    onOpenProgressionRules: () -> Unit,
    onOpenCalculatorsForSet: (String) -> Unit,
    onApplyAverageLoad: () -> Unit,
    onSetClusterDuration: (String, Int) -> Unit,
    onAddClusterReps: (String, Int) -> Unit,
    onUndoLastCluster: (String) -> Unit,
    onAddDropStage: (String) -> Unit,
    onRemoveDropStage: (String, String) -> Unit,
    onAdjustDropWeight: (String, String, Int) -> Unit,
    onAdjustDropReps: (String, String, Int) -> Unit,
    onToggleDropLogged: (String, String) -> Unit,
    onAdjustHoldTarget: (String, Int) -> Unit,
    onRecordHoldActual: (String, Int) -> Unit,
    onSelectTempo: (String, String) -> Unit,
    onStartAmplifier: () -> Unit,
    onDismissAmplifier: () -> Unit,
    onAdjustAmplifierReps: (Int) -> Unit,
    onLogAmplifierStage: () -> Unit,
    onToggleAmplifierStages: () -> Unit,
    onAddSet: () -> Unit,
    onOpenLevelSheet: () -> Unit,
    onOpenPinnedSetup: () -> Unit,
    onToggleSetupChip: () -> Unit,
    onOpenSetTypeSheet: (String) -> Unit,
    onApplyLiveAdjustment: (RewriteEngineRules.LiveAdjustmentAdvice) -> Unit = {},
    onApplyAdaptiveRest: (Int) -> Unit = {},
    advice: io.github.extracteddeath.pursuitiron.engine.LoggerAdvice? = null,
    onUseAdvice: (nextSet: Boolean) -> Unit = {},
    onKeepAsPlanned: (nextSet: Boolean) -> Unit = {},
    onApplySchemeReview: (StrengthSchemes.SchemeReview) -> Unit = {},
    onApplyInjuryLightenLoad: (Int) -> Unit = {},
    onApplyReadinessRirBuffer: (Int) -> Unit = {},
    onOpenSwapExercise: (WorkoutExercise) -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val motion = LocalPursuitMotion.current
    val haptics = rememberPursuitHaptics()
    val partner = uiState.activeSupersetPartner
    val sparkline = uiState.activeSparklineInfo
    val smartAlert = uiState.activeSmartAlert
    val engineEval = uiState.activeEngineEvaluation
    val bottomPadding = if (uiState.restPillVisible) 108.dp else 24.dp

    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = bottomPadding),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        // Unified Exercise Header (replaces 4 stacked header strips)
        item {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Surface(
                        onClick = { onOpenExerciseSheet(activeExercise.id, 0) },
                        color = Color.Transparent,
                        modifier = Modifier.weight(1f).testTag("workout_exercise_title_button"),
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                text = activeExercise.name,
                                style = MaterialTheme.typography.headlineLarge,
                                color = MaterialTheme.colorScheme.onBackground,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f, fill = false),
                            )
                            Surface(shape = CircleShape, color = MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.size(24.dp)) {
                                Box(contentAlignment = Alignment.Center) { Icon(Icons.Filled.ExpandMore, contentDescription = "Exercise info", modifier = Modifier.size(15.dp)) }
                            }
                        }
                    }
                    if (partner != null) {
                        Surface(
                            onClick = { haptics.tick(); onJumpToSupersetPartner() },
                            shape = RoundedCornerShape(50),
                            color = extended.amplifierContainer,
                            border = BorderStroke(1.dp, extended.amplifierAccent.copy(alpha = 0.45f)),
                            modifier = Modifier.minimumInteractiveComponentSize().testTag("workout_superset_partner_pill"),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Icon(Icons.Filled.SwapHoriz, contentDescription = null, tint = extended.onAmplifierContainer, modifier = Modifier.size(14.dp))
                                Text(
                                    text = "${partner.currentBadge} ↔ ${partner.partnerBadge}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = extended.onAmplifierContainer,
                                    fontWeight = FontWeight.Bold,
                                )
                            }
                        }
                    } else {
                        activeExercise.supersetBadge?.let { badge ->
                            Surface(shape = RoundedCornerShape(6.dp), color = extended.amplifierContainer) {
                                Text(
                                    text = badge,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = extended.onAmplifierContainer,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp),
                                )
                            }
                        }
                    }
                }

                // Row 2: Tappable Progression Engine badge + equipment label
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Surface(
                        onClick = { haptics.tick(); onOpenProgressionRules() },
                        shape = RoundedCornerShape(50),
                        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.72f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.35f)),
                        modifier = Modifier.minimumInteractiveComponentSize().testTag("workout_progression_badge"),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(3.dp),
                        ) {
                            Text(
                                text = engineEval.shortBadge,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onPrimaryContainer,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                            )
                            Icon(
                                Icons.Filled.ExpandMore,
                                contentDescription = "Switch progression engine",
                                tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                modifier = Modifier.size(13.dp),
                            )
                        }
                    }
                    Text(
                        text = activeExercise.equipment,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                }

                // Row 3: Slim evenly proportioned controls (34dp painted pills inside 48dp hit zones)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    SlimSegmentedToggle(
                        options = listOf("Target", "Last"),
                        selectedIndex = if (uiState.showLastInsteadOfTarget) 1 else 0,
                        onSelect = { idx -> onToggleTargetOrLast(idx == 1) },
                        testTagPrefix = "workout_target_last",
                    )
                    SlimActionChip(
                        selected = uiState.sparklineExpanded,
                        onClick = { haptics.tick(); onToggleSparkline() },
                        modifier = Modifier.testTag("workout_sparkline_toggle"),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                        ) {
                            Icon(
                                Icons.Filled.TrendingUp,
                                contentDescription = "Toggle e1RM sparkline",
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(14.dp),
                            )
                            Text(
                                text = if (sparkline.hasHistory) "${sparkline.currentE1rm} e1RM" else "Baseline",
                                style = MonoStatSmall,
                                color = if (uiState.sparklineExpanded) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface,
                                maxLines = 1,
                            )
                        }
                    }
                }

                // Expandable Pinned Setup, Note & Coaching Explanation (with inline Edit button)
                val setupChips = activeExercise.pinnedSetup.chips
                val setupNote = activeExercise.pinnedSetup.note.trim()
                val setupPeek = setupChips.joinToString(" · ") { "${it.first} ${it.second}" }
                val cuePeek = activeExercise.coachingCue.trim()
                val detailsExpanded = uiState.setupChipExpanded || uiState.cueChipExpanded

                Surface(
                    onClick = { haptics.tick(); onToggleSetupChip() },
                    shape = MaterialTheme.shapes.medium,
                    color = if (detailsExpanded) MaterialTheme.colorScheme.surfaceContainerLow else Color.Transparent,
                    border = if (detailsExpanded) BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.65f)) else null,
                    modifier = Modifier
                        .fillMaxWidth()
                        .minimumInteractiveComponentSize()
                        .testTag("workout_setup_cue_expandable"),
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(
                                horizontal = if (detailsExpanded) 12.dp else 0.dp,
                                vertical = if (detailsExpanded) 10.dp else 4.dp,
                            ),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(
                                Icons.Filled.PushPin,
                                contentDescription = null,
                                tint = if (setupPeek.isNotBlank() || setupNote.isNotBlank()) extended.amberAccent else MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(13.dp),
                            )
                            Text(
                                text = when {
                                    setupPeek.isNotBlank() && cuePeek.isNotBlank() -> "$setupPeek · $cuePeek"
                                    setupPeek.isNotBlank() -> setupPeek
                                    cuePeek.isNotBlank() -> cuePeek
                                    setupNote.isNotBlank() -> setupNote
                                    else -> "Add setup note & cues"
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = if (detailsExpanded) 4 else 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f),
                            )
                            Icon(
                                imageVector = if (detailsExpanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                                contentDescription = if (detailsExpanded) "Collapse setup and cues" else "Expand setup and cues",
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(16.dp),
                            )
                        }

                        AnimatedVisibility(
                            visible = detailsExpanded,
                            enter = expandVertically(motion.fastSpatial()) + fadeIn(motion.effects()),
                            exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects()),
                        ) {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                if (setupChips.isNotEmpty()) {
                                    FlowRow(
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        setupChips.forEach { (label, value) ->
                                            Surface(
                                                shape = RoundedCornerShape(8.dp),
                                                color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                            ) {
                                                Text(
                                                    text = "$label · $value",
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = MaterialTheme.colorScheme.onSurface,
                                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                                )
                                            }
                                        }
                                    }
                                }

                                if (setupNote.isNotBlank()) {
                                    Text(
                                        text = setupNote,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurface,
                                    )
                                }

                                if (cuePeek.isNotBlank()) {
                                    Text(
                                        text = cuePeek,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.End,
                                ) {
                                    SlimActionChip(
                                        selected = false,
                                        onClick = { haptics.tick(); onOpenPinnedSetup() },
                                        containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                        modifier = Modifier.testTag("workout_setup_edit_button"),
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                                        ) {
                                            Icon(
                                                Icons.Filled.Edit,
                                                contentDescription = "Edit setup and note",
                                                tint = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.size(13.dp),
                                            )
                                            Text(
                                                text = if (setupPeek.isNotBlank() || setupNote.isNotBlank()) "Edit setup & note" else "Add setup & note",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSurface,
                                                fontWeight = FontWeight.SemiBold,
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // Quiet single-line PR-in-reach indicator (only shown when an unlogged set beats a record)
                val prInReach = engineEval.prInReach
                if (prInReach != null) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("workout_pr_in_reach_line"),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                    ) {
                        Icon(
                            Icons.Filled.Bolt,
                            contentDescription = null,
                            tint = extended.amberAccent,
                            modifier = Modifier.size(13.dp),
                        )
                        Text(
                            text = "PR in reach · ${prInReach.summaryText}",
                            style = MaterialTheme.typography.labelSmall,
                            color = extended.amberAccent,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }

                // Collapsible inline e1RM sparkline
                AnimatedVisibility(
                    visible = uiState.sparklineExpanded,
                    enter = expandVertically(motion.defaultSpatial()) + fadeIn(motion.effects()),
                    exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects()),
                ) {
                    InlineSparklineCard(
                        sparkline = sparkline,
                        onOpenFullHistory = { onOpenExerciseSheet(activeExercise.id, 1) },
                        modifier = Modifier.padding(top = 2.dp),
                    )
                }
            }
        }

        // What to aim for, in the engine's words.
        uiState.activeTip?.let { tip ->
            item(key = "coach_tip_${activeExercise.id}") { CoachTipCard(tip) }
        }

        // Conditional Smart Auto-Progression / Fatigue Alert Banner
        if (smartAlert != null) {
            item(key = "smart_alert_${smartAlert.id}") {
                SmartCoachAlertBanner(
                    alert = smartAlert,
                    onAction = onApplySmartAlertAction,
                    onDismiss = { onDismissSmartAlert(smartAlert.id) },
                )
            }
        }

        // Pixel-aligned Column Labels + optional Warm-ups Toggle
        item {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = SetTableMetrics.rowHorizontalPadding),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "#",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.width(SetTableMetrics.setCodeWidth),
                    )
                    Text(
                        text = if (uiState.showLastInsteadOfTarget) "LAST" else "TARGET",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.weight(1f),
                    )
                    Box(modifier = Modifier.width(SetTableMetrics.weightWidth), contentAlignment = Alignment.Center) {
                        Text("LB", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Spacer(modifier = Modifier.width(SetTableMetrics.colGap))
                    Box(modifier = Modifier.width(SetTableMetrics.repsWidth), contentAlignment = Alignment.Center) {
                        Text("REPS", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Spacer(modifier = Modifier.width(SetTableMetrics.colGap))
                    Box(modifier = Modifier.width(SetTableMetrics.rirWidth), contentAlignment = Alignment.Center) {
                        Text("RIR/G", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Spacer(modifier = Modifier.width(SetTableMetrics.checkGap + SetTableMetrics.checkSlotWidth))
                }
                // Wave 3: Injury restriction guardrail (injury-adjustment.mjs, always opt-in)
                val injuryAdvice = engineEval.injuryRestriction
                if (injuryAdvice != null) {
                    val isSwap = injuryAdvice.impact == CoachGuardrails.InjuryImpact.SwapRecommended
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = if (isSwap) MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.7f) else extended.amberContainer.copy(alpha = 0.55f),
                        border = BorderStroke(
                            1.dp,
                            if (isSwap) MaterialTheme.colorScheme.error.copy(alpha = 0.45f) else extended.amberAccent.copy(alpha = 0.45f),
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("injury_guardrail_banner"),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f).padding(end = 8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = injuryAdvice.headline,
                                    style = MaterialTheme.typography.labelLarge,
                                    color = if (isSwap) MaterialTheme.colorScheme.onErrorContainer else extended.onAmberContainer,
                                    fontWeight = FontWeight.Bold,
                                )
                                Text(
                                    text = injuryAdvice.detail,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = (if (isSwap) MaterialTheme.colorScheme.onErrorContainer else extended.onAmberContainer).copy(alpha = 0.85f),
                                )
                            }
                            if (isSwap) {
                                SlimActionChip(
                                    selected = true,
                                    onClick = { haptics.confirm(); onOpenSwapExercise(activeExercise) },
                                    modifier = Modifier.testTag("injury_swap_button"),
                                ) {
                                    Text(
                                        text = "Swap lift",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                                        fontWeight = FontWeight.Bold,
                                    )
                                }
                            } else if (injuryAdvice.impact == CoachGuardrails.InjuryImpact.LightenLoad && injuryAdvice.proposedWeightLbs != null) {
                                SlimActionChip(
                                    selected = true,
                                    onClick = { haptics.confirm(); onApplyInjuryLightenLoad(injuryAdvice.proposedWeightLbs) },
                                    modifier = Modifier.testTag("injury_lighten_button"),
                                ) {
                                    Text(
                                        text = "${injuryAdvice.proposedWeightLbs} lb",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                                        fontWeight = FontWeight.Bold,
                                    )
                                }
                            }
                        }
                    }
                }

                // Wave 3: Session readiness signal (session-readiness.mjs / coach-assessment.mjs)
                val readiness = uiState.sessionReadiness
                if (readiness.reviewRequired && readiness.recommendedRirBuffer > 0) {
                    val primarySignal = readiness.signals.firstOrNull { it.proposedRirBuffer > 0 }
                    if (primarySignal != null) {
                        Surface(
                            shape = MaterialTheme.shapes.medium,
                            color = MaterialTheme.colorScheme.surfaceContainerHigh,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("readiness_guardrail_banner"),
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 10.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f).padding(end = 8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(
                                        text = primarySignal.headline,
                                        style = MaterialTheme.typography.labelLarge,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        fontWeight = FontWeight.Bold,
                                    )
                                    Text(
                                        text = primarySignal.detail,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                SlimActionChip(
                                    selected = false,
                                    onClick = { haptics.confirm(); onApplyReadinessRirBuffer(readiness.recommendedRirBuffer) },
                                    containerColor = MaterialTheme.colorScheme.surface,
                                    modifier = Modifier.testTag("readiness_buffer_button"),
                                ) {
                                    Text(
                                        text = "+${readiness.recommendedRirBuffer} RIR",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        fontWeight = FontWeight.Bold,
                                    )
                                }
                            }
                        }
                    }
                }

                // In the engine's workout the suggestions are the engine's.
                if (advice != null && advice.exerciseId == activeExercise.id) {
                    EngineAdviceCard(advice, activeExercise, onUseAdvice, onKeepAsPlanned)
                }

                // Live Autoregulation / Adaptive Rest opt-in banner (rewrite-engine live-adjustment.mjs)
                val liveAdj = engineEval.liveAdjustment
                val adaptRest = engineEval.adaptiveRestAdvice
                if (liveAdj != null || adaptRest != null) {
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = extended.amberContainer.copy(alpha = 0.65f),
                        border = BorderStroke(1.dp, extended.amberAccent.copy(alpha = 0.45f)),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("live_autoregulation_banner"),
                    ) {
                        Column(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            if (liveAdj != null) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                        Text(
                                            text = liveAdj.headline,
                                            style = MaterialTheme.typography.labelMedium,
                                            color = extended.onAmberContainer,
                                            fontWeight = FontWeight.Bold,
                                        )
                                        Text(
                                            text = liveAdj.detail,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = extended.onAmberContainer.copy(alpha = 0.85f),
                                        )
                                    }
                                    SlimActionChip(
                                        selected = true,
                                        onClick = { haptics.confirm(); onApplyLiveAdjustment(liveAdj) },
                                        containerColor = extended.amberAccent,
                                        modifier = Modifier.testTag("live_autoreg_apply_button"),
                                    ) {
                                        Text(
                                            text = liveAdj.actionLabel,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.surface,
                                            fontWeight = FontWeight.Bold,
                                        )
                                    }
                                }
                            }
                            if (adaptRest != null) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        text = adaptRest.reason,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = extended.onAmberContainer,
                                        modifier = Modifier.weight(1f).padding(end = 8.dp),
                                    )
                                    SlimActionChip(
                                        selected = false,
                                        onClick = { haptics.confirm(); onApplyAdaptiveRest(adaptRest.extraSeconds) },
                                        containerColor = MaterialTheme.colorScheme.surface.copy(alpha = 0.85f),
                                        modifier = Modifier.testTag("adaptive_rest_apply_button"),
                                    ) {
                                        Text(
                                            text = "+${adaptRest.extraSeconds}s rest",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurface,
                                            fontWeight = FontWeight.Bold,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                // Advisory Wave 2 strength scheme review banner (mayAutoApply = false)
                val schemeReview = engineEval.schemeReview
                if (schemeReview != null) {
                    val containerTint = if (schemeReview.tone == io.github.extracteddeath.pursuitiron.model.AdviceTone.Amber) {
                        extended.amberContainer.copy(alpha = 0.65f)
                    } else {
                        MaterialTheme.colorScheme.surfaceContainerHigh
                    }
                    val contentTint = if (schemeReview.tone == io.github.extracteddeath.pursuitiron.model.AdviceTone.Amber) {
                        extended.onAmberContainer
                    } else {
                        MaterialTheme.colorScheme.onSurface
                    }
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = containerTint,
                        border = BorderStroke(
                            1.dp,
                            if (schemeReview.tone == io.github.extracteddeath.pursuitiron.model.AdviceTone.Amber) {
                                extended.amberAccent.copy(alpha = 0.45f)
                            } else {
                                MaterialTheme.colorScheme.outlineVariant
                            },
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("scheme_review_banner"),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f).padding(end = 8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = schemeReview.headline,
                                    style = MaterialTheme.typography.labelLarge,
                                    color = contentTint,
                                    fontWeight = FontWeight.Bold,
                                )
                                Text(
                                    text = schemeReview.detail,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = contentTint.copy(alpha = 0.85f),
                                )
                            }
                            if (schemeReview.hasAction) {
                                SlimActionChip(
                                    selected = true,
                                    onClick = {
                                        haptics.confirm()
                                        onApplySchemeReview(schemeReview)
                                    },
                                    modifier = Modifier.testTag("scheme_review_apply_button"),
                                ) {
                                    Text(
                                        text = schemeReview.actionLabel.orEmpty(),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                                        fontWeight = FontWeight.Bold,
                                    )
                                }
                            }
                        }
                    }
                }

                // The warm-ups the engine's plan issues before this lift.
                val warmupRows = activeExercise.warmups
                if (warmupRows.isNotEmpty()) {
                    val headerText = "Warm up first · ${warmupRows.size} ${if (warmupRows.size == 1) "set" else "sets"}"
                    Surface(
                        onClick = { haptics.tick(); onToggleWarmups() },
                        shape = RoundedCornerShape(50),
                        color = MaterialTheme.colorScheme.surfaceContainerHigh,
                        modifier = Modifier
                            .fillMaxWidth()
                            .minimumInteractiveComponentSize()
                            .testTag("workout_warmup_ramp_toggle"),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = headerText,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Icon(
                                imageVector = if (uiState.warmupsExpanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                                contentDescription = "Toggle warm-up ramp",
                                modifier = Modifier.size(15.dp),
                            )
                        }
                    }
                    AnimatedVisibility(
                        visible = uiState.warmupsExpanded,
                        enter = expandVertically(motion.fastSpatial()) + fadeIn(motion.effects()),
                        exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects()),
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 4.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            warmupRows.forEachIndexed { n, w ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Text(
                                        text = "Warm-up ${n + 1}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                    Text(
                                        text = (w.weightLbs?.let { "${formatLoadDisplay(it, uiState.trainingPrefs.weightUnit)} × ${w.reps}" } ?: "Light weight × ${w.reps}") + (w.restSeconds?.let { " · ${it}s rest" } ?: ""),
                                        style = MonoStatSmall,
                                        color = MaterialTheme.colorScheme.onSurface,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // Sets List
        itemsIndexed(activeExercise.sets, key = { _, s -> s.id }) { idx, set ->
            val isActive = idx == uiState.activeSetIndex && !set.isLogged
            val setAdvice = engineEval.perSetAdvice[set.id]
            if (isActive) {
                val resolvedBarWeight = ProgressionEngine.resolveBarWeightLbs(activeExercise, uiState.activeGym.barWeights)
                val recordProfile = uiState.recordFor(activeExercise)
                val askEngine = uiState.isEngineLift(activeExercise) || activeExercise.addedAs != null || uiState.isQuickLift(activeExercise)
                val engineRecord by androidx.compose.runtime.produceState<String?>(null, set.id, set.load, set.reps, askEngine) {
                    value = null
                    if (askEngine) { kotlinx.coroutines.delay(400); value = liveRecord(activeExercise, set) }
                }
                ActiveSetExpandedCard(
                    set = set,
                    exercise = activeExercise,
                    platePairsOwned = uiState.activeGym.platePairsOwned,
                    barWeightLbsOverride = resolvedBarWeight,
                    progressionAdvice = setAdvice,
                    recordProfile = recordProfile,
                    askEngine = askEngine,
                    engineRecord = engineRecord,
                    onOpenCalculators = { onOpenCalculatorsForSet(set.id) },
                    onOpenSetType = { onOpenSetTypeSheet(set.id) },
                    onToggleLog = { onToggleLogSet(set.id) },
                    onAdjustWeight = { delta -> onAdjustWeight(set.id, delta) },
                    onAdjustReps = { delta -> onAdjustReps(set.id, delta) },
                    onSetRir = { rir -> onSetRir(set.id, rir) },
                    onSetExactLoadReps = { w, r -> onSetExactLoadReps(set.id, w, r) },
                    onApplySuggestion = { onApplySuggestion(set.id) },
                    onDismissSuggestion = { onDismissSuggestion(set.id) },
                    onSetClusterDuration = { sec -> onSetClusterDuration(set.id, sec) },
                    onAddClusterReps = { reps -> onAddClusterReps(set.id, reps) },
                    onUndoLastCluster = { onUndoLastCluster(set.id) },
                    onAddDropStage = { onAddDropStage(set.id) },
                    onRemoveDropStage = { dropId -> onRemoveDropStage(set.id, dropId) },
                    onAdjustDropWeight = { dropId, d -> onAdjustDropWeight(set.id, dropId, d) },
                    onAdjustDropReps = { dropId, d -> onAdjustDropReps(set.id, dropId, d) },
                    onToggleDropLogged = { dropId -> onToggleDropLogged(set.id, dropId) },
                    onAdjustHoldTarget = { d -> onAdjustHoldTarget(set.id, d) },
                    onRecordHoldActual = { sec -> onRecordHoldActual(set.id, sec) },
                    onSelectTempo = { code -> onSelectTempo(set.id, code) },
                )
            } else {
                CompactSetRow(
                    set = set,
                    showLast = uiState.showLastInsteadOfTarget,
                    progressionAdvice = setAdvice,
                    onClickRow = { haptics.tick(); onSelectSet(idx) },
                    onToggleLog = { if (!set.isLogged) haptics.confirm() else haptics.tick(); onToggleLogSet(set.id) },
                    onOpenSetType = { onOpenSetTypeSheet(set.id) },
                )
            }
        }

        activeExercise.amplifier?.let { amp ->
            if (amp.status != AmplifierStatus.Dismissed) {
                item {
                    AmplifierSectionCard(
                        amplifier = amp,
                        onStart = { haptics.confirm(); onStartAmplifier() },
                        onDismiss = { haptics.tick(); onDismissAmplifier() },
                        onAdjustReps = { delta -> haptics.tick(); onAdjustAmplifierReps(delta) },
                        onLogStage = { haptics.confirm(); onLogAmplifierStage() },
                        onToggleStages = { haptics.tick(); onToggleAmplifierStages() },
                    )
                }
            }
        }

        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(
                        onClick = { haptics.tick(); onAddSet() },
                        shape = RoundedCornerShape(16.dp),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                        modifier = Modifier.weight(1f).height(48.dp).testTag("workout_add_set_button"),
                    ) {
                        Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Add set", style = MaterialTheme.typography.labelLarge)
                    }
                    Surface(
                        onClick = onOpenLevelSheet,
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        modifier = Modifier.height(48.dp).minimumInteractiveComponentSize().testTag("workout_level_button"),
                    ) {
                        Row(modifier = Modifier.padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("=", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            Text("Level", style = MaterialTheme.typography.labelLarge)
                        }
                    }
                }
                val avgLoad = engineEval.averageLoadLbs
                if (avgLoad != null) {
                    Surface(
                        onClick = { haptics.confirm(); onApplyAverageLoad() },
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.72f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.secondary.copy(alpha = 0.35f)),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                            .testTag("workout_average_load_button"),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center,
                        ) {
                            Text(
                                text = "Use average load · $avgLoad lb",
                                style = MaterialTheme.typography.labelLarge,
                                color = MaterialTheme.colorScheme.onSecondaryContainer,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun WorkoutBottomBar(
    uiState: PursuitUiState,
    onPrev: () -> Unit,
    onNext: () -> Unit,
    onSwap: () -> Unit,
    onPin: () -> Unit,
    onLineup: () -> Unit,
    onHurt: () -> Unit,
    onFinish: () -> Unit,
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val nextExercise = uiState.workoutExercises.getOrNull(uiState.activeExerciseIndex + 1)

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .windowInsetsPadding(WindowInsets.navigationBars)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        contentAlignment = Alignment.Center,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().widthIn(max = 640.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            // M3E Floating Quick-Action Toolbar
            Surface(
                shape = RoundedCornerShape(30.dp),
                color = MaterialTheme.colorScheme.surfaceContainerHigh,
                shadowElevation = 6.dp,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.65f)),
                modifier = Modifier.weight(1f).height(58.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxSize().padding(horizontal = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceEvenly,
                ) {
                    IconButton(
                        onClick = { haptics.tick(); onPrev() },
                        enabled = uiState.activeExerciseIndex > 0,
                        modifier = Modifier.testTag("workout_prev_exercise"),
                    ) {
                        Icon(
                            Icons.AutoMirrored.Filled.KeyboardArrowLeft,
                            contentDescription = "Previous exercise",
                        )
                    }
                    IconButton(
                        onClick = { haptics.tick(); onSwap() },
                        modifier = Modifier.testTag("workout_toolbar_swap"),
                    ) {
                        Icon(
                            Icons.Filled.SwapHoriz,
                            contentDescription = "Swap exercise",
                            tint = MaterialTheme.colorScheme.primary,
                        )
                    }
                    IconButton(
                        onClick = { haptics.tick(); onPin() },
                        modifier = Modifier.testTag("workout_toolbar_pin"),
                    ) {
                        Icon(
                            Icons.Filled.PushPin,
                            contentDescription = "Pin setup note",
                            tint = extended.amberAccent,
                        )
                    }
                    IconButton(
                        onClick = { haptics.tick(); onHurt() },
                        modifier = Modifier.testTag("workout_toolbar_hurt"),
                    ) {
                        Icon(
                            Icons.Filled.Healing,
                            contentDescription = "Log discomfort",
                            tint = extended.dangerAccent,
                        )
                    }
                    IconButton(
                        onClick = { haptics.tick(); onFinish() },
                        modifier = Modifier.testTag("workout_finish_early_button"),
                    ) {
                        Icon(
                            Icons.Filled.Flag,
                            contentDescription = "Finish early",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }

            // Detached Next Exercise / Finish FAB
            FloatingActionButton(
                onClick = {
                    haptics.confirm()
                    if (nextExercise != null) onNext() else onFinish()
                },
                shape = RoundedCornerShape(20.dp),
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary,
                elevation = FloatingActionButtonDefaults.elevation(defaultElevation = 6.dp),
                modifier = Modifier
                    .size(58.dp)
                    .testTag("workout_next_exercise"),
            ) {
                Icon(
                    imageVector = if (nextExercise != null) Icons.AutoMirrored.Filled.KeyboardArrowRight else Icons.Filled.Check,
                    contentDescription = if (nextExercise != null) "Next exercise: ${nextExercise.name}" else "Finish workout",
                    modifier = Modifier.size(26.dp),
                )
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun SessionTimerPill(
    mins: Int,
    secs: Int,
    isPaused: Boolean,
    large: Boolean,
    onTogglePause: () -> Unit,
    onLongPressReset: () -> Unit,
) {
    val bgColor = if (isPaused) MaterialTheme.colorScheme.primaryContainer else Color.Transparent
    val borderStroke = if (isPaused) BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.65f)) else null
    val fgColor = if (isPaused) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onBackground
    val iconColor = if (isPaused) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
    val timeText = "%02d:%02d".format(mins, secs)

    Surface(
        shape = RoundedCornerShape(50),
        color = bgColor,
        border = borderStroke,
        modifier = Modifier
            .minimumInteractiveComponentSize()
            .testTag("workout_session_timer_pill")
            .combinedClickable(
                onClick = onTogglePause,
                onLongClick = onLongPressReset,
                onClickLabel = if (isPaused) "Resume session timer" else "Pause session timer",
                onLongClickLabel = "Reset session timer",
            ),
    ) {
        Row(
            modifier = Modifier.padding(
                horizontal = if (isPaused) 12.dp else 8.dp,
                vertical = if (isPaused) 5.dp else 2.dp,
            ),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            if (isPaused) {
                Icon(
                    imageVector = Icons.Filled.PlayArrow,
                    contentDescription = "Session paused, tap to resume",
                    tint = iconColor,
                    modifier = Modifier.size(if (large) 20.dp else 17.dp),
                )
            }
            Text(
                text = timeText,
                style = if (large) MonoStatLarge else MonoStatMedium,
                color = fgColor,
                fontWeight = if (isPaused) FontWeight.Bold else FontWeight.SemiBold,
            )
            if (isPaused) {
                Text(
                    text = "Paused",
                    style = MaterialTheme.typography.labelSmall,
                    color = iconColor,
                    fontWeight = FontWeight.Bold,
                )
            }
        }
    }
}


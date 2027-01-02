// Pursuit Iron — MainActivity.kt
//
// Entry point and app shell. Hosts the single PursuitViewModel, applies the
// theme, and routes between the five tabs (Today, Plan, Progress, Exercises, You)
// and the full-screen overlays (workout logger, recap, coach, settings, editors).
// All navigation state lives in PursuitUiState; there is no NavController yet.

package io.github.extracteddeath.pursuitiron

import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import io.github.extracteddeath.pursuitiron.engine.slotId
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.semantics.semantics
import io.github.extracteddeath.pursuitiron.ui.components.LocalTrainingTerms
import io.github.extracteddeath.pursuitiron.ui.components.NoticeHost
import io.github.extracteddeath.pursuitiron.ui.components.TrainingTermsSheet
import io.github.extracteddeath.pursuitiron.ui.screens.AboutScreen
import io.github.extracteddeath.pursuitiron.ui.screens.EngineProblemCard
import io.github.extracteddeath.pursuitiron.ui.screens.LocalWorkoutClocks
import io.github.extracteddeath.pursuitiron.ui.screens.rememberScreenState
import io.github.extracteddeath.pursuitiron.ui.screens.ScheduleScreen
import io.github.extracteddeath.pursuitiron.ui.screens.WorkoutHistoryScreen

import androidx.compose.ui.platform.LocalContext

import androidx.activity.result.contract.ActivityResultContracts

import androidx.activity.compose.rememberLauncherForActivityResult

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedContentScope
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionLayout
import androidx.compose.animation.SharedTransitionScope
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.ui.draw.scale
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Healing
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.FitnessCenter
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.ShowChart
import androidx.compose.material.icons.outlined.CalendarToday
import androidx.compose.material.icons.outlined.FitnessCenter
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.ShowChart
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.NavigationRailItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.FloatingActionButtonDefaults
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.activity.viewModels
import io.github.extracteddeath.pursuitiron.model.ActiveOverlay
import io.github.extracteddeath.pursuitiron.model.AppTab
import io.github.extracteddeath.pursuitiron.model.SnapshotColors
import io.github.extracteddeath.pursuitiron.ui.LocalEffortScale
import io.github.extracteddeath.pursuitiron.ui.screens.AddInjurySheet
import io.github.extracteddeath.pursuitiron.ui.screens.CoachReviewScreen
import io.github.extracteddeath.pursuitiron.ui.screens.CoachScreen
import io.github.extracteddeath.pursuitiron.ui.screens.ContextualSwapperSheet
import io.github.extracteddeath.pursuitiron.ui.screens.ExerciseDetailContent
import io.github.extracteddeath.pursuitiron.ui.screens.ExercisesScreen
import io.github.extracteddeath.pursuitiron.ui.screens.AddSetBlockSheet
import io.github.extracteddeath.pursuitiron.ui.screens.FinishEarlySheet
import io.github.extracteddeath.pursuitiron.ui.screens.GymsAndEquipmentScreen
import io.github.extracteddeath.pursuitiron.ui.screens.InjuryJournalScreen
import io.github.extracteddeath.pursuitiron.ui.screens.LevelRemainingSetsSheet
import io.github.extracteddeath.pursuitiron.ui.screens.LogBodyweightSheet
import io.github.extracteddeath.pursuitiron.ui.screens.OnboardingScreen
import io.github.extracteddeath.pursuitiron.ui.screens.HistoryImportDialog
import io.github.extracteddeath.pursuitiron.ui.screens.LiftNotesSheet
import io.github.extracteddeath.pursuitiron.ui.screens.PlanScreen
import io.github.extracteddeath.pursuitiron.ui.screens.ProgramBuilderScreen
import io.github.extracteddeath.pursuitiron.ui.screens.HandProgramScreen
import io.github.extracteddeath.pursuitiron.ui.screens.ProgramEditorScreen
import io.github.extracteddeath.pursuitiron.ui.screens.ProgramSwitcherSheet
import io.github.extracteddeath.pursuitiron.ui.theme.GlassSheet
import io.github.extracteddeath.pursuitiron.ui.theme.LocalGlassBackdrop
import io.github.extracteddeath.pursuitiron.ui.theme.glassBar
import io.github.extracteddeath.pursuitiron.ui.theme.glassSource
import io.github.extracteddeath.pursuitiron.ui.theme.rememberGlassBackdrop
import iron.shared.HandDraft
import io.github.extracteddeath.pursuitiron.ui.screens.ProgramTemplatesScreen
import io.github.extracteddeath.pursuitiron.ui.screens.ProgressScreen
import io.github.extracteddeath.pursuitiron.ui.screens.SearchScreen
import io.github.extracteddeath.pursuitiron.ui.screens.SetTypeMenuSheet
import io.github.extracteddeath.pursuitiron.ui.screens.SettingsScreen
import io.github.extracteddeath.pursuitiron.ui.screens.SomethingHurtSheet
import io.github.extracteddeath.pursuitiron.ui.screens.StrengthStandardsScreen
import io.github.extracteddeath.pursuitiron.ui.screens.TodayLineupSheet
import io.github.extracteddeath.pursuitiron.ui.screens.TodayScreen
import io.github.extracteddeath.pursuitiron.ui.screens.ToolsScreen
import io.github.extracteddeath.pursuitiron.ui.screens.WorkoutLoggerScreen
import io.github.extracteddeath.pursuitiron.ui.screens.WorkoutRecapScreen
import io.github.extracteddeath.pursuitiron.ui.screens.YouScreen
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitMotion
import io.github.extracteddeath.pursuitiron.ui.theme.PursuitIronTheme
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import io.github.extracteddeath.pursuitiron.engine.engineCoach
import io.github.extracteddeath.pursuitiron.engine.engineSchedule
import io.github.extracteddeath.pursuitiron.engine.engineWeeks
import io.github.extracteddeath.pursuitiron.engine.forToday
import io.github.extracteddeath.pursuitiron.engine.status
import io.github.extracteddeath.pursuitiron.platform.RestTimer
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitViewModel
import io.github.extracteddeath.pursuitiron.viewmodel.SwapperMode

class MainActivity : ComponentActivity() {
    private val pursuitViewModel: PursuitViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        io.github.extracteddeath.pursuitiron.ui.theme.AndroidFonts.install()
        enableEdgeToEdge()
        @OptIn(androidx.compose.ui.ExperimentalComposeUiApi::class)
        setContent {
            val viewModel = pursuitViewModel
            val (screenState, clocks) = rememberScreenState(viewModel.uiState.collectAsStateWithLifecycle())
            val uiState by screenState

            PursuitIronTheme(
                palette = uiState.themePalette,
                darkTheme = uiState.isDarkTheme,
                comfortMotion = uiState.comfortMotion,
            ) {
                // The home screen widget wears the same theme.
                val scheme = MaterialTheme.colorScheme
                LaunchedEffect(scheme) {
                    viewModel.useWidgetColors(SnapshotColors(scheme.surfaceContainerLow.toArgb(), scheme.primary.toArgb(), scheme.onSurface.toArgb(), scheme.onSurfaceVariant.toArgb()))
                }
                // Test tags double as resource ids, so native/tools/device_check.py can find controls.
                // The whole screen, for the glass of the sheets over it.
                val backdrop = rememberGlassBackdrop()
                Box(Modifier.fillMaxSize().semantics { testTagsAsResourceId = true }.glassSource(backdrop)) {
                    CompositionLocalProvider(LocalEffortScale provides uiState.trainingPrefs.effortScale, LocalTrainingTerms provides viewModel.trainingTerms.collectAsStateWithLifecycle().value, LocalGlassBackdrop provides backdrop, LocalWorkoutClocks provides clocks) {
                        PursuitIronRoot(
                            uiState = uiState,
                            viewModel = viewModel,
                        )
                    }
                }
            }
        }
    }

    // The widget and the reminder count from today, and the app may have been open since yesterday.
    override fun onStart() {
        super.onStart()
        RestTimer.appShown(this)
        pursuitViewModel.noteDay()
    }

    // Save when the app leaves the foreground. Android may end the process from
    // the background without another callback.
    override fun onStop() {
        super.onStop()
        RestTimer.appHidden()
        pursuitViewModel.flush()
    }
}

/** Setup runs outside the app's own frame, so it keeps clear of the status and navigation bars here. */
@Composable
private fun SetupFrame(content: @Composable () -> Unit) {
    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).safeDrawingPadding()) { content() }
}

private data class TabItemSpec(
    val tab: AppTab,
    val labelRes: Int,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector,
    val tag: String,
)

private val appNavItems = listOf(
    TabItemSpec(AppTab.Today, R.string.nav_today, Icons.Filled.Home, Icons.Outlined.Home, "nav_today"),
    TabItemSpec(AppTab.Plan, R.string.nav_plan, Icons.Filled.CalendarToday, Icons.Outlined.CalendarToday, "nav_plan"),
    TabItemSpec(AppTab.Progress, R.string.nav_progress, Icons.Filled.ShowChart, Icons.Outlined.ShowChart, "nav_progress"),
    TabItemSpec(AppTab.Exercises, R.string.nav_exercises, Icons.Filled.FitnessCenter, Icons.Outlined.FitnessCenter, "nav_exercises"),
    TabItemSpec(AppTab.You, R.string.nav_you, Icons.Filled.Person, Icons.Outlined.Person, "nav_you"),
)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalSharedTransitionApi::class)
@Composable
fun PursuitIronRoot(
    uiState: PursuitUiState,
    viewModel: PursuitViewModel,
) {
    val motion = LocalPursuitMotion.current
    val haptics = rememberPursuitHaptics()
    val snackbarHostState = remember { SnackbarHostState() }
    LaunchedEffect(uiState.snackbarNotice?.id) {
        val notice = uiState.snackbarNotice ?: return@LaunchedEffect
        val result = snackbarHostState.showSnackbar(
            message = notice.message,
            actionLabel = notice.actionLabel,
            duration = if (notice.actionLabel != null) SnackbarDuration.Long else SnackbarDuration.Short,
        )
        if (result == SnackbarResult.ActionPerformed) {
            viewModel.performSnackbarAction()
        } else {
            viewModel.dismissSnackbar()
        }
    }

    // First-time onboarding gate — step 4 launches the exact same full 6-step ProgramBuilderScreen!
    if (!uiState.hasCompletedOnboarding) {
        if (uiState.onboardingStep == 4) {
            BackHandler {
                viewModel.setOnboardingStep(3)
            }
            SetupFrame { ProgramBuilderScreen(
                uiState = uiState,
                onBack = { viewModel.setOnboardingStep(3) },
                onUpdateDraft = viewModel::updateBuilderDraft,
                onSave = { viewModel.completeOnboarding(null, null) },
                enginePreview = viewModel.planPreview.collectAsStateWithLifecycle().value,
                onPreview = viewModel::previewBuilder,
                onExclude = viewModel::excludeExercise,
                onInclude = viewModel::unbanExercise,
                loadSwapOptions = viewModel::previewSwapOptions,
                onSwapLift = viewModel::swapOnPreview,
                onUndoSwap = viewModel::undoPreviewSwap,
                onBanLift = viewModel::banOnPreview,
                onReviewWeek = viewModel::reviewWeek,
                guide = viewModel.builderGuide.collectAsStateWithLifecycle().value,
                onGuide = viewModel::guideBuilder,
                finalCtaLabel = "Launch Pursuit Iron",
                footerNote = "Finish setup · edit your cycle anytime in Plan",
            ) }
            return
        }
        BackHandler(enabled = uiState.onboardingStep > 0) {
            viewModel.setOnboardingStep(uiState.onboardingStep - 1)
        }
        SetupFrame { OnboardingScreen(
            uiState = uiState,
            onStepChange = viewModel::setOnboardingStep,
            onSelectPalette = viewModel::selectPalette,
            onToggleDarkTheme = viewModel::toggleDarkTheme,
            onToggleComfortMotion = { viewModel.toggleSetting("comfort") },
            onUpdateProfile = viewModel::updateUserProfile,
            onSetBodyweight = viewModel::setOnboardingBodyweight,
            onSelectGym = viewModel::selectActiveGym,
            onAddGym = viewModel::addGym,
            onRenameGym = viewModel::renameActiveGym,
            onSelectGymType = viewModel::selectActiveGymType,
            onUpdateBarWeights = viewModel::updateActiveBarWeights,
            onUpdateDumbbells = viewModel::updateActiveDumbbells,
            onAdjustPlatePairs = viewModel::adjustGymPlatePairs,
            onToggleMachine = viewModel::toggleGymMachine,
            onApplyGymPreset = viewModel::applyGymPreset,
            onAddCustomMachine = viewModel::addCustomGymMachine,
            onOpenCycleBuilder = { viewModel.setOnboardingStep(4) },
            onComplete = { mode, tplId -> viewModel.completeOnboarding(mode, tplId) },
            onSkip = viewModel::skipOnboarding,
            engineProblem = { EngineProblemCard(viewModel.engineStatus.collectAsStateWithLifecycle().value, viewModel.engineRetrying.collectAsStateWithLifecycle().value, viewModel::retryEngine, viewModel::notice) },
        ) }
        return
    }

    // Handle system back on overlays and secondary tabs
    BackHandler(enabled = uiState.activeOverlay != ActiveOverlay.None) {
        when (uiState.activeOverlay) {
            ActiveOverlay.CoachReview -> viewModel.openOverlay(ActiveOverlay.Coach)
            ActiveOverlay.About -> viewModel.openOverlay(ActiveOverlay.Settings)
            // Back from the recap is the same as Done: the workout is kept and the logger resets.
            ActiveOverlay.WorkoutRecap -> viewModel.finishRecap()
            else -> viewModel.closeOverlay()
        }
    }

    // Backup and restore go through the system file picker, so the lifter
    // chooses where the file lives (Drive, Downloads, a USB stick).
    val resolver = LocalContext.current.contentResolver
    val backupLauncher = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        if (uri != null) viewModel.writeBackup(resolver, uri)
    }
    val restoreLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) viewModel.readBackup(resolver, uri)
    }
    val historyFileLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) viewModel.openHistoryFile(resolver, uri)
    }
    viewModel.historyImport.collectAsStateWithLifecycle().value?.let { importing ->
        HistoryImportDialog(importing, onUnit = viewModel::setHistoryUnit, onImport = viewModel::importHistory, onDismiss = viewModel::closeHistoryImport)
    }
    BackHandler(enabled = uiState.activeOverlay == ActiveOverlay.None && uiState.activeTab != AppTab.Today) {
        viewModel.selectTab(AppTab.Today)
    }

    SharedTransitionLayout {
        val sharedScope = this
        AnimatedContent(
            targetState = uiState.activeOverlay,
            transitionSpec = {
                if (motion.comfortMode) {
                    fadeIn(tween(80)) togetherWith fadeOut(tween(80))
                } else {
                    val enteringLogger = targetState == ActiveOverlay.WorkoutLogger
                    val exitingLogger = initialState == ActiveOverlay.WorkoutLogger
                    val returningHome = targetState == ActiveOverlay.None
                    when {
                        enteringLogger -> (slideInVertically(motion.defaultSpatial()) { it / 6 } + fadeIn(motion.effects()) + scaleIn(initialScale = 0.96f, animationSpec = motion.defaultSpatial())) togetherWith fadeOut(motion.effects())
                        exitingLogger && returningHome -> fadeIn(motion.effects()) togetherWith (slideOutVertically(motion.fastSpatial()) { it / 5 } + fadeOut(motion.effects()))
                        returningHome -> (slideInHorizontally(motion.defaultSpatial()) { -it / 6 } + fadeIn(motion.effects())) togetherWith (slideOutHorizontally(motion.fastSpatial()) { it / 5 } + fadeOut(motion.effects()))
                        else -> (slideInHorizontally(motion.defaultSpatial()) { it / 6 } + fadeIn(motion.effects())) togetherWith (slideOutHorizontally(motion.fastSpatial()) { -it / 6 } + fadeOut(motion.effects()))
                    }
                }
            },
            label = "overlayTransition",
        ) { currentOverlay ->
            val overlayAnimatedScope = this
            if (currentOverlay != ActiveOverlay.None) {
                Scaffold(
                    containerColor = MaterialTheme.colorScheme.background,
                    contentWindowInsets = WindowInsets.safeDrawing,
                    // Over a workout a message sits above the button to the next lift, as on the web.
                    snackbarHost = { NoticeHost(snackbarHostState, if (currentOverlay == ActiveOverlay.WorkoutLogger) Modifier.padding(bottom = 74.dp) else Modifier) },
                ) { innerPadding ->
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(innerPadding),
                    ) {
                        when (currentOverlay) {
                            ActiveOverlay.WorkoutLogger -> WorkoutLoggerScreen(
                                uiState = uiState,
                                liveRecord = viewModel::liveRecord,
                                onCollapse = viewModel::closeOverlay,
                                onSelectExercise = viewModel::selectWorkoutExercise,
                        onOpenExerciseSheet = viewModel::openExerciseSheet,
                        onToggleTargetOrLast = viewModel::toggleTargetOrLast,
                        onToggleWarmups = viewModel::toggleWarmupsExpanded,
                        onToggleSetupChip = viewModel::toggleSetupChipExpanded,
                        onToggleCueChip = viewModel::toggleCueChipExpanded,
                        onSelectSet = viewModel::selectActiveSet,
                        onToggleLogSet = viewModel::toggleLogSet,
                        onAdjustWeight = viewModel::adjustSetWeight,
                        onAdjustReps = viewModel::adjustSetReps,
                        onSetRir = viewModel::setSetRir,
                        onSetExactLoadReps = viewModel::setExactSetLoadAndReps,
                        onApplySuggestion = viewModel::applySetSuggestion,
                        onDismissSuggestion = viewModel::dismissSetSuggestion,
                        onStartAmplifier = viewModel::startActiveAmplifier,
                        onDismissAmplifier = viewModel::dismissActiveAmplifier,
                        onAdjustAmplifierReps = viewModel::adjustAmplifierStageReps,
                        onLogAmplifierStage = viewModel::logAmplifierStage,
                        onToggleAmplifierStages = viewModel::toggleAmplifierStagesExpanded,
                        onAddSet = { viewModel.openAddSetSheet(true) },
                        onOpenLevelSheet = { viewModel.openLevelSheet(true) },
                        noteText = viewModel.liftNotes.collectAsStateWithLifecycle().value?.takeIf { it.first == uiState.activeExercise.id }
                            ?.second?.notes?.filter { it.showing }?.joinToString(" · ") { it.text }.orEmpty(),
                        onOpenNotes = { viewModel.openPinnedSetupSheet(true) },
                        onOpenSetTypeSheet = { viewModel.openSetTypeSheet(it) },
                        onOpenLineup = { viewModel.openLineupSheet(true) },
                        onToggleRestPillExpanded = viewModel::toggleRestPillExpanded,
                        onAdjustRest = viewModel::adjustRestTimer,
                        onSkipRest = viewModel::skipRestTimer,
                        onPauseRest = viewModel::pauseRestTimer,
                        onNotificationsAsked = viewModel::restNotificationAsked,
                        onOpenFinishEarly = { viewModel.openFinishEarlySheet(true) },
                        onOpenSwapExercise = { ex ->
                            viewModel.openSwapper(
                                mode = SwapperMode.SwapInLogger,
                                workoutExerciseId = ex.id,
                                sourceExerciseId = ex.catalogId?.ifBlank { null } ?: ex.id,
                                sourceExerciseName = ex.name,
                            )
                        },
                        onOpenAddExercise = {
                            viewModel.openSwapper(mode = SwapperMode.AddToLogger)
                        },
                        onDismissPrCelebration = viewModel::dismissPrCelebration,
                        onSetRestPreset = viewModel::setRestPreset,
                        onToggleSparkline = viewModel::toggleSparklineExpanded,
                        onJumpToSupersetPartner = viewModel::jumpToSupersetPartner,
                        onToggleTargetWhy = viewModel::toggleTargetWhyExpanded,
                        onOpenProgressionRules = { viewModel.openProgressionRulesSheet(true) },
                        onCloseProgressionRules = { viewModel.openProgressionRulesSheet(false) },
                        engineProgression = viewModel.progression.collectAsStateWithLifecycle().value,
                        onChangeEngineProgression = viewModel::changeEngineProgression,
                        onOpenCalculatorsForSet = { setId -> viewModel.openCalculatorsSheet(setId) },
                        onCloseCalculators = { viewModel.openCalculatorsSheet(null) },
                        onApplyCalculatorWeight = viewModel::applyCalculatorWeight,
                        onApplyAverageLoad = viewModel::applyAverageLoadToRemainingSets,
                        onSetClusterDuration = viewModel::setSetClusterDuration,
                        onAddClusterReps = viewModel::addSetClusterReps,
                        onUndoLastCluster = viewModel::undoLastSetCluster,
                        onAddDropStage = viewModel::addDropStage,
                        onRemoveDropStage = viewModel::removeDropStage,
                        onAdjustDropWeight = viewModel::adjustDropStageWeight,
                        onAdjustDropReps = viewModel::adjustDropStageReps,
                        onToggleDropLogged = viewModel::toggleDropStageLogged,
                        onAdjustHoldTarget = viewModel::adjustHoldTargetSeconds,
                        onRecordHoldActual = viewModel::recordHoldActualSeconds,
                        onSelectTempo = viewModel::setSetTempoCode,
                        onToggleTimerPaused = viewModel::toggleWorkoutTimerPaused,
                        onOpenResetTimerDialog = viewModel::openResetTimerDialog,
                        onConfirmResetTimer = viewModel::resetWorkoutTimer,
                        advice = viewModel.advice.collectAsStateWithLifecycle().value,
                        onUseAdvice = viewModel::useAdvice,
                        onKeepAsPlanned = viewModel::keepAsPlanned,
                        sharedTransitionScope = sharedScope,
                        animatedContentScope = overlayAnimatedScope,
                    )

                    ActiveOverlay.WorkoutRecap -> WorkoutRecapScreen(
                        uiState = uiState,
                        engineWeeks = uiState.engineWeeks(viewModel.engineWeeks.collectAsStateWithLifecycle().value),
                        next = viewModel.recapNext.collectAsStateWithLifecycle().value,
                        engineRecap = viewModel.engineRecap.collectAsStateWithLifecycle().value,
                        onSelectEffort = viewModel::selectWorkoutEffort,
                        onDone = viewModel::finishRecap,
                    )

                    ActiveOverlay.Schedule -> ScheduleScreen(
                        schedule = uiState.engineSchedule(viewModel.engineSchedule.collectAsStateWithLifecycle().value),
                        onBack = viewModel::closeOverlay,
                        onChange = viewModel::changeSchedule,
                    )

                    ActiveOverlay.Coach -> CoachScreen(
                        coach = uiState.engineCoach(viewModel.engineCoach.collectAsStateWithLifecycle().value),
                        engineWeeks = uiState.engineWeeks(viewModel.engineWeeks.collectAsStateWithLifecycle().value),
                        onBack = viewModel::closeOverlay,
                        onReview = { viewModel.openOverlay(ActiveOverlay.CoachReview) },
                        onSetAutoCoach = viewModel::setAutoCoach,
                        onSetSize = viewModel::setCoachProposalSize,
                        onSetFocus = viewModel::setBlockFocus,
                        onSetPermission = viewModel::setCoachPermission,
                        onUndoDecision = viewModel::undoCoachDecision,
                    )

                    ActiveOverlay.CoachReview -> CoachReviewScreen(
                        coach = uiState.engineCoach(viewModel.engineCoach.collectAsStateWithLifecycle().value),
                        state = viewModel.engineDraft.collectAsStateWithLifecycle().value,
                        onDraft = viewModel::draftNextBlock,
                        focus = uiState.activeProgram.constraints.muscleFocus,
                        onFocus = viewModel::focusNextBlock,
                        onClose = { viewModel.openOverlay(ActiveOverlay.Coach) },
                        onAnswer = viewModel::answerDraft,
                    )

                    ActiveOverlay.Settings -> SettingsScreen(
                        uiState = uiState,
                        onBack = viewModel::closeOverlay,
                        onSelectPalette = viewModel::selectPalette,
                        onSetDarkTheme = viewModel::setDarkTheme,
                        onToggleSetting = viewModel::toggleSetting,
                        onToggleReview = viewModel::toggleWorkoutReview,
                        onSetWeightUnit = viewModel::setWeightUnit,
                        onUpdateTrainingPrefs = viewModel::updateTrainingPreferences,
                        schedule = uiState.engineSchedule(viewModel.engineSchedule.collectAsStateWithLifecycle().value),
                        onOpenSchedule = { viewModel.openOverlay(ActiveOverlay.Schedule) },
                        onToggleWeekday = viewModel::toggleTrainingWeekday,
                        onSetFlexibleSchedule = viewModel::setFlexibleSchedule,
                        onReplayOnboarding = viewModel::replayOnboarding,
                        engineProblem = { EngineProblemCard(viewModel.engineStatus.collectAsStateWithLifecycle().value, viewModel.engineRetrying.collectAsStateWithLifecycle().value, viewModel::retryEngine, viewModel::notice) },
                        onOpenAbout = { viewModel.openOverlay(ActiveOverlay.About) },
                        onBackup = { backupLauncher.launch("pursuit-iron-backup-${java.time.LocalDate.now()}.json") },
                        onRestore = { restoreLauncher.launch(arrayOf("application/json", "application/octet-stream", "text/plain")) },
                        onSetReminder = viewModel::setReminder,
                        autoCopies = viewModel.autoBackupPlan.collectAsStateWithLifecycle().value,
                        onRestoreCopy = viewModel::restoreAutoBackup,
                        onImportHistory = { historyFileLauncher.launch(arrayOf("text/*", "application/csv", "application/vnd.ms-excel", "application/octet-stream")) },
                    )

                    ActiveOverlay.About -> AboutScreen(
                        engine = viewModel.engineStatus.collectAsStateWithLifecycle().value,
                        onBack = { viewModel.openOverlay(ActiveOverlay.Settings) },
                        onHelp = { viewModel.openOverlay(ActiveOverlay.Search) },
                        onNotice = viewModel::notice,
                    )

                    ActiveOverlay.Tools -> ToolsScreen(
                        uiState = uiState,
                        onBack = viewModel::closeOverlay,
                        onOpenGyms = { viewModel.openOverlay(ActiveOverlay.GymsAndEquipment) },
                        onSelectTab = viewModel::selectToolsTab,
                        onAdjustTargetLoad = viewModel::adjustToolsTargetLoad,
                        onSetTargetLoad = viewModel::setToolsTargetLoad,
                        onSelectBarWeight = viewModel::selectToolsBarWeight,
                        onAdjustOneRm = viewModel::adjustToolsOneRm,
                    )

                    ActiveOverlay.Search -> SearchScreen(
                        uiState = uiState,
                        onBack = viewModel::closeOverlay,
                        onQueryChange = viewModel::updateSearchQuery,
                        onSelectFilter = viewModel::selectSearchFilter,
                        onInspectExercise = { viewModel.openExerciseSheet(it, 0) },
                    )

                    ActiveOverlay.StrengthStandards -> StrengthStandardsScreen(
                        uiState = uiState,
                        strength = viewModel.engineStrength.collectAsStateWithLifecycle().value,
                        onBack = viewModel::closeOverlay,
                        onUpdateProfile = viewModel::updateUserProfile,
                        onLogBodyweight = { viewModel.openBodyweightSheet(true) },
                    )

                    ActiveOverlay.InjuryJournal -> InjuryJournalScreen(
                        uiState = uiState,
                        onBack = viewModel::closeOverlay,
                        onToggleInjury = viewModel::toggleInjuryActive,
                        onOpenAddInjury = { viewModel.openAddInjurySheet(true) },
                    )

                    ActiveOverlay.ProgramBuilder -> ProgramBuilderScreen(
                        uiState = uiState,
                        onBack = viewModel::closeOverlay,
                        onUpdateDraft = viewModel::updateBuilderDraft,
                        onSave = viewModel::saveBuiltProgram,
                        enginePreview = viewModel.planPreview.collectAsStateWithLifecycle().value,
                        onPreview = viewModel::previewBuilder,
                        onExclude = viewModel::excludeExercise,
                        onInclude = viewModel::unbanExercise,
                        loadSwapOptions = viewModel::previewSwapOptions,
                        onSwapLift = viewModel::swapOnPreview,
                        onUndoSwap = viewModel::undoPreviewSwap,
                        onBanLift = viewModel::banOnPreview,
                        onReviewWeek = viewModel::reviewWeek,
                        onBuildByHand = { viewModel.openHandProgram(edit = false) },
                        onOpenTemplates = { viewModel.openOverlay(ActiveOverlay.ProgramTemplates) },
                        guide = viewModel.builderGuide.collectAsStateWithLifecycle().value,
                        onGuide = viewModel::guideBuilder,
                    )

                    ActiveOverlay.HandProgram -> HandProgramScreen(
                        guide = viewModel::guideHand,
                        // Saving clears the draft while this screen is still leaving.
                        draft = uiState.handDraft ?: remember { HandDraft() },
                        state = viewModel.hand.collectAsStateWithLifecycle().value,
                        gym = uiState.activeGym,
                        workoutOpen = uiState.hasActiveWorkout,
                        onBack = viewModel::closeOverlay,
                        onChange = viewModel::updateHandDraft,
                        onAdd = viewModel::addHandLift,
                        onSwap = viewModel::swapHandLift,
                        onKeepGoing = viewModel::keepHandDraft,
                        onStartOver = viewModel::handStartOver,
                        onSave = viewModel::saveHandProgram,
                    )

                    ActiveOverlay.ProgramEditor -> ProgramEditorScreen(
                        host = viewModel.programEditorHost,
                        ownLifts = viewModel.ownLiftHost,
                        revision = viewModel.programRevision.collectAsStateWithLifecycle().value,
                        workoutOpen = uiState.hasActiveWorkout,
                        waiting = uiState.pendingProgression,
                        progression = viewModel.progression.collectAsStateWithLifecycle().value,
                        onLoadProgression = viewModel::loadProgression,
                        onChangeProgression = viewModel::changeEngineProgression,
                        onRemoveOwnLift = viewModel::removeOwnLift,
                        onBanLift = { lift -> viewModel.banInProgram(lift.exerciseId, lift.name) },
                        draftChanges = viewModel.draftChanges.collectAsStateWithLifecycle().value,
                        onDiscardDraft = viewModel::discardEditorDraft,
                        onNotice = viewModel::notice,
                        onOpenLift = viewModel::openEngineLift,
                        onChangeAnything = if (uiState.activeProgram.handWritten) ({ viewModel.openHandProgram(edit = true) }) else null,
                        onBack = viewModel::closeOverlay,
                    )

                    ActiveOverlay.ProgramTemplates -> ProgramTemplatesScreen(
                        cycleAction = viewModel::cycleAction,
                        uiState = uiState,
                        onBack = viewModel::closeOverlay,
                        onSelectFilter = viewModel::setTemplateFilter,
                        onActivateTemplate = viewModel::activateTemplate,
                        onCustomizeTemplate = viewModel::customizeTemplate,
                        onBuildSplit = viewModel::buildSplit,
                        onCreateFromScratch = { viewModel.openNewProgramBuilder() },
                    )

                    ActiveOverlay.GymsAndEquipment -> GymsAndEquipmentScreen(
                        uiState = uiState,
                        onBack = viewModel::closeOverlay,
                        onSelectGym = viewModel::selectActiveGym,
                        onAddGym = viewModel::addGym,
                        onDeleteGym = viewModel::deleteGym,
                        onRenameGym = viewModel::renameActiveGym,
                        onSelectGymType = viewModel::selectActiveGymType,
                        onUpdateBarWeights = viewModel::updateActiveBarWeights,
                        onUpdateDumbbells = viewModel::updateActiveDumbbells,
                        onAdjustPlatePairs = viewModel::adjustGymPlatePairs,
                        onToggleMachine = viewModel::toggleGymMachine,
                        onApplyGymPreset = viewModel::applyGymPreset,
                        onUpdateMachine = viewModel::updateGymMachine,
                        onAddCustomMachine = viewModel::addCustomGymMachine,
                    )

                    ActiveOverlay.WorkoutHistory -> WorkoutHistoryScreen(
                        cycleAction = viewModel::cycleAction,
                        uiState = uiState,
                        onBack = viewModel::closeOverlay,
                        onEditSet = { ref, w, r, rir -> viewModel.editHistorySet(ref.workoutId, ref.exerciseId, ref.setNumber, w, r, rir) },
                        onDeleteWorkout = viewModel::deleteHistoryWorkout,
                        onSaveNote = viewModel::saveHistoryNote,
                        imported = viewModel.importedWorkouts.collectAsStateWithLifecycle().value,
                        onLoadImported = viewModel::loadImportedWorkouts,
                    )

                    ActiveOverlay.None -> Unit
                }
            }
        }
    } else {
        BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
            val useRail = maxWidth >= 600.dp

            if (useRail) {
                Scaffold(
                    containerColor = MaterialTheme.colorScheme.background,
                    contentWindowInsets = WindowInsets.safeDrawing,
                    snackbarHost = { NoticeHost(snackbarHostState) },
                ) { innerPadding ->
                    Row(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(innerPadding),
                    ) {
                        NavigationRail(
                            containerColor = MaterialTheme.colorScheme.surfaceContainer,
                            header = {
                                Column(
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.spacedBy(10.dp),
                                    modifier = Modifier.padding(top = 8.dp),
                                ) {
                                    FloatingActionButton(
                                        onClick = {
                                            haptics.confirm()
                                            viewModel.resumeOrStart(viewModel.engineToday.value)
                                        },
                                        shape = RoundedCornerShape(18.dp),
                                        containerColor = MaterialTheme.colorScheme.primary,
                                        contentColor = MaterialTheme.colorScheme.onPrimary,
                                        elevation = FloatingActionButtonDefaults.elevation(defaultElevation = 3.dp),
                                        modifier = Modifier.testTag("rail_start_fab"),
                                    ) {
                                        Box(contentAlignment = Alignment.Center) {
                                            Icon(
                                                imageVector = if (uiState.hasActiveWorkout) Icons.Filled.FitnessCenter else Icons.Rounded.PlayArrow,
                                                contentDescription = if (uiState.hasActiveWorkout) "Resume workout" else "Start workout",
                                            )
                                            if (uiState.hasActiveWorkout) {
                                                Box(
                                                    modifier = Modifier
                                                        .align(Alignment.TopEnd)
                                                        .padding(top = 2.dp, end = 2.dp)
                                                        .size(8.dp)
                                                        .clip(CircleShape)
                                                        .background(MaterialTheme.colorScheme.tertiary),
                                                )
                                            }
                                        }
                                    }
                                    Surface(
                                        onClick = {
                                            haptics.tick()
                                            viewModel.openOverlay(ActiveOverlay.Search)
                                        },
                                        shape = CircleShape,
                                        color = MaterialTheme.colorScheme.surfaceContainerHighest,
                                        modifier = Modifier.minimumInteractiveComponentSize(),
                                    ) {
                                        Box(modifier = Modifier.padding(12.dp), contentAlignment = Alignment.Center) {
                                            Icon(
                                                Icons.Filled.Search,
                                                contentDescription = stringResource(R.string.cd_search),
                                                tint = MaterialTheme.colorScheme.onSurface,
                                            )
                                        }
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxHeight(),
                        ) {
                            Spacer(modifier = Modifier.weight(1f))
                            appNavItems.forEach { item ->
                                val selected = uiState.activeTab == item.tab
                                val iconScale by animateFloatAsState(
                                    targetValue = if (selected) 1.08f else 1f,
                                    animationSpec = if (motion.comfortMode) tween(0) else spring(dampingRatio = 0.58f, stiffness = 550f),
                                    label = "railIconScale",
                                )
                                NavigationRailItem(
                                    selected = selected,
                                    onClick = {
                                        if (!selected) haptics.tick()
                                        viewModel.selectTab(item.tab)
                                    },
                                    icon = {
                                        Icon(
                                            imageVector = if (selected) item.selectedIcon else item.unselectedIcon,
                                            contentDescription = stringResource(item.labelRes),
                                            modifier = Modifier.scale(iconScale),
                                        )
                                    },
                                    label = {
                                        Text(stringResource(item.labelRes), style = MaterialTheme.typography.labelSmall)
                                    },
                                    colors = NavigationRailItemDefaults.colors(
                                        selectedIconColor = MaterialTheme.colorScheme.onPrimaryContainer,
                                        selectedTextColor = MaterialTheme.colorScheme.onSurface,
                                        unselectedIconColor = MaterialTheme.colorScheme.onSurfaceVariant,
                                        unselectedTextColor = MaterialTheme.colorScheme.onSurfaceVariant,
                                        indicatorColor = MaterialTheme.colorScheme.primaryContainer,
                                    ),
                                    modifier = Modifier.testTag(item.tag),
                                )
                            }
                            Spacer(modifier = Modifier.weight(1f))
                        }

                        VerticalDivider(
                            thickness = 1.dp,
                            color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f),
                        )

                        MainTabHost(
                            uiState = uiState,
                            viewModel = viewModel,
                            sharedTransitionScope = sharedScope,
                            overlayAnimatedScope = overlayAnimatedScope,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            } else {
                // What scrolls behind the bottom bar.
                val behindBar = rememberGlassBackdrop()
                Box(modifier = Modifier.fillMaxSize()) {
                    Scaffold(
                        modifier = Modifier.glassSource(behindBar),
                        containerColor = MaterialTheme.colorScheme.background,
                        contentWindowInsets = WindowInsets.safeDrawing,
                        snackbarHost = {
                            NoticeHost(
                                snackbarHostState,
                                modifier = Modifier.padding(bottom = 84.dp),
                            )
                        },
                    ) { innerPadding ->
                        MainTabHost(
                            uiState = uiState,
                            viewModel = viewModel,
                            sharedTransitionScope = sharedScope,
                            overlayAnimatedScope = overlayAnimatedScope,
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(top = innerPadding.calculateTopPadding()),
                        )
                    }

                    // M3E Floating Pill Navigation Toolbar + Detached Quick Start / Resume FAB
                    Row(
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .fillMaxWidth()
                            .windowInsetsPadding(WindowInsets.navigationBars)
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Surface(
                            shape = RoundedCornerShape(32.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerHigh,
                            shadowElevation = 8.dp,
                            modifier = Modifier
                                .weight(1f)
                                .height(64.dp),
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .glassBar(behindBar, MaterialTheme.colorScheme.surfaceContainerHigh)
                                    .padding(horizontal = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceEvenly,
                            ) {
                                appNavItems.forEach { item ->
                                    val selected = uiState.activeTab == item.tab
                                    val iconScale by animateFloatAsState(
                                        targetValue = if (selected) 1.08f else 1f,
                                        animationSpec = if (motion.comfortMode) tween(0) else spring(dampingRatio = 0.58f, stiffness = 550f),
                                        label = "navIconScale",
                                    )
                                    val pillColor by animateColorAsState(
                                        targetValue = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerHigh.copy(alpha = 0f),
                                        animationSpec = tween(180),
                                        label = "navPillColor",
                                    )
                                    val fgColor by animateColorAsState(
                                        targetValue = if (selected) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurfaceVariant,
                                        animationSpec = tween(180),
                                        label = "navFgColor",
                                    )
                                    Box(
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(52.dp)
                                            .clip(RoundedCornerShape(26.dp))
                                            .background(pillColor)
                                            .clickable(
                                                interactionSource = remember { MutableInteractionSource() },
                                                indication = null,
                                            ) {
                                                if (!selected) haptics.tick()
                                                viewModel.selectTab(item.tab)
                                            }
                                            .testTag(item.tag),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Column(
                                            horizontalAlignment = Alignment.CenterHorizontally,
                                            verticalArrangement = Arrangement.spacedBy(2.dp),
                                        ) {
                                            Icon(
                                                imageVector = if (selected) item.selectedIcon else item.unselectedIcon,
                                                contentDescription = stringResource(item.labelRes),
                                                tint = fgColor,
                                                modifier = Modifier
                                                    .size(22.dp)
                                                    .scale(iconScale),
                                            )
                                            Text(
                                                text = stringResource(item.labelRes),
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                                color = if (selected) MaterialTheme.colorScheme.onSurface else fgColor,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        FloatingActionButton(
                            onClick = {
                                haptics.confirm()
                                viewModel.resumeOrStart(viewModel.engineToday.value)
                            },
                            shape = RoundedCornerShape(22.dp),
                            containerColor = MaterialTheme.colorScheme.primary,
                            contentColor = MaterialTheme.colorScheme.onPrimary,
                            elevation = FloatingActionButtonDefaults.elevation(
                                defaultElevation = 8.dp,
                                pressedElevation = 3.dp,
                            ),
                            modifier = Modifier
                                .size(60.dp)
                                .testTag("floating_start_fab"),
                        ) {
                            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = if (uiState.hasActiveWorkout) Icons.Filled.FitnessCenter else Icons.Rounded.PlayArrow,
                                    contentDescription = if (uiState.hasActiveWorkout) "Resume workout" else "Start workout",
                                    modifier = Modifier.size(28.dp),
                                )
                                if (uiState.hasActiveWorkout) {
                                    Box(
                                        modifier = Modifier
                                            .align(Alignment.TopEnd)
                                            .padding(top = 10.dp, end = 10.dp)
                                            .size(9.dp)
                                            .clip(CircleShape)
                                            .background(MaterialTheme.colorScheme.onPrimary),
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
            }
        }
    }

    // Shared Exercise Detail Bottom Sheet (Pages 35-37)
    val inspectedEx = uiState.inspectedExercise
    if (uiState.showExerciseSheet && inspectedEx != null) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        GlassSheet(
            onDismissRequest = viewModel::closeExerciseSheet,
            sheetState = sheetState,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp)
                    .padding(bottom = 28.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End,
                ) {
                    IconButton(onClick = viewModel::closeExerciseSheet) {
                        Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                    }
                }
                androidx.compose.foundation.lazy.LazyColumn(
                    modifier = Modifier.fillMaxWidth(),
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(bottom = 24.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    // The lift being trained, from before its first set on: what hurts is told here, as in the web's lift sheet.
                    if ((uiState.activeOverlay == ActiveOverlay.WorkoutLogger || uiState.hasActiveWorkout) && inspectedEx.id == uiState.activeExercise.id) item {
                        androidx.compose.material3.OutlinedButton(
                            onClick = {
                                viewModel.closeExerciseSheet()
                                viewModel.openHurtSheet(true)
                            },
                            modifier = Modifier.fillMaxWidth().testTag("exercise_sheet_hurt_button"),
                        ) {
                            Icon(Icons.Filled.Healing, contentDescription = null, modifier = Modifier.size(18.dp))
                            androidx.compose.foundation.layout.Spacer(Modifier.width(8.dp))
                            Text("Something hurt?")
                        }
                    }
                    item {
                        ExerciseDetailContent(
                            exercise = inspectedEx,
                            recordProfile = uiState.recordFor(inspectedEx),
                            selectedTab = uiState.exerciseSheetTab,
                            onSelectTab = viewModel::selectExerciseSheetTab,
                            onToggleFavorite = { viewModel.toggleExerciseFavorite(inspectedEx.id) },
                            strength = viewModel.engineStrength.collectAsStateWithLifecycle().value,
                            warmups = viewModel::warmups,
                            liftInfo = viewModel::liftInfo,
                            notes = viewModel.liftNotes.collectAsStateWithLifecycle().value?.takeIf { it.first == inspectedEx.id }?.second?.notes?.filter { it.showing }?.map { it.text }.orEmpty(),
                            trainingPrefs = uiState.trainingPrefs,
                            history = uiState.workoutHistory,
                            activeGym = uiState.activeGym,
                            extras = viewModel.liftExtras,
                            onSwapLift = {
                                viewModel.closeExerciseSheet()
                                viewModel.openSwapper(
                                    mode = SwapperMode.SwapInLogger,
                                    workoutExerciseId = inspectedEx.id,
                                    sourceExerciseId = inspectedEx.catalogId?.ifBlank { null } ?: inspectedEx.id,
                                    sourceExerciseName = inspectedEx.name,
                                )
                            },
                        )
                    }
                }
            }
        }
    }

    // Workout Logger Modal Sheets
    if (uiState.showLevelSheet) {
        LevelRemainingSetsSheet(
            exercise = uiState.activeExercise,
            targetLoad = uiState.levelTargetLoad,
            onAdjustTarget = viewModel::adjustLevelTarget,
            onSetExact = viewModel::setLevelTargetExact,
            onApply = viewModel::applyLevelRemainingSets,
            onDismiss = { viewModel.openLevelSheet(false) },
        )
    }

    if (uiState.showPinnedSetupSheet) {
        viewModel.liftNotes.collectAsStateWithLifecycle().value?.takeIf { it.first == uiState.activeExercise.id }?.let { (_, notes) ->
            LiftNotesSheet(uiState.activeExercise.name, notes, viewModel::saveNote, viewModel::deleteNote) { viewModel.openPinnedSetupSheet(false) }
        }
    }

    if (uiState.showAddSetSheet) {
        AddSetBlockSheet(
            exercise = uiState.activeExercise,
            gym = uiState.activeGym,
            onAddSet = { type, dropCount -> viewModel.addSetWithOptions(type, dropCount) },
            onDismiss = { viewModel.openAddSetSheet(false) },
        )
    }

    val setTypeTargetId = uiState.showSetTypeSheetForId
    val setTypeTarget = uiState.activeExercise.sets.find { it.id == setTypeTargetId }
    if (setTypeTarget != null) {
        SetTypeMenuSheet(
            exerciseName = uiState.activeExercise.name,
            set = setTypeTarget,
            onSelectType = { type -> viewModel.changeSetType(setTypeTarget.id, type) },
            onRemoveSet = if (setTypeTarget.isUserAdded && uiState.activeExercise.sets.size > 1) {
                { viewModel.removeUserAddedSet(setTypeTarget.id) }
            } else null,
            onDismiss = { viewModel.openSetTypeSheet(null) },
        )
    }

    if (uiState.showLineupSheet) {
        TodayLineupSheet(
            exercises = uiState.workoutExercises,
            activeIndex = uiState.activeExerciseIndex,
            onMoveExercise = viewModel::moveExerciseInLineup,
            onReorderExercise = viewModel::reorderExerciseInLineup,
            onSelectExercise = viewModel::selectWorkoutExercise,
            onAddExercise = {
                viewModel.openLineupSheet(false)
                viewModel.openSwapper(mode = SwapperMode.AddToLogger)
            },
            onSwapExercise = { ex ->
                viewModel.openLineupSheet(false)
                viewModel.openSwapper(
                    mode = SwapperMode.SwapInLogger,
                    workoutExerciseId = ex.id,
                                sourceExerciseId = ex.catalogId?.ifBlank { null } ?: ex.id,
                    sourceExerciseName = ex.name,
                )
            },
            onApplyShortSession = viewModel::applyShortSessionPlan,
            engineWorkout = uiState.engineWorkoutPlanId != null,
            preview = viewModel.sessionPreview.collectAsStateWithLifecycle().value,
            onSelectScale = { scale -> viewModel.updateTrainingPreferences { it.copy(effortScale = scale) } },
            onFinish = {
                viewModel.openLineupSheet(false)
                viewModel.openFinishEarlySheet(true)
            },
            onDismiss = { viewModel.openLineupSheet(false) },
        )
    }

    if (uiState.showHurtSheet) {
        SomethingHurtSheet(
            exerciseName = uiState.activeExercise.name,
            selectedPart = uiState.hurtBodyPart,
            selectedSeverity = uiState.hurtSeverity,
            selectedAction = uiState.hurtAction,
            lighterLbs = uiState.hurtLighterLbs,
            onSelect = { part, severity, action -> viewModel.selectHurtDetails(part, severity, action) },
            onLighter = viewModel::setHurtLighter,
            onSubmit = viewModel::submitHurtReport,
            onDismiss = { viewModel.openHurtSheet(false) },
        )
    }

    if (uiState.showFinishEarlySheet) {
        FinishEarlySheet(
            workoutTitle = uiState.workoutTitle,
            loggedSets = uiState.loggedSetsCount,
            totalSets = uiState.totalSetsCount,
            volumeLbs = uiState.totalVolumeMovedLbs,
            prCount = uiState.sessionRecapSummary.prCount,
            note = uiState.workoutNote,
            onNote = viewModel::setWorkoutNote,
            onKeepGoing = { viewModel.openFinishEarlySheet(false) },
            onSaveWorkout = viewModel::completeWorkoutToRecap,
        )
    }

    if (uiState.showBodyweightSheet) {
        val currentBw = uiState.bodyweightHistory.lastOrNull()?.weightLbs ?: uiState.bodyweightLbs.toFloat()
        LogBodyweightSheet(
            currentWeightLbs = currentBw,
            rollingAvgLbs = uiState.rollingBodyweightAvg,
            history = uiState.bodyweightHistory,
            onSave = viewModel::logBodyweight,
            onDismiss = { viewModel.openBodyweightSheet(false) },
        )
    }

    if (uiState.showAddInjurySheet) {
        AddInjurySheet(
            onSave = viewModel::addInjury,
            onDismiss = { viewModel.openAddInjurySheet(false) },
        )
    }

    if (uiState.showProgramSwitcherSheet) {
        ProgramSwitcherSheet(
            cycleAction = viewModel::cycleAction,
            uiState = uiState,
            onSwitchProgram = viewModel::switchProgram,
            onRefresh = viewModel::applyProgramRefresh,
            planReview = viewModel.planReview.collectAsStateWithLifecycle().value,
            onReview = viewModel::reviewPlanChange,
            onRestart = viewModel::restartProgram,
            onDuplicate = viewModel::duplicateProgram,
            flags = viewModel.programFlags.collectAsStateWithLifecycle().value.mapNotNull { f -> f.note?.let { f.planId to it } }.toMap(),
            onNewProgram = { viewModel.openNewProgramBuilder() },
            onBrowseTemplates = {
                viewModel.openProgramSwitcher(false)
                viewModel.openOverlay(ActiveOverlay.ProgramTemplates)
            },
            onChangeAnything = { viewModel.openHandProgram(edit = true) },
            onDelete = viewModel::deleteProgram,
            onDismiss = { viewModel.openProgramSwitcher(false) },
        )
    }

    val swapperState = uiState.swapperState
    if (swapperState != null) {
        ContextualSwapperSheet(
            state = swapperState,
            activeGym = uiState.activeGym,
            onQueryChange = viewModel::updateSwapperQuery,
            onToggleOnlyInGym = viewModel::toggleSwapperOnlyInGym,
            onToggleBenchAngle = viewModel::toggleSwapperBenchAngle,
            onToggleAttachment = viewModel::toggleSwapperAttachment,
            onToggleEquipment = viewModel::toggleSwapperEquipment,
            onSelectExercise = viewModel::applySwapSelection,
            onDismiss = viewModel::closeSwapper,
            bannedIds = uiState.bannedExerciseIds,
            engineChoices = viewModel.swapChoices.collectAsStateWithLifecycle().value,
            onSelectEngineOption = viewModel::applyEngineSwap,
            customLifts = viewModel.customLifts.collectAsStateWithLifecycle().value,
            onAddCustom = viewModel::addCustomLift,
            onCreateCustom = viewModel::createCustomLift,
        )
    }
}

@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
private fun MainTabHost(
    uiState: PursuitUiState,
    viewModel: PursuitViewModel,
    sharedTransitionScope: SharedTransitionScope,
    overlayAnimatedScope: AnimatedContentScope,
    modifier: Modifier = Modifier,
) {
    val motion = LocalPursuitMotion.current
    AnimatedContent(
        targetState = uiState.activeTab,
        modifier = modifier,
        transitionSpec = {
            if (motion.comfortMode) {
                fadeIn(tween(80)) togetherWith fadeOut(tween(80))
            } else {
                val forward = targetState.ordinal >= initialState.ordinal
                (slideInHorizontally(motion.defaultSpatial()) { w -> if (forward) w / 10 else -w / 10 } + fadeIn(motion.effects())) togetherWith
                    (slideOutHorizontally(motion.fastSpatial()) { w -> if (forward) -w / 12 else w / 12 } + fadeOut(motion.effects()))
            }
        },
        label = "mainTabTransition",
    ) { activeTab ->
        when (activeTab) {
            AppTab.Today -> {
                val engineToday by viewModel.engineToday.collectAsStateWithLifecycle()
                TodayScreen(
                    uiState = uiState.forToday(engineToday),
                    blockDone = uiState.engineCoach(viewModel.engineCoach.collectAsStateWithLifecycle().value)?.let { it.auto && it.blockDone } == true,
                    engineProblem = { EngineProblemCard(viewModel.engineStatus.collectAsStateWithLifecycle().value, viewModel.engineRetrying.collectAsStateWithLifecycle().value, viewModel::retryEngine, viewModel::notice) },
                    onStartWorkout = { viewModel.startWorkoutFromToday(engineToday) },
                    onOpenSearch = { viewModel.openOverlay(ActiveOverlay.Search) },
                    onOpenCoach = { viewModel.openOverlay(ActiveOverlay.Coach) },
                    onOpenCoachReview = { viewModel.openOverlay(ActiveOverlay.CoachReview) },
                    onSelectMood = viewModel::selectMood,
                    feel = engineToday?.feel?.takeIf { uiState.enginePlans[uiState.activeProgramId] != null },
                    insight = engineToday?.insight?.takeIf { uiState.enginePlans[uiState.activeProgramId] != null },
                    todayPlan = engineToday?.todayPlan?.takeIf { uiState.enginePlans[uiState.activeProgramId] != null && !uiState.hasActiveWorkout },
                    engineOver = engineToday?.over?.takeIf { uiState.enginePlans[uiState.activeProgramId] != null },
                    onToggleOutline = viewModel::toggleOutlineExpanded,
                    preview = viewModel.sessionPreview.collectAsStateWithLifecycle().value.takeIf { uiState.enginePlans[uiState.activeProgramId] != null && (!uiState.hasActiveWorkout || uiState.engineWorkoutPlanId != null && uiState.workoutMinutes == null) },
                    building = viewModel.engineBuilding.collectAsStateWithLifecycle().value == uiState.activeProgramId && uiState.hasProgram && !uiState.hasActiveWorkout,
                    coachStatus = uiState.engineCoach(viewModel.engineCoach.collectAsStateWithLifecycle().value)?.status,
                    onStartShorter = { minutes -> viewModel.startWorkoutFromToday(engineToday, minutes) },
                    onDiscard = viewModel::discardWorkout,
                    onSwap = { ex -> viewModel.openSwapper(SwapperMode.SwapInPreview, sourceExerciseName = ex.name, workoutExerciseId = ex.slotId) },
                    onNoticeAction = viewModel::performSnackbarAction,
                    outline = engineToday?.outline?.takeIf { uiState.enginePlans[uiState.activeProgramId] != null && !uiState.hasActiveWorkout }.orEmpty(),
                    onQuickWorkout = viewModel::startQuickWorkout,
                    onBuildProgram = { viewModel.openNewProgramBuilder() },
                    onOpenTemplates = { viewModel.openOverlay(ActiveOverlay.ProgramTemplates) },
                    onNavigateToPlan = { viewModel.selectTab(AppTab.Plan) },
                    onInspectExercise = { viewModel.openExerciseSheet(it, 0) },
                    sharedTransitionScope = sharedTransitionScope,
                    animatedContentScope = overlayAnimatedScope,
                )
            }

            AppTab.Plan -> PlanScreen(
                uiState = uiState,
                engineWeeks = uiState.engineWeeks(viewModel.engineWeeks.collectAsStateWithLifecycle().value),
                schedule = uiState.engineSchedule(viewModel.engineSchedule.collectAsStateWithLifecycle().value),
                onOpenSchedule = { viewModel.openOverlay(ActiveOverlay.Schedule) },
                onSelectWeek = viewModel::selectWeek,
                onSelectPlanDay = viewModel::selectPlanDay,
                onStartWorkout = { viewModel.startWorkoutFromToday(viewModel.engineToday.value) },
                onOpenProgramEditor = viewModel::openProgramEditor,
                onOpenCoachReview = { viewModel.openOverlay(ActiveOverlay.CoachReview) },
                onOpenProgramSwitcher = { viewModel.openProgramSwitcher(true) },
                onOpenProgramBuilder = { viewModel.openNewProgramBuilder() },
                onOpenTemplates = { viewModel.openOverlay(ActiveOverlay.ProgramTemplates) },
                programDetail = viewModel::programDetail,
                ownLifts = viewModel.ownLiftHost,
                onOwnLiftSaved = { viewModel.notice(it) },
            )

            AppTab.Progress -> ProgressScreen(
                uiState = uiState,
                strength = viewModel.engineStrength.collectAsStateWithLifecycle().value,
                engineWeeks = uiState.engineWeeks(viewModel.engineWeeks.collectAsStateWithLifecycle().value),
                onSelectSubTab = viewModel::selectProgressSubTab,
                onSelectPrFilter = viewModel::selectPrFilterType,
                onOpenBodyweightSheet = { viewModel.openBodyweightSheet(true) },
                measurements = viewModel.measurements.collectAsStateWithLifecycle().value,
                onLoadMeasurements = viewModel::loadMeasurements,
                onLogMeasurement = viewModel::logMeasurement,
                onRemoveMeasurement = viewModel::removeMeasurement,
                onOpenStrengthStandards = { viewModel.openOverlay(ActiveOverlay.StrengthStandards) },
                onInspectExercise = { viewModel.openExerciseSheet(it, 1) },
                muscleMap = viewModel.muscleMap.collectAsStateWithLifecycle().value,
                onLoadMuscleMap = viewModel::loadMuscleMap,
                onOpenLift = viewModel::openEngineLift,
                onOpenHistory = { viewModel.openOverlay(ActiveOverlay.WorkoutHistory) },
                photos = viewModel.photos.collectAsStateWithLifecycle().value,
                photoActions = viewModel.photoActions,
            )

            AppTab.Exercises -> ExercisesScreen(
                uiState = uiState,
                strength = viewModel.engineStrength.collectAsStateWithLifecycle().value,
                warmups = viewModel::warmups,
                liftInfo = viewModel::liftInfo,
                extras = viewModel.liftExtras,
                onSearchChanged = viewModel::updateExerciseSearch,
                onClearSearch = viewModel::clearExerciseSearch,
                onSelectCategory = viewModel::selectExerciseCategory,
                onSelectBenchFilter = viewModel::setExerciseBenchFilter,
                onSelectAttachmentFilter = viewModel::setExerciseAttachmentFilter,
                onToggleOnlyInGym = viewModel::toggleExerciseOnlyInGym,
                onToggleFavorite = viewModel::toggleExerciseFavorite,
                onSelectExercise = { id, inline ->
                    if (inline) viewModel.selectExerciseInline(id)
                    else viewModel.openExerciseSheet(id, 0)
                },
                onSelectDetailTab = viewModel::selectExerciseSheetTab,
                onSwapLift = { ex ->
                    viewModel.openSwapper(
                        mode = SwapperMode.SwapInLogger,
                        workoutExerciseId = ex.id,
                                sourceExerciseId = ex.catalogId?.ifBlank { null } ?: ex.id,
                        sourceExerciseName = ex.name,
                    )
                },
            )

            AppTab.You -> {
            var termsOpen by remember { mutableStateOf(false) }
            if (termsOpen) TrainingTermsSheet { termsOpen = false }
            YouScreen(
                uiState = uiState,
                strength = viewModel.engineStrength.collectAsStateWithLifecycle().value,
                you = viewModel.engineYou.collectAsStateWithLifecycle().value,
                onOpenSettings = { viewModel.openOverlay(ActiveOverlay.Settings) },
                onOpenGyms = { viewModel.openOverlay(ActiveOverlay.GymsAndEquipment) },
                onOpenTools = { viewModel.openOverlay(ActiveOverlay.Tools) },
                onOpenTerms = { termsOpen = true },
                onOpenStrengthStandards = { viewModel.openOverlay(ActiveOverlay.StrengthStandards) },
                onOpenInjuryJournal = { viewModel.openOverlay(ActiveOverlay.InjuryJournal) },
                onLogBodyweight = { viewModel.openBodyweightSheet(true) },
                onOpenHistory = { viewModel.openOverlay(ActiveOverlay.WorkoutHistory) },
            )
            }
        }
    }
}

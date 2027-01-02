// Pursuit Iron — viewmodel/PursuitViewModel.kt
//
// The app's single view model. Owns PursuitUiState and every user action.
//
// State is saved by data/StateStore.kt. Programs, sessions and records of training
// also live in the shared engine (engine/); see native/ENGINE-MAP.md.

package io.github.extracteddeath.pursuitiron.viewmodel

import iron.shared.banLift
import iron.shared.discardEditorDraft
import iron.shared.editorDraftChanges
import iron.shared.rebaseEditorDraft
import iron.shared.reviewEditorDraft
import iron.shared.saveEditorDraft
import iron.shared.startEditorDraft
import iron.shared.undoEditorDraft
import iron.shared.bannedLifts
import iron.shared.programLiftFlags
import iron.shared.creationSwapOptions
import iron.shared.swapOptions
import iron.shared.liftRecords
import iron.shared.injuries
import iron.shared.protectLift
import iron.shared.reportInjury
import iron.shared.resolveInjury
import iron.shared.handLift
import iron.shared.handGuidance
import iron.shared.sekuFit
import iron.shared.handProgramDraft
import iron.shared.removePlan
import iron.shared.reviewHandProgram
import iron.shared.saveHandProgram
import iron.shared.undoRemovePlan
import iron.shared.checkIn
import iron.shared.createCustomLift
import iron.shared.customLifts
import iron.shared.setBlockFocus
import iron.shared.deleteLiftNote
import iron.shared.liftInfo
import iron.shared.importHistoryFile
import iron.shared.importedWorkouts
import iron.shared.latestWorkoutId
import iron.shared.liftGoal
import iron.shared.liftMachines
import iron.shared.liftNotes
import iron.shared.readHistoryFile
import iron.shared.removeLiftMachine
import iron.shared.saveLiftGoal
import iron.shared.saveLiftMachine
import iron.shared.saveWorkoutNote
import iron.shared.useLiftMachine
import iron.shared.muscleMap
import iron.shared.saveLiftNote
import iron.shared.recap
import iron.shared.changeProgression
import iron.shared.programEditor
import iron.shared.programLiftMoves
import iron.shared.programPairOptions
import iron.shared.programSwapOptions
import iron.shared.progressionOptions
import io.github.extracteddeath.pursuitiron.engine.slotId
import io.github.extracteddeath.pursuitiron.engine.engineLiftId
import iron.shared.previewWorkout
import iron.shared.recordWorkout
import iron.shared.registerHostGym
import iron.shared.reconstructPlan
import iron.shared.reviewPlanChange
import iron.shared.selectPlan
import iron.shared.undoPlanChange
import io.github.extracteddeath.pursuitiron.engine.withEngineToday
import iron.shared.catalog
import iron.shared.createProgram
import iron.shared.fitGymGear
import iron.shared.answerDraft
import iron.shared.changeSchedule
import iron.shared.coach
import iron.shared.draftNextBlock
import iron.shared.focusNextBlock
import iron.shared.logMeasurement
import iron.shared.measurements
import iron.shared.liftChoices
import iron.shared.previewProgram
import iron.shared.cycleReview
import iron.shared.splitChoices
import iron.shared.setWorkoutReviews
import iron.shared.useAdvice
import iron.shared.workoutAdvice
import iron.shared.workoutReviews
import iron.shared.discardLive
import iron.shared.finishLive
import iron.shared.liveSwapOptions
import iron.shared.startLive
import iron.shared.liveWorkout
import iron.shared.removeMeasurement
import iron.shared.setRecords
import iron.shared.planWeeks
import iron.shared.youStats
import iron.shared.programDetail
import iron.shared.ownLifts
import iron.shared.barbellLimitNote
import iron.shared.ownLiftOptions
import iron.shared.reviewOwnLift
import iron.shared.addOwnLift
import iron.shared.removeOwnLift
import iron.shared.schedule
import iron.shared.setAutoCoach
import iron.shared.setCoachPermission
import iron.shared.setCoachProposalSize
import iron.shared.undoCoachDecision
import iron.shared.strength
import iron.shared.sessionPreview
import iron.shared.swapTodayLift
import iron.shared.autoBackupPlan
import iron.shared.previewMuscleSets
import iron.shared.trainingTerms
import iron.shared.warmups
import iron.shared.syncProfile
import io.github.extracteddeath.pursuitiron.engine.lifterDetails
import io.github.extracteddeath.pursuitiron.engine.keeping
import io.github.extracteddeath.pursuitiron.engine.engineCoach
import io.github.extracteddeath.pursuitiron.engine.withCoachMode
import kotlinx.coroutines.flow.first
import iron.shared.today
import kotlin.math.roundToInt
import iron.shared.trainToday


import io.github.extracteddeath.pursuitiron.model.ProgramSplit
import io.github.extracteddeath.pursuitiron.model.DraftLiftSwap
import io.github.extracteddeath.pursuitiron.model.ProgramOperations

import io.github.extracteddeath.pursuitiron.data.BackupException

import android.net.Uri

import android.content.ContentResolver

import kotlinx.serialization.Serializable

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import io.github.extracteddeath.pursuitiron.data.ProgressPhoto
import io.github.extracteddeath.pursuitiron.data.ProgressPhotos
import io.github.extracteddeath.pursuitiron.data.StateStore
import io.github.extracteddeath.pursuitiron.model.SnapshotColors
import io.github.extracteddeath.pursuitiron.model.SnapshotSource
import io.github.extracteddeath.pursuitiron.model.TodaySnapshot
import io.github.extracteddeath.pursuitiron.model.RestClock
import io.github.extracteddeath.pursuitiron.platform.RestTimer
import io.github.extracteddeath.pursuitiron.platform.TodaySnapshots
import io.github.extracteddeath.pursuitiron.model.CompletedWorkout
import io.github.extracteddeath.pursuitiron.model.WorkoutHistory
import io.github.extracteddeath.pursuitiron.model.todayLabel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import androidx.lifecycle.viewModelScope
import io.github.extracteddeath.pursuitiron.model.ActiveOverlay
import io.github.extracteddeath.pursuitiron.model.AmplifierStatus
import io.github.extracteddeath.pursuitiron.model.AppTab
import io.github.extracteddeath.pursuitiron.model.BarbellLimit
import io.github.extracteddeath.pursuitiron.model.BarWeightConfig
import io.github.extracteddeath.pursuitiron.model.BenchAngle
import io.github.extracteddeath.pursuitiron.model.BodyweightEntry
import io.github.extracteddeath.pursuitiron.model.BuilderDraft
import io.github.extracteddeath.pursuitiron.model.CableAttachment
import io.github.extracteddeath.pursuitiron.model.CatalogExercise
import io.github.extracteddeath.pursuitiron.model.ContextualSwapEngine
import io.github.extracteddeath.pursuitiron.model.CyclePhase
import io.github.extracteddeath.pursuitiron.model.DropStage
import io.github.extracteddeath.pursuitiron.model.DumbbellInventory
import io.github.extracteddeath.pursuitiron.model.ShortSession
import io.github.extracteddeath.pursuitiron.model.EngineEvaluation
import io.github.extracteddeath.pursuitiron.model.EquipmentType
import io.github.extracteddeath.pursuitiron.model.ExerciseCatalog
import io.github.extracteddeath.pursuitiron.model.ProgressionEngine
import io.github.extracteddeath.pursuitiron.model.RewriteEngineRules
import io.github.extracteddeath.pursuitiron.model.ExerciseCategory
import io.github.extracteddeath.pursuitiron.model.ExerciseSet
import io.github.extracteddeath.pursuitiron.model.GymProfile
import io.github.extracteddeath.pursuitiron.model.GymType
import io.github.extracteddeath.pursuitiron.model.InjuryEntry
import io.github.extracteddeath.pursuitiron.model.LiftRecordProfile
import io.github.extracteddeath.pursuitiron.model.MachineToggleItem
import io.github.extracteddeath.pursuitiron.model.PlanDayItem
import io.github.extracteddeath.pursuitiron.model.PrEvent
import io.github.extracteddeath.pursuitiron.model.PrRecordEngine
import io.github.extracteddeath.pursuitiron.model.PrType
import io.github.extracteddeath.pursuitiron.model.ProgramCatalog
import io.github.extracteddeath.pursuitiron.model.ProgramDayDraft
import io.github.extracteddeath.pursuitiron.model.ProgramMode
import io.github.extracteddeath.pursuitiron.model.ProgressSubTab
import io.github.extracteddeath.pursuitiron.model.ProgressionMethod
import io.github.extracteddeath.pursuitiron.model.StartingGyms
import io.github.extracteddeath.pursuitiron.model.ReadinessMood
import io.github.extracteddeath.pursuitiron.model.RirDrift
import io.github.extracteddeath.pursuitiron.model.SessionRecapSummary
import io.github.extracteddeath.pursuitiron.model.SetType
import io.github.extracteddeath.pursuitiron.model.ToolsTab
import io.github.extracteddeath.pursuitiron.model.TrainingGoal
import io.github.extracteddeath.pursuitiron.model.TrainingPreferences
import io.github.extracteddeath.pursuitiron.model.TrainingProgram
import io.github.extracteddeath.pursuitiron.model.TrainingVolume
import io.github.extracteddeath.pursuitiron.model.UserProfile
import io.github.extracteddeath.pursuitiron.model.WeekDayCell
import io.github.extracteddeath.pursuitiron.model.WeightUnit
import io.github.extracteddeath.pursuitiron.model.LiveSessionMetrics
import io.github.extracteddeath.pursuitiron.model.SparklineSeriesInfo
import io.github.extracteddeath.pursuitiron.model.SupersetPartnerInfo
import io.github.extracteddeath.pursuitiron.model.WorkoutEffort
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import io.github.extracteddeath.pursuitiron.model.WorkoutFocusEngine
import io.github.extracteddeath.pursuitiron.model.formatRestDuration
import io.github.extracteddeath.pursuitiron.model.needsWeight
import io.github.extracteddeath.pursuitiron.ui.theme.ThemePalette
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

@Serializable
data class SnackbarNotice(
    val id: Long,
    val message: String,
    val actionLabel: String? = null,
)

enum class SwapperMode {
    SwapInLogger,
    AddToLogger,
    /** Before the workout starts, for that workout only. */
    SwapInPreview,
}

@Serializable
data class SwapperSheetState(
    // A sheet saved by an older build in a mode that is gone reads back as a logger swap, and restore closes it anyway.
    val mode: SwapperMode = SwapperMode.SwapInLogger,
    val sourceExerciseId: String? = null,
    val sourceExerciseName: String? = null,
    val editorExerciseId: String? = null,
    /** The lift of the workout to swap; null is the active one. */
    val workoutExerciseId: String? = null,
    /** The workout is the engine's, or a quick one: a swap in it is for today, and the program changes on its own page. */
    val todayOnly: Boolean = false,
    val query: String = "",
    val onlyInGym: Boolean = false,
    val selectedBenchAngles: Set<BenchAngle> = emptySet(),
    val selectedAttachments: Set<CableAttachment> = emptySet(),
    val selectedEquipment: Set<EquipmentType> = emptySet(),
)

@Serializable
data class PrCelebrationEvent(
    val id: Long,
    val liftName: String,
    val badgeText: String,
    val valueLabel: String,
)

/** Engine operations owed to a program: run on sourceProgramId's engine plan, in order. */
@kotlinx.serialization.Serializable
data class PendingEngineOps(val sourceProgramId: String, val operations: List<String>)

@Serializable
data class PursuitUiState(
    // Onboarding & Profile
    val hasCompletedOnboarding: Boolean = false,
    val onboardingStep: Int = 0,
    val userProfile: UserProfile = UserProfile(),
    // Programs, Cycles & Templates
    val savedPrograms: List<TrainingProgram> = emptyList(),
    val activeProgramId: String = "",
    // Programs that also exist in the shared engine: native program id → engine
    // plan id. Today draws the engine's program only for a linked program.
    val enginePlans: Map<String, String> = emptyMap(),
    // Set when the workout in the logger is the engine's next session (started
    // from Today on a linked program): finishing records it in the engine too.
    val engineWorkoutPlanId: String? = null,
    /** How the engine's workout still has to end ("finish" or "discard") when the app closed before it did. */
    val engineOwes: String? = null,
    // Engine actions a linked program still owes: a restart or refresh made
    // while it wasn't active, or a duplicate of a linked program. They run in
    // the engine when the program becomes active (the engine acts on its
    // selected plan), so Today never shows another program's week.
    val enginePending: Map<String, PendingEngineOps> = emptyMap(),
    /** Programs the engine turned down, so opening the app doesn't try them again. */
    val engineRefused: Set<String> = emptySet(),
    /** The program being written by hand, kept until it is saved or started over. */
    val handDraft: iron.shared.HandDraft? = null,
    val builderDraft: BuilderDraft = BuilderDraft(),
    val showProgramSwitcherSheet: Boolean = false,
    val templateFilterGoal: TrainingGoal? = null,
    // Navigation & Theme
    val activeTab: AppTab = AppTab.Today,
    val activeOverlay: ActiveOverlay = ActiveOverlay.None,
    val isDarkTheme: Boolean = true,
    val themePalette: ThemePalette = ThemePalette.Lime,
    val comfortMotion: Boolean = false,
    val keepScreenOn: Boolean = true,
    // Suggestions during a workout. The active program's own answers when the engine has it.
    val nextSetCoaching: Boolean = true,
    val lighterWeights: Boolean = false,
    val adaptiveRest: Boolean = false,
    val stepperWeightEntry: Boolean = true,
    val trainingPrefs: TrainingPreferences = TrainingPreferences(),
    /** One notification on a workout day, at reminderMinute (minutes after midnight). */
    val workoutReminder: Boolean = false,
    val reminderMinute: Int = 12 * 60,
    /** Set only on what Today draws, when the engine says today is a rest day. */
    val isRestDayPreview: Boolean = false,
    /** The time the workout under way was shortened to; null for all of it. */
    val workoutMinutes: Int? = null,
    /** A progression change chosen mid-workout; the engine takes it once the workout is over. */
    val pendingProgression: iron.shared.ProgressionChange? = null,
    val selectedMood: ReadinessMood = ReadinessMood.Normal,
    val outlineExpanded: Boolean = true,
    /** The engine's days for this week; empty means the logged workouts say (WorkoutHistory.weekStrip). */
    val weekStrip: List<WeekDayCell> = emptyList(),
    // Plan tab
    val selectedWeek: Int = 5,
    val planDays: List<PlanDayItem> = emptyList(),
    val selectedPlanDayId: String = "",
    // Program Editor
    val programBlockTab: Int = 0, // 0 = Block 3 current, 1 = Block 4 draft
    val programDayDrafts: List<ProgramDayDraft> = emptyList(),
    val selectedEditorDayId: String = "",
    val expandedEditorExerciseId: String? = null,
    val progressionPickerExerciseId: String? = null,
    val programDirty: Boolean = false,
    // Gyms & Equipment
    val gyms: List<GymProfile> = StartingGyms.all,
    val activeGymId: String = "home",
    // Progress tab
    val progressSubTab: ProgressSubTab = ProgressSubTab.Overview,
    // Exercises tab
    val exerciseSearchQuery: String = "",
    val exerciseCategory: ExerciseCategory = ExerciseCategory.All,
    val selectedExerciseDetailId: String? = null,
    val showExerciseSheet: Boolean = false,
    val exerciseSheetTab: Int = 0,
    // Workout Logger state
    val workoutTitle: String = "Workout",
    val workoutExercises: List<WorkoutExercise> = emptyList(),
    val activeExerciseIndex: Int = 0,
    val activeSetIndex: Int = 0,
    val showLastInsteadOfTarget: Boolean = false,
    val warmupsExpanded: Boolean = false,
    val setupChipExpanded: Boolean = false,
    val cueChipExpanded: Boolean = false,
    val workoutClockSeconds: Int = 0,
    val isWorkoutPaused: Boolean = false,
    val showResetTimerDialog: Boolean = false,
    val showAddSetSheet: Boolean = false,
    val restSecondsRemaining: Int = 165,
    val restTotalSeconds: Int = 165,
    val isRestRunning: Boolean = false,
    val restPillVisible: Boolean = true,
    val restPillExpanded: Boolean = false,
    val restNotificationAsked: Boolean = false,
    val sparklineExpanded: Boolean = false,
    val activeRestPauseSetId: String? = null,
    val restPauseDurationSec: Int = 15,
    val restPauseSecondsRemaining: Int = 0,
    val isRestPauseTimerRunning: Boolean = false,
    val activeExerciseRestBonusSec: Map<String, Int> = emptyMap(),
    val supersetTransitionNote: String? = null,
    val targetWhyExpanded: Boolean = false,
    val showProgressionRulesSheet: Boolean = false,
    val showCalculatorsSheetForSetId: String? = null,
    val showLevelSheet: Boolean = false,
    val levelTargetLoad: Int = 220,
    val showPinnedSetupSheet: Boolean = false,
    val showSetTypeSheetForId: String? = null,
    val showLineupSheet: Boolean = false,
    val showHurtSheet: Boolean = false,
    val showFinishEarlySheet: Boolean = false,
    val hurtBodyPart: String = "Knee",
    val hurtSeverity: String = "Mild",
    val hurtAction: String = "Fewer sets",
    /** The weight for the rest of the lift, for Lighter today. */
    val hurtLighterLbs: Int? = null,
    val workoutEffort: WorkoutEffort = WorkoutEffort.Right,
    /** The note on the workout under way, written on the Finish sheet. */
    val workoutNote: String = "",
    // Coach & Decision History
    // Tools & Search & Injuries
    val toolsTab: ToolsTab = ToolsTab.Plates,
    val toolsTargetLoadText: Int = 255,
    val toolsBarWeight: Int = 45,
    val oneRmTestWeight: Int = 240,
    val oneRmTestReps: Int = 8,
    val searchQuery: String = "",
    val searchFilter: String = "All",
    val injuries: List<InjuryEntry> = emptyList(),
    val showAddInjurySheet: Boolean = false,
    /** True once the lifter has given sex, age and experience; until then the profile holds only starting values. */
    val profileKnown: Boolean = false,
    val bodyweightLbs: Int = 180,
    val bodyweightHistory: List<BodyweightEntry> = emptyList(),
    val showBodyweightSheet: Boolean = false,
    // PR Engine & Records
    val recordProfiles: Map<String, LiftRecordProfile> = emptyMap(),
    /** Each lift's records from the engine's saved workouts, by catalog id; these win over the phone's own. */
    val engineRecords: Map<String, LiftRecordProfile> = emptyMap(),
    val prEvents: List<PrEvent> = emptyList(),
    val prFilterType: PrType? = null,
    // Contextual Swapper & Library Filters
    val swapperState: SwapperSheetState? = null,
    val favoriteExerciseIds: Set<String> = emptySet(),
    val exerciseBenchFilter: BenchAngle? = null,
    val exerciseAttachmentFilter: CableAttachment? = null,
    val exerciseOnlyInGym: Boolean = false,
    // Global Bans & Pinned Notes
    val bannedExerciseIds: Set<String> = emptySet(),
    val pinnedSetupNotes: Map<String, String> = emptyMap(),
    val prCelebrationEvent: PrCelebrationEvent? = null,
    // Snackbar Undo queue
    val snackbarNotice: SnackbarNotice? = null,
    // Finished workouts, newest last. See model/WorkoutHistory.kt.
    val workoutHistory: List<CompletedWorkout> = emptyList(),
    /** Set when the current workout is first finished, so finishing twice updates one record. */
    val activeSessionId: String? = null,
) {
    val activeProgram: TrainingProgram
        get() = savedPrograms.find { it.id == activeProgramId } ?: savedPrograms.firstOrNull() ?: ProgramCatalog.noProgram

    val hasProgram: Boolean
        get() = savedPrograms.isNotEmpty()

    /** The records of this lift, built from logged workouts, or null before any. */
    fun recordFor(ex: WorkoutExercise): LiftRecordProfile? = PrRecordEngine.recordKey(ex.catalogId, ex.name, ex.id).let { engineRecords[it] ?: recordProfiles[it] }

    /** Records rebuilt from the workouts on file and the sets logged in the workout under way. */
    fun withRecords(): PursuitUiState = copy(
        recordProfiles = PrRecordEngine.recordsFrom(
            workoutHistory, if (activeSessionId != null && workoutHistory.any { it.id == activeSessionId }) emptyList() else workoutExercises,
        ),
    )

    val rollingBodyweightAvg: Float
        get() = if (bodyweightHistory.isEmpty()) bodyweightLbs.toFloat()
        else bodyweightHistory.takeLast(7).map { it.weightLbs }.average().toFloat()

    val liveSessionMetrics: LiveSessionMetrics
        get() = WorkoutFocusEngine.computeLiveSessionMetrics(
            exercises = workoutExercises,
            activeExercise = activeExercise,
            activeSet = activeExercise.sets.getOrNull(activeSetIndex),
            record = recordFor(activeExercise),
        )

    val activeSupersetPartner: SupersetPartnerInfo?
        get() = WorkoutFocusEngine.findSupersetPartner(workoutExercises, activeExerciseIndex)

    /** The workout under way is the engine's, so the program can't change until it ends. */
    val engineHasWorkout: Boolean get() = engineWorkoutPlanId != null && hasActiveWorkout && enginePlans[activeProgramId] == engineWorkoutPlanId

    /** A lift of a quick workout the engine holds: its weights and reps are the lifter's, and the engine records them. */
    fun isQuickLift(exercise: WorkoutExercise) = isQuickWorkout && exercise.catalogId != null

    /** A quick workout: outside the program, and in the engine from its first logged set, as on the web. */
    val isQuickWorkout: Boolean get() = engineWorkoutPlanId == null && workoutTitle == QUICK_WORKOUT

    /** The engine planned this lift, so its weights, reps and progression are the engine's alone. */
    fun isEngineLift(exercise: WorkoutExercise) = engineWorkoutPlanId != null && ':' in exercise.id

    /** The engine's tip for the open lift, until its sets are done. */
    val activeTip: iron.shared.LoggerTip?
        get() = activeExercise.takeIf { ex -> isEngineLift(ex) && ex.sets.any { !it.isLogged } }?.tip


    val activeSparklineInfo: SparklineSeriesInfo
        get() {
            val e1rms = WorkoutHistory.sessionsFor(workoutHistory, activeExercise).reversed().map { it.topE1rm }
            return WorkoutFocusEngine.buildSparklineSeries(e1rms, recordFor(activeExercise))
        }

    /** The lift card's figures; every lift's targets and progression are the engine's, as on the web. */
    val activeEngineEvaluation: EngineEvaluation
        get() = ProgressionEngine.card(activeExercise, recordFor(activeExercise))

    val sessionRecapSummary: SessionRecapSummary
        get() {
            val allSets = workoutExercises.flatMap { it.sets }
            val logged = allSets.filter { it.isLogged }
            val volume = logged.sumOf { it.weightLbs * (it.reps + it.restPauseClusters.sum()) }
            val prs = logged.count { it.isPr }
            // Unrated sets still hold their goal, so they say nothing about effort.
            val drifts = logged.mapNotNull { s -> s.shownRir?.let { it - it.coerceIn(s.targetRirLow, s.targetRirHigh) } }
            val ampReps = workoutExercises.sumOf { ex ->
                val amp = ex.amplifier
                if (amp != null && amp.status == AmplifierStatus.Completed) amp.stages.sumOf { it.actualReps } else 0
            }
            return SessionRecapSummary(
                loggedSets = logged.size,
                totalSets = allSets.size,
                totalVolumeLbs = volume,
                prCount = prs,
                avgRirDrift = if (drifts.isEmpty()) null else drifts.average().toFloat(),
                ratedSets = drifts.size,
                amplifierEffectiveReps = ampReps,
            )
        }
    val activeGym: GymProfile
        get() = gyms.find { it.id == activeGymId } ?: gyms.first()

    val allTimePrCount: Int
        get() = prEvents.size

    val availableExercisesInGymCount: Int
        get() = ExerciseCatalog.availableCountInGym(activeGym)

    val allExercises: List<WorkoutExercise>
        get() {
            val activeByKey = workoutExercises.associateBy { it.name.lowercase() }
            val activeList = workoutExercises.map { ex ->
                val cat = ExerciseCatalog.findByIdOrName(ex.catalogId, ex.name)
                ex.copy(
                    isFavorite = ex.id in favoriteExerciseIds || (cat?.id in favoriteExerciseIds) || ex.isFavorite,
                    catalogId = ex.catalogId ?: ExerciseCatalog.sameLift(ex.name)?.id,
                    pattern = ex.pattern ?: cat?.pattern,
                    benchAngle = if (ex.benchAngle != BenchAngle.None) ex.benchAngle else cat?.benchAngle ?: BenchAngle.None,
                    attachment = if (ex.attachment != CableAttachment.None) ex.attachment else cat?.attachment ?: CableAttachment.None,
                    equipmentType = ex.equipmentType ?: cat?.equipment,
                )
            }
            val extraFromCatalog = ExerciseCatalog.asLibrary
                .filter { it.name.lowercase() !in activeByKey }
                .map { if (it.id in favoriteExerciseIds) it.copy(isFavorite = true) else it }
            return activeList + extraFromCatalog
        }

    val activeExercise: WorkoutExercise
        get() = workoutExercises.getOrNull(activeExerciseIndex) ?: workoutExercises.lastOrNull() ?: noExercise

    val totalSetsCount: Int
        get() = workoutExercises.sumOf { it.sets.size }

    val loggedSetsCount: Int
        get() = workoutExercises.sumOf { ex -> ex.sets.count { it.isLogged } }

    val hasActiveWorkout: Boolean
        get() = loggedSetsCount > 0

    val totalVolumeMovedLbs: Int
        get() = workoutExercises.sumOf { ex ->
            ex.sets.filter { it.isLogged }.sumOf { it.weightLbs * it.reps }
        }

    val inspectedExercise: WorkoutExercise?
        get() = allExercises.find { it.id == selectedExerciseDetailId }

    val selectedEditorDay: ProgramDayDraft
        get() = programDayDrafts.find { it.id == selectedEditorDayId } ?: programDayDrafts.firstOrNull() ?: ProgramDayDraft("", "", emptyList())

    val filteredLibraryExercises: List<WorkoutExercise>
        get() {
            val q = exerciseSearchQuery.trim()
            val found = if (q.isEmpty()) emptyMap() else ExerciseCatalog.search(q).withIndex().associate { (i, ex) -> ex.id to i }
            return allExercises.filter { ex ->
                val matchesCat = when (exerciseCategory) {
                    ExerciseCategory.All -> true
                    ExerciseCategory.Today -> ex.isToday
                    ExerciseCategory.Favorites -> ex.isFavorite
                    else -> ex.category == exerciseCategory
                }
                val matchesBench = exerciseBenchFilter == null || ex.benchAngle == exerciseBenchFilter
                val matchesAttachment = exerciseAttachmentFilter == null || ex.attachment == exerciseAttachmentFilter
                val matchesGym = !exerciseOnlyInGym || run {
                    val cat = ExerciseCatalog.findByIdOrName(ex.catalogId, ex.name)
                    cat == null || ExerciseCatalog.isAvailableInGym(cat, activeGym)
                }
                // A lift of the lifter's own is found by its name.
                val matchesQuery = q.isEmpty() || ex.catalogId in found || ex.name.contains(q, ignoreCase = true)
                matchesCat && matchesBench && matchesAttachment && matchesGym && matchesQuery
                // As on the web: the best match, then today's lifts, favourites and names.
            }.sortedWith(compareBy({ found[it.catalogId] ?: 0 }, { !it.isToday }, { !it.isFavorite }, { it.name }))
        }
}

private const val QUICK_WORKOUT = "Quick workout"

/** The injury journal's places, as the web names them, by the engine's region. */
internal val INJURY_REGIONS = linkedMapOf(
    "Shoulder" to "shoulder", "Elbow" to "elbow", "Wrist" to "wrist", "Low back" to "lower_back", "Hip" to "hip", "Knee" to "knee",
    "Ankle" to "ankle", "Neck" to "neck", "Upper back" to "upper_back", "Chest" to "chest", "Core" to "core",
)
private val INJURY_IMPACT = mapOf("monitor" to "Keep training", "reduce" to "Fewer sets", "skip" to "Stop the lift")
private val INJURY_LOAD_WHY = mapOf(
    "INJURY_LOAD_REQUIRES_REDUCE_REPORT_NOT_STOP_OR_STRUCTURED" to "only for a fewer-sets report on an ordinary lift",
    "INJURY_LOAD_REQUIRES_UNCHANGED_LOWER_PENDING_WORK" to "the remaining sets were already changed",
    "INJURY_LOAD_MUST_BE_BELOW_LAST_ACTUAL" to "it must be below your last set",
    "INJURY_LOAD_REQUIRES_REGISTERED_ORDINARY_WORKOUT" to "not available in this kind of workout",
)
private fun words(code: String?) = (code ?: "refused").lowercase().replace('_', ' ')

@OptIn(FlowPreview::class)
class PursuitViewModel(application: Application) : AndroidViewModel(application) {
    private val store = StateStore(application)
    private val _uiState = MutableStateFlow(store.load() ?: freshState())
    val uiState: StateFlow<PursuitUiState> = _uiState.asStateFlow()

    // The shared engine (the web engine itself, run on the device). Screens move
    // onto it one at a time; this reports whether it started.
    private val _engineStatus = MutableStateFlow<io.github.extracteddeath.pursuitiron.engine.EngineStatus>(io.github.extracteddeath.pursuitiron.engine.EngineStatus.Starting)
    val engineStatus: StateFlow<io.github.extracteddeath.pursuitiron.engine.EngineStatus> = _engineStatus.asStateFlow()

    // Today from the engine (null until read). When the engine holds a program,
    // the Today screen draws it (engine/EngineToday.kt).
    private val _engineToday = MutableStateFlow<iron.shared.TodayView?>(null)
    val engineToday: StateFlow<iron.shared.TodayView?> = _engineToday.asStateFlow()

    // Every week of the engine's program, for Plan, Progress and Coach. Read
    // again whenever Today changes: a new program, a recorded workout.
    // Each program's lifts still to come that are banned or need gear the gym lacks, from the engine.
    private val _programFlags = MutableStateFlow<List<iron.shared.ProgramFlags>>(emptyList())
    val programFlags: StateFlow<List<iron.shared.ProgramFlags>> = _programFlags.asStateFlow()
    private var bansSynced = false
    private val _engineWeeks = MutableStateFlow<iron.shared.PlanWeeks?>(null)
    val engineWeeks: StateFlow<iron.shared.PlanWeeks?> = _engineWeeks.asStateFlow()

    private val _engineCoach = MutableStateFlow<iron.shared.CoachView?>(null)
    val engineCoach: StateFlow<iron.shared.CoachView?> = _engineCoach.asStateFlow()

    // The next block's draft on the review screen.
    private val _engineDraft = MutableStateFlow<io.github.extracteddeath.pursuitiron.engine.DraftState?>(null)
    val engineDraft: StateFlow<io.github.extracteddeath.pursuitiron.engine.DraftState?> = _engineDraft.asStateFlow()

    private val _engineSchedule = MutableStateFlow<iron.shared.ScheduleView?>(null)
    val engineSchedule: StateFlow<iron.shared.ScheduleView?> = _engineSchedule.asStateFlow()

    // The next workout's time, each lift's, and its 45, 30 and 20 minute versions.
    private val _sessionPreview = MutableStateFlow<iron.shared.SessionPreview?>(null)
    val sessionPreview: StateFlow<iron.shared.SessionPreview?> = _sessionPreview.asStateFlow()

    // What the program does next, once the engine has the finished workout. Null until then.
    private val _recapNext = MutableStateFlow<iron.shared.SessionPreview?>(null)
    val recapNext: StateFlow<iron.shared.SessionPreview?> = _recapNext.asStateFlow()

    // What the engine makes of the workout just finished. Null until it has it.
    private val _engineRecap = MutableStateFlow<iron.shared.Recap?>(null)
    val engineRecap: StateFlow<iron.shared.Recap?> = _engineRecap.asStateFlow()

    // The program the engine is building right now, if any. A large one takes a while on a phone.
    private val _engineBuilding = MutableStateFlow<String?>(null)
    val engineBuilding: StateFlow<String?> = _engineBuilding.asStateFlow()

    // Strength levels from the engine; null until it answers.
    private val _engineStrength = MutableStateFlow<iron.shared.StrengthView?>(null)
    val engineStrength: StateFlow<iron.shared.StrengthView?> = _engineStrength.asStateFlow()

    // The You screen's numbers from the engine, as the web shows them; null until it answers.
    private val _engineYou = MutableStateFlow<iron.shared.YouStats?>(null)
    val engineYou: StateFlow<iron.shared.YouStats?> = _engineYou.asStateFlow()

    // The lifter's own details, saved in the engine a moment after they settle.
    @OptIn(FlowPreview::class)
    private suspend fun followLifterDetails() {
        _uiState.map { it.lifterDetails() }.distinctUntilChanged().debounce(1_500).collect { details ->
            _engineStatus.first { it is io.github.extracteddeath.pursuitiron.engine.EngineStatus.Ready }
            if (runCatching { engine().syncProfile(details) }.getOrDefault(false)) refreshEngineToday()
        }
    }

    // What Start needs from the engine, worked out as soon as Today shows, so the
    // workout opens at once (Haiden, Dec 29: "The start workout button takes a
    // while to load").
    private class WorkoutTargets(
        val today: iron.shared.TodayView, val gym: io.github.extracteddeath.pursuitiron.model.GymProfile,
        val short: Map<String, iron.shared.PlannedLift>?, val preview: Map<String, iron.shared.PlannedLift>?, val lifts: Map<String, iron.shared.CatalogLift>,
    )
    @Volatile private var startAhead: WorkoutTargets? = null
    private suspend fun workoutTargets(today: iron.shared.TodayView, state: PursuitUiState, minutes: Int?): WorkoutTargets? = runCatching {
        val e = engineWithGym(state)
        val short = e.previewWorkout(minutes)
        WorkoutTargets(today, state.activeGym, short, short ?: if (minutes == null) null else e.previewWorkout(), e.catalog().associateBy { it.id })
    }.getOrNull()

    private suspend fun followEngineToday() {
        _engineToday.collect { today ->
            if (today != null) _engineStrength.value = runCatching { engine().strength() }.getOrNull()
            if (today != null) _engineYou.value = runCatching { engine().youStats() }.getOrNull()
            _sessionPreview.value = if (today?.program == null) null else runCatching { engine().sessionPreview(listOf(45, 30, 20)) }.getOrNull()
            startAhead = if (today?.program == null) null else workoutTargets(today, _uiState.value, null)
            _engineWeeks.value = if (today?.program == null) null else runCatching { engine().planWeeks() }.getOrNull()
            if (today != null) syncBans()
            _engineCoach.value = if (today?.program == null) null else runCatching { engine().coach() }.getOrNull()
            _uiState.update { it.withCoachMode(it.engineCoach(_engineCoach.value)) }
            if (today?.program != null) followReviews()
            _engineSchedule.value = if (today?.program == null) null else runCatching { engine().schedule() }.getOrNull()
        }
    }

    fun refreshEngineToday() {
        viewModelScope.launch(Dispatchers.Default) {
            if (_engineStatus.value !is io.github.extracteddeath.pursuitiron.engine.EngineStatus.Ready) return@launch
            runCatching { io.github.extracteddeath.pursuitiron.engine.EngineHost.get(getApplication()).today() }
                .onSuccess { today ->
                    _engineToday.value = today
                    refreshRecords()
                    // An answer counts for its own day only.
                    today.feel?.let { f -> _uiState.update { s -> s.copy(selectedMood = ReadinessMood.entries.find { it.engineId == f.chosen } ?: ReadinessMood.Normal) } }
                }
        }
    }

    // Builds the same program in the shared engine from the builder's choices
    // and links it to the native program, so Today shows the engine's program.
    // A program the engine can't build stays unlinked, and the notice says so.
    // [created] is the notice for the new program, [undo] its Undo.
    // Without [created] it says nothing: a program that was never sent before.
    private fun linkEngineProgram(programId: String, draft: BuilderDraft, created: String?, undo: (() -> Unit)? = null) {
        val builder = io.github.extracteddeath.pursuitiron.engine.EngineBuilder
        val state = _uiState.value
        val request = builder.request(draft, state.userProfile.experience)?.copy(nextSetCoaching = state.nextSetCoaching, lighterWeights = state.lighterWeights, adaptiveRest = state.adaptiveRest)
        val note = builder.refusal(draft)?.let { "Preview only: $it" } ?: builder.omission(draft)
        val undoLabel = if (undo == null) null else "Undo"
        if (created != null) postNotice(if (note == null) created else "$created. $note", undoLabel, undo)
        if (request == null) return
        // The engine answers later: say so only while this is still the active program.
        fun previewOnly(why: String = "The engine couldn't build this program.") {
            if (created != null && _uiState.value.activeProgramId == programId) {
                postNotice("$created. Preview only. $why", undoLabel, undo)
            }
        }
        _engineBuilding.value = programId
        viewModelScope.launch(Dispatchers.Default) {
            var why: String? = null
            runCatching {
                // Built for the gym that was active when the lifter pressed Create.
                val engine = engineWithGym(state)
                why = engine.createProgram(fitted(engine, request, state))?.message
                if (why != null) null
                else {
                    // The days picked in the builder. If the engine can't use them, sessions run in order.
                    val c = draft.constraints
                    if (!c.flexibleSchedule) engine.changeSchedule(iron.shared.ScheduleChoice.Weekdays(c.trainingWeekdays.map { it - 1 }.toSet()))
                    engine.today()
                }
            }.onSuccess { today ->
                val planId = today?.program?.planId
                if (planId == null) {
                    _uiState.update { it.copy(engineRefused = it.engineRefused + programId) }
                    return@onSuccess why?.let(::previewOnly) ?: previewOnly()
                }
                _uiState.update { it.copy(enginePlans = it.enginePlans + (programId to planId)) }
                _engineToday.value = today
            }.onFailure { previewOnly() }
            _engineBuilding.update { if (it == programId) null else it }
        }
    }

    // The builder's choices with only the lifts and gear the gym has, and none the lifter banned.
    private suspend fun fitted(engine: iron.shared.SharedEngine, request: iron.shared.BuilderRequest, state: PursuitUiState) =
        io.github.extracteddeath.pursuitiron.engine.EngineGym.fit(
            state.activeGym, engine.fitGymGear(io.github.extracteddeath.pursuitiron.model.GymGear.of(state.activeGym)), engine.catalog(),
        ).let { request.copy(equipment = it.equipment, excludedExerciseIds = (it.excludedExerciseIds + state.bannedExerciseIds.mapNotNull { id -> ExerciseCatalog.findByIdOrName(id)?.id }).distinct()) }

    // The builder's last step: the engine's program for the choices as they stand.
    private val _planPreview = MutableStateFlow<io.github.extracteddeath.pursuitiron.engine.PreviewState>(io.github.extracteddeath.pursuitiron.engine.PreviewState.Checking)
    val planPreview: StateFlow<io.github.extracteddeath.pursuitiron.engine.PreviewState> = _planPreview.asStateFlow()
    private var previewJob: Job? = null

    // The split and main lift steps, asked again after each change.
    private val _builderGuide = MutableStateFlow<io.github.extracteddeath.pursuitiron.engine.BuilderGuide?>(null)
    val builderGuide: StateFlow<io.github.extracteddeath.pursuitiron.engine.BuilderGuide?> = _builderGuide.asStateFlow()
    private var guideJob: Job? = null

    fun guideBuilder() {
        val state = _uiState.value
        val draft = state.builderDraft
        guideJob?.cancel()
        guideJob = viewModelScope.launch(Dispatchers.Default) {
            val guide = runCatching {
                val engine = engineWithGym(state)
                val request = fitted(engine, io.github.extracteddeath.pursuitiron.engine.EngineBuilder.guide(draft, state.userProfile.experience), state)
                io.github.extracteddeath.pursuitiron.engine.BuilderGuide(engine.splitChoices(request), engine.liftChoices(request))
            }.getOrNull()
            if (!isActive) return@launch
            _builderGuide.value = guide
            // Until the lifter picks a split, the best fit is chosen for them, as on the web.
            val best = guide?.splits?.firstOrNull()?.let { ProgramSplit.ofEngine(it.id) } ?: return@launch
            _uiState.update { s -> if (s.builderDraft != draft || draft.splitPicked || draft.split == best) s else s.copy(builderDraft = draft.copy(split = best)) }
        }
    }

    fun previewBuilder(keep: Boolean = false) {
        val state = _uiState.value
        val builder = io.github.extracteddeath.pursuitiron.engine.EngineBuilder
        val request = builder.request(state.builderDraft, state.userProfile.experience)
        previewJob?.cancel()
        if (request == null) {
            _planPreview.value = io.github.extracteddeath.pursuitiron.engine.PreviewState.None("${builder.refusal(state.builderDraft).orEmpty().replaceFirstChar { it.uppercase() }}. Go back and change it to get a full program.")
            return
        }
        // A swap keeps the program on screen while the engine makes it; any
        // other change checks every week again.
        val shown = _planPreview.value as? io.github.extracteddeath.pursuitiron.engine.PreviewState.Ready
        _planPreview.value = if (keep && shown != null) shown.copy(updating = true) else io.github.extracteddeath.pursuitiron.engine.PreviewState.Checking
        previewJob = viewModelScope.launch(Dispatchers.Default) {
            // The engine finishes what it starts, so wait for the last change.
            delay(if (keep) 0 else 400)
            val asked = runCatching { engineWithGym(state).let { e -> fitted(e, request, state).let { r -> r to e.previewProgram(r) } } }.getOrNull()
            val result = asked?.second
            // The same cycle review the web builder shows, from the same request.
            val review = asked?.takeIf { it.second is iron.shared.PlanPreview.Ready }?.let { (r, _) ->
                runCatching { (engineWithGym(state).cycleReview(r) as? iron.shared.CycleReviewResult.Ready)?.review }.getOrNull()
            }
            if (!isActive) return@launch
            reviewRequest = asked?.first
            _planPreview.value = when (result) {
                is iron.shared.PlanPreview.Ready -> io.github.extracteddeath.pursuitiron.engine.PreviewState.Ready(
                    result.weeks, review, request.muscles.filterValues { it }.keys, forearmNote(request), result.swaps,
                )
                is iron.shared.PlanPreview.Refused -> io.github.extracteddeath.pursuitiron.engine.PreviewState.None(result.message)
                null -> io.github.extracteddeath.pursuitiron.engine.PreviewState.None("The engine couldn't build this program.")
            }
        }
    }

    private var reviewRequest: iron.shared.BuilderRequest? = null
    private var reviewJob: Job? = null

    // The web review's note for splits whose accessories move between days.
    private fun forearmNote(r: iron.shared.BuilderRequest) =
        if (r.split in setOf("ulppl", "pplul") && r.options.balanceSessions)
            if (r.options.forearmsOnLower) "Forearms allowed on lower days. Change in Advanced settings → Exercise selection." else "Forearm work stays on upper days."
        else null

    /** The cycle review for another week (index). */
    fun reviewWeek(week: Int) {
        val shown = _planPreview.value as? io.github.extracteddeath.pursuitiron.engine.PreviewState.Ready ?: return
        val request = reviewRequest ?: return
        reviewJob?.cancel()
        reviewJob = viewModelScope.launch(Dispatchers.Default) {
            val next = runCatching { (engineWithGym(_uiState.value).cycleReview(request, week) as? iron.shared.CycleReviewResult.Ready)?.review }.getOrNull()
                ?: return@launch
            if (!isActive) return@launch
            if (_planPreview.value === shown) _planPreview.value = shown.copy(review = next)
        }
    }

    // The engine with the active gym registered as its gym, so it can set loads
    // for barbell, smith and dumbbell lifts. Registering an unchanged gym
    // changes nothing; if the engine refuses the gym, its loads stay manual.
    private suspend fun engineWithGym(state: PursuitUiState): iron.shared.SharedEngine {
        val engine = io.github.extracteddeath.pursuitiron.engine.EngineHost.get(getApplication())
        runCatching { engine.registerHostGym(io.github.extracteddeath.pursuitiron.engine.EngineGym.from(state.activeGym)) }
        return engine
    }

    /** Warm-ups for a lift at the active gym, or null when the engine has no weights for it there. */
    suspend fun warmups(exercise: WorkoutExercise, load: Double?, preset: io.github.extracteddeath.pursuitiron.model.WarmupPreset): iron.shared.WarmupPlan? =
        withContext(Dispatchers.Default) {
            runCatching {
                val state = _uiState.value
                val engine = engineWithGym(state)
                val id = exercise.engineLiftId
                val lift = engine.catalog().let { all -> all.find { it.id == id } ?: all.find { it.name.equals(exercise.name, ignoreCase = true) } }
                lift?.let { engine.warmups(it.id, load, preset.engineId, state.trainingPrefs.includeBarOnlyWarmup) }
            }.getOrNull()
        }

    private suspend fun engineRecords(exercise: WorkoutExercise, set: io.github.extracteddeath.pursuitiron.model.ExerciseSet): List<iron.shared.SetRecord> {
        val before = exercise.sets.filter { it.isLogged && it.id != set.id && it.type != io.github.extracteddeath.pursuitiron.model.SetType.WarmUp && it.reps > 0 }
        return runCatching {
            engine().setRecords(exercise.engineLiftId, before.map { iron.shared.LoggedSet(it.load, it.reps) }, iron.shared.LoggedSet(set.load, set.reps))
        }.getOrDefault(emptyList())
    }

    /** The record the open set would be with the weight and reps entered, or null. Asked in a workout the engine holds only. */
    suspend fun liveRecord(exercise: WorkoutExercise, set: io.github.extracteddeath.pursuitiron.model.ExerciseSet): String? = withContext(Dispatchers.Default) {
        if (set.load <= 0 || set.reps <= 0) return@withContext null
        val best = engineRecords(exercise, set).mapNotNull { io.github.extracteddeath.pursuitiron.engine.EngineHistory.recordTypes[it.metric] }
        listOf(
            io.github.extracteddeath.pursuitiron.model.PrType.Weight to "Weight PR",
            io.github.extracteddeath.pursuitiron.model.PrType.RepCountBest to "${set.reps}RM PR",
            io.github.extracteddeath.pursuitiron.model.PrType.E1rm to "e1RM PR",
        ).firstOrNull { it.first in best }?.second
    }

    /** Marks a set just logged with the records the engine says it beats. Without an answer it stays unmarked. */
    private fun markEngineRecords(exerciseId: String, setId: String) {
        val exercise = _uiState.value.workoutExercises.find { it.id == exerciseId } ?: return
        val done = exercise.sets.filter { it.isLogged && it.type != io.github.extracteddeath.pursuitiron.model.SetType.WarmUp && it.reps > 0 }
        val set = done.find { it.id == setId } ?: return
        viewModelScope.launch(Dispatchers.Default) {
            val records = engineRecords(exercise, set)
            if (records.isEmpty()) return@launch
            val types = records.mapNotNull { io.github.extracteddeath.pursuitiron.engine.EngineHistory.recordTypes[it.metric] }
            _uiState.update { s ->
                // Edited or taken back since: the answer is about another set.
                val now = s.workoutExercises.find { it.id == exerciseId }?.sets?.find { it.id == setId }
                if (now == null || !now.isLogged || now.load != set.load || now.reps != set.reps) return@update s
                s.copy(
                    workoutExercises = s.workoutExercises.map { e ->
                        if (e.id != exerciseId) e else e.copy(sets = e.sets.map { if (it.id == setId) it.copy(isPr = true, prTypes = types) else it })
                    },
                    prEvents = io.github.extracteddeath.pursuitiron.engine.EngineHistory.events(exercise, set, records) + s.prEvents,
                    prCelebrationEvent = PrCelebrationEvent(System.nanoTime(), exercise.name, types.joinToString(" · ") { it.shortBadge }, records.first().value),
                )
            }
        }
    }

    /**
     * Lifts the lifter adds to the active program's days themselves, such as neck
     * work (shared engine own-lifts.mjs, as the web Program editor's Add your own
     * lift). A save refreshes Today and Plan, since the day's workout changes.
     */
    val ownLiftHost = io.github.extracteddeath.pursuitiron.ui.screens.OwnLiftHost(
        read = { withContext(Dispatchers.Default) { runCatching { engine().ownLifts() }.getOrNull() } },
        options = { day -> withContext(Dispatchers.Default) { runCatching { engine().ownLiftOptions(day) }.getOrDefault(emptyList()) } },
        review = { day, id, sets -> withContext(Dispatchers.Default) { runCatching { engine().reviewOwnLift(day, id, sets) }.getOrElse { iron.shared.OwnLiftReview("", emptyList(), "ENGINE_UNAVAILABLE") } } },
        add = { day, id, sets -> withContext(Dispatchers.Default) { runCatching { engine().addOwnLift(day, id, sets) }.getOrDefault("ENGINE_UNAVAILABLE") }.also { if (it == null) { syncDraftCount(); programChanged() } } },
        remove = { slot -> withContext(Dispatchers.Default) { runCatching { engine().removeOwnLift(slot) }.getOrDefault("ENGINE_UNAVAILABLE") }.also { if (it == null) { syncDraftCount(); programChanged() } } },
    )

    // The program editor's draft (shared engine editor-draft.mjs): changes wait
    // there until the lifter reviews and saves them. Null when none is open,
    // else how many changes it holds.
    private val _draftChanges = MutableStateFlow<Int?>(null)
    val draftChanges: StateFlow<Int?> = _draftChanges.asStateFlow()
    private suspend fun syncDraftCount() { if (_draftChanges.value != null) _draftChanges.value = withContext(Dispatchers.Default) { runCatching { engine().editorDraftChanges() }.getOrNull() } }
    /** Leaving the editor drops its draft; changes not saved are said so. */
    private fun leaveEditorDraft() {
        if (_uiState.value.activeOverlay != ActiveOverlay.ProgramEditor) return
        val n = _draftChanges.value ?: return
        discardEditorDraft()
        if (n > 0) postNotice(if (n == 1) "Your change to the program wasn't saved" else "Your $n changes to the program weren't saved")
    }
    /** Drops the editor's draft without saving, as the editor closes. */
    fun discardEditorDraft() {
        if (_draftChanges.value == null) return
        _draftChanges.value = null
        viewModelScope.launch(Dispatchers.Default) { runCatching { engine().discardEditorDraft() } }
    }

    private val _programRevision = MutableStateFlow(0)
    /** Goes up when the program changes by another way than the editor's own calls: an Undo, a progression, a lift of the lifter's own. */
    val programRevision: StateFlow<Int> = _programRevision.asStateFlow()

    /** Edit program (shared engine program-editor-host.mjs, as the web's page): changes go to a draft, reviewed before Save (editor-draft.mjs). */
    val programEditorHost = io.github.extracteddeath.pursuitiron.ui.screens.ProgramEditorHost(
        read = { weekId ->
            withContext(Dispatchers.Default) {
                val planId = _uiState.value.let { it.enginePlans[it.activeProgramId] }
                runCatching { engine().let { if (planId != null && it.selectPlan(planId)) it.programEditor(weekId) else null } }.onFailure { android.util.Log.w("PursuitEngine", "program editor", it) }.getOrNull()
            }
        },
        change = { work ->
            val r = withContext(Dispatchers.Default) { runCatching { engineWithGym(_uiState.value).work() }.onFailure { android.util.Log.w("PursuitEngine", "program change", it) }.getOrNull() }
                ?: iron.shared.EditorChange("program_not_changed", why = "It wasn't saved. Try again in a moment.")
            if (r.changed && _draftChanges.value != null) {
                // In the draft: nothing saved yet; Undo takes it back from the draft.
                syncDraftCount()
                postNotice("${r.notice} · not saved yet", "Undo") {
                    viewModelScope.launch(Dispatchers.Default) {
                        val back = runCatching { engine().undoEditorDraft() }.getOrDefault(false)
                        syncDraftCount()
                        postNotice(if (back) "Undone" else "It can't be undone.")
                        _programRevision.update { it + 1 }
                    }
                }
            } else if (r.changed) {
                refreshEngineToday()
                val undo = r.operationId
                if (undo == null) postNotice(r.notice) else postNotice(r.notice, "Undo") {
                    viewModelScope.launch(Dispatchers.Default) {
                        val back = runCatching { engine().undoPlanChange(undo) }.getOrNull()
                        postNotice(if (back != null) "Undone" else "It can't be undone any more, because the program changed after it.")
                        programChanged()
                    }
                }
            }
            r
        },
        swaps = { at -> withContext(Dispatchers.Default) { runCatching { engineWithGym(_uiState.value).programSwapOptions(at) }.getOrElse { iron.shared.SwapPicks(why = "Not now. Try again in a moment.") } } },
        pairs = { week, day, slot, block -> withContext(Dispatchers.Default) { runCatching { engine().programPairOptions(week, day, slot, block) }.getOrElse { iron.shared.PairPicks(why = "Not now. Try again in a moment.") } } },
        moves = { week -> withContext(Dispatchers.Default) { runCatching { engine().programLiftMoves(week) }.getOrElse { iron.shared.LiftMoves("Not now. Try again in a moment.") } } },
        start = start@{
            if (_draftChanges.value != null) return@start true
            val planId = _uiState.value.let { it.enginePlans[it.activeProgramId] }
            val open = withContext(Dispatchers.Default) { runCatching { engine().let { e -> (planId == null || e.selectPlan(planId)) && e.startEditorDraft() } }.getOrDefault(false) }
            _draftChanges.value = if (open) 0 else null
            open
        },
        review = { withContext(Dispatchers.Default) { runCatching { engine().reviewEditorDraft() }.getOrNull() } },
        previewMuscle = { muscle, sets -> withContext(Dispatchers.Default) { runCatching { engine().previewMuscleSets(muscle, sets) }.getOrNull() } },
        save = {
            val r = withContext(Dispatchers.Default) { runCatching { engineWithGym(_uiState.value).saveEditorDraft() }.getOrNull() }
                ?: iron.shared.EditorChange("program_not_changed", why = "It wasn't saved. Try again in a moment.")
            if (r.changed) {
                _draftChanges.value = null
                programChanged()
                val undo = r.operationId
                if (undo == null) postNotice("${r.label} · saved") else postNotice("${r.label} · saved", "Undo") {
                    viewModelScope.launch(Dispatchers.Default) {
                        val back = runCatching { engine().undoPlanChange(undo) }.getOrNull()
                        postNotice(if (back != null) "Undone" else "It can't be undone any more, because the program changed after it.")
                        programChanged()
                    }
                }
            } else syncDraftCount()
            r
        },
    )

    /** Takes out a lift the lifter added, for the editor. It has no Undo of its own; adding it again is one tap away. */
    suspend fun removeOwnLift(lift: iron.shared.EditorLift): iron.shared.EditorChange =
        if (ownLiftHost.remove(lift.slotId) == null) iron.shared.EditorChange("program_changed", "${lift.name} removed")
        else iron.shared.EditorChange("program_not_changed", why = "${lift.name} wasn't removed. Try again.")

    private fun programChanged() { _programRevision.update { it + 1 }; refreshEngineToday() }

    fun openProgramEditor() {
        val s = _uiState.value
        if (s.enginePlans[s.activeProgramId] != null) openOverlay(ActiveOverlay.ProgramEditor) else openHandProgram(edit = true)
    }

    fun loadProgression(slot: String) {
        _progression.value = null
        viewModelScope.launch(Dispatchers.Default) { _progression.value = EngineProgression(slot, runCatching { engine().progressionOptions(slot) }.getOrNull()) }
    }

    /** The engine's Program detail (the web screen's values) for the main lift at [lift], or null without one. */
    suspend fun programDetail(lift: Int): iron.shared.ProgramDetail? = withContext(Dispatchers.Default) {
        runCatching { engine().programDetail(lift) }.getOrNull()
    }

    /** The engine's records and trend for a lift, or null when it has none of it. */
    suspend fun liftInfo(exercise: WorkoutExercise): iron.shared.LiftInfo? = withContext(Dispatchers.Default) {
        runCatching { engine().let { engine -> liftIn(engine, exercise)?.let { engine.liftInfo(it) } } }.getOrNull()
    }

    /** The engine's id for a lift: the library names some lifts its own way, and a logged workout has the engine's. Null for one it doesn't know. */
    private suspend fun liftIn(engine: iron.shared.SharedEngine, exercise: WorkoutExercise): String? {
        val id = WorkoutHistory.engineLiftId(_uiState.value.workoutHistory, exercise) ?: exercise.engineLiftId
        val lift = engine.catalog().let { all -> all.find { it.id == id } ?: all.find { it.name.equals(exercise.name, ignoreCase = true) } }
        return lift?.id
    }

    // A lift's goal and machines (shared engine lift-goal.mjs, lift-machines.mjs).
    private fun <T> notNow() = iron.shared.ExtrasChange<T>(null, "ENGINE_UNAVAILABLE", "Not saved. Try again in a moment.")

    private suspend fun <T> changeLift(exercise: WorkoutExercise, change: suspend iron.shared.SharedEngine.(String) -> iron.shared.ExtrasChange<T>) =
        withContext(Dispatchers.Default) { runCatching { engine().let { e -> liftIn(e, exercise)?.let { e.change(it) } } }.getOrNull() ?: notNow() }

    /** A machine change: at the active gym, and the open workout then carries on with the machine now in use. */
    private suspend fun changeMachine(exercise: WorkoutExercise, change: suspend iron.shared.SharedEngine.(String) -> iron.shared.ExtrasChange<iron.shared.LiftMachines>) =
        withContext(Dispatchers.Default) {
            liveLock.withLock {
                runCatching {
                    val engine = if (liveStarted) engine() else engineWithGym(_uiState.value)
                    val id = liftIn(engine, exercise) ?: return@runCatching null
                    engine.change(id).also { if (it.view != null) followMachine(engine, id) }
                }.getOrNull() ?: notNow()
            }
        }

    /** The weights still to do of [liftId] in the open workout, from the machine it is on now. */
    private suspend fun followMachine(engine: iron.shared.SharedEngine, liftId: String) {
        val s = _uiState.value
        val lift = s.workoutExercises.find { it.engineLiftId == liftId && it.sets.any { set -> !set.isLogged } } ?: return
        if (liveStarted) {
            val starts = live.sync(engine, s.workoutExercises, s.workoutMinutes, s.isQuickWorkout).starts
            _uiState.update { now ->
                now.copy(workoutExercises = now.workoutExercises.map { ex ->
                    if (ex.id != lift.id) ex else ex.copy(sets = ex.sets.map { set -> starts[set.id]?.takeIf { !set.isLogged }?.let(set::withLoad) ?: set })
                })
            }
        } else if (s.engineWorkoutPlanId != null) {
            val preview = engine.previewWorkout(s.workoutMinutes) ?: return
            _uiState.update { now -> now.copy(workoutExercises = io.github.extracteddeath.pursuitiron.engine.EngineTargets.replan(now.workoutExercises, preview, lift.slotId)) }
        }
    }

    val liftExtras = io.github.extracteddeath.pursuitiron.ui.screens.LiftExtrasHost(
        goal = { ex -> withContext(Dispatchers.Default) { runCatching { engine().let { e -> liftIn(e, ex)?.let { e.liftGoal(it) } } }.getOrNull() } },
        saveGoal = { ex, target -> changeLift(ex) { saveLiftGoal(it, target) } },
        machines = { ex -> withContext(Dispatchers.Default) { runCatching { (if (liveStarted) engine() else engineWithGym(_uiState.value)).let { e -> liftIn(e, ex)?.let { e.liftMachines(it) } } }.getOrNull() } },
        saveMachine = { ex, id, label, weights -> changeMachine(ex) { saveLiftMachine(it, id, label, weights) } },
        useMachine = { ex, id, load -> changeMachine(ex) { useLiftMachine(it, id, load) } },
        removeMachine = { ex, id -> changeMachine(ex) { removeLiftMachine(it, id) } },
    )

    // A workout started from the engine's session is recorded in the engine as
    // well (iron.shared.recordWorkout), so its history, progression and next
    // session are the engine's. The phone's own history keeps the workout
    // either way; if the engine refuses, the lifter is told why.
    private val live = io.github.extracteddeath.pursuitiron.engine.EngineLive()
    private val liveLock = kotlinx.coroutines.sync.Mutex()

    /** Sends the engine each change to the logged sets, and fills in the weight the engine gives for the next ones. */
    private suspend fun followLogger() {
        _uiState.map { s -> if (!s.isQuickWorkout && (s.engineWorkoutPlanId == null || s.enginePlans[s.activeProgramId] != s.engineWorkoutPlanId)) null else s.workoutExercises.map { ex -> ex.id to ex.sets.filter { it.isLogged }.map { listOf(it.id, it.load, it.reps, it.rir.takeIf { _ -> it.rirRated }) } } }
            .distinctUntilChanged().debounce(300).conflate().collect { sets ->
                if (sets == null || sets.all { it.second.isEmpty() } && !liveStarted) return@collect
                _engineStatus.first { it is io.github.extracteddeath.pursuitiron.engine.EngineStatus.Ready }
                liveLock.withLock {
                    // Finished or discarded while this waited: that ends the engine's workout itself.
                    val s = _uiState.value
                    if (s.engineWorkoutPlanId == null && !s.isQuickWorkout) return@withLock
                    val sync = runCatching { live.sync(if (liveStarted && s.activeGym == followedGym) engine() else engineWithGym(s).also { followedGym = s.activeGym }, s.workoutExercises, s.workoutMinutes, s.isQuickWorkout) }
                        .onFailure { android.util.Log.w("PursuitEngine", "live workout", it) }.getOrNull() ?: return@withLock
                    liveStarted = s.hasActiveWorkout
                    android.util.Log.i("PursuitEngine", "live workout: ${s.loggedSetsCount} logged, ${if (sync.complete) "in step" else "not in step"}${if (sync.reasons.isEmpty()) "" else " (${sync.reasons.joinToString()})"}")
                    loadAdvice(sync)
                    if (sync.starts.isNotEmpty()) _uiState.update { now ->
                        now.copy(workoutExercises = now.workoutExercises.map { ex ->
                            ex.copy(sets = ex.sets.map { set -> sync.starts[set.id]?.takeIf { !set.isLogged && set.weightLbs == 0 }?.let(set::withLoad) ?: set })
                        })
                    }
                }
            }
    }

    @Volatile private var liveStarted = false
    /** The gym as the engine last got it, so one edited during the workout reaches it with the next set. */
    private var followedGym: GymProfile? = null

    /** Ends an engine workout the app left behind when it closed. */
    private suspend fun settleLive() = liveLock.withLock {
        val s = _uiState.value
        runCatching {
            val engine = engine()
            if (engine.liveWorkout() != null) {
                if (s.engineOwes == "finish") { if (engine.finishLive() != null) engine.discardLive() }
                else if (s.engineOwes == "discard" || !s.engineHasWorkout && !(s.isQuickWorkout && s.hasActiveWorkout)) engine.discardLive()
            }
            liveStarted = engine.liveWorkout() != null
        }
        if (s.engineOwes != null) _uiState.update { it.copy(engineOwes = null) }
    }

    /** True, with a message, while the engine's workout keeps the program from changing. */
    private fun programLocked(): Boolean = _uiState.value.engineHasWorkout.also { if (it) postNotice("Finish or discard your workout first") }

    /**
     * Ends the workout in the engine. Normally every set is there already. If
     * the engine couldn't take one, the workout is recorded again as a whole,
     * which knows every weight at once and says what it leaves out.
     */
    private suspend fun endInEngine(state: PursuitUiState, logged: List<iron.shared.LoggedExercise>): Pair<iron.shared.RecordResult, Int?> = liveLock.withLock {
        val engine = engineWithGym(state)
        val sync = runCatching { live.sync(engine, state.workoutExercises, state.workoutMinutes) }.getOrNull()
        liveStarted = false
        if (sync?.complete == true && engine.finishLive() == null) return@withLock iron.shared.RecordResult(true, null, state.loggedSetsCount, 0) to sync.outside
        android.util.Log.i("PursuitEngine", "live workout: recorded as a whole instead")
        if (engine.liveWorkout() != null) engine.discardLive()
        // A workout finished after midnight, or opened before its day, still counts today.
        engine.trainToday()
        engine.recordWorkout(logged, state.workoutMinutes) to null
    }

    private fun recordInEngine(state: PursuitUiState) {
        _recapNext.value = null
        _engineRecap.value = null
        if (state.isQuickWorkout) return recordQuickInEngine(state)
        val planId = state.engineWorkoutPlanId ?: return
        if (state.enginePlans[state.activeProgramId] != planId) return
        val (logged, unplaced) = io.github.extracteddeath.pursuitiron.engine.EngineTargets.logged(state.workoutExercises)
        if (logged.isEmpty() && !liveStarted) return
        _uiState.update { it.copy(engineOwes = "finish") }
        viewModelScope.launch(Dispatchers.Default) {
            runCatching { endInEngine(state, logged) }
                .also { _uiState.update { it.copy(engineOwes = null) } }
                .onSuccess { (r, outside) ->
                    val extra = outside ?: unplaced
                    if (r.recorded) {
                        keepNote(state.activeSessionId)
                        refreshEngineToday()
                        // It counts only what it recorded, so a workout with sets kept on this phone keeps the phone's recap.
                        if (r.refused == 0 && extra == 0 && r.refusedSwaps.isEmpty()) _engineRecap.value = runCatching { engine().recap() }.getOrNull()
                        _recapNext.value = runCatching { engine().sessionPreview() }.getOrNull()
                    }
                    if (!r.recorded) postNotice("Saved on this phone, but not counted in your program: ${io.github.extracteddeath.pursuitiron.engine.PlainReason.of(r.reason)}")
                    else if (r.refusedSwaps.isNotEmpty()) {
                        val names = state.workoutExercises.filter { (it.swappedTo ?: it.addedAs) in r.refusedSwaps }.joinToString(" and ") { it.name }
                        postNotice("Your program couldn't take $names, so those sets are saved on this phone only")
                    }
                    else if (r.refused > 0) postNotice("${r.refused} set${if (r.refused == 1) "" else "s"} used a load this gym doesn't have, so the engine left ${if (r.refused == 1) "it" else "them"} out")
                    else if (extra > 0) postNotice("$extra added set${if (extra == 1) " is" else "s are"} saved on this phone only; the engine records the planned sets")
                    if (r.recorded) applyPendingProgression()
                }
                .onFailure { postNotice("Saved on this phone; the engine couldn't record it right now") }
        }
    }

    /**
     * Saves a quick workout in the engine, which has had its sets as they were
     * logged: it goes into history, records and weekly volume, and the program
     * stays where it was. A set the engine couldn't take stays on this phone.
     */
    private fun recordQuickInEngine(state: PursuitUiState) {
        if (state.loggedSetsCount == 0 && !liveStarted) return
        _uiState.update { it.copy(engineOwes = "finish") }
        viewModelScope.launch(Dispatchers.Default) {
            val why = runCatching {
                liveLock.withLock {
                    val engine = engineWithGym(state)
                    val sync = runCatching { live.sync(engine, state.workoutExercises, null, quick = true) }.getOrNull()
                    liveStarted = false
                    when {
                        engine.liveWorkout() == null -> sync?.reasons?.firstOrNull() ?: "NOT_STARTED"
                        else -> engine.finishLive()?.also { engine.discardLive() }
                            ?: if (sync == null || !sync.complete || sync.outside > 0) "PARTIAL" else null
                    }
                }
            }.getOrElse { "UNAVAILABLE" }
            _uiState.update { it.copy(engineOwes = null) }
            if (why == null || why == "PARTIAL") keepNote(state.activeSessionId)
            when (why) {
                null -> refreshEngineToday()
                "PARTIAL" -> {
                    refreshEngineToday()
                    postNotice("Some sets used a load this gym doesn't have, so they're saved on this phone only")
                }
                else -> postNotice("Saved on this phone, but not in your history and records: something stopped it")
            }
        }
    }

    fun setWorkoutNote(text: String) = _uiState.update { it.copy(workoutNote = text.take(NOTE_LIMIT)) }

    /** Ties the workout on this phone to the one the engine just recorded, and gives that one the note too. */
    private suspend fun keepNote(sessionId: String?) {
        if (sessionId == null) return
        runCatching {
            val engine = engine()
            val id = engine.latestWorkoutId() ?: return
            _uiState.update { s -> s.copy(workoutHistory = s.workoutHistory.map { if (it.id == sessionId) it.copy(engineWorkoutId = id) else it }) }
            val note = _uiState.value.workoutHistory.find { it.id == sessionId }?.note.orEmpty()
            if (note.isNotBlank()) engine.saveWorkoutNote(id, note)
        }.onFailure { android.util.Log.i("PursuitEngine", "workout note: ${it.message}") }
    }

    /** Changes or, when empty, removes the note on a workout in history. */
    fun saveHistoryNote(workoutId: String, text: String) {
        val note = text.trim().take(NOTE_LIMIT)
        val workout = _uiState.value.workoutHistory.find { it.id == workoutId } ?: return
        if (workout.note == note) return
        _uiState.update { s -> s.copy(workoutHistory = s.workoutHistory.map { if (it.id == workoutId) it.copy(note = note) else it }) }
        postNotice(if (note.isEmpty()) "Note removed" else "Note saved")
        val id = workout.engineWorkoutId ?: return
        viewModelScope.launch(Dispatchers.Default) { runCatching { engine().saveWorkoutNote(id, note) } }
    }

    // Workouts from another app's file. The engine reads it, says what it holds
    // and adds it on the lifter's yes; they are history to look at only.
    private val _historyImport = MutableStateFlow<io.github.extracteddeath.pursuitiron.ui.screens.HistoryImportState?>(null)
    val historyImport: StateFlow<io.github.extracteddeath.pursuitiron.ui.screens.HistoryImportState?> = _historyImport.asStateFlow()
    private val _importedWorkouts = MutableStateFlow<List<iron.shared.ImportedWorkout>>(emptyList())
    val importedWorkouts: StateFlow<List<iron.shared.ImportedWorkout>> = _importedWorkouts.asStateFlow()

    private fun unreadable(message: String) = iron.shared.HistoryFile("history_file_refused", "UNREADABLE", message)

    fun openHistoryFile(resolver: ContentResolver, uri: Uri) {
        _historyImport.value = io.github.extracteddeath.pursuitiron.ui.screens.HistoryImportState("")
        viewModelScope.launch(Dispatchers.IO) {
            val bytes = runCatching { resolver.openInputStream(uri)!!.use { it.readNBytesUpTo(IMPORT_LIMIT + 1) } }.getOrNull()
            when {
                bytes == null -> _historyImport.update { it?.copy(file = unreadable("The file couldn't be opened.")) }
                bytes.size > IMPORT_LIMIT -> _historyImport.update { it?.copy(file = unreadable("That file is larger than 8 MB.")) }
                else -> readHistory(io.github.extracteddeath.pursuitiron.ui.screens.HistoryImportState(bytes.decodeToString()))
            }
        }
    }

    private suspend fun readHistory(state: io.github.extracteddeath.pursuitiron.ui.screens.HistoryImportState) {
        if (_historyImport.value == null) return
        _historyImport.value = state
        val file = runCatching { engine().readHistoryFile(state.text, state.unit) }.getOrElse { unreadable("The file couldn't be read right now. Try again.") }
        _historyImport.update { it?.copy(file = file) }
    }

    fun setHistoryUnit(unit: String) {
        val now = _historyImport.value ?: return
        viewModelScope.launch(Dispatchers.Default) { readHistory(now.copy(unit = unit, file = null)) }
    }

    fun importHistory() {
        val now = _historyImport.value ?: return
        val fingerprint = now.file?.fingerprint ?: return
        _historyImport.value = now.copy(saving = true)
        viewModelScope.launch(Dispatchers.Default) {
            val done = runCatching { engine().importHistoryFile(now.text, now.unit, fingerprint) }.getOrElse { unreadable("The workouts weren't added. Try again.") }
            if (done.imported) {
                _historyImport.value = null
                postNotice("Added ${done.workouts} workout${if (done.workouts == 1) "" else "s"} from ${done.label} to your history")
                loadImportedWorkouts()
            } else _historyImport.value = now.copy(file = done, saving = false)
        }
    }

    fun closeHistoryImport() { _historyImport.value = null }

    fun loadImportedWorkouts() {
        viewModelScope.launch(Dispatchers.Default) { runCatching { engine().importedWorkouts() }.onSuccess { _importedWorkouts.value = it } }
    }

    /** Drops the workout under way: nothing is saved or recorded. Undo brings it back. */
    fun discardWorkout() {
        val before = _uiState.value
        stopRest()
        amplifierRestJob?.cancel()
        clockJob?.cancel()
        val inEngine = before.engineHasWorkout || before.isQuickWorkout && liveStarted
        _uiState.update { it.fresh(it.workoutTitle, emptyList()).copy(activeOverlay = ActiveOverlay.None, showFinishEarlySheet = false, engineOwes = if (inEngine) "discard" else it.engineOwes) }
        // Undo brings the sets back to the logger, and the engine's workout starts again from them.
        if (inEngine) viewModelScope.launch(Dispatchers.Default) {
            liveLock.withLock { runCatching { engine().let { if (it.liveWorkout() != null) it.discardLive() } } }
            liveStarted = false
            _uiState.update { it.copy(engineOwes = null) }
        }
        postNotice("Workout discarded", "Undo") {
            _uiState.update {
                it.copy(
                    workoutTitle = before.workoutTitle, workoutExercises = before.workoutExercises, activeExerciseIndex = before.activeExerciseIndex,
                    activeSetIndex = before.activeSetIndex, workoutClockSeconds = before.workoutClockSeconds, activeSessionId = before.activeSessionId,
                    engineWorkoutPlanId = before.engineWorkoutPlanId, workoutMinutes = before.workoutMinutes,
                ).withRecords()
            }
            if (_uiState.value.activeOverlay == ActiveOverlay.WorkoutLogger) ensureWorkoutClockRunning()
        }
        _uiState.update { it.withRecords() }
        // Once the message with Undo has gone: a workout brought back keeps its change waiting.
        if (before.pendingProgression != null) viewModelScope.launch {
            delay(8_000)
            if (!_uiState.value.hasActiveWorkout) applyPendingProgression()
        }
    }

    /** The Start button: back to the workout under way, else the program's next session, else an empty workout. */
    fun resumeOrStart(today: iron.shared.TodayView?) {
        val s = _uiState.value
        if (s.hasActiveWorkout || !s.hasProgram || s.workoutTitle == QUICK_WORKOUT && s.workoutExercises.isNotEmpty()) startQuickWorkout()
        else startWorkoutFromToday(today)
    }

    /** An empty workout to add lifts to. The program is untouched. A workout under way reopens instead. */
    fun startQuickWorkout() {
        _uiState.update { s ->
            if (s.hasActiveWorkout || s.workoutTitle == QUICK_WORKOUT && s.workoutExercises.isNotEmpty()) s
            else s.fresh(QUICK_WORKOUT, emptyList())
        }
        openOverlay(ActiveOverlay.WorkoutLogger)
    }

    private fun PursuitUiState.fresh(title: String, exercises: List<WorkoutExercise>, planId: String? = null, minutes: Int? = null) = copy(
        workoutTitle = title, workoutExercises = exercises, activeExerciseIndex = 0, activeSetIndex = 0, workoutNote = "",
        workoutClockSeconds = 0, isWorkoutPaused = false, activeSessionId = null, engineWorkoutPlanId = planId, workoutMinutes = minutes,
        isRestRunning = false, restPillVisible = false,
    )

    /**
     * Start from Today. A workout with logged sets reopens. For a program linked
     * to the engine, the logger opens on the engine's next session. Any other
     * program opens its own next day. [minutes] opens the engine's shorter version.
     */
    fun startWorkoutFromToday(today: iron.shared.TodayView?, minutes: Int? = null) {
        val pressed = android.os.SystemClock.elapsedRealtime()
        val state = _uiState.value
        if (state.hasActiveWorkout) { openOverlay(ActiveOverlay.WorkoutLogger); return }
        if (!state.hasProgram) { startQuickWorkout(); return }
        val shown = state.withEngineToday(today)
        if (shown === state) {
            // Only the engine runs a program's workouts, as on the web; the phone has no plan of its own.
            val id = state.activeProgramId
            val name = state.activeProgram.name
            when {
                id in state.engineRefused -> postNotice("The engine can't run $name. Create a program it can build, or start a quick workout")
                _engineBuilding.value == id || id in state.enginePending -> postNotice("$name is still being set up in the engine; try again in a moment")
                id !in state.enginePlans && state.activeProgram.handWritten -> postNotice("$name isn't in the engine yet. Open it with Change anything and save it")
                id !in state.enginePlans -> {
                    linkEngineProgram(id, ProgramCatalog.draftOf(state.activeProgram), null)
                    postNotice("Setting $name up in the engine; try again in a moment")
                }
                else -> {
                    refreshEngineToday()
                    postNotice("Getting today's workout from the engine; try again in a moment")
                }
            }
            return
        }
        dismissSnackbar() // a swap's Undo is for before the workout
        viewModelScope.launch {
            // The engine answers one thing at a time, and new weeks can take it a while on a phone.
            if (changingProgression) postNotice("Finishing your progression change, then opening the workout")
            // On fixed weekdays the engine starts a workout only on its own day,
            // so training on another day moves it to today.
            val moved = kotlinx.coroutines.withContext(Dispatchers.Default) { runCatching { engine().trainToday() }.getOrNull() }
            if (moved?.moved == true) {
                postNotice("${moved.title ?: "Workout"} moved to today" + if (moved.restMoved) ", and the rest moved with it" else "")
                refreshEngineToday()
            } else if (moved?.refused != null) postNotice("The engine couldn't move this workout to today, so it will be saved on this phone only")
            // The engine's own targets for each set (reps, reps in reserve, rest,
            // and the load where the engine sets one). Without a preview the
            // session still opens with Today's sets and reps.
            val targets = startAhead?.takeIf { minutes == null && moved?.moved != true && it.today === today && it.gym == state.activeGym }
                ?: today?.let { kotlinx.coroutines.withContext(Dispatchers.Default) { workoutTargets(it, state, minutes) } }
            val short = targets?.short
            val preview = targets?.preview
            val lifts = targets?.lifts.orEmpty()
            // Until its lifts have weights the engine opens only the whole workout; its
            // shorter version still says what stays, so the whole one is trimmed to that.
            val keep = if (minutes == null || short != null) null else _sessionPreview.value?.lengths?.find { it.minutes == minutes && it.status == "shorter" }?.keep
            if (minutes != null && short == null && keep == null) {
                postNotice("The engine couldn't shorten this workout")
                return@launch
            }
            // A shorter workout leaves some lifts out entirely.
            val exercises = shown.workoutExercises.filter { short == null || minutes == null || it.slotId in short }.mapNotNull { ex ->
                val lift = lifts[ex.plannedAs ?: ex.id.substringAfter(':')]
                io.github.extracteddeath.pursuitiron.engine.EngineTargets.apply(ex, preview?.get(ex.id), io.github.extracteddeath.pursuitiron.engine.EngineGym.loadStep(state.activeGym, lift), lift, state.activeGym.barWeights.barbellLbs)
                    .let { if (keep == null) it else it.keeping(keep[ex.id] ?: 0) }
            }
                .map { WorkoutHistory.withLast(it, state.workoutHistory) }
            _uiState.update { it.fresh(shown.workoutTitle, exercises, today?.program?.planId, minutes) }
            openOverlay(ActiveOverlay.WorkoutLogger)
            android.util.Log.i("PursuitEngine", "workout opened in ${android.os.SystemClock.elapsedRealtime() - pressed} ms")
        }
    }

    // The words the app uses, explained (shared training-terms.mjs); null until the engine has started.
    private val _trainingTerms = MutableStateFlow<iron.shared.TrainingTerms?>(null)
    val trainingTerms: StateFlow<iron.shared.TrainingTerms?> = _trainingTerms.asStateFlow()

    private var clockJob: Job? = null
    private var restPauseJob: Job? = null
    private var amplifierRestJob: Job? = null
    private var snackbarSeq = 0L
    private var saveFailed = false
    private var undoAction: (() -> Unit)? = null

    // The open lift's own notes, from the engine, by the lift's place in the workout.
    private val _liftNotes = MutableStateFlow<Pair<String, iron.shared.LiftNotes>?>(null)
    val liftNotes: StateFlow<Pair<String, iron.shared.LiftNotes>?> = _liftNotes.asStateFlow()

    // For followSnapshot, which init starts.
    private val widgetColors = MutableStateFlow<SnapshotColors?>(null)
    private val today = MutableStateFlow(java.time.LocalDate.now())

    init {
        if (_uiState.value.activeOverlay == ActiveOverlay.WorkoutLogger) ensureWorkoutClockRunning()
        viewModelScope.launch(Dispatchers.Default) { startEngine() }
        viewModelScope.launch(Dispatchers.Default) { followEngineToday() }
        viewModelScope.launch(Dispatchers.Default) { followLogger() }
        viewModelScope.launch(Dispatchers.Default) { followLifterDetails() }
        viewModelScope.launch(Dispatchers.Default) { followSnapshot() }
        viewModelScope.launch(Dispatchers.Default) { followNotes() }
        viewModelScope.launch { followRest() }
        viewModelScope.launch(Dispatchers.Default) { followRestNext() }
        // Save after every real change. Ticking clocks are left out of the
        // comparison so a running workout doesn't rewrite the file every second;
        // they are written with the next real change and by flush() when the app
        // leaves the foreground.
        viewModelScope.launch {
            _uiState
                .map { it.copy(workoutClockSeconds = 0, restSecondsRemaining = 0, restPauseSecondsRemaining = 0, snackbarNotice = null) }
                .distinctUntilChanged()
                .drop(1)
                .debounce(400L)
                .collect {
                    val saved = withContext(Dispatchers.IO) { store.save(_uiState.value) }
                    // Said once, not after every set, until a save works again.
                    if (!saved && !saveFailed) postNotice("Couldn't save on this phone. Free up some storage, then change something to try again")
                    saveFailed = !saved
                }
        }
        viewModelScope.launch {
            _engineStatus.first { it is io.github.extracteddeath.pursuitiron.engine.EngineStatus.Ready }
            _trainingTerms.value = withContext(Dispatchers.Default) { runCatching { engine().trainingTerms() }.getOrNull() }
            readAutoBackups()
            _uiState.map { it.copy(workoutClockSeconds = 0, restSecondsRemaining = 0, restPauseSecondsRemaining = 0, snackbarNotice = null) }
                .distinctUntilChanged().debounce(8_000L).collect { keepAutoBackup() }
        }
    }

    private suspend fun startEngine() {
        _engineStatus.value = io.github.extracteddeath.pursuitiron.engine.EngineHost.start(getApplication())
        if (_engineStatus.value is io.github.extracteddeath.pursuitiron.engine.EngineStatus.Ready) settleLive()
        refreshEngineToday()
        refreshInjuries()
        // A change left waiting when the app closed.
        if (!_uiState.value.hasActiveWorkout) applyPendingProgression()
        // A program made in setup was once never sent to the engine: send it now.
        sendUnsentProgram()
    }

    // The engine didn't start and the lifter pressed Try again (ui/screens/AboutScreen.kt).
    private val _engineRetrying = MutableStateFlow(false)
    val engineRetrying: StateFlow<Boolean> = _engineRetrying.asStateFlow()

    fun retryEngine() {
        if (!_engineRetrying.compareAndSet(expect = false, update = true)) return
        viewModelScope.launch(Dispatchers.Default) { try { startEngine() } finally { _engineRetrying.value = false } }
    }

    // Program operations (switcher) ------------------------------------------

    /** Replaces a saved program and, if it is active, the drafts and plan derived from it. */
    private fun replaceProgram(s: PursuitUiState, program: TrainingProgram): PursuitUiState {
        val programs = s.savedPrograms.map { if (it.id == program.id) program else it }
        return if (program.id != s.activeProgramId) s.copy(savedPrograms = programs)
        else s.copy(
            savedPrograms = programs,
            programDayDrafts = program.dayDrafts,
            planDays = program.planDays,
            selectedWeek = program.currentWeek,
            selectedEditorDayId = program.dayDrafts.firstOrNull()?.id ?: s.selectedEditorDayId,
            programDirty = false,
        )
    }

    private fun undoProgramChange(prev: PursuitUiState): () -> Unit = {
        _uiState.update {
            it.copy(
                savedPrograms = prev.savedPrograms,
                programDayDrafts = prev.programDayDrafts,
                planDays = prev.planDays,
                selectedWeek = prev.selectedWeek,
                selectedEditorDayId = prev.selectedEditorDayId,
                programDirty = prev.programDirty,
                enginePlans = prev.enginePlans,
                enginePending = prev.enginePending,
            )
        }
        // A change the engine already made is undone there too.
        lastEngineChange?.let { (_, operationId) ->
            lastEngineChange = null
            viewModelScope.launch(Dispatchers.Default) {
                val back = runCatching { io.github.extracteddeath.pursuitiron.engine.EngineHost.get(getApplication()).undoPlanChange(operationId) }.getOrNull()
                if (back == null) postNotice("Undone on this phone; the engine couldn't undo it")
                refreshEngineToday()
            }
        }
    }

    // The last change the engine made for a program action: (program, operation to undo it).
    private var lastEngineChange: Pair<String, String>? = null

    /** Owes the engine operation for programId when that program (or what it copies) is in the engine. */
    private fun queueEngineOp(programId: String, sourceProgramId: String, operation: String) {
        _uiState.update { s ->
            val owed = s.enginePending[programId]
            if (owed == null && s.enginePlans[sourceProgramId] == null && s.enginePending[sourceProgramId] == null) return@update s
            s.copy(enginePending = s.enginePending + (programId to (owed?.copy(operations = owed.operations + operation)
                ?: PendingEngineOps(sourceProgramId, listOf(operation)))))
        }
    }

    /**
     * Brings the engine in step with the active program: runs what it owes
     * (restart, refresh, duplicate) or selects its plan. If the lifter undid the
     * action meanwhile, the engine's change is undone at once.
     */
    private fun syncEngineProgram(programId: String) {
        val s = _uiState.value
        if (s.activeProgramId != programId) return
        val owed = s.enginePending[programId]
        val linked = s.enginePlans[programId]
        if (owed == null && linked == null) return
        viewModelScope.launch(Dispatchers.Default) {
            runCatching {
                val engine = io.github.extracteddeath.pursuitiron.engine.EngineHost.get(getApplication())
                if (owed == null) { engine.selectPlan(linked!!); return@runCatching }
                var plan = _uiState.value.enginePlans[owed.sourceProgramId]
                var undo: String? = null
                // A refresh or restart the lifter just reviewed applies exactly that review, as on the web.
                val reviewed = reviewedChange?.takeIf { it.first == programId && owed.operations == listOf(it.second) }?.third
                reviewedChange = null
                if (plan != null) for (op in owed.operations) {
                    val r = engine.reconstructPlan(plan!!, op, reviewed)
                    if (r.reason == "PLAN_CHANGED_SINCE_REVIEW") { postNotice("This program changed since you looked, so the engine didn't $op it. Try again"); break }
                    if (r.reason != null) { postNotice("The engine couldn't $op this program: ${io.github.extracteddeath.pursuitiron.engine.PlainReason.of(r.reason)}"); break }
                    if (r.changed && r.planId != null) { plan = r.planId; undo = r.operationId }
                }
                if (_uiState.value.enginePending[programId] != owed) {
                    // Undone on the phone while the engine worked: undo it there too.
                    undo?.let { engine.undoPlanChange(it) }
                    return@runCatching
                }
                lastEngineChange = if (owed.operations.size == 1 && undo != null) programId to undo else null
                _uiState.update { st ->
                    st.copy(enginePlans = if (plan != null) st.enginePlans + (programId to plan!!) else st.enginePlans,
                        enginePending = st.enginePending - programId)
                }
            }
            refreshEngineToday()
        }
    }

    /**
     * What Refresh, Restart or Duplicate would do to a program, from the engine,
     * before it is applied, as the web's Update the program screen reviews it.
     */
    sealed interface PlanReview {
        data object Checking : PlanReview
        data class Ready(val rows: List<Pair<String, String>>, val fingerprint: String?) : PlanReview
        data object Unchanged : PlanReview
        data class Refused(val reason: String) : PlanReview
        /** The engine doesn't hold the program yet, so the change waits until it does. */
        data object NotInEngine : PlanReview
    }
    /** The program and operation (refresh, restart, duplicate) under review, and the engine's review. */
    data class ReviewedChange(val programId: String, val operation: String, val review: PlanReview)
    private val _planReview = MutableStateFlow<ReviewedChange?>(null)
    val planReview: StateFlow<ReviewedChange?> = _planReview.asStateFlow()
    // The engine review Apply may use (program, operation, fingerprint): only one
    // of the active program, which the engine keeps selected.
    private var reviewedChange: Triple<String, String, String>? = null

    /** Asks the engine to review operation on programId; null programId closes the review. */
    fun reviewPlanChange(programId: String?, operation: String = "refresh") {
        reviewedChange = null
        if (programId == null) { _planReview.value = null; return }
        val s = _uiState.value
        val plan = s.enginePlans[programId]
        if (plan == null || programId in s.enginePending) { _planReview.value = ReviewedChange(programId, operation, PlanReview.NotInEngine); return }
        _planReview.value = ReviewedChange(programId, operation, PlanReview.Checking)
        viewModelScope.launch(Dispatchers.Default) {
            val engine = io.github.extracteddeath.pursuitiron.engine.EngineHost.get(getApplication())
            val r = runCatching { engine.reviewPlanChange(plan, operation) }.getOrNull()
            val active = _uiState.value.let { it.enginePlans[it.activeProgramId] }
            // Reviewing selects that plan in the engine; give the engine back the one being trained.
            if (active != null && active != plan) runCatching { engine.selectPlan(active) }
            val shown = when {
                r == null -> PlanReview.Refused("the engine couldn't review it right now")
                r.unchanged -> PlanReview.Unchanged
                r.refused != null -> PlanReview.Refused(r.refused.orEmpty().lowercase().replace('_', ' '))
                else -> PlanReview.Ready(r.rows, r.fingerprint)
            }
            val print = r?.fingerprint
            // A duplicate is made when its copy is first opened, so only a refresh or restart can apply this review.
            if (shown is PlanReview.Ready && active == plan && print != null && operation != "duplicate") reviewedChange = Triple(programId, operation, print)
            _planReview.update { if (it?.programId == programId && it.operation == operation) it.copy(review = shown) else it }
        }
    }

    fun applyProgramRefresh(programId: String) {
        if (programLocked()) return
        val prev = _uiState.value
        val program = prev.savedPrograms.find { it.id == programId } ?: return
        _planReview.value = null
        _uiState.update { replaceProgram(it, ProgramOperations.refreshed(program)) }
        lastEngineChange = null
        queueEngineOp(programId, programId, "refresh")
        syncEngineProgram(programId)
        postNotice("Refreshed ${program.name}", "Undo", undoProgramChange(prev))
    }

    fun restartProgram(programId: String) {
        if (programLocked()) return
        val prev = _uiState.value
        val program = prev.savedPrograms.find { it.id == programId } ?: return
        _planReview.value = null
        _uiState.update { replaceProgram(it, program.copy(currentBlock = 1, currentWeek = 1)) }
        lastEngineChange = null
        queueEngineOp(programId, programId, "restart")
        syncEngineProgram(programId)
        postNotice("${program.name} restarts at week 1 · history kept", "Undo", undoProgramChange(prev))
    }

    fun duplicateProgram(programId: String) {
        val prev = _uiState.value
        val program = prev.savedPrograms.find { it.id == programId } ?: return
        val copy = ProgramOperations.duplicate(program, "prog_${System.currentTimeMillis()}")
        _planReview.value = null
        _uiState.update { s ->
            val i = s.savedPrograms.indexOfFirst { it.id == programId }
            s.copy(savedPrograms = s.savedPrograms.toMutableList().apply { add(i + 1, copy) })
        }
        lastEngineChange = null
        // The engine copies its plan when the copy is first opened.
        queueEngineOp(copy.id, programId, "duplicate")
        postNotice("Added ${copy.name}", "Undo", undoProgramChange(prev))
    }

    // Workout history ---------------------------------------------------------

    /** Corrects one logged set. Its PR mark is dropped because the record no longer matches it. */
    fun editHistorySet(workoutId: String, exerciseId: String, setNumber: Int, loadLbs: Double, reps: Int, rir: Int?) {
        val prev = _uiState.value.workoutHistory
        _uiState.update { s ->
            s.copy(workoutHistory = s.workoutHistory.map { w ->
                if (w.id != workoutId) w else w.copy(exercises = w.exercises.map { ex ->
                    if (ex.exerciseId != exerciseId) ex else ex.copy(sets = ex.sets.map { set ->
                        if (set.number != setNumber) set
                        else {
                            val changed = set.load != loadLbs || set.reps != reps || set.shownRir != rir
                            set.copy(
                                weightLbs = loadLbs.roundToInt(), exactLbs = loadLbs.takeIf { it % 1.0 != 0.0 }, reps = reps,
                                rir = rir ?: set.targetRir, rirRated = rir != null, prTypes = if (changed) emptyList() else set.prTypes,
                            )
                        }
                    })
                })
            }).withRecords()
        }
        postNotice("Set updated", "Undo") { _uiState.update { it.copy(workoutHistory = prev).withRecords() } }
    }

    fun deleteHistoryWorkout(workoutId: String) {
        val prev = _uiState.value.workoutHistory
        val title = prev.firstOrNull { it.id == workoutId }?.title ?: return
        _uiState.update { s -> s.copy(workoutHistory = s.workoutHistory.filterNot { it.id == workoutId }).withRecords() }
        postNotice("Deleted $title", "Undo") { _uiState.update { it.copy(workoutHistory = prev).withRecords() } }
    }

    // Backup and restore ------------------------------------------------------

    /** Writes everything to a file the lifter picked. */
    fun writeBackup(resolver: ContentResolver, uri: Uri) {
        val state = _uiState.value
        viewModelScope.launch {
            val ok = withContext(Dispatchers.IO) {
                runCatching {
                    val bytes = StateStore.encode(state, System.currentTimeMillis(), io.github.extracteddeath.pursuitiron.engine.EngineHost.workspace(getApplication()))
                    resolver.openOutputStream(uri, "wt")!!.use { it.write(bytes) }
                }.isSuccess
            }
            if (ok) { withContext(Dispatchers.IO) { runCatching { autoBackups.lastFile = java.time.LocalDate.now().toString() } }; readAutoBackups() }
            postNotice(if (ok) "Backup saved" else "Couldn't write the backup file")
        }
    }

    // Automatic copies (shared auto-backup-plan.mjs, files in data/AutoBackups.kt):
    // the last state of each day the app is used, written once the app has been
    // still for a while and never during a workout.
    private val autoBackups = io.github.extracteddeath.pursuitiron.data.AutoBackups(java.io.File(application.filesDir, "auto_backups"))
    private val autoBackupLock = kotlinx.coroutines.sync.Mutex()
    private val _autoBackupPlan = MutableStateFlow<iron.shared.BackupPlan?>(null)
    val autoBackupPlan: StateFlow<iron.shared.BackupPlan?> = _autoBackupPlan.asStateFlow()

    private fun copyNow(kind: String, state: PursuitUiState, at: Long): iron.shared.BackupCopy {
        val day = java.time.LocalDate.now().toString()
        return iron.shared.BackupCopy(if (kind == "day") "day-$day" else "restore-$at", kind, day, at, state.workoutHistory.size, state.savedPrograms.size)
    }
    private suspend fun planBackups(copies: List<iron.shared.BackupCopy>, state: PursuitUiState? = null, at: Long? = null): iron.shared.BackupPlan {
        val clock = java.time.format.DateTimeFormatter.ofLocalizedTime(java.time.format.FormatStyle.SHORT)
        val times = copies.associate { it.id to java.time.Instant.ofEpochMilli(it.at).atZone(java.time.ZoneId.systemDefault()).format(clock) }
        return engine().autoBackupPlan(copies, java.time.LocalDate.now().toString(), autoBackups.lastFile, times, at, state?.workoutHistory?.size ?: 0, state?.savedPrograms?.size ?: 0)
    }
    private suspend fun readAutoBackups() = withContext(Dispatchers.IO) { runCatching { planBackups(autoBackups.copies()) }.onSuccess { _autoBackupPlan.value = it } }
    private suspend fun writeCopy(kind: String, state: PursuitUiState, at: Long) {
        val host = io.github.extracteddeath.pursuitiron.engine.EngineHost
        autoBackups.put(copyNow(kind, state, at), StateStore.encode(state, at, host.workspace(getApplication())))
        autoBackups.keepOnly(planBackups(autoBackups.copies()).keep)
    }
    private suspend fun keepAutoBackup() {
        val state = _uiState.value
        if (state.hasActiveWorkout || state.engineOwes != null || _draftChanges.value != null || _engineStatus.value !is io.github.extracteddeath.pursuitiron.engine.EngineStatus.Ready) return
        autoBackupLock.withLock {
            withContext(Dispatchers.IO) {
                runCatching {
                    val now = System.currentTimeMillis()
                    if (planBackups(autoBackups.copies(), state, now).due) writeCopy("day", state, now)
                }.onFailure { android.util.Log.w("PursuitBackup", "automatic copy", it) }
            }
            readAutoBackups()
        }
    }

    /** Puts an automatic copy back. What is here now is kept as a copy first, and Undo puts it back at once. */
    fun restoreAutoBackup(id: String) {
        if (_uiState.value.hasActiveWorkout) { postNotice("Finish or discard the workout you have open first"); return }
        viewModelScope.launch {
            val backup = autoBackupLock.withLock {
                withContext(Dispatchers.IO) {
                    runCatching {
                        val saved = StateStore.readBackup(autoBackups.read(id)!!, System.currentTimeMillis())
                        writeCopy("restore", _uiState.value, System.currentTimeMillis())
                        saved
                    }.onFailure { android.util.Log.w("PursuitBackup", "restoring a copy", it) }.getOrNull()
                }
            }
            if (backup == null) { postNotice("This copy can't be read, so nothing was changed"); return@launch }
            putBack(backup)
            readAutoBackups()
        }
    }

    /** Replaces everything with a backup file. Undo puts the previous data back. */
    fun readBackup(resolver: ContentResolver, uri: Uri) {
        viewModelScope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    val bytes = resolver.openInputStream(uri)!!.use { it.readBytes() }
                    StateStore.readBackup(bytes, System.currentTimeMillis())
                }
            }
            result.fold(
                onSuccess = { backup -> putBack(backup) },
                onFailure = { e -> postNotice((e as? BackupException)?.message ?: "Couldn't read that file") },
            )
        }
    }

    private suspend fun putBack(backup: io.github.extracteddeath.pursuitiron.data.SavedState) {
        val prev = _uiState.value
        val host = io.github.extracteddeath.pursuitiron.engine.EngineHost
        val (restored, engineBefore) = withContext(Dispatchers.Default) {
            val before = runCatching { host.workspace(getApplication()) }.getOrNull()
            // The programs and progress live in the engine's part. When it can't be opened the
            // one here stays, so the rest stays too rather than a half that says it was restored.
            val opened = backup.engineWorkspace?.let { w -> runCatching { host.replaceWorkspace(getApplication(), w) }.onFailure { android.util.Log.w("PursuitEngine", "backup's engine workspace", it) }.isSuccess } ?: true
            (if (opened) linkedOnly(backup.state) else null) to before
        }
        if (restored == null) { postNotice("The training data in this backup can't be opened here, so nothing was changed"); return }
        clockJob?.cancel(); stopRest(); restPauseJob?.cancel(); amplifierRestJob?.cancel()
        _uiState.value = restored
        afterEngineSwitch()
        postNotice("Backup restored · ${restored.workoutHistory.size} workout${if (restored.workoutHistory.size == 1) "" else "s"}", "Undo") {
            viewModelScope.launch {
                withContext(Dispatchers.Default) { runCatching { host.replaceWorkspace(getApplication(), engineBefore) } }
                _uiState.value = prev
                afterEngineSwitch()
            }
        }
    }

    // An older backup names engine plans it didn't carry. Those programs lose the
    // link, so they are built again from their own choices, as a new one is.
    private suspend fun linkedOnly(state: PursuitUiState): PursuitUiState {
        val engine = runCatching { engine() }.getOrNull() ?: return state
        val linked = state.enginePlans.filterValues { runCatching { engine.selectPlan(it) }.getOrDefault(false) }
        linked[state.activeProgramId]?.let { runCatching { engine.selectPlan(it) } }
        return state.copy(enginePlans = linked, enginePending = state.enginePending.filterValues { it.sourceProgramId in linked })
    }

    /** The engine opened another workspace: the screens read it again. */
    private fun afterEngineSwitch() {
        viewModelScope.launch(Dispatchers.Default) {
            settleLive()
            programChanged()
            refreshInjuries()
            sendUnsentProgram()
        }
    }

    private fun sendUnsentProgram() {
        val s = _uiState.value
        if (_engineStatus.value is io.github.extracteddeath.pursuitiron.engine.EngineStatus.Ready && s.hasProgram && !s.hasActiveWorkout &&
            !s.activeProgram.handWritten && s.activeProgramId !in s.enginePlans && s.activeProgramId !in s.enginePending && s.activeProgramId !in s.engineRefused
        ) linkEngineProgram(s.activeProgramId, ProgramCatalog.draftOf(s.activeProgram), null)
    }

    /** Writes the current state now. Called when the activity stops. */
    fun flush() {
        val snapshot = _uiState.value
        viewModelScope.launch(Dispatchers.IO) { store.save(snapshot) }
    }

    /** A short notice under the screen, such as a sheet's saved message. */
    fun notice(message: String) = postNotice(message)

    private fun postNotice(message: String, actionLabel: String? = null, onUndo: (() -> Unit)? = null) {
        undoAction = onUndo
        snackbarSeq++
        _uiState.update { it.copy(snackbarNotice = SnackbarNotice(snackbarSeq, message, actionLabel)) }
    }

    fun performSnackbarAction() {
        val action = undoAction
        undoAction = null
        _uiState.update { it.copy(snackbarNotice = null) }
        action?.invoke()
    }

    fun dismissSnackbar() {
        undoAction = null
        _uiState.update { it.copy(snackbarNotice = null) }
    }

    fun selectTab(tab: AppTab) {
        _uiState.update { it.copy(activeTab = tab, activeOverlay = ActiveOverlay.None) }
    }

    fun openOverlay(overlay: ActiveOverlay) {
        if (overlay != ActiveOverlay.ProgramEditor) leaveEditorDraft()
        _uiState.update { it.copy(activeOverlay = overlay) }
        if (overlay == ActiveOverlay.WorkoutLogger) {
            ensureWorkoutClockRunning()
        }
    }

    fun closeOverlay() {
        leaveEditorDraft()
        _uiState.update {
            it.copy(
                activeOverlay = ActiveOverlay.None,
                showFinishEarlySheet = false,
                showHurtSheet = false,
                showLineupSheet = false,
                showLevelSheet = false,
                showPinnedSetupSheet = false,
                showSetTypeSheetForId = null,
                progressionPickerExerciseId = null,
                showBodyweightSheet = false,
                showAddInjurySheet = false,
                showProgramSwitcherSheet = false,
            )
        }
    }

    // Onboarding
    fun setOnboardingStep(step: Int) {
        _uiState.update { it.copy(onboardingStep = step.coerceIn(0, 4)) }
    }

    fun updateUserProfile(transform: (UserProfile) -> UserProfile) {
        _uiState.update { s ->
            val updated = transform(s.userProfile)
            val syncedDraft = if (updated.goal != s.userProfile.goal || updated.experience != s.userProfile.experience) {
                s.builderDraft.copy(
                    goal = updated.goal,
                    constraints = s.builderDraft.constraints.copy(
                        daysPerWeek = updated.experience.defaultDays,
                    ),
                )
            } else {
                s.builderDraft
            }
            s.copy(
                userProfile = updated,
                builderDraft = syncedDraft,
                // Set up is filled in step by step; it counts once it is finished.
                profileKnown = s.profileKnown || s.hasCompletedOnboarding,
            )
        }
    }

    fun setOnboardingBodyweight(weightLbs: Int) {
        _uiState.update { it.copy(bodyweightLbs = weightLbs.coerceIn(80, 420)) }
    }

    fun completeOnboarding(
        startMode: ProgramMode? = null,
        templateId: String? = null,
    ) {
        val current = _uiState.value
        val draft = if (templateId != null) {
            val tpl = ProgramCatalog.templates.find { it.id == templateId }
            if (tpl != null) {
                tpl.draft()
            } else current.builderDraft
        } else if (startMode != null) {
            current.builderDraft.copy(
                mode = startMode,
                constraints = current.builderDraft.constraints.copy(
                    autoCoachEnabled = startMode == ProgramMode.AutoCoach || current.builderDraft.constraints.autoCoachEnabled,
                ),
            )
        } else {
            current.builderDraft
        }

        val generated = ProgramCatalog.record(
            draft = draft,
            id = "prog_${System.currentTimeMillis()}",
        )
        val todayBw = BodyweightEntry(
            id = "bw_onboard_${System.currentTimeMillis()}",
            dateLabel = todayLabel(),
            weightLbs = current.bodyweightLbs.toFloat(),
            note = "Onboarding baseline",
        )
        val updatedHistory = if (current.bodyweightHistory.lastOrNull()?.weightLbs?.toInt() != current.bodyweightLbs) {
            current.bodyweightHistory + todayBw
        } else current.bodyweightHistory

        _uiState.update { s ->
            val updatedPrograms = listOf(generated) + s.savedPrograms.filterNot { it.id == generated.id }
            val nextDay = generated.planDays.find { it.isToday } ?: generated.planDays.firstOrNull()
            s.copy(
                hasCompletedOnboarding = true,
                profileKnown = true,
                onboardingStep = 0,
                activeTab = AppTab.Today,
                activeOverlay = ActiveOverlay.None,
                savedPrograms = updatedPrograms,
                activeProgramId = generated.id,
                programDayDrafts = generated.dayDrafts,
                planDays = generated.planDays,
                selectedPlanDayId = nextDay?.id ?: s.selectedPlanDayId,
                selectedEditorDayId = generated.dayDrafts.firstOrNull()?.id ?: s.selectedEditorDayId,
                selectedWeek = generated.currentWeek,
                workoutTitle = nextDay?.title ?: s.workoutTitle,
                programDirty = false,
                bodyweightHistory = updatedHistory,
                builderDraft = draft,
            )
        }
        val welcome = current.userProfile.displayName.ifBlank { null }?.let { "Welcome $it · ${generated.name} is ready" } ?: "${generated.name} is ready"
        linkEngineProgram(generated.id, draft, welcome)
    }

    fun skipOnboarding() {
        _uiState.update {
            it.copy(
                hasCompletedOnboarding = true,
                onboardingStep = 0,
                activeOverlay = ActiveOverlay.None,
            )
        }
        postNotice("Setup skipped. Replay it anytime in Settings")
    }

    fun replayOnboarding() {
        _uiState.update {
            it.copy(
                hasCompletedOnboarding = false,
                onboardingStep = 0,
                activeOverlay = ActiveOverlay.None,
                showProgramSwitcherSheet = false,
            )
        }
    }

    // Program Switcher, Builder & Templates
    fun openProgramSwitcher(show: Boolean) {
        _uiState.update { it.copy(showProgramSwitcherSheet = show) }
    }

    fun switchProgram(programId: String) {
        if (programId != _uiState.value.activeProgramId && programLocked()) return
        val target = _uiState.value.savedPrograms.find { it.id == programId } ?: return
        _uiState.update { s ->
            val nextDay = target.planDays.find { it.isToday } ?: target.planDays.lastOrNull()
            s.copy(
                activeProgramId = target.id,
                programDayDrafts = target.dayDrafts,
                planDays = target.planDays,
                selectedPlanDayId = nextDay?.id ?: s.selectedPlanDayId,
                selectedEditorDayId = target.dayDrafts.firstOrNull()?.id ?: s.selectedEditorDayId,
                expandedEditorExerciseId = target.dayDrafts.firstOrNull()?.exercises?.firstOrNull()?.id,
                selectedWeek = target.currentWeek.coerceIn(1, target.constraints.blockWeeks),
                workoutTitle = nextDay?.title ?: s.workoutTitle,
                programDirty = false,
                showProgramSwitcherSheet = false,
            )
        }
        syncEngineProgram(target.id)
        postNotice("Switched to ${target.name}")
    }

    /** [target] opened as the active program, on its next day. */
    private fun PursuitUiState.opened(target: TrainingProgram): PursuitUiState {
        val nextDay = target.planDays.find { it.isToday } ?: target.planDays.lastOrNull()
        return copy(
            activeProgramId = target.id, programDayDrafts = target.dayDrafts, planDays = target.planDays,
            selectedPlanDayId = nextDay?.id ?: selectedPlanDayId,
            selectedEditorDayId = target.dayDrafts.firstOrNull()?.id ?: selectedEditorDayId,
            expandedEditorExerciseId = target.dayDrafts.firstOrNull()?.exercises?.firstOrNull()?.id,
            selectedWeek = target.currentWeek.coerceIn(1, target.constraints.blockWeeks.coerceAtLeast(1)),
            workoutTitle = nextDay?.title ?: workoutTitle, programDirty = false,
        )
    }

    /** Deletes a program from the phone and the engine. Its workouts stay in history. */
    fun deleteProgram(programId: String) {
        val prev = _uiState.value
        val gone = prev.savedPrograms.find { it.id == programId } ?: return
        val active = programId == prev.activeProgram.id
        if (active && programLocked()) return
        val next = if (active) prev.savedPrograms.firstOrNull { it.id != programId } else prev.activeProgram
        if (next == null) { postNotice("This is your only program. Create another one first."); return }
        // A copy that was never opened still needs the engine's plan to copy from.
        val copied = prev.enginePending.any { (id, owed) -> id != programId && owed.sourceProgramId == programId }
        val planId = prev.enginePlans[programId].takeIf { !copied }
        _uiState.update { s ->
            // Your programs closes, so the notice and its Undo aren't hidden under it.
            val left = s.copy(savedPrograms = s.savedPrograms.filterNot { it.id == programId },
                enginePlans = if (copied) s.enginePlans else s.enginePlans - programId, enginePending = s.enginePending - programId,
                showProgramSwitcherSheet = false)
            if (active) left.opened(next) else left
        }
        val removal = viewModelScope.launch(Dispatchers.Default) {
            runCatching {
                val engine = io.github.extracteddeath.pursuitiron.engine.EngineHost.get(getApplication())
                if (active) _uiState.value.enginePlans[next.id]?.let { engine.selectPlan(it) }
                if (planId != null) engine.removePlan(planId)
            }
            // A copy taking over may still owe the engine its own plan.
            if (active) syncEngineProgram(next.id)
            refreshEngineToday()
        }
        postNotice("Deleted ${gone.name}", "Undo") {
            val i = prev.savedPrograms.indexOf(gone)
            _uiState.update { s ->
                val back = s.copy(savedPrograms = s.savedPrograms.toMutableList().apply { add(i.coerceAtMost(size), gone) },
                    enginePlans = prev.enginePlans[programId]?.let { s.enginePlans + (programId to it) } ?: s.enginePlans,
                    enginePending = prev.enginePending[programId]?.let { s.enginePending + (programId to it) } ?: s.enginePending)
                if (active) back.opened(gone) else back
            }
            viewModelScope.launch(Dispatchers.Default) {
                removal.join()
                val back = planId == null || runCatching { io.github.extracteddeath.pursuitiron.engine.EngineHost.get(getApplication()).undoRemovePlan(planId) }.getOrDefault(false)
                if (!back) postNotice("${gone.name} is back on this phone, but the engine couldn't restore it")
                if (active) syncEngineProgram(programId)
                refreshEngineToday()
            }
        }
    }

    // A program written by hand ------------------------------------------------

    private val _hand = MutableStateFlow(io.github.extracteddeath.pursuitiron.engine.HandState())
    val hand: StateFlow<io.github.extracteddeath.pursuitiron.engine.HandState> = _hand.asStateFlow()
    private var handJob: Job? = null

    /** Opens the screen. An unfinished draft comes back unless it belongs to something else. */
    fun openHandProgram(edit: Boolean) {
        val s = _uiState.value
        val planId = s.enginePlans[s.activeProgramId]
        if (edit && planId == null) {
            postNotice(
                if (s.activeProgramId in s.engineRefused) "The engine can't build ${s.activeProgram.name}, so there's nothing to change. Create a program it can build"
                else "The engine is still building this program. Try again in a moment.",
            )
            return
        }
        val kept = s.handDraft?.takeIf { it.started && it.replaces == if (edit) planId else null }
        _hand.value = io.github.extracteddeath.pursuitiron.engine.HandState(resumed = kept != null)
        if (kept != null || !edit) { showHandDraft(kept ?: iron.shared.HandDraft()); return }
        loadHandDraft(planId!!)
    }

    private fun loadHandDraft(planId: String) {
        viewModelScope.launch(Dispatchers.Default) {
            val draft = runCatching { engine().let { if (it.selectPlan(planId)) it.handProgramDraft() else null } }.getOrNull()
            if (draft == null) postNotice("This program can't be changed by hand") else showHandDraft(draft)
        }
    }

    private fun showHandDraft(draft: iron.shared.HandDraft) {
        _uiState.update { it.copy(handDraft = draft, showProgramSwitcherSheet = false, activeOverlay = ActiveOverlay.HandProgram) }
        checkHandDraft()
    }

    fun handStartOver() {
        val planId = _uiState.value.handDraft?.replaces
        _hand.value = io.github.extracteddeath.pursuitiron.engine.HandState()
        if (planId != null) loadHandDraft(planId) else showHandDraft(iron.shared.HandDraft())
    }

    fun keepHandDraft() = _hand.update { it.copy(resumed = false) }

    fun updateHandDraft(change: (iron.shared.HandDraft) -> iron.shared.HandDraft) {
        _uiState.update { s -> s.handDraft?.let { s.copy(handDraft = change(it)) } ?: s }
        _hand.update { it.copy(failed = emptyList()) }
        checkHandDraft()
    }

    // What is wrong with the draft, each day's length and what its lifts allow.
    private fun checkHandDraft() {
        handJob?.cancel()
        handJob = viewModelScope.launch(Dispatchers.Default) {
            // Typing asks once, when it pauses.
            kotlinx.coroutines.delay(200)
            val draft = _uiState.value.handDraft ?: return@launch
            runCatching {
                val engine = engine()
                val missing = draft.days.flatMap { d -> d.lifts.map { it.exerciseId } }.distinct().filter { it !in _hand.value.lifts }
                val infos = missing.mapNotNull { id -> engine.handLift(id, draft.goal)?.let { id to it } }.toMap()
                val review = engine.reviewHandProgram(draft)
                if (isActive) _hand.update { it.copy(review = review, lifts = it.lifts + infos) }
            }
        }
    }

    suspend fun cycleAction(request: kotlinx.serialization.json.JsonObject) =
        withContext(Dispatchers.Default) { engine().sekuFit(request) }

    suspend fun guideHand(draft: iron.shared.HandDraft, day: Int) =
        withContext(Dispatchers.Default) { engine().handGuidance(draft, day) }

    private val handAddLock = kotlinx.coroutines.sync.Mutex()

    fun addHandLift(day: Int, exerciseId: String) {
        viewModelScope.launch {
            handAddLock.withLock {
                val draft = _uiState.value.handDraft ?: return@withLock
                val lift = runCatching {
                    withContext(Dispatchers.Default) {
                        if (draft.guided) engine().handGuidance(draft, day, exerciseId).lift
                        else engine().handLift(exerciseId, draft.goal)?.lift
                    }
                }.getOrNull()
                if (lift == null || draft != _uiState.value.handDraft || _hand.value.busy) {
                    postNotice("Could not add this lift. Check your draft and try again.")
                } else updateHandDraft { it.addLift(day, lift) }
            }
        }
    }

    /** The new lift keeps the sets, effort and rest, and the reps and method it can also use. */
    fun swapHandLift(day: Int, at: Int, exerciseId: String) = withHandLift(exerciseId) { info ->
        updateHandDraft { d ->
            d.setLift(day, at) { old ->
                old.copy(exerciseId = exerciseId,
                    reps = if (old.reps.first() >= info.reps.first() && old.reps.last() <= info.reps.last()) old.reps else info.lift.reps,
                    method = if (info.methods.any { it.first() == old.method }) old.method else info.lift.method)
            }
        }
    }

    private fun withHandLift(exerciseId: String, use: (iron.shared.HandLiftInfo) -> Unit) {
        viewModelScope.launch(Dispatchers.Default) {
            val goal = _uiState.value.handDraft?.goal ?: return@launch
            val info = runCatching { engine().handLift(exerciseId, goal) }.getOrNull()
            if (info == null) { postNotice("That exercise can't be added here"); return@launch }
            _hand.update { it.copy(lifts = it.lifts + (exerciseId to info)) }
            use(info)
        }
    }

    fun saveHandProgram() {
        val state = _uiState.value
        val draft = state.handDraft ?: return
        if (_hand.value.busy || programLocked()) return
        _hand.update { it.copy(busy = true, tried = true, failed = emptyList()) }
        viewModelScope.launch(Dispatchers.Default) {
            val asked = runCatching {
                val engine = engineWithGym(state)
                val review = engine.reviewHandProgram(draft)
                review to if (review.ready) engine.saveHandProgram(draft) else null
            }.getOrNull()
            val saved = asked?.second as? iron.shared.HandSaved.Saved
            if (saved == null) {
                val why = if (asked == null) listOf("The program wasn't saved. Your draft is still here; try again.") else (asked.second as? iron.shared.HandSaved.Refused)?.problems.orEmpty()
                _hand.update { it.copy(busy = false, review = asked?.first ?: it.review, failed = why) }
                return@launch
            }
            // A new version takes its old one's place on the phone; the engine archives that one.
            val old = draft.replaces?.takeIf { saved.archived }?.let { plan -> state.enginePlans.entries.find { it.value == plan }?.key }
            val program = io.github.extracteddeath.pursuitiron.model.HandPrograms.program(draft, asked!!.first, old ?: "hand_${System.currentTimeMillis()}")
            lastEngineChange = null
            _uiState.update { s ->
                val programs = if (old != null && s.savedPrograms.any { it.id == old }) s.savedPrograms.map { if (it.id == old) program else it } else listOf(program) + s.savedPrograms
                s.copy(savedPrograms = programs, enginePlans = s.enginePlans + (program.id to saved.planId), enginePending = s.enginePending - program.id,
                    engineRefused = s.engineRefused - program.id, handDraft = null, activeOverlay = ActiveOverlay.None, activeTab = AppTab.Plan).opened(program)
            }
            _hand.value = io.github.extracteddeath.pursuitiron.engine.HandState()
            postNotice(if (old == null) "${program.name} is saved and is now your program" else "Saved a new version of ${program.name}, starting at week 1")
            refreshEngineToday()
        }
    }

    fun openNewProgramBuilder(mode: ProgramMode = ProgramMode.AutoCoach) {
        _uiState.update { s ->
            val cleanName = when (mode) {
                ProgramMode.AutoCoach -> "Auto Coach Cycle"
                ProgramMode.TrainingCycle -> "${s.userProfile.goal.label} Block"
                ProgramMode.CustomProgram -> "Custom Program"
            }
            s.copy(
                showProgramSwitcherSheet = false,
                builderDraft = BuilderDraft(
                    selectionSeed = kotlin.random.Random.nextInt(Int.MAX_VALUE),
                    name = cleanName,
                    mode = mode,
                    split = s.activeProgram.split,
                    splitPicked = s.activeProgram.split.engineId != null,
                    goal = s.userProfile.goal,
                    constraints = s.activeProgram.constraints.copy(
                        autoCoachEnabled = mode == ProgramMode.AutoCoach,
                    ),
                    sourceTemplateId = null,
                ),
                activeOverlay = ActiveOverlay.ProgramBuilder,
            )
        }
    }

    fun updateBuilderDraft(transform: (BuilderDraft) -> BuilderDraft) {
        _uiState.update { it.copy(builderDraft = transform(it.builderDraft)) }
    }

    fun saveBuiltProgram() {
        if (programLocked()) return
        val prevActiveId = _uiState.value.activeProgramId
        val prevPrograms = _uiState.value.savedPrograms
        val draft = _uiState.value.builderDraft
        val generated = ProgramCatalog.record(draft, id = "prog_${System.currentTimeMillis()}")
        _uiState.update { s ->
            val nextDay = generated.planDays.find { it.isToday } ?: generated.planDays.lastOrNull()
            s.copy(
                savedPrograms = listOf(generated) + s.savedPrograms,
                activeProgramId = generated.id,
                programDayDrafts = generated.dayDrafts,
                planDays = generated.planDays,
                selectedPlanDayId = nextDay?.id ?: s.selectedPlanDayId,
                selectedEditorDayId = generated.dayDrafts.firstOrNull()?.id ?: s.selectedEditorDayId,
                expandedEditorExerciseId = generated.dayDrafts.firstOrNull()?.exercises?.firstOrNull()?.id,
                selectedWeek = 1,
                workoutTitle = nextDay?.title ?: s.workoutTitle,
                programDirty = false,
                activeOverlay = ActiveOverlay.None,
                activeTab = AppTab.Plan,
            )
        }
        linkEngineProgram(generated.id, draft, "Created & activated ${generated.name}") {
            _uiState.update { it.copy(savedPrograms = prevPrograms) }
            switchProgram(prevActiveId)
        }
    }

    fun setTemplateFilter(goal: TrainingGoal?) {
        _uiState.update { it.copy(templateFilterGoal = goal) }
    }

    fun activateTemplate(templateId: String) {
        if (programLocked()) return
        val tpl = ProgramCatalog.templates.find { it.id == templateId } ?: return
        val draft = tpl.draft()
        val generated = ProgramCatalog.record(draft, id = "tpl_${tpl.id}_${System.currentTimeMillis()}")
        val prevPrograms = _uiState.value.savedPrograms
        val prevActiveId = _uiState.value.activeProgramId
        _uiState.update { s ->
            val nextDay = generated.planDays.find { it.isToday } ?: generated.planDays.lastOrNull()
            s.copy(
                savedPrograms = listOf(generated) + s.savedPrograms,
                activeProgramId = generated.id,
                programDayDrafts = generated.dayDrafts,
                planDays = generated.planDays,
                selectedPlanDayId = nextDay?.id ?: s.selectedPlanDayId,
                selectedEditorDayId = generated.dayDrafts.firstOrNull()?.id ?: s.selectedEditorDayId,
                expandedEditorExerciseId = generated.dayDrafts.firstOrNull()?.exercises?.firstOrNull()?.id,
                selectedWeek = 1,
                workoutTitle = nextDay?.title ?: s.workoutTitle,
                programDirty = false,
                activeOverlay = ActiveOverlay.None,
                activeTab = AppTab.Plan,
            )
        }
        linkEngineProgram(generated.id, draft, "Activated ${tpl.name}") {
            _uiState.update { it.copy(savedPrograms = prevPrograms) }
            switchProgram(prevActiveId)
        }
    }

    /** One of the engine's splits, opened in the builder with your goal and rules, as on the web. */
    fun buildSplit(split: ProgramSplit) {
        _uiState.update { s ->
            val days = s.activeProgram.constraints.daysPerWeek.takeIf { s.hasProgram && it in split.days } ?: split.days.first
            s.copy(
                showProgramSwitcherSheet = false,
                builderDraft = BuilderDraft(
                    selectionSeed = kotlin.random.Random.nextInt(Int.MAX_VALUE),
                    name = split.label, mode = ProgramMode.TrainingCycle, goal = s.userProfile.goal, constraints = s.activeProgram.constraints,
                ).onDays(ProgramCatalog.defaultWeekdaysFor(days)).copy(split = split, splitPicked = true),
                activeOverlay = ActiveOverlay.ProgramBuilder,
            )
        }
    }

    fun customizeTemplate(templateId: String) {
        val tpl = ProgramCatalog.templates.find { it.id == templateId } ?: return
        _uiState.update { s ->
            s.copy(
                showProgramSwitcherSheet = false,
                builderDraft = tpl.draft("${tpl.name} Copy").copy(selectionSeed = kotlin.random.Random.nextInt(Int.MAX_VALUE)),
                activeOverlay = ActiveOverlay.ProgramBuilder,
            )
        }
    }

    fun toggleDarkTheme() = _uiState.update { it.copy(isDarkTheme = !it.isDarkTheme) }
    fun setDarkTheme(dark: Boolean) = _uiState.update { it.copy(isDarkTheme = dark) }
    fun selectPalette(palette: ThemePalette) = _uiState.update { it.copy(themePalette = palette) }

    fun updateTrainingPreferences(transform: (TrainingPreferences) -> TrainingPreferences) {
        _uiState.update { s -> s.copy(trainingPrefs = transform(s.trainingPrefs)) }
    }

    fun setWeightUnit(unit: WeightUnit) {
        _uiState.update { s ->
            s.copy(
                userProfile = s.userProfile.copy(unit = unit),
                trainingPrefs = s.trainingPrefs.copy(weightUnit = unit),
            )
        }
    }

    fun toggleTrainingWeekday(day: Int) {
        if (day !in 1..7) return
        _uiState.update { s ->
            val current = s.trainingPrefs.trainingWeekdays.toMutableSet()
            if (day in current) {
                if (current.size > 1) current.remove(day)
            } else {
                current.add(day)
            }
            val nextSet = current.toSortedSet()
            val updatedPrograms = s.savedPrograms.map { prog ->
                if (prog.id == s.activeProgramId) {
                    prog.copy(constraints = prog.constraints.copy(trainingWeekdays = nextSet))
                } else prog
            }
            s.copy(
                trainingPrefs = s.trainingPrefs.copy(trainingWeekdays = nextSet),
                savedPrograms = updatedPrograms,
            )
        }
    }

    fun setFlexibleSchedule(flexible: Boolean) {
        _uiState.update { s ->
            val updatedPrograms = s.savedPrograms.map { prog ->
                if (prog.id == s.activeProgramId) {
                    prog.copy(constraints = prog.constraints.copy(flexibleSchedule = flexible))
                } else prog
            }
            s.copy(
                trainingPrefs = s.trainingPrefs.copy(flexibleSchedule = flexible),
                savedPrograms = updatedPrograms,
            )
        }
    }

    fun toggleSetting(key: String) {
        _uiState.update { s ->
            when (key) {
                "comfort" -> s.copy(comfortMotion = !s.comfortMotion)
                "keepScreenOn" -> s.copy(keepScreenOn = !s.keepScreenOn)
                "adaptiveRest" -> s.copy(adaptiveRest = !s.adaptiveRest)
                "nextSetCoaching" -> s.copy(nextSetCoaching = !s.nextSetCoaching)
                "lighterWeights" -> s.copy(lighterWeights = !s.lighterWeights)
                "stepperEntry" -> s.copy(stepperWeightEntry = !s.stepperWeightEntry)
                else -> s
            }
        }
    }

    /** Adaptive rest, next-set coaching or its lighter weights, for the active program and the ones made after it. */
    fun toggleWorkoutReview(key: String) {
        if (programLocked()) return
        toggleSetting(key)
        val s = _uiState.value
        if (s.enginePlans[s.activeProgramId] == null) return
        viewModelScope.launch(Dispatchers.Default) {
            val refused = runCatching { engine().setWorkoutReviews(s.nextSetCoaching, s.lighterWeights, s.adaptiveRest) }.getOrElse { "ENGINE_UNAVAILABLE" }
            android.util.Log.i("PursuitEngine", refused?.let { "workout suggestions refused: $it" } ?: "next-set coaching ${if (s.nextSetCoaching) "on" else "off"}, adaptive rest ${if (s.adaptiveRest) "on" else "off"}")
            if (refused == null) return@launch
            toggleSetting(key)
            postNotice(if (refused == "CUSTOM_PLAN_OPERATION_REVIEW_REQUIRED") "Not available for a program with your own lifts" else "Couldn't change this for your program")
        }
    }

    /** The switches show what the active program does. */
    private suspend fun followReviews() {
        val r = runCatching { engine().workoutReviews() }.getOrNull() ?: return
        _uiState.update { it.copy(nextSetCoaching = r.nextSet, lighterWeights = r.lighter, adaptiveRest = r.rest) }
    }

    // The engine's suggestions for the open lift, until answered.
    private val _advice = MutableStateFlow<io.github.extracteddeath.pursuitiron.engine.LoggerAdvice?>(null)
    val advice: StateFlow<io.github.extracteddeath.pursuitiron.engine.LoggerAdvice?> = _advice.asStateFlow()

    /** Asks for the open lift's suggestions once its latest set is in the engine. */
    private suspend fun loadAdvice(sync: io.github.extracteddeath.pursuitiron.engine.LiveSync) {
        val s = _uiState.value
        val lift = s.activeExercise
        val slot = sync.slots[lift.id]
        if (slot == null || !s.nextSetCoaching && !s.adaptiveRest || lift.sets.none { it.isLogged }) { _advice.value = null; return }
        val found = runCatching { engine().workoutAdvice(slot) }.getOrNull()
        val sets = sync.rows.entries.associate { (set, row) -> row to set }
        _advice.value = found?.let { io.github.extracteddeath.pursuitiron.engine.LoggerAdvice(lift.id, sets[it.nextSet?.rowId], sets[it.rest?.rowId], it) }
    }

    /** Keeps the plan as it is: one suggestion goes away, the other stays. */
    fun keepAsPlanned(nextSet: Boolean) = _advice.update { a ->
        a?.copy(advice = if (nextSet) a.advice.copy(nextSet = null) else a.advice.copy(rest = null))?.takeIf { it.advice.nextSet != null || it.advice.rest != null }
    }

    /** Applies one suggestion in the engine, then in the logger. Today only. */
    fun useAdvice(nextSet: Boolean) {
        val a = _advice.value ?: return
        val live = a.advice.nextSet
        val rest = a.advice.rest
        val id = (if (nextSet) live?.id else rest?.id) ?: return
        keepAsPlanned(nextSet)
        viewModelScope.launch(Dispatchers.Default) {
            val refused = liveLock.withLock { runCatching { engine().useAdvice(nextSet, id) }.getOrElse { "ENGINE_UNAVAILABLE" } }
            if (refused != null) {
                android.util.Log.i("PursuitEngine", "advice: $refused")
                postNotice("Not applied. The plan stays as it is")
                return@launch
            }
            if (nextSet && live != null) {
                _uiState.update { s ->
                    s.copy(workoutExercises = s.workoutExercises.map { ex ->
                        ex.copy(sets = ex.sets.map { if (it.id == a.nextSetId && !it.isLogged) it.withLoad(live.toLbs).copy(reps = live.toReps) else it })
                    })
                }
                postNotice("Next set updated · today only")
            } else if (rest != null) {
                if (_uiState.value.isRestRunning) adjustRestTimer(rest.proposedSeconds - rest.plannedSeconds)
                postNotice("Rest updated for this countdown")
            }
        }
    }

    /** Saves how the lifter feels today as the engine's check-in; the plan itself doesn't change. */
    fun selectMood(mood: ReadinessMood) {
        _uiState.update { it.copy(selectedMood = mood) }
        val feel = _engineToday.value?.feel ?: return
        _engineToday.update { it?.copy(feel = feel.choosing(mood.engineId)) }
        viewModelScope.launch(Dispatchers.Default) {
            val refused = runCatching { engine().checkIn(mood.engineId) }.getOrElse { "ENGINE_UNAVAILABLE" }
            if (refused != null) postNotice("Couldn't save how you feel")
            refreshEngineToday()
        }
    }
    fun toggleOutlineExpanded() = _uiState.update { it.copy(outlineExpanded = !it.outlineExpanded) }

    // Plan & Program Editor
    fun selectWeek(week: Int) = _uiState.update { it.copy(selectedWeek = week) }
    fun selectPlanDay(dayId: String) = _uiState.update { it.copy(selectedPlanDayId = dayId) }
    /** Leaves a lift out of every program the engine builds from now on, as the web's Exclude exercises. The engine keeps the list, shared with the web. */
    fun excludeExercise(id: String) {
        val prev = _uiState.value.bannedExerciseIds
        if (id in prev) return
        _uiState.update { it.copy(bannedExerciseIds = prev + id) }
        val name = ExerciseCatalog.findByIdOrName(id, id)?.name ?: id
        postNotice("$name is banned from new programs", "Undo") { unbanExercise(id) }
        viewModelScope.launch(Dispatchers.Default) { engineBan(id, true); refreshAfterBan() }
    }

    fun unbanExercise(banKey: String) {
        _uiState.update { s -> s.copy(bannedExerciseIds = s.bannedExerciseIds - banKey) }
        val display = ExerciseCatalog.findByIdOrName(banKey, banKey)?.name ?: banKey
        postNotice("$display can be in new programs again")
        viewModelScope.launch(Dispatchers.Default) { engineBan(banKey, false); refreshAfterBan() }
    }

    private suspend fun engineBan(id: String, banned: Boolean, swap: Boolean = false): iron.shared.BanResult? {
        val engineId = ExerciseCatalog.findByIdOrName(id)?.id ?: id
        return runCatching { engine().banLift(engineId, banned, swap) }.getOrNull()
    }

    /** The engine's ban list is the one both apps keep. Bans made here before it existed move into it once. */
    private suspend fun syncBans() {
        runCatching {
            val e = engine()
            if (!bansSynced) {
                val have = e.bannedLifts().map { it.exerciseId }.toSet()
                _uiState.value.bannedExerciseIds.mapNotNull { ExerciseCatalog.findByIdOrName(it)?.id }.filter { it !in have }.forEach { e.banLift(it) }
                bansSynced = true
            }
            val ids = e.bannedLifts().map { it.exerciseId }.toSet()
            _uiState.update { it.copy(bannedExerciseIds = ids) }
            _programFlags.value = e.programLiftFlags()
        }
    }

    private suspend fun refreshAfterBan() {
        syncBans()
        if (_uiState.value.activeOverlay == ActiveOverlay.ProgramBuilder) previewBuilder()
        _engineWeeks.value = runCatching { engine().planWeeks() }.getOrNull() ?: _engineWeeks.value
    }

    /** What can take a lift's place in the program the builder's preview shows; banned lifts left out. */
    suspend fun previewSwapOptions(dayId: String, slotId: String): iron.shared.CreationSwapOptions = withContext(Dispatchers.Default) {
        runCatching {
            val state = _uiState.value
            val request = io.github.extracteddeath.pursuitiron.engine.EngineBuilder.request(state.builderDraft, state.userProfile.experience)
                ?: return@runCatching iron.shared.CreationSwapOptions(emptyList())
            val engine = engineWithGym(state)
            engine.creationSwapOptions(fitted(engine, request, state), dayId, slotId)
        }.getOrDefault(iron.shared.CreationSwapOptions(emptyList()))
    }

    /** Swaps a lift on the builder's preview; the program is made with it. */
    fun swapOnPreview(dayId: String, slotId: String, exerciseId: String) {
        _uiState.update { s -> s.copy(builderDraft = s.builderDraft.copy(liftSwaps = s.builderDraft.liftSwaps + DraftLiftSwap(dayId, slotId, exerciseId))) }
        previewBuilder(keep = true)
    }

    /** Takes back one swap made on the preview. */
    fun undoPreviewSwap(index: Int) {
        _uiState.update { s -> s.copy(builderDraft = s.builderDraft.copy(liftSwaps = s.builderDraft.liftSwaps.filterIndexed { i, _ -> i != index })) }
        previewBuilder(keep = true)
    }

    /** Bans a lift from the builder's preview: this program and every new one leave it out. */
    fun banOnPreview(exerciseId: String, name: String) {
        _uiState.update { it.copy(bannedExerciseIds = it.bannedExerciseIds + exerciseId) }
        postNotice("$name is banned. This program and new ones leave it out", "Undo") { unbanExercise(exerciseId) }
        viewModelScope.launch(Dispatchers.Default) { engineBan(exerciseId, true); refreshAfterBan() }
    }

    /** Bans a lift from the program editor and swaps it out of this program wherever the engine can. */
    fun banInProgram(exerciseId: String, name: String, onDone: () -> Unit = {}) {
        viewModelScope.launch(Dispatchers.Default) {
            val r = if (_draftChanges.value != null) runCatching { engine().banLift(ExerciseCatalog.findByIdOrName(exerciseId)?.id ?: exerciseId, true, swap = true, draft = true) }.getOrNull()
                else engineBan(exerciseId, true, swap = true)
            if (_draftChanges.value == null) refreshAfterBan()
            syncDraftCount()
            programChanged()
            val text = when {
                r == null -> "$name couldn't be banned"
                r.swapped.isEmpty() && r.kept.isEmpty() -> "$name is banned from new programs"
                r.kept.isEmpty() -> "$name is banned and swapped for ${r.swapped.map { it.to }.distinct().joinToString(" and ")}"
                r.swapped.isEmpty() -> "$name is banned. It stays in this program: ${r.kept.first().why}"
                else -> "$name is banned and swapped for ${r.swapped.map { it.to }.distinct().joinToString(" and ")}. It stays in ${r.kept.size} ${if (r.kept.size == 1) "place" else "places"}: ${r.kept.first().why}"
            }
            withContext(Dispatchers.Main) { postNotice(text); onDone() }
        }
    }

    // Gyms & Plate Inventory
    fun selectActiveGym(gymId: String) {
        _uiState.update { it.copy(activeGymId = gymId) }
        val name = _uiState.value.activeGym.name
        postNotice("Active gym switched to $name")
    }

    fun adjustGymPlatePairs(denomination: Double, delta: Int) {
        _uiState.update { s ->
            s.copy(
                gyms = s.gyms.map { gym ->
                    if (gym.id != s.activeGymId) gym
                    else {
                        val updated = gym.platePairsOwned.toMutableMap()
                        updated[denomination] = ((updated[denomination] ?: 0) + delta).coerceIn(0, 12)
                        gym.copy(platePairsOwned = updated)
                    }
                },
            )
        }
    }

    /** Sets the active gym's equipment to a starting point (GymGear.PRESETS); stacks and added stations stay. */
    fun applyGymPreset(preset: String) {
        val gear = io.github.extracteddeath.pursuitiron.model.GymGear
        val on = gear.PRESETS[preset] ?: return
        val type = gear.PRESET_CHOICES.first { it.first == preset }.third
        _uiState.update { s ->
            s.copy(gyms = s.gyms.map { gym -> if (gym.id != s.activeGymId) gym else gym.copy(gymType = type, machines = gear.items(on, gym.machines)) })
        }
    }

    fun toggleGymMachine(machineId: String) {
        _uiState.update { s ->
            s.copy(
                gyms = s.gyms.map { gym ->
                    if (gym.id != s.activeGymId) gym
                    else gym.copy(
                        machines = gym.machines.map { m ->
                            if (m.id == machineId) m.copy(enabled = !m.enabled) else m
                        },
                    )
                },
            )
        }
    }

    fun addGym() {
        val count = _uiState.value.gyms.size + 1
        val newId = "gym_${System.currentTimeMillis()}"
        val template = _uiState.value.activeGym
        val newGym = GymProfile(
            id = newId,
            name = "Gym $count",
            subtitle = "Custom setup",
            unit = template.unit,
            gymType = GymType.Commercial,
            barWeights = BarWeightConfig(),
            dumbbells = DumbbellInventory(),
            platePairsOwned = linkedMapOf(
                45.0 to 4,
                35.0 to 0,
                25.0 to 2,
                10.0 to 2,
                5.0 to 2,
                2.5 to 2,
            ),
            machines = io.github.extracteddeath.pursuitiron.model.GymGear.items(io.github.extracteddeath.pursuitiron.model.GymGear.ALL),
        )
        _uiState.update { s ->
            s.copy(
                gyms = s.gyms + newGym,
                activeGymId = newId,
            )
        }
        postNotice("Created ${newGym.name}")
    }

    fun deleteGym(gymId: String) {
        val prev = _uiState.value.gyms
        if (prev.size <= 1) return
        val removed = prev.find { it.id == gymId } ?: return
        _uiState.update { s ->
            val next = s.gyms.filterNot { it.id == gymId }
            s.copy(
                gyms = next,
                activeGymId = if (s.activeGymId == gymId) next.first().id else s.activeGymId,
            )
        }
        postNotice("Deleted ${removed.name}", "Undo") {
            _uiState.update { it.copy(gyms = prev, activeGymId = removed.id) }
        }
    }

    fun renameActiveGym(name: String) {
        _uiState.update { s ->
            s.copy(
                gyms = s.gyms.map { gym ->
                    if (gym.id == s.activeGymId) gym.copy(name = name) else gym
                },
            )
        }
    }

    fun selectActiveGymType(type: GymType) {
        _uiState.update { s ->
            s.copy(
                gyms = s.gyms.map { gym ->
                    if (gym.id == s.activeGymId) gym.copy(gymType = type) else gym
                },
            )
        }
    }

    fun updateActiveBarWeights(config: BarWeightConfig) {
        _uiState.update { s ->
            s.copy(
                gyms = s.gyms.map { gym ->
                    if (gym.id == s.activeGymId) gym.copy(barWeights = config) else gym
                },
                toolsBarWeight = config.barbellLbs,
            )
        }
    }

    /** Replaces one machine or cable station of the active gym (its stack or attachments changed). */
    fun updateGymMachine(item: MachineToggleItem) {
        _uiState.update { s ->
            s.copy(
                gyms = s.gyms.map { gym ->
                    if (gym.id != s.activeGymId) gym
                    else gym.copy(machines = gym.machines.map { m -> if (m.id == item.id) item else m })
                },
            )
        }
    }

    fun updateActiveDumbbells(inventory: DumbbellInventory) {
        _uiState.update { s ->
            s.copy(
                gyms = s.gyms.map { gym ->
                    if (gym.id == s.activeGymId) gym.copy(dumbbells = inventory) else gym
                },
            )
        }
    }

    fun addCustomGymMachine(name: String, category: String) {
        val newItem = MachineToggleItem(
            id = "custom_${System.currentTimeMillis()}",
            name = name,
            detail = "Custom station",
            enabled = true,
            category = category,
        )
        _uiState.update { s ->
            s.copy(
                gyms = s.gyms.map { gym ->
                    if (gym.id == s.activeGymId) gym.copy(machines = gym.machines + newItem) else gym
                },
            )
        }
        postNotice("Added $name")
    }

    // Progress & Exercises
    fun selectProgressSubTab(tab: ProgressSubTab) = _uiState.update { it.copy(progressSubTab = tab) }
    fun updateExerciseSearch(query: String) = _uiState.update { it.copy(exerciseSearchQuery = query) }
    fun selectExerciseCategory(cat: ExerciseCategory) = _uiState.update { it.copy(exerciseCategory = cat) }

    fun openExerciseSheet(exerciseId: String, initialTab: Int = 0) {
        _uiState.update {
            it.copy(selectedExerciseDetailId = exerciseId, exerciseSheetTab = initialTab, showExerciseSheet = true)
        }
    }

    fun selectExerciseInline(exerciseId: String) = _uiState.update { it.copy(selectedExerciseDetailId = exerciseId) }
    fun selectExerciseSheetTab(tab: Int) = _uiState.update { it.copy(exerciseSheetTab = tab) }
    fun closeExerciseSheet() = _uiState.update { it.copy(showExerciseSheet = false) }
    fun setExerciseBenchFilter(angle: BenchAngle?) = _uiState.update { it.copy(exerciseBenchFilter = angle) }
    fun setExerciseAttachmentFilter(attachment: CableAttachment?) = _uiState.update { it.copy(exerciseAttachmentFilter = attachment) }
    fun toggleExerciseOnlyInGym() = _uiState.update { it.copy(exerciseOnlyInGym = !it.exerciseOnlyInGym) }
    fun clearExerciseSearch() = _uiState.update {
        it.copy(
            exerciseSearchQuery = "",
            exerciseCategory = ExerciseCategory.All,
            exerciseBenchFilter = null,
            exerciseAttachmentFilter = null,
            exerciseOnlyInGym = false,
        )
    }
    fun selectPrFilterType(type: PrType?) = _uiState.update { it.copy(prFilterType = type) }

    // Contextual Exercise Swapper & Catalog Picker
    fun openSwapper(
        mode: SwapperMode,
        sourceExerciseId: String? = null,
        sourceExerciseName: String? = null,
        editorExerciseId: String? = null,
        workoutExerciseId: String? = null,
    ) {
        val id = workoutExerciseId ?: _uiState.value.activeExercise.id
        if (mode == SwapperMode.AddToLogger && _uiState.value.engineWorkoutPlanId != null) loadCustomLifts() else _customLifts.value = null
        loadSwapOptions(if (mode == SwapperMode.SwapInPreview || mode == SwapperMode.SwapInLogger && _uiState.value.engineWorkoutPlanId != null && ':' in id) id.substringBefore('>') else null, inWorkout = mode == SwapperMode.SwapInLogger, swapped = _uiState.value.workoutExercises.find { it.id == id })
        _uiState.update {
            it.copy(
                swapperState = SwapperSheetState(
                    mode = mode,
                    sourceExerciseId = sourceExerciseId,
                    sourceExerciseName = sourceExerciseName,
                    editorExerciseId = editorExerciseId,
                    workoutExerciseId = workoutExerciseId,
                    todayOnly = it.engineWorkoutPlanId != null || it.isQuickWorkout,
                ),
            )
        }
    }

    // What the engine takes instead of the lift being swapped: null when the
    // engine didn't plan it, with a null list while it is still working it out.
    data class EngineSwapChoices(val options: List<iron.shared.SwapOption>?, val program: Boolean = false, val mainLift: Boolean = false)
    private val _swapChoices = MutableStateFlow<EngineSwapChoices?>(null)
    val swapChoices: StateFlow<EngineSwapChoices?> = _swapChoices.asStateFlow()
    private var swapJob: Job? = null

    private fun loadSwapOptions(slotId: String?, inWorkout: Boolean = false, swapped: WorkoutExercise? = null) {
        swapJob?.cancel()
        _swapChoices.value = slotId?.let { EngineSwapChoices(null) }
        if (slotId == null) return
        swapJob = viewModelScope.launch {
            _swapChoices.value = withContext(Dispatchers.Default) { runCatching { (if (liveStarted) engine() else engineWithGym(_uiState.value)).let { e ->
                if (!inWorkout) return@let e.swapOptions(slotId).let { EngineSwapChoices(it.options, it.program, it.mainLift) }
                // The workout's own swaps. Before its first set the engine hasn't started it, so it is started just to ask.
                val options = liveLock.withLock {
                    if (e.liveWorkout() != null) e.liveSwapOptions(slotId)
                    else if (e.startLive(null, emptyMap()).workout == null) emptyList()
                    else try { e.liveSwapOptions(slotId) } finally { withContext(kotlinx.coroutines.NonCancellable) { e.discardLive() } }
                }.ifEmpty { e.swapOptions(slotId).options }
                // With none, any lift can still be done instead, as one added for today.
                val back = swapped?.insteadOf?.takeIf { swapped.sets.none { s -> s.isLogged } }?.let { iron.shared.SwapOption(it.engineLiftId, "Back to ${it.name}", emptyList(), back = true) }
                EngineSwapChoices(listOfNotNull(back) + options.filter { it.exerciseId != back?.exerciseId }).takeIf { options.isNotEmpty() }
            } }.getOrElse { if (inWorkout) null else EngineSwapChoices(emptyList()) } }
        }
    }

    // A swap from the preview is the engine's (rewrite-engine/today-swap-host.mjs),
    // for that workout alone or in the program too; Today, Plan, the preview
    // and the workout all read it from there.
    private fun swapToday(slotId: String, exerciseId: String, scope: String = "today", operationId: String? = null, undoing: String? = null) {
        viewModelScope.launch {
            val r = withContext(Dispatchers.Default) { runCatching { engine().swapTodayLift(slotId, exerciseId, scope, operationId) }.getOrNull() }
            programChanged()
            val undo = r?.undo
            when {
                r?.swapped != true -> postNotice(r?.why ?: "The engine couldn't make this swap. Try again.")
                undoing != null -> postNotice("$undoing is back")
                undo != null -> postNotice(r.text, "Undo") { swapToday(undo.slotId, undo.exerciseId, undo.scope, undo.operationId, undoing = r.from) }
            }
        }
    }

    /** Swaps to a lift the engine takes, so the program counts it. */
    fun applyEngineSwap(option: iron.shared.SwapOption, program: Boolean = false) {
        val st = _uiState.value.swapperState ?: return
        if (st.mode == SwapperMode.SwapInPreview) {
            val slot = st.workoutExerciseId ?: return
            _uiState.update { it.copy(swapperState = null) }
            postNotice("Swapping in ${option.name}…")
            swapToday(slot, option.exerciseId, if (program) "program" else "today")
            return
        }
        if (option.back) {
            val before = _uiState.value.workoutExercises
            val id = st.workoutExerciseId?.takeIf { want -> before.any { it.id == want } } ?: _uiState.value.activeExercise.id
            val from = before.find { it.id == id }?.insteadOf
            val after = io.github.extracteddeath.pursuitiron.engine.EngineSwap.back(before, id)
            _uiState.update { it.copy(swapperState = null, workoutExercises = after ?: before, activeExerciseIndex = after?.indexOfFirst { ex -> ex.id == from?.id }?.coerceAtLeast(0) ?: it.activeExerciseIndex, activeSetIndex = 0) }
            postNotice(if (after != null) "${from?.name} is back" else "A set of this lift is done, so it stays")
            return
        }
        viewModelScope.launch {
            val lift = withContext(Dispatchers.Default) { runCatching { engine().catalog().find { it.id == option.exerciseId } }.getOrNull() }
            swapInWorkout(st, option.name) { left -> io.github.extracteddeath.pursuitiron.engine.EngineSwap.lift(left, option, lift) }
        }
    }

    private fun swapInWorkout(st: SwapperSheetState, name: String, note: String = " (today only)", make: (WorkoutExercise) -> WorkoutExercise) {
        val before = _uiState.value.workoutExercises
        val id = st.workoutExerciseId?.takeIf { want -> before.any { it.id == want } } ?: _uiState.value.activeExercise.id
        val after = io.github.extracteddeath.pursuitiron.engine.EngineSwap.replace(before, id) { WorkoutHistory.withLast(make(it), _uiState.value.workoutHistory) }
        if (after == before) {
            _uiState.update { it.copy(swapperState = null) }
            postNotice("Every set of this lift is done")
            return
        }
        // The new lift is where the old one was, or right after its logged sets.
        val at = after.indices.first { after[it] !in before }.let { i -> if (after[i].id == id) i + 1 else i }
        _uiState.update { it.copy(swapperState = null, workoutExercises = after, activeExerciseIndex = at, activeSetIndex = 0) }
        val index = before.indexOfFirst { it.id == id }
        postNotice("Swapped to $name$note", "Undo") { _uiState.update { it.copy(workoutExercises = before, activeExerciseIndex = index, activeSetIndex = 0) } }
    }

    fun closeSwapper() = _uiState.update { it.copy(swapperState = null) }

    fun updateSwapperQuery(query: String) = _uiState.update { s ->
        s.copy(swapperState = s.swapperState?.copy(query = query))
    }

    fun toggleSwapperOnlyInGym() = _uiState.update { s ->
        s.copy(swapperState = s.swapperState?.let { it.copy(onlyInGym = !it.onlyInGym) })
    }

    fun toggleSwapperBenchAngle(angle: BenchAngle) = _uiState.update { s ->
        s.copy(
            swapperState = s.swapperState?.let { st ->
                val next = if (angle in st.selectedBenchAngles) st.selectedBenchAngles - angle else st.selectedBenchAngles + angle
                st.copy(selectedBenchAngles = next)
            },
        )
    }

    fun toggleSwapperAttachment(attachment: CableAttachment) = _uiState.update { s ->
        s.copy(
            swapperState = s.swapperState?.let { st ->
                val next = if (attachment in st.selectedAttachments) st.selectedAttachments - attachment else st.selectedAttachments + attachment
                st.copy(selectedAttachments = next)
            },
        )
    }

    fun toggleSwapperEquipment(equip: EquipmentType) = _uiState.update { s ->
        s.copy(
            swapperState = s.swapperState?.let { st ->
                val next = if (equip in st.selectedEquipment) st.selectedEquipment - equip else st.selectedEquipment + equip
                st.copy(selectedEquipment = next)
            },
        )
    }

    fun applySwapSelection(catalog: CatalogExercise, permanentInProgram: Boolean = false) {
        val st = _uiState.value.swapperState ?: return
        val prevDrafts = _uiState.value.programDayDrafts
        val prevWorkout = _uiState.value.workoutExercises
        when (st.mode) {
            SwapperMode.SwapInLogger -> {
                val oldName = _uiState.value.workoutExercises.find { it.id == st.workoutExerciseId }?.name ?: _uiState.value.activeExercise.name
                // In the engine's workout the lift counts as one added for the day.
                val counted = catalog.id.takeIf { _uiState.value.engineWorkoutPlanId != null }
                if (permanentInProgram) _uiState.update { s ->
                    s.copy(
                        programDirty = true,
                        programDayDrafts = s.programDayDrafts.map { day ->
                            day.copy(exercises = day.exercises.map { ex ->
                                if (ex.name.equals(oldName, ignoreCase = true)) ex.copy(name = catalog.name, catalogId = catalog.id, isEdited = true) else ex
                            })
                        },
                    )
                }
                swapInWorkout(st, catalog.name, if (permanentInProgram) " (program & today)" else " (today only)") {
                    ExerciseCatalog.toWorkoutExercise(catalog).copy(isToday = true, addedAs = counted)
                }
            }
            SwapperMode.SwapInPreview -> return
            SwapperMode.AddToLogger -> {
                // In the engine's workout the lift goes to the program's history under the same id.
                val counted = catalog.id.takeIf { _uiState.value.engineWorkoutPlanId != null }
                val added = WorkoutHistory.withLast(ExerciseCatalog.toWorkoutExercise(catalog).copy(isToday = true, addedAs = counted)
                    .let { if (_uiState.value.isQuickWorkout) quickTargets(it) else it }, _uiState.value.workoutHistory)
                _uiState.update { s ->
                    s.copy(
                        swapperState = null,
                        workoutExercises = s.workoutExercises + added,
                        activeExerciseIndex = s.workoutExercises.size,
                        activeSetIndex = 0,
                    )
                }
                // A barbell lift past the day's barbell limit is still added; the notice says so.
                viewModelScope.launch {
                    val ids = _uiState.value.workoutExercises.map { it.engineLiftId }
                    val note = if (counted == null) null else withContext(Dispatchers.Default) { runCatching { engine().barbellLimitNote(ids) }.getOrNull() }
                    postNotice("Added ${catalog.name} to today's workout" + (note?.let { ". $it" } ?: ""), "Undo") {
                        _uiState.update { it.copy(workoutExercises = prevWorkout) }
                    }
                }
            }
        }
    }

    /** A quick workout's lift, as the web starts one: 3 × 10 at 2 reps in reserve, 90 seconds' rest, the weight set while lifting. */
    private fun quickTargets(ex: WorkoutExercise) = ex.copy(
        defaultRestSeconds = 90, setSummary = "3 × 10",
        sets = (1..3).map { n ->
            (ex.sets.firstOrNull() ?: return ex).copy(id = "${ex.id}_s$n", number = n, targetLabel = "10 reps · 2 RIR", reps = 10, rir = 2, targetRir = 2, targetRirLow = 2, targetRirHigh = 2, weightLbs = 0, exactLbs = null)
        },
    )

    /** The lifter's own lifts, and the lifts of this gym a new one can be based on. */
    data class CustomLifts(val lifts: List<iron.shared.CustomLift>, val bases: List<iron.shared.CatalogLift>)
    private val _customLifts = MutableStateFlow<CustomLifts?>(null)
    val customLifts: StateFlow<CustomLifts?> = _customLifts.asStateFlow()

    private fun loadCustomLifts() {
        _customLifts.value = null
        viewModelScope.launch(Dispatchers.Default) {
            _customLifts.value = runCatching {
                val engine = engineWithGym(_uiState.value)
                val gear = io.github.extracteddeath.pursuitiron.engine.EngineGym.from(_uiState.value.activeGym).equipment.toSet()
                CustomLifts(engine.customLifts(), engine.catalog().filter { it.possibleWith(gear) }.sortedBy { it.name })
            }.getOrNull()
        }
    }

    /** Makes a lift of the lifter's own and adds it to the workout under way. */
    fun createCustomLift(name: String, base: iron.shared.CatalogLift) {
        viewModelScope.launch {
            val r = withContext(Dispatchers.Default) { runCatching { engine().createCustomLift(name.trim(), base.id) }.getOrNull() }
            if (r?.lift != null) addCustomLift(r.lift!!, base)
            else postNotice(when (r?.reason) {
                "DUPLICATE_CUSTOM_EXERCISE_NAME" -> "You already have a lift called ${name.trim()}"
                null -> "The engine couldn't make the lift right now"
                else -> "The engine couldn't make this lift: ${io.github.extracteddeath.pursuitiron.engine.PlainReason.of(r.reason)}"
            })
        }
    }

    fun addCustomLift(lift: iron.shared.CustomLift, base: iron.shared.CatalogLift) {
        val before = _uiState.value.workoutExercises
        if (before.any { it.addedAs == lift.exerciseId }) { postNotice("${lift.name} is already in this workout"); return }
        val added = WorkoutHistory.withLast(io.github.extracteddeath.pursuitiron.engine.EngineSwap.custom(lift, base), _uiState.value.workoutHistory)
        _uiState.update { it.copy(swapperState = null, workoutExercises = before + added, activeExerciseIndex = before.size, activeSetIndex = 0) }
        postNotice("Added ${lift.name} to today's workout", "Undo") { _uiState.update { it.copy(workoutExercises = before, activeExerciseIndex = 0, activeSetIndex = 0) } }
    }

    fun toggleExerciseFavorite(exerciseId: String) {
        var nextName = ""
        var nowFav = false
        _uiState.update { s ->
            val target = s.allExercises.find { it.id == exerciseId }
            val key = target?.catalogId ?: exerciseId
            if (target != null) {
                nextName = target.name
                nowFav = key !in s.favoriteExerciseIds && exerciseId !in s.favoriteExerciseIds
            }
            val nextFavs = s.favoriteExerciseIds.toMutableSet()
            if (nowFav) {
                nextFavs.add(key)
                nextFavs.add(exerciseId)
            } else {
                nextFavs.remove(key)
                nextFavs.remove(exerciseId)
            }
            s.copy(
                favoriteExerciseIds = nextFavs,
                workoutExercises = s.workoutExercises.map { if (it.id == exerciseId) it.copy(isFavorite = nowFav) else it },
            )
        }
        if (nextName.isNotEmpty()) {
            val msg = if (nowFav) "$nextName added to favorites" else "$nextName removed from favorites"
            postNotice(msg)
        }
    }

    // Collapsible Workout Logger context pills
    fun toggleSetupChipExpanded() = _uiState.update { it.copy(setupChipExpanded = !it.setupChipExpanded) }
    fun toggleCueChipExpanded() = _uiState.update { it.copy(cueChipExpanded = !it.cueChipExpanded) }
    fun toggleRestPillExpanded() = _uiState.update { it.copy(restPillExpanded = !it.restPillExpanded) }
    fun toggleSparklineExpanded() = _uiState.update { it.copy(sparklineExpanded = !it.sparklineExpanded) }

    // Workout Logger
    private fun ensureWorkoutClockRunning() {
        if (clockJob?.isActive == true) return
        clockJob = viewModelScope.launch {
            while (true) {
                delay(1000L)
                _uiState.update { s ->
                    if (s.activeOverlay == ActiveOverlay.WorkoutLogger && !s.isWorkoutPaused) {
                        s.copy(workoutClockSeconds = s.workoutClockSeconds + 1)
                    } else s
                }
            }
        }
    }

    fun toggleWorkoutTimerPaused() {
        _uiState.update { it.copy(isWorkoutPaused = !it.isWorkoutPaused) }
    }

    fun openResetTimerDialog(show: Boolean) {
        _uiState.update { it.copy(showResetTimerDialog = show) }
    }

    fun resetWorkoutTimer() {
        _uiState.update {
            it.copy(
                workoutClockSeconds = 0,
                isWorkoutPaused = false,
                showResetTimerDialog = false,
            )
        }
        postNotice("Session timer reset to 00:00")
    }

    fun selectWorkoutExercise(index: Int) {
        _uiState.update { s ->
            if (s.workoutExercises.isEmpty()) return@update s
            val clamped = index.coerceIn(0, s.workoutExercises.lastIndex)
            val ex = s.workoutExercises[clamped]
            val firstUnlogged = ex.sets.indexOfFirst { !it.isLogged }.let { if (it == -1) 0 else it }
            s.copy(
                activeExerciseIndex = clamped,
                activeSetIndex = firstUnlogged,
                levelTargetLoad = ex.sets.getOrNull(firstUnlogged)?.weightLbs ?: 135,
                setupChipExpanded = false,
                cueChipExpanded = false,
                sparklineExpanded = false,
                supersetTransitionNote = null,
            )
        }
    }

    fun jumpToSupersetPartner() {
        val partner = _uiState.value.activeSupersetPartner ?: return
        selectWorkoutExercise(partner.partnerIndex)
    }

    fun selectActiveSet(index: Int) {
        _uiState.update { s ->
            val ex = s.activeExercise
            val clamped = index.coerceIn(0, ex.sets.lastIndex)
            s.copy(activeSetIndex = clamped, levelTargetLoad = ex.sets[clamped].weightLbs)
        }
    }

    fun toggleTargetOrLast(showLast: Boolean) = _uiState.update { it.copy(showLastInsteadOfTarget = showLast) }
    fun toggleWarmupsExpanded() = _uiState.update { it.copy(warmupsExpanded = !it.warmupsExpanded) }

    fun adjustSetWeight(setId: String, deltaLbs: Int) {
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                workoutExercises = s.workoutExercises.map { ex ->
                    if (ex.id != exId) ex
                    else ex.copy(
                        sets = ex.sets.map { set ->
                            if (set.id != setId) set
                            // Plus on a barbell lift with no weight yet starts at the empty bar.
                            else if (deltaLbs > 0 && ex.usesBarbell && ex.needsWeight(set)) set.withLoad(ex.barWeightLbs.toDouble())
                            else set.withLoad((set.load + (if (deltaLbs < 0) -set.loadStepLbs else set.loadStepLbs)).coerceIn(0.0, 995.0))
                        },
                    )
                },
            )
        }
    }

    fun adjustSetReps(setId: String, deltaReps: Int) {
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                workoutExercises = s.workoutExercises.map { ex ->
                    if (ex.id != exId) ex
                    else ex.copy(
                        sets = ex.sets.map { set ->
                            if (set.id != setId) set
                            else set.copy(reps = (set.reps + deltaReps).coerceIn(1, 50))
                        },
                    )
                },
            )
        }
    }

    fun setSetRir(setId: String, rir: Int) {
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                workoutExercises = s.workoutExercises.map { ex ->
                    if (ex.id != exId) ex
                    else ex.copy(
                        sets = ex.sets.map { set ->
                            if (set.id == setId) set.copy(rir = rir.coerceIn(0, 4), rirRated = true) else set
                        },
                    )
                },
            )
        }
    }

    fun setExactSetLoadAndReps(setId: String, weightLbs: Int, reps: Int) {
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                workoutExercises = s.workoutExercises.map { ex ->
                    if (ex.id != exId) ex
                    else ex.copy(
                        sets = ex.sets.map { set ->
                            if (set.id == setId) set.copy(weightLbs = weightLbs, reps = reps) else set
                        },
                    )
                },
            )
        }
    }

    fun applySetSuggestion(setId: String) {
        val prevExercises = _uiState.value.workoutExercises
        var appliedLabel = ""
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                workoutExercises = s.workoutExercises.map { ex ->
                    if (ex.id != exId) ex
                    else {
                        val target = ex.sets.find { it.id == setId }?.suggestion ?: return@map ex
                        appliedLabel = "${target.targetWeightLbs} lb"
                        ex.copy(
                            sets = ex.sets.map { set ->
                                when {
                                    set.id == setId -> set.copy(
                                        weightLbs = target.targetWeightLbs,
                                        suggestion = target.copy(resolved = true, applied = true),
                                    )
                                    !set.isLogged && set.number > (ex.sets.find { it.id == setId }?.number ?: 0) ->
                                        set.copy(weightLbs = target.targetWeightLbs)
                                    else -> set
                                }
                            },
                        )
                    }
                },
            )
        }
        if (appliedLabel.isNotEmpty()) {
            postNotice("Applied suggestion: remaining sets → $appliedLabel", "Undo") {
                _uiState.update { it.copy(workoutExercises = prevExercises) }
            }
        }
    }

    fun dismissSetSuggestion(setId: String) {
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                workoutExercises = s.workoutExercises.map { ex ->
                    if (ex.id != exId) ex
                    else ex.copy(
                        sets = ex.sets.map { set ->
                            if (set.id == setId && set.suggestion != null) {
                                set.copy(suggestion = set.suggestion.copy(resolved = true, applied = false))
                            } else set
                        },
                    )
                },
            )
        }
    }

    fun dismissPrCelebration() {
        _uiState.update { it.copy(prCelebrationEvent = null) }
    }

    fun toggleLogSet(setId: String) {
        _uiState.value.activeExercise.let { ex -> if (ex.sets.any { it.id == setId && ex.needsWeight(it) }) return postNotice("Enter the weight you used") }
        val prevExercises = _uiState.value.workoutExercises
        val prevActiveSet = _uiState.value.activeSetIndex
        val prevProfiles = _uiState.value.recordProfiles
        val prevEvents = _uiState.value.prEvents
        var loggedNow = false
        var setNumberLabel = ""
        var driftHint = ""
        var autoStartAmplifier = false
        var prBadgeNote = ""
        var askEngine: String? = null

        val prevActiveExercise = _uiState.value.activeExerciseIndex
        var autoAdvancePartner: SupersetPartnerInfo? = null
        var restDurationForNext = 165

        _uiState.update { s ->
            val exIdx = s.activeExerciseIndex
            val ex = s.activeExercise
            val catId = PrRecordEngine.recordKey(ex.catalogId, ex.name, ex.id)
            // A record needs an earlier workout to beat: a lift's first workout only sets the mark.
            val hasPast = WorkoutHistory.hasLift(s.workoutHistory, catId)
            // In the engine's workout the engine names the records, as its recap will.
            val engineRecords = (s.isEngineLift(ex) || ex.addedAs != null) && s.enginePlans[s.activeProgramId] == s.engineWorkoutPlanId || s.isQuickLift(ex)
            var nextProfiles = s.recordProfiles
            var reopened = false
            var nextEvents = s.prEvents
            var nextCelebration = s.prCelebrationEvent
            val updatedSets = ex.sets.map { set ->
                if (set.id != setId) set
                else {
                    val next = !set.isLogged
                    if (next) {
                        loggedNow = true
                        val drift = set.rirDriftInfo
                        // An unrated set only holds its goal, so it says nothing about effort.
                        driftHint = if (set.shownRir == null) "" else when (drift.drift) {
                            RirDrift.OnTarget -> "on goal"
                            RirDrift.Easier -> "+${drift.delta} easy"
                            RirDrift.Harder -> "${-drift.delta} harder"
                            RirDrift.EarlyFailure -> "failure, goal ${s.trainingPrefs.effortScale.named(set.targetRirLow, set.targetRirHigh)}"
                        }
                        val sessionVol = ex.sets.filter { it.isLogged }.sumOf { it.weightLbs * (it.reps + it.restPauseClusters.sum()) } +
                            (set.weightLbs * (set.reps + set.restPauseClusters.sum()))
                        val evaluated = PrRecordEngine.evaluateSet(
                            existing = s.recordProfiles[catId],
                            exerciseId = catId,
                            exerciseName = ex.name,
                            weightLbs = set.weightLbs,
                            reps = set.reps + set.restPauseClusters.sum(),
                            sessionTotalVolumeLbs = sessionVol,
                        )
                        if (engineRecords) askEngine = ex.id
                        val eval = if (hasPast && !engineRecords) evaluated else evaluated.copy(achievedTypes = emptyList(), newEvents = emptyList())
                        nextProfiles = s.recordProfiles + (catId to eval.updatedProfile)
                        if (eval.newEvents.isNotEmpty()) {
                            nextEvents = eval.newEvents + s.prEvents
                            prBadgeNote = " · ${eval.achievedTypes.joinToString("/") { it.shortBadge }}"
                            val leadType = eval.achievedTypes.firstOrNull()
                            val valueStr = when (leadType) {
                                PrType.E1rm -> "${eval.updatedProfile.bestE1rmLbs} lb"
                                PrType.Weight -> "${set.weightLbs} lb"
                                PrType.SetVolume -> "${set.weightLbs * set.reps} lb"
                                PrType.SessionVolume -> "$sessionVol lb"
                                PrType.RepPr, PrType.RepCountBest -> "${set.weightLbs}×${set.reps}"
                                null -> "${set.weightLbs}×${set.reps}"
                            }
                            nextCelebration = PrCelebrationEvent(
                                id = System.nanoTime(),
                                liftName = ex.name,
                                badgeText = eval.achievedTypes.joinToString(" · ") { it.shortBadge },
                                valueLabel = valueStr,
                            )
                        }
                        val rpSuffix = if (set.restPauseClusters.isNotEmpty()) {
                            " + RP ${set.restPauseClusters.joinToString("+")}"
                        } else ""
                        setNumberLabel = "Set ${set.number} · ${set.weightLbs}×${set.reps}$rpSuffix${if (driftHint.isEmpty()) "" else " ($driftHint)"}$prBadgeNote"
                        set.copy(
                            isLogged = true,
                            isPr = eval.achievedTypes.isNotEmpty(),
                            prTypes = eval.achievedTypes,
                        )
                    } else {
                        reopened = true
                        set.copy(isLogged = false)
                    }
                }
            }
            val updatedExercises = s.workoutExercises.mapIndexed { i, item ->
                if (i == exIdx) item.copy(sets = updatedSets) else item
            }
            val allLogged = updatedSets.all { it.isLogged }
            val nextAmp = if (allLogged && ex.amplifier?.status == AmplifierStatus.Planned) {
                autoStartAmplifier = true
                ex.amplifier.copy(
                    status = AmplifierStatus.Active,
                    currentStageIndex = 0,
                    interStageSecondsRemaining = ex.amplifier.restSecondsBetweenStages,
                )
            } else ex.amplifier

            val finalExercises = updatedExercises.mapIndexed { i, item ->
                if (i == exIdx) item.copy(amplifier = nextAmp) else item
            }

            // Superset auto-advance: switch to partner lift if it still has unlogged sets
            val partner = if (loggedNow && !autoStartAmplifier) {
                WorkoutFocusEngine.findSupersetPartner(finalExercises, exIdx)
                    ?.takeIf { it.partnerHasUnlogged }
            } else null

            val bonusRest = s.activeExerciseRestBonusSec[ex.id] ?: 0
            // The set's own rest first: a heavy first set can rest longer than the back-offs.
            val baseRest = ex.sets.find { it.id == setId }?.restSeconds?.takeIf { it > 0 }
                ?: if (ex.defaultRestSeconds > 0) ex.defaultRestSeconds else 165
            val nextExIdx: Int
            val nextActiveSet: Int
            val transitionNote: String?

            if (partner != null) {
                autoAdvancePartner = partner
                nextExIdx = partner.partnerIndex
                val partnerSets = finalExercises[partner.partnerIndex].sets
                nextActiveSet = partnerSets.indexOfFirst { !it.isLogged }.let { if (it == -1) 0 else it }
                restDurationForNext = partner.intraPairRestSeconds
                transitionNote = "${partner.currentBadge} done → up next ${partner.partnerBadge}"
            } else {
                nextExIdx = exIdx
                nextActiveSet = updatedSets.indexOfFirst { !it.isLogged }.let { if (it == -1) s.activeSetIndex else it }
                restDurationForNext = baseRest + bonusRest
                transitionNote = null
            }

            val clearingRp = s.activeRestPauseSetId == setId && loggedNow
            s.copy(
                workoutExercises = finalExercises,
                activeExerciseIndex = nextExIdx,
                activeSetIndex = nextActiveSet,
                restPillVisible = if (loggedNow) true else s.restPillVisible,
                recordProfiles = nextProfiles,
                prEvents = nextEvents,
                prCelebrationEvent = nextCelebration,
                supersetTransitionNote = if (loggedNow) transitionNote else s.supersetTransitionNote,
                activeRestPauseSetId = if (clearingRp) null else s.activeRestPauseSetId,
                isRestPauseTimerRunning = if (clearingRp) false else s.isRestPauseTimerRunning,
                restPauseSecondsRemaining = if (clearingRp) 0 else s.restPauseSecondsRemaining,
            ).let { if (reopened) it.withRecords() else it }
        }

        askEngine?.let { markEngineRecords(it, setId) }
        if (loggedNow) {
            restPauseJob?.cancel()
            if (autoStartAmplifier) {
                startAmplifierInterStageTimer()
                postNotice("Logged $setNumberLabel · Amplifier started", "Undo") {
                    _uiState.update {
                        it.copy(
                            workoutExercises = prevExercises,
                            activeExerciseIndex = prevActiveExercise,
                            activeSetIndex = prevActiveSet,
                            recordProfiles = prevProfiles,
                            prEvents = prevEvents,
                            supersetTransitionNote = null,
                        )
                    }
                }
            } else {
                restAfterSet(restDurationForNext)
                val noticeMsg = if (autoAdvancePartner != null) {
                    "Logged $setNumberLabel · Next: ${autoAdvancePartner?.partnerBadge}"
                } else {
                    "Logged $setNumberLabel"
                }
                postNotice(noticeMsg, "Undo") {
                    _uiState.update {
                        it.copy(
                            workoutExercises = prevExercises,
                            activeExerciseIndex = prevActiveExercise,
                            activeSetIndex = prevActiveSet,
                            recordProfiles = prevProfiles,
                            prEvents = prevEvents,
                            supersetTransitionNote = null,
                        )
                    }
                }
            }
        }
    }

    // Quick Rest-Pause Cluster Logging (15-20s mini-rest inside sticky rest pill)
    fun startRestPause(setId: String, durationSec: Int = _uiState.value.restPauseDurationSec) {
        val safeSec = durationSec.coerceIn(10, 30)
        stopRest()
        restPauseJob?.cancel()
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                activeRestPauseSetId = setId,
                restPauseDurationSec = safeSec,
                restPauseSecondsRemaining = safeSec,
                isRestPauseTimerRunning = true,
                restPillVisible = true,
                restPillExpanded = true,
                isRestRunning = false,
                workoutExercises = s.workoutExercises.map { ex ->
                    if (ex.id != exId) ex
                    else ex.copy(
                        sets = ex.sets.map { st ->
                            if (st.id == setId) st.copy(restPauseSeconds = safeSec) else st
                        },
                    )
                },
            )
        }
        restPauseJob = viewModelScope.launch {
            while (_uiState.value.restPauseSecondsRemaining > 0 && _uiState.value.isRestPauseTimerRunning) {
                delay(1000L)
                _uiState.update { s ->
                    val next = (s.restPauseSecondsRemaining - 1).coerceAtLeast(0)
                    s.copy(restPauseSecondsRemaining = next, isRestPauseTimerRunning = next > 0)
                }
            }
        }
    }

    fun setRestPauseDuration(durationSec: Int) {
        val setId = _uiState.value.activeRestPauseSetId ?: return
        startRestPause(setId, durationSec)
    }

    fun logRestPauseCluster(reps: Int) {
        val setId = _uiState.value.activeRestPauseSetId ?: return
        val safeReps = reps.coerceIn(1, 20)
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                workoutExercises = s.workoutExercises.map { ex ->
                    if (ex.id != exId) ex
                    else ex.copy(
                        sets = ex.sets.map { st ->
                            if (st.id == setId) st.copy(restPauseClusters = st.restPauseClusters + safeReps) else st
                        },
                    )
                },
            )
        }
        // Automatically restart mini-rest countdown for next cluster
        startRestPause(setId, _uiState.value.restPauseDurationSec)
    }

    fun finishRestPause() {
        restPauseJob?.cancel()
        _uiState.update {
            it.copy(
                activeRestPauseSetId = null,
                isRestPauseTimerRunning = false,
                restPauseSecondsRemaining = 0,
            )
        }
    }

    // Amplifier Controls (Myo-reps & Drop sets)
    fun startActiveAmplifier() {
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                workoutExercises = s.workoutExercises.map { ex ->
                    val amp = ex.amplifier ?: return@map ex
                    if (ex.id != exId) ex
                    else ex.copy(
                        amplifier = amp.copy(
                            status = AmplifierStatus.Active,
                            currentStageIndex = 0,
                            interStageSecondsRemaining = amp.restSecondsBetweenStages,
                            stagesExpanded = true,
                        ),
                    )
                },
            )
        }
        startAmplifierInterStageTimer()
    }

    fun dismissActiveAmplifier() {
        amplifierRestJob?.cancel()
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                workoutExercises = s.workoutExercises.map { ex ->
                    val amp = ex.amplifier ?: return@map ex
                    if (ex.id == exId) ex.copy(amplifier = amp.copy(status = AmplifierStatus.Dismissed)) else ex
                },
            )
        }
    }

    fun adjustAmplifierStageReps(delta: Int) {
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                workoutExercises = s.workoutExercises.map { ex ->
                    val amp = ex.amplifier ?: return@map ex
                    if (ex.id != exId) ex
                    else {
                        val stages = amp.stages.mapIndexed { i, st ->
                            if (i == amp.currentStageIndex) st.copy(actualReps = (st.actualReps + delta).coerceIn(1, 30)) else st
                        }
                        ex.copy(amplifier = amp.copy(stages = stages))
                    }
                },
            )
        }
    }

    fun logAmplifierStage() {
        var finished = false
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                workoutExercises = s.workoutExercises.map { ex ->
                    val amp = ex.amplifier ?: return@map ex
                    if (ex.id != exId) ex
                    else {
                        val updatedStages = amp.stages.mapIndexed { i, st ->
                            if (i == amp.currentStageIndex) st.copy(isCompleted = true) else st
                        }
                        val nextIdx = amp.currentStageIndex + 1
                        if (nextIdx >= updatedStages.size) {
                            finished = true
                            ex.copy(
                                amplifier = amp.copy(
                                    status = AmplifierStatus.Completed,
                                    stages = updatedStages,
                                    interStageSecondsRemaining = 0,
                                    stagesExpanded = true,
                                ),
                            )
                        } else {
                            ex.copy(
                                amplifier = amp.copy(
                                    currentStageIndex = nextIdx,
                                    stages = updatedStages,
                                    interStageSecondsRemaining = amp.restSecondsBetweenStages,
                                ),
                            )
                        }
                    }
                },
            )
        }
        if (finished) {
            amplifierRestJob?.cancel()
            postNotice("Amplifier complete · all stages logged")
            restAfterSet(90)
        } else {
            startAmplifierInterStageTimer()
        }
    }

    fun toggleAmplifierStagesExpanded() {
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                workoutExercises = s.workoutExercises.map { ex ->
                    val amp = ex.amplifier ?: return@map ex
                    if (ex.id == exId) ex.copy(amplifier = amp.copy(stagesExpanded = !amp.stagesExpanded)) else ex
                },
            )
        }
    }

    private fun startAmplifierInterStageTimer() {
        amplifierRestJob?.cancel()
        amplifierRestJob = viewModelScope.launch {
            while (true) {
                delay(1000L)
                var keepGoing = false
                _uiState.update { s ->
                    val exId = s.activeExercise.id
                    s.copy(
                        workoutExercises = s.workoutExercises.map { ex ->
                            val amp = ex.amplifier ?: return@map ex
                            if (ex.id == exId && amp.status == AmplifierStatus.Active && amp.interStageSecondsRemaining > 0) {
                                keepGoing = true
                                ex.copy(amplifier = amp.copy(interStageSecondsRemaining = amp.interStageSecondsRemaining - 1))
                            } else ex
                        },
                    )
                }
                if (!keepGoing) break
            }
        }
    }

    fun openAddSetSheet(show: Boolean) {
        _uiState.update { it.copy(showAddSetSheet = show) }
    }

    fun addSetToActiveExercise() = addSetWithOptions(SetType.Working)

    fun addSetWithOptions(type: SetType, dropCount: Int = 2) {
        _uiState.update { s ->
            val ex = s.activeExercise
            val lastWorking = ex.sets.lastOrNull { it.type != SetType.WarmUp } ?: ex.sets.lastOrNull()
            val num = ex.sets.size + 1
            val baseWeight = lastWorking?.weightLbs ?: if (ex.usesBarbell) ex.barWeightLbs else 25
            val baseReps = lastWorking?.reps ?: 8
            val baseRir = lastWorking?.targetRir ?: 2
            val newId = "${ex.id}_${num}_${System.currentTimeMillis()}"

            val newSet = when (type) {
                SetType.WarmUp -> {
                    val step = if (ex.usesBarbell) 5 else 5
                    val warmupLoad = (((baseWeight * 0.6f) / step).toInt() * step)
                        .coerceAtLeast(if (ex.usesBarbell) ex.barWeightLbs else 5)
                    ExerciseSet(
                        id = newId,
                        number = num,
                        targetLabel = "5 @ $warmupLoad",
                        weightLbs = warmupLoad,
                        reps = 5,
                        rir = 4,
                        targetRir = 4,
                        lastWeightLbs = warmupLoad,
                        lastReps = 5,
                        type = SetType.WarmUp,
                        isUserAdded = true,
                    )
                }

                SetType.ToFailure -> ExerciseSet(
                    id = newId,
                    number = num,
                    targetLabel = "AMRAP @ $baseWeight",
                    weightLbs = baseWeight,
                    reps = baseReps,
                    rir = 0,
                    targetRir = 0,
                    targetRirLow = 0,
                    targetRirHigh = 0,
                    lastWeightLbs = baseWeight,
                    lastReps = baseReps,
                    type = SetType.ToFailure,
                    isAmrap = true,
                    amrapTargetReps = baseReps,
                    isUserAdded = true,
                )

                SetType.RestPause -> ExerciseSet(
                    id = newId,
                    number = num,
                    targetLabel = "$baseReps + RP @ $baseWeight",
                    weightLbs = baseWeight,
                    reps = baseReps,
                    rir = 0,
                    targetRir = 0,
                    targetRirLow = 0,
                    targetRirHigh = 0,
                    lastWeightLbs = baseWeight,
                    lastReps = baseReps,
                    type = SetType.RestPause,
                    restPauseSeconds = 15,
                    restPauseClusters = emptyList(),
                    isUserAdded = true,
                )

                SetType.MyoReps -> ExerciseSet(
                    id = newId,
                    number = num,
                    targetLabel = "Act + 3–5 myo (3–5r)",
                    weightLbs = baseWeight,
                    reps = baseReps.coerceAtLeast(10),
                    rir = 1,
                    targetRir = 1,
                    targetRirLow = 0,
                    targetRirHigh = 1,
                    lastWeightLbs = baseWeight,
                    lastReps = baseReps,
                    type = SetType.MyoReps,
                    restPauseSeconds = 15,
                    restPauseClusters = emptyList(),
                    myoMinReps = 3,
                    myoMaxReps = 5,
                    myoTargetMiniSets = 3,
                    myoMaxMiniSets = 5,
                    myoStoppedReason = null,
                    isUserAdded = true,
                )

                SetType.DropSet -> {
                    val safeDrops = dropCount.coerceIn(1, 5)
                    val inventory = RewriteEngineRules.buildLoadInventory(ex, s.activeGym)
                    val scaledLoads = RewriteEngineRules.buildDropSetLoads(baseWeight, safeDrops, inventory)
                    val stages = scaledLoads.mapIndexed { idx, load ->
                        DropStage(
                            id = "dr_${newId}_${idx + 1}",
                            weightLbs = load,
                            reps = baseReps.coerceAtLeast(6),
                        )
                    }
                    ExerciseSet(
                        id = newId,
                        number = num,
                        targetLabel = "$baseReps + ${stages.size} drops @ $baseWeight",
                        weightLbs = baseWeight,
                        reps = baseReps,
                        rir = 0,
                        targetRir = 0,
                        targetRirLow = 0,
                        targetRirHigh = 0,
                        lastWeightLbs = baseWeight,
                        lastReps = baseReps,
                        type = SetType.DropSet,
                        dropStages = stages,
                        dropRestSeconds = 10,
                        isUserAdded = true,
                    )
                }

                SetType.LengthenedPartials -> ExerciseSet(
                    id = newId,
                    number = num,
                    targetLabel = "$baseReps + 4–6 partials @ $baseWeight",
                    weightLbs = baseWeight,
                    reps = baseReps,
                    rir = 0,
                    targetRir = 0,
                    targetRirLow = 0,
                    targetRirHigh = 0,
                    lastWeightLbs = baseWeight,
                    lastReps = baseReps,
                    type = SetType.LengthenedPartials,
                    isUserAdded = true,
                )

                SetType.TimedHold -> ExerciseSet(
                    id = newId,
                    number = num,
                    targetLabel = "30s hold @ $baseWeight",
                    weightLbs = baseWeight,
                    reps = 1,
                    rir = 1,
                    targetRir = 1,
                    lastWeightLbs = baseWeight,
                    lastReps = 1,
                    type = SetType.TimedHold,
                    targetHoldSeconds = 30,
                    actualHoldSeconds = 30,
                    isUserAdded = true,
                )

                SetType.Tempo -> ExerciseSet(
                    id = newId,
                    number = num,
                    targetLabel = "3-1-1-0 · $baseReps @ $baseWeight",
                    weightLbs = baseWeight,
                    reps = baseReps,
                    rir = baseRir,
                    targetRir = baseRir,
                    lastWeightLbs = baseWeight,
                    lastReps = baseReps,
                    type = SetType.Tempo,
                    tempoCode = "3-1-1-0",
                    isUserAdded = true,
                )

                SetType.Working -> ExerciseSet(
                    id = newId,
                    number = num,
                    targetLabel = lastWorking?.targetLabel ?: "$baseReps @ $baseWeight",
                    weightLbs = baseWeight,
                    reps = baseReps,
                    rir = baseRir,
                    targetRir = baseRir,
                    targetRirLow = lastWorking?.targetRirLow ?: baseRir,
                    targetRirHigh = lastWorking?.targetRirHigh ?: baseRir,
                    lastWeightLbs = lastWorking?.lastWeightLbs ?: baseWeight,
                    lastReps = lastWorking?.lastReps ?: baseReps,
                    type = SetType.Working,
                    isUserAdded = true,
                )
            }

            val updatedSets = ex.sets + newSet
            s.copy(
                showAddSetSheet = false,
                activeSetIndex = updatedSets.lastIndex,
                workoutExercises = s.workoutExercises.map {
                    if (it.id == ex.id) it.copy(sets = updatedSets) else it
                },
            )
        }
        val label = when (type) {
            SetType.DropSet -> "Added drop set (${dropCount.coerceIn(1, 5)} scaled drops)"
            SetType.MyoReps -> "Added myo-reps (3 mini-sets · 3–5 reps)"
            else -> "Added ${type.title.lowercase()} set"
        }
        postNotice(label)
    }

    fun removeUserAddedSet(setId: String) {
        val prev = _uiState.value.workoutExercises
        val prevIdx = _uiState.value.activeSetIndex
        var removed = false
        _uiState.update { s ->
            val ex = s.activeExercise
            val target = ex.sets.find { it.id == setId } ?: return@update s
            if (!target.isUserAdded || ex.sets.size <= 1) return@update s
            removed = true
            val remaining = ex.sets.filterNot { it.id == setId }.mapIndexed { i, st -> st.copy(number = i + 1) }
            val nextActive = s.activeSetIndex.coerceIn(0, (remaining.lastIndex).coerceAtLeast(0))
            s.copy(
                showSetTypeSheetForId = null,
                activeSetIndex = nextActive,
                workoutExercises = s.workoutExercises.map {
                    if (it.id == ex.id) it.copy(sets = remaining) else it
                },
            )
        }
        if (removed) {
            postNotice("Removed added set", "Undo") {
                _uiState.update { it.copy(workoutExercises = prev, activeSetIndex = prevIdx) }
            }
        }
    }

    // Rest timer
    fun startRestTimer(seconds: Int = _uiState.value.restSecondsRemaining) = rest(RestClock.of(seconds, System.currentTimeMillis()))

    private fun rest(clock: RestClock) {
        _uiState.update { it.copy(restPillVisible = true) }
        RestTimer.set(getApplication(), clock, _uiState.value.trainingPrefs.restNotification)
    }

    /** The rest after a logged set. With auto-start off it waits, full, for Start. */
    private fun restAfterSet(seconds: Int) {
        val clock = RestClock.of(seconds, System.currentTimeMillis())
        rest(if (_uiState.value.trainingPrefs.autoStartRestTimer) clock else clock.pause(System.currentTimeMillis()))
    }

    /** The logger's countdown follows the one clock, whoever changes it: the logger or the notification. */
    private suspend fun followRest() = RestTimer.clock.collectLatest { clock ->
        if (clock == null) _uiState.update { if (it.restPillVisible && it.activeRestPauseSetId == null) it.copy(isRestRunning = false, restPillVisible = false, restPillExpanded = false, supersetTransitionNote = null) else it }
        else {
            var counting = false
            while (true) {
                val now = System.currentTimeMillis()
                val left = clock.left(now)
                if (left > 0 && !clock.paused) counting = true
                _uiState.update { it.copy(restSecondsRemaining = left, restTotalSeconds = clock.total, isRestRunning = clock.running(now)) }
                if (!clock.running(now)) {
                    // Rest ran out while the app is open: chime and buzz here, as the
                    // notification does when it isn't (Haiden, Dec 27: no alert was heard).
                    if (counting && left == 0 && _uiState.value.trainingPrefs.restNotification) io.github.extracteddeath.pursuitiron.platform.RestChime.play(getApplication())
                    break
                }
                delay(clock.untilTick(now))
            }
        }
    }

    private suspend fun followRestNext() = _uiState
        .map { s -> RestClock.next(s.workoutExercises, s.activeExerciseIndex, s.activeSetIndex, s.trainingPrefs.effortScale).orEmpty() }
        .distinctUntilChanged().collect(RestTimer::next)

    fun setRestPreset(seconds: Int) {
        startRestTimer(seconds)
    }

    fun adjustRestTimer(deltaSec: Int) {
        val clock = RestTimer.clock.value ?: return
        rest(clock.plus(deltaSec, System.currentTimeMillis()))
    }

    fun pauseRestTimer() {
        val clock = RestTimer.clock.value ?: return
        val now = System.currentTimeMillis()
        rest(if (clock.paused) clock.resume(now) else clock.pause(now))
    }

    private fun stopRest() = RestTimer.set(getApplication(), null, false)

    /** Android asks once, at the first rest. After that it is a switch in Settings. */
    fun restNotificationAsked() = _uiState.update { it.copy(restNotificationAsked = true) }

    fun skipRestTimer() {
        stopRest()
        restPauseJob?.cancel()
        _uiState.update {
            it.copy(
                isRestRunning = false,
                isRestPauseTimerRunning = false,
                activeRestPauseSetId = null,
                restPauseSecondsRemaining = 0,
                supersetTransitionNote = null,
                restSecondsRemaining = 165,
                restTotalSeconds = 165,
                restPillExpanded = false,
                restPillVisible = false,
            )
        }
    }

    // Sheets
    fun openLevelSheet(show: Boolean) {
        _uiState.update {
            it.copy(
                showLevelSheet = show,
                levelTargetLoad = it.activeExercise.sets.getOrNull(it.activeSetIndex)?.weightLbs ?: 220,
            )
        }
    }

    fun adjustLevelTarget(delta: Int) = _uiState.update { it.copy(levelTargetLoad = (it.levelTargetLoad + delta).coerceIn(45, 995)) }
    fun setLevelTargetExact(load: Int) = _uiState.update { it.copy(levelTargetLoad = load) }

    fun applyLevelRemainingSets() {
        val prev = _uiState.value.workoutExercises
        val target = _uiState.value.levelTargetLoad
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                showLevelSheet = false,
                workoutExercises = s.workoutExercises.map { ex ->
                    if (ex.id != exId) ex
                    else ex.copy(
                        sets = ex.sets.map { set ->
                            if (!set.isLogged && set.type == SetType.Working) set.copy(weightLbs = target) else set
                        },
                    )
                },
            )
        }
        postNotice("Leveled remaining sets to $target lb", "Undo") {
            _uiState.update { it.copy(workoutExercises = prev) }
        }
    }


    /** Reads them when the lift changes, a workout ends or an injury opens or closes: each can start or stop a note. */
    private suspend fun followNotes() {
        combine(_uiState.map { s -> (if (s.workoutExercises.isEmpty()) null else s.activeExercise.let { it.id to it.engineLiftId }) to s.injuries.map { it.id to it.isActive } }.distinctUntilChanged(), _engineToday) { key, _ -> key.first }
            .conflate().collect { lift -> loadNotes(lift) }
    }

    private suspend fun loadNotes(lift: Pair<String, String>?) {
        _liftNotes.value = if (lift == null) null else runCatching { engine().liftNotes(lift.second) }.getOrNull()?.let { lift.first to it }
    }

    fun openPinnedSetupSheet(show: Boolean) = _uiState.update { it.copy(showPinnedSetupSheet = show) }

    private fun changeNotes(done: String, change: suspend iron.shared.SharedEngine.(String) -> iron.shared.LiftNotes) {
        val (row, view) = _liftNotes.value ?: return
        viewModelScope.launch(Dispatchers.Default) {
            runCatching { engine().change(view.exerciseId) }
                .onSuccess { now -> _liftNotes.update { if (it?.first == row) row to now else it }; postNotice(done) }
                .onFailure { android.util.Log.i("PursuitEngine", "note: ${it.message}"); postNotice("Note not saved") }
        }
    }

    /** Written in the logger, so always during a workout. */
    fun saveNote(id: String?, text: String, lasts: String) = changeNotes(if (id == null) "Note added" else "Note updated") { saveLiftNote(it, id, text, lasts, during = true) }
    fun deleteNote(id: String) = changeNotes("Note deleted") { deleteLiftNote(it, id) }

    // The muscle map, read again each time Progress › Volume opens.
    private val _muscleMap = MutableStateFlow<iron.shared.MuscleMap?>(null)
    val muscleMap: StateFlow<iron.shared.MuscleMap?> = _muscleMap.asStateFlow()

    fun loadMuscleMap() {
        viewModelScope.launch(Dispatchers.Default) {
            runCatching { engine().muscleMap() }.onSuccess { _muscleMap.value = it }.onFailure { android.util.Log.i("PursuitEngine", "muscle map: ${it.message}") }
        }
    }

    /** A lift's details by the engine's id; one in the workout under way goes by its place there. */
    fun openEngineLift(id: String) {
        val ex = _uiState.value.allExercises.let { all -> all.find { it.id == id } ?: all.find { it.engineLiftId == id || it.catalogId == id } }
        if (ex == null) postNotice("This lift's details aren't on Android yet") else openExerciseSheet(ex.id, 0)
    }

    fun toggleTargetWhyExpanded() = _uiState.update { it.copy(targetWhyExpanded = !it.targetWhyExpanded) }

    fun openProgressionRulesSheet(show: Boolean) {
        val s = _uiState.value
        // How a lift progresses is the engine's: a lift it didn't plan has no rules of the phone's own to change.
        if (show && !s.isEngineLift(s.activeExercise)) return
        _uiState.update { it.copy(showProgressionRulesSheet = show) }
        _progression.value = null
        if (show) loadProgression(s.activeExercise.slotId)
    }

    /** options is null when the program has no more sessions of the lift. */
    data class EngineProgression(val slotId: String, val options: iron.shared.ProgressionOptions?)
    private val _progression = MutableStateFlow<EngineProgression?>(null)
    val progression: StateFlow<EngineProgression?> = _progression.asStateFlow()

    /**
     * Changes how a lift of the program progresses. Before the first logged set
     * the workout takes it at once, unless the lift was never logged; after that it waits for the workout to end, as
     * on the web, so logged sets are judged by the targets they were done to.
     */
    fun changeEngineProgression(change: iron.shared.ProgressionChange) {
        _uiState.update { it.copy(showProgressionRulesSheet = false) }
        val before = _uiState.value.pendingProgression
        _uiState.update { it.copy(pendingProgression = change) }
        val unlogged = change.method != null && _progression.value?.takeIf { it.slotId == change.slotId }?.options?.needs == "LOG_LIFT_FIRST"
        if (_uiState.value.hasActiveWorkout || unlogged) {
            postNotice(if (_uiState.value.hasActiveWorkout) "${change.label} after this workout" else "${change.label} once you've logged it", "Undo") { _uiState.update { it.copy(pendingProgression = before) } }
            return
        }
        viewModelScope.launch {
            if (!applyPendingProgression()) return@launch
            val state = _uiState.value
            val preview = withContext(Dispatchers.Default) { runCatching { engineWithGym(state).previewWorkout(state.workoutMinutes) }.getOrNull() } ?: return@launch
            _uiState.update { s -> if (s.hasActiveWorkout) s else s.copy(workoutExercises = io.github.extracteddeath.pursuitiron.engine.EngineTargets.replan(s.workoutExercises, preview, change.slotId, change.label.substringAfterLast(" · ").takeIf { change.method != null || change.scheme != null }).map { WorkoutHistory.withLast(it, s.workoutHistory) }) }
        }
    }

    @Volatile private var changingProgression = false

    /** Hands the engine the change waiting for it, if any. True when the program changed. */
    private suspend fun applyPendingProgression(): Boolean {
        val state = _uiState.value
        val change = state.pendingProgression ?: return false
        if (changingProgression || state.enginePlans[state.activeProgramId] != change.planId) return false
        changingProgression = true
        postNotice("Working out the new weeks…")
        val r = try {
            withContext(Dispatchers.Default) { runCatching { engineWithGym(state).changeProgression(change) }.onFailure { android.util.Log.w("PursuitEngine", "progression change", it) }.getOrNull() }
        } finally { changingProgression = false }
        android.util.Log.i("PursuitEngine", "progression change: ${r?.let { if (it.changed) "done, ${it.span}" else it.reason } ?: "engine failed"}")
        if (r == null) { postNotice("The engine couldn't change this right now; it will try again when you next open the app"); return false }
        // Still never logged: it keeps waiting for the workout that logs it.
        if (r.reason == "LOG_LIFT_FIRST") { dismissSnackbar(); return false }
        _uiState.update { if (it.pendingProgression == change) it.copy(pendingProgression = null) else it }
        // A progression saves at once; an editor draft open beside it is made again on top.
        if (r.changed && _draftChanges.value != null) withContext(Dispatchers.Default) { runCatching { engine().rebaseEditorDraft() }.getOrNull() }?.let { postNotice("$it no longer fits the program. Review your changes.") }
        programChanged()
        postNotice(
            if (r.changed) "${change.label} for ${r.span.replaceFirstChar { it.lowercase() }.ifEmpty { "your upcoming sessions" }}" + if (r.partly) "; the other weeks stay as planned" else ""
            else when (r.reason) {
                "NOTHING_TO_CHANGE", "NO_PLANNED_SESSION" -> "Nothing to change: your upcoming sessions already do this"
                "KEPT_AS_PLANNED" -> "The engine kept your upcoming sessions as planned"
                "NO_SCHEME_START" -> "This lift's block has already started, so a scheme can only start with your next block"
                "EXACT_PERCENTAGE_STOCK_REQUIRED", "EQUIPMENT_WEIGHTS_UNKNOWN" -> "Add this lift's equipment and weights to your gym first"
                else -> "The engine couldn't make this change: ${io.github.extracteddeath.pursuitiron.engine.PlainReason.of(r.reason)}"
            },
        )
        // Another one chosen while this was under way.
        if (_uiState.value.let { it.pendingProgression != null && !it.hasActiveWorkout }) return applyPendingProgression() || r.changed
        return r.changed
    }

    // Wave 3: Coaching, Injury Guardrails & Short-Session Trimmer (all opt-in with Undo)
    fun applyShortSessionPlan(plan: ShortSession.ShortSessionPlan) {
        if (plan.omittedSets <= 0) return
        val prev = _uiState.value.workoutExercises
        val byId = plan.selections.associateBy { it.exerciseId }
        _uiState.update { s ->
            val trimmed = s.workoutExercises.mapNotNull { ex ->
                val sel = byId[ex.id] ?: return@mapNotNull ex
                if (sel.selectedSets <= 0) return@mapNotNull null
                val warmups = ex.sets.filter { !it.type.countsTowardProgression }
                val working = ex.sets.filter { it.type.countsTowardProgression }
                val keptWorking = working.take(sel.selectedSets.coerceAtLeast(working.count { it.isLogged }))
                if (keptWorking.isEmpty()) return@mapNotNull null
                val finalWorking = keptWorking.mapIndexed { idx, set -> set.copy(number = idx + 1) }
                ex.copy(
                    sets = warmups + finalWorking,
                    setSummary = "${finalWorking.size} sets",
                )
            }
            val safeIdx = s.activeExerciseIndex.coerceIn(0, (trimmed.size - 1).coerceAtLeast(0))
            s.copy(
                workoutExercises = trimmed.ifEmpty { s.workoutExercises },
                activeExerciseIndex = safeIdx,
                showLineupSheet = false,
            )
        }
        postNotice("Trimmed to ~${plan.estimatedMinutes}m (−${plan.omittedSets} sets)", "Undo") {
            _uiState.update { it.copy(workoutExercises = prev) }
        }
    }

    fun openCalculatorsSheet(setId: String?) = _uiState.update { it.copy(showCalculatorsSheetForSetId = setId) }

    fun applyCalculatorWeight(setId: String, weightLbs: Int) {
        val safeWeight = weightLbs.coerceIn(0, 1200)
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                showCalculatorsSheetForSetId = null,
                workoutExercises = s.workoutExercises.map { ex ->
                    if (ex.id != exId) ex
                    else ex.copy(
                        sets = ex.sets.map { st ->
                            if (st.id == setId) st.copy(weightLbs = safeWeight) else st
                        },
                    )
                },
            )
        }
        postNotice("Applied $safeWeight lb to set")
    }

    fun applyAverageLoadToRemainingSets() {
        val avg = _uiState.value.activeEngineEvaluation.averageLoadLbs ?: return
        val prev = _uiState.value.workoutExercises
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                workoutExercises = s.workoutExercises.map { ex ->
                    if (ex.id != exId) ex
                    else ex.copy(
                        sets = ex.sets.map { st ->
                            if (!st.isLogged && st.type.countsTowardProgression) st.copy(weightLbs = avg) else st
                        },
                    )
                },
            )
        }
        postNotice("Set remaining loads to average ($avg lb)", "Undo") {
            _uiState.update { it.copy(workoutExercises = prev) }
        }
    }

    // Inline Adaptive Set Controls (Rest-Pause / Myo-reps / Drop sets / Timed holds / Tempo)
    fun setSetClusterDuration(setId: String, durationSec: Int) {
        val safe = durationSec.coerceIn(10, 30)
        updateActiveSet(setId) { it.copy(restPauseSeconds = safe) }
    }

    fun addSetClusterReps(setId: String, reps: Int) {
        val safe = reps.coerceIn(1, 20)
        updateActiveSet(setId) { st ->
            if (st.type == SetType.MyoReps) {
                if (st.myoStoppedReason != null || st.restPauseClusters.size >= st.myoMaxMiniSets) return@updateActiveSet st
                val nextClusters = st.restPauseClusters + safe
                when {
                    safe < st.myoMinReps -> st.copy(
                        restPauseClusters = nextClusters,
                        myoTargetMiniSets = nextClusters.size,
                        myoStoppedReason = "Stopped · $safe reps fell below ${st.myoMinReps}–${st.myoMaxReps} range",
                    )
                    nextClusters.size >= st.myoTargetMiniSets && st.myoTargetMiniSets < st.myoMaxMiniSets -> st.copy(
                        restPauseClusters = nextClusters,
                        myoTargetMiniSets = (nextClusters.size + 1).coerceAtMost(st.myoMaxMiniSets),
                        myoStoppedReason = null,
                    )
                    else -> st.copy(
                        restPauseClusters = nextClusters,
                        myoStoppedReason = null,
                    )
                }
            } else {
                st.copy(restPauseClusters = st.restPauseClusters + safe)
            }
        }
    }

    fun undoLastSetCluster(setId: String) {
        updateActiveSet(setId) { st ->
            if (st.restPauseClusters.isEmpty()) st
            else {
                val trimmed = st.restPauseClusters.dropLast(1)
                if (st.type == SetType.MyoReps) {
                    st.copy(
                        restPauseClusters = trimmed,
                        myoStoppedReason = null,
                        myoTargetMiniSets = maxOf(3, trimmed.size).coerceAtMost(st.myoMaxMiniSets),
                    )
                } else {
                    st.copy(restPauseClusters = trimmed)
                }
            }
        }
    }

    fun addDropStage(setId: String) {
        updateActiveSet(setId) { st ->
            val refLoad = st.dropStages.lastOrNull()?.weightLbs ?: st.weightLbs
            val nextLoad = (((refLoad * 0.8) / 5.0).toInt() * 5).coerceAtLeast(5)
            val newStage = DropStage(
                id = "dr_${st.id}_${System.currentTimeMillis()}_${st.dropStages.size}",
                weightLbs = nextLoad,
                reps = 8,
            )
            st.copy(dropStages = st.dropStages + newStage)
        }
    }

    fun removeDropStage(setId: String, dropId: String) {
        updateActiveSet(setId) { st ->
            st.copy(dropStages = st.dropStages.filterNot { it.id == dropId })
        }
    }

    fun adjustDropStageWeight(setId: String, dropId: String, delta: Int) {
        updateActiveSet(setId) { st ->
            st.copy(
                dropStages = st.dropStages.map { dr ->
                    if (dr.id == dropId) dr.copy(weightLbs = (dr.weightLbs + delta).coerceIn(0, 1200)) else dr
                },
            )
        }
    }

    fun adjustDropStageReps(setId: String, dropId: String, delta: Int) {
        updateActiveSet(setId) { st ->
            st.copy(
                dropStages = st.dropStages.map { dr ->
                    if (dr.id == dropId) dr.copy(reps = (dr.reps + delta).coerceIn(1, 50)) else dr
                },
            )
        }
    }

    fun toggleDropStageLogged(setId: String, dropId: String) {
        updateActiveSet(setId) { st ->
            st.copy(
                dropStages = st.dropStages.map { dr ->
                    if (dr.id == dropId) dr.copy(isLogged = !dr.isLogged) else dr
                },
            )
        }
    }

    fun adjustHoldTargetSeconds(setId: String, delta: Int) {
        updateActiveSet(setId) { st ->
            val next = (st.targetHoldSeconds + delta).coerceIn(5, 300)
            st.copy(targetHoldSeconds = next, actualHoldSeconds = next)
        }
    }

    fun recordHoldActualSeconds(setId: String, seconds: Int) {
        updateActiveSet(setId) { st ->
            st.copy(actualHoldSeconds = seconds.coerceIn(0, 300))
        }
    }

    fun setSetTempoCode(setId: String, tempoCode: String) {
        updateActiveSet(setId) { st -> st.copy(tempoCode = tempoCode) }
    }

    private fun updateActiveSet(setId: String, transform: (ExerciseSet) -> ExerciseSet) {
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                workoutExercises = s.workoutExercises.map { ex ->
                    if (ex.id != exId) ex
                    else ex.copy(
                        sets = ex.sets.map { st -> if (st.id == setId) transform(st) else st },
                    )
                },
            )
        }
    }

    fun openSetTypeSheet(setId: String?) = _uiState.update { it.copy(showSetTypeSheetForId = setId) }

    fun changeSetType(setId: String, type: SetType) {
        _uiState.update { s ->
            val exId = s.activeExercise.id
            s.copy(
                showSetTypeSheetForId = null,
                workoutExercises = s.workoutExercises.map { ex ->
                    if (ex.id != exId) ex
                    else ex.copy(
                        sets = ex.sets.map { set ->
                            if (set.id != setId) set
                            else {
                                when (type) {
                                    SetType.ToFailure -> set.copy(type = type, rir = 0, rirRated = true, targetRir = 0, targetRirLow = 0, targetRirHigh = 0, isAmrap = true)
                                    SetType.DropSet -> {
                                        val seeded = if (set.dropStages.isNotEmpty()) set.dropStages else {
                                            val inventory = RewriteEngineRules.buildLoadInventory(ex, s.activeGym)
                                            RewriteEngineRules.buildDropSetLoads(set.weightLbs, 2, inventory).mapIndexed { idx, load ->
                                                DropStage("dr_${set.id}_${idx + 1}", load, 8)
                                            }
                                        }
                                        set.copy(type = type, dropStages = seeded)
                                    }
                                    SetType.LengthenedPartials -> set.copy(type = type, rir = 0, targetRir = 0, targetRirLow = 0, targetRirHigh = 0)
                                    SetType.RestPause -> set.copy(type = type, restPauseSeconds = set.restPauseSeconds.coerceIn(10, 30))
                                    SetType.MyoReps -> set.copy(
                                        type = type,
                                        restPauseSeconds = set.restPauseSeconds.coerceIn(10, 30),
                                        myoMinReps = 3,
                                        myoMaxReps = 5,
                                        myoTargetMiniSets = maxOf(3, set.restPauseClusters.size).coerceAtMost(5),
                                        myoMaxMiniSets = 5,
                                        myoStoppedReason = null,
                                    )
                                    SetType.TimedHold -> set.copy(type = type, targetHoldSeconds = set.targetHoldSeconds.coerceIn(10, 180))
                                    SetType.Tempo -> set.copy(type = type, tempoCode = set.tempoCode.ifBlank { "3-1-1-0" })
                                    else -> set.copy(type = type)
                                }
                            }
                        },
                    )
                },
            )
        }
    }

    fun openLineupSheet(show: Boolean) = _uiState.update { it.copy(showLineupSheet = show) }

    fun moveExerciseInLineup(index: Int, delta: Int) {
        reorderExerciseInLineup(index, index + delta)
    }

    fun reorderExerciseInLineup(fromIndex: Int, toIndex: Int) {
        _uiState.update { s ->
            val list = s.workoutExercises.toMutableList()
            if (list.isEmpty()) return@update s
            val safeFrom = fromIndex.coerceIn(0, list.lastIndex)
            val safeTo = toIndex.coerceIn(0, list.lastIndex)
            if (safeFrom == safeTo) return@update s
            val activeId = list.getOrNull(s.activeExerciseIndex)?.id
            val moved = list.removeAt(safeFrom)
            list.add(safeTo, moved)
            val nextActiveIndex = activeId?.let { id -> list.indexOfFirst { it.id == id } }
                ?.takeIf { it >= 0 }
                ?: safeTo
            s.copy(workoutExercises = list, activeExerciseIndex = nextActiveIndex)
        }
    }

    fun openHurtSheet(show: Boolean) = _uiState.update { it.copy(showHurtSheet = show) }

    fun setHurtLighter(lbs: Int?) = _uiState.update { it.copy(hurtLighterLbs = lbs) }

    fun selectHurtDetails(part: String? = null, severity: String? = null, action: String? = null) {
        _uiState.update {
            it.copy(
                hurtBodyPart = part ?: it.hurtBodyPart,
                hurtSeverity = severity ?: it.hurtSeverity,
                hurtAction = action ?: it.hurtAction,
            )
        }
    }

    /**
     * Something hurt, as the web's pain sheet does it: the report goes to the
     * engine's injury journal, then today's rest of the lift changes through
     * the engine (fewer sets, a lighter weight, stop it), or a swap is picked.
     */
    fun submitHurtReport() {
        val s = _uiState.value
        val ex = s.activeExercise
        val region = INJURY_REGIONS[s.hurtBodyPart] ?: "knee"
        val level = when (s.hurtSeverity) { "Mild" -> "twinge"; "Sharp" -> "sharp"; else -> "sore" }
        val impact = when (s.hurtAction) { "Keep going", "Swap for today" -> "monitor"; "Stop this lift" -> "skip"; else -> "reduce" }
        val swap = s.hurtAction == "Swap for today"
        val lighter = if (s.hurtAction == "Lighter today") s.hurtLighterLbs?.takeIf { it > 0 } else null
        if (s.hurtAction == "Lighter today" && lighter == null) { postNotice("Enter the weight for the rest of ${ex.name}"); return }
        _uiState.update { st ->
            st.copy(
                showHurtSheet = false, hurtLighterLbs = null,
                swapperState = if (swap) SwapperSheetState(
                    mode = SwapperMode.SwapInLogger,
                    sourceExerciseId = ex.catalogId ?: ExerciseCatalog.findByIdOrName(null, ex.name)?.id,
                    sourceExerciseName = ex.name,
                ) else st.swapperState,
            )
        }
        viewModelScope.launch(Dispatchers.Default) {
            val result = runCatching {
                liveLock.withLock {
                    val engine = engineWithGym(s)
                    engine.reportInjury(region, level, impact, "During ${ex.name}")?.let { return@withLock "Not logged: ${words(it)}" }
                    if (impact == "monitor") return@withLock if (swap) "Logged to your injury journal · pick a replacement" else "Logged to your injury journal · nothing else changed"
                    val live = engine.liveWorkout() ?: return@withLock "Logged to your injury journal. Today's sets change through the engine once a set of this workout is logged."
                    val target = ex.swappedTo ?: ex.addedAs ?: ex.catalogId.takeIf { _uiState.value.isQuickWorkout }
                    val lift = live.lifts.find { if (target != null) it.exerciseId == target else it.slotId == ex.slotId }
                        ?: return@withLock "Logged to your injury journal; the engine doesn't hold this lift today"
                    val change = engine.protectLift(lift.slotId, lighter?.toDouble())
                    val after = change.workout?.lifts?.find { it.slotId == lift.slotId }
                        ?: return@withLock "Logged; ${if (lighter != null) "not lowered" else "sets not changed"}: ${INJURY_LOAD_WHY[change.reason] ?: words(change.reason)}"
                    // The logger shows what the engine now has for the rest of this lift.
                    val left = after.sets.count { it.pending }
                    _uiState.update { st ->
                        st.copy(workoutExercises = st.workoutExercises.map { e ->
                            if (e.id != ex.id) e else {
                                var keep = left
                                e.copy(sets = e.sets.mapNotNull { set ->
                                    when {
                                        set.isLogged || set.type == SetType.WarmUp -> set
                                        lighter != null -> set.withLoad(lighter.toDouble())
                                        keep > 0 -> { keep--; set }
                                        else -> null
                                    }
                                })
                            }
                        })
                    }
                    refreshInjuries()
                    if (lighter != null) "Rest of ${ex.name} lowered to $lighter lb" else if (left == 0) "${ex.name} stopped for today; the rest is skipped, not failed"
                    else "Protected: ${ex.name} keeps $left more set${if (left == 1) "" else "s"}; the rest are skipped, not failed"
                }
            }.getOrElse { "Not logged: the engine couldn't be reached" }
            refreshInjuries()
            postNotice(result)
        }
    }

    /** Every lift's records from the engine's saved workouts, as the web's lists show them. */
    private suspend fun refreshRecords() {
        val all = runCatching { engine().liftRecords() }.getOrNull() ?: return
        val names = ExerciseCatalog.all.associate { it.id to it.name }
        _uiState.update { s -> s.copy(engineRecords = all.associate { r -> r.exerciseId to io.github.extracteddeath.pursuitiron.engine.EngineHistory.records(r, names[r.exerciseId] ?: r.exerciseId) }) }
    }

    /** The engine's injury journal, shown in the Injury journal and used to plan around open injuries. */
    fun refreshInjuries() {
        viewModelScope.launch(Dispatchers.Default) {
            val j = runCatching { engine().injuries() }.getOrNull() ?: return@launch
            fun day(ms: Long?) = ms?.let { java.text.SimpleDateFormat("MMM d", java.util.Locale.US).format(java.util.Date(it)) } ?: "today"
            fun entry(i: iron.shared.Injury, active: Boolean) = InjuryEntry(
                id = i.injuryId,
                location = "${INJURY_REGIONS.entries.find { it.value == i.region }?.key ?: words(i.region)} · ${i.level ?: "reported"}",
                severity = when (i.level) { "twinge" -> "Mild"; "sharp" -> "Sharp"; else -> "Moderate" },
                dateRange = if (active) "Since ${day(i.reportedAt)}" else "Fine since ${day(i.resolvedAt)}",
                summary = i.note.ifBlank { INJURY_IMPACT[i.impact] ?: "" },
                tags = listOfNotNull(INJURY_IMPACT[i.impact]),
                isActive = active,
            )
            _uiState.update { it.copy(injuries = j.active.map { i -> entry(i, true) } + j.resolved.map { i -> entry(i, false) }) }
        }
    }

    fun openFinishEarlySheet(show: Boolean) = _uiState.update { it.copy(showFinishEarlySheet = show) }

    fun completeWorkoutToRecap() {
        stopRest()
        amplifierRestJob?.cancel()
        val sessionId = _uiState.value.activeSessionId ?: "w_${System.currentTimeMillis()}"
        recordInEngine(_uiState.value.copy(activeSessionId = sessionId))
        _uiState.update { s ->
            val record = WorkoutHistory.capture(
                id = sessionId,
                title = s.workoutTitle,
                programId = s.activeProgramId,
                durationSeconds = s.workoutClockSeconds,
                effort = s.workoutEffort,
                exercises = s.workoutExercises,
                note = s.workoutNote,
            )
            // A workout with nothing logged is not history.
            val history = s.workoutHistory.filterNot { it.id == sessionId } +
                listOfNotNull(record.takeIf { it.exercises.isNotEmpty() })
            s.copy(
                workoutHistory = history,
                engineWorkoutPlanId = null,
                activeSessionId = sessionId,
                showFinishEarlySheet = false,
                isRestRunning = false,
                restPillVisible = false,
                activeOverlay = ActiveOverlay.WorkoutRecap,
            )
        }
    }

    fun selectWorkoutEffort(effort: WorkoutEffort) = _uiState.update { s ->
        s.copy(
            workoutEffort = effort,
            workoutHistory = s.workoutHistory.map { if (it.id == s.activeSessionId) it.copy(effort = effort) else it },
        )
    }

    /** Leaves the recap. The finished workout is in history; the next one is opened fresh by Start. */
    fun finishRecap() {
        _uiState.update { s ->
            s.copy(
                activeOverlay = ActiveOverlay.None,
                activeSessionId = null,
                workoutClockSeconds = 0,
                isWorkoutPaused = false,
                activeExerciseIndex = 0,
                activeSetIndex = 0,
                workoutEffort = WorkoutEffort.Right,
                workoutNote = "",
                workoutExercises = emptyList(),
            )
        }
    }

    // Coach: the engine drafts, the lifter answers. Each change re-reads Today,
    // and Plan and Coach follow it.
    fun draftNextBlock(reopen: String? = null) {
        _engineDraft.value = io.github.extracteddeath.pursuitiron.engine.DraftState(loading = true)
        viewModelScope.launch(Dispatchers.Default) {
            val draft = runCatching { engine().draftNextBlock(reopen) }.getOrElse { iron.shared.CoachDraft.Unavailable("ENGINE_UNAVAILABLE") }
            draftFocus = null
            _engineDraft.value = io.github.extracteddeath.pursuitiron.engine.DraftState(loading = false, draft = draft)
        }
    }

    // The muscles the draft on screen was made around, kept with the program once it is approved.
    private var draftFocus: Map<io.github.extracteddeath.pursuitiron.model.MuscleGroupOption, io.github.extracteddeath.pursuitiron.model.MuscleFocusState>? = null

    /** Drafts the next block again, around the muscles the lifter picks. */
    fun focusNextBlock(focus: Map<io.github.extracteddeath.pursuitiron.model.MuscleGroupOption, io.github.extracteddeath.pursuitiron.model.MuscleFocusState>) {
        _engineDraft.value = io.github.extracteddeath.pursuitiron.engine.DraftState(loading = true)
        viewModelScope.launch(Dispatchers.Default) {
            val draft = runCatching { engine().focusNextBlock(io.github.extracteddeath.pursuitiron.engine.EngineBuilder.priorities(focus)) }
                .getOrElse { iron.shared.CoachDraft.Unavailable("ENGINE_UNAVAILABLE") }
            draftFocus = focus
            _engineDraft.value = io.github.extracteddeath.pursuitiron.engine.DraftState(loading = false, draft = draft)
        }
    }

    // Check-in photos, kept only on this phone (data/ProgressPhotos.kt).
    private val photoStore = ProgressPhotos(application)
    private val _photos = MutableStateFlow<List<ProgressPhoto>>(emptyList())
    val photos: StateFlow<List<ProgressPhoto>> = _photos.asStateFlow()
    private val photoLock = kotlinx.coroutines.sync.Mutex()

    private fun changePhotos(done: String?, failed: String, change: () -> List<ProgressPhoto>) {
        viewModelScope.launch(Dispatchers.IO) {
            photoLock.withLock { runCatching(change) }
                .onSuccess { _photos.value = it; if (done != null) postNotice(done) }
                .onFailure { android.util.Log.w("ProgressPhotos", failed, it); postNotice(failed) }
        }
    }

    private fun addPhoto(uri: Uri, copied: () -> Unit = {}) {
        val weight = _uiState.value.bodyweightHistory.lastOrNull()?.weightLbs
        changePhotos("Photo added", "Couldn't add that picture") { try { photoStore.add(uri, weight) } finally { copied() } }
    }

    private fun cameraUri(): Uri =
        androidx.core.content.FileProvider.getUriForFile(getApplication(), "${getApplication<Application>().packageName}.camera", photoStore.cameraFile())

    val photoActions = io.github.extracteddeath.pursuitiron.ui.screens.PhotoActions(
        load = { changePhotos(null, "Couldn't read your photos") { photoStore.load() } },
        add = { addPhoto(it) },
        cameraTarget = ::cameraUri,
        addFromCamera = { addPhoto(cameraUri()) { photoStore.clearCamera() } },
        remove = { id -> changePhotos("Photo deleted", "Couldn't delete that photo") { photoStore.remove(id) } },
        picture = { id, side -> withContext(Dispatchers.IO) { photoStore.picture(id, side) } },
        noCamera = { postNotice("This phone has no camera app. Choose a photo instead") },
    )

    // The widget and the workout reminder, which read a saved snapshot while the app is closed.

    fun useWidgetColors(colors: SnapshotColors) { widgetColors.value = colors }
    fun noteDay() { today.value = java.time.LocalDate.now() }
    fun setReminder(on: Boolean, minuteOfDay: Int) = _uiState.update { it.copy(workoutReminder = on, reminderMinute = minuteOfDay) }

    private fun snapshotSource(s: PursuitUiState, day: java.time.LocalDate, colors: SnapshotColors?) = SnapshotSource(
        date = day, hasProgram = s.hasProgram, engineProgram = s.activeProgramId in s.enginePlans,
        trainedOn = s.workoutHistory.maxOfOrNull { it.epochDay }?.let(java.time.LocalDate::ofEpochDay),
        workoutTitle = s.workoutTitle,
        // On the recap the sets are still there, but the workout is over.
        setsLogged = if (s.activeSessionId != null && s.workoutHistory.any { it.id == s.activeSessionId }) 0 else s.loggedSetsCount,
        setsTotal = s.totalSetsCount, colors = colors, remindAt = s.reminderMinute.takeIf { s.workoutReminder },
    )

    @OptIn(FlowPreview::class)
    private suspend fun followSnapshot() {
        combine(combine(_uiState, today, widgetColors, ::snapshotSource).distinctUntilChanged(), _engineToday, _engineSchedule, _engineWeeks) { source, day, schedule, weeks ->
            // Until the theme is known the widget would lose its colours.
            if (source.colors == null) null else TodaySnapshot.of(source, day, schedule, weeks)
        }.filterNotNull().distinctUntilChanged().debounce(500).collect { TodaySnapshots.save(getApplication(), it) }
    }

    // Body measurements, kept by the engine.
    private val _measurements = MutableStateFlow<List<iron.shared.MeasuredSite>>(emptyList())
    val measurements: StateFlow<List<iron.shared.MeasuredSite>> = _measurements.asStateFlow()

    fun loadMeasurements() {
        viewModelScope.launch(Dispatchers.Default) { runCatching { engine().measurements() }.onSuccess { _measurements.value = it } }
    }

    private fun changeMeasurements(done: String, change: suspend iron.shared.SharedEngine.() -> String?) {
        viewModelScope.launch(Dispatchers.Default) {
            val refused = runCatching { engine().change() }.getOrElse { "ENGINE_UNAVAILABLE" }
            postNotice(if (refused == null) done else "Not saved. The engine couldn't take this measurement")
            loadMeasurements()
        }
    }

    fun logMeasurement(site: String, value: Double, unit: String) = changeMeasurements("Measurement added") { this.logMeasurement(site, value, unit) }

    fun removeMeasurement(id: String) = changeMeasurements("Measurement removed") { this.removeMeasurement(id) }

    fun answerDraft(draft: iron.shared.CoachDraft.Ready, accepted: Boolean) = coachChange(
        done = { if (accepted) "Block ${draft.block} approved" else "Draft declined. Your program is unchanged" },
        undoable = accepted,
        after = {
            val focus = draftFocus
            if (accepted && focus != null) _uiState.update { s ->
                s.copy(savedPrograms = s.savedPrograms.map { p -> if (p.id != s.activeProgramId) p else p.copy(constraints = p.constraints.copy(muscleFocus = focus)) })
            }
            openOverlay(ActiveOverlay.Coach)
        },
    ) { this.answerDraft(draft, accepted) }

    fun setCoachPermission(id: String, on: Boolean) = coachChange { this.setCoachPermission(id, on) }

    fun setBlockFocus(note: String) = coachChange(done = { if (note.isBlank()) "Focus cleared" else "Focus saved" }) { this.setBlockFocus(note.trim()) }

    fun setCoachProposalSize(size: String?) = coachChange { this.setCoachProposalSize(size) }

    fun setAutoCoach(on: Boolean) {
        var done = if (on) "Auto Coach is on" else "Guided: this program runs as written"
        coachChange(done = { done }, undoable = true) {
            val r = this.setAutoCoach(on)
            if (r.converted) done = "Auto Coach takes over after ${r.afterWeek?.let { "week $it" } ?: "this block"}. Your current weeks stay as they are"
            r.refused
        }
    }

    fun undoCoachDecision(id: String) = coachChange(done = { "Decision undone" }) { this.undoCoachDecision(id) }

    private suspend fun engine() = io.github.extracteddeath.pursuitiron.engine.EngineHost.get(getApplication())

    // Runs one Coach change. The engine's reason is shown when it refuses.
    private fun coachChange(done: () -> String? = { null }, undoable: Boolean = false, after: () -> Unit = {}, change: suspend iron.shared.SharedEngine.() -> String?) {
        viewModelScope.launch(Dispatchers.Default) {
            val refused = runCatching { engine().change() }.getOrElse { "ENGINE_UNAVAILABLE" }
            refreshEngineToday()
            if (refused != null) {
                postNotice("Not saved. ${io.github.extracteddeath.pursuitiron.engine.CoachText.reason(refused)}")
                return@launch
            }
            after()
            val undo = if (undoable) runCatching { engine().coach()?.history?.firstOrNull { it.canUndo }?.id }.getOrNull() else null
            val said = done()
            if (said != null && undo != null) postNotice(said, "Undo") { undoCoachDecision(undo) } else if (said != null) postNotice(said)
        }
    }

    // Schedule: each choice is the lifter's, saved by the engine, with Undo.
    fun changeSchedule(choice: iron.shared.ScheduleChoice, done: String) {
        viewModelScope.launch(Dispatchers.Default) {
            val r = runCatching { engine().changeSchedule(choice) }.getOrElse { iron.shared.ScheduleChange("ENGINE_UNAVAILABLE", null) }
            refreshEngineToday()
            val undo = r.operationId
            when {
                r.refused != null -> postNotice("Not changed. ${io.github.extracteddeath.pursuitiron.engine.ScheduleText.reason(r.refused!!)}")
                undo == null -> postNotice(done)
                else -> postNotice(done, "Undo") {
                    viewModelScope.launch(Dispatchers.Default) {
                        if (runCatching { engine().undoPlanChange(undo) }.getOrNull() == null) postNotice("The engine couldn't undo that")
                        refreshEngineToday()
                    }
                }
            }
        }
    }

    // Tools & Search
    fun selectToolsTab(tab: ToolsTab) = _uiState.update { it.copy(toolsTab = tab) }
    fun adjustToolsTargetLoad(delta: Int) = _uiState.update { it.copy(toolsTargetLoadText = (it.toolsTargetLoadText + delta).coerceIn(0, 800)) }
    fun setToolsTargetLoad(lbs: Int) = _uiState.update { it.copy(toolsTargetLoadText = lbs.coerceIn(0, 800)) }
    fun selectToolsBarWeight(barWeight: Int) = _uiState.update { it.copy(toolsBarWeight = barWeight) }

    fun adjustToolsOneRm(weightDelta: Int = 0, repsDelta: Int = 0) {
        _uiState.update {
            it.copy(
                oneRmTestWeight = (it.oneRmTestWeight + weightDelta).coerceIn(45, 800),
                oneRmTestReps = (it.oneRmTestReps + repsDelta).coerceIn(1, 20),
            )
        }
    }

    fun updateSearchQuery(query: String) = _uiState.update { it.copy(searchQuery = query) }
    fun selectSearchFilter(filter: String) = _uiState.update { it.copy(searchFilter = filter) }

    fun openAddInjurySheet(show: Boolean) = _uiState.update { it.copy(showAddInjurySheet = show) }

    /** A report from the Injury journal, saved in the engine's journal as the web saves it. */
    fun addInjury(location: String, severity: String, action: String, note: String) {
        val region = INJURY_REGIONS[location] ?: return postNotice("Pick where it hurts")
        val level = when (severity) { "Mild" -> "twinge"; "Sharp" -> "sharp"; else -> "sore" }
        val impact = when (action) { "Keep training" -> "monitor"; "Stop the lift" -> "skip"; else -> "reduce" }
        _uiState.update { it.copy(showAddInjurySheet = false) }
        viewModelScope.launch(Dispatchers.Default) {
            val why = runCatching { engine().reportInjury(region, level, impact, note.trim()) }.getOrElse { "UNAVAILABLE" }
            refreshInjuries()
            postNotice(if (why == null) "Logged $location to your injury journal" else "Not logged: ${words(why)}")
        }
    }

    /** Feels fine now (resolved), or back again (a new report on the same injury). */
    fun toggleInjuryActive(id: String) {
        val entry = _uiState.value.injuries.find { it.id == id } ?: return
        viewModelScope.launch(Dispatchers.Default) {
            val why = runCatching {
                val engine = engine()
                if (entry.isActive) engine.resolveInjury(id)
                else engine.injuries()?.resolved?.find { it.injuryId == id }?.let { engine.reportInjury(it.region, it.level ?: "sore", it.impact, it.note, id) } ?: "INJURY_NOT_FOUND"
            }.getOrElse { "UNAVAILABLE" }
            refreshInjuries()
            if (why != null) postNotice("Not changed: ${words(why)}")
        }
    }

    fun openBodyweightSheet(show: Boolean) = _uiState.update { it.copy(showBodyweightSheet = show) }

    fun logBodyweight(weightLbs: Float, note: String) {
        val prevHistory = _uiState.value.bodyweightHistory
        val prevBw = _uiState.value.bodyweightLbs
        val clamped = weightLbs.coerceIn(80f, 400f)
        val entry = BodyweightEntry(
            id = "bw_${System.currentTimeMillis()}",
            dateLabel = todayLabel(),
            weightLbs = clamped,
            note = note.trim(),
        )
        _uiState.update {
            it.copy(
                showBodyweightSheet = false,
                bodyweightLbs = clamped.toInt(),
                bodyweightHistory = it.bodyweightHistory + entry,
            )
        }
        postNotice("Logged %.1f lb".format(clamped), "Undo") {
            _uiState.update { it.copy(bodyweightHistory = prevHistory, bodyweightLbs = prevBw) }
        }
    }

    fun adjustBodyweight(delta: Int) = logBodyweight((_uiState.value.bodyweightLbs + delta).toFloat(), "")
}

/**
 * State for a first launch. The sample program, gym and workout stay so every
 * screen has something to show before the engine is connected, but nothing that
 * reads as the lifter's own past is invented: no injuries, bodyweight log or
 * PR list.
 */
private fun freshState() = PursuitUiState()

private const val NOTE_LIMIT = 2000

/** What the engine takes from another app's file. */
private const val IMPORT_LIMIT = 8 * 1024 * 1024

/** At most [limit] bytes: a file too large is found out without holding all of it. */
private fun java.io.InputStream.readNBytesUpTo(limit: Int): ByteArray {
    val out = java.io.ByteArrayOutputStream()
    val part = ByteArray(64 * 1024)
    while (out.size() < limit) {
        val n = read(part, 0, minOf(part.size, limit - out.size()))
        if (n < 0) break
        out.write(part, 0, n)
    }
    return out.toByteArray()
}

/** What the logger's numbers read when no lift is open. */
private val noExercise = WorkoutExercise(
    id = "", initials = "", name = "", subtitle = "", equipment = "", progressionMethod = "", coachingCue = "", setSummary = "",
    usesBarbell = false, primaryMuscles = emptyList(), secondaryMuscles = emptyList(), techniqueCues = emptyList(), sets = emptyList(),
    category = ExerciseCategory.All,
)

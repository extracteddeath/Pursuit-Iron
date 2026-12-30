// Pursuit Iron — model/PursuitModels.kt
//
// UI state types: tabs, overlays, readiness, set types and drop stages, the live
// workout, gyms and equipment, and the gyms every install starts with.

package io.github.extracteddeath.pursuitiron.model

import kotlin.math.roundToInt
import kotlinx.serialization.Serializable

enum class AppTab(val label: String) {
    Today("Today"),
    Plan("Plan"),
    Progress("Progress"),
    Exercises("Exercises"),
    You("You"),
}

enum class ActiveOverlay {
    None,
    WorkoutLogger,
    WorkoutRecap,
    Coach,
    CoachReview,
    Settings,
    Tools,
    Search,
    StrengthStandards,
    InjuryJournal,
    ProgramBuilder,
    ProgramTemplates,
    HandProgram,
    ProgramEditor,
    GymsAndEquipment,
    WorkoutHistory,
    Schedule,
    About,
}

/** [engineId] is the engine's name for the answer (rewrite-engine/feel-view.mjs). */
enum class ReadinessMood(val label: String, val subtitle: String, val engineId: String) {
    Fresh("Fresh", "slept well", "fresh"),
    Normal("Normal", "as usual", "normal"),
    BeatUp("Beat up", "sore or tired", "beat_up"),
}

enum class SetTypeGroup(val label: String) {
    Standard("Standard"),
    Intensity("Intensity"),
    Control("Control & Time"),
}

enum class SetType(
    val code: String,
    val title: String,
    val description: String,
    val group: SetTypeGroup = SetTypeGroup.Standard,
    val countsTowardProgression: Boolean = true,
) {
    Working("W", "Working set", "Weight, reps & RIR · counts toward progression", SetTypeGroup.Standard, true),
    WarmUp("Wu", "Warm-up", "Quick prep set · no RIR or progression impact", SetTypeGroup.Standard, false),
    ToFailure("F", "To-failure / AMRAP", "All-out set locked at 0 RIR", SetTypeGroup.Intensity, true),
    RestPause("RP", "Rest-pause / Cluster", "Activation reps + inline short-rest clusters", SetTypeGroup.Intensity, true),
    MyoReps("M", "Myo-reps", "Activation set + inline mini-set clusters", SetTypeGroup.Intensity, true),
    DropSet("D", "Drop set", "Stacked weight-drop rows inside this set", SetTypeGroup.Intensity, true),
    LengthenedPartials("LP", "Lengthened partials", "4–6 partial reps in the stretched position · 0s rest", SetTypeGroup.Intensity, true),
    TimedHold("T", "Timed hold", "Hold seconds countdown instead of reps", SetTypeGroup.Control, true),
    Tempo("Tp", "Tempo set", "Controlled cadence (E-P-C-P) with rep logging", SetTypeGroup.Control, true),
}

@Serializable
data class DropStage(
    val id: String,
    val weightLbs: Int,
    val reps: Int,
    val isLogged: Boolean = false,
)

enum class WorkoutEffort(val title: String, val subtitle: String) {
    Easy("Easy", "had more in me"),
    Right("Right", "as planned"),
    Hard("Hard", "ground it out"),
}

enum class ProgressSubTab(val label: String) {
    Overview("Overview"),
    Volume("Volume"),
    Body("Body"),
    History("History"),
}

enum class ToolsTab(val label: String) {
    Plates("Plates"),
    OneRm("1RM"),
    RirLoads("RIR loads"),
}

enum class ExerciseCategory(val label: String) {
    All("All"),
    Today("Today"),
    Favorites("Favorites"),
    Chest("Chest"),
    // Upper back, Lats and Lower back, never "Back" (shared with the web).
    UpperBack("Upper back"),
    Lats("Lats"),
    LowerBack("Lower back"),
    Legs("Legs"),
    Shoulders("Shoulders"),
    Arms("Arms"),
    Core("Core"),
}

enum class ProgressionMethod(val title: String, val shortTitle: String, val description: String, val ruleSummary: String) {
    Auto("Auto · Top set + back-off", "Auto", "Adapts top-set and back-off targets between blocks", "Top set sets the pace; back-offs stay ~10% lighter at target RIR."),
    DoubleProgression("Double progression", "Double", "Build reps across all sets, then raise the load", "Every working set hits the rep ceiling at or below goal RIR before adding weight."),
    DynamicDouble("Dynamic Double Progression", "Dynamic Double", "Each working set progresses independently from its own result", "Once an individual set hits the rep ceiling at or below goal RIR, that set bumps weight next—no waiting for the other sets."),
    RepLadder("Rep ladder", "Rep ladder", "Climb reps rung-by-rung before raising the load", "Add reps step by step across exposures; once every rung is filled, raise load and restart at the bottom rung."),
    LinearLp("Linear progression", "Linear", "Steady load increase after each successful session", "Hit your prescribed reps at goal RIR and add the standard increment next session."),
    WaveLoading("Wave loading", "Wave", "Rotate through heavy, medium, and light waves", "3-week oscillation (W1 Base · W2 Build · W3 Peak) keeps strength climbing without stalling."),
    E1rmAuto("e1RM autoregulation", "e1RM Auto", "Set back-off loads dynamically from today's top-set e1RM", "Your live top-set estimated 1RM scales every remaining back-off load to match today's readiness."),
}

enum class AmplifierType(val badge: String, val title: String) {
    MyoReps("M", "Myo-reps"),
    DropSet("D", "Drop sets"),
    RestPause("RP", "Rest-pause"),
}

enum class AmplifierStatus {
    Planned,
    Active,
    Completed,
    Unavailable,
    Dismissed,
}

@Serializable
data class AmplifierStage(
    val id: String,
    val label: String,
    val weightLbs: Int,
    val targetRepsLabel: String,
    val actualReps: Int,
    val isCompleted: Boolean = false,
)

@Serializable
data class AmplifierState(
    val type: AmplifierType,
    val status: AmplifierStatus,
    val summary: String,
    val detailNote: String,
    val restSecondsBetweenStages: Int,
    val currentStageIndex: Int = 0,
    val interStageSecondsRemaining: Int = 0,
    val stagesExpanded: Boolean = true,
    val stages: List<AmplifierStage> = emptyList(),
)

@Serializable
data class SetSuggestion(
    val deltaLabel: String,
    val targetWeightLbs: Int,
    val reason: String,
    val resolved: Boolean = false,
    val applied: Boolean = false,
)

enum class RirDrift {
    OnTarget,
    Easier,
    Harder,
    EarlyFailure,
}

data class RirDriftInfo(
    val drift: RirDrift,
    val delta: Int,
    val label: String,
    val shortBadge: String,
)

@Serializable
data class ExerciseSet(
    val id: String,
    val number: Int,
    val targetLabel: String,
    val weightLbs: Int,
    val reps: Int,
    val rir: Int,
    val targetRir: Int = rir,
    val lastWeightLbs: Int,
    val lastReps: Int,
    val type: SetType = SetType.Working,
    val isLogged: Boolean = false,
    val isPr: Boolean = false,
    val note: String? = null,
    val suggestion: SetSuggestion? = null,
    val targetRirLow: Int = targetRir,
    val targetRirHigh: Int = targetRir,
    val prTypes: List<PrType> = emptyList(),
    val restPauseClusters: List<Int> = emptyList(),
    val restPauseSeconds: Int = 15,
    val dropStages: List<DropStage> = emptyList(),
    val dropRestSeconds: Int = 10,
    val targetHoldSeconds: Int = 30,
    val actualHoldSeconds: Int = 30,
    val tempoCode: String = "3-1-1-0",
    val isAmrap: Boolean = false,
    val amrapTargetReps: Int? = null,
    val isUserAdded: Boolean = false,
    val myoMinReps: Int = 3,
    val myoMaxReps: Int = 5,
    val myoTargetMiniSets: Int = 3,
    val myoMaxMiniSets: Int = 5,
    val myoStoppedReason: String? = null,
    /**
     * The load in pounds when it isn't a whole number (a 12.5 lb dumbbell, a kg
     * load). [weightLbs] is then this rounded; if something else changes
     * [weightLbs], that wins. Read [load].
     */
    val exactLbs: Double? = null,
    /** What one tap of − or + changes the load by, in pounds. */
    val loadStepLbs: Double = 5.0,
    /** True once the lifter picks an RIR. Until then [rir] is only the goal, filled in. */
    val rirRated: Boolean = false,
    /** Rest after this set when it has its own; null uses the exercise's. */
    val restSeconds: Int? = null,
) {
    /**
     * The effort to show: what the lifter rated, or null when the set still holds
     * the goal. Sets saved before ratings were tracked count when they differ from it.
     */
    val shownRir: Int? get() = rir.takeIf { rirRated || it !in targetRirLow..targetRirHigh }

    /** The set's load in pounds. */
    val load: Double get() = exactLbs?.takeIf { it.roundToInt() == weightLbs } ?: weightLbs.toDouble()

    /** [load] as the logger shows it: 45, 12.5, 16.5. */
    val loadText: String get() = load.let { if (it % 1.0 == 0.0) "${it.toInt()}" else "${(it * 10).roundToInt() / 10.0}" }

    fun withLoad(lbs: Double): ExerciseSet = copy(weightLbs = lbs.roundToInt(), exactLbs = lbs.takeIf { it % 1.0 != 0.0 })

    val targetRirText: String
        get() = formatRirRange(targetRirLow, targetRirHigh)

    val rirDriftInfo: RirDriftInfo get() = driftInfo(EffortScale.Rir)

    /** How the set compares with its goal, worded on [scale]. */
    fun driftInfo(scale: EffortScale): RirDriftInfo {
            val rangeLabel = scale.range(targetRirLow, targetRirHigh)
            val goal = scale.named(targetRirLow, targetRirHigh)
            val badge = "${scale.value(rir)}/$rangeLabel"
            return when {
                rir == 0 && targetRirLow >= 1 -> RirDriftInfo(
                    drift = RirDrift.EarlyFailure,
                    delta = -targetRirLow,
                    label = "Hit failure early (${scale.value(0)} vs $goal goal) · monitor next set",
                    shortBadge = badge,
                )
                rir in targetRirLow..targetRirHigh -> RirDriftInfo(
                    drift = RirDrift.OnTarget,
                    delta = 0,
                    label = "On goal · inside the $goal window",
                    shortBadge = badge,
                )
                rir > targetRirHigh -> {
                    val delta = rir - targetRirHigh
                    RirDriftInfo(
                        drift = RirDrift.Easier,
                        delta = delta,
                        label = "+$delta easier than $goal goal · room to add load",
                        shortBadge = badge,
                    )
                }
                else -> {
                    val delta = targetRirLow - rir
                    RirDriftInfo(
                        drift = RirDrift.Harder,
                        delta = -delta,
                        label = "$delta harder than $goal goal · fatigue rising",
                        shortBadge = badge,
                    )
                }
            }
        }
}

/** weightLbs is null until the lift has a weight. */
@Serializable
data class WarmupTarget(val weightLbs: Double?, val reps: Int, val restSeconds: Int?)

@Serializable
data class WorkoutExercise(
    val id: String,
    val initials: String,
    val name: String,
    val subtitle: String,
    val equipment: String,
    val progressionMethod: String,
    val coachingCue: String,
    val setSummary: String,
    val usesBarbell: Boolean,
    val barWeightLbs: Int = 45,
    /** Warm-ups the plan issues before this lift; empty when it has none. */
    val warmups: List<WarmupTarget> = emptyList(),
    val supersetBadge: String? = null,
    val supersetNote: String? = null,
    val amplifier: AmplifierState? = null,
    val primaryMuscles: List<String>,
    val secondaryMuscles: List<String>,
    val techniqueCues: List<String>,
    val sets: List<ExerciseSet>,
    val category: ExerciseCategory,
    val isFavorite: Boolean = false,
    val isToday: Boolean = true,
    val catalogId: String? = null,
    val pattern: MovementPattern? = null,
    val benchAngle: BenchAngle = BenchAngle.None,
    val attachment: CableAttachment = CableAttachment.None,
    val equipmentType: EquipmentType? = null,
    val defaultRestSeconds: Int = 120,
    val progressionType: ProgressionMethod? = null,
    /** The engine's id of this lift when it is done instead of a planned one. */
    val swappedTo: String? = null,
    /** The engine's id of a lift added to its workout for the day; null when it has none. */
    val addedAs: String? = null,
    /** The engine's id of the lift its slot holds today when a swap saved for the day makes it another than the slot's own. */
    val plannedAs: String? = null,
    /** The lift this one was swapped in for today, with the sets it took over, so it can go back. */
    val insteadOf: WorkoutExercise? = null,
    /** The engine's tip for this lift today; null for a lift it didn't plan. */
    val tip: iron.shared.LoggerTip? = null,
)

data class PlateLoadResult(
    val platesPerSide: List<Double>,
    val loadedTotalLbs: Int,
    val deltaFromTargetLbs: Int,
) {
    val isExact: Boolean get() = deltaFromTargetLbs == 0
}

enum class GymType(val label: String, val subtitle: String) {
    Home("Home", "Garage, basement or home rack"),
    Commercial("Commercial", "Full gym floor & machines"),
    Garage("Garage / Barbell", "Power rack & specialty bars"),
    Hotel("Hotel / Travel", "Dumbbells & compact machines"),
    University("Rec / Studio", "Shared campus or studio"),
}

@Serializable
data class BarWeightConfig(
    val barbellLbs: Int = 45,
    val womensBarLbs: Int = 35,
    val smithBarLbs: Int = 25,
    val ezCurlBarLbs: Int = 25,
    val trapBarLbs: Int = 45,
    val ssbBarLbs: Int = 65,
)

@Serializable
data class DumbbellInventory(
    val minLbs: Int = 5,
    val maxLbs: Int = 80,
    val stepLbs: Int = 5,
    val hasFractional: Boolean = false,
) {
    private val effectiveStep: Float get() = if (stepLbs == 2) 2.5f else stepLbs.toFloat()

    val pairCount: Int
        get() = if (maxLbs < minLbs || effectiveStep <= 0f) 0 else (((maxLbs - minLbs) / effectiveStep) + 1).toInt()

    val summaryLabel: String
        get() {
            val stepText = if (stepLbs == 2) "2.5" else "$stepLbs"
            return "$minLbs–$maxLbs lb · $stepText lb steps" + if (hasFractional) " + micro" else ""
        }
}

@Serializable
data class MachineToggleItem(
    val id: String,
    val name: String,
    val detail: String,
    val enabled: Boolean,
    val category: String = "Machines",
    /** The weights this cable station or machine can be set to; null until the lifter sets it. */
    val stack: WeightStack? = null,
    /** Attachments a cable station has, by the engine's ids (see GymStations.ATTACHMENTS). */
    val attachments: List<String> = emptyList(),
)

/** A cable or machine weight stack in whole pounds: lightest, heaviest and the step between. */
@Serializable
data class WeightStack(
    val minLbs: Int,
    val maxLbs: Int,
    val stepLbs: Int,
) {
    val summaryLabel: String get() = "$minLbs–$maxLbs lb · $stepLbs lb steps"
}

/**
 * Which gym items take a weight stack, and what the engine does with it: a
 * cable station loads every cable lift (with its attachments); a machine loads
 * the lifts listed here. Other machines stay the lifter's to load.
 */
object GymStations {
    val ATTACHMENTS = listOf(
        "rope" to "Rope", "straight_bar" to "Straight bar", "ez_bar" to "EZ bar", "v_bar" to "V-bar",
        "lat_bar" to "Lat bar", "d_handle" to "D-handle", "single_handle" to "Single handle",
        "neutral_grip" to "Neutral grip", "dual_rope" to "Double rope", "wrist_cuff" to "Wrist cuff",
        "ankle_strap" to "Ankle cuff / strap",
    )
    /** What the old single "attachments" switch stood for ("V-bar, rope, straight bar"). */
    val LEGACY_ATTACHMENTS = listOf("rope", "v_bar", "straight_bar")
    val MACHINE_LIFTS: Map<String, List<String>> = mapOf(
        "leg_curl" to listOf("seated_leg_curl"),
        "leg_ext" to listOf("leg_extension"),
        "leg_press" to listOf("leg_press", "single-leg-press", "leg-press-calf"),
        "hack_a" to listOf("hack_squat"),
        "hack_b" to listOf("hack_squat"),
        "chest_press" to listOf("machine_press"),
    )
    /** Cable stations by id; an added one by its category. */
    private val STATIONS = setOf("cables", "dualcable", "latpulldown", "cablerow")
    fun isStation(m: MachineToggleItem) = m.id in STATIONS || (m.category == "Cables & Attachments" && m.id != "attachments")
    /** Stations whose one stack loads every cable lift. A pulldown or row has its own stack, so its loads stay manual. */
    fun isCable(m: MachineToggleItem) = isStation(m) && m.id != "latpulldown" && m.id != "cablerow"
    fun isMachine(m: MachineToggleItem) = m.id in MACHINE_LIFTS
    fun takesStack(m: MachineToggleItem) = isCable(m) || isMachine(m)
    fun defaultStack(m: MachineToggleItem) = if (isCable(m)) WeightStack(5, 200, 5) else WeightStack(10, 250, 10)
}

@Serializable
data class GymProfile(
    val id: String,
    val name: String,
    val subtitle: String,
    val unit: String = "lb",
    val gymType: GymType = GymType.Home,
    val barWeights: BarWeightConfig = BarWeightConfig(),
    val dumbbells: DumbbellInventory = DumbbellInventory(),
    val platePairsOwned: Map<Double, Int>,
    val machines: List<MachineToggleItem>,
) {
    fun maxLoadLbs(barWeightLbs: Int = barWeights.barbellLbs): Int {
        val totalPlates = platePairsOwned.entries.sumOf { (w, pairs) -> w * pairs * 2.0 }
        return (barWeightLbs + totalPlates).toInt()
    }
}

@Serializable
data class ProgramExerciseDraft(
    val id: String,
    val name: String,
    val sets: Int,
    val repsLow: Int,
    val repsHigh: Int,
    val rir: Int,
    val restSeconds: Int,
    val progression: ProgressionMethod,
    val isEdited: Boolean = false,
    val rirLow: Int = rir,
    val rirHigh: Int = rir,
    val supersetGroupId: String? = null,
    val catalogId: String? = null,
) {
    val prescriptionLabel: String
        get() = formatPrescription(sets, repsLow, repsHigh, rirLow, rirHigh)
}

@Serializable
data class ProgramDayDraft(
    val id: String,
    val name: String,
    val exercises: List<ProgramExerciseDraft>,
)

@Serializable
data class WeekDayCell(
    val shortDay: String,
    val status: String,
    val isDone: Boolean,
    val isToday: Boolean = false,
)

@Serializable
data class PlanDayItem(
    val id: String,
    val dayName: String,
    val dateNum: String,
    val title: String,
    val liftsCount: Int,
    val setsCount: Int,
    val durationMin: Int,
    val isDone: Boolean,
    val isToday: Boolean = false,
    val previewLifts: List<Pair<String, String>> = emptyList(),
    /** The day's status in words when the engine dates it; null uses the screen's own. */
    val badge: String? = null,
)

data class WeeklyMuscleVolume(
    val muscle: String,
    val directSets: Int,
    val creditedSets: Int,
    val todayAddedSets: Int,
    val mevTarget: Int,
    val maxScale: Int = 22,
)

@Serializable
data class BodyweightEntry(
    val id: String,
    val dateLabel: String,
    val weightLbs: Float,
    val note: String = "",
)

data class WeeklyVolumePoint(
    val weekLabel: String,
    val phase: String,
    val plannedSets: Int,
    val actualSets: Int,
)

data class SessionRecapSummary(
    val loggedSets: Int,
    val totalSets: Int,
    val totalVolumeLbs: Int,
    val prCount: Int,
    /** Average reps in reserve against the goal, over the sets the lifter rated; null when none was. */
    val avgRirDrift: Float?,
    val ratedSets: Int,
    val amplifierEffectiveReps: Int,
)

data class LiftTrend(
    val exerciseId: String,
    val name: String,
    /** Estimated max in the latest workout, in pounds. */
    val e1rm: Int,
    /** Change since the first workout shown. */
    val changeLbs: Int,
    val points: List<Float>,
)

@Serializable
data class InjuryEntry(
    val id: String,
    val location: String,
    val severity: String,
    val dateRange: String,
    val summary: String,
    val tags: List<String>,
    val isActive: Boolean,
)

fun calculateBarbellPlatesPerSide(
    totalWeightLbs: Int,
    barWeightLbs: Int = 45,
): List<Double> = calculateInventoryBarbellPlates(
    totalWeightLbs = totalWeightLbs,
    barWeightLbs = barWeightLbs,
    platePairsOwned = null,
).platesPerSide

fun calculateInventoryBarbellPlates(
    totalWeightLbs: Int,
    barWeightLbs: Int = 45,
    platePairsOwned: Map<Double, Int>?,
): PlateLoadResult {
    if (totalWeightLbs <= barWeightLbs) {
        return PlateLoadResult(emptyList(), barWeightLbs, barWeightLbs - totalWeightLbs)
    }
    var remaining = (totalWeightLbs - barWeightLbs) / 2.0
    val denominations = listOf(45.0, 35.0, 25.0, 10.0, 5.0, 2.5)
    val result = mutableListOf<Double>()
    for (plate in denominations) {
        // A plate the gym doesn't list is one it doesn't have.
        val maxPairs = if (platePairsOwned == null) 99 else platePairsOwned[plate] ?: 0
        var used = 0
        while (used < maxPairs && remaining + 0.001 >= plate) {
            result.add(plate)
            remaining -= plate
            used++
        }
    }
    val actualTotal = (barWeightLbs + result.sumOf { it * 2.0 }).toInt()
    return PlateLoadResult(
        platesPerSide = result,
        loadedTotalLbs = actualTotal,
        deltaFromTargetLbs = actualTotal - totalWeightLbs,
    )
}

fun formatPlatesPerSide(plates: List<Double>): String {
    if (plates.isEmpty()) return "bar only"
    return plates.joinToString(" · ") {
        if (it % 1.0 == 0.0) it.toInt().toString() else it.toString()
    }
}

fun estimateOneRepMax(weightLbs: Int, reps: Int): Int {
    if (reps <= 1) return weightLbs
    return (weightLbs * (1.0 + reps / 30.0)).toInt()
}

fun rirAdjustedWeight(e1rm: Int, targetReps: Int, rir: Int): Int {
    val effectiveReps = (targetReps + rir).coerceAtLeast(1)
    val raw = e1rm / (1.0 + effectiveReps / 30.0)
    return ((raw / 5.0).toInt() * 5).coerceAtLeast(45)
}

fun formatRestDuration(seconds: Int): String {
    val mins = seconds / 60
    val secs = seconds % 60
    return "%d:%02d".format(mins, secs)
}

/** The two gyms every install starts with; the lifter sets up their own in onboarding or Gyms. */
object StartingGyms {
    val all = listOf(
        GymProfile(
            id = "home",
            name = "Home gym",
            subtitle = "Default setup",
            unit = "lb",
            gymType = GymType.Home,
            barWeights = BarWeightConfig(barbellLbs = 45, womensBarLbs = 35, smithBarLbs = 25, ezCurlBarLbs = 25, trapBarLbs = 45, ssbBarLbs = 65),
            dumbbells = DumbbellInventory(minLbs = 5, maxLbs = 75, stepLbs = 5, hasFractional = true),
            platePairsOwned = linkedMapOf(
                45.0 to 4,
                35.0 to 0,
                25.0 to 2,
                10.0 to 2,
                5.0 to 2,
                2.5 to 2,
            ),
            machines = GymGear.items(GymGear.PRESETS.getValue("home")),
        ),
        GymProfile(
            id = "commercial",
            name = "Commercial gym",
            subtitle = "Full gym preset",
            unit = "lb",
            gymType = GymType.Commercial,
            barWeights = BarWeightConfig(barbellLbs = 45, womensBarLbs = 35, smithBarLbs = 25, ezCurlBarLbs = 25, trapBarLbs = 55, ssbBarLbs = 65),
            dumbbells = DumbbellInventory(minLbs = 5, maxLbs = 120, stepLbs = 5, hasFractional = false),
            platePairsOwned = linkedMapOf(
                45.0 to 10,
                35.0 to 4,
                25.0 to 6,
                10.0 to 6,
                5.0 to 4,
                2.5 to 4,
            ),
            machines = GymGear.items(GymGear.PRESETS.getValue("full")),
        ),
    )
}

/** Lifts that can be done with no weight at all. */
private val WEIGHT_OPTIONAL = setOf(EquipmentType.Bodyweight, EquipmentType.Band, EquipmentType.Small)

/**
 * The set still waits for the weight the lifter used: the plan gives none yet
 * and the lift isn't one done without. The logger leaves it blank and asks, as
 * on the web, so a set is never logged at 0 lb.
 */
fun WorkoutExercise.needsWeight(set: ExerciseSet): Boolean =
    !set.isLogged && set.load <= 0.0 && set.type != SetType.TimedHold && equipmentType != null && equipmentType !in WEIGHT_OPTIONAL

fun WorkoutExercise.weightText(set: ExerciseSet): String = if (needsWeight(set)) "" else set.loadText

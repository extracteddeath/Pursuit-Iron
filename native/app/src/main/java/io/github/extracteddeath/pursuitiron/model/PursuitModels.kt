// Pursuit Iron — model/PursuitModels.kt
//
// UI state types: tabs, overlays, readiness, set types and drop stages, the live
// workout, gyms and equipment, plus PursuitSeedData, the fixed demo dataset that
// fills screens until persistence exists.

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
    ProgramEditor,
    ProgramBuilder,
    ProgramTemplates,
    GymsAndEquipment,
    WorkoutHistory,
}

enum class ReadinessMood(val label: String, val subtitle: String) {
    Fresh("Fresh", "slept well"),
    Normal("Normal", "as usual"),
    BeatUp("Beat up", "sore or tired"),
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
    Back("Back"),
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

@Serializable
data class PinnedSetup(
    val rack: String? = null,
    val safeties: String? = null,
    val bench: String? = null,
    val pulley: String? = null,
    val note: String = "",
) {
    val chips: List<Pair<String, String>>
        get() = buildList {
            rack?.let { add("Rack" to it) }
            safeties?.let { add("Safeties" to it) }
            bench?.let { add("Bench" to it) }
            pulley?.let { add("Pulley" to it) }
        }
}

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
) {
    /** The set's load in pounds. */
    val load: Double get() = exactLbs?.takeIf { it.roundToInt() == weightLbs } ?: weightLbs.toDouble()

    /** [load] as the logger shows it: 45, 12.5, 16.5. */
    val loadText: String get() = load.let { if (it % 1.0 == 0.0) "${it.toInt()}" else "${(it * 10).roundToInt() / 10.0}" }

    fun withLoad(lbs: Double): ExerciseSet = copy(weightLbs = lbs.roundToInt(), exactLbs = lbs.takeIf { it % 1.0 != 0.0 })

    val targetRirText: String
        get() = formatRirRange(targetRirLow, targetRirHigh)

    val rirDriftInfo: RirDriftInfo
        get() {
            val rangeLabel = if (targetRirLow == targetRirHigh) "$targetRirLow" else "$targetRirLow–$targetRirHigh"
            return when {
                rir == 0 && targetRirLow >= 1 -> RirDriftInfo(
                    drift = RirDrift.EarlyFailure,
                    delta = -targetRirLow,
                    label = "Hit failure early (0 vs $rangeLabel RIR goal) · monitor next set",
                    shortBadge = "0/$rangeLabel",
                )
                rir in targetRirLow..targetRirHigh -> RirDriftInfo(
                    drift = RirDrift.OnTarget,
                    delta = 0,
                    label = "On goal · inside $rangeLabel RIR window",
                    shortBadge = "$rir/$rangeLabel",
                )
                rir > targetRirHigh -> {
                    val delta = rir - targetRirHigh
                    RirDriftInfo(
                        drift = RirDrift.Easier,
                        delta = delta,
                        label = "+$delta easier than $rangeLabel RIR goal · room to add load",
                        shortBadge = "$rir/$rangeLabel",
                    )
                }
                else -> {
                    val delta = targetRirLow - rir
                    RirDriftInfo(
                        drift = RirDrift.Harder,
                        delta = -delta,
                        label = "$delta harder than $rangeLabel RIR goal · fatigue rising",
                        shortBadge = "$rir/$rangeLabel",
                    )
                }
            }
        }
}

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
    val warmupsCount: Int = 0,
    val pinnedSetup: PinnedSetup = PinnedSetup(),
    val supersetBadge: String? = null,
    val supersetNote: String? = null,
    val amplifier: AmplifierState? = null,
    val primaryMuscles: List<String>,
    val secondaryMuscles: List<String>,
    val techniqueCues: List<String>,
    val e1rmCurrent: Int,
    val e1rmDelta: Int,
    val e1rmSeries: List<Int>,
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
    val percentageScheme: PercentageSchemeConfig? = null,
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
        "neutral_grip" to "Neutral grip", "ankle_strap" to "Ankle strap",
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
    fun isCable(m: MachineToggleItem) = m.category == "Cables & Attachments" && m.id != "attachments"
    fun isMachine(m: MachineToggleItem) = m.category == "Machines" && m.id in MACHINE_LIFTS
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
data class DecisionLogItem(
    val id: String,
    val badge: String,
    val title: String,
    val subtitle: String,
    val canRevert: Boolean,
    val reverted: Boolean = false,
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
)

data class WeeklyMuscleVolume(
    val muscle: String,
    val directSets: Int,
    val creditedSets: Int,
    val todayAddedSets: Int,
    val mevTarget: Int,
    val maxScale: Int = 22,
)

data class RecentPr(
    val liftName: String,
    val dayLabel: String,
    val badges: List<String>,
    val e1rm: Int,
    val deltaLabel: String,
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

data class ProgramExerciseDiff(
    val id: String,
    val dayName: String,
    val exerciseName: String,
    val beforeSummary: String,
    val afterSummary: String,
)

data class NextTimeCue(
    val arrow: String,
    val name: String,
    val note: String,
    val target: String,
)

data class SessionRecapSummary(
    val loggedSets: Int,
    val totalSets: Int,
    val totalVolumeLbs: Int,
    val prCount: Int,
    val avgRirDrift: Float,
    val amplifierEffectiveReps: Int,
    val nextTimeCues: List<NextTimeCue>,
)

data class LiftTrend(
    val exerciseId: String,
    val name: String,
    val e1rm: Int,
    val status: String,
    val points: List<Float>,
)

data class StrengthStandardLift(
    val name: String,
    val weightLbs: Int,
    val bwMultiplier: String,
    val tier: String,
    val nextMilestone: String,
    val progressFraction: Float,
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

@Serializable
data class AutoCoachRule(
    val id: String,
    val title: String,
    val subtitle: String,
    val enabled: Boolean,
)

data class CoachChangeItem(
    val badge: String,
    val title: String,
    val detail: String,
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
        val maxPairs = platePairsOwned?.get(plate) ?: 99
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

object PursuitSeedData {
    val initialGyms = listOf(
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
                35.0 to 1,
                25.0 to 2,
                10.0 to 2,
                5.0 to 2,
                2.5 to 2,
            ),
            machines = listOf(
                MachineToggleItem("power_rack", "Power rack & bench", "J-cups, safeties, incline bench", true, "Racks & Free Weights"),
                MachineToggleItem("pullup_bar", "Pull-up / dip station", "Bodyweight & weighted belt", true, "Racks & Free Weights"),
                MachineToggleItem("hack_a", "Hack squat · A", "Plate-loaded, sled 75 lb", true, "Machines"),
                MachineToggleItem("leg_press", "Leg press", "Plate-loaded, sled 110 lb", true, "Machines"),
                MachineToggleItem("leg_curl", "Seated leg curl", "Selectorized, 10 lb steps", true, "Machines"),
                MachineToggleItem("smith", "Smith machine", "Track bar weight editable above", false, "Machines"),
                MachineToggleItem("hack_b", "Hack squat · B", "Other gym; separate history", false, "Machines"),
                MachineToggleItem("cables", "Functional trainer", "Dual pulleys, 2:1 ratio", true, "Cables & Attachments"),
                MachineToggleItem("attachments", "V-bar, rope, straight bar", "Cable attachments", true, "Cables & Attachments"),
            ),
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
            machines = listOf(
                MachineToggleItem("power_rack", "Power racks & platforms", "Multiple Olympic stations", true, "Racks & Free Weights"),
                MachineToggleItem("pullup_bar", "Pull-up / assisted dip", "Weighted or assisted", true, "Racks & Free Weights"),
                MachineToggleItem("hack_a", "Hack squat · A", "Plate-loaded, sled 75 lb", true, "Machines"),
                MachineToggleItem("leg_press", "Leg press", "Plate-loaded, sled 110 lb", true, "Machines"),
                MachineToggleItem("leg_curl", "Seated leg curl", "Selectorized, 10 lb steps", true, "Machines"),
                MachineToggleItem("leg_ext", "Leg extension", "Selectorized, cam loaded", true, "Machines"),
                MachineToggleItem("smith", "Smith machine", "Track bar weight editable above", true, "Machines"),
                MachineToggleItem("chest_press", "Converging chest press", "Plate-loaded iso-lateral", true, "Machines"),
                MachineToggleItem("cables", "Dual cable crossover", "High/low pulleys", true, "Cables & Attachments"),
                MachineToggleItem("attachments", "V-bar, rope, straight bar", "Full attachment rack", true, "Cables & Attachments"),
            ),
        ),
    )

    val workoutExercises = listOf(
        WorkoutExercise(
            id = "back_squat",
            initials = "SQ",
            name = "Back Squat",
            subtitle = "Quads · glutes · Barbell",
            equipment = "Barbell 45 lb",
            progressionMethod = "Auto · Top set + back-off",
            coachingCue = "Top set 245 × 6–8 at 2 RIR, then back-offs at -10%.",
            setSummary = "4 × 6–8",
            usesBarbell = true,
            warmupsCount = 2,
            pinnedSetup = PinnedSetup(rack = "4", safeties = "9", note = "Belt from the top set."),
            amplifier = AmplifierState(
                type = AmplifierType.DropSet,
                status = AmplifierStatus.Unavailable,
                summary = "Drop sets unavailable",
                detailNote = "Engine blocks drop sets on barbell back squat.",
                restSecondsBetweenStages = 10,
            ),
            primaryMuscles = listOf("Quads", "Glutes"),
            secondaryMuscles = listOf("Adductors", "Lower back"),
            techniqueCues = listOf(
                "Brace before you unrack.",
                "Knees track over toes; sit between the hips.",
                "Drive the floor away; chest stays up.",
            ),
            e1rmCurrent = 304,
            e1rmDelta = 43,
            e1rmSeries = listOf(261, 270, 276, 285, 291, 298, 304),
            category = ExerciseCategory.Legs,
            isFavorite = true,
            sets = listOf(
                ExerciseSet("sq1", 1, "6–8 @ 245", 245, 7, rir = 2, targetRir = 2, lastWeightLbs = 240, lastReps = 8, isLogged = true, isPr = true, note = "Best today · e1RM 302"),
                ExerciseSet("sq2", 2, "8 @ 220", 220, 8, rir = 2, targetRir = 2, lastWeightLbs = 215, lastReps = 8, isLogged = false, note = "Back-off -10%"),
                ExerciseSet("sq3", 3, "8 @ 220", 220, 8, rir = 2, targetRir = 2, lastWeightLbs = 215, lastReps = 8, isLogged = false, note = "Back-off"),
                ExerciseSet("sq4", 4, "8 @ 220", 220, 8, rir = 2, targetRir = 2, lastWeightLbs = 215, lastReps = 7, isLogged = false, note = "Back-off"),
            ),
        ),
        WorkoutExercise(
            id = "chest_row",
            initials = "RW",
            name = "Chest-Supported Row",
            subtitle = "Upper back · lats · Dumbbell",
            equipment = "Dumbbells",
            progressionMethod = "Double progression",
            coachingCue = "Hit 12 reps on every set and load steps up 5 lb.",
            setSummary = "3 × 8–12",
            usesBarbell = false,
            pinnedSetup = PinnedSetup(bench = "30°", note = "Feet on the cross-bar."),
            primaryMuscles = listOf("Upper back", "Lats"),
            secondaryMuscles = listOf("Biceps", "Rear delts"),
            techniqueCues = listOf(
                "Pull elbows toward hips rather than straight up.",
                "Pause 1 second at full scapular retraction.",
                "Keep chest glued to the pad.",
            ),
            e1rmCurrent = 124,
            e1rmDelta = 14,
            e1rmSeries = listOf(110, 112, 116, 118, 120, 122, 124),
            category = ExerciseCategory.Back,
            isFavorite = true,
            sets = listOf(
                ExerciseSet("rw1", 1, "8–12 @ 90", 90, 14, rir = 1, targetRir = 2, lastWeightLbs = 90, lastReps = 11, isLogged = true, isPr = true, note = "PR · e1RM 132"),
                ExerciseSet(
                    id = "rw2",
                    number = 2,
                    targetLabel = "8–12 @ 90",
                    weightLbs = 90,
                    reps = 10,
                    rir = 2,
                    targetRir = 2,
                    lastWeightLbs = 90,
                    lastReps = 10,
                    suggestion = SetSuggestion(
                        deltaLabel = "Suggested +5 lb → 95",
                        targetWeightLbs = 95,
                        reason = "14 reps beat the 8–12 cap. Plan stays unchanged unless applied.",
                    ),
                ),
                ExerciseSet("rw3", 3, "8–12 @ 90", 90, 10, rir = 1, targetRir = 1, lastWeightLbs = 90, lastReps = 10),
            ),
        ),
        WorkoutExercise(
            id = "incline_db",
            initials = "IP",
            name = "Incline DB Press",
            subtitle = "Upper chest · front delts · Dumbbell",
            equipment = "Dumbbells",
            progressionMethod = "Double progression",
            coachingCue = "Build reps at 70 lb with a 2s bottom pause.",
            setSummary = "3 × 8–12",
            usesBarbell = false,
            pinnedSetup = PinnedSetup(bench = "30°", note = "Tuck elbows ~45 degrees."),
            primaryMuscles = listOf("Upper chest", "Front delts"),
            secondaryMuscles = listOf("Triceps"),
            techniqueCues = listOf(
                "Retract shoulder blades into the bench.",
                "Lower dumbbells to upper chest line.",
                "Drive smoothly without locking hard.",
            ),
            e1rmCurrent = 93,
            e1rmDelta = 8,
            e1rmSeries = listOf(85, 88, 93, 93, 91, 93, 93),
            category = ExerciseCategory.Chest,
            sets = listOf(
                ExerciseSet("ip1", 1, "8–12 @ 70", 70, 10, 2, 2, 70, 10),
                ExerciseSet("ip2", 2, "8–12 @ 70", 70, 10, 2, 2, 70, 9),
                ExerciseSet("ip3", 3, "8–12 @ 70", 70, 9, 1, 1, 70, 9),
            ),
        ),
        WorkoutExercise(
            id = "rdl",
            initials = "RD",
            name = "Romanian Deadlift",
            subtitle = "Hamstrings · glutes · Barbell",
            equipment = "Barbell 45 lb",
            progressionMethod = "Linear",
            coachingCue = "Shave thighs; reverse just below the kneecap.",
            setSummary = "3 × 8",
            usesBarbell = true,
            warmupsCount = 1,
            pinnedSetup = PinnedSetup(rack = "2", note = "Straps on set 2+."),
            primaryMuscles = listOf("Hamstrings", "Glutes"),
            secondaryMuscles = listOf("Lower back", "Forearms"),
            techniqueCues = listOf(
                "Soft knee bend fixed throughout.",
                "Push hips straight back until hamstrings lock.",
                "Snap hips forward to stand tall.",
            ),
            e1rmCurrent = 279,
            e1rmDelta = 24,
            e1rmSeries = listOf(255, 260, 265, 268, 272, 276, 279),
            category = ExerciseCategory.Legs,
            isFavorite = true,
            sets = listOf(
                ExerciseSet("rd1", 1, "8 @ 225", 225, 8, 2, 2, 220, 8),
                ExerciseSet("rd2", 2, "8 @ 225", 225, 8, 2, 2, 220, 8),
                ExerciseSet("rd3", 3, "8 @ 225", 225, 8, 1, 1, 220, 7),
            ),
        ),
        WorkoutExercise(
            id = "cable_lat",
            initials = "LR",
            name = "Cable Lateral Raise",
            subtitle = "Side delts · Cable",
            equipment = "Cable stack",
            progressionMethod = "Myo-reps on last set · A1",
            coachingCue = "Set 3 activates; mini-sets follow at the same load.",
            setSummary = "3 × 12–20",
            usesBarbell = false,
            pinnedSetup = PinnedSetup(pulley = "lowest", note = "Stand side-on; cable runs behind."),
            supersetBadge = "A1",
            supersetNote = "Superset A with Reverse Wrist Curl · 20s between",
            amplifier = null,
            primaryMuscles = listOf("Side delts"),
            secondaryMuscles = listOf("Upper traps"),
            techniqueCues = listOf(
                "Lead with the elbow and sweep out wide.",
                "Control the lowering back across the thigh.",
            ),
            e1rmCurrent = 31,
            e1rmDelta = 4,
            e1rmSeries = listOf(23, 25, 26, 28, 29, 30, 31),
            category = ExerciseCategory.Arms,
            sets = listOf(
                ExerciseSet("lr1", 1, "12–20 @ 20", 20, 15, 2, 2, 20, 14),
                ExerciseSet("lr2", 2, "12–20 @ 20", 20, 14, 2, 2, 20, 13),
                ExerciseSet(
                    id = "lr3",
                    number = 3,
                    targetLabel = "12–20 @ 20 · Myo",
                    weightLbs = 20,
                    reps = 14,
                    rir = 1,
                    targetRir = 1,
                    lastWeightLbs = 20,
                    lastReps = 13,
                    type = SetType.MyoReps,
                    note = "Activation + mini-sets",
                    restPauseSeconds = 15,
                ),
            ),
        ),
        WorkoutExercise(
            id = "wrist_curl",
            initials = "WC",
            name = "Reverse Wrist Curl",
            subtitle = "Forearms · extension · Dumbbell",
            equipment = "Dumbbells",
            progressionMethod = "Drop sets on last set · A2",
            coachingCue = "Full range wrist extension; pause at the top.",
            setSummary = "3 × 15–20",
            usesBarbell = false,
            supersetBadge = "A2",
            supersetNote = "Superset A with Cable Lateral Raise · 20s between",
            amplifier = null,
            primaryMuscles = listOf("Forearms"),
            secondaryMuscles = emptyList(),
            techniqueCues = listOf(
                "Rest forearms flat on thighs or bench.",
                "Curl knuckles upward without lifting elbow.",
            ),
            e1rmCurrent = 47,
            e1rmDelta = 5,
            e1rmSeries = listOf(40, 41, 43, 44, 45, 46, 47),
            category = ExerciseCategory.Arms,
            sets = listOf(
                ExerciseSet("wc1", 1, "15–20 @ 30", 30, 18, 2, 2, 30, 17),
                ExerciseSet("wc2", 2, "15–20 @ 30", 30, 16, 2, 2, 30, 16),
                ExerciseSet(
                    id = "wc3",
                    number = 3,
                    targetLabel = "15–20 @ 30 · Drop",
                    weightLbs = 30,
                    reps = 15,
                    rir = 0,
                    targetRir = 0,
                    lastWeightLbs = 30,
                    lastReps = 15,
                    type = SetType.DropSet,
                    note = "Then 2 drops",
                    dropRestSeconds = 10,
                    dropStages = listOf(
                        DropStage("dr_wc_1", weightLbs = 25, reps = 8),
                        DropStage("dr_wc_2", weightLbs = 20, reps = 8),
                    ),
                ),
            ),
        ),
    )

    val libraryExtraExercises = listOf(
        WorkoutExercise(
            id = "bench_press",
            initials = "BP",
            name = "Bench Press",
            subtitle = "Chest · triceps · Barbell",
            equipment = "Barbell 45 lb",
            progressionMethod = "Top set + back-off",
            coachingCue = "Touch lower sternum; leg drive stays steady.",
            setSummary = "4 × 5–8",
            usesBarbell = true,
            primaryMuscles = listOf("Chest", "Triceps"),
            secondaryMuscles = listOf("Front delts"),
            techniqueCues = listOf("Set arch and shoulder blades before unrack.", "Bar path angles subtly back toward rack."),
            e1rmCurrent = 232,
            e1rmDelta = 18,
            e1rmSeries = listOf(214, 218, 222, 225, 228, 230, 232),
            category = ExerciseCategory.Chest,
            isFavorite = true,
            isToday = false,
            sets = emptyList(),
        ),
        WorkoutExercise(
            id = "lat_pulldown",
            initials = "LP",
            name = "Lat Pulldown",
            subtitle = "Lats · Cable · wide or close grip",
            equipment = "Cable stack",
            progressionMethod = "Double progression",
            coachingCue = "Drive elbows straight down toward pockets.",
            setSummary = "3 × 10–12",
            usesBarbell = false,
            primaryMuscles = listOf("Lats"),
            secondaryMuscles = listOf("Biceps", "Upper back"),
            techniqueCues = listOf("Slight torso lean only.", "Full overhead stretch on every rep."),
            e1rmCurrent = 188,
            e1rmDelta = 15,
            e1rmSeries = listOf(173, 176, 180, 182, 185, 186, 188),
            category = ExerciseCategory.Back,
            isToday = false,
            sets = emptyList(),
        ),
        WorkoutExercise(
            id = "hammer_curl",
            initials = "HC",
            name = "Hammer Curl",
            subtitle = "Brachialis · Dumbbell",
            equipment = "Dumbbells",
            progressionMethod = "Double progression",
            coachingCue = "Keep elbows pinned at your sides.",
            setSummary = "3 × 10–15",
            usesBarbell = false,
            primaryMuscles = listOf("Brachialis", "Forearms"),
            secondaryMuscles = listOf("Biceps"),
            techniqueCues = listOf("Neutral thumbs-up grip.", "Zero shoulder swing."),
            e1rmCurrent = 61,
            e1rmDelta = 6,
            e1rmSeries = listOf(55, 56, 57, 58, 59, 60, 61),
            category = ExerciseCategory.Arms,
            isToday = false,
            sets = emptyList(),
        ),
    )

    val initialProgramDrafts = listOf(
        ProgramDayDraft(
            id = "day_a",
            name = "Full Body A",
            exercises = listOf(
                ProgramExerciseDraft("a_sq", "Back Squat", 4, 6, 8, 2, 180, ProgressionMethod.Auto),
                ProgramExerciseDraft("a_bp", "Bench Press", 4, 5, 8, 2, 180, ProgressionMethod.Auto),
                ProgramExerciseDraft("a_lp", "Lat Pulldown", 3, 10, 12, 1, 120, ProgressionMethod.DoubleProgression),
            ),
        ),
        ProgramDayDraft(
            id = "day_b",
            name = "Full Body B",
            exercises = listOf(
                ProgramExerciseDraft("b_sq", "Back Squat", 4, 6, 8, 2, 180, ProgressionMethod.Auto),
                ProgramExerciseDraft("b_rw", "Chest-Supported Row", 3, 8, 12, 2, 120, ProgressionMethod.DoubleProgression),
                ProgramExerciseDraft("b_ip", "Incline DB Press", 3, 8, 12, 2, 120, ProgressionMethod.DoubleProgression),
                ProgramExerciseDraft("b_rd", "Romanian Deadlift", 3, 8, 8, 2, 150, ProgressionMethod.LinearLp, isEdited = true),
                ProgramExerciseDraft("b_lr", "Cable Lateral Raise", 3, 12, 20, 1, 75, ProgressionMethod.DoubleProgression),
                ProgramExerciseDraft("b_wc", "Reverse Wrist Curl", 3, 15, 20, 2, 75, ProgressionMethod.DoubleProgression),
            ),
        ),
        ProgramDayDraft(
            id = "day_c",
            name = "Full Body C",
            exercises = listOf(
                ProgramExerciseDraft("c_dl", "Deadlift", 3, 5, 5, 2, 210, ProgressionMethod.LinearLp),
                ProgramExerciseDraft("c_ohp", "Overhead Press", 4, 6, 8, 2, 150, ProgressionMethod.DoubleProgression),
                ProgramExerciseDraft("c_hc", "Hammer Curl", 3, 10, 15, 1, 90, ProgressionMethod.DoubleProgression),
            ),
        ),
    )

    val initialDecisionHistory = listOf(
        DecisionLogItem("d1", "A", "Approved Block 4 draft", "Dec 12 · deload week 6, then strength", canRevert = true),
        DecisionLogItem("d2", "+", "Back +2 sets", "Nov 21 · lats under MEV 3 of 5 weeks", canRevert = true),
        DecisionLogItem("d3", "×", "Declined: swap incline press", "Nov 21 · kept original lift", canRevert = false),
        DecisionLogItem("d4", "r", "Rest +15 s on squat back-offs", "Nov 14 · applied automatically", canRevert = true),
    )

    val weekStrip = listOf(
        WeekDayCell("M", "Done", isDone = true),
        WeekDayCell("T", "Done", isDone = true),
        WeekDayCell("W", "Rest", isDone = false),
        WeekDayCell("T", "Done", isDone = true),
        WeekDayCell("F", "Done", isDone = true),
        WeekDayCell("S", "Today", isDone = false, isToday = true),
        WeekDayCell("S", "Rest", isDone = false),
    )

    val planDays = listOf(
        PlanDayItem("mon", "Mon", "7", "Full Body A", 5, 17, 54, isDone = true, previewLifts = listOf("Back Squat" to "4 × 6–8", "Bench Press" to "4 × 5–8", "Lat Pulldown" to "3 × 10–12")),
        PlanDayItem("tue", "Tue", "8", "Full Body B", 6, 19, 58, isDone = true, previewLifts = listOf("Back Squat" to "4 × 6–8", "Chest-Supported Row" to "3 × 8–12", "Romanian Deadlift" to "3 × 8")),
        PlanDayItem("thu", "Thu", "10", "Full Body C", 5, 18, 56, isDone = true, previewLifts = listOf("Deadlift" to "3 × 5", "Overhead Press" to "4 × 6–8", "Hammer Curl" to "3 × 10–15")),
        PlanDayItem("fri", "Fri", "11", "Full Body A", 5, 17, 54, isDone = true, previewLifts = listOf("Bench Press" to "4 × 5–8", "Lat Pulldown" to "3 × 10–12", "Seated Leg Curl" to "3 × 10–14")),
        PlanDayItem(
            "sat",
            "Sat",
            "12",
            "Full Body B",
            6,
            19,
            58,
            isDone = false,
            isToday = true,
            previewLifts = listOf(
                "Back Squat" to "4 × 6–8",
                "Chest-Supported Row" to "3 × 8–12",
                "Incline DB Press" to "3 × 8–12",
                "Romanian Deadlift" to "3 × 8",
                "Lateral Raise + Wrist Curl" to "3 + 3",
            ),
        ),
    )

    val weeklyMuscleVolumes = listOf(
        WeeklyMuscleVolume("Chest", 13, 4, 3, mevTarget = 10),
        WeeklyMuscleVolume("Back", 15, 3, 3, mevTarget = 12),
        WeeklyMuscleVolume("Quads", 13, 2, 4, mevTarget = 10),
        WeeklyMuscleVolume("Hamstrings", 10, 2, 3, mevTarget = 8),
        WeeklyMuscleVolume("Side delts", 13, 0, 3, mevTarget = 10),
        WeeklyMuscleVolume("Forearms", 6, 0, 3, mevTarget = 6),
    )

    val recentPrs = listOf(
        RecentPr("Back Squat", "Fri", listOf("e1RM 304", "240 × 8", "Workload 1,920"), 304, "+5 lb"),
        RecentPr("Bench Press", "Thu", listOf("Heaviest 215", "Session 7,740"), 232, "+5 lb"),
        RecentPr("Chest-Supported Row", "Tue", listOf("90 lb × 12"), 124, "+1 rep"),
    )

    val liftTrends = listOf(
        LiftTrend("back_squat", "Back Squat", 304, "Progressing", listOf(262f, 270f, 278f, 286f, 294f, 304f)),
        LiftTrend("bench_press", "Bench Press", 232, "Progressing", listOf(214f, 218f, 222f, 226f, 229f, 232f)),
        LiftTrend("incline_db", "Incline DB Press", 93, "Plateau", listOf(93f, 93f, 89f, 93f, 93f, 93f)),
        LiftTrend("rdl", "Romanian Deadlift", 279, "Mixed", listOf(255f, 263f, 260f, 269f, 272f, 279f)),
    )

    val initialBodyweightHistory = listOf(
        BodyweightEntry("bw1", "Dec 5", 181.2f, "Morning weigh-in"),
        BodyweightEntry("bw2", "Dec 7", 180.8f),
        BodyweightEntry("bw3", "Dec 8", 180.4f),
        BodyweightEntry("bw4", "Dec 10", 180.6f),
        BodyweightEntry("bw5", "Dec 11", 180.2f),
        BodyweightEntry("bw6", "Dec 12", 180.0f, "Before Full Body B"),
    )

    val weeklyVolumePoints = listOf(
        WeeklyVolumePoint("W1", "Accumulation", plannedSets = 86, actualSets = 88),
        WeeklyVolumePoint("W2", "Accumulation", plannedSets = 90, actualSets = 92),
        WeeklyVolumePoint("W3", "Accumulation", plannedSets = 94, actualSets = 95),
        WeeklyVolumePoint("W4", "Overreach", plannedSets = 98, actualSets = 101),
        WeeklyVolumePoint("W5", "Overreach", plannedSets = 96, actualSets = 78),
    )

    val strengthStandards = listOf(
        StrengthStandardLift("Back Squat", 304, "1.69× bw", "Intermediate", "+101 lb to Advanced", 0.65f),
        StrengthStandardLift("Bench Press", 232, "1.29× bw", "Intermediate", "+38 lb to Advanced", 0.62f),
        StrengthStandardLift("Deadlift", 474, "2.63× bw", "Advanced", "+66 lb to Elite", 0.84f),
        StrengthStandardLift("Overhead Press", 140, "0.78× bw", "Novice", "+4 lb to Intermediate", 0.44f),
        StrengthStandardLift("Barbell Row", 185, "1.03× bw", "Intermediate", "+58 lb to Advanced", 0.61f),
    )

    val initialInjuries = listOf(
        InjuryEntry(
            id = "knee",
            location = "Left knee · mild",
            severity = "Mild",
            dateRange = "Since Dec 12",
            summary = "Squat days run 20% lighter and lunges are swapped out.",
            tags = listOf("Squat -20%", "No lunges", "2 sessions"),
            isActive = true,
        ),
        InjuryEntry(
            id = "elbow",
            location = "Right elbow · moderate",
            severity = "Moderate",
            dateRange = "Oct 3 – Oct 21",
            summary = "Resolved after switching overhead triceps to pushdowns.",
            tags = listOf("Resolved"),
            isActive = false,
        ),
        InjuryEntry(
            id = "low_back",
            location = "Low back · mild",
            severity = "Mild",
            dateRange = "Aug 14 – Aug 19",
            summary = "Resolved after 5-day deload.",
            tags = listOf("Resolved"),
            isActive = false,
        ),
    )

    val autoCoachRules = listOf(
        AutoCoachRule("volume", "Volume", "Add or trim sets from comparable exposures", true),
        AutoCoachRule("deload", "Deload and recovery", "Only after repeated broad hard misses", true),
        AutoCoachRule("exercises", "Exercises", "Swap lifts that stall or bother you", true),
        AutoCoachRule("phase", "Phase", "Advance or repeat a phase from evidence", true),
        AutoCoachRule("split", "Split", "Change how days are organised", false),
        AutoCoachRule("frequency", "Frequency", "Change training days per week", false),
    )

    val coachChanges = listOf(
        CoachChangeItem("D", "Deload week 6.", "Sets -40%, loads held, RIR 4."),
        CoachChangeItem("P", "Strength phase.", "Squat & bench move to 3–5 top sets."),
        CoachChangeItem("V", "Back +2 sets.", "Lats under MEV 3 of 5 weeks."),
        CoachChangeItem("X", "Swap incline press.", "Stalled 3 exposures; ranked alt."),
    )
}

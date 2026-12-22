// Pursuit Iron — model/ProgramModels.kt
//
// Program-level types: profile (unit, experience, goal), session length pools,
// barbell limits, training programs, blocks, days and the template catalog.

package io.github.extracteddeath.pursuitiron.model

import kotlinx.serialization.Serializable

enum class UserGender(val label: String, val standardLabel: String, val factor: Float) {
    Male("Male", "Men", 1.0f),
    Female("Female", "Women", 0.68f),
    NonBinary("Non-binary", "Mixed", 0.84f),
}

enum class WeightUnit(val label: String) {
    Lb("lb"),
    Kg("kg"),
}

enum class ExperienceLevel(val label: String, val subtitle: String, val defaultDays: Int) {
    Beginner("Beginner", "Under 1 year consistent lifting", 3),
    Intermediate("Intermediate", "1–3 years structured training", 4),
    Advanced("Advanced", "3+ years progressive overload", 5),
}

enum class TrainingGoal(val label: String, val subtitle: String, val defaultRepRange: Pair<Int, Int>, val defaultRir: Int) {
    Strength("Strength", "Heavy compounds, lower reps", 3 to 6, 2),
    Hypertrophy("Hypertrophy", "Volume & controlled tension", 8 to 12, 2),
    Powerbuilding("Powerbuilding", "Strength anchors + muscle work", 5 to 10, 2),
    GeneralFitness("General fitness", "Balanced, sustainable conditioning", 8 to 15, 3),
}

/**
 * Workout length, as the same ranges the web app uses (web preset id in [webId]).
 * A range is a range: the lower edge is preferred, the upper edge binds planned
 * time, and nothing in between is cut. A tighter ceiling only applies when the
 * lifter sets one explicitly (ProgramConstraints.customMaxMinutes).
 *
 * The four legacy entries are what earlier builds of this app saved. They stay
 * so an old save still reads exactly as it was; the builder shows them as an
 * older range and asks the lifter to pick a current one instead of switching
 * it silently. liftsPerDay and setsMultiplier only size the preview generator.
 */
enum class SessionLengthPool(
    val label: String,
    val shortLabel: String,
    val minMinutes: Int,
    val maxMinutes: Int,
    val liftsPerDay: Int,
    val setsMultiplier: Float,
    val webId: String?,
    val isLegacy: Boolean = false,
) {
    UpTo20("Up to 20 min", "≤20", 0, 20, 2, 0.6f, "s20"),
    From20To40("20–40 min", "20–40", 20, 40, 4, 0.78f, "s40"),
    From40To60("40–60 min", "40–60", 40, 60, 5, 1.0f, "s60"),
    From60To90("60–90 min", "60–90", 60, 90, 6, 1.25f, "s90"),
    From90To120("90–120 min", "90–120", 90, 120, 7, 1.4f, "s120"),
    Over120("120+ min", "120+", 120, 150, 8, 1.55f, "s120p"),

    // Saved by earlier builds; not offered for new choices.
    Short30To45("30–45 min (older range)", "30–45", 30, 45, 4, 0.78f, null, isLegacy = true),
    Standard45To60("45–60 min (older range)", "45–60", 45, 60, 5, 1.0f, null, isLegacy = true),
    Extended60To90("60–90 min (older range)", "60–90", 60, 90, 6, 1.25f, null, isLegacy = true),
    Long90Plus("90+ min (older range)", "90+", 90, 150, 7, 1.4f, null, isLegacy = true);

    companion object {
        val current: List<SessionLengthPool> get() = entries.filterNot { it.isLegacy }
    }
}

/** Planned-time bounds for a day. [maxMinutes] binds; [minMinutes] is preferred. */
data class SessionBounds(val minMinutes: Int, val maxMinutes: Int, val isCustomMax: Boolean) {
    /** True when a planned day of [seconds] stays inside the binding upper edge. */
    fun fits(seconds: Int): Boolean = seconds <= maxMinutes * 60
    val label: String get() = when {
        isCustomMax -> "≤ $maxMinutes min (your max)"
        minMinutes == 0 -> "Up to $maxMinutes min"
        else -> "$minMinutes–$maxMinutes min"
    }
}

const val CUSTOM_MAX_MIN_MINUTES = 20
const val CUSTOM_MAX_MAX_MINUTES = 150

enum class BarbellLimit(val label: String, val shortLabel: String, val maxPerDay: Int?) {
    NoBarbells("No barbells", "0 BB", 0),
    MaxOne("Max 1 / day", "≤1 BB", 1),
    MaxTwo("Max 2 / day", "≤2 BB", 2),
    MaxThree("Max 3 / day", "≤3 BB", 3),
    Unlimited("No limit", "Any BB", null),
}

enum class ProgramSplit(val label: String, val shortLabel: String, val subtitle: String, val idealDays: List<Int>) {
    // 8 Web App Splits
    ULPPL("ULPPL", "ULPPL", "Upper / Lower / Push / Pull / Legs", listOf(5)),
    PPLUL("PPLUL", "PPLUL", "Push / Pull / Legs / Upper / Lower", listOf(5)),
    FullBody("Full Body", "Full Body", "Hit every pattern 2–5× per week", listOf(2, 3, 4, 5)),
    BroSplit("Bro Split", "Bro Split", "Chest / Back / Shoulders / Arms / Legs", listOf(5)),
    PplPlusArms("PPL + Arms", "PPL+Arms", "Push / Pull / Legs with dedicated arm work", listOf(4, 5, 6)),
    TorsoLimbs("Torso / Limbs", "Torso/Limbs", "Chest & Back vs. Arms, Delts & Legs", listOf(4, 6)),
    UlPlusArms("UL + Arms", "UL+Arms", "Upper / Lower with arm & delt emphasis day", listOf(3, 5)),
    GlutesLowerDominant("Glutes + Lower Dominant", "Glute/Low", "Higher lower-body & glute volume bias", listOf(3, 4, 5)),

    // 4 New Splits
    Arnold("Arnold Split", "Arnold", "Chest & Back / Shoulders & Arms / Legs", listOf(6)),
    PHAT("PHAT", "PHAT", "Power Hypertrophy Adaptive Training", listOf(5)),
    AnteriorPosterior("Anterior / Posterior", "Ant/Post", "Quads-Chest-Delts vs. Hams-Glutes-Back", listOf(4)),
    UpperFocused("Upper-Focused", "Upper+", "3 upper sessions + 2 lower sessions weekly", listOf(5)),
}

enum class WarmupPreset(val label: String, val shortLabel: String, val subtitle: String) {
    Minimal("Minimal", "1 set", "Quick 60% primer set before work"),
    Express("Express", "2 sets", "50% × 8 and 75% × 4"),
    Standard("Standard", "3 sets", "45% × 8, 65% × 5, 85% × 2"),
    HeavyRamp("Heavy ramp", "4 sets", "40% → 58% → 74% → 88% neural ramp"),
}

enum class DeloadStyle(val label: String, val subtitle: String) {
    VolumeCut("Volume cut (−40%)", "Keep weight crisp, cut working sets"),
    IntensityCut("Intensity cut (−15%)", "Drop load 15%, keep movement groove"),
    Combined("Full reset", "Cut both sets (−35%) and load (−10%)"),
}

@Serializable
data class TrainingPreferences(
    val weightUnit: WeightUnit = WeightUnit.Lb,
    val plateRoundingStepLbs: Float = 5f,
    val defaultRepLow: Int = 8,
    val defaultRepHigh: Int = 12,
    val defaultRirLow: Int = 1,
    val defaultRirHigh: Int = 3,
    val defaultProgression: ProgressionMethod = ProgressionMethod.DoubleProgression,
    val warmupPreset: WarmupPreset = WarmupPreset.Standard,
    val includeBarOnlyWarmup: Boolean = true,
    val compoundRestSec: Int = 180,
    val accessoryRestSec: Int = 120,
    val isolationRestSec: Int = 75,
    val autoStartRestTimer: Boolean = true,
    val restAlertHaptics: Boolean = true,
    val flexibleSchedule: Boolean = false,
    val trainingWeekdays: Set<Int> = setOf(1, 2, 4, 5, 6), // 1=Mon .. 7=Sun
)

@Serializable
data class CoachSettings(
    val deloadFatigueThresholdPct: Int = 92,
    val stallExposureTrigger: Int = 3,
    val deloadStyle: DeloadStyle = DeloadStyle.VolumeCut,
    val autoSwapOnStall: Boolean = true,
    val autoMevSetBumps: Boolean = true,
    val preserveManualEdits: Boolean = true,
    // Session time lives in the program (ProgramConstraints.sessionBounds), not
    // here, so Coach, the builder and the plan all read one setting.
)

fun formatWeightDisplay(weightLbs: Number, unit: WeightUnit, includeUnit: Boolean = true): String {
    val v = weightLbs.toFloat()
    val converted = if (unit == WeightUnit.Lb) v else v * 0.45359237f
    val numText = if (converted % 1f == 0f || unit == WeightUnit.Lb) {
        "${converted.toInt()}"
    } else {
        "%.1f".format(converted)
    }
    return if (includeUnit) "$numText ${unit.label}" else numText
}

val weekdayLabels = listOf(1 to "M", 2 to "T", 3 to "W", 4 to "T", 5 to "F", 6 to "S", 7 to "S")
val weekdayFullNames = mapOf(1 to "Mon", 2 to "Tue", 3 to "Wed", 4 to "Thu", 5 to "Fri", 6 to "Sat", 7 to "Sun")

enum class ProgramMode(val label: String, val subtitle: String) {
    AutoCoach("Auto Coach", "Adapts volume, rest & blocks automatically"),
    TrainingCycle("Training Cycle", "Structured multi-week block with deload"),
    CustomProgram("Custom Program", "Fixed template you control manually"),
}

enum class TrainingVolume(
    val label: String,
    val shortLabel: String,
    val subtitle: String,
    val setsDelta: Int,
    val rirOffset: Int,
) {
    Standard(
        label = "Standard",
        shortLabel = "Standard",
        subtitle = "Full working volume with 1–3 RIR buffer for steady growth",
        setsDelta = 0,
        rirOffset = 0,
    ),
    Minimalist(
        label = "Minimalist",
        shortLabel = "Minimalist",
        subtitle = "Fewer sets taken closer to failure (0–1 RIR) for high efficiency",
        setsDelta = -1,
        rirOffset = -1,
    ),
    High(
        label = "High volume",
        shortLabel = "High volume",
        subtitle = "More weekly sets for lifters who recover well. Works best with longer sessions",
        setsDelta = 1,
        rirOffset = 0,
    ),
}

enum class MuscleFocusState(val label: String, val shortLabel: String, val setsDelta: Int) {
    Reduce("Less", "−", -1),
    Normal("Normal", "=", 0),
    Focus("More", "+", 1),
}

enum class MuscleGroupOption(val id: String, val label: String) {
    Chest("chest", "Chest"),
    Back("back", "Back"),
    Quads("quads", "Quads"),
    Hamstrings("hamstrings", "Hamstrings"),
    Glutes("glutes", "Glutes"),
    Shoulders("shoulders", "Shoulders"),
    Biceps("biceps", "Biceps"),
    Triceps("triceps", "Triceps"),
    Calves("calves", "Calves"),
    Core("core", "Core"),
}

@Serializable
data class CyclePhase(
    val id: String,
    val name: String,
    val weeks: Int,
    val focusTag: String = "Hypertrophy",
    val rirTarget: Int = 2,
)

data class CyclePreset(
    val id: String,
    val name: String,
    val flowLabel: String,
    val description: String,
    val phases: List<CyclePhase>,
    val isCustom: Boolean = false,
) {
    val totalWeeks: Int get() = phases.sumOf { it.weeks }
    val blockCount: Int get() = phases.size
}

data class RankedSplitOption(
    val split: ProgramSplit,
    val rankLabel: String,
    val score: Int,
    val reason: String,
    val isRecommended: Boolean,
)

@Serializable
data class ProgramConstraints(
    val daysPerWeek: Int = 5,
    val blockWeeks: Int = 5,
    val sessionLength: SessionLengthPool = SessionLengthPool.From40To60,
    val barbellLimit: BarbellLimit = BarbellLimit.MaxTwo,
    val allowBodyweight: Boolean = true,
    val allowSupersets: Boolean = true,
    val autoCoachEnabled: Boolean = true,
    val volumeStyle: TrainingVolume = TrainingVolume.Standard,
    val deloadAtEndOfBlock: Boolean = true,
    val adaptExercisesPerPhase: Boolean = true,
    val adaptTrainingSplit: Boolean = false,
    val muscleFocus: Map<MuscleGroupOption, MuscleFocusState> = emptyMap(),
    val flexibleSchedule: Boolean = false,
    val trainingWeekdays: Set<Int> = setOf(1, 2, 4, 5, 6),
    val defaultRepLow: Int = 8,
    val defaultRepHigh: Int = 12,
    val defaultRirLow: Int = 1,
    val defaultRirHigh: Int = 3,
    val defaultProgression: ProgressionMethod = ProgressionMethod.DoubleProgression,
    val warmupPreset: WarmupPreset = WarmupPreset.Standard,
    val compoundRestSec: Int = 180,
    val isolationRestSec: Int = 75,
    val autoSetRepTargets: Boolean = true,
    /** An explicit ceiling the lifter chose, in 5-minute steps from 20. Null = use the range. */
    val customMaxMinutes: Int? = null,
) {
    val sessionBounds: SessionBounds
        get() {
            val custom = customMaxMinutes?.coerceIn(CUSTOM_MAX_MIN_MINUTES, CUSTOM_MAX_MAX_MINUTES)
            return if (custom == null) SessionBounds(sessionLength.minMinutes, sessionLength.maxMinutes, false)
            else SessionBounds(minOf(sessionLength.minMinutes, custom), custom, true)
        }
}

@Serializable
data class UserProfile(
    val displayName: String = "",
    val gender: UserGender = UserGender.Male,
    val age: Int = 28,
    val unit: WeightUnit = WeightUnit.Lb,
    val experience: ExperienceLevel = ExperienceLevel.Intermediate,
    val goal: TrainingGoal = TrainingGoal.Powerbuilding,
)

@Serializable
data class TrainingProgram(
    val id: String,
    val name: String,
    val subtitle: String,
    val mode: ProgramMode,
    val split: ProgramSplit,
    val goal: TrainingGoal,
    val currentBlock: Int = 1,
    val currentWeek: Int = 1,
    val constraints: ProgramConstraints,
    val dayDrafts: List<ProgramDayDraft>,
    val planDays: List<PlanDayItem>,
    val phases: List<CyclePhase> = emptyList(),
    val templateId: String? = null,
    val isBuiltIn: Boolean = false,
) {
    val durationWeeks: Int
        get() = phases.sumOf { it.weeks }.takeIf { it > 0 }
            ?: if (constraints.deloadAtEndOfBlock) 5 else 4

    val badgeSummary: List<String>
        get() = buildList {
            add("${constraints.daysPerWeek}d/wk")
            if (constraints.flexibleSchedule) add("Flexible")
            add(constraints.sessionLength.shortLabel)
            add(constraints.barbellLimit.shortLabel)
            if (constraints.volumeStyle != TrainingVolume.Standard) add(constraints.volumeStyle.shortLabel)
            if (constraints.deloadAtEndOfBlock) add("Deload")
            if (constraints.allowSupersets) add("Supersets")
            if (!constraints.allowBodyweight) add("No BW")
            if (constraints.autoCoachEnabled) add("Auto Coach")
            val focusedCount = constraints.muscleFocus.count { it.value == MuscleFocusState.Focus }
            val reducedCount = constraints.muscleFocus.count { it.value == MuscleFocusState.Reduce }
            if (focusedCount > 0) add("+$focusedCount focus")
            if (reducedCount > 0) add("−$reducedCount less")
        }
}

data class ProgramTemplate(
    val id: String,
    val name: String,
    val tagline: String,
    val mode: ProgramMode,
    val split: ProgramSplit,
    val goal: TrainingGoal,
    val experience: ExperienceLevel,
    val constraints: ProgramConstraints,
    val highlights: List<String>,
)

@Serializable
data class BuilderDraft(
    val name: String = "My Pursuit Cycle",
    val mode: ProgramMode = ProgramMode.TrainingCycle,
    val split: ProgramSplit = ProgramSplit.ULPPL,
    val goal: TrainingGoal = TrainingGoal.Powerbuilding,
    val cyclePresetId: String = "powerbuilding",
    val customPhases: List<CyclePhase> = ProgramCatalog.defaultCustomPhases,
    val constraints: ProgramConstraints = ProgramConstraints(),
    val sourceTemplateId: String? = null,
    /** Auto Coach with a strength or powerbuilding goal: three blocks in a set order instead of one. */
    val coachThreeBlocks: Boolean = false,
) {
    /** Auto Coach with a goal that has three blocks. PHAT keeps its own single form. */
    val offersCoachBlocks: Boolean
        get() = mode == ProgramMode.AutoCoach && split != ProgramSplit.PHAT && (goal == TrainingGoal.Strength || goal == TrainingGoal.Powerbuilding)
    val usesCoachBlocks: Boolean get() = coachThreeBlocks && offersCoachBlocks

    val activePhases: List<CyclePhase>
        get() {
            val preset = ProgramCatalog.cyclePresets.find { it.id == cyclePresetId }
            return when {
                mode != ProgramMode.TrainingCycle -> emptyList()
                preset == null || preset.isCustom -> customPhases
                else -> preset.phases
            }
        }
}

object ProgramCatalog {
    val defaultCustomPhases: List<CyclePhase> = listOf(
        CyclePhase("cust_1", "Hypertrophy", 6, "Volume", 2),
        CyclePhase("cust_2", "Strength", 5, "Load", 2),
        CyclePhase("cust_3", "Peak", 3, "Specificity", 1),
    )

    val cyclePresets: List<CyclePreset> = listOf(
        CyclePreset(
            id = "powerbuilding",
            name = "Powerbuilding",
            flowLabel = "Size → strength → peak",
            description = "Build muscle, convert it to strength, then express it with phase-specific sets, reps and effort targets.",
            phases = listOf(
                CyclePhase("pb_1", "Hypertrophy", 6, "Volume", 2),
                CyclePhase("pb_2", "Strength", 5, "Intensity", 2),
                CyclePhase("pb_3", "Peak", 3, "Peak", 1),
            ),
        ),
        CyclePreset(
            id = "strength_peak",
            name = "Strength Peak",
            flowLabel = "Accumulate → intensify → realize",
            description = "Build a strength base, intensify, then realize it with lower-volume high-specificity work.",
            phases = listOf(
                CyclePhase("sp_1", "Base", 4, "Accumulate", 2),
                CyclePhase("sp_2", "Intensify", 4, "Intensity", 1),
                CyclePhase("sp_3", "Realize", 2, "Peak", 1),
            ),
        ),
        CyclePreset(
            id = "beginner_foundation",
            name = "Beginner Foundation",
            flowLabel = "Learn → grow → strengthen",
            description = "Build technique and tolerance first, then muscle, then a mixed strength block.",
            phases = listOf(
                CyclePhase("bf_1", "Foundation", 4, "Technique", 3),
                CyclePhase("bf_2", "Grow", 5, "Hypertrophy", 2),
                CyclePhase("bf_3", "Strengthen", 4, "Strength", 2),
            ),
        ),
        CyclePreset(
            id = "hypertrophy_spec",
            name = "Hypertrophy Specialization",
            flowLabel = "Two muscle-building waves",
            description = "Run two hypertrophy waves with the second block informed by actual performance in the first.",
            phases = listOf(
                CyclePhase("hs_1", "Volume Wave 1", 5, "Hypertrophy", 2),
                CyclePhase("hs_2", "Volume Wave 2", 5, "Overreach", 1),
            ),
        ),
        CyclePreset(
            id = "custom_cycle",
            name = "Custom cycle",
            flowLabel = "Any phase order · your week lengths",
            description = "Customize phase names, week durations, and block ordering to match your calendar.",
            phases = defaultCustomPhases,
            isCustom = true,
        ),
    )

    fun compatibleSplitsFor(
        daysPerWeek: Int,
        goal: TrainingGoal,
        volumeStyle: TrainingVolume,
        muscleFocus: Map<MuscleGroupOption, MuscleFocusState> = emptyMap(),
    ): List<RankedSplitOption> {
        val lowerFocused = listOf(MuscleGroupOption.Glutes, MuscleGroupOption.Quads, MuscleGroupOption.Hamstrings)
            .count { muscleFocus[it] == MuscleFocusState.Focus }
        val upperFocused = listOf(MuscleGroupOption.Chest, MuscleGroupOption.Back, MuscleGroupOption.Shoulders, MuscleGroupOption.Biceps, MuscleGroupOption.Triceps)
            .count { muscleFocus[it] == MuscleFocusState.Focus }
        val armFocused = listOf(MuscleGroupOption.Biceps, MuscleGroupOption.Triceps)
            .count { muscleFocus[it] == MuscleFocusState.Focus }

        val raw = when (daysPerWeek.coerceIn(2, 6)) {
            2 -> listOf(
                RankedSplitOption(ProgramSplit.FullBody, "Best match", 98, "Hits every muscle twice weekly in minimal days", true),
                RankedSplitOption(ProgramSplit.AnteriorPosterior, "Strong fit", 86, "Balanced front/back split with low joint overlap", false),
                RankedSplitOption(ProgramSplit.GlutesLowerDominant, "Alternative", 76, "Prioritizes lower body & glutes with compact upper work", false),
            )
            3 -> listOf(
                RankedSplitOption(ProgramSplit.FullBody, "Best match", 97, "Ideal 3×/week frequency and recovery spacing", true),
                RankedSplitOption(ProgramSplit.AnteriorPosterior, "Strong fit", 88, "Clean alternating front-chain and back-chain recovery", false),
                RankedSplitOption(ProgramSplit.TorsoLimbs, "Good fit", 84, "Dedicated torso power sessions paired with limb detail", false),
                RankedSplitOption(ProgramSplit.GlutesLowerDominant, "Alternative", 78, "Lower/glute bias with crisp upper maintenance", false),
            )
            4 -> listOf(
                RankedSplitOption(ProgramSplit.AnteriorPosterior, "Best match", 96, "Pairs front-chain and posterior-chain work 2×/week", true),
                RankedSplitOption(ProgramSplit.TorsoLimbs, "Strong fit", 93, "Big chest/back/shoulder days + focused legs & arms", false),
                RankedSplitOption(ProgramSplit.UlPlusArms, "Strong fit", 91, "Upper/Lower foundation with extra arm emphasis", false),
                RankedSplitOption(ProgramSplit.GlutesLowerDominant, "Good fit", 89, "Extra hip/glute & lower volume for athletic lower growth", false),
                RankedSplitOption(ProgramSplit.FullBody, "Good fit", 85, "High skill frequency for main compound lifts", false),
                RankedSplitOption(ProgramSplit.PHAT, "Alternative", 80, "Power + hypertrophy hybrid condensed into 4 days", false),
            )
            5 -> listOf(
                RankedSplitOption(ProgramSplit.ULPPL, "Best match", 98, "Gold-standard 5-day strength + hypertrophy frequency", true),
                RankedSplitOption(ProgramSplit.PPLUL, "Strong fit", 96, "Push/Pull/Legs into Upper/Lower for smooth fatigue flow", false),
                RankedSplitOption(ProgramSplit.PHAT, "Strong fit", 93, "2 heavy power days + 3 high-output hypertrophy days", false),
                RankedSplitOption(ProgramSplit.UpperFocused, "Good fit", 90, "3 upper sessions + 2 lower days to build chest, back & arms", false),
                RankedSplitOption(ProgramSplit.UlPlusArms, "Good fit", 89, "Upper/Lower ×2 plus a dedicated arms & delts pump day", false),
                RankedSplitOption(ProgramSplit.GlutesLowerDominant, "Good fit", 87, "3 lower/glute waves balanced with 2 upper sessions", false),
                RankedSplitOption(ProgramSplit.BroSplit, "Alternative", 81, "Classic 1-muscle-group focus per day for pure volume", false),
                RankedSplitOption(ProgramSplit.FullBody, "Alternative", 78, "Frequent low-fatigue exposure to key movement patterns", false),
            )
            else -> listOf(
                RankedSplitOption(ProgramSplit.Arnold, "Best match", 98, "Chest/Back · Shoulders/Arms · Legs ×2 for massive upper output", true),
                RankedSplitOption(ProgramSplit.PplPlusArms, "Strong fit", 95, "PPL rotation with extra direct bicep/tricep & delt work", false),
                RankedSplitOption(ProgramSplit.ULPPL, "Strong fit", 92, "6-day rotating ULPPL with high compound skill frequency", false),
                RankedSplitOption(ProgramSplit.PPLUL, "Good fit", 90, "Balanced PPLUL cycle with strong posterior recovery", false),
                RankedSplitOption(ProgramSplit.TorsoLimbs, "Good fit", 86, "Alternates heavy torso & limb days 3× each weekly", false),
                RankedSplitOption(ProgramSplit.BroSplit, "Alternative", 79, "Dedicated single-group sessions with bonus arm day", false),
            )
        }

        val adjusted = raw.map { opt ->
            var bonus = 0
            if (volumeStyle == TrainingVolume.Minimalist && opt.split in setOf(ProgramSplit.FullBody, ProgramSplit.AnteriorPosterior)) bonus += 4
            if (goal == TrainingGoal.Hypertrophy && opt.split in setOf(ProgramSplit.PPLUL, ProgramSplit.Arnold, ProgramSplit.PplPlusArms)) bonus += 3
            if (goal == TrainingGoal.Powerbuilding && opt.split in setOf(ProgramSplit.ULPPL, ProgramSplit.PHAT)) bonus += 3
            if (goal == TrainingGoal.Strength && opt.split in setOf(ProgramSplit.PHAT, ProgramSplit.FullBody, ProgramSplit.AnteriorPosterior)) bonus += 3
            if (lowerFocused >= 1 && opt.split == ProgramSplit.GlutesLowerDominant) bonus += 8
            if (upperFocused >= 2 && opt.split == ProgramSplit.UpperFocused) bonus += 6
            if (armFocused >= 1 && opt.split in setOf(ProgramSplit.UlPlusArms, ProgramSplit.PplPlusArms, ProgramSplit.Arnold)) bonus += 6
            opt.copy(score = (opt.score + bonus).coerceAtMost(99))
        }.sortedByDescending { it.score }

        return adjusted.mapIndexed { idx, opt ->
            opt.copy(
                isRecommended = idx == 0,
                rankLabel = when (idx) {
                    0 -> "#1 Best match"
                    1 -> "#2 Strong fit"
                    else -> "#${idx + 1} Alternative"
                },
            )
        }
    }

    private fun inferMuscleGroup(liftName: String): MuscleGroupOption? {
        val l = liftName.lowercase()
        return when {
            l.contains("bench") || l.contains("chest") || l.contains("push-up") || l.contains("dip") || l.contains("fly") -> MuscleGroupOption.Chest
            l.contains("pull-up") || l.contains("pulldown") || l.contains("row") || l.contains("lat ") -> MuscleGroupOption.Back
            l.contains("squat") || l.contains("leg press") || l.contains("leg extension") -> MuscleGroupOption.Quads
            l.contains("romanian") || l.contains("rdl") || l.contains("leg curl") || l.contains("deadlift") -> MuscleGroupOption.Hamstrings
            l.contains("hip thrust") || l.contains("glute") || l.contains("split squat") -> MuscleGroupOption.Glutes
            l.contains("overhead press") || l.contains("db press") || l.contains("lateral raise") || l.contains("rear delt") || l.contains("face pull") || l.contains("upright") -> MuscleGroupOption.Shoulders
            l.contains("curl") -> MuscleGroupOption.Biceps
            l.contains("pushdown") || l.contains("extension") || l.contains("skullcrusher") -> MuscleGroupOption.Triceps
            l.contains("calf") -> MuscleGroupOption.Calves
            l.contains("raise") || l.contains("crunch") || l.contains("plank") -> MuscleGroupOption.Core
            else -> null
        }
    }

    val templates: List<ProgramTemplate> = listOf(
        ProgramTemplate(
            id = "pursuit_cycle",
            name = "ULPPL Powerbuilding",
            tagline = "Evidence-based Upper/Lower + Push/Pull/Legs with Auto Coach deloads.",
            mode = ProgramMode.AutoCoach,
            split = ProgramSplit.ULPPL,
            goal = TrainingGoal.Powerbuilding,
            experience = ExperienceLevel.Intermediate,
            constraints = ProgramConstraints(
                daysPerWeek = 5,
                blockWeeks = 5,
                sessionLength = SessionLengthPool.From40To60,
                barbellLimit = BarbellLimit.MaxTwo,
                allowBodyweight = true,
                allowSupersets = true,
                autoCoachEnabled = true,
                trainingWeekdays = setOf(1, 2, 4, 5, 6),
            ),
            highlights = listOf("Auto Coach deload week 6", "Strength + hypertrophy waves", "Paired arm/delt supersets"),
        ),
        ProgramTemplate(
            id = "phat_5d",
            name = "PHAT 5-Day Hybrid",
            tagline = "Two heavy compound power days paired with three high-volume hypertrophy days.",
            mode = ProgramMode.TrainingCycle,
            split = ProgramSplit.PHAT,
            goal = TrainingGoal.Powerbuilding,
            experience = ExperienceLevel.Intermediate,
            constraints = ProgramConstraints(
                daysPerWeek = 5,
                blockWeeks = 6,
                sessionLength = SessionLengthPool.From60To90,
                barbellLimit = BarbellLimit.MaxTwo,
                allowBodyweight = true,
                allowSupersets = true,
                autoCoachEnabled = true,
                trainingWeekdays = setOf(1, 2, 4, 5, 6),
            ),
            highlights = listOf("Power + hypertrophy split", "3–5 & 10–15 rep waves", "Optimal upper/lower spacing"),
        ),
        ProgramTemplate(
            id = "pplul_hypertrophy",
            name = "PPLUL Hypertrophy",
            tagline = "Smooth Push/Pull/Legs into Upper/Lower fatigue sequencing across 5 days.",
            mode = ProgramMode.TrainingCycle,
            split = ProgramSplit.PPLUL,
            goal = TrainingGoal.Hypertrophy,
            experience = ExperienceLevel.Intermediate,
            constraints = ProgramConstraints(
                daysPerWeek = 5,
                blockWeeks = 6,
                sessionLength = SessionLengthPool.From60To90,
                barbellLimit = BarbellLimit.MaxOne,
                allowBodyweight = true,
                allowSupersets = true,
                autoCoachEnabled = true,
                trainingWeekdays = setOf(1, 2, 3, 5, 6),
            ),
            highlights = listOf("Max 1 barbell lift per day", "Double progression isolations", "2× weekly muscle frequency"),
        ),
        ProgramTemplate(
            id = "arnold_6d",
            name = "Arnold Classic 6-Day",
            tagline = "Chest/Back supersets, Shoulders/Arms specialization, and two heavy leg days.",
            mode = ProgramMode.TrainingCycle,
            split = ProgramSplit.Arnold,
            goal = TrainingGoal.Hypertrophy,
            experience = ExperienceLevel.Advanced,
            constraints = ProgramConstraints(
                daysPerWeek = 6,
                blockWeeks = 6,
                sessionLength = SessionLengthPool.From60To90,
                barbellLimit = BarbellLimit.MaxTwo,
                allowBodyweight = true,
                allowSupersets = true,
                autoCoachEnabled = true,
                trainingWeekdays = setOf(1, 2, 3, 4, 5, 6),
            ),
            highlights = listOf("Antagonist chest/back work", "Dedicated arms & delts day", "High weekly volume dose"),
        ),
        ProgramTemplate(
            id = "anterior_posterior_4d",
            name = "Anterior / Posterior 4-Day",
            tagline = "Clean front-chain vs back-chain pairing for balanced recovery & posture.",
            mode = ProgramMode.AutoCoach,
            split = ProgramSplit.AnteriorPosterior,
            goal = TrainingGoal.Strength,
            experience = ExperienceLevel.Intermediate,
            constraints = ProgramConstraints(
                daysPerWeek = 4,
                blockWeeks = 6,
                sessionLength = SessionLengthPool.From40To60,
                barbellLimit = BarbellLimit.MaxTwo,
                allowBodyweight = true,
                allowSupersets = true,
                autoCoachEnabled = true,
                trainingWeekdays = setOf(1, 2, 4, 5),
            ),
            highlights = listOf("Minimal joint overlap", "Strong posterior chain bias", "3 built-in recovery days"),
        ),
        ProgramTemplate(
            id = "glutes_lower_4d",
            name = "Glutes & Lower Dominant",
            tagline = "Prioritizes hip thrusts, hinges, and split squats while maintaining upper shape.",
            mode = ProgramMode.TrainingCycle,
            split = ProgramSplit.GlutesLowerDominant,
            goal = TrainingGoal.Hypertrophy,
            experience = ExperienceLevel.Intermediate,
            constraints = ProgramConstraints(
                daysPerWeek = 4,
                blockWeeks = 6,
                sessionLength = SessionLengthPool.From40To60,
                barbellLimit = BarbellLimit.MaxTwo,
                allowBodyweight = true,
                allowSupersets = true,
                autoCoachEnabled = true,
                trainingWeekdays = setOf(1, 2, 4, 6),
                muscleFocus = mapOf(MuscleGroupOption.Glutes to MuscleFocusState.Focus, MuscleGroupOption.Hamstrings to MuscleFocusState.Focus),
            ),
            highlights = listOf("3 lower/glute emphasis days", "Targeted hinge + thrust waves", "Upper tone maintenance"),
        ),
        ProgramTemplate(
            id = "express_40",
            name = "Full Body Minimalist",
            tagline = "Tight, high-efficiency full-body sessions engineered to finish under 45 minutes.",
            mode = ProgramMode.AutoCoach,
            split = ProgramSplit.FullBody,
            goal = TrainingGoal.GeneralFitness,
            experience = ExperienceLevel.Beginner,
            constraints = ProgramConstraints(
                daysPerWeek = 3,
                blockWeeks = 4,
                sessionLength = SessionLengthPool.From20To40,
                volumeStyle = TrainingVolume.Minimalist,
                barbellLimit = BarbellLimit.MaxOne,
                allowBodyweight = true,
                allowSupersets = true,
                autoCoachEnabled = true,
                trainingWeekdays = setOf(1, 3, 5),
            ),
            highlights = listOf("3 quick 30–45m days", "Minimalist high-RIR dosing", "Low joint fatigue"),
        ),
    )

    private data class CandidateLift(
        val id: String,
        val name: String,
        val isBarbell: Boolean,
        val isBodyweight: Boolean,
        val barbellAlt: String? = null,
        val bwAlt: String? = null,
        val baseSets: Int,
        val baseRest: Int,
        val supersetEligible: Boolean = false,
    )

    private fun resolveLiftName(
        lift: CandidateLift,
        barbellsUsed: Int,
        barbellLimit: BarbellLimit,
        allowBodyweight: Boolean,
    ): Pair<String, Boolean> {
        var name = lift.name
        var usedBb = false
        if (lift.isBarbell) {
            val maxBb = barbellLimit.maxPerDay
            if (maxBb != null && barbellsUsed >= maxBb) {
                name = lift.barbellAlt ?: lift.name.replace("Barbell ", "DB ")
            } else {
                usedBb = true
            }
        }
        if (lift.isBodyweight && !allowBodyweight) {
            name = lift.bwAlt ?: name
        }
        return name to usedBb
    }

    private fun dayPools(split: ProgramSplit): List<Pair<String, List<CandidateLift>>> = when (split) {
        ProgramSplit.ULPPL -> listOf(
            "Upper · Heavy" to listOf(
                CandidateLift("bp", "Bench Press", true, false, barbellAlt = "DB Bench Press", baseSets = 4, baseRest = 180),
                CandidateLift("row", "Barbell Row", true, false, barbellAlt = "Chest-Supported Row", baseSets = 4, baseRest = 150),
                CandidateLift("ohp", "Overhead Press", true, false, barbellAlt = "Seated DB Press", baseSets = 3, baseRest = 150),
                CandidateLift("pu", "Weighted Pull-up", false, true, bwAlt = "Lat Pulldown", baseSets = 3, baseRest = 120),
                CandidateLift("lr", "Cable Lateral Raise", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("pd", "Rope Pushdown", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("hc", "Hammer Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
            ),
            "Lower · Heavy" to listOf(
                CandidateLift("sq", "Back Squat", true, false, barbellAlt = "Hack Squat", baseSets = 4, baseRest = 180),
                CandidateLift("rdl", "Romanian Deadlift", true, false, barbellAlt = "DB RDL", baseSets = 3, baseRest = 150),
                CandidateLift("lp", "Leg Press", false, false, baseSets = 3, baseRest = 120),
                CandidateLift("lc", "Seated Leg Curl", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("cf", "Standing Calf Raise", false, false, baseSets = 4, baseRest = 75, supersetEligible = true),
                CandidateLift("cr", "Hanging Leg Raise", false, true, bwAlt = "Cable Crunch", baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
            "Push · Volume" to listOf(
                CandidateLift("idb", "Incline DB Press", false, false, baseSets = 4, baseRest = 120),
                CandidateLift("mcp", "Machine Chest Press", false, false, baseSets = 3, baseRest = 105),
                CandidateLift("cfly", "Cable Fly", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("lr2", "Cable Lateral Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
                CandidateLift("oht", "Overhead Cable Extension", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("dip", "Weighted Dip", false, true, bwAlt = "Rope Pushdown", baseSets = 3, baseRest = 90),
            ),
            "Pull · Volume" to listOf(
                CandidateLift("lpd", "Lat Pulldown", false, false, baseSets = 4, baseRest = 105),
                CandidateLift("csr", "Chest-Supported Row", false, false, baseSets = 4, baseRest = 105),
                CandidateLift("scr", "Seated Cable Row", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("fp", "Face Pull", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("ic", "Incline DB Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("bc", "EZ-Bar Curl", true, false, barbellAlt = "Cable Curl", baseSets = 3, baseRest = 75, supersetEligible = true),
            ),
            "Legs · Volume" to listOf(
                CandidateLift("hs", "Hack Squat", false, false, baseSets = 4, baseRest = 150),
                CandidateLift("ht", "Hip Thrust", true, false, barbellAlt = "Glute Drive Machine", baseSets = 3, baseRest = 120),
                CandidateLift("bss", "Bulgarian Split Squat", false, true, bwAlt = "Leg Press", baseSets = 3, baseRest = 90),
                CandidateLift("le", "Leg Extension", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("lc2", "Lying Leg Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("scf", "Seated Calf Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
            ),
        )

        ProgramSplit.PPLUL -> listOf(
            "Push · Strength" to listOf(
                CandidateLift("bp", "Bench Press", true, false, barbellAlt = "DB Bench Press", baseSets = 4, baseRest = 180),
                CandidateLift("idb", "Incline DB Press", false, false, baseSets = 3, baseRest = 120),
                CandidateLift("ohp", "Overhead Press", true, false, barbellAlt = "Seated DB Press", baseSets = 3, baseRest = 150),
                CandidateLift("lr", "Cable Lateral Raise", false, false, baseSets = 4, baseRest = 75, supersetEligible = true),
                CandidateLift("pd", "Rope Pushdown", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("oht", "Overhead Extension", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
            ),
            "Pull · Strength" to listOf(
                CandidateLift("pu", "Weighted Pull-up", false, true, bwAlt = "Lat Pulldown", baseSets = 4, baseRest = 120),
                CandidateLift("row", "Barbell Row", true, false, barbellAlt = "Chest-Supported Row", baseSets = 4, baseRest = 150),
                CandidateLift("scr", "Seated Cable Row", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("rd", "Rear Delt Fly", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("bc", "Barbell Curl", true, false, barbellAlt = "EZ Cable Curl", baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("hc", "Hammer Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
            ),
            "Legs · Strength" to listOf(
                CandidateLift("sq", "Back Squat", true, false, barbellAlt = "Hack Squat", baseSets = 4, baseRest = 180),
                CandidateLift("rdl", "Romanian Deadlift", true, false, barbellAlt = "DB RDL", baseSets = 3, baseRest = 150),
                CandidateLift("lp", "Leg Press", false, false, baseSets = 3, baseRest = 120),
                CandidateLift("lc", "Seated Leg Curl", false, false, baseSets = 3, baseRest = 90, supersetEligible = true),
                CandidateLift("le", "Leg Extension", false, false, baseSets = 3, baseRest = 90, supersetEligible = true),
                CandidateLift("cf", "Standing Calf Raise", false, false, baseSets = 4, baseRest = 75, supersetEligible = true),
            ),
            "Upper · Hypertrophy" to listOf(
                CandidateLift("idb2", "Incline DB Press", false, false, baseSets = 4, baseRest = 120),
                CandidateLift("csr", "Chest-Supported Row", false, false, baseSets = 4, baseRest = 120),
                CandidateLift("dip", "Weighted Dip", false, true, bwAlt = "Machine Chest Press", baseSets = 3, baseRest = 90),
                CandidateLift("lpd", "Lat Pulldown", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("lr2", "DB Lateral Raise", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
                CandidateLift("ic", "Incline DB Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("sc", "Skullcrusher", true, false, barbellAlt = "Rope Pushdown", baseSets = 3, baseRest = 75, supersetEligible = true),
            ),
            "Lower · Hypertrophy" to listOf(
                CandidateLift("hs", "Hack Squat", false, false, baseSets = 4, baseRest = 150),
                CandidateLift("dl", "Romanian Deadlift", true, false, barbellAlt = "DB RDL", baseSets = 3, baseRest = 150),
                CandidateLift("ht", "Hip Thrust", true, false, barbellAlt = "Glute Drive Machine", baseSets = 3, baseRest = 120),
                CandidateLift("lc2", "Lying Leg Curl", false, false, baseSets = 3, baseRest = 90, supersetEligible = true),
                CandidateLift("le2", "Leg Extension", false, false, baseSets = 3, baseRest = 90, supersetEligible = true),
                CandidateLift("scf", "Seated Calf Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
            ),
        )

        ProgramSplit.FullBody -> listOf(
            "Full Body A" to listOf(
                CandidateLift("sq", "Back Squat", true, false, barbellAlt = "Hack Squat", baseSets = 4, baseRest = 180),
                CandidateLift("bp", "Bench Press", true, false, barbellAlt = "Incline DB Press", baseSets = 4, baseRest = 150),
                CandidateLift("pu", "Weighted Pull-up", false, true, bwAlt = "Lat Pulldown", baseSets = 3, baseRest = 120),
                CandidateLift("rdl", "Romanian Deadlift", true, false, barbellAlt = "DB RDL", baseSets = 3, baseRest = 150),
                CandidateLift("lr", "Cable Lateral Raise", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("hc", "Hammer Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("cr", "Hanging Knee Raise", false, true, bwAlt = "Cable Crunch", baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
            "Full Body B" to listOf(
                CandidateLift("dl", "Deadlift", true, false, barbellAlt = "Leg Press", baseSets = 3, baseRest = 210),
                CandidateLift("ohp", "Overhead Press", true, false, barbellAlt = "Seated DB Press", baseSets = 3, baseRest = 150),
                CandidateLift("csr", "Chest-Supported Row", false, false, baseSets = 3, baseRest = 120),
                CandidateLift("dip", "Weighted Dip", false, true, bwAlt = "Cable Chest Press", baseSets = 3, baseRest = 120),
                CandidateLift("lc", "Seated Leg Curl", false, false, baseSets = 3, baseRest = 90, supersetEligible = true),
                CandidateLift("pd", "Rope Pushdown", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("cf", "Standing Calf Raise", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
            "Full Body C" to listOf(
                CandidateLift("fsq", "Front Squat", true, false, barbellAlt = "Goblet Squat", baseSets = 3, baseRest = 180),
                CandidateLift("idb", "Incline DB Press", false, false, baseSets = 3, baseRest = 120),
                CandidateLift("row", "Barbell Row", true, false, barbellAlt = "Cable Row", baseSets = 3, baseRest = 120),
                CandidateLift("ps", "Deficit Push-up", false, true, bwAlt = "Machine Chest Fly", baseSets = 3, baseRest = 90),
                CandidateLift("rd", "Rear Delt Fly", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("bc", "EZ-Bar Curl", true, false, barbellAlt = "Incline DB Curl", baseSets = 3, baseRest = 75, supersetEligible = true),
            ),
        )

        ProgramSplit.BroSplit -> listOf(
            "Chest" to listOf(
                CandidateLift("bp", "Bench Press", true, false, barbellAlt = "DB Bench Press", baseSets = 4, baseRest = 180),
                CandidateLift("idb", "Incline DB Press", false, false, baseSets = 4, baseRest = 120),
                CandidateLift("mcp", "Machine Chest Press", false, false, baseSets = 3, baseRest = 105),
                CandidateLift("cfly", "Cable Fly", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("dip", "Weighted Dip", false, true, bwAlt = "Incline Cable Fly", baseSets = 3, baseRest = 90),
            ),
            "Back" to listOf(
                CandidateLift("pu", "Weighted Pull-up", false, true, bwAlt = "Lat Pulldown", baseSets = 4, baseRest = 120),
                CandidateLift("row", "Barbell Row", true, false, barbellAlt = "Chest-Supported Row", baseSets = 4, baseRest = 150),
                CandidateLift("scr", "Seated Cable Row", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("csr", "Chest-Supported Row", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("fp", "Face Pull", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
            "Shoulders" to listOf(
                CandidateLift("ohp", "Overhead Press", true, false, barbellAlt = "Seated DB Press", baseSets = 4, baseRest = 150),
                CandidateLift("dbp", "Seated DB Press", false, false, baseSets = 3, baseRest = 120),
                CandidateLift("lr", "Cable Lateral Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
                CandidateLift("rd", "Rear Delt Fly", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
                CandidateLift("ur", "Cable Upright Row", false, false, baseSets = 3, baseRest = 75),
            ),
            "Legs" to listOf(
                CandidateLift("sq", "Back Squat", true, false, barbellAlt = "Hack Squat", baseSets = 4, baseRest = 180),
                CandidateLift("rdl", "Romanian Deadlift", true, false, barbellAlt = "DB RDL", baseSets = 4, baseRest = 150),
                CandidateLift("lp", "Leg Press", false, false, baseSets = 3, baseRest = 120),
                CandidateLift("le", "Leg Extension", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("lc", "Seated Leg Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("cf", "Standing Calf Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
            ),
            "Arms & Core" to listOf(
                CandidateLift("bc", "EZ-Bar Curl", true, false, barbellAlt = "Incline DB Curl", baseSets = 4, baseRest = 75, supersetEligible = true),
                CandidateLift("pd", "Rope Pushdown", false, false, baseSets = 4, baseRest = 75, supersetEligible = true),
                CandidateLift("hc", "Hammer Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("oht", "Overhead Cable Extension", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("cr", "Hanging Leg Raise", false, true, bwAlt = "Cable Crunch", baseSets = 4, baseRest = 60, supersetEligible = true),
            ),
        )

        ProgramSplit.PplPlusArms -> listOf(
            "Push" to listOf(
                CandidateLift("bp", "Bench Press", true, false, barbellAlt = "DB Bench Press", baseSets = 4, baseRest = 180),
                CandidateLift("idb", "Incline DB Press", false, false, baseSets = 3, baseRest = 120),
                CandidateLift("ohp", "Overhead Press", true, false, barbellAlt = "Seated DB Press", baseSets = 3, baseRest = 150),
                CandidateLift("cfly", "Cable Fly", false, false, baseSets = 3, baseRest = 75),
                CandidateLift("lr", "Cable Lateral Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
            ),
            "Pull" to listOf(
                CandidateLift("pu", "Weighted Pull-up", false, true, bwAlt = "Lat Pulldown", baseSets = 4, baseRest = 120),
                CandidateLift("row", "Barbell Row", true, false, barbellAlt = "Chest-Supported Row", baseSets = 4, baseRest = 150),
                CandidateLift("scr", "Seated Cable Row", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("rd", "Rear Delt Fly", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("fp", "Face Pull", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
            "Legs" to listOf(
                CandidateLift("sq", "Back Squat", true, false, barbellAlt = "Hack Squat", baseSets = 4, baseRest = 180),
                CandidateLift("rdl", "Romanian Deadlift", true, false, barbellAlt = "DB RDL", baseSets = 3, baseRest = 150),
                CandidateLift("lp", "Leg Press", false, false, baseSets = 3, baseRest = 120),
                CandidateLift("lc", "Seated Leg Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("le", "Leg Extension", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("cf", "Standing Calf Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
            ),
            "Arms & Delts" to listOf(
                CandidateLift("bc", "EZ-Bar Curl", true, false, barbellAlt = "Cable Curl", baseSets = 4, baseRest = 75, supersetEligible = true),
                CandidateLift("oht", "Overhead Cable Extension", false, false, baseSets = 4, baseRest = 75, supersetEligible = true),
                CandidateLift("ic", "Incline DB Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("pd", "Rope Pushdown", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("lr2", "DB Lateral Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
                CandidateLift("hc", "Hammer Curl", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
        )

        ProgramSplit.TorsoLimbs -> listOf(
            "Torso A · Heavy" to listOf(
                CandidateLift("bp", "Bench Press", true, false, barbellAlt = "DB Bench Press", baseSets = 4, baseRest = 180),
                CandidateLift("row", "Barbell Row", true, false, barbellAlt = "Chest-Supported Row", baseSets = 4, baseRest = 150),
                CandidateLift("ohp", "Overhead Press", true, false, barbellAlt = "Seated DB Press", baseSets = 3, baseRest = 150),
                CandidateLift("lpd", "Lat Pulldown", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("cfly", "Cable Fly", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("cr", "Cable Crunch", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
            "Limbs A · Squat & Arms" to listOf(
                CandidateLift("sq", "Back Squat", true, false, barbellAlt = "Hack Squat", baseSets = 4, baseRest = 180),
                CandidateLift("lc", "Seated Leg Curl", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("bc", "EZ-Bar Curl", true, false, barbellAlt = "Incline DB Curl", baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("pd", "Rope Pushdown", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("lr", "Cable Lateral Raise", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
                CandidateLift("cf", "Standing Calf Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
            ),
            "Torso B · Volume" to listOf(
                CandidateLift("idb", "Incline DB Press", false, false, baseSets = 4, baseRest = 120),
                CandidateLift("csr", "Chest-Supported Row", false, false, baseSets = 4, baseRest = 120),
                CandidateLift("dip", "Weighted Dip", false, true, bwAlt = "Machine Chest Press", baseSets = 3, baseRest = 90),
                CandidateLift("pu", "Weighted Pull-up", false, true, bwAlt = "Lat Pulldown", baseSets = 3, baseRest = 105),
                CandidateLift("rd", "Rear Delt Fly", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
                CandidateLift("hlr", "Hanging Leg Raise", false, true, bwAlt = "Cable Crunch", baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
            "Limbs B · Hinge & Arms" to listOf(
                CandidateLift("rdl", "Romanian Deadlift", true, false, barbellAlt = "DB RDL", baseSets = 4, baseRest = 165),
                CandidateLift("lp", "Leg Press", false, false, baseSets = 3, baseRest = 120),
                CandidateLift("le", "Leg Extension", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("ic", "Incline DB Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("oht", "Overhead Cable Extension", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("scf", "Seated Calf Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
            ),
        )

        ProgramSplit.UlPlusArms -> listOf(
            "Upper A · Heavy" to listOf(
                CandidateLift("bp", "Bench Press", true, false, barbellAlt = "DB Bench Press", baseSets = 4, baseRest = 180),
                CandidateLift("row", "Barbell Row", true, false, barbellAlt = "Chest-Supported Row", baseSets = 4, baseRest = 150),
                CandidateLift("ohp", "Overhead Press", true, false, barbellAlt = "Seated DB Press", baseSets = 3, baseRest = 150),
                CandidateLift("pu", "Weighted Pull-up", false, true, bwAlt = "Lat Pulldown", baseSets = 3, baseRest = 120),
                CandidateLift("fp", "Face Pull", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
            "Lower A · Squat" to listOf(
                CandidateLift("sq", "Back Squat", true, false, barbellAlt = "Hack Squat", baseSets = 4, baseRest = 180),
                CandidateLift("rdl", "Romanian Deadlift", true, false, barbellAlt = "DB RDL", baseSets = 3, baseRest = 150),
                CandidateLift("lp", "Leg Press", false, false, baseSets = 3, baseRest = 120),
                CandidateLift("lc", "Seated Leg Curl", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("cf", "Standing Calf Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
            ),
            "Upper B · Volume" to listOf(
                CandidateLift("idb", "Incline DB Press", false, false, baseSets = 4, baseRest = 120),
                CandidateLift("csr", "Chest-Supported Row", false, false, baseSets = 4, baseRest = 120),
                CandidateLift("mcp", "Machine Chest Press", false, false, baseSets = 3, baseRest = 105),
                CandidateLift("lpd", "Lat Pulldown", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("cfly", "Cable Fly", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
            ),
            "Lower B · Hinge" to listOf(
                CandidateLift("dl", "Deadlift", true, false, barbellAlt = "DB RDL", baseSets = 3, baseRest = 210),
                CandidateLift("hs", "Hack Squat", false, false, baseSets = 3, baseRest = 150),
                CandidateLift("ht", "Hip Thrust", true, false, barbellAlt = "Glute Drive Machine", baseSets = 3, baseRest = 120),
                CandidateLift("le", "Leg Extension", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("scf", "Seated Calf Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
            ),
            "Arms & Delts" to listOf(
                CandidateLift("bc", "EZ-Bar Curl", true, false, barbellAlt = "Cable Curl", baseSets = 4, baseRest = 75, supersetEligible = true),
                CandidateLift("pd", "Rope Pushdown", false, false, baseSets = 4, baseRest = 75, supersetEligible = true),
                CandidateLift("ic", "Incline DB Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("oht", "Overhead Cable Extension", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("lr", "Cable Lateral Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
                CandidateLift("rd", "Rear Delt Fly", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
        )

        ProgramSplit.GlutesLowerDominant -> listOf(
            "Glutes & Quads" to listOf(
                CandidateLift("ht", "Hip Thrust", true, false, barbellAlt = "Glute Drive Machine", baseSets = 4, baseRest = 150),
                CandidateLift("sq", "Back Squat", true, false, barbellAlt = "Hack Squat", baseSets = 4, baseRest = 165),
                CandidateLift("bss", "Bulgarian Split Squat", false, true, bwAlt = "Leg Press", baseSets = 3, baseRest = 90),
                CandidateLift("le", "Leg Extension", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("cf", "Standing Calf Raise", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
            "Upper A · Shape" to listOf(
                CandidateLift("idb", "Incline DB Press", false, false, baseSets = 3, baseRest = 105),
                CandidateLift("lpd", "Lat Pulldown", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("csr", "Chest-Supported Row", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("lr", "Cable Lateral Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
                CandidateLift("rd", "Rear Delt Fly", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
            "Glutes & Hams" to listOf(
                CandidateLift("rdl", "Romanian Deadlift", true, false, barbellAlt = "DB RDL", baseSets = 4, baseRest = 165),
                CandidateLift("ht2", "Hip Thrust", true, false, barbellAlt = "Glute Drive Machine", baseSets = 4, baseRest = 135),
                CandidateLift("lc", "Seated Leg Curl", false, false, baseSets = 4, baseRest = 90),
                CandidateLift("lp", "Leg Press", false, false, baseSets = 3, baseRest = 120),
                CandidateLift("cr", "Cable Crunch", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
            "Upper B & Glute Pump" to listOf(
                CandidateLift("dbp", "Seated DB Press", false, false, baseSets = 3, baseRest = 105),
                CandidateLift("scr", "Seated Cable Row", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("fp", "Face Pull", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
                CandidateLift("lc2", "Lying Leg Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("pd", "Rope Pushdown", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
                CandidateLift("ic", "Incline DB Curl", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
        )

        ProgramSplit.Arnold -> listOf(
            "Chest & Back" to listOf(
                CandidateLift("bp", "Bench Press", true, false, barbellAlt = "DB Bench Press", baseSets = 4, baseRest = 165),
                CandidateLift("pu", "Weighted Pull-up", false, true, bwAlt = "Lat Pulldown", baseSets = 4, baseRest = 120),
                CandidateLift("idb", "Incline DB Press", false, false, baseSets = 4, baseRest = 105),
                CandidateLift("row", "Barbell Row", true, false, barbellAlt = "Chest-Supported Row", baseSets = 4, baseRest = 135),
                CandidateLift("cfly", "Cable Fly", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("scr", "Seated Cable Row", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
            ),
            "Shoulders & Arms" to listOf(
                CandidateLift("ohp", "Overhead Press", true, false, barbellAlt = "Seated DB Press", baseSets = 4, baseRest = 150),
                CandidateLift("lr", "Cable Lateral Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
                CandidateLift("rd", "Rear Delt Fly", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
                CandidateLift("bc", "EZ-Bar Curl", true, false, barbellAlt = "Cable Curl", baseSets = 4, baseRest = 75, supersetEligible = true),
                CandidateLift("sc", "Skullcrusher", true, false, barbellAlt = "Rope Pushdown", baseSets = 4, baseRest = 75, supersetEligible = true),
                CandidateLift("hc", "Hammer Curl", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
            "Legs & Core" to listOf(
                CandidateLift("sq", "Back Squat", true, false, barbellAlt = "Hack Squat", baseSets = 4, baseRest = 180),
                CandidateLift("rdl", "Romanian Deadlift", true, false, barbellAlt = "DB RDL", baseSets = 4, baseRest = 150),
                CandidateLift("lp", "Leg Press", false, false, baseSets = 3, baseRest = 120),
                CandidateLift("lc", "Seated Leg Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("cf", "Standing Calf Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
                CandidateLift("hlr", "Hanging Leg Raise", false, true, bwAlt = "Cable Crunch", baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
        )

        ProgramSplit.PHAT -> listOf(
            "Upper Power" to listOf(
                CandidateLift("row", "Barbell Row", true, false, barbellAlt = "Chest-Supported Row", baseSets = 4, baseRest = 180),
                CandidateLift("bp", "Bench Press", true, false, barbellAlt = "DB Bench Press", baseSets = 4, baseRest = 180),
                CandidateLift("pu", "Weighted Pull-up", false, true, bwAlt = "Lat Pulldown", baseSets = 3, baseRest = 120),
                CandidateLift("ohp", "Overhead Press", true, false, barbellAlt = "Seated DB Press", baseSets = 3, baseRest = 150),
                CandidateLift("bc", "EZ-Bar Curl", true, false, barbellAlt = "Incline DB Curl", baseSets = 3, baseRest = 90),
                CandidateLift("sc", "Skullcrusher", true, false, barbellAlt = "Rope Pushdown", baseSets = 3, baseRest = 90),
            ),
            "Lower Power" to listOf(
                CandidateLift("sq", "Back Squat", true, false, barbellAlt = "Hack Squat", baseSets = 4, baseRest = 210),
                CandidateLift("hs", "Hack Squat", false, false, baseSets = 3, baseRest = 150),
                CandidateLift("rdl", "Romanian Deadlift", true, false, barbellAlt = "DB RDL", baseSets = 4, baseRest = 180),
                CandidateLift("lc", "Seated Leg Curl", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("cf", "Standing Calf Raise", false, false, baseSets = 4, baseRest = 75),
            ),
            "Back & Shoulders Hyp" to listOf(
                CandidateLift("csr", "Chest-Supported Row", false, false, baseSets = 4, baseRest = 105),
                CandidateLift("lpd", "Lat Pulldown", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("scr", "Seated Cable Row", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("dbp", "Seated DB Press", false, false, baseSets = 3, baseRest = 105),
                CandidateLift("lr", "Cable Lateral Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
                CandidateLift("fp", "Face Pull", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
            "Lower Hypertrophy" to listOf(
                CandidateLift("lp", "Leg Press", false, false, baseSets = 4, baseRest = 120),
                CandidateLift("ht", "Hip Thrust", true, false, barbellAlt = "Glute Drive Machine", baseSets = 3, baseRest = 120),
                CandidateLift("bss", "Bulgarian Split Squat", false, true, bwAlt = "Hack Squat", baseSets = 3, baseRest = 90),
                CandidateLift("le", "Leg Extension", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("lc2", "Lying Leg Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("scf", "Seated Calf Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
            ),
            "Chest & Arms Hyp" to listOf(
                CandidateLift("idb", "Incline DB Press", false, false, baseSets = 4, baseRest = 105),
                CandidateLift("mcp", "Machine Chest Press", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("cfly", "Cable Fly", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("ic", "Incline DB Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("oht", "Overhead Cable Extension", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("hc", "Hammer Curl", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
                CandidateLift("pd", "Rope Pushdown", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
        )

        ProgramSplit.AnteriorPosterior -> listOf(
            "Anterior A · Heavy" to listOf(
                CandidateLift("sq", "Back Squat", true, false, barbellAlt = "Hack Squat", baseSets = 4, baseRest = 180),
                CandidateLift("bp", "Bench Press", true, false, barbellAlt = "DB Bench Press", baseSets = 4, baseRest = 180),
                CandidateLift("ohp", "Overhead Press", true, false, barbellAlt = "Seated DB Press", baseSets = 3, baseRest = 120),
                CandidateLift("le", "Leg Extension", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("pd", "Rope Pushdown", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("cr", "Cable Crunch", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
            "Posterior A · Heavy" to listOf(
                CandidateLift("rdl", "Romanian Deadlift", true, false, barbellAlt = "DB RDL", baseSets = 4, baseRest = 180),
                CandidateLift("pu", "Weighted Pull-up", false, true, bwAlt = "Lat Pulldown", baseSets = 4, baseRest = 120),
                CandidateLift("row", "Barbell Row", true, false, barbellAlt = "Chest-Supported Row", baseSets = 3, baseRest = 135),
                CandidateLift("lc", "Seated Leg Curl", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("rd", "Rear Delt Fly", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
                CandidateLift("bc", "EZ-Bar Curl", true, false, barbellAlt = "Incline DB Curl", baseSets = 3, baseRest = 75, supersetEligible = true),
            ),
            "Anterior B · Volume" to listOf(
                CandidateLift("hs", "Hack Squat", false, false, baseSets = 4, baseRest = 150),
                CandidateLift("idb", "Incline DB Press", false, false, baseSets = 4, baseRest = 120),
                CandidateLift("cfly", "Cable Fly", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("lr", "Cable Lateral Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
                CandidateLift("oht", "Overhead Cable Extension", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("hlr", "Hanging Leg Raise", false, true, bwAlt = "Cable Crunch", baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
            "Posterior B · Volume" to listOf(
                CandidateLift("ht", "Hip Thrust", true, false, barbellAlt = "Glute Drive Machine", baseSets = 4, baseRest = 135),
                CandidateLift("csr", "Chest-Supported Row", false, false, baseSets = 4, baseRest = 105),
                CandidateLift("lpd", "Lat Pulldown", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("lc2", "Lying Leg Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("hc", "Hammer Curl", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("scf", "Seated Calf Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
            ),
        )

        ProgramSplit.UpperFocused -> listOf(
            "Upper A · Strength" to listOf(
                CandidateLift("bp", "Bench Press", true, false, barbellAlt = "DB Bench Press", baseSets = 4, baseRest = 180),
                CandidateLift("row", "Barbell Row", true, false, barbellAlt = "Chest-Supported Row", baseSets = 4, baseRest = 150),
                CandidateLift("ohp", "Overhead Press", true, false, barbellAlt = "Seated DB Press", baseSets = 3, baseRest = 150),
                CandidateLift("pu", "Weighted Pull-up", false, true, bwAlt = "Lat Pulldown", baseSets = 3, baseRest = 120),
                CandidateLift("pd", "Rope Pushdown", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
            ),
            "Lower A · Quad & Glute" to listOf(
                CandidateLift("sq", "Back Squat", true, false, barbellAlt = "Hack Squat", baseSets = 4, baseRest = 180),
                CandidateLift("ht", "Hip Thrust", true, false, barbellAlt = "Glute Drive Machine", baseSets = 3, baseRest = 120),
                CandidateLift("le", "Leg Extension", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
                CandidateLift("cf", "Standing Calf Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
                CandidateLift("cr", "Cable Crunch", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
            "Upper B · Chest & Back" to listOf(
                CandidateLift("idb", "Incline DB Press", false, false, baseSets = 4, baseRest = 120),
                CandidateLift("csr", "Chest-Supported Row", false, false, baseSets = 4, baseRest = 120),
                CandidateLift("mcp", "Machine Chest Press", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("lpd", "Lat Pulldown", false, false, baseSets = 3, baseRest = 90),
                CandidateLift("cfly", "Cable Fly", false, false, baseSets = 3, baseRest = 75, supersetEligible = true),
            ),
            "Lower B · Posterior" to listOf(
                CandidateLift("rdl", "Romanian Deadlift", true, false, barbellAlt = "DB RDL", baseSets = 4, baseRest = 165),
                CandidateLift("lp", "Leg Press", false, false, baseSets = 3, baseRest = 120),
                CandidateLift("lc", "Seated Leg Curl", false, false, baseSets = 4, baseRest = 75, supersetEligible = true),
                CandidateLift("scf", "Seated Calf Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
            ),
            "Upper C · Delts & Arms" to listOf(
                CandidateLift("dbp", "Seated DB Press", false, false, baseSets = 3, baseRest = 105),
                CandidateLift("lr", "Cable Lateral Raise", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
                CandidateLift("rd", "Rear Delt Fly", false, false, baseSets = 4, baseRest = 60, supersetEligible = true),
                CandidateLift("bc", "EZ-Bar Curl", true, false, barbellAlt = "Incline DB Curl", baseSets = 4, baseRest = 75, supersetEligible = true),
                CandidateLift("oht", "Overhead Cable Extension", false, false, baseSets = 4, baseRest = 75, supersetEligible = true),
                CandidateLift("hc", "Hammer Curl", false, false, baseSets = 3, baseRest = 60, supersetEligible = true),
            ),
        )
    }

    fun generateProgram(draft: BuilderDraft, id: String = "prog_${System.currentTimeMillis()}"): TrainingProgram {
        val c = draft.constraints
        val pools = dayPools(draft.split)
        val sortedWeekdays = c.trainingWeekdays
            .filter { it in 1..7 }
            .sorted()
            .let { list ->
                if (list.size >= c.daysPerWeek.coerceIn(2, 6)) list.take(c.daysPerWeek.coerceIn(2, 6))
                else defaultWeekdaysFor(c.daysPerWeek.coerceIn(2, 6)).sorted()
            }
        val dayNames = sortedWeekdays.map { wd -> weekdayFullNames[wd] ?: "Mon" }
        val dateNums = sortedWeekdays.map { wd -> (6 + wd).toString() }
        val firstPhase = draft.activePhases.firstOrNull()
        val firstBlockDeload = firstPhase?.let { GoalPrescriptionEngine.isDeloadTag(it.focusTag, it.name) } ?: false
        val firstBlockGoal = firstPhase?.let { GoalPrescriptionEngine.resolveGoalFromTag(it.focusTag, draft.goal) } ?: draft.goal

        val manualRepsLow = c.defaultRepLow.coerceIn(3, 18)
        val manualRepsHigh = c.defaultRepHigh.coerceAtLeast(manualRepsLow + 1).coerceAtMost(25)
        val manualProgression = when {
            c.defaultProgression != ProgressionMethod.DoubleProgression -> c.defaultProgression
            draft.mode == ProgramMode.AutoCoach -> ProgressionMethod.Auto
            draft.goal == TrainingGoal.Strength -> ProgressionMethod.LinearLp
            else -> c.defaultProgression
        }

        val generatedDays = pools.mapIndexed { dayIdx, (dayTitle, candidates) ->
            var barbellsUsed = 0
            val baseLimit = if (c.volumeStyle == TrainingVolume.Minimalist) {
                (c.sessionLength.liftsPerDay - 1).coerceAtLeast(3)
            } else {
                c.sessionLength.liftsPerDay
            }
            val limited = candidates.take(baseLimit)
            val exercises = limited.mapIndexed { exIdx, lift ->
                val (resolvedName, usedBb) = resolveLiftName(lift, barbellsUsed, c.barbellLimit, c.allowBodyweight)
                if (usedBb) barbellsUsed++
                val catalogEntry = ExerciseCatalog.findByIdOrName(null, resolvedName)
                val muscle = inferMuscleGroup(resolvedName)
                val focusDelta = muscle?.let { c.muscleFocus[it]?.setsDelta } ?: 0
                val scaledSets = ((lift.baseSets * c.sessionLength.setsMultiplier).toInt() + c.volumeStyle.setsDelta + focusDelta)
                    .coerceIn(1, 6)
                val role = GoalPrescriptionEngine.classifyLiftRole(resolvedName, exIdx, catalogEntry)
                val autoSpec = GoalPrescriptionEngine.prescriptionForRole(
                    goal = firstBlockGoal,
                    role = role,
                    volumeStyle = c.volumeStyle,
                    autoCoachEnabled = c.autoCoachEnabled,
                    isDeload = firstBlockDeload,
                )
                val keepCatalogRange = catalogEntry != null && GoalPrescriptionEngine.isNaturalCatalogPattern(catalogEntry.pattern)
                val finalRepsLow = when {
                    c.autoSetRepTargets && keepCatalogRange -> catalogEntry!!.defaultRepsLow
                    c.autoSetRepTargets -> autoSpec.repsLow
                    else -> if (role == LiftRole.Primary) (manualRepsLow - 2).coerceAtLeast(3) else manualRepsLow
                }
                val finalRepsHigh = when {
                    c.autoSetRepTargets && keepCatalogRange -> catalogEntry!!.defaultRepsHigh
                    c.autoSetRepTargets -> autoSpec.repsHigh
                    else -> if (role == LiftRole.Primary) (manualRepsHigh - 2).coerceAtLeast(5) else manualRepsHigh
                }
                val finalRirLow = if (c.autoSetRepTargets) {
                    autoSpec.rirLow
                } else {
                    ((if (role == LiftRole.Primary) c.defaultRirLow else c.defaultRirHigh) + c.volumeStyle.rirOffset).coerceIn(0, 4)
                }
                val finalRirHigh = if (c.autoSetRepTargets) {
                    autoSpec.rirHigh
                } else {
                    (c.defaultRirHigh + c.volumeStyle.rirOffset).coerceIn(finalRirLow, 4)
                }
                val finalProgression = if (c.autoSetRepTargets) {
                    autoSpec.progression
                } else {
                    if (exIdx == 0 && c.autoCoachEnabled) ProgressionMethod.Auto else manualProgression
                }
                val baseRest = if (role == LiftRole.Isolation) c.isolationRestSec else c.compoundRestSec
                val rest = if (c.allowSupersets && lift.supersetEligible) (baseRest - 15).coerceAtLeast(45) else baseRest
                ProgramExerciseDraft(
                    id = "${id}_d${dayIdx}_e${exIdx}",
                    name = resolvedName,
                    sets = scaledSets,
                    repsLow = finalRepsLow,
                    repsHigh = finalRepsHigh.coerceAtLeast(finalRepsLow),
                    rir = finalRirLow,
                    restSeconds = rest,
                    progression = finalProgression,
                    rirLow = finalRirLow,
                    rirHigh = finalRirHigh,
                    catalogId = catalogEntry?.id,
                )
            }
            ProgramDayDraft(
                id = "${id}_day_$dayIdx",
                name = dayTitle,
                exercises = exercises,
            )
        }

        val dayCount = c.daysPerWeek.coerceIn(2, 6)
        val planDays = (0 until dayCount).map { idx ->
            val src = generatedDays[idx % generatedDays.size]
            val totalSets = src.exercises.sumOf { it.sets }
            val estMin = PlanTime.minutes(src.exercises)
            PlanDayItem(
                id = "${id}_plan_$idx",
                dayName = dayNames[idx],
                dateNum = dateNums[idx],
                title = src.name,
                liftsCount = src.exercises.size,
                setsCount = totalSets,
                durationMin = estMin,
                // A new program has done nothing yet; its first day is next.
                isDone = false,
                isToday = idx == 0,
                previewLifts = src.exercises.take(5).map { ex ->
                    val rirText = if (ex.rirLow == ex.rirHigh) "${ex.rirLow} RIR" else "${ex.rirLow}–${ex.rirHigh} RIR"
                    ex.name to "${ex.sets} × ${ex.repsLow}–${ex.repsHigh} @ $rirText"
                },
            )
        }

        val phases = draft.activePhases
        val effectiveBlockWeeks = when {
            phases.isNotEmpty() -> phases.first().weeks + if (c.deloadAtEndOfBlock) 1 else 0
            else -> c.blockWeeks + if (c.deloadAtEndOfBlock) 1 else 0
        }.coerceIn(4, 9)

        val modeLabel = when {
            draft.mode == ProgramMode.TrainingCycle -> "Cycle"
            c.autoCoachEnabled -> "Auto Coach"
            else -> "Single"
        }
        val volLabel = if (c.volumeStyle != TrainingVolume.Standard) " · ${c.volumeStyle.shortLabel}" else ""

        return TrainingProgram(
            id = id,
            name = draft.name.trim().ifEmpty { "My ${draft.split.label}" },
            subtitle = "${draft.split.label} · ${c.daysPerWeek} days · $modeLabel$volLabel",
            mode = draft.mode,
            split = draft.split,
            goal = draft.goal,
            currentBlock = 1,
            currentWeek = 1,
            constraints = c.copy(blockWeeks = effectiveBlockWeeks, trainingWeekdays = sortedWeekdays.toSet()),
            dayDrafts = generatedDays,
            planDays = planDays,
            phases = phases,
            templateId = draft.sourceTemplateId,
            isBuiltIn = false,
        )
    }

    fun defaultWeekdaysFor(daysPerWeek: Int): Set<Int> = when (daysPerWeek.coerceIn(2, 6)) {
        2 -> setOf(1, 4)
        3 -> setOf(1, 3, 5)
        4 -> setOf(1, 2, 4, 5)
        5 -> setOf(1, 2, 4, 5, 6)
        else -> setOf(1, 2, 3, 4, 5, 6)
    }

    fun initialDefaultProgram(): TrainingProgram = TrainingProgram(
        id = "pursuit_default",
        name = "Pursuit Cycle",
        subtitle = "ULPPL · 5 days · Auto Coach",
        mode = ProgramMode.AutoCoach,
        split = ProgramSplit.ULPPL,
        goal = TrainingGoal.Powerbuilding,
        currentBlock = 3,
        currentWeek = 5,
        constraints = ProgramConstraints(
            daysPerWeek = 5,
            blockWeeks = 5,
            sessionLength = SessionLengthPool.From40To60,
            barbellLimit = BarbellLimit.MaxTwo,
            allowBodyweight = true,
            allowSupersets = true,
            autoCoachEnabled = true,
            trainingWeekdays = setOf(1, 2, 4, 5, 6),
        ),
        dayDrafts = PursuitSeedData.initialProgramDrafts,
        planDays = PursuitSeedData.planDays,
        templateId = "pursuit_cycle",
        isBuiltIn = true,
    )

    fun calculateStrengthStandards(profile: UserProfile, bodyweightLbs: Int): List<StrengthStandardLift> {
        val bw = bodyweightLbs.coerceAtLeast(85).toFloat()
        val factor = profile.gender.factor
        val lifts = listOf(
            Triple("Back Squat", 304, 1.50f * factor to 2.00f * factor),
            Triple("Bench Press", 232, 1.15f * factor to 1.55f * factor),
            Triple("Deadlift", 474, 1.90f * factor to 2.50f * factor),
            Triple("Overhead Press", 140, 0.72f * factor to 1.00f * factor),
            Triple("Barbell Row", 185, 0.90f * factor to 1.25f * factor),
        )
        return lifts.map { (name, e1rm, bounds) ->
            val ratio = e1rm / bw
            val (intTarget, advTarget) = bounds
            val tier: String
            val nextLabel: String
            val progress: Float
            when {
                ratio >= advTarget -> {
                    tier = "Advanced"
                    val eliteTarget = (advTarget * 1.2f * bw).toInt()
                    val diff = (eliteTarget - e1rm).coerceAtLeast(5)
                    nextLabel = "+$diff lb to Elite"
                    progress = (ratio / (advTarget * 1.2f)).coerceIn(0.72f, 0.96f)
                }
                ratio >= intTarget -> {
                    tier = "Intermediate"
                    val diff = ((advTarget * bw) - e1rm).toInt().coerceAtLeast(5)
                    nextLabel = "+$diff lb to Advanced"
                    progress = (0.45f + 0.35f * ((ratio - intTarget) / (advTarget - intTarget))).coerceIn(0.45f, 0.80f)
                }
                else -> {
                    tier = "Novice"
                    val diff = ((intTarget * bw) - e1rm).toInt().coerceAtLeast(4)
                    nextLabel = "+$diff lb to Intermediate"
                    progress = (0.18f + 0.27f * (ratio / intTarget)).coerceIn(0.15f, 0.44f)
                }
            }
            StrengthStandardLift(
                name = name,
                weightLbs = e1rm,
                bwMultiplier = "%.2f× bw".format(ratio),
                tier = tier,
                nextMilestone = nextLabel,
                progressFraction = progress,
            )
        }
    }
}

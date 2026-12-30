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

/**
 * The engine's splits (automatic-topologies.mjs) with its names for them and
 * the days a week each runs on. The last two are only on older programs: the
 * engine has no such split, so the builder doesn't offer them.
 */
enum class ProgramSplit(val label: String, val engineId: String?, val days: IntRange, val method: Boolean = false) {
    ULPPL("ULPPL", "ulppl", 5..5),
    PPLUL("PPLUL", "pplul", 5..5),
    FullBody("Full Body", "full_body", 2..6),
    FullBodyPatterns("Full Body Patterns", "full_body_patterns", 2..6),
    UpperLower("Upper / Lower", "upper_lower", 2..6),
    UpperLowerAlternate("Upper / Lower Alternate", "upper_lower_alt", 3..3),
    PushPullLegs("PPL", "ppl", 3..6),
    PplPlusArms("PPLA", "ppla", 4..5),
    UlPlusArms("ULA", "ula", 5..5),
    Hybrid("Hybrid", "hybrid", 5..5),
    BroSplit("Bro Split", "bro", 5..6),
    TorsoLimbs("Torso / Limbs", "torso_limbs", 4..5),
    GlutesLowerDominant("Glute Focus", "glute_focus", 3..5),
    StrengthFullBody("Strength Full Body", "strength_fb", 3..3),
    SbdPower("SBD Power", "sbd_power", 3..4),
    AcademyPrep("Academy Prep", "academy_prep", 3..4),

    // Named methods: they set their own main lifts and blocks.
    Arnold("Chest + Back / Shoulders + Arms / Legs", "arnold", 6..6, true),
    PHAT("Power / Hypertrophy 5-Day", "phat", 5..5, true),
    PHUL("Power / Hypertrophy Upper-Lower", "phul", 4..4, true),
    MainLiftWaves("Main-Lift Waves", "five_three_one", 4..4, true),
    MainLiftWavesNovice("Main-Lift Waves · Novice", "five31_beginner", 3..3, true),
    VolumeRecoveryIntensity("Volume / Recovery / Intensity", "texas", 3..3, true),
    TieredLinear("Tiered Linear Progression", "gzclp", 4..4, true),
    TieredWave("Tiered Wave", "rippler", 4..4, true),
    TieredPowerbuilding("Tiered Powerbuilding", "jt", 4..4, true),

    AnteriorPosterior("Anterior / Posterior", null, 4..4),
    UpperFocused("Upper-Focused", null, 5..5);

    companion object {
        fun ofEngine(id: String): ProgramSplit? = entries.find { it.engineId == id }

        /** Every split the engine runs on this many days. */
        fun forDays(days: Int): List<ProgramSplit> = entries.filter { it.engineId != null && days in it.days }

        /** The engine's own suggestion by days alone (recommendedSplit in builder-guide.mjs). */
        fun suggested(days: Int): ProgramSplit = when {
            days <= 3 -> FullBody
            days == 4 -> UpperLower
            days == 5 -> ULPPL
            else -> PushPullLegs
        }
    }
}

/** The engine's warm-up presets (warmup-policy.mjs), by its own names. */
enum class WarmupPreset(val label: String, val engineId: String) {
    Minimal("Minimal", "minimal"),
    Express("Express", "express"),
    Standard("Standard", "standard"),
    HeavyRamp("Heavy ramp", "heavy_ramp"),
}

@Serializable
data class TrainingPreferences(
    val weightUnit: WeightUnit = WeightUnit.Lb,
    val effortScale: EffortScale = EffortScale.Rir,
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
    /** The countdown in the status bar, and the alert when a rest ends outside the app. */
    val restNotification: Boolean = true,
    val restAlertHaptics: Boolean = true,
    val flexibleSchedule: Boolean = false,
    val trainingWeekdays: Set<Int> = setOf(1, 2, 4, 5, 6), // 1=Mon .. 7=Sun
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

/** A logged load, keeping the half pounds formatWeightDisplay drops. */
fun formatLoadDisplay(lbs: Double, unit: WeightUnit): String =
    if (unit == WeightUnit.Lb) "${loadText(lbs)} ${unit.label}" else "${loadText(lbs * 0.45359237)} ${unit.label}"

val weekdayLabels = listOf(1 to "M", 2 to "T", 3 to "W", 4 to "T", 5 to "F", 6 to "S", 7 to "S")
val weekdayFullNames = mapOf(1 to "Mon", 2 to "Tue", 3 to "Wed", 4 to "Thu", 5 to "Fri", 6 to "Sat", 7 to "Sun")

enum class ProgramMode(val label: String, val subtitle: String) {
    AutoCoach("Auto Coach", "Drafts each next block from your results; you approve it"),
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
    Traps("traps", "Traps"),
    /** Older programs' one choice for side and rear delts; the builder now offers each ([split]). */
    Shoulders("shoulders", "Shoulders"),
    FrontDelts("front_delts", "Front delts"),
    SideDelts("side_delts", "Side delts"),
    RearDelts("rear_delts", "Rear delts"),
    Biceps("biceps", "Biceps"),
    Triceps("triceps", "Triceps"),
    Forearms("forearms", "Forearms"),
    Quads("quads", "Quads"),
    Hamstrings("hamstrings", "Hamstrings"),
    Glutes("glutes", "Glutes"),
    Calves("calves", "Calves"),
    Adductors("adductors", "Adductors"),
    Abductors("abductors", "Abductors"),
    /** Older programs' one choice for all of it, shown as Abs ([split]). */
    Core("core", "Abs"),
    Abs("abs", "Abs"),
    Obliques("obliques", "Obliques"),
    Serratus("serratus", "Serratus"),
    LowerBack("lower_back", "Lower back"),
    Neck("neck", "Neck");

    companion object {
        /** What the builder offers, in the order every breakdown lists them, as on the web (muscle-parts.mjs). */
        val choices: List<MuscleGroupOption> = listOf(
            Chest, Back, LowerBack, Traps, FrontDelts, SideDelts, RearDelts, Biceps, Triceps, Forearms, Abs, Obliques, Serratus,
            Quads, Hamstrings, Glutes, Adductors, Abductors, Calves, Neck,
        )

        /** An older Shoulders choice as side and rear delts, and an older Core choice as Abs. */
        fun split(focus: Map<MuscleGroupOption, MuscleFocusState>): Map<MuscleGroupOption, MuscleFocusState> {
            val older = buildMap {
                focus[Shoulders]?.let { put(SideDelts, it); put(RearDelts, it) }
                focus[Core]?.let { put(Abs, it) }
            }
            return if (older.isEmpty()) focus else older + (focus - Shoulders - Core)
        }
    }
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

/** One of the big four as a main lift, as the engine takes it (builder-request.mjs lifts). */
@Serializable
data class MainLiftChoice(val on: Boolean = false, val importance: String = "normal", val perWeek: Int = 1, val variant: Int = 0, val first: Int = 0)

/** The builder's advanced options, as on the web. Muscle keys are the engine's ids. */
@Serializable
data class AdvancedOptions(
    val balanceSessions: Boolean = true,
    val forearmsOnLower: Boolean = true,
    val tricepsOnLower: Boolean = true,
    val straightSets: Boolean = false,
    val warmups: Boolean = true,
    val pairing: String = "none",
    val flatRamp: Boolean = false,
    val maxAccessorySets: Int? = null,
    val sessionCaps: Map<String, Int> = emptyMap(),
    val minimumSets: Map<String, Int> = emptyMap(),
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
    val muscleFocus: Map<MuscleGroupOption, MuscleFocusState> = emptyMap(),
    val flexibleSchedule: Boolean = false,
    val trainingWeekdays: Set<Int> = setOf(1, 2, 4, 5, 6),
    val defaultRepLow: Int = 8,
    val defaultRepHigh: Int = 12,
    val defaultRirLow: Int = 1,
    val defaultRirHigh: Int = 3,
    val defaultProgression: ProgressionMethod = ProgressionMethod.DoubleProgression,
    val compoundRestSec: Int = 180,
    val isolationRestSec: Int = 75,
    val autoSetRepTargets: Boolean = true,
    val advanced: AdvancedOptions = AdvancedOptions(),
    /** The lifter's own main lifts by the engine's key; null follows the goal. */
    val mainLifts: Map<String, MainLiftChoice>? = null,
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
    /** Written by hand: nothing here is generated, so nothing rebuilds it. */
    val handWritten: Boolean = false,
) {
    val durationWeeks: Int
        get() = phases.sumOf { it.weeks }.takeIf { it > 0 }
            ?: if (handWritten) constraints.blockWeeks else if (constraints.deloadAtEndOfBlock) 5 else 4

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
            if (mode == ProgramMode.AutoCoach) add("Auto Coach")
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
    /** The blocks of a training cycle ([ProgramCatalog.cyclePresets]). */
    val cyclePresetId: String = "powerbuilding",
) {
    /** The builder's choices this stands for, so using it and customizing it start from the same program. */
    fun draft(name: String = this.name): BuilderDraft = BuilderDraft(
        name = name, mode = mode, split = split, splitPicked = true, goal = goal, cyclePresetId = cyclePresetId, constraints = constraints, sourceTemplateId = id,
    )

    /** What the program will be, read from the choices themselves. */
    val facts: List<String>
        get() = buildList {
            when {
                mode == ProgramMode.AutoCoach -> add("One block at a time: Coach drafts the next from your results")
                split.method -> add("A named method with its own block")
                else -> {
                    add(draft().activePhases.joinToString(" → ") { "${it.name} ${it.weeks} wk" })
                    if (constraints.deloadAtEndOfBlock) add("A deload week after each block")
                }
            }
            val more = constraints.muscleFocus.filterValues { it == MuscleFocusState.Focus }.keys
            if (more.isNotEmpty()) add("More work for " + more.joinToString(" and ") { it.label.lowercase() })
            if (constraints.volumeStyle == TrainingVolume.Minimalist) add("Fewer sets")
        }
}

/** A lift swapped on the builder's preview: the program's [slotId] on [dayId] becomes [exerciseId]. */
@Serializable
data class DraftLiftSwap(val dayId: String, val slotId: String, val exerciseId: String)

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
    /** The lifter chose [split] themselves; until then the builder keeps the engine's best fit. */
    val splitPicked: Boolean = false,
    /** Lifts swapped on the preview, by day and slot; the engine makes them when the program is built. */
    val liftSwaps: List<DraftLiftSwap> = emptyList(),
    /** Drawn once for new drafts. Old drafts keep their original ordering. */
    val selectionSeed: Int? = null,
) {
    /** The same draft on other days: a split that doesn't run on them gives way to one that does. */
    fun onDays(weekdays: Set<Int>): BuilderDraft {
        val days = weekdays.size.coerceIn(2, 6)
        val keeps = split.engineId != null && days in split.days
        return copy(
            split = if (keeps) split else ProgramSplit.suggested(days),
            splitPicked = splitPicked && keeps,
            constraints = constraints.copy(daysPerWeek = days, trainingWeekdays = weekdays),
        )
    }

    /** Auto Coach with a goal that has three blocks. A named method keeps its own single form. */
    val offersCoachBlocks: Boolean
        get() = mode == ProgramMode.AutoCoach && !split.method && (goal == TrainingGoal.Strength || goal == TrainingGoal.Powerbuilding)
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

    val templates: List<ProgramTemplate> = listOf(
        ProgramTemplate(
            id = "pursuit_cycle",
            name = "ULPPL Powerbuilding",
            tagline = "Upper, lower, push, pull and legs. Heavy main lifts, with accessories for size.",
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
        ),
        ProgramTemplate(
            id = "phat_5d",
            name = "Power / Hypertrophy 5-Day",
            tagline = "Two heavy days for the main lifts, then three days for size.",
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
        ),
        ProgramTemplate(
            id = "pplul_hypertrophy",
            name = "PPLUL Hypertrophy",
            tagline = "Push, pull, legs, upper and lower. Two blocks for size, one barbell lift a day.",
            mode = ProgramMode.TrainingCycle,
            split = ProgramSplit.PPLUL,
            goal = TrainingGoal.Hypertrophy,
            experience = ExperienceLevel.Intermediate,
            cyclePresetId = "hypertrophy_spec",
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
        ),
        ProgramTemplate(
            id = "arnold_6d",
            name = "Chest + Back / Shoulders + Arms / Legs",
            tagline = "Three days, twice a week.",
            mode = ProgramMode.TrainingCycle,
            split = ProgramSplit.Arnold,
            goal = TrainingGoal.Hypertrophy,
            experience = ExperienceLevel.Advanced,
            cyclePresetId = "hypertrophy_spec",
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
        ),
        ProgramTemplate(
            id = "upper_lower_strength_4d",
            name = "Upper / Lower Strength",
            tagline = "Squat, bench and deadlift first, across two upper and two lower days.",
            mode = ProgramMode.AutoCoach,
            split = ProgramSplit.UpperLower,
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
        ),
        ProgramTemplate(
            id = "glutes_lower_4d",
            name = "Glutes & Lower Dominant",
            tagline = "Glutes and hamstrings first, with two days for the upper body.",
            mode = ProgramMode.TrainingCycle,
            split = ProgramSplit.GlutesLowerDominant,
            goal = TrainingGoal.Hypertrophy,
            experience = ExperienceLevel.Intermediate,
            cyclePresetId = "hypertrophy_spec",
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
        ),
        ProgramTemplate(
            id = "express_40",
            name = "Full Body Minimalist",
            tagline = "Three full-body days, planned to fit in 40 minutes each.",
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
        ),
    )

    /**
     * The phone's record of a program: its name and the builder's choices, so
     * the engine can build it (draftOf) and the lists can name it. The engine
     * plans every day and workout, as on the web, so the record has no days.
     */
    fun record(draft: BuilderDraft, id: String = "prog_${System.currentTimeMillis()}"): TrainingProgram {
        val c = draft.constraints
        val days = c.daysPerWeek.coerceIn(2, 6)
        val weekdays = c.trainingWeekdays.filter { it in 1..7 }.sorted().let { if (it.size >= days) it.take(days) else defaultWeekdaysFor(days).sorted() }
        val phases = draft.activePhases
        val blockWeeks = ((phases.firstOrNull()?.weeks ?: c.blockWeeks) + if (c.deloadAtEndOfBlock) 1 else 0).coerceIn(4, 9)
        val modeLabel = when (draft.mode) {
            ProgramMode.TrainingCycle -> "Cycle"
            ProgramMode.AutoCoach -> "Auto Coach"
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
            constraints = c.copy(blockWeeks = blockWeeks, trainingWeekdays = weekdays.toSet()),
            dayDrafts = emptyList(),
            planDays = emptyList(),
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

    /**
     * The builder's choices behind a saved program, so the engine can build a
     * program that never reached it. Its blocks stay as they are.
     */
    fun draftOf(p: TrainingProgram): BuilderDraft = BuilderDraft(
        name = p.name, mode = p.mode, split = p.split, goal = p.goal,
        // A saved program's block length already counts its deload week.
        constraints = p.constraints.copy(blockWeeks = p.constraints.blockWeeks - if (p.constraints.deloadAtEndOfBlock) 1 else 0),
        cyclePresetId = "custom_cycle", customPhases = p.phases.ifEmpty { defaultCustomPhases }, sourceTemplateId = p.templateId,
        coachThreeBlocks = p.mode == ProgramMode.AutoCoach && p.phases.size > 1,
    )

    /** Stands in while the lifter has no program (PursuitUiState.hasProgram). */
    val noProgram = TrainingProgram(
        id = "", name = "No program", subtitle = "", mode = ProgramMode.CustomProgram, split = ProgramSplit.ULPPL,
        goal = TrainingGoal.GeneralFitness, constraints = ProgramConstraints(), dayDrafts = emptyList(), planDays = emptyList(),
    )
}

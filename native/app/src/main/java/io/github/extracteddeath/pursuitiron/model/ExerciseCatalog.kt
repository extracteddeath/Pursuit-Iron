// Pursuit Iron — model/ExerciseCatalog.kt
//
// Exercise catalog used by search, the swapper and the builder: movement pattern,
// bench angle, cable attachment and equipment per lift.
//
// STATUS: a separate list from the web app's library. Exercise ids must match the
// rewrite engine's catalog before history can be imported or shared.

package io.github.extracteddeath.pursuitiron.model

enum class MovementPattern(val label: String) {
    HorizontalPush("Horizontal push"),
    InclinePush("Incline push"),
    DeclinePush("Decline push"),
    VerticalPush("Vertical push"),
    HorizontalPull("Horizontal pull"),
    VerticalPull("Vertical pull"),
    ChestIsolation("Chest fly / adduction"),
    Squat("Squat pattern"),
    Hinge("Hip hinge"),
    Lunge("Lunge / single-leg"),
    QuadIsolation("Quad isolation"),
    HamstringIsolation("Hamstring curl"),
    GluteIsolation("Glute isolation"),
    LateralDelt("Lateral delt raise"),
    RearDelt("Rear delt / upper back"),
    BicepsCurl("Biceps curl"),
    TricepsExtension("Triceps extension"),
    CalfRaise("Calf raise"),
    Core("Core / anti-extension"),
    ForearmTrap("Forearms & traps"),
}

enum class BenchAngle(val label: String) {
    None("None"),
    Flat("Flat"),
    Incline("Incline"),
    Decline("Decline"),
    Upright("Upright"),
}

enum class CableAttachment(val label: String) {
    None("None"),
    Rope("Rope"),
    StraightBar("Straight bar"),
    EzBar("EZ bar"),
    VBar("V-bar"),
    SingleHandle("Single handle"),
    LatBar("Lat bar"),
    MagGrip("MAG grip"),
    Cuff("Ankle/wrist cuff"),
}

enum class EquipmentType(val label: String) {
    Barbell("Barbell"),
    Dumbbell("DB"),
    Cable("Cable"),
    Machine("Machine"),
    Smith("Smith"),
    Bodyweight("BW"),
    EzBar("EZ-bar"),
    TrapBar("Trap bar"),
}

data class CatalogExercise(
    val id: String,
    val name: String,
    val category: ExerciseCategory,
    val pattern: MovementPattern,
    val primaryMuscles: List<String>,
    val secondaryMuscles: List<String>,
    val equipment: EquipmentType,
    val benchAngle: BenchAngle = BenchAngle.None,
    val attachment: CableAttachment = CableAttachment.None,
    val gymMachineKeyword: String? = null,
    val defaultSets: Int = 3,
    val defaultRepsLow: Int = 8,
    val defaultRepsHigh: Int = 12,
    val defaultRirLow: Int = 1,
    val defaultRirHigh: Int = 3,
    val defaultRestSec: Int = 120,
    val coachingCue: String = "Control the eccentric, pause in the stretch, and drive smoothly.",
) {
    val usesBarbell: Boolean
        get() = equipment == EquipmentType.Barbell || equipment == EquipmentType.TrapBar

    val usesBench: Boolean
        get() = benchAngle != BenchAngle.None

    val usesCableAttachment: Boolean
        get() = attachment != CableAttachment.None

    val equipmentSummary: String
        get() = buildList {
            add(equipment.label)
            if (benchAngle != BenchAngle.None) add(benchAngle.label)
            if (attachment != CableAttachment.None) add(attachment.label)
        }.joinToString(" · ")

    val defaultPrescription: String
        get() = formatPrescription(
            sets = defaultSets,
            repsLow = defaultRepsLow,
            repsHigh = defaultRepsHigh,
            rirLow = defaultRirLow,
            rirHigh = defaultRirHigh,
        )
}

/**
 * Single source of truth for prescription formatting across every screen:
 * e.g. "5 × 10–15 @ 1–3 RIR" or "4 × 6–8 @ 2 RIR" when low == high.
 */
fun formatPrescription(
    sets: Int,
    repsLow: Int,
    repsHigh: Int,
    rirLow: Int,
    rirHigh: Int,
): String {
    val repsText = if (repsLow == repsHigh) "$repsLow" else "$repsLow–$repsHigh"
    val rirText = if (rirLow == rirHigh) "$rirLow RIR" else "$rirLow–$rirHigh RIR"
    return "$sets × $repsText @ $rirText"
}

fun formatRirRange(rirLow: Int, rirHigh: Int): String =
    if (rirLow == rirHigh) "$rirLow RIR" else "$rirLow–$rirHigh RIR"

fun formatRepsAndRir(repsLow: Int, repsHigh: Int, rirLow: Int, rirHigh: Int): String {
    val repsText = if (repsLow == repsHigh) "$repsLow" else "$repsLow–$repsHigh"
    return "$repsText @ ${formatRirRange(rirLow, rirHigh)}"
}

data class GroupedSwapResults(
    val samePattern: List<CatalogExercise>,
    val samePrimaryMuscle: List<CatalogExercise>,
    val otherAlternatives: List<CatalogExercise>,
    val contextualBenchAngles: List<BenchAngle>,
    val contextualAttachments: List<CableAttachment>,
) {
    val totalCount: Int
        get() = samePattern.size + samePrimaryMuscle.size + otherAlternatives.size
}

object ExerciseCatalog {
    val all: List<CatalogExercise> = listOf(
        // ── CHEST (12) ───────────────────────────────────────────────────────
        CatalogExercise("bench_press", "Bench Press", ExerciseCategory.Chest, MovementPattern.HorizontalPush, listOf("Chest"), listOf("Front delts", "Triceps"), EquipmentType.Barbell, BenchAngle.Flat, defaultSets = 4, defaultRepsLow = 5, defaultRepsHigh = 8, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 180, coachingCue = "Arch lightly, tuck elbows ~45°, lower to lower chest and press back."),
        CatalogExercise("incline_bb_press", "Incline Barbell Press", ExerciseCategory.Chest, MovementPattern.InclinePush, listOf("Chest"), listOf("Front delts", "Triceps"), EquipmentType.Barbell, BenchAngle.Incline, defaultSets = 3, defaultRepsLow = 6, defaultRepsHigh = 10, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 165, coachingCue = "Set bench 30°. Touch high chest and press smoothly to lockout."),
        CatalogExercise("decline_bb_press", "Decline Barbell Press", ExerciseCategory.Chest, MovementPattern.DeclinePush, listOf("Chest"), listOf("Triceps", "Front delts"), EquipmentType.Barbell, BenchAngle.Decline, defaultSets = 3, defaultRepsLow = 6, defaultRepsHigh = 10, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 150),
        CatalogExercise("flat_db_press", "Flat DB Press", ExerciseCategory.Chest, MovementPattern.HorizontalPush, listOf("Chest"), listOf("Front delts", "Triceps"), EquipmentType.Dumbbell, BenchAngle.Flat, defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 3, defaultRestSec = 120),
        CatalogExercise("incline_db_press", "Incline DB Press", ExerciseCategory.Chest, MovementPattern.InclinePush, listOf("Chest"), listOf("Front delts", "Triceps"), EquipmentType.Dumbbell, BenchAngle.Incline, defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 120, coachingCue = "Bench at 30°; sink into a deep chest stretch before pressing."),
        CatalogExercise("low_incline_smith", "Low-Incline Smith Press", ExerciseCategory.Chest, MovementPattern.InclinePush, listOf("Chest"), listOf("Front delts", "Triceps"), EquipmentType.Smith, BenchAngle.Incline, gymMachineKeyword = "smith", defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 120),
        CatalogExercise("flat_smith_press", "Flat Smith Press", ExerciseCategory.Chest, MovementPattern.HorizontalPush, listOf("Chest"), listOf("Triceps", "Front delts"), EquipmentType.Smith, BenchAngle.Flat, gymMachineKeyword = "smith", defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 135),
        CatalogExercise("converging_chest_press", "Machine Chest Press", ExerciseCategory.Chest, MovementPattern.HorizontalPush, listOf("Chest"), listOf("Front delts", "Triceps"), EquipmentType.Machine, BenchAngle.Upright, gymMachineKeyword = "chest press", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 105),
        CatalogExercise("incline_machine_press", "Incline Machine Press", ExerciseCategory.Chest, MovementPattern.InclinePush, listOf("Chest"), listOf("Front delts", "Triceps"), EquipmentType.Machine, BenchAngle.Incline, gymMachineKeyword = "incline press", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 105),
        CatalogExercise("cable_chest_fly", "Cable Chest Fly", ExerciseCategory.Chest, MovementPattern.ChestIsolation, listOf("Chest"), listOf("Front delts"), EquipmentType.Cable, BenchAngle.None, CableAttachment.SingleHandle, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 75),
        CatalogExercise("incline_db_fly", "Incline DB Fly", ExerciseCategory.Chest, MovementPattern.ChestIsolation, listOf("Chest"), listOf("Front delts"), EquipmentType.Dumbbell, BenchAngle.Incline, defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 75),
        CatalogExercise("pec_deck_fly", "Pec Deck Fly", ExerciseCategory.Chest, MovementPattern.ChestIsolation, listOf("Chest"), listOf("Front delts"), EquipmentType.Machine, BenchAngle.Upright, gymMachineKeyword = "pec deck", defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 75),
        CatalogExercise("push_up", "Weighted Push-Up", ExerciseCategory.Chest, MovementPattern.HorizontalPush, listOf("Chest"), listOf("Triceps", "Core"), EquipmentType.Bodyweight, defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 20, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 90),
        CatalogExercise("chest_dip", "Chest Dip", ExerciseCategory.Chest, MovementPattern.DeclinePush, listOf("Chest"), listOf("Triceps", "Front delts"), EquipmentType.Bodyweight, gymMachineKeyword = "dip", defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 120),

        // ── BACK (14) ────────────────────────────────────────────────────────
        CatalogExercise("chest_supported_row", "Chest-Supported Row", ExerciseCategory.Back, MovementPattern.HorizontalPull, listOf("Back"), listOf("Rear delts", "Biceps"), EquipmentType.Machine, BenchAngle.Incline, gymMachineKeyword = "row", defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 120, coachingCue = "Drive elbows back to hips and pause 1 second at peak squeeze."),
        CatalogExercise("barbell_row", "Barbell Row", ExerciseCategory.Back, MovementPattern.HorizontalPull, listOf("Back"), listOf("Rear delts", "Biceps", "Low back"), EquipmentType.Barbell, defaultSets = 4, defaultRepsLow = 6, defaultRepsHigh = 10, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 150),
        CatalogExercise("pendlay_row", "Pendlay Row", ExerciseCategory.Back, MovementPattern.HorizontalPull, listOf("Back"), listOf("Rear delts", "Low back"), EquipmentType.Barbell, defaultSets = 4, defaultRepsLow = 5, defaultRepsHigh = 8, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 150),
        CatalogExercise("db_row", "Single-Arm DB Row", ExerciseCategory.Back, MovementPattern.HorizontalPull, listOf("Back"), listOf("Biceps", "Rear delts"), EquipmentType.Dumbbell, BenchAngle.Flat, defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 90),
        CatalogExercise("incline_db_row", "Incline DB Seal Row", ExerciseCategory.Back, MovementPattern.HorizontalPull, listOf("Back"), listOf("Rear delts", "Biceps"), EquipmentType.Dumbbell, BenchAngle.Incline, defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 105),
        CatalogExercise("seated_cable_row_v", "Seated Cable Row (V-Bar)", ExerciseCategory.Back, MovementPattern.HorizontalPull, listOf("Back"), listOf("Biceps", "Rear delts"), EquipmentType.Cable, BenchAngle.None, CableAttachment.VBar, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 105),
        CatalogExercise("seated_cable_row_mag", "Seated Cable Row (MAG)", ExerciseCategory.Back, MovementPattern.HorizontalPull, listOf("Back"), listOf("Biceps", "Rear delts"), EquipmentType.Cable, BenchAngle.None, CableAttachment.MagGrip, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 105),
        CatalogExercise("seated_cable_row_wide", "Wide-Grip Cable Row", ExerciseCategory.Back, MovementPattern.HorizontalPull, listOf("Back"), listOf("Rear delts", "Traps"), EquipmentType.Cable, BenchAngle.None, CableAttachment.StraightBar, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 105),
        CatalogExercise("t_bar_row", "T-Bar Row", ExerciseCategory.Back, MovementPattern.HorizontalPull, listOf("Back"), listOf("Rear delts", "Biceps"), EquipmentType.Machine, gymMachineKeyword = "t-bar", defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 135),
        CatalogExercise("lat_pulldown", "Lat Pulldown", ExerciseCategory.Back, MovementPattern.VerticalPull, listOf("Back"), listOf("Biceps"), EquipmentType.Cable, BenchAngle.None, CableAttachment.LatBar, gymMachineKeyword = "pulldown", defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 120),
        CatalogExercise("lat_pulldown_mag", "Neutral MAG Pulldown", ExerciseCategory.Back, MovementPattern.VerticalPull, listOf("Back"), listOf("Biceps"), EquipmentType.Cable, BenchAngle.None, CableAttachment.MagGrip, gymMachineKeyword = "pulldown", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 12, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 105),
        CatalogExercise("single_arm_pulldown", "Single-Arm Cable Pulldown", ExerciseCategory.Back, MovementPattern.VerticalPull, listOf("Back"), listOf("Biceps"), EquipmentType.Cable, BenchAngle.None, CableAttachment.SingleHandle, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 90),
        CatalogExercise("pull_up", "Pull-Up", ExerciseCategory.Back, MovementPattern.VerticalPull, listOf("Back"), listOf("Biceps", "Core"), EquipmentType.Bodyweight, gymMachineKeyword = "pull-up", defaultSets = 3, defaultRepsLow = 6, defaultRepsHigh = 10, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 135),
        CatalogExercise("straight_arm_pulldown", "Straight-Arm Pulldown", ExerciseCategory.Back, MovementPattern.VerticalPull, listOf("Back"), listOf("Rear delts", "Core"), EquipmentType.Cable, BenchAngle.None, CableAttachment.Rope, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 75),

        // ── SHOULDERS (12) ───────────────────────────────────────────────────
        CatalogExercise("overhead_press", "Overhead Press", ExerciseCategory.Shoulders, MovementPattern.VerticalPush, listOf("Front delts"), listOf("Side delts", "Triceps", "Core"), EquipmentType.Barbell, defaultSets = 4, defaultRepsLow = 5, defaultRepsHigh = 8, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 180),
        CatalogExercise("seated_db_ohp", "Seated DB Shoulder Press", ExerciseCategory.Shoulders, MovementPattern.VerticalPush, listOf("Front delts"), listOf("Side delts", "Triceps"), EquipmentType.Dumbbell, BenchAngle.Upright, defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 120),
        CatalogExercise("smith_shoulder_press", "Smith Shoulder Press", ExerciseCategory.Shoulders, MovementPattern.VerticalPush, listOf("Front delts"), listOf("Side delts", "Triceps"), EquipmentType.Smith, BenchAngle.Upright, gymMachineKeyword = "smith", defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 120),
        CatalogExercise("machine_shoulder_press", "Machine Shoulder Press", ExerciseCategory.Shoulders, MovementPattern.VerticalPush, listOf("Front delts"), listOf("Side delts", "Triceps"), EquipmentType.Machine, BenchAngle.Upright, gymMachineKeyword = "shoulder press", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 105),
        CatalogExercise("arnold_press", "Arnold Press", ExerciseCategory.Shoulders, MovementPattern.VerticalPush, listOf("Front delts"), listOf("Side delts", "Triceps"), EquipmentType.Dumbbell, BenchAngle.Upright, defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 105),
        CatalogExercise("cable_lateral_raise", "Cable Lateral Raise", ExerciseCategory.Shoulders, MovementPattern.LateralDelt, listOf("Side delts"), listOf("Traps"), EquipmentType.Cable, BenchAngle.None, CableAttachment.Cuff, gymMachineKeyword = "cable", defaultSets = 4, defaultRepsLow = 12, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("db_lateral_raise", "DB Lateral Raise", ExerciseCategory.Shoulders, MovementPattern.LateralDelt, listOf("Side delts"), listOf("Traps"), EquipmentType.Dumbbell, defaultSets = 4, defaultRepsLow = 12, defaultRepsHigh = 18, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("machine_lateral_raise", "Machine Lateral Raise", ExerciseCategory.Shoulders, MovementPattern.LateralDelt, listOf("Side delts"), listOf("Traps"), EquipmentType.Machine, BenchAngle.Upright, gymMachineKeyword = "lateral raise", defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 20, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("leaning_cable_lateral", "Leaning Cable Lateral Raise", ExerciseCategory.Shoulders, MovementPattern.LateralDelt, listOf("Side delts"), listOf("Traps"), EquipmentType.Cable, BenchAngle.None, CableAttachment.SingleHandle, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 16, defaultRirLow = 0, defaultRirHigh = 1, defaultRestSec = 60),
        CatalogExercise("face_pull", "Cable Face Pull", ExerciseCategory.Shoulders, MovementPattern.RearDelt, listOf("Rear delts"), listOf("Traps", "Back"), EquipmentType.Cable, BenchAngle.None, CableAttachment.Rope, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 18, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("reverse_pec_deck", "Reverse Pec Deck", ExerciseCategory.Shoulders, MovementPattern.RearDelt, listOf("Rear delts"), listOf("Back"), EquipmentType.Machine, BenchAngle.Upright, gymMachineKeyword = "pec deck", defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 20, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("rear_delt_db_fly", "Incline Rear Delt Fly", ExerciseCategory.Shoulders, MovementPattern.RearDelt, listOf("Rear delts"), listOf("Back"), EquipmentType.Dumbbell, BenchAngle.Incline, defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 18, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 60),

        // ── LEGS: QUADS (12) ─────────────────────────────────────────────────
        CatalogExercise("back_squat", "Back Squat", ExerciseCategory.Legs, MovementPattern.Squat, listOf("Quads", "Glutes"), listOf("Hamstrings", "Low back", "Core"), EquipmentType.Barbell, defaultSets = 4, defaultRepsLow = 6, defaultRepsHigh = 8, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 180, coachingCue = "Brace hard, sit between the hips, hit parallel and drive knees out."),
        CatalogExercise("front_squat", "Front Squat", ExerciseCategory.Legs, MovementPattern.Squat, listOf("Quads"), listOf("Glutes", "Core", "Upper back"), EquipmentType.Barbell, defaultSets = 3, defaultRepsLow = 5, defaultRepsHigh = 8, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 180),
        CatalogExercise("hack_squat", "Hack Squat", ExerciseCategory.Legs, MovementPattern.Squat, listOf("Quads"), listOf("Glutes"), EquipmentType.Machine, gymMachineKeyword = "hack squat", defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 150),
        CatalogExercise("leg_press", "Leg Press", ExerciseCategory.Legs, MovementPattern.Squat, listOf("Quads", "Glutes"), listOf("Hamstrings"), EquipmentType.Machine, gymMachineKeyword = "leg press", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 135),
        CatalogExercise("pendulum_squat", "Pendulum Squat", ExerciseCategory.Legs, MovementPattern.Squat, listOf("Quads"), listOf("Glutes"), EquipmentType.Machine, gymMachineKeyword = "pendulum", defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 150),
        CatalogExercise("smith_squat", "Smith Machine Squat", ExerciseCategory.Legs, MovementPattern.Squat, listOf("Quads"), listOf("Glutes"), EquipmentType.Smith, gymMachineKeyword = "smith", defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 135),
        CatalogExercise("goblet_squat", "Goblet Squat", ExerciseCategory.Legs, MovementPattern.Squat, listOf("Quads"), listOf("Glutes", "Core"), EquipmentType.Dumbbell, defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 3, defaultRestSec = 90),
        CatalogExercise("bulgarian_split_squat", "Bulgarian Split Squat", ExerciseCategory.Legs, MovementPattern.Lunge, listOf("Quads", "Glutes"), listOf("Hamstrings"), EquipmentType.Dumbbell, BenchAngle.Flat, defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 105),
        CatalogExercise("walking_lunge", "DB Walking Lunge", ExerciseCategory.Legs, MovementPattern.Lunge, listOf("Quads", "Glutes"), listOf("Hamstrings"), EquipmentType.Dumbbell, defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 14, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 90),
        CatalogExercise("reverse_lunge", "Smith Reverse Lunge", ExerciseCategory.Legs, MovementPattern.Lunge, listOf("Quads", "Glutes"), listOf("Hamstrings"), EquipmentType.Smith, gymMachineKeyword = "smith", defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 105),
        CatalogExercise("leg_extension", "Leg Extension", ExerciseCategory.Legs, MovementPattern.QuadIsolation, listOf("Quads"), emptyList(), EquipmentType.Machine, gymMachineKeyword = "leg extension", defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 75),
        CatalogExercise("sissy_squat", "Sissy Squat", ExerciseCategory.Legs, MovementPattern.QuadIsolation, listOf("Quads"), listOf("Core"), EquipmentType.Bodyweight, defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 75),

        // ── LEGS: HAMS & GLUTES (12) ─────────────────────────────────────────
        CatalogExercise("deadlift", "Conventional Deadlift", ExerciseCategory.Legs, MovementPattern.Hinge, listOf("Hamstrings", "Glutes", "Low back"), listOf("Back", "Traps", "Forearms"), EquipmentType.Barbell, defaultSets = 3, defaultRepsLow = 3, defaultRepsHigh = 6, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 210),
        CatalogExercise("trap_bar_deadlift", "Trap Bar Deadlift", ExerciseCategory.Legs, MovementPattern.Hinge, listOf("Glutes", "Quads", "Hamstrings"), listOf("Back", "Traps", "Forearms"), EquipmentType.TrapBar, defaultSets = 3, defaultRepsLow = 5, defaultRepsHigh = 8, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 180),
        CatalogExercise("rdl", "Romanian Deadlift", ExerciseCategory.Legs, MovementPattern.Hinge, listOf("Hamstrings", "Glutes"), listOf("Low back", "Forearms"), EquipmentType.Barbell, defaultSets = 3, defaultRepsLow = 6, defaultRepsHigh = 10, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 150, coachingCue = "Push hips straight back with soft knees; stop at mid-shin hamstring stretch."),
        CatalogExercise("db_rdl", "Dumbbell RDL", ExerciseCategory.Legs, MovementPattern.Hinge, listOf("Hamstrings", "Glutes"), listOf("Low back"), EquipmentType.Dumbbell, defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 120),
        CatalogExercise("good_morning", "Barbell Good Morning", ExerciseCategory.Legs, MovementPattern.Hinge, listOf("Hamstrings", "Low back"), listOf("Glutes"), EquipmentType.Barbell, defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 2, defaultRirHigh = 3, defaultRestSec = 120),
        CatalogExercise("back_extension_45", "45° Back Extension", ExerciseCategory.Legs, MovementPattern.Hinge, listOf("Glutes", "Hamstrings"), listOf("Low back"), EquipmentType.Machine, gymMachineKeyword = "back extension", defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 75),
        CatalogExercise("seated_leg_curl", "Seated Leg Curl", ExerciseCategory.Legs, MovementPattern.HamstringIsolation, listOf("Hamstrings"), emptyList(), EquipmentType.Machine, gymMachineKeyword = "leg curl", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 75),
        CatalogExercise("lying_leg_curl", "Lying Leg Curl", ExerciseCategory.Legs, MovementPattern.HamstringIsolation, listOf("Hamstrings"), emptyList(), EquipmentType.Machine, gymMachineKeyword = "leg curl", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 75),
        CatalogExercise("hip_thrust", "Barbell Hip Thrust", ExerciseCategory.Legs, MovementPattern.GluteIsolation, listOf("Glutes"), listOf("Hamstrings"), EquipmentType.Barbell, BenchAngle.Flat, defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 120),
        CatalogExercise("machine_hip_thrust", "Hip Thrust Machine", ExerciseCategory.Legs, MovementPattern.GluteIsolation, listOf("Glutes"), listOf("Hamstrings"), EquipmentType.Machine, gymMachineKeyword = "hip thrust", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 105),
        CatalogExercise("cable_kickback", "Cable Glute Kickback", ExerciseCategory.Legs, MovementPattern.GluteIsolation, listOf("Glutes"), listOf("Hamstrings"), EquipmentType.Cable, BenchAngle.None, CableAttachment.Cuff, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("hip_abduction", "Seated Hip Abduction", ExerciseCategory.Legs, MovementPattern.GluteIsolation, listOf("Glutes"), emptyList(), EquipmentType.Machine, gymMachineKeyword = "abduction", defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 20, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),

        // ── ARMS: BICEPS (10) ────────────────────────────────────────────────
        CatalogExercise("barbell_curl", "Barbell Curl", ExerciseCategory.Arms, MovementPattern.BicepsCurl, listOf("Biceps"), listOf("Forearms"), EquipmentType.Barbell, defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 75),
        CatalogExercise("ez_bar_curl", "EZ-Bar Curl", ExerciseCategory.Arms, MovementPattern.BicepsCurl, listOf("Biceps"), listOf("Forearms"), EquipmentType.EzBar, defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 75),
        CatalogExercise("incline_db_curl", "Incline DB Curl", ExerciseCategory.Arms, MovementPattern.BicepsCurl, listOf("Biceps"), listOf("Forearms"), EquipmentType.Dumbbell, BenchAngle.Incline, defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 75),
        CatalogExercise("db_hammer_curl", "DB Hammer Curl", ExerciseCategory.Arms, MovementPattern.BicepsCurl, listOf("Biceps", "Forearms"), emptyList(), EquipmentType.Dumbbell, defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 75),
        CatalogExercise("preacher_curl_ez", "EZ-Bar Preacher Curl", ExerciseCategory.Arms, MovementPattern.BicepsCurl, listOf("Biceps"), listOf("Forearms"), EquipmentType.EzBar, BenchAngle.Incline, gymMachineKeyword = "preacher", defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 75),
        CatalogExercise("machine_preacher_curl", "Machine Preacher Curl", ExerciseCategory.Arms, MovementPattern.BicepsCurl, listOf("Biceps"), emptyList(), EquipmentType.Machine, gymMachineKeyword = "preacher", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("cable_curl_bar", "Cable Curl (Straight Bar)", ExerciseCategory.Arms, MovementPattern.BicepsCurl, listOf("Biceps"), listOf("Forearms"), EquipmentType.Cable, BenchAngle.None, CableAttachment.StraightBar, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("cable_curl_ez", "Cable Curl (EZ Bar)", ExerciseCategory.Arms, MovementPattern.BicepsCurl, listOf("Biceps"), listOf("Forearms"), EquipmentType.Cable, BenchAngle.None, CableAttachment.EzBar, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("cable_hammer_rope", "Rope Hammer Curl", ExerciseCategory.Arms, MovementPattern.BicepsCurl, listOf("Biceps", "Forearms"), emptyList(), EquipmentType.Cable, BenchAngle.None, CableAttachment.Rope, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("bayesian_cable_curl", "Bayesian Cable Curl", ExerciseCategory.Arms, MovementPattern.BicepsCurl, listOf("Biceps"), emptyList(), EquipmentType.Cable, BenchAngle.None, CableAttachment.SingleHandle, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),

        // ── ARMS: TRICEPS (10) ───────────────────────────────────────────────
        CatalogExercise("triceps_pushdown_rope", "Triceps Pushdown (Rope)", ExerciseCategory.Arms, MovementPattern.TricepsExtension, listOf("Triceps"), emptyList(), EquipmentType.Cable, BenchAngle.None, CableAttachment.Rope, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("triceps_pushdown_bar", "Triceps Pushdown (Bar)", ExerciseCategory.Arms, MovementPattern.TricepsExtension, listOf("Triceps"), emptyList(), EquipmentType.Cable, BenchAngle.None, CableAttachment.StraightBar, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("triceps_pushdown_v", "Triceps Pushdown (V-Bar)", ExerciseCategory.Arms, MovementPattern.TricepsExtension, listOf("Triceps"), emptyList(), EquipmentType.Cable, BenchAngle.None, CableAttachment.VBar, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("overhead_rope_ext", "Overhead Cable Triceps Ext", ExerciseCategory.Arms, MovementPattern.TricepsExtension, listOf("Triceps"), emptyList(), EquipmentType.Cable, BenchAngle.None, CableAttachment.Rope, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 75),
        CatalogExercise("skullcrusher_ez", "EZ-Bar Skullcrusher", ExerciseCategory.Arms, MovementPattern.TricepsExtension, listOf("Triceps"), emptyList(), EquipmentType.EzBar, BenchAngle.Flat, defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 90),
        CatalogExercise("incline_skullcrusher", "Incline EZ Skullcrusher", ExerciseCategory.Arms, MovementPattern.TricepsExtension, listOf("Triceps"), emptyList(), EquipmentType.EzBar, BenchAngle.Incline, defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 90),
        CatalogExercise("single_arm_katana", "Single-Arm Cable Overhead Ext", ExerciseCategory.Arms, MovementPattern.TricepsExtension, listOf("Triceps"), emptyList(), EquipmentType.Cable, BenchAngle.None, CableAttachment.SingleHandle, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("close_grip_bench", "Close-Grip Bench Press", ExerciseCategory.Arms, MovementPattern.HorizontalPush, listOf("Triceps", "Chest"), listOf("Front delts"), EquipmentType.Barbell, BenchAngle.Flat, defaultSets = 3, defaultRepsLow = 6, defaultRepsHigh = 10, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 135),
        CatalogExercise("jm_press_smith", "Smith JM Press", ExerciseCategory.Arms, MovementPattern.TricepsExtension, listOf("Triceps"), listOf("Chest", "Front delts"), EquipmentType.Smith, BenchAngle.Flat, gymMachineKeyword = "smith", defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 12, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 105),
        CatalogExercise("triceps_dip_bw", "Parallel Bar Dip", ExerciseCategory.Arms, MovementPattern.TricepsExtension, listOf("Triceps"), listOf("Chest", "Front delts"), EquipmentType.Bodyweight, gymMachineKeyword = "dip", defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 105),

        // ── CALVES (6) ───────────────────────────────────────────────────────
        CatalogExercise("standing_calf_raise", "Standing Calf Raise", ExerciseCategory.Legs, MovementPattern.CalfRaise, listOf("Calves"), emptyList(), EquipmentType.Machine, gymMachineKeyword = "calf", defaultSets = 4, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("seated_calf_raise", "Seated Calf Raise", ExerciseCategory.Legs, MovementPattern.CalfRaise, listOf("Calves"), emptyList(), EquipmentType.Machine, gymMachineKeyword = "calf", defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 20, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("leg_press_calf_raise", "Leg Press Calf Raise", ExerciseCategory.Legs, MovementPattern.CalfRaise, listOf("Calves"), emptyList(), EquipmentType.Machine, gymMachineKeyword = "leg press", defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 20, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("smith_calf_raise", "Smith Machine Calf Raise", ExerciseCategory.Legs, MovementPattern.CalfRaise, listOf("Calves"), emptyList(), EquipmentType.Smith, gymMachineKeyword = "smith", defaultSets = 4, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("single_leg_db_calf", "Single-Leg DB Calf Raise", ExerciseCategory.Legs, MovementPattern.CalfRaise, listOf("Calves"), emptyList(), EquipmentType.Dumbbell, defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 18, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 45),
        CatalogExercise("tibialis_raise", "Tibialis Raise", ExerciseCategory.Legs, MovementPattern.CalfRaise, listOf("Calves"), emptyList(), EquipmentType.Bodyweight, defaultSets = 3, defaultRepsLow = 15, defaultRepsHigh = 25, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 45),

        // ── CORE (8) ─────────────────────────────────────────────────────────
        CatalogExercise("cable_crunch", "Kneeling Cable Crunch", ExerciseCategory.Core, MovementPattern.Core, listOf("Core"), emptyList(), EquipmentType.Cable, BenchAngle.None, CableAttachment.Rope, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("hanging_leg_raise", "Hanging Leg Raise", ExerciseCategory.Core, MovementPattern.Core, listOf("Core"), emptyList(), EquipmentType.Bodyweight, gymMachineKeyword = "pull-up", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("ab_wheel", "Ab Wheel Rollout", ExerciseCategory.Core, MovementPattern.Core, listOf("Core"), listOf("Back"), EquipmentType.Bodyweight, defaultSets = 3, defaultRepsLow = 8, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 75),
        CatalogExercise("decline_crunch", "Decline Weighted Crunch", ExerciseCategory.Core, MovementPattern.Core, listOf("Core"), emptyList(), EquipmentType.Bodyweight, BenchAngle.Decline, defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 20, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("pallof_press", "Cable Pallof Press", ExerciseCategory.Core, MovementPattern.Core, listOf("Core"), emptyList(), EquipmentType.Cable, BenchAngle.None, CableAttachment.SingleHandle, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("machine_ab_crunch", "Ab Crunch Machine", ExerciseCategory.Core, MovementPattern.Core, listOf("Core"), emptyList(), EquipmentType.Machine, gymMachineKeyword = "ab", defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 20, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("plank_weighted", "Weighted Plank", ExerciseCategory.Core, MovementPattern.Core, listOf("Core"), listOf("Shoulders"), EquipmentType.Bodyweight, defaultSets = 3, defaultRepsLow = 30, defaultRepsHigh = 60, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 60),
        CatalogExercise("dead_bug", "Weighted Dead Bug", ExerciseCategory.Core, MovementPattern.Core, listOf("Core"), emptyList(), EquipmentType.Dumbbell, defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 14, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 45),

        // ── FOREARMS & TRAPS (6) ─────────────────────────────────────────────
        CatalogExercise("reverse_wrist_curl", "Reverse Wrist Curl", ExerciseCategory.Arms, MovementPattern.ForearmTrap, listOf("Forearms"), emptyList(), EquipmentType.Barbell, defaultSets = 3, defaultRepsLow = 15, defaultRepsHigh = 20, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 45),
        CatalogExercise("db_wrist_curl", "Seated DB Wrist Curl", ExerciseCategory.Arms, MovementPattern.ForearmTrap, listOf("Forearms"), emptyList(), EquipmentType.Dumbbell, BenchAngle.Flat, defaultSets = 3, defaultRepsLow = 15, defaultRepsHigh = 25, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 45),
        CatalogExercise("cable_wrist_curl", "Cable Wrist Curl", ExerciseCategory.Arms, MovementPattern.ForearmTrap, listOf("Forearms"), emptyList(), EquipmentType.Cable, BenchAngle.None, CableAttachment.StraightBar, gymMachineKeyword = "cable", defaultSets = 3, defaultRepsLow = 15, defaultRepsHigh = 25, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 45),
        CatalogExercise("farmer_carry", "DB Farmer Carry", ExerciseCategory.Back, MovementPattern.ForearmTrap, listOf("Forearms", "Traps"), listOf("Core"), EquipmentType.Dumbbell, defaultSets = 3, defaultRepsLow = 30, defaultRepsHigh = 45, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 90),
        CatalogExercise("barbell_shrug", "Barbell Shrug", ExerciseCategory.Back, MovementPattern.ForearmTrap, listOf("Traps"), listOf("Forearms"), EquipmentType.Barbell, defaultSets = 3, defaultRepsLow = 10, defaultRepsHigh = 15, defaultRirLow = 1, defaultRirHigh = 2, defaultRestSec = 75),
        CatalogExercise("db_shrug", "Dumbbell Shrug", ExerciseCategory.Back, MovementPattern.ForearmTrap, listOf("Traps"), listOf("Forearms"), EquipmentType.Dumbbell, defaultSets = 3, defaultRepsLow = 12, defaultRepsHigh = 18, defaultRirLow = 0, defaultRirHigh = 2, defaultRestSec = 60),
    )

    private fun plainName(name: String) = " " + name.lowercase().replace(Regex("[^a-z0-9° ]+"), " ").replace(Regex(" +"), " ").trim() + " "
    private fun spelledOut(name: String) = plainName(name).replace(" db ", " dumbbell ").trim()

    // The same lift under the engine's name for it.
    private val engineNames = mapOf(
        "Deadlift" to "Conventional Deadlift", "Hip Thrust" to "Barbell Hip Thrust", "Good Morning" to "Barbell Good Morning",
        "Face Pull" to "Cable Face Pull", "Hammer Curl" to "DB Hammer Curl", "Pec Deck" to "Pec Deck Fly",
        "Overhead Cable Triceps Extension" to "Overhead Cable Triceps Ext",
    )
    private val byFullName: Map<String, CatalogExercise> by lazy {
        val equipment = mapOf(EquipmentType.Dumbbell to "dumbbell", EquipmentType.EzBar to "ez bar")
        val names = all.associateBy { spelledOut(it.name) }
        // "Bench Press" is the library's barbell bench, which the engine names in full.
        all.associateBy { spelledOut("${equipment[it.equipment] ?: it.equipment.label} ${it.name}") } + names +
            engineNames.mapNotNull { (engine, own) -> names[spelledOut(own)]?.let { spelledOut(engine) to it } }
    }

    /**
     * The library's entry for exactly this lift. Unlike [findByIdOrName] a partial
     * match doesn't count: a dumbbell bench press is not the bench press, and its
     * records must not mix with it.
     */
    fun sameLift(name: String): CatalogExercise? = byFullName[spelledOut(name)]

    fun findByIdOrName(id: String?, name: String? = null): CatalogExercise? {
        if (!id.isNullOrBlank()) {
            all.find { it.id.equals(id, ignoreCase = true) }?.let { return it }
        }
        if (!name.isNullOrBlank()) {
            val lower = name.trim().lowercase()
            all.find { it.name.lowercase() == lower }?.let { return it }
            all.find { lower.contains(it.name.lowercase()) || it.name.lowercase().contains(lower) }?.let { return it }
        }
        return null
    }

    fun isAvailableInGym(exercise: CatalogExercise, gym: GymProfile): Boolean {
        if (exercise.equipment == EquipmentType.Bodyweight) return true
        fun has(item: String) = gym.machines.find { it.id == item }?.enabled ?: true
        when (exercise.equipment) {
            EquipmentType.Dumbbell -> return gym.dumbbells.maxLbs > 0 && has("dumbbell")
            EquipmentType.Barbell -> return has("barbell")
            EquipmentType.TrapBar -> return has("trapbar")
            EquipmentType.EzBar -> return has("ezbar")
            else -> Unit
        }
        val keyword = exercise.gymMachineKeyword?.lowercase() ?: return true
        // Whole words, so "ab" isn't found in "cable". A machine the list doesn't
        // cover is assumed only in a commercial gym.
        fun words(text: String) = text.lowercase().split(Regex("[^a-z]+")).filter { it.isNotEmpty() }.toSet()
        val listed = gym.machines.filter { words(it.name).containsAll(words(keyword)) }
        return if (listed.isEmpty()) gym.gymType == GymType.Commercial else listed.any { it.enabled }
    }

    fun availableCountInGym(gym: GymProfile): Int = all.count { isAvailableInGym(it, gym) }

    /** The lift with its usual sets and reps. Weights stay 0 until the lifter or their history fills them. */
    fun toWorkoutExercise(catalog: CatalogExercise): WorkoutExercise {
        val targetRange = formatRepsAndRir(
            catalog.defaultRepsLow,
            catalog.defaultRepsHigh,
            catalog.defaultRirLow,
            catalog.defaultRirHigh,
        )
        val sets = (1..catalog.defaultSets).map { idx ->
            ExerciseSet(
                id = "${catalog.id}_s$idx",
                number = idx,
                targetLabel = targetRange,
                weightLbs = 0,
                reps = catalog.defaultRepsLow,
                rir = catalog.defaultRirLow,
                targetRir = catalog.defaultRirLow,
                targetRirLow = catalog.defaultRirLow,
                targetRirHigh = catalog.defaultRirHigh,
                lastWeightLbs = 0,
                lastReps = 0,
            )
        }
        val initials = catalog.name.split(" ", "-", "/")
            .filter { it.isNotBlank() }
            .take(2)
            .joinToString("") { it.first().uppercase() }
            .ifBlank { "EX" }
        return WorkoutExercise(
            id = catalog.id,
            initials = initials,
            name = catalog.name,
            subtitle = "${catalog.pattern.label} · ${catalog.equipmentSummary}",
            equipment = catalog.equipmentSummary,
            progressionMethod = if (catalog.usesBarbell) "Dynamic double progression" else "Double progression",
            coachingCue = catalog.coachingCue,
            setSummary = catalog.defaultPrescription,
            usesBarbell = catalog.usesBarbell,
            barWeightLbs = when (catalog.equipment) {
                EquipmentType.Smith -> 25
                EquipmentType.EzBar -> 25
                EquipmentType.TrapBar -> 45
                else -> 45
            },
            primaryMuscles = catalog.primaryMuscles,
            secondaryMuscles = catalog.secondaryMuscles,
            techniqueCues = listOf(
                catalog.coachingCue,
                "Keep tension through the full range of motion.",
                "Stop within ${formatRirRange(catalog.defaultRirLow, catalog.defaultRirHigh)} on working sets.",
            ),
            sets = sets,
            category = catalog.category,
            isFavorite = false,
            isToday = false,
            catalogId = catalog.id,
            pattern = catalog.pattern,
            benchAngle = catalog.benchAngle,
            attachment = catalog.attachment,
            equipmentType = catalog.equipment,
            defaultRestSeconds = catalog.defaultRestSec,
        )
    }
}

object ContextualSwapEngine {
    fun rankSwapOptions(
        source: CatalogExercise?,
        query: String,
        activeGym: GymProfile,
        onlyInGym: Boolean,
        selectedBenchAngles: Set<BenchAngle>,
        selectedAttachments: Set<CableAttachment>,
        selectedEquipment: Set<EquipmentType>,
        bannedIds: Set<String> = emptySet(),
    ): GroupedSwapResults {
        val normalizedBans = bannedIds.map { it.lowercase() }.toSet()
        val candidates = ExerciseCatalog.all.filter { ex ->
            (source == null || ex.id != source.id) &&
                ex.id.lowercase() !in normalizedBans &&
                ex.name.lowercase() !in normalizedBans
        }

        val sourcePrimary = source?.primaryMuscles?.map { it.lowercase() }?.toSet().orEmpty()
        val samePatternPool = if (source != null) {
            candidates.filter { it.pattern == source.pattern }
        } else {
            emptyList()
        }
        val primaryMusclePool = if (source != null) {
            candidates.filter { ex ->
                ex.pattern != source.pattern && ex.primaryMuscles.any { it.lowercase() in sourcePrimary }
            }
        } else {
            emptyList()
        }

        // Contextual filters appear dynamically when source OR close alternatives use them
        val contextPool = if (source != null) {
            (listOf(source) + samePatternPool + primaryMusclePool)
        } else {
            candidates
        }
        val contextualAngles = contextPool.map { it.benchAngle }.filter { it != BenchAngle.None }.distinct()
            .sortedBy { it.ordinal }
        val contextualAttachments = contextPool.map { it.attachment }.filter { it != CableAttachment.None }.distinct()
            .sortedBy { it.ordinal }

        val q = query.trim().lowercase()
        val filtered = candidates.filter { ex ->
            val matchesQuery = q.isEmpty() ||
                ex.name.lowercase().contains(q) ||
                ex.pattern.label.lowercase().contains(q) ||
                ex.equipment.label.lowercase().contains(q) ||
                ex.benchAngle.label.lowercase().contains(q) ||
                ex.attachment.label.lowercase().contains(q) ||
                ex.primaryMuscles.any { it.lowercase().contains(q) } ||
                ex.secondaryMuscles.any { it.lowercase().contains(q) }
            val matchesGym = !onlyInGym || ExerciseCatalog.isAvailableInGym(ex, activeGym)
            val matchesAngle = selectedBenchAngles.isEmpty() || ex.benchAngle in selectedBenchAngles
            val matchesAttachment = selectedAttachments.isEmpty() || ex.attachment in selectedAttachments
            val matchesEquip = selectedEquipment.isEmpty() || ex.equipment in selectedEquipment
            matchesQuery && matchesGym && matchesAngle && matchesAttachment && matchesEquip
        }

        val score: (CatalogExercise) -> Int = { ex ->
            var s = 0
            if (ExerciseCatalog.isAvailableInGym(ex, activeGym)) s += 10
            if (source != null) {
                if (ex.pattern == source.pattern) s += 30
                val overlap = ex.primaryMuscles.count { it.lowercase() in sourcePrimary }
                s += overlap * 8
                if (ex.benchAngle == source.benchAngle && source.benchAngle != BenchAngle.None) s += 4
                if (ex.attachment == source.attachment && source.attachment != CableAttachment.None) s += 4
            }
            s
        }

        val samePattern = if (source != null) {
            filtered.filter { it.pattern == source.pattern }.sortedByDescending(score)
        } else {
            emptyList()
        }
        val samePrimary = if (source != null) {
            filtered.filter { ex ->
                ex.pattern != source.pattern && ex.primaryMuscles.any { it.lowercase() in sourcePrimary }
            }.sortedByDescending(score)
        } else {
            emptyList()
        }
        val others = if (source != null) {
            filtered.filter { ex ->
                ex.pattern != source.pattern && ex.primaryMuscles.none { it.lowercase() in sourcePrimary }
            }.sortedByDescending(score)
        } else {
            filtered.sortedBy { it.name }
        }

        return GroupedSwapResults(
            samePattern = samePattern,
            samePrimaryMuscle = samePrimary,
            otherAlternatives = others,
            contextualBenchAngles = contextualAngles,
            contextualAttachments = contextualAttachments,
        )
    }

    fun findBestReplacement(
        source: CatalogExercise?,
        activeGym: GymProfile,
        bannedIds: Set<String>,
    ): CatalogExercise? {
        val grouped = rankSwapOptions(
            source = source,
            query = "",
            activeGym = activeGym,
            onlyInGym = true,
            selectedBenchAngles = emptySet(),
            selectedAttachments = emptySet(),
            selectedEquipment = emptySet(),
            bannedIds = bannedIds,
        )
        return grouped.samePattern.firstOrNull()
            ?: grouped.samePrimaryMuscle.firstOrNull()
            ?: run {
                val fallback = rankSwapOptions(
                    source = source,
                    query = "",
                    activeGym = activeGym,
                    onlyInGym = false,
                    selectedBenchAngles = emptySet(),
                    selectedAttachments = emptySet(),
                    selectedEquipment = emptySet(),
                    bannedIds = bannedIds,
                )
                fallback.samePattern.firstOrNull()
                    ?: fallback.samePrimaryMuscle.firstOrNull()
                    ?: fallback.otherAlternatives.firstOrNull()
            }
    }
}

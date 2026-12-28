// Pursuit Iron — model/LegacyLifts.kt
//
// The app's first library had 104 lifts under its own ids and names. This maps
// each to the engine's lift, so older saves and the names in the phone's own
// outlines keep pointing at the right one, and keeps the technique cues written
// for them. Lifts the engine doesn't tell apart (two grips, say) share an entry.

package io.github.extracteddeath.pursuitiron.model

internal object LegacyLifts {
    private class Lift(val id: String, val name: String, val engineId: String)

    private val lifts = listOf(
        Lift("bench_press", "Bench Press", "barbell_bench"),
        Lift("incline_bb_press", "Incline Barbell Press", "inc-bb-bench"),
        Lift("decline_bb_press", "Decline Barbell Press", "decline-bench"),
        Lift("flat_db_press", "Flat DB Press", "db-bench"),
        Lift("incline_db_press", "Incline DB Press", "incline_db_press"),
        Lift("low_incline_smith", "Low-Incline Smith Press", "smith-incline"),
        Lift("flat_smith_press", "Flat Smith Press", "smith-bench"),
        Lift("converging_chest_press", "Machine Chest Press", "machine_press"),
        Lift("incline_machine_press", "Incline Machine Press", "incline-machine-press"),
        Lift("cable_chest_fly", "Cable Chest Fly", "cable_fly"),
        Lift("incline_db_fly", "Incline DB Fly", "db-incline-fly"),
        Lift("pec_deck_fly", "Pec Deck Fly", "pec-deck"),
        Lift("push_up", "Weighted Push-Up", "pushup"),
        Lift("chest_dip", "Chest Dip", "dips-chest"),
        Lift("chest_supported_row", "Chest-Supported Row (Machine)", "chest_supported_row"),
        Lift("barbell_row", "Barbell Row", "barbell_row"),
        Lift("pendlay_row", "Pendlay Row", "pendlay-row"),
        Lift("db_row", "Single-Arm DB Row", "one_arm_db_row"),
        Lift("incline_db_row", "Incline DB Seal Row", "inc-db-row"),
        Lift("seated_cable_row_v", "Seated Cable Row (V-Bar)", "seated-row"),
        Lift("seated_cable_row_mag", "Seated Cable Row (MAG)", "close-cable-row"),
        Lift("seated_cable_row_wide", "Wide-Grip Cable Row", "wide-cable-row"),
        Lift("t_bar_row", "T-Bar Row", "tbar-row"),
        Lift("lat_pulldown", "Lat Pulldown", "lat-pulldown"),
        Lift("lat_pulldown_mag", "Neutral MAG Pulldown", "neutral_pulldown"),
        Lift("single_arm_pulldown", "Single-Arm Cable Pulldown", "one-arm-pulldown"),
        Lift("pull_up", "Pull-Up", "pullup"),
        Lift("straight_arm_pulldown", "Straight-Arm Pulldown", "straight-pulldown"),
        Lift("overhead_press", "Overhead Press", "barbell_ohp"),
        Lift("seated_db_ohp", "Seated DB Shoulder Press", "seated-db-press"),
        Lift("smith_shoulder_press", "Smith Shoulder Press", "smith-ohp"),
        Lift("machine_shoulder_press", "Machine Shoulder Press", "machine_ohp"),
        Lift("arnold_press", "Arnold Press", "arnold"),
        Lift("cable_lateral_raise", "Cable Lateral Raise", "cable_lateral_raise"),
        Lift("db_lateral_raise", "DB Lateral Raise", "db_lateral_raise"),
        Lift("machine_lateral_raise", "Machine Lateral Raise", "machine-lat-raise"),
        Lift("leaning_cable_lateral", "Leaning Cable Lateral Raise", "leaning-lat-raise"),
        Lift("face_pull", "Cable Face Pull", "face-pull"),
        Lift("reverse_pec_deck", "Reverse Pec Deck", "rear_delt_fly"),
        Lift("rear_delt_db_fly", "Incline Rear Delt Fly", "prone-db-rear-fly"),
        Lift("back_squat", "Back Squat", "back_squat"),
        Lift("front_squat", "Front Squat", "front-squat"),
        Lift("hack_squat", "Hack Squat", "hack_squat"),
        Lift("leg_press", "Leg Press", "leg_press"),
        Lift("pendulum_squat", "Pendulum Squat", "pendulum-squat"),
        Lift("smith_squat", "Smith Machine Squat", "smith-squat"),
        Lift("goblet_squat", "Goblet Squat", "goblet"),
        Lift("bulgarian_split_squat", "Bulgarian Split Squat", "bulgarian"),
        Lift("walking_lunge", "DB Walking Lunge", "walking-lunge"),
        Lift("reverse_lunge", "Smith Reverse Lunge", "smith-reverse-lunge"),
        Lift("leg_extension", "Leg Extension", "leg_extension"),
        Lift("sissy_squat", "Sissy Squat", "sissy-squat"),
        Lift("deadlift", "Conventional Deadlift", "conventional_deadlift"),
        Lift("trap_bar_deadlift", "Trap Bar Deadlift", "trap-bar-deadlift"),
        Lift("rdl", "Romanian Deadlift", "rdl"),
        Lift("db_rdl", "Dumbbell RDL", "db-rdl"),
        Lift("good_morning", "Barbell Good Morning", "good-morning"),
        Lift("back_extension_45", "45° Back Extension", "back-ext-45"),
        Lift("seated_leg_curl", "Seated Leg Curl", "seated_leg_curl"),
        Lift("lying_leg_curl", "Lying Leg Curl", "lying-curl"),
        Lift("hip_thrust", "Barbell Hip Thrust", "hip-thrust"),
        Lift("machine_hip_thrust", "Hip Thrust Machine", "machine-hip-thrust"),
        Lift("cable_kickback", "Cable Glute Kickback", "cable-kickback"),
        Lift("hip_abduction", "Seated Hip Abduction", "hip-abduction"),
        Lift("barbell_curl", "Barbell Curl", "bb-curl"),
        Lift("ez_bar_curl", "EZ-Bar Curl", "ez-curl"),
        Lift("incline_db_curl", "Incline DB Curl", "inc-curl"),
        Lift("db_hammer_curl", "DB Hammer Curl", "hammer"),
        Lift("preacher_curl_ez", "EZ-Bar Preacher Curl", "preacher_curl"),
        Lift("machine_preacher_curl", "Machine Preacher Curl", "machine-curl"),
        Lift("cable_curl_bar", "Cable Curl (Straight Bar)", "cable_curl"),
        Lift("cable_curl_ez", "Cable Curl (EZ Bar)", "ez-cable-curl"),
        Lift("cable_hammer_rope", "Rope Hammer Curl", "rope-hammer-curl"),
        Lift("bayesian_cable_curl", "Bayesian Cable Curl", "bayesian-curl"),
        Lift("triceps_pushdown_rope", "Triceps Pushdown (Rope)", "rope-pushdown"),
        Lift("triceps_pushdown_bar", "Triceps Pushdown (Bar)", "pushdown"),
        Lift("triceps_pushdown_v", "Triceps Pushdown (V-Bar)", "v-bar-pushdown"),
        Lift("overhead_rope_ext", "Overhead Cable Triceps Ext", "oh-cable-ext"),
        Lift("skullcrusher_ez", "EZ-Bar Skullcrusher", "skullcrusher"),
        Lift("incline_skullcrusher", "Incline EZ Skullcrusher", "skullcrusher"),
        Lift("single_arm_katana", "Single-Arm Cable Overhead Ext", "leaning-cable-ohext"),
        Lift("close_grip_bench", "Close-Grip Bench Press", "cgbp"),
        Lift("jm_press_smith", "Smith JM Press", "jm-press"),
        Lift("triceps_dip_bw", "Parallel Bar Dip", "dips-tri"),
        Lift("standing_calf_raise", "Standing Calf Raise", "standing_calf"),
        Lift("seated_calf_raise", "Seated Calf Raise", "seated-calf"),
        Lift("leg_press_calf_raise", "Leg Press Calf Raise", "leg-press-calf"),
        Lift("smith_calf_raise", "Smith Machine Calf Raise", "smith-calf"),
        Lift("single_leg_db_calf", "Single-Leg DB Calf Raise", "single-calf"),
        Lift("tibialis_raise", "Tibialis Raise", "tibialis-raise"),
        Lift("cable_crunch", "Kneeling Cable Crunch", "cable_crunch"),
        Lift("hanging_leg_raise", "Hanging Leg Raise", "hanging-raise"),
        Lift("ab_wheel", "Ab Wheel Rollout", "ab-wheel"),
        Lift("decline_crunch", "Decline Weighted Crunch", "decline-situp"),
        Lift("pallof_press", "Cable Pallof Press", "pallof"),
        Lift("machine_ab_crunch", "Ab Crunch Machine", "machine-crunch"),
        Lift("plank_weighted", "Weighted Plank", "weighted-plank"),
        Lift("dead_bug", "Weighted Dead Bug", "dead-bug"),
        Lift("reverse_wrist_curl", "Reverse Wrist Curl", "reverse-wrist-curl"),
        Lift("db_wrist_curl", "Seated DB Wrist Curl", "wrist-curl"),
        Lift("cable_wrist_curl", "Cable Wrist Curl", "cable-wrist-curl"),
        Lift("farmer_carry", "DB Farmer Carry", "farmers"),
        Lift("barbell_shrug", "Barbell Shrug", "bb-shrug"),
        Lift("db_shrug", "Dumbbell Shrug", "db-shrug"),
    )

    /** Old id to the engine's. Only for saves from before the shared library: an id can mean another lift since. */
    val ids: Map<String, String> = lifts.associate { it.id to it.engineId }

    /** Old name to the engine's id. */
    val names: Map<String, String> = lifts.associate { it.name to it.engineId } +
        // Only the phone's outlines say these.
        mapOf("Weighted Dip" to "dips-chest", "Glute Drive Machine" to "machine-hip-thrust")

    /** Technique cue by the engine's id. */
    val cues: Map<String, String> = mapOf(
        "barbell_bench" to "Arch lightly, tuck elbows ~45°, lower to lower chest and press back.",
        "inc-bb-bench" to "Set bench 30°. Touch high chest and press smoothly to lockout.",
        "incline_db_press" to "Bench at 30°; sink into a deep chest stretch before pressing.",
        "chest_supported_row" to "Drive elbows back to hips and pause 1 second at peak squeeze.",
        "back_squat" to "Brace hard, sit between the hips, hit parallel and drive knees out.",
        "rdl" to "Push hips straight back with soft knees; stop at mid-shin hamstring stretch.",
    )
}

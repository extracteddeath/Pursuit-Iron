// Pursuit Iron — model/ProgramVolumeEngine.kt
//
// Weekly volume per muscle and sub-head with MEV/MRV zones, direct vs indirect
// credit, and the block wave chart.
//
// STATUS: its own credit multipliers and landmarks. The web engine's volume model
// is the owner; port it into :engine and make this a view over its output.

package io.github.extracteddeath.pursuitiron.model

import kotlin.math.abs
import kotlin.math.roundToInt

enum class VolumeZone(val label: String) {
    BelowMev("Below MEV"),
    Productive("Productive"),
    High("Near MRV"),
    OverMrv("Over MRV"),
}

data class DayMuscleCreditRow(
    val exerciseId: String,
    val exerciseName: String,
    val totalSets: Int,
    val multiplier: Float,
    val creditedSets: Float,
) {
    val isDirect: Boolean get() = multiplier >= 0.99f
}

data class DayMuscleHits(
    val muscle: String,
    val totalCredits: Float,
    val contributors: List<DayMuscleCreditRow>,
)

data class SubHeadVolume(
    val name: String,
    val sets: Float,
    val mev: Int,
    val mrv: Int,
    val zone: VolumeZone,
)

data class MuscleWeeklyVolume(
    val muscle: String,
    val sets: Float,
    val mev: Int,
    val mrv: Int,
    val zone: VolumeZone,
    val subHeads: List<SubHeadVolume> = emptyList(),
)

data class BlockWeekWavePoint(
    val week: Int,
    val totalSets: Int,
    val isDeload: Boolean,
)

data class BlockMuscleMatrixRow(
    val muscle: String,
    val weekSets: List<Float>,
    val mev: Int,
    val mrv: Int,
    /** For a program the engine built: the weeks whose direct sets are under its minimum. It sets no upper limit. */
    val belowMinimum: List<Boolean>? = null,
)

data class LiftProgressionRow(
    val exerciseId: String,
    val name: String,
    val dayName: String,
    val progression: ProgressionMethod,
    val weekPrescriptions: List<String>,
)

data class TrainingInsightNote(
    val badge: String,
    val headline: String,
    val detail: String,
)

data class ProgramAnalyticsSnapshot(
    val blockWeeks: Int,
    val hasDeload: Boolean,
    val totalWeeklySets: Int,
    val wavePoints: List<BlockWeekWavePoint>,
    val muscleVolumes: List<MuscleWeeklyVolume>,
    val blockMatrix: List<BlockMuscleMatrixRow>,
    val liftProgressions: List<LiftProgressionRow>,
    val trainingInsights: List<TrainingInsightNote>,
    val howBuiltChips: List<Pair<String, String>>,
)

fun formatCredits(value: Float): String {
    val rounded = (value * 10f).roundToInt() / 10f
    return if (abs(rounded - rounded.roundToInt()) < 0.05f) {
        "${rounded.roundToInt()}"
    } else {
        "%.1f".format(rounded)
    }
}

object ProgramVolumeEngine {

    private data class Landmark(val muscle: String, val mev: Int, val mrv: Int)

    private val landmarks = listOf(
        Landmark("Chest", mev = 10, mrv = 20),
        Landmark("Back", mev = 10, mrv = 22),
        Landmark("Shoulders", mev = 8, mrv = 20),
        Landmark("Quads", mev = 8, mrv = 18),
        Landmark("Hamstrings", mev = 6, mrv = 16),
        Landmark("Glutes", mev = 6, mrv = 16),
        Landmark("Biceps", mev = 6, mrv = 16),
        Landmark("Triceps", mev = 6, mrv = 16),
        Landmark("Calves", mev = 6, mrv = 16),
        Landmark("Core", mev = 4, mrv = 16),
        Landmark("Forearms", mev = 4, mrv = 14),
    )

    private fun zoneFor(sets: Float, mev: Int, mrv: Int): VolumeZone = when {
        sets < mev -> VolumeZone.BelowMev
        sets > mrv -> VolumeZone.OverMrv
        sets >= mrv - 2 -> VolumeZone.High
        else -> VolumeZone.Productive
    }

    private fun canonicalDayMuscle(raw: String): String = when (raw.trim().lowercase()) {
        "chest", "upper chest", "pecs" -> "Chest"
        "lats" -> "Lats"
        "upper back", "back" -> "Back"
        "traps", "upper traps" -> "Traps"
        "front delts" -> "Front delts"
        "side delts" -> "Side delts"
        "rear delts" -> "Rear delts"
        "shoulders" -> "Shoulders"
        "biceps", "brachialis" -> "Biceps"
        "triceps" -> "Triceps"
        "forearms" -> "Forearms"
        "quads" -> "Quads"
        "hamstrings" -> "Hamstrings"
        "glutes" -> "Glutes"
        "adductors" -> "Adductors"
        "calves" -> "Calves"
        "core" -> "Core"
        "lower back", "low back" -> "Low back"
        else -> raw.replaceFirstChar { it.uppercase() }
    }

    private fun canonicalWeeklyParent(raw: String): String? = when (raw.trim().lowercase()) {
        "chest", "upper chest", "pecs" -> "Chest"
        "back", "lats", "upper back", "traps", "upper traps" -> "Back"
        "shoulders", "front delts", "side delts", "rear delts" -> "Shoulders"
        "quads" -> "Quads"
        "hamstrings" -> "Hamstrings"
        "glutes" -> "Glutes"
        "biceps", "brachialis" -> "Biceps"
        "triceps" -> "Triceps"
        "calves" -> "Calves"
        "core" -> "Core"
        "forearms" -> "Forearms"
        else -> null
    }

    private fun resolveMusclesFor(ex: ProgramExerciseDraft): Pair<List<String>, List<String>> {
        val cat = ExerciseCatalog.findByIdOrName(ex.catalogId, ex.name)
        if (cat != null) {
            return cat.primaryMuscles to cat.secondaryMuscles
        }
        val n = ex.name.lowercase()
        return when {
            n.contains("bench") || n.contains("chest") || n.contains("fly") || n.contains("push-up") ->
                listOf("Chest") to listOf("Front delts", "Triceps")
            n.contains("pulldown") || n.contains("pull-up") ->
                listOf("Lats") to listOf("Biceps", "Upper back")
            n.contains("row") ->
                listOf("Back", "Traps") to listOf("Biceps", "Rear delts")
            n.contains("overhead press") || n.contains("db press") || n.contains("shoulder press") ->
                listOf("Front delts") to listOf("Side delts", "Triceps")
            n.contains("lateral raise") ->
                listOf("Side delts") to listOf("Traps")
            n.contains("face pull") || n.contains("rear delt") ->
                listOf("Rear delts") to listOf("Traps", "Back")
            n.contains("squat") || n.contains("leg press") ->
                listOf("Quads", "Glutes") to listOf("Hamstrings", "Core")
            n.contains("leg extension") -> listOf("Quads") to emptyList()
            n.contains("deadlift") || n.contains("rdl") || n.contains("romanian") ->
                listOf("Hamstrings", "Glutes") to listOf("Low back", "Forearms")
            n.contains("leg curl") -> listOf("Hamstrings") to emptyList()
            n.contains("hip thrust") -> listOf("Glutes") to listOf("Hamstrings")
            n.contains("curl") && !n.contains("wrist") -> listOf("Biceps") to listOf("Forearms")
            n.contains("wrist") -> listOf("Forearms") to emptyList()
            n.contains("pushdown") || n.contains("skullcrusher") || n.contains("tricep") || n.contains("dip") ->
                listOf("Triceps") to listOf("Chest")
            n.contains("calf") || n.contains("tibialis") -> listOf("Calves") to emptyList()
            n.contains("crunch") || n.contains("plank") || n.contains("leg raise") || n.contains("ab ") ->
                listOf("Core") to emptyList()
            else -> listOf("Back") to emptyList()
        }
    }

    /** Computes per-day wrapped muscle pills with exact direct (1.0×) and secondary (0.5×) credits. */
    fun computeDayMuscleHits(day: ProgramDayDraft): List<DayMuscleHits> {
        val grouped = linkedMapOf<String, MutableList<DayMuscleCreditRow>>()

        day.exercises.forEach { ex ->
            val (primary, secondary) = resolveMusclesFor(ex)
            val seen = mutableSetOf<String>()

            primary.forEach { raw ->
                val muscle = canonicalDayMuscle(raw)
                if (seen.add(muscle)) {
                    val credits = ex.sets.toFloat()
                    grouped.getOrPut(muscle) { mutableListOf() }.add(
                        DayMuscleCreditRow(
                            exerciseId = ex.id,
                            exerciseName = ex.name,
                            totalSets = ex.sets,
                            multiplier = 1.0f,
                            creditedSets = credits,
                        ),
                    )
                }
            }
            secondary.forEach { raw ->
                val muscle = canonicalDayMuscle(raw)
                if (seen.add(muscle)) {
                    val credits = ex.sets * 0.5f
                    grouped.getOrPut(muscle) { mutableListOf() }.add(
                        DayMuscleCreditRow(
                            exerciseId = ex.id,
                            exerciseName = ex.name,
                            totalSets = ex.sets,
                            multiplier = 0.5f,
                            creditedSets = credits,
                        ),
                    )
                }
            }
        }

        return grouped.map { (muscle, rows) ->
            DayMuscleHits(
                muscle = muscle,
                totalCredits = rows.sumOf { it.creditedSets.toDouble() }.toFloat(),
                contributors = rows.sortedByDescending { it.creditedSets },
            )
        }.sortedWith(compareByDescending<DayMuscleHits> { it.totalCredits }.thenBy { it.muscle })
    }

    /** Computes complete Program Details analytics for the active draft and program metadata. */
    fun analyzeProgram(
        program: TrainingProgram,
        days: List<ProgramDayDraft>,
    ): ProgramAnalyticsSnapshot {
        val constraints = program.constraints
        val blockWeeks = constraints.blockWeeks.coerceIn(4, 8)
        val hasDeload = constraints.deloadAtEndOfBlock
        val baseTotalSets = days.sumOf { d -> d.exercises.sumOf { it.sets } }

        // Volume load wave across W1..Wn
        val waveMultipliers = buildWaveMultipliers(blockWeeks, hasDeload)
        val wavePoints = waveMultipliers.mapIndexed { idx, mult ->
            val isDeload = hasDeload && idx == waveMultipliers.lastIndex
            BlockWeekWavePoint(
                week = idx + 1,
                totalSets = (baseTotalSets * mult).roundToInt().coerceAtLeast(if (baseTotalSets == 0) 0 else 1),
                isDeload = isDeload,
            )
        }

        // Weekly fractional volume per parent muscle + anatomical sub-heads
        val parentTotals = mutableMapOf<String, Float>()
        val subTotals = mutableMapOf<String, Float>()

        days.forEach { day ->
            day.exercises.forEach { ex ->
                val (primary, secondary) = resolveMusclesFor(ex)
                val seenParents = mutableSetOf<String>()
                val sets = ex.sets.toFloat()

                primary.forEach { raw ->
                    canonicalWeeklyParent(raw)?.let { p ->
                        if (seenParents.add(p)) {
                            parentTotals[p] = (parentTotals[p] ?: 0f) + sets
                        }
                    }
                }
                secondary.forEach { raw ->
                    canonicalWeeklyParent(raw)?.let { p ->
                        if (seenParents.add(p)) {
                            parentTotals[p] = (parentTotals[p] ?: 0f) + sets * 0.5f
                        }
                    }
                }

                // Sub-head derivation
                addSubHeadCredit(ex, primary, secondary, subTotals)
            }
        }

        val muscleVolumes = landmarks.map { lm ->
            val sets = parentTotals[lm.muscle] ?: 0f
            val subs = when (lm.muscle) {
                "Shoulders" -> listOf(
                    buildSubHead("Front delts", subTotals["Front delts"] ?: 0f, mev = 4, mrv = 12),
                    buildSubHead("Side delts", subTotals["Side delts"] ?: 0f, mev = 6, mrv = 16),
                    buildSubHead("Rear delts", subTotals["Rear delts"] ?: 0f, mev = 4, mrv = 14),
                )
                "Biceps" -> listOf(
                    buildSubHead("Biceps", subTotals["Biceps"] ?: 0f, mev = 5, mrv = 14),
                    buildSubHead("Brachialis", subTotals["Brachialis"] ?: 0f, mev = 2, mrv = 8),
                )
                "Calves" -> listOf(
                    buildSubHead("Gastrocnemius", subTotals["Gastrocnemius"] ?: 0f, mev = 4, mrv = 12),
                    buildSubHead("Soleus", subTotals["Soleus"] ?: 0f, mev = 2, mrv = 8),
                    buildSubHead("Tibialis", subTotals["Tibialis"] ?: 0f, mev = 2, mrv = 6),
                )
                "Core" -> listOf(
                    buildSubHead("Rectus abs", subTotals["Rectus abs"] ?: 0f, mev = 3, mrv = 12),
                    buildSubHead("Obliques", subTotals["Obliques"] ?: 0f, mev = 2, mrv = 8),
                )
                else -> emptyList()
            }
            MuscleWeeklyVolume(
                muscle = lm.muscle,
                sets = sets,
                mev = lm.mev,
                mrv = lm.mrv,
                zone = zoneFor(sets, lm.mev, lm.mrv),
                subHeads = subs,
            )
        }

        // Volume across the block matrix
        val blockMatrix = landmarks.map { lm ->
            val base = parentTotals[lm.muscle] ?: 0f
            val weekly = waveMultipliers.map { mult ->
                ((base * mult) * 2f).roundToInt() / 2f
            }
            BlockMuscleMatrixRow(
                muscle = lm.muscle,
                weekSets = weekly,
                mev = lm.mev,
                mrv = lm.mrv,
            )
        }

        // Lift progression table across W1..Wn
        val liftProgressions = days.flatMap { day ->
            day.exercises.map { ex ->
                LiftProgressionRow(
                    exerciseId = ex.id,
                    name = ex.name,
                    dayName = day.name,
                    progression = ex.progression,
                    weekPrescriptions = (0 until blockWeeks).map { wk ->
                        val isDeload = hasDeload && wk == blockWeeks - 1
                        val wkSets = when {
                            isDeload -> (ex.sets * 0.6f).roundToInt().coerceAtLeast(1)
                            wk >= 2 && wk < blockWeeks - (if (hasDeload) 1 else 0) && ex.sets >= 3 ->
                                (ex.sets + if (wk >= 4) 1 else 0).coerceAtMost(8)
                            else -> ex.sets
                        }
                        val wkRir = when {
                            isDeload -> (ex.rirHigh + 2).coerceAtMost(5)
                            wk == 0 -> ex.rirHigh
                            wk >= blockWeeks - (if (hasDeload) 2 else 1) -> (ex.rirLow - 1).coerceAtLeast(0)
                            else -> ex.rirLow
                        }
                        val reps = if (ex.repsLow == ex.repsHigh) "${ex.repsLow}" else "${ex.repsLow}–${ex.repsHigh}"
                        "$wkSets×$reps @ ${wkRir}RIR"
                    },
                )
            }
        }

        // "From your training" callouts
        val belowMev = muscleVolumes.filter { it.zone == VolumeZone.BelowMev && it.sets > 0f }
        val overMrv = muscleVolumes.filter { it.zone == VolumeZone.OverMrv }
        val insights = buildList {
            if (overMrv.isNotEmpty()) {
                val top = overMrv.maxByOrNull { it.sets - it.mrv }!!
                add(
                    TrainingInsightNote(
                        badge = "MRV",
                        headline = "${top.muscle} is near/above ceiling",
                        detail = "${formatCredits(top.sets)} weekly sets vs ${top.mrv} MRV. Trim 1–2 sets or swap an overlapping compound if recovery dips.",
                    ),
                )
            }
            if (belowMev.isNotEmpty()) {
                val names = belowMev.take(2).joinToString(" & ") { it.muscle }
                add(
                    TrainingInsightNote(
                        badge = "MEV",
                        headline = "$names below minimum effective dose",
                        detail = "Add 2 direct sets across the week or switch ${names.lowercase()} priority to More in Program Builder.",
                    ),
                )
            }
            val tibSets = subTotals["Tibialis"] ?: 0f
            if (tibSets < 2f) {
                add(
                    TrainingInsightNote(
                        badge = "HEAD",
                        headline = "Tibialis & ankle balance uncovered",
                        detail = "Calves are covered by pressing/raises, but adding 2 sets of Tibialis Raise supports knee stability and lower-leg symmetry.",
                    ),
                )
            }
            if (isEmpty()) {
                add(
                    TrainingInsightNote(
                        badge = "OK",
                        headline = "All primary groups inside productive band",
                        detail = "Weekly volume sits between MEV and MRV with smooth ramp-up toward peak week before ${if (hasDeload) "deload." else "the next block."}",
                    ),
                )
            }
        }

        val howBuiltChips = howBuilt(program, days.size)

        return ProgramAnalyticsSnapshot(
            blockWeeks = blockWeeks,
            hasDeload = hasDeload,
            totalWeeklySets = baseTotalSets,
            wavePoints = wavePoints,
            muscleVolumes = muscleVolumes,
            blockMatrix = blockMatrix,
            liftProgressions = liftProgressions,
            trainingInsights = insights,
            howBuiltChips = howBuiltChips,
        )
    }

    /** The lifter's own choices behind a program. */
    fun howBuilt(program: TrainingProgram, days: Int): List<Pair<String, String>> {
        val constraints = program.constraints
        val moreMuscles = constraints.muscleFocus.filter { it.value == MuscleFocusState.Focus }.keys.joinToString(", ") { it.label }
        val lessMuscles = constraints.muscleFocus.filter { it.value == MuscleFocusState.Reduce }.keys.joinToString(", ") { it.label }
        val goalLabel = if (program.goal == TrainingGoal.Powerbuilding) "Both (Strength + Size)" else program.goal.label
        return buildList {
            if (moreMuscles.isNotBlank()) add("MORE" to moreMuscles)
            if (lessMuscles.isNotBlank()) add("LESS" to lessMuscles)
            add("SPLIT" to program.split.label)
            add("SCHEDULE" to if (constraints.flexibleSchedule) "Flexible queue (${days}d)" else "$days days / wk")
            add("SESSION" to constraints.sessionLength.label)
            add("GOAL" to goalLabel)
            add("BLOCK" to "${constraints.blockWeeks.coerceIn(4, 8)} weeks")
            add("DELOAD" to if (constraints.deloadAtEndOfBlock) "Final week" else "Off")
            add("BARBELL LIMIT" to constraints.barbellLimit.label)
            add("APPROACH" to constraints.volumeStyle.label)
            add("TARGETS" to if (constraints.autoSetRepTargets) "Auto" else "Manual")
            add("SUPERSETS" to if (constraints.allowSupersets) "On" else "Off")
        }
    }

    private fun buildSubHead(name: String, sets: Float, mev: Int, mrv: Int): SubHeadVolume =
        SubHeadVolume(name = name, sets = sets, mev = mev, mrv = mrv, zone = zoneFor(sets, mev, mrv))

    private fun buildWaveMultipliers(blockWeeks: Int, hasDeload: Boolean): List<Float> {
        val workWeeks = if (hasDeload) (blockWeeks - 1).coerceAtLeast(1) else blockWeeks
        val list = mutableListOf<Float>()
        for (i in 0 until workWeeks) {
            val t = if (workWeeks == 1) 1f else i.toFloat() / (workWeeks - 1).toFloat()
            list.add(0.88f + t * 0.24f) // ramps smoothly 88% -> 112%
        }
        if (hasDeload) list.add(0.60f)
        return list
    }

    private fun addSubHeadCredit(
        ex: ProgramExerciseDraft,
        primary: List<String>,
        secondary: List<String>,
        out: MutableMap<String, Float>,
    ) {
        val name = ex.name.lowercase()
        val sets = ex.sets.toFloat()
        fun add(key: String, amt: Float) {
            out[key] = (out[key] ?: 0f) + amt
        }

        // Deltoid heads
        primary.forEach { m ->
            when (m.lowercase()) {
                "front delts" -> add("Front delts", sets)
                "side delts" -> add("Side delts", sets)
                "rear delts" -> add("Rear delts", sets)
            }
        }
        secondary.forEach { m ->
            when (m.lowercase()) {
                "front delts" -> add("Front delts", sets * 0.5f)
                "side delts" -> add("Side delts", sets * 0.5f)
                "rear delts" -> add("Rear delts", sets * 0.5f)
            }
        }

        // Biceps vs Brachialis
        when {
            name.contains("hammer") || name.contains("reverse curl") -> {
                add("Brachialis", sets)
                add("Biceps", sets * 0.5f)
            }
            name.contains("curl") && !name.contains("leg curl") && !name.contains("wrist") -> {
                add("Biceps", sets)
                add("Brachialis", sets * 0.35f)
            }
            primary.any { it.lowercase() in setOf("back", "lats") } || name.contains("pull-up") || name.contains("row") || name.contains("pulldown") -> {
                add("Biceps", sets * 0.5f)
                add("Brachialis", sets * 0.25f)
            }
        }

        // Calves: Gastrocnemius, Soleus, Tibialis
        when {
            name.contains("tibialis") -> add("Tibialis", sets)
            name.contains("seated calf") -> {
                add("Soleus", sets)
                add("Gastrocnemius", sets * 0.25f)
            }
            name.contains("calf") -> {
                add("Gastrocnemius", sets)
                add("Soleus", sets * 0.5f)
            }
        }

        // Core: Rectus abs, Obliques
        when {
            name.contains("pallof") || name.contains("twist") || name.contains("side") || name.contains("farmer") -> {
                add("Obliques", sets)
                add("Rectus abs", sets * 0.5f)
            }
            name.contains("crunch") || name.contains("leg raise") || name.contains("knee raise") || name.contains("ab wheel") || name.contains("dead bug") -> {
                add("Rectus abs", sets)
                add("Obliques", sets * 0.25f)
            }
            name.contains("plank") -> {
                add("Rectus abs", sets * 0.75f)
                add("Obliques", sets * 0.75f)
            }
        }
    }

    /** Generates a concise, human rationale for "Why this lift?" in the Program Editor action menu. */
    fun whyThisLift(
        exercise: ProgramExerciseDraft,
        dayName: String,
        goal: TrainingGoal,
    ): String {
        val cat = ExerciseCatalog.findByIdOrName(exercise.catalogId, exercise.name)
        val primaries = cat?.primaryMuscles?.joinToString(" & ") ?: "target muscles"
        val pattern = cat?.pattern?.label?.lowercase() ?: "movement pattern"
        val equip = cat?.equipmentSummary ?: "available gear"
        val goalNote = when (goal) {
            TrainingGoal.Strength -> "anchors heavy force output"
            TrainingGoal.Hypertrophy -> "drives high local tension for muscle growth"
            TrainingGoal.Powerbuilding -> "balances strength progression with hypertrophy volume"
            TrainingGoal.GeneralFitness -> "builds durable, balanced movement quality"
        }
        return "${exercise.name} is placed on $dayName to cover the $pattern pattern ($primaries) using $equip. At ${exercise.prescriptionLabel}, it $goalNote with ${exercise.progression.title.lowercase()}."
    }
}

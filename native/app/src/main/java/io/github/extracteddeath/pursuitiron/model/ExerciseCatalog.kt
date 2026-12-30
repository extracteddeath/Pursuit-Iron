// Pursuit Iron — model/ExerciseCatalog.kt
//
// The exercise library behind search, the swapper and the builder's outline. The
// lifts, their muscles and what each needs are the shared engine's, the same
// library the web app shows; this adds the words the phone filters by.

package io.github.extracteddeath.pursuitiron.model

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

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
    HipAdduction("Hip adduction"),
    Neck("Neck"),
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
    Dumbbell("Dumbbell"),
    Cable("Cable"),
    Machine("Machine"),
    Smith("Smith"),
    Bodyweight("Bodyweight"),
    EzBar("EZ bar"),
    TrapBar("Trap bar"),
    Kettlebell("Kettlebell"),
    Band("Bands"),
    /** The gym's small equipment: an ab wheel, a wrist roller, a gripper, a neck harness. */
    Small("Small equipment"),
}

data class CatalogExercise(
    val id: String,
    val name: String,
    val category: ExerciseCategory,
    val pattern: MovementPattern,
    val primaryMuscles: List<String>,
    val secondaryMuscles: List<String>,
    val equipment: EquipmentType,
    /** The word the lift's row shows (shared gearWord): small equipment by its item, "Ab wheel". */
    val gearWord: String = equipment.label,
    val benchAngle: BenchAngle = BenchAngle.None,
    val attachment: CableAttachment = CableAttachment.None,
    /** What it needs, in the gym's item names: any one of these. Null when no gym item stands for it yet. */
    val setups: List<List<String>>? = null,
    /** Search words by weight, as the engine's search reads them: name, id and aliases, direct muscles, the rest. */
    val searchWords: List<List<String>> = emptyList(),
    /** Place in the engine's name order. */
    val nameOrder: Int = 0,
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
            add(gearWord)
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

/** The lift's working sets in a line, "2 × 8–12 @ 2 RIR"; null while it has none. */
fun WorkoutExercise.prescription(): String? {
    val sets = sets.filter { it.type != SetType.WarmUp }.ifEmpty { return null }
    // A label can open with the weight ("185 lb · 5 reps"), so the reps are read by name.
    val reps = sets.map { s ->
        REPS.find(s.targetLabel)?.destructured?.let { (lo, hi) -> lo.toInt() to (hi.toIntOrNull() ?: lo.toInt()) } ?: (s.reps to s.reps)
    }
    return formatPrescription(sets.size, reps.minOf { it.first }, reps.maxOf { it.second }, sets.minOf { it.targetRirLow }, sets.maxOf { it.targetRirHigh })
}

private val REPS = Regex("(\\d+)(?:[–-](\\d+))? ?(?:reps|@)")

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
    /**
     * Every lift the engine knows, under its ids and names. The file is written
     * from the engine's catalog on each build (native/tools/exercise-catalog.mjs).
     */
    val all: List<CatalogExercise> by lazy {
        val text = checkNotNull(ExerciseCatalog::class.java.getResourceAsStream("/exercise-catalog.json")) { "exercise-catalog.json is missing" }
            .use { it.readBytes().decodeToString() }
        Json.decodeFromString<List<CatalogEntry>>(text).map { e ->
            CatalogExercise(
                id = e.id, name = e.name, category = ExerciseCategory.valueOf(e.group), pattern = MovementPattern.valueOf(e.pattern),
                primaryMuscles = e.primary, secondaryMuscles = e.secondary, equipment = EquipmentType.valueOf(e.equipment), gearWord = e.gear,
                benchAngle = BenchAngle.valueOf(e.angle), attachment = CableAttachment.valueOf(e.attachment), setups = e.setups,
                searchWords = listOf(e.name, e.id + " " + e.aliases, e.direct, e.other).map(::words), nameOrder = e.order,
                defaultRepsLow = e.reps.first(), defaultRepsHigh = e.reps.last(), defaultRestSec = e.rest,
            ).let { x -> LegacyLifts.cues[e.id]?.let { x.copy(coachingCue = it) } ?: x }
        }
    }

    @Serializable
    private class CatalogEntry(
        val id: String, val name: String, val group: String, val pattern: String, val equipment: String, val gear: String, val angle: String, val attachment: String,
        val primary: List<String>, val secondary: List<String>, val reps: List<Int>, val rest: Int, val setups: List<List<String>>? = null,
        val aliases: String, val direct: String, val other: String, val order: Int,
    )

    private val byId: Map<String, CatalogExercise> by lazy { all.associateBy { it.id.lowercase() } }

    /** The library as the Exercises screen lists it. */
    val asLibrary: List<WorkoutExercise> by lazy { all.map(::toWorkoutExercise) }

    private fun spelledOut(name: String) = (" " + name.lowercase().replace(Regex("[^a-z0-9° ]+"), " ").replace(Regex(" +"), " ").trim() + " ")
        .replace(" db ", " dumbbell ").trim()

    // The engine's name wins where the first library used it for another lift.
    private val byName: Map<String, CatalogExercise> by lazy {
        LegacyLifts.names.entries.associate { (name, id) -> spelledOut(name) to byId.getValue(id) } + all.associateBy { spelledOut(it.name) }
    }

    /**
     * The library's entry for exactly this lift. Unlike [findByIdOrName] a partial
     * match doesn't count: a dumbbell bench press is not the bench press, and its
     * records must not mix with it.
     */
    fun sameLift(name: String): CatalogExercise? = byName[spelledOut(name)]

    /** What the engine's lift [id] is done with; null for one the library doesn't have. */
    fun equipmentOf(id: String?): EquipmentType? = id?.let { byId[it.lowercase()]?.equipment }

    /** The lift with this id, else this name, else the closest longer or shorter name ("Seated Calf" for "Seated Calf Raise"). */
    fun findByIdOrName(id: String?, name: String? = null): CatalogExercise? {
        if (!id.isNullOrBlank()) byId[id.lowercase()]?.let { return it }
        val wanted = name?.let(::spelledOut)?.ifBlank { null } ?: return null
        return byName[wanted] ?: byName.entries.filter { (n, _) -> n in wanted || wanted in n }.minByOrNull { (n, _) -> kotlin.math.abs(n.length - wanted.length) }?.value
    }

    private fun words(text: String) = java.text.Normalizer.normalize(text, java.text.Normalizer.Form.NFKD).replace(Regex("[\\u0300-\\u036f]"), "").lowercase()
        .replace(Regex("[^\\p{L}\\p{N}]+"), " ").trim().split(' ').filter { it.isNotEmpty() }

    private val synonyms = mapOf(
        "db" to listOf("dumbbell"), "bb" to listOf("barbell"), "lat" to listOf("lats", "pulldown"), "lats" to listOf("lat", "pulldown"),
        "delts" to listOf("deltoid", "shoulder", "delt"), "shoulders" to listOf("shoulder", "delts", "delt"), "quads" to listOf("quadriceps"),
        "hams" to listOf("hamstrings"), "abs" to listOf("core", "abdominal"), "flye" to listOf("fly"), "pulldowns" to listOf("pulldown"),
    )

    /**
     * The lifts a search finds, best match first: the engine's search
     * (rankExercises in discovery-trends.mjs), run here so results keep up with
     * typing. ExerciseLibraryTest compares the two.
     */
    fun search(query: String): List<CatalogExercise> {
        val terms = words(query)
        val phrase = terms.joinToString(" ")
        return all.mapNotNull { ex ->
            val name = ex.searchWords[0].joinToString(" ")
            var score = when {
                terms.isEmpty() -> 0
                name == phrase -> 500
                name.startsWith(phrase) -> 180
                phrase in name -> 100
                else -> 0
            }
            for (term in terms) {
                val variants = listOf(term) + synonyms[term].orEmpty()
                score += SEARCH_WEIGHTS.filterIndexed { i, _ -> ex.searchWords[i].any { word -> variants.any(word::startsWith) } }.maxOrNull() ?: return@mapNotNull null
            }
            ex to score
        }.sortedWith(compareBy({ -it.second }, { it.first.nameOrder })).map { it.first }
    }
    private val SEARCH_WEIGHTS = listOf(20, 16, 12, 5)

    // One gym is asked about hundreds of lifts at a time.
    @Volatile private var lastGym: Pair<GymProfile, Set<String>>? = null

    /** The lifts [gym] can do, by the engine's rule (gearAllows in gym-gear.mjs): every item of any one setup. */
    private fun possible(gym: GymProfile): Set<String> {
        lastGym?.let { (g, ids) -> if (g === gym) return ids }
        val gear = GymGear.of(gym).toSet().let { if ("dualcable" in it) it + "cable" else it }
        val ids = all.filter { ex -> ex.setups?.any { it.all { item -> item in gear } } ?: (gym.gymType == GymType.Commercial) }.map { it.id }.toSet()
        lastGym = gym to ids
        return ids
    }

    fun isAvailableInGym(exercise: CatalogExercise, gym: GymProfile): Boolean = exercise.id in possible(gym)

    fun availableCountInGym(gym: GymProfile): Int = possible(gym).size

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

        val found = if (query.isBlank()) null else ExerciseCatalog.search(query).map { it.id }.toSet()
        val filtered = candidates.filter { ex ->
            val matchesQuery = found == null || ex.id in found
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

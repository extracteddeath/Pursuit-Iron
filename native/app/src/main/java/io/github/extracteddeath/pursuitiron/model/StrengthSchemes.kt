// Pursuit Iron — model/StrengthSchemes.kt
//
// Percentage strength schemes (5/3/1, nSuns, GZCLP, Texas, Madcow, GVT, Rippler,
// J&T), intensity curves, training-max renewal and scheme progressions.
//
// STATUS: unverified re-implementation. :engine has the strength curve
// (StrengthPrescription) and the first strength continuation review
// (StrengthProgression); the percentage schemes are not ported yet.

package io.github.extracteddeath.pursuitiron.model

import kotlinx.serialization.Serializable

import kotlin.math.floor
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Screen-side re-implementation (not parity tested) of Wave 2 strength schemes & percentage-loading rules from
 * rewrite-engine/:
 * - percentage-prescription.mjs (5/3/1, 5/3/1 Beg, nSuns, GZCLP, Texas, Madcow, GVT, Rippler, J&T)
 * - strength-intensity-curve.mjs (heavy/moderate/light curves & peak taper)
 * - training-max.mjs (bounded TM renewal capped at 90% reliable capacity)
 * - gzclp-progression.mjs (5x3+ -> 6x2+ -> 10x1+ stage advancement & 70-90% reset)
 * - nsuns-progression.mjs (position-3 AMRAP-gated bounded TM bump)
 * - ramp-volume-progression.mjs (Madcow per-row effort & GVT reserve-gated volume)
 * - texas-progression.mjs (Volume / Recovery / Intensity shared working-weight rules)
 * - wave-progression.mjs (ordered wave completion check -> bounded increment review)
 *
 * All review outputs are strictly advisory (mayAutoApply = false) — the UI always requires
 * explicit user opt-in with Undo support.
 */

enum class SchemeBasisKind(val shortLabel: String, val fullLabel: String) {
    TrainingMax("TM", "Training Max"),
    WorkingWeight("Work wt", "Working Weight"),
    OneRepMax("1RM", "Est. 1RM"),
}

enum class TexasDayType(val key: String, val label: String, val shortLabel: String) {
    Volume("tx_volume", "Volume · 5×5 @ 90%", "Vol"),
    Recovery("tx_recovery", "Recovery · 2×5 @ 80%", "Rec"),
    Intensity("tx_intensity", "Intensity · 1×5+ @ 100%", "Int"),
}

enum class PercentageScheme(
    val id: String,
    val title: String,
    val shortTitle: String,
    val basisKind: SchemeBasisKind,
    val summary: String,
    val maxWeeks: Int,
    val supportsT2: Boolean = false,
) {
    FiveThreeOne(
        id = "531",
        title = "5/3/1",
        shortTitle = "5/3/1",
        basisKind = SchemeBasisKind.TrainingMax,
        summary = "4-week wave (5s / 3s / 5-3-1 / deload) with final AMRAP",
        maxWeeks = 4,
    ),
    FiveThreeOneBeg(
        id = "531beg",
        title = "5/3/1 Beginner",
        shortTitle = "5/3/1 Beg",
        basisKind = SchemeBasisKind.TrainingMax,
        summary = "4-week 5s wave without forced AMRAP (+ 5×5 FSL option)",
        maxWeeks = 4,
        supportsT2 = true,
    ),
    Nsuns(
        id = "nsuns",
        title = "nSuns T1",
        shortTitle = "nSuns",
        basisKind = SchemeBasisKind.TrainingMax,
        summary = "9-set pyramid anchored by set 3 (+1 AMRAP) & set 9 back-off",
        maxWeeks = 1,
    ),
    Gzclp(
        id = "gzclp",
        title = "GZCLP T1",
        shortTitle = "GZCLP",
        basisKind = SchemeBasisKind.WorkingWeight,
        summary = "5×3+ → 6×2+ → 10×1+ stage ladder with conservative reset",
        maxWeeks = 1,
    ),
    Texas(
        id = "texas",
        title = "Texas Method",
        shortTitle = "Texas",
        basisKind = SchemeBasisKind.WorkingWeight,
        summary = "Shared load across Volume (5×5), Recovery (2×5) & Intensity (1×5+)",
        maxWeeks = 1,
    ),
    Madcow(
        id = "madcow",
        title = "Madcow Ramp",
        shortTitle = "Madcow",
        basisKind = SchemeBasisKind.WorkingWeight,
        summary = "5-set ascending ramp (50% → 62.5% → 75% → 87.5% → 100% × 5)",
        maxWeeks = 1,
    ),
    Gvt(
        id = "gvt",
        title = "German Volume (GVT)",
        shortTitle = "GVT",
        basisKind = SchemeBasisKind.OneRepMax,
        summary = "10×10 at 60% 1RM progressed on complete volume with reserve",
        maxWeeks = 1,
    ),
    Rippler(
        id = "rippler",
        title = "The Rippler",
        shortTitle = "Rippler",
        basisKind = SchemeBasisKind.TrainingMax,
        summary = "3-week undulating wave (5s / 4-3-2 / 3-2-1) with closing AMRAP",
        maxWeeks = 3,
        supportsT2 = true,
    ),
    JackedAndTan(
        id = "jt",
        title = "Jacked & Tan T1",
        shortTitle = "J&T",
        basisKind = SchemeBasisKind.TrainingMax,
        summary = "6-set pyramid peaking at 92.5% × 1+ then back-off triples/fives",
        maxWeeks = 1,
        supportsT2 = true,
    ),
}

enum class StrengthCurvePhase(val label: String) {
    StrengthAccumulation("Accumulation"),
    Intensification("Intensification"),
    Peak("Peak"),
}

enum class StrengthCurveExposure(val label: String, val offset: Int) {
    Heavy("Heavy", 0),
    Moderate("Moderate", 1),
    Light("Light", 2),
}

@Serializable
data class PercentageSchemeConfig(
    val scheme: PercentageScheme,
    val basisLbs: Int,
    val week: Int = 1,
    val gzclpStage: Int = 1,
    val texasDay: TexasDayType = TexasDayType.Volume,
    val isT2: Boolean = false,
) {
    val safeWeek: Int get() = week.coerceIn(1, scheme.maxWeeks)
    val safeStage: Int get() = gzclpStage.coerceIn(1, 3)

    val shortTag: String
        get() = when (scheme) {
            PercentageScheme.FiveThreeOne, PercentageScheme.FiveThreeOneBeg -> {
                if (safeWeek == 4) "${scheme.shortTitle} · Deload" else "${scheme.shortTitle} · W$safeWeek"
            }
            PercentageScheme.Gzclp -> "GZCLP · S$safeStage"
            PercentageScheme.Texas -> "Texas · ${texasDay.shortLabel}"
            PercentageScheme.Rippler -> "Rippler · W$safeWeek"
            else -> scheme.shortTitle
        }
}

object StrengthSchemes {

    data class PrescriptionRow(
        val position: Int,
        val permille: Int,
        val reps: Int,
        val rir: Int,
        val amrap: Boolean,
        val isDeload: Boolean = false,
    )

    data class ResolvedSchemeSet(
        val position: Int,
        val weightLbs: Int,
        val reps: Int,
        val rir: Int,
        val permille: Int,
        val amrap: Boolean,
        val isDeload: Boolean,
    ) {
        val percentLabel: String
            get() = if (permille % 10 == 0) "${permille / 10}%" else "${permille / 10.0}%"
        val targetLabel: String
            get() = if (amrap) "$reps+" else "$reps"
    }

    data class IntensityCurveTarget(
        val stage: String,
        val topReps: Int,
        val backoffReps: Int,
        val topRir: Int,
        val backoffRir: Int,
    )

    data class SchemeReview(
        val scheme: PercentageScheme,
        val headline: String,
        val detail: String,
        val actionLabel: String?,
        val previousBasisLbs: Int,
        val proposedBasisLbs: Int,
        val previousStage: Int? = null,
        val proposedStage: Int? = null,
        val nextWeek: Int? = null,
        val tone: AdviceTone = AdviceTone.Neutral,
        val mayAutoApply: Boolean = false,
    ) {
        val hasAction: Boolean
            get() = actionLabel != null && (
                proposedBasisLbs != previousBasisLbs ||
                    (proposedStage != null && proposedStage != previousStage) ||
                    nextWeek != null
                )
    }

    // --- percentage-prescription.mjs tables ---

    private val fiveThreeOneWaves: List<List<Pair<Int, Int>>> = listOf(
        listOf(650 to 5, 750 to 5, 850 to 5),
        listOf(700 to 3, 800 to 3, 900 to 3),
        listOf(750 to 5, 850 to 3, 950 to 1),
        listOf(400 to 5, 500 to 5, 600 to 5), // deload week 4
    )

    private val ripplerWaves: List<List<Triple<Int, Int, Boolean>>> = listOf(
        listOf(Triple(700, 5, false), Triple(750, 5, false), Triple(800, 5, false), Triple(750, 5, false), Triple(700, 5, true)),
        listOf(Triple(725, 4, false), Triple(800, 3, false), Triple(850, 2, false), Triple(800, 3, false), Triple(750, 4, true)),
        listOf(Triple(750, 3, false), Triple(825, 2, false), Triple(900, 1, false), Triple(825, 2, false), Triple(775, 3, true)),
    )

    private val nsunsRows: List<Triple<Int, Int, Boolean>> = listOf(
        Triple(750, 5, false),
        Triple(850, 3, false),
        Triple(950, 1, true), // position 3: primary strength test
        Triple(900, 3, false),
        Triple(850, 3, false),
        Triple(800, 5, false),
        Triple(750, 5, false),
        Triple(700, 5, false),
        Triple(650, 5, true), // position 9: back-off AMRAP
    )

    private val madcowRows: List<Triple<Int, Int, Boolean>> = listOf(
        Triple(500, 5, false),
        Triple(625, 5, false),
        Triple(750, 5, false),
        Triple(875, 5, false),
        Triple(1000, 5, false),
    )

    private val jtT1Rows: List<Triple<Int, Int, Boolean>> = listOf(
        Triple(700, 5, false),
        Triple(800, 3, false),
        Triple(875, 2, false),
        Triple(925, 1, true),
        Triple(825, 3, false),
        Triple(750, 5, true),
    )

    private val jtT2Rows: List<Triple<Int, Int, Boolean>> = listOf(
        Triple(650, 10, false),
        Triple(700, 8, false),
        Triple(700, 6, true),
    )

    private val ripplerT2Rows: List<Triple<Int, Int, Boolean>> = listOf(
        Triple(650, 8, false),
        Triple(700, 6, false),
        Triple(650, 8, true),
    )

    /**
     * Suggests a default 90% Training Max from estimated 1RM, rounded down to the gym's inventory.
     */
    fun suggestBasisLbs(
        scheme: PercentageScheme,
        e1rmLbs: Int,
        fallbackWorkingLbs: Int,
        availableLoads: List<Int>,
    ): Int {
        val raw = when (scheme.basisKind) {
            SchemeBasisKind.TrainingMax -> if (e1rmLbs > 0) floor(e1rmLbs * 0.90).toInt() else fallbackWorkingLbs
            SchemeBasisKind.OneRepMax -> if (e1rmLbs > 0) e1rmLbs else (fallbackWorkingLbs / 0.65).roundToInt()
            SchemeBasisKind.WorkingWeight -> if (fallbackWorkingLbs > 0) fallbackWorkingLbs else floor(e1rmLbs * 0.80).toInt()
        }.coerceAtLeast(45)
        return RewriteEngineRules.loadAtOrBelow(availableLoads, raw) ?: ((raw / 5) * 5).coerceAtLeast(45)
    }

    /** Compiles the exact percentage prescription rows matching rewrite-engine percentage-prescription.mjs. */
    fun compileRows(config: PercentageSchemeConfig): List<PrescriptionRow> {
        val w = config.safeWeek
        return when (config.scheme) {
            PercentageScheme.FiveThreeOne, PercentageScheme.FiveThreeOneBeg -> {
                val isDeload = w == 4
                val wave = fiveThreeOneWaves[w - 1]
                if (config.isT2 && config.scheme == PercentageScheme.FiveThreeOneBeg) {
                    val fslPermille = wave.first().first
                    List(5) { idx ->
                        PrescriptionRow(
                            position = idx + 1,
                            permille = fslPermille,
                            reps = 5,
                            rir = if (isDeload) 5 else 3,
                            amrap = false,
                            isDeload = isDeload,
                        )
                    }
                } else {
                    wave.mapIndexed { idx, (permille, reps) ->
                        val isLast = idx == wave.lastIndex
                        val amrap = config.scheme == PercentageScheme.FiveThreeOne && !isDeload && isLast
                        PrescriptionRow(
                            position = idx + 1,
                            permille = permille,
                            reps = if (config.scheme == PercentageScheme.FiveThreeOneBeg) 5 else reps,
                            rir = when {
                                isDeload -> 5
                                amrap -> 2
                                else -> 3
                            },
                            amrap = amrap,
                            isDeload = isDeload,
                        )
                    }
                }
            }

            PercentageScheme.Nsuns -> nsunsRows.mapIndexed { idx, (p, r, amrap) ->
                PrescriptionRow(idx + 1, p, r, if (amrap) 1 else 2, amrap)
            }

            PercentageScheme.Gzclp -> {
                val stage = config.safeStage
                val setCount = when (stage) {
                    1 -> 5
                    2 -> 6
                    else -> 10
                }
                val reps = 4 - stage // 3, 2, 1
                List(setCount) { idx ->
                    val amrap = idx == setCount - 1
                    PrescriptionRow(idx + 1, 1000, reps, if (amrap) 1 else 2, amrap)
                }
            }

            PercentageScheme.Texas -> {
                when (config.texasDay) {
                    TexasDayType.Volume -> List(5) { idx ->
                        PrescriptionRow(idx + 1, 900, 5, 2, false)
                    }
                    TexasDayType.Recovery -> List(2) { idx ->
                        PrescriptionRow(idx + 1, 800, 5, 4, false)
                    }
                    TexasDayType.Intensity -> listOf(
                        PrescriptionRow(1, 1000, 5, 1, true),
                    )
                }
            }

            PercentageScheme.Madcow -> madcowRows.mapIndexed { idx, (p, r, amrap) ->
                PrescriptionRow(idx + 1, p, r, 2, amrap)
            }

            PercentageScheme.Gvt -> List(10) { idx ->
                PrescriptionRow(idx + 1, 600, 10, 2, false)
            }

            PercentageScheme.Rippler -> {
                val rows = if (config.isT2 && config.scheme.supportsT2) ripplerT2Rows else ripplerWaves[(w - 1) % ripplerWaves.size]
                rows.mapIndexed { idx, (p, r, amrap) ->
                    PrescriptionRow(idx + 1, p, r, if (amrap) 1 else 2, amrap)
                }
            }

            PercentageScheme.JackedAndTan -> {
                val rows = if (config.isT2) jtT2Rows else jtT1Rows
                rows.mapIndexed { idx, (p, r, amrap) ->
                    PrescriptionRow(idx + 1, p, r, if (amrap) 1 else 2, amrap)
                }
            }
        }
    }

    /**
     * Resolves exact inventory-rounded working targets (never rounds above ceiling).
     */
    fun resolveTargets(
        config: PercentageSchemeConfig,
        availableLoads: List<Int>,
    ): List<ResolvedSchemeSet> {
        val basis = config.basisLbs.coerceAtLeast(1)
        val safeStock = availableLoads.ifEmpty { (5..800 step 5).toList() }
        return compileRows(config).map { row ->
            val ceiling = floor(basis * row.permille / 1000.0).toInt()
            val rounded = RewriteEngineRules.loadAtOrBelow(safeStock, ceiling)
                ?: RewriteEngineRules.loadAtOrBelow(safeStock, basis)
                ?: safeStock.first()
            ResolvedSchemeSet(
                position = row.position,
                weightLbs = rounded,
                reps = row.reps,
                rir = row.rir,
                permille = row.permille,
                amrap = row.amrap,
                isDeload = row.isDeload,
            )
        }
    }

    // --- strength-intensity-curve.mjs ---

    /**
     * Computes rep/RIR trajectory across a multi-week strength block.
     * Peak final week intentionally tapers (4 RIR) to express readiness without extra fatigue.
     */
    fun compileStrengthCurve(
        phase: StrengthCurvePhase,
        week: Int,
        weeks: Int,
        exposure: StrengthCurveExposure = StrengthCurveExposure.Heavy,
        minimumReps: Int = 1,
    ): IntensityCurveTarget {
        val safeWeeks = weeks.coerceIn(2, 104)
        val safeWeek = week.coerceIn(1, safeWeeks)
        val taper = phase == StrengthCurvePhase.Peak && safeWeek == safeWeeks
        val n = if (phase == StrengthCurvePhase.Peak) max(1, safeWeeks - 1) else safeWeeks
        val i = (safeWeek - 1).coerceAtMost(n - 1)
        fun lerp(a: Int, b: Int): Int = if (n == 1) b else ((a * (n - 1 - i) + b * i).toFloat() / (n - 1)).roundToInt()

        val bounds = when (phase) {
            StrengthCurvePhase.StrengthAccumulation -> intArrayOf(5, 3, 6, 4, 3, 2)
            StrengthCurvePhase.Intensification -> intArrayOf(4, 2, 5, 3, 3, 2)
            StrengthCurvePhase.Peak -> intArrayOf(2, 1, 3, 2, 2, 2)
        }
        val offset = exposure.offset
        val topReps = max(minimumReps, lerp(bounds[0], bounds[1]) + offset)
        val backoffReps = max(minimumReps, lerp(bounds[2], bounds[3]) + offset)
        val topRir = if (taper) 4 else minOf(4, lerp(bounds[4], bounds[5]) + offset)
        val stage = when {
            taper -> "Taper"
            phase == StrengthCurvePhase.StrengthAccumulation -> "Accumulation"
            else -> "Intensification"
        }
        return IntensityCurveTarget(stage, topReps, backoffReps, topRir, minOf(5, topRir + 1))
    }

    // --- Scheme-specific progression review (all mayAutoApply = false) ---

    fun reviewSchemeExposure(
        config: PercentageSchemeConfig,
        exercise: WorkoutExercise,
        availableLoads: List<Int>,
    ): SchemeReview? {
        val targets = resolveTargets(config, availableLoads)
        val working = exercise.sets.filter { it.type.countsTowardProgression }
        if (working.isEmpty()) return null
        val logged = working.filter { it.isLogged }
        if (logged.isEmpty()) return null

        val allLogged = logged.size >= targets.size.coerceAtMost(working.size)
        val basis = config.basisLbs
        val maxStep = minOf(10, floor(basis * 0.05).toInt().coerceAtLeast(5))

        return when (config.scheme) {
            PercentageScheme.Gzclp -> reviewGzclp(config, targets, working, availableLoads, allLogged)
            PercentageScheme.Nsuns -> reviewNsuns(config, targets, working, maxStep, allLogged)
            PercentageScheme.Madcow, PercentageScheme.Gvt -> reviewRampOrGvt(config, targets, working, allLogged)
            PercentageScheme.Texas -> reviewTexas(config, targets, working, availableLoads, allLogged)
            PercentageScheme.FiveThreeOne, PercentageScheme.FiveThreeOneBeg -> reviewFiveThreeOne(config, targets, working, maxStep, allLogged)
            PercentageScheme.Rippler, PercentageScheme.JackedAndTan -> reviewWaveScheme(config, targets, working, availableLoads, allLogged)
        }
    }

    private fun reviewGzclp(
        config: PercentageSchemeConfig,
        targets: List<ResolvedSchemeSet>,
        working: List<ExerciseSet>,
        availableLoads: List<Int>,
        allLogged: Boolean,
    ): SchemeReview {
        val stage = config.safeStage
        val basis = config.basisLbs
        val logged = working.filter { it.isLogged }
        val misses = logged.filterIndexed { idx, set ->
            val targetReps = targets.getOrNull(idx)?.reps ?: (4 - stage)
            set.reps < targetReps
        }
        val hardMisses = misses.isNotEmpty() && misses.all { it.rir <= 1 }
        if (hardMisses && stage < 3) {
            val nextStage = stage + 1
            val nextLabel = when (nextStage) {
                2 -> "6×2+"
                else -> "10×1+"
            }
            return SchemeReview(
                scheme = config.scheme,
                headline = "GZCLP Stage $stage → Stage $nextStage ($nextLabel)",
                detail = "${misses.size} hard miss(es) recorded at $basis lb. Advance to Stage $nextStage at the same load next session.",
                actionLabel = "Move to S$nextStage",
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
                previousStage = stage,
                proposedStage = nextStage,
                tone = AdviceTone.Amber,
            )
        }
        if (stage == 3 && allLogged && logged.any { it.rir < (targets.firstOrNull()?.rir ?: 2) }) {
            val estimates = logged.mapNotNull { RewriteEngineRules.estimateStrengthNumerator(it.weightLbs, it.reps, it.rir) }
            val ceiling = floor(basis * 0.85).toInt()
            val resetLoad = RewriteEngineRules.loadAtOrBelow(availableLoads, ceiling)
                ?.takeIf { it in (floor(basis * 0.70).toInt())..(floor(basis * 0.90).toInt()) }
                ?: ((floor(basis * 0.85).toInt() / 5) * 5).coerceAtLeast(45)
            val safeNote = if (estimates.isNotEmpty() && resetLoad * 35 <= estimates.min()) {
                "Verified conservative reset (~85%) supported by your singles."
            } else {
                "Conservative Stage 1 reset (~85% of $basis lb) to rebuild clean 5×3+ volume."
            }
            return SchemeReview(
                scheme = config.scheme,
                headline = "Tough 10×1+ singles · reset option available",
                detail = safeNote,
                actionLabel = "Reset S1 · $resetLoad lb",
                previousBasisLbs = basis,
                proposedBasisLbs = resetLoad,
                previousStage = 3,
                proposedStage = 1,
                tone = AdviceTone.Amber,
            )
        }
        if (!allLogged) {
            return SchemeReview(
                scheme = config.scheme,
                headline = "GZCLP S$stage in progress (${logged.size}/${targets.size})",
                detail = "Complete all ${targets.size} prescribed sets at $basis lb before reviewing load advancement.",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
                previousStage = stage,
                proposedStage = stage,
            )
        }
        val effortShort = logged.zip(targets).any { (set, t) -> set.rir < t.rir }
        if (effortShort) {
            return SchemeReview(
                scheme = config.scheme,
                headline = "GZCLP S$stage · hold $basis lb",
                detail = "All reps cleared, but RIR dipped below target reserve. Repeat $basis lb before adding load.",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
                previousStage = stage,
                proposedStage = stage,
            )
        }
        val nextLoad = RewriteEngineRules.nextLoadAbove(availableLoads, basis)
        val boundedStep = minOf(10, floor(basis * 0.05).toInt().coerceAtLeast(5))
        val estimates = logged.zip(targets).map { (s, t) ->
            RewriteEngineRules.estimateStrengthNumerator(s.weightLbs, s.reps, s.rir) to t
        }
        val cap = if (estimates.any { it.first == null }) null else estimates.minOfOrNull { (n, t) ->
            (n!! / (30 + t.reps + t.rir))
        }
        val earned = nextLoad != null && nextLoad <= basis + boundedStep && cap != null && nextLoad <= cap
        return if (earned) {
            SchemeReview(
                scheme = config.scheme,
                headline = "GZCLP earned · $basis → $nextLoad lb",
                detail = "All Stage $stage sets hit reps & reserve with capacity to support $nextLoad lb.",
                actionLabel = "Apply $nextLoad lb",
                previousBasisLbs = basis,
                proposedBasisLbs = nextLoad!!,
                previousStage = stage,
                proposedStage = stage,
                tone = AdviceTone.Positive,
            )
        } else {
            SchemeReview(
                scheme = config.scheme,
                headline = "GZCLP S$stage · hold $basis lb",
                detail = "Completed all sets cleanly; stay at $basis lb until effort reserve supports the next inventory jump.",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
                previousStage = stage,
                proposedStage = stage,
            )
        }
    }

    private fun reviewNsuns(
        config: PercentageSchemeConfig,
        targets: List<ResolvedSchemeSet>,
        working: List<ExerciseSet>,
        maxStep: Int,
        allLogged: Boolean,
    ): SchemeReview {
        val basis = config.basisLbs
        val topSet = working.getOrNull(2)
        if (topSet == null || !topSet.isLogged) {
            return SchemeReview(
                scheme = config.scheme,
                headline = "nSuns · log set 3 (95% 1+) to evaluate TM",
                detail = "Position 3 is your strength test; position 9 is back-off volume only.",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
            )
        }
        val numerator = RewriteEngineRules.estimateStrengthNumerator(topSet.weightLbs, topSet.reps, topSet.rir)
        val capTm = numerator?.let { floor(it * 90.0 / 3000.0).toInt() }
        val step = 5.coerceAtMost(maxStep)
        val proposedTm = basis + step
        val failedMin = working.zip(targets).any { (s, t) -> s.isLogged && s.reps < t.reps }
        val effortShort = working.zip(targets).any { (s, t) -> s.isLogged && s.rir < t.rir }
        return when {
            failedMin -> SchemeReview(
                scheme = config.scheme,
                headline = "nSuns · missed minimum reps",
                detail = "Hold or reassess TM ($basis lb) before advancing.",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
                tone = AdviceTone.Amber,
            )
            topSet.reps < 3 -> SchemeReview(
                scheme = config.scheme,
                headline = "nSuns · hold TM at $basis lb",
                detail = "Top 1+ set logged ${topSet.reps} rep(s); hit ≥ 3 clean reps at target reserve to earn a TM bump.",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
            )
            !allLogged -> SchemeReview(
                scheme = config.scheme,
                headline = "nSuns · finish back-offs (${working.count { it.isLogged }}/${targets.size})",
                detail = "Top set looks strong (${topSet.reps} reps). Finish the pyramid to confirm TM bump.",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
            )
            effortShort -> SchemeReview(
                scheme = config.scheme,
                headline = "nSuns · hold TM at $basis lb",
                detail = "One or more sets fell below target RIR reserve. Repeat TM $basis lb.",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
            )
            capTm != null && proposedTm <= capTm -> SchemeReview(
                scheme = config.scheme,
                headline = "nSuns TM earned · $basis → $proposedTm lb",
                detail = "95% 1+ set (${topSet.reps} @ ${topSet.rir} RIR) supports a TM cap of $capTm lb.",
                actionLabel = "Bump TM → $proposedTm lb",
                previousBasisLbs = basis,
                proposedBasisLbs = proposedTm,
                tone = AdviceTone.Positive,
            )
            else -> SchemeReview(
                scheme = config.scheme,
                headline = "nSuns · hold TM at $basis lb",
                detail = "Reliable 90% TM capacity (${capTm ?: basis} lb) doesn't yet clear $proposedTm lb.",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
            )
        }
    }

    private fun reviewRampOrGvt(
        config: PercentageSchemeConfig,
        targets: List<ResolvedSchemeSet>,
        working: List<ExerciseSet>,
        allLogged: Boolean,
    ): SchemeReview {
        val basis = config.basisLbs
        val isGvt = config.scheme == PercentageScheme.Gvt
        val logged = working.filter { it.isLogged }
        if (!allLogged) {
            return SchemeReview(
                scheme = config.scheme,
                headline = "${config.scheme.shortTitle} · ${logged.size}/${targets.size} sets logged",
                detail = if (isGvt) "Progresses on complete 10×10 volume with ≥ 3 RIR — never high-rep e1RM." else "Every ramp set must clear reps and target reserve.",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
            )
        }
        val missedReps = logged.zip(targets).any { (s, t) -> s.reps < t.reps }
        val requiredExtraRir = if (isGvt) 1 else 0
        val effortOk = logged.zip(targets).all { (s, t) -> s.rir >= t.rir + requiredExtraRir }
        val maxPct = if (isGvt) 0.05 else 0.025
        val step = minOf(10, floor(basis * maxPct).toInt().coerceAtLeast(5))
        val nextBasis = basis + step
        return when {
            missedReps -> SchemeReview(
                scheme = config.scheme,
                headline = "${config.scheme.shortTitle} · hold $basis lb",
                detail = "Missed target reps on one or more sets. Rebuild at $basis lb next exposure.",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
                tone = AdviceTone.Amber,
            )
            !effortOk -> SchemeReview(
                scheme = config.scheme,
                headline = "${config.scheme.shortTitle} · hold $basis lb",
                detail = if (isGvt) "GVT needs all 10×10 sets finished with ≥ 3 RIR reserve before raising 1RM basis." else "Reserve dipped below target on the ramp; repeat $basis lb.",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
            )
            else -> SchemeReview(
                scheme = config.scheme,
                headline = "${config.scheme.shortTitle} earned · $basis → $nextBasis lb",
                detail = if (isGvt) "All 10×10 sets cleared with ≥ 3 RIR reserve." else "All 5 ramp sets cleared reps & effort capacity.",
                actionLabel = "Apply $nextBasis lb",
                previousBasisLbs = basis,
                proposedBasisLbs = nextBasis,
                tone = AdviceTone.Positive,
            )
        }
    }

    private fun reviewTexas(
        config: PercentageSchemeConfig,
        targets: List<ResolvedSchemeSet>,
        working: List<ExerciseSet>,
        availableLoads: List<Int>,
        allLogged: Boolean,
    ): SchemeReview {
        val basis = config.basisLbs
        val logged = working.filter { it.isLogged }
        if (!allLogged) {
            return SchemeReview(
                scheme = config.scheme,
                headline = "Texas ${config.texasDay.shortLabel} · ${logged.size}/${targets.size} sets logged",
                detail = "Volume (5×5 @ 90%), Recovery (2×5 @ 80%), and Intensity (1×5+ @ 100%) share one working weight basis ($basis lb).",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
            )
        }
        val clean = logged.zip(targets).all { (s, t) -> s.reps >= t.reps && s.rir >= t.rir }
        val next = RewriteEngineRules.nextLoadAbove(availableLoads, basis)
            ?.takeIf { it <= basis + 10 }
        return if (clean && config.texasDay == TexasDayType.Intensity && next != null) {
            SchemeReview(
                scheme = config.scheme,
                headline = "Texas Intensity cleared · $basis → $next lb",
                detail = "Top 5+ set cleared at target reserve. Ready to bump shared working weight to $next lb next week.",
                actionLabel = "Bump to $next lb",
                previousBasisLbs = basis,
                proposedBasisLbs = next,
                tone = AdviceTone.Positive,
            )
        } else {
            SchemeReview(
                scheme = config.scheme,
                headline = "Texas ${config.texasDay.shortLabel} ${if (clean) "complete" else "hold"}",
                detail = if (clean) "Shared basis stays $basis lb until Intensity Day clears." else "RIR or reps fell short; keep shared basis at $basis lb.",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
            )
        }
    }

    private fun reviewFiveThreeOne(
        config: PercentageSchemeConfig,
        targets: List<ResolvedSchemeSet>,
        working: List<ExerciseSet>,
        maxStep: Int,
        allLogged: Boolean,
    ): SchemeReview {
        val basis = config.basisLbs
        val week = config.safeWeek
        val logged = working.filter { it.isLogged }
        if (!allLogged) {
            return SchemeReview(
                scheme = config.scheme,
                headline = "${config.scheme.shortTitle} W$week · ${logged.size}/${targets.size} sets logged",
                detail = if (week == 4) "Deload week (40/50/60% × 5) — focus on crisp bar speed." else "Complete all sets in Week $week to advance the 4-week wave.",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
            )
        }
        if (week < 4) {
            val nextW = week + 1
            return SchemeReview(
                scheme = config.scheme,
                headline = "Week $week complete · advance to Week $nextW",
                detail = "TM stays steady at $basis lb across the 4-week cycle; renew TM after Week 4 deload.",
                actionLabel = "Advance to W$nextW",
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
                nextWeek = nextW,
                tone = AdviceTone.Positive,
            )
        }
        val bump = 5.coerceAtMost(maxStep)
        return SchemeReview(
            scheme = config.scheme,
            headline = "4-week cycle done · renew TM $basis → ${basis + bump} lb",
            detail = "Bounded TM renewal (+$bump lb, ≤ 5% cap). Review and restart at Week 1.",
            actionLabel = "W1 · TM ${basis + bump} lb",
            previousBasisLbs = basis,
            proposedBasisLbs = basis + bump,
            nextWeek = 1,
            tone = AdviceTone.Positive,
        )
    }

    private fun reviewWaveScheme(
        config: PercentageSchemeConfig,
        targets: List<ResolvedSchemeSet>,
        working: List<ExerciseSet>,
        availableLoads: List<Int>,
        allLogged: Boolean,
    ): SchemeReview {
        val basis = config.basisLbs
        val week = config.safeWeek
        val logged = working.filter { it.isLogged }
        if (!allLogged) {
            return SchemeReview(
                scheme = config.scheme,
                headline = "${config.scheme.shortTitle} W$week · ${logged.size}/${targets.size} sets logged",
                detail = "Complete every ordered wave exposure before changing the TM basis.",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
            )
        }
        val clean = logged.zip(targets).all { (s, t) -> s.reps >= t.reps && s.rir >= t.rir }
        if (!clean) {
            return SchemeReview(
                scheme = config.scheme,
                headline = "${config.scheme.shortTitle} W$week · review missed target",
                detail = "Waves never auto-advance past missed or skipped work. Hold TM at $basis lb.",
                actionLabel = null,
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
                tone = AdviceTone.Amber,
            )
        }
        return if (week < config.scheme.maxWeeks) {
            SchemeReview(
                scheme = config.scheme,
                headline = "Wave W$week cleared · next is W${week + 1}",
                detail = "Keep TM steady at $basis lb until the full wave concludes.",
                actionLabel = "Advance to W${week + 1}",
                previousBasisLbs = basis,
                proposedBasisLbs = basis,
                nextWeek = week + 1,
                tone = AdviceTone.Positive,
            )
        } else {
            val nextTm = RewriteEngineRules.nextLoadAbove(availableLoads, basis)
                ?.takeIf { it * 100 <= basis * 105 }
                ?: basis
            val action = if (nextTm > basis) "New cycle · $nextTm lb" else "Restart W1"
            SchemeReview(
                scheme = config.scheme,
                headline = if (nextTm > basis) "Wave complete · TM $basis → $nextTm lb" else "Wave complete · hold TM $basis lb",
                detail = "Full wave verified. Bounded to at most +5% inventory increment per completed wave.",
                actionLabel = action,
                previousBasisLbs = basis,
                proposedBasisLbs = nextTm,
                nextWeek = 1,
                tone = AdviceTone.Positive,
            )
        }
    }
}

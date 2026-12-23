// Pursuit Iron — model/CoachGuardrails.kt
//
// Screen-side coaching guardrails: coarse-load rep flex, short-session trimming,
// injury overlap, readiness and deload protection. Every result is advisory and
// needs the lifter's opt-in.
//
// STATUS: unverified approximation of the rewrite-engine modules named below.
// It has never been run against their fixtures. Replace each call with the :engine
// owner listed in native/ENGINE-MAP.md; do not extend it.

package io.github.extracteddeath.pursuitiron.model

import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/**
 * Screen-side re-implementation (not parity tested) of Wave 3 coaching, receipt, and guardrail rules from
 * rewrite-engine/:
 * - rep-flex.mjs (coarse-load accessory bridge when next plate/DB jump is too large)
 * - short-session.mjs (time-budget session trimmer protecting primary/scheme work)
 * - injury-adjustment.mjs (active injury overlap detection & safe review actions)
 * - session-readiness.mjs (mood/injury/hard-set overlap readiness signals)
 * - coach-assessment.mjs (broad-fatigue vs single-lift deload protection)
 *
 * Every recommendation is strictly advisory (mayAutoApply = false) — the UI always
 * requires explicit user opt-in with Undo support.
 */
object CoachGuardrails {

    // --- rep-flex.mjs (coarse-load-bridge-v1) ---

    enum class RepFlexKind {
        CapacitySupportedIncrement,
        BuildAboveRange,
        EnterBelowRange,
    }

    data class RepFlexBridge(
        val kind: RepFlexKind,
        val targetLoadLbs: Int,
        val targetReps: Int,
        val nominalMinReps: Int,
        val nominalMaxReps: Int,
        val badge: String,
        val headline: String,
        val detail: String,
    )

    /**
     * Accessory-only coarse load bridge for non-barbell lifts when the next available
     * dumbbell/machine jump is too large (capped at <= 120% of baseline load).
     */
    fun reviewRepFlexBridge(
        exercise: WorkoutExercise,
        availableLoads: List<Int>,
        nominalMinReps: Int,
        nominalMaxReps: Int,
        targetRir: Int,
    ): RepFlexBridge? {
        if (exercise.usesBarbell || nominalMinReps < 6 || nominalMaxReps > 20 || targetRir < 1) return null
        val working = exercise.sets.filter { it.type.countsTowardProgression && it.weightLbs > 0 }
        if (working.isEmpty()) return null
        val loads = working.map { it.weightLbs }.distinct()
        if (loads.size != 1) return null
        val baseline = loads.first()
        val observed = working.filter { it.isLogged }
        val basisSets = observed.ifEmpty { working }
        if (basisSets.any { it.reps < nominalMaxReps || it.rir < targetRir || it.reps + it.rir > 30 }) return null

        val next = RewriteEngineRules.nextLoadAbove(availableLoads, baseline) ?: return null
        if (next <= baseline || next * 100 > baseline * 120) return null

        val flexMin = max(5, nominalMinReps - 2)
        val flexMax = min(23, nominalMaxReps + 3)
        val weakestReps = basisSets.minOf { it.reps }
        val minCapacityNumerator = basisSets.minOf { baseline * (30 + it.reps + it.rir) }
        val repsAtNext = floor(minCapacityNumerator.toDouble() / next.toDouble()).toInt() - 30 - targetRir

        // Normal jump already fits nominal range — no bridge needed
        if (repsAtNext >= nominalMinReps) return null

        // Option 1: Build +1 rep above nominal ceiling before jumping (if ceiling makes next reachable)
        if (weakestReps < flexMax) {
            val bestPossibleNumerator = baseline * (30 + flexMax + targetRir)
            val reachableAtNext = floor(bestPossibleNumerator.toDouble() / next.toDouble()).toInt() - 30 - targetRir
            if (reachableAtNext >= flexMin) {
                val targetReps = weakestReps + 1
                return RepFlexBridge(
                    kind = RepFlexKind.BuildAboveRange,
                    targetLoadLbs = baseline,
                    targetReps = targetReps,
                    nominalMinReps = nominalMinReps,
                    nominalMaxReps = nominalMaxReps,
                    badge = "BRIDGE $targetReps",
                    headline = "Coarse jump ($baseline → $next lb) · build to $targetReps reps",
                    detail = "Next rack step (+${next - baseline} lb) would drop reps below $nominalMinReps. Push to $targetReps clean reps at $baseline lb first to bridge smoothly.",
                )
            }
        }

        // Option 2: Enter the heavier weight slightly below nominal range and climb back in
        if (repsAtNext in flexMin until nominalMinReps) {
            return RepFlexBridge(
                kind = RepFlexKind.EnterBelowRange,
                targetLoadLbs = next,
                targetReps = repsAtNext,
                nominalMinReps = nominalMinReps,
                nominalMaxReps = nominalMaxReps,
                badge = "BRIDGE ${next}×$repsAtNext",
                headline = "Bridge to $next lb at $repsAtNext reps",
                detail = "Capacity supports $next lb × $repsAtNext at $targetRir RIR. Enter temporarily below $nominalMinReps reps and rebuild into $nominalMinReps–$nominalMaxReps.",
            )
        }
        return null
    }

    // --- short-session.mjs (short-session-v1) ---

    enum class ShortSessionReason(val label: String) {
        Protected("Protected"),
        Focused("Focused"),
        Ordinary("Trimmed"),
    }

    data class ShortSessionSelection(
        val exerciseId: String,
        val exerciseName: String,
        val plannedSets: Int,
        val selectedSets: Int,
        val reason: ShortSessionReason,
    ) {
        val omittedSets: Int get() = (plannedSets - selectedSets).coerceAtLeast(0)
    }

    data class ShortSessionPlan(
        val maximumMinutes: Int,
        val originalSeconds: Int,
        val estimatedSeconds: Int,
        val omittedSets: Int,
        val protectedCount: Int,
        val selections: List<ShortSessionSelection>,
        val exceedsBudgetWithProtectedOnly: Boolean,
        val mayAutoApply: Boolean = false,
    ) {
        val originalMinutes: Int get() = ceil(originalSeconds / 60.0).toInt()
        val estimatedMinutes: Int get() = ceil(estimatedSeconds / 60.0).toInt()
    }

    private fun estimateExerciseCostSeconds(ex: WorkoutExercise, setCount: Int): Int {
        if (setCount <= 0) return 0
        val setupSeconds = if (ex.usesBarbell) 120 else 60
        val activeSeconds = if (ex.usesBarbell) 45 else 40
        val restSeconds = ex.defaultRestSeconds.coerceIn(45, 300)
        return setupSeconds + setCount * activeSeconds + (setCount - 1) * restSeconds
    }

    private fun isProtectedForShortSession(ex: WorkoutExercise, index: Int): Boolean {
        return index == 0 ||
            RewriteEngineRules.isPrimaryCompound(ex) ||
            ex.percentageScheme != null ||
            ex.progressionType == ProgressionMethod.WaveLoading ||
            ex.sets.any { it.type == SetType.DropSet || it.type == SetType.MyoReps || it.type == SetType.RestPause }
    }

    /**
     * Conservative serial time-budget trimmer (matches short-session.mjs).
     * Preserves primary compounds, active percentage schemes, and wave/intensity lifts first;
     * keeps at least a 2-set floor on retained accessories before omitting any exercise.
     */
    fun reviewShortSession(
        exercises: List<WorkoutExercise>,
        maximumMinutes: Int,
        overheadSeconds: Int = 240,
    ): ShortSessionPlan {
        val safeMaxMin = maximumMinutes.coerceIn(15, 150)
        val capSeconds = safeMaxMin * 60
        data class MutableRow(
            val index: Int,
            val ex: WorkoutExercise,
            val workingCount: Int,
            val loggedCount: Int,
            val fixed: Boolean,
            val floor: Int,
            var selected: Int,
        )

        val rows = exercises.mapIndexed { idx, ex ->
            val working = ex.sets.filter { it.type.countsTowardProgression }
            val count = working.size.coerceAtLeast(1)
            val logged = working.count { it.isLogged }
            val fixed = isProtectedForShortSession(ex, idx) || logged > 0
            val floor = max(logged, min(2, count))
            MutableRow(
                index = idx,
                ex = ex,
                workingCount = count,
                loggedCount = logged,
                fixed = fixed,
                floor = floor,
                selected = if (fixed) count else 0,
            )
        }

        val originalSeconds = overheadSeconds + rows.sumOf { estimateExerciseCostSeconds(it.ex, it.workingCount) }
        fun currentSeconds(): Int = overheadSeconds + rows.sumOf { estimateExerciseCostSeconds(it.ex, it.selected) }

        val protectedExceeds = currentSeconds() > capSeconds
        val flexible = rows.filter { !it.fixed }.sortedWith(
            compareByDescending<MutableRow> { it.ex.category in setOf(ExerciseCategory.Chest, ExerciseCategory.Back, ExerciseCategory.Legs) }
                .thenBy { it.index },
        )

        // First pass: give each flexible lift its productive 2-set floor if it fits
        for (row in flexible) {
            row.selected = row.floor
            if (currentSeconds() > capSeconds) {
                row.selected = 0
            }
        }

        // Second pass: top up retained lifts toward their full planned sets
        for (row in flexible) {
            while (row.selected > 0 && row.selected < row.workingCount) {
                row.selected++
                if (currentSeconds() > capSeconds) {
                    row.selected--
                    break
                }
            }
        }

        val selections = rows.map { row ->
            ShortSessionSelection(
                exerciseId = row.ex.id,
                exerciseName = row.ex.name,
                plannedSets = row.workingCount,
                selectedSets = row.selected,
                reason = if (row.fixed) ShortSessionReason.Protected else ShortSessionReason.Ordinary,
            )
        }

        return ShortSessionPlan(
            maximumMinutes = safeMaxMin,
            originalSeconds = originalSeconds,
            estimatedSeconds = currentSeconds(),
            omittedSets = selections.sumOf { it.omittedSets },
            protectedCount = rows.count { it.fixed },
            selections = selections,
            exceedsBudgetWithProtectedOnly = protectedExceeds,
        )
    }

    // --- injury-adjustment.mjs (injury-adjustment-v1) ---

    enum class InjuryImpact(val label: String) {
        Monitor("Monitor"),
        LightenLoad("Lighten −10%"),
        SwapRecommended("Swap advised"),
    }

    data class InjuryRestrictionAdvice(
        val injuryLocation: String,
        val severity: String,
        val impact: InjuryImpact,
        val proposedWeightLbs: Int?,
        val headline: String,
        val detail: String,
        val mayAutoApply: Boolean = false,
    )

    private val injuryMuscleKeywords: Map<String, List<String>> = mapOf(
        "shoulder" to listOf("shoulder", "delt", "chest", "pec", "tricep", "overhead", "press", "fly", "dip", "bench"),
        "rotator" to listOf("shoulder", "delt", "chest", "pec", "overhead", "press", "fly", "bench"),
        "elbow" to listOf("tricep", "bicep", "forearm", "curl", "extension", "press", "row", "pull"),
        "wrist" to listOf("forearm", "wrist", "curl", "press", "bench", "push"),
        "knee" to listOf("quad", "knee", "squat", "lunge", "leg press", "leg extension", "split squat"),
        "low back" to listOf("lower back", "erector", "spine", "deadlift", "squat", "row", "rdl", "good morning"),
        "lower back" to listOf("lower back", "erector", "spine", "deadlift", "squat", "row", "rdl", "good morning"),
        "back" to listOf("lower back", "erector", "deadlift", "squat", "row"),
        "hip" to listOf("hip", "glute", "adductor", "squat", "lunge", "deadlift", "rdl"),
        "hamstring" to listOf("hamstring", "rdl", "deadlift", "leg curl"),
        "neck" to listOf("trap", "shrug", "overhead", "squat"),
    )

    fun reviewInjuryRestriction(
        exercise: WorkoutExercise,
        activeInjuries: List<InjuryEntry>,
        availableLoads: List<Int>,
    ): InjuryRestrictionAdvice? {
        val active = activeInjuries.filter { it.isActive }
        if (active.isEmpty()) return null

        val exerciseCorpus = buildString {
            append(exercise.name).append(' ')
            append(exercise.primaryMuscles.joinToString(" ")).append(' ')
            append(exercise.secondaryMuscles.joinToString(" ")).append(' ')
            append(exercise.pattern?.label.orEmpty())
        }.lowercase()

        for (injury in active) {
            val loc = injury.location.lowercase()
            val keywords = injuryMuscleKeywords.entries
                .firstOrNull { loc.contains(it.key) }
                ?.value
                ?: listOf(loc)

            val overlaps = keywords.any { kw -> exerciseCorpus.contains(kw) }
            if (!overlaps) continue

            val sevLower = injury.severity.lowercase()
            val isSevere = sevLower.contains("high") || sevLower.contains("severe") || sevLower.contains("sharp") || sevLower.contains("acute")
            val isModerate = sevLower.contains("mod") || sevLower.contains("flare") || sevLower.contains("2") || sevLower.contains("3")

            val firstPendingLoad = exercise.sets
                .firstOrNull { !it.isLogged && it.type.countsTowardProgression && it.weightLbs > 0 }
                ?.weightLbs
            val lightenedLoad = firstPendingLoad?.let { current ->
                RewriteEngineRules.loadAtOrBelow(availableLoads, floor(current * 0.90).toInt())
                    ?.takeIf { it in 5 until current }
            }

            return when {
                isSevere -> InjuryRestrictionAdvice(
                    injuryLocation = injury.location,
                    severity = injury.severity,
                    impact = InjuryImpact.SwapRecommended,
                    proposedWeightLbs = lightenedLoad,
                    headline = "${injury.location} guard · swap or pause lift",
                    detail = "Active ${injury.severity.lowercase()} entry overlaps ${exercise.name}. Prefer a pain-free variation today.",
                )
                isModerate && lightenedLoad != null -> InjuryRestrictionAdvice(
                    injuryLocation = injury.location,
                    severity = injury.severity,
                    impact = InjuryImpact.LightenLoad,
                    proposedWeightLbs = lightenedLoad,
                    headline = "${injury.location} guard · trim load to $lightenedLoad lb?",
                    detail = "Active ${injury.severity.lowercase()} entry overlaps this pattern. Lightening ~10% reduces joint stress without skipping the slot.",
                )
                else -> InjuryRestrictionAdvice(
                    injuryLocation = injury.location,
                    severity = injury.severity,
                    impact = InjuryImpact.Monitor,
                    proposedWeightLbs = lightenedLoad,
                    headline = "${injury.location} watch · stay pain-free",
                    detail = "Keep control through the stretched range and stop immediately if discomfort rises.",
                )
            }
        }
        return null
    }

    // --- session-readiness.mjs & coach-assessment.mjs ---

    enum class ReadinessSignalKind {
        BeatUpMood,
        OverlappingHardSets,
        ActiveInjuryOverlap,
    }

    data class ReadinessSignal(
        val kind: ReadinessSignalKind,
        val headline: String,
        val detail: String,
        val proposedRirBuffer: Int = 0,
    )

    data class ReadinessAssessment(
        val reviewRequired: Boolean,
        val signals: List<ReadinessSignal>,
        val primaryRecommendation: String?,
        val recommendedRirBuffer: Int,
        val mayAutoApply: Boolean = false,
    )

    /**
     * Evaluates session readiness signals (matches session-readiness.mjs & coach-assessment.mjs).
     * Never auto-mutates targets — surfaces a calm opt-in +1 RIR buffer on secondary work.
     */
    fun reviewSessionReadiness(
        mood: ReadinessMood,
        exercises: List<WorkoutExercise>,
        activeInjuries: List<InjuryEntry>,
    ): ReadinessAssessment {
        val signals = mutableListOf<ReadinessSignal>()

        if (mood == ReadinessMood.BeatUp) {
            signals += ReadinessSignal(
                kind = ReadinessSignalKind.BeatUpMood,
                headline = "Low readiness logged · +1 RIR buffer?",
                detail = "Leaving 1 extra rep in reserve on unlogged secondary sets keeps volume productive without digging a recovery hole.",
                proposedRirBuffer = 1,
            )
        }

        // Broad-fatigue signal (coach-assessment.mjs): requires >= 2 distinct lifts with hard misses
        val liftsWithHardMisses = exercises.count { ex ->
            val working = ex.sets.filter { it.type.countsTowardProgression && it.isLogged }
            working.any { set ->
                val floor = ProgressionEngine.parseRepFloor(set.targetLabel, set.reps)
                val effort = set.shownRir
                set.reps < floor && effort != null && effort <= set.targetRir
            }
        }
        if (liftsWithHardMisses >= 2) {
            signals += ReadinessSignal(
                kind = ReadinessSignalKind.OverlappingHardSets,
                headline = "Broad fatigue across $liftsWithHardMisses lifts",
                detail = "Multiple exercises fell short at target RIR (not just a single lift). Consider adding +1 RIR buffer or trimming accessories.",
                proposedRirBuffer = 1,
            )
        }

        val activeInjuryCount = activeInjuries.count { it.isActive }
        if (activeInjuryCount > 0) {
            signals += ReadinessSignal(
                kind = ReadinessSignalKind.ActiveInjuryOverlap,
                headline = "$activeInjuryCount active injury guard(s)",
                detail = "Overlapping movements show inline protection banners inside the logger.",
            )
        }

        val buffer = signals.maxOfOrNull { it.proposedRirBuffer } ?: 0
        return ReadinessAssessment(
            reviewRequired = signals.any { it.proposedRirBuffer > 0 },
            signals = signals,
            primaryRecommendation = signals.firstOrNull()?.headline,
            recommendedRirBuffer = buffer,
        )
    }
}

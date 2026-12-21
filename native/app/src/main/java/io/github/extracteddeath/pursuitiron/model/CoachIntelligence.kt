// Pursuit Iron — model/CoachIntelligence.kt
//
// Coach telemetry for the Coach screen: aggressiveness presets, lift signals,
// muscle readiness rows and the weekly proposal list.
//
// STATUS: reads PursuitSeedData, not the lifter's history. Display shapes stay;
// the numbers must come from :engine (coach-assessment, session-readiness) once
// history is persisted. See native/ENGINE-MAP.md.

package io.github.extracteddeath.pursuitiron.model

import kotlin.math.abs
import kotlin.math.roundToInt

enum class CoachAggressiveness(
    val label: String,
    val subtitle: String,
    val setBumpScale: Int,
    val progressionPctBoost: Float,
    val fatigueSensitivity: Float,
) {
    Conservative(
        label = "Conservative",
        subtitle = "Protect recovery; require stronger proof before adding sets",
        setBumpScale = 1,
        progressionPctBoost = 0.85f,
        fatigueSensitivity = 1.15f,
    ),
    Balanced(
        label = "Balanced",
        subtitle = "Evidence-first load bumps, MEV fills & smart deload timing",
        setBumpScale = 2,
        progressionPctBoost = 1.0f,
        fatigueSensitivity = 1.0f,
    ),
    Aggressive(
        label = "Aggressive",
        subtitle = "Push faster load jumps & prioritize lagging muscle volume",
        setBumpScale = 3,
        progressionPctBoost = 1.25f,
        fatigueSensitivity = 0.88f,
    ),
}

data class CoachProposalItem(
    val id: String,
    val ruleId: String,
    val badge: String,
    val title: String,
    val detail: String,
    val evidenceMetric: String,
    val impactLabel: String,
    val confidencePct: Int,
    val suppressedByRule: Boolean = false,
    val setDelta: Int = 0,
    val fatigueDeltaPct: Int = 0,
)

data class CoachLiftSignal(
    val id: String,
    val name: String,
    val currentE1rm: Int,
    val deltaLbs: Int,
    val deltaPct: Float,
    val sparkPoints: List<Float>,
    val statusLabel: String,
    val actionLabel: String,
    val reason: String,
    val confidencePct: Int,
    val rirReadout: String,
)

data class MuscleReadinessRow(
    val muscle: String,
    val directSets: Int,
    val mevTarget: Int,
    val deltaFromMev: Int,
    val proposedSetDelta: Int,
    val status: String,
)

data class CoachTelemetrySnapshot(
    val readinessScore: Int,
    val readinessLabel: String,
    val readinessSummary: String,
    val adherencePct: Int,
    val completedSetsTotal: Int,
    val plannedSetsTotal: Int,
    val avgRirDrift: Float,
    val rirSourceLabel: String,
    val bwDeltaLbs: Float,
    val bwAvgLbs: Float,
    val activeInjuriesCount: Int,
    val projectedE1rmGainPct: Float,
    val prCountThisBlock: Int,
    val hardMisses: Int,
    val fatigueRatio: Float,
    val proposals: List<CoachProposalItem>,
    val liftSignals: List<CoachLiftSignal>,
    val muscleBalances: List<MuscleReadinessRow>,
)

object CoachEngine {
    fun buildSnapshot(
        activeProgram: TrainingProgram,
        workoutExercises: List<WorkoutExercise>,
        bodyweightHistory: List<BodyweightEntry>,
        injuries: List<InjuryEntry>,
        coachRules: List<AutoCoachRule>,
        aggressiveness: CoachAggressiveness,
        keptExercises: Set<String>,
        manualEditsCount: Int,
        selectedWeek: Int,
        activeGymName: String,
        barbellWeightLbs: Int,
        coachSettings: CoachSettings = CoachSettings(),
    ): CoachTelemetrySnapshot {
        val ruleEnabled = { id: String -> coachRules.find { it.id == id }?.enabled ?: true }
        val activeInjuries = injuries.filter { it.isActive }

        // Adherence from block volume points W1-W5 + today's sets
        val volumePoints = PursuitSeedData.weeklyVolumePoints
        val loggedTodaySets = workoutExercises.flatMap { it.sets }.filter { it.isLogged }
        val plannedTotal = volumePoints.sumOf { it.plannedSets }
        val actualTotal = (volumePoints.sumOf { it.actualSets } + loggedTodaySets.size).coerceAtMost(plannedTotal + 24)
        val adherencePct = if (plannedTotal == 0) 100 else ((actualTotal.toFloat() / plannedTotal) * 100f).roundToInt().coerceIn(60, 105)

        // RIR drift: use real logged sets if present, otherwise block baseline (+1.2 in W5)
        val avgRirDrift = if (loggedTodaySets.isNotEmpty()) {
            loggedTodaySets.map { (it.rir - it.targetRir).toFloat() }.average().toFloat()
        } else {
            1.2f
        }
        val rirSource = if (loggedTodaySets.isNotEmpty()) {
            "${loggedTodaySets.size} live sets today"
        } else {
            "last 2 wks"
        }

        // Bodyweight trend
        val bwAvg = if (bodyweightHistory.isEmpty()) 180f else bodyweightHistory.map { it.weightLbs }.average().toFloat()
        val bwDelta = if (bodyweightHistory.size >= 2) {
            bodyweightHistory.last().weightLbs - bodyweightHistory.first().weightLbs
        } else 0f

        // Fatigue ratio from overreach weeks (W4-W5) + injury load + aggressiveness sensitivity
        val overreachPoints = volumePoints.takeLast(2)
        val baseFatigue = if (overreachPoints.isNotEmpty()) {
            overreachPoints.map { it.actualSets.toFloat() / it.plannedSets.coerceAtLeast(1) }.average().toFloat()
        } else 0.9f
        val fatigueRatio = (baseFatigue + activeInjuries.size * 0.05f - (avgRirDrift * 0.03f)).coerceIn(0.6f, 1.3f)
        val fatiguePct = (fatigueRatio * 100).roundToInt()
        val deloadTriggered = fatiguePct >= coachSettings.deloadFatigueThresholdPct

        val readinessRaw = (
            84f +
                (avgRirDrift * 4.5f) -
                (activeInjuries.size * 6.5f) -
                ((fatigueRatio - 0.92f).coerceAtLeast(0f) * 42f * aggressiveness.fatigueSensitivity)
            ).roundToInt().coerceIn(42, 98)

        val readinessLabel = when {
            deloadTriggered && readinessRaw < 74 -> "Deload triggered"
            readinessRaw >= 84 -> "Primed"
            readinessRaw >= 72 -> "Productive"
            readinessRaw >= 60 -> "Fatigue building"
            else -> "Deload ready"
        }
        val readinessSummary = when {
            deloadTriggered ->
                "Fatigue ($fatiguePct%) crossed your ${coachSettings.deloadFatigueThresholdPct}% threshold — recommending a ${coachSettings.deloadStyle.label.lowercase()} deload."
            activeInjuries.isNotEmpty() && readinessRaw < 78 ->
                "Performance is up, but ${activeInjuries.first().location.lowercase()} and W${selectedWeek} volume warrant a lighter transition week."
            avgRirDrift >= 0.8f ->
                "You are finishing sets +${"%.1f".format(avgRirDrift)} RIR easier than goal — clear headroom for heavier top sets (${activeProgram.constraints.sessionBounds.label})."
            avgRirDrift <= -0.5f ->
                "Sets are running harder than target (${"%.1f".format(avgRirDrift)} RIR). Hold loads and trim marginal volume."
            else ->
                "Adherence ($adherencePct%) and effort accuracy are locked in. Ready to advance on schedule."
        }

        val volumeFactor = if (activeProgram.constraints.volumeStyle == TrainingVolume.Minimalist) 0.9f else 1.0f
        val projectedGainPct = ((2.4f + (avgRirDrift.coerceAtLeast(0f) * 0.7f)) * aggressiveness.progressionPctBoost * volumeFactor)

        // Per-lift signals combining trends + live logged sets + active injuries
        val stallTrigger = coachSettings.stallExposureTrigger.coerceIn(2, 5)
        val liftSignals = PursuitSeedData.liftTrends.map { trend ->
            val first = trend.points.firstOrNull() ?: trend.e1rm.toFloat()
            val last = trend.points.lastOrNull() ?: trend.e1rm.toFloat()
            val deltaLbs = (last - first).roundToInt()
            val deltaPct = if (first > 0f) ((last - first) / first) * 100f else 0f
            val liveEx = workoutExercises.find { it.name.equals(trend.name, ignoreCase = true) }
            val liveLogged = liveEx?.sets?.filter { it.isLogged }.orEmpty()
            val liveDrift = if (liveLogged.isNotEmpty()) liveLogged.map { it.rir - it.targetRir }.average() else null
            val hasInjuryFlag = activeInjuries.any {
                (it.location.contains("knee", ignoreCase = true) && trend.name.contains("Squat", ignoreCase = true)) ||
                    (it.location.contains("elbow", ignoreCase = true) && trend.name.contains("Press", ignoreCase = true))
            }

            val rirReadout = if (liveDrift != null) {
                val top = liveLogged.last()
                "Today ${top.rir}/${top.targetRir} RIR"
            } else {
                when (trend.status) {
                    "Progressing" -> "Avg +1.0 RIR"
                    "Plateau" -> "Avg 0.0 RIR"
                    else -> "Avg +0.4 RIR"
                }
            }

            val isKept = trend.name in keptExercises
            when {
                hasInjuryFlag -> CoachLiftSignal(
                    id = trend.exerciseId,
                    name = trend.name,
                    currentE1rm = trend.e1rm,
                    deltaLbs = deltaLbs,
                    deltaPct = deltaPct,
                    sparkPoints = trend.points,
                    statusLabel = "Injury guard",
                    actionLabel = "Lighter −20%",
                    reason = "Active ${activeInjuries.first().location.lowercase()} note reduces top load while protecting movement pattern.",
                    confidencePct = 92,
                    rirReadout = rirReadout,
                )
                trend.status == "Plateau" && !isKept && coachSettings.autoSwapOnStall -> CoachLiftSignal(
                    id = trend.exerciseId,
                    name = trend.name,
                    currentE1rm = trend.e1rm,
                    deltaLbs = deltaLbs,
                    deltaPct = deltaPct,
                    sparkPoints = trend.points,
                    statusLabel = "Plateau",
                    actionLabel = "Swap candidate",
                    reason = "Flat e1RM across $stallTrigger exposures. Low-Incline Smith Press matches chest stimulus on your $activeGymName setup.",
                    confidencePct = 86,
                    rirReadout = rirReadout,
                )
                trend.status == "Plateau" && (isKept || !coachSettings.autoSwapOnStall) -> CoachLiftSignal(
                    id = trend.exerciseId,
                    name = trend.name,
                    currentE1rm = trend.e1rm,
                    deltaLbs = deltaLbs,
                    deltaPct = deltaPct,
                    sparkPoints = trend.points,
                    statusLabel = if (isKept) "Plateau (kept)" else "Hold & wave",
                    actionLabel = "Micro-load +2.5",
                    reason = if (isKept) "Locked by you — keeping lift history and switching to top-set rep cycling."
                    else "Auto-swap off — rotating rep wave instead of replacing the movement.",
                    confidencePct = 79,
                    rirReadout = rirReadout,
                )
                trend.status == "Progressing" -> {
                    val jump = when (aggressiveness) {
                        CoachAggressiveness.Conservative -> 5
                        CoachAggressiveness.Balanced -> 5
                        CoachAggressiveness.Aggressive -> if ((liveDrift ?: 1.0) >= 1.0) 10 else 5
                    }
                    CoachLiftSignal(
                        id = trend.exerciseId,
                        name = trend.name,
                        currentE1rm = trend.e1rm,
                        deltaLbs = deltaLbs,
                        deltaPct = deltaPct,
                        sparkPoints = trend.points,
                        statusLabel = "Progressing",
                        actionLabel = "Add +$jump lb",
                        reason = "Steady +${"%.1f".format(deltaPct)}% e1RM climb on ${barbellWeightLbs} lb bar. Room to push next top set.",
                        confidencePct = (89 - (if (aggressiveness == CoachAggressiveness.Aggressive) 5 else 0)).coerceIn(70, 96),
                        rirReadout = rirReadout,
                    )
                }
                else -> CoachLiftSignal(
                    id = trend.exerciseId,
                    name = trend.name,
                    currentE1rm = trend.e1rm,
                    deltaLbs = deltaLbs,
                    deltaPct = deltaPct,
                    sparkPoints = trend.points,
                    statusLabel = "Mixed",
                    actionLabel = "Hold & +1 rep",
                    reason = "Minor dip followed by rebound. Adding 1 rep before load keeps form crisp.",
                    confidencePct = 82,
                    rirReadout = rirReadout,
                )
            }
        }

        // Muscle balances vs MEV
        val muscleBalances = PursuitSeedData.weeklyMuscleVolumes.map { mv ->
            val delta = mv.directSets - mv.mevTarget
            val proposed = if (!coachSettings.autoMevSetBumps) 0 else when {
                mv.muscle == "Back" -> aggressiveness.setBumpScale
                mv.muscle == "Forearms" && delta <= 0 -> 1
                delta < 0 -> aggressiveness.setBumpScale
                mv.muscle == "Chest" && activeProgram.constraints.muscleFocus[MuscleGroupOption.Chest] == MuscleFocusState.Focus -> 2
                delta >= 4 && activeProgram.constraints.volumeStyle == TrainingVolume.Minimalist -> -1
                else -> 0
            }
            val status = when {
                delta < 0 -> "Under MEV"
                delta <= 2 -> "Near MEV"
                delta >= 4 -> "High dose"
                else -> "Optimal"
            }
            MuscleReadinessRow(
                muscle = mv.muscle,
                directSets = mv.directSets,
                mevTarget = mv.mevTarget,
                deltaFromMev = delta,
                proposedSetDelta = proposed,
                status = status,
            )
        }

        // Rule-aware, aggressiveness-aware & settings-aware proposals
        val baseCutPct = when (aggressiveness) {
            CoachAggressiveness.Conservative -> 45
            CoachAggressiveness.Balanced -> 40
            CoachAggressiveness.Aggressive -> 30
        }
        val deloadCutPct = when (coachSettings.deloadStyle) {
            DeloadStyle.VolumeCut -> baseCutPct
            DeloadStyle.IntensityCut -> 20
            DeloadStyle.Combined -> 35
        }
        val deloadDetail = when (coachSettings.deloadStyle) {
            DeloadStyle.VolumeCut -> "Sets −$deloadCutPct%, loads held, target RIR 4."
            DeloadStyle.IntensityCut -> "Loads −15%, crisp technique singles & doubles at RIR 4."
            DeloadStyle.Combined -> "Sets −35% & loads −10% with crisp groove & mobility."
        }
        val volumeBumpSets = if (coachSettings.autoMevSetBumps) aggressiveness.setBumpScale else 0
        val nextPhaseTitle = if (activeProgram.phases.size >= 2) {
            activeProgram.phases[1].name
        } else {
            "Strength phase"
        }
        val editProtectionNote = if (coachSettings.preserveManualEdits && manualEditsCount > 0) {
            " ($manualEditsCount manual edit${if (manualEditsCount == 1) "" else "s"} protected)"
        } else ""

        val proposals = listOf(
            CoachProposalItem(
                id = "prop_deload",
                ruleId = "deload",
                badge = "D",
                title = "Deload week ${selectedWeek + 1} · ${coachSettings.deloadStyle.label}",
                detail = "$deloadDetail Prepares you to ramp into $nextPhaseTitle.$editProtectionNote",
                evidenceMetric = "Fatigue $fatiguePct% / ${coachSettings.deloadFatigueThresholdPct}% threshold · ${activeInjuries.size} guard${if (activeInjuries.size == 1) "" else "s"}",
                impactLabel = if (deloadTriggered) "Triggered · −${(plannedTotal / 5f * deloadCutPct / 100f).roundToInt()} sets" else "−${(plannedTotal / 5f * deloadCutPct / 100f).roundToInt()} sets / wk",
                confidencePct = if (deloadTriggered) 94 else 88,
                suppressedByRule = !ruleEnabled("deload"),
                setDelta = -((plannedTotal / 5f * deloadCutPct / 100f).roundToInt()),
                fatigueDeltaPct = -(deloadCutPct * 0.7f).roundToInt(),
            ),
            CoachProposalItem(
                id = "prop_phase",
                ruleId = "phase",
                badge = "P",
                title = "Advance to $nextPhaseTitle",
                detail = "Move main Squat & Bench slots to 3–5 rep top sets with longer rest.",
                evidenceMetric = "Squat +${"%.1f".format(liftSignals.firstOrNull()?.deltaPct ?: 0f)}% · Bench +${"%.1f".format(liftSignals.getOrNull(1)?.deltaPct ?: 0f)}%",
                impactLabel = "+${"%.1f".format(projectedGainPct)}% proj e1RM",
                confidencePct = if (aggressiveness == CoachAggressiveness.Aggressive) 81 else 88,
                suppressedByRule = !ruleEnabled("phase"),
                setDelta = -2,
                fatigueDeltaPct = -5,
            ),
            CoachProposalItem(
                id = "prop_volume",
                ruleId = "volume",
                badge = "V",
                title = "Back +$volumeBumpSets sets/week",
                detail = if (coachSettings.autoMevSetBumps) {
                    "Adds pulling volume via Chest-Supported Row or Pulldown to close MEV gap."
                } else {
                    "Auto MEV set bumps paused in Coach Tuning."
                },
                evidenceMetric = "Under target 3 of 5 weeks · Adherence $adherencePct%",
                impactLabel = "+$volumeBumpSets direct sets",
                confidencePct = 87,
                suppressedByRule = !ruleEnabled("volume") || !coachSettings.autoMevSetBumps,
                setDelta = volumeBumpSets,
                fatigueDeltaPct = volumeBumpSets * 2,
            ),
            CoachProposalItem(
                id = "prop_swap",
                ruleId = "exercises",
                badge = "X",
                title = "Swap Incline DB Press → Smith Press",
                detail = when {
                    "Incline DB Press" in keptExercises -> "Currently locked by you — release in Review to swap after $stallTrigger stalled exposures."
                    !coachSettings.autoSwapOnStall -> "Auto-swap on stall disabled in Coach Tuning."
                    else -> "Matches upper-chest dose with smaller stability tax at $activeGymName."
                },
                evidenceMetric = "0 lb gain in $stallTrigger exposures · 93 e1RM",
                impactLabel = "Better stimulus/fatigue",
                confidencePct = if ("Incline DB Press" in keptExercises) 74 else 86,
                suppressedByRule = !ruleEnabled("exercises") || !coachSettings.autoSwapOnStall || ("Incline DB Press" in keptExercises),
                setDelta = 0,
                fatigueDeltaPct = -4,
            ),
        )

        val prCount = 7 + loggedTodaySets.count { it.isPr }
        val hardMisses = loggedTodaySets.count { it.rir == 0 && it.targetRir >= 2 }

        return CoachTelemetrySnapshot(
            readinessScore = readinessRaw,
            readinessLabel = readinessLabel,
            readinessSummary = readinessSummary,
            adherencePct = adherencePct,
            completedSetsTotal = actualTotal,
            plannedSetsTotal = plannedTotal,
            avgRirDrift = avgRirDrift,
            rirSourceLabel = rirSource,
            bwDeltaLbs = bwDelta,
            bwAvgLbs = bwAvg,
            activeInjuriesCount = activeInjuries.size,
            projectedE1rmGainPct = projectedGainPct,
            prCountThisBlock = prCount,
            hardMisses = hardMisses,
            fatigueRatio = fatigueRatio,
            proposals = proposals,
            liftSignals = liftSignals,
            muscleBalances = muscleBalances,
        )
    }

    fun formatSignedDelta(value: Float, suffix: String = ""): String {
        val sign = if (value > 0.01f) "+" else if (value < -0.01f) "−" else ""
        return "$sign${"%.1f".format(abs(value))}$suffix"
    }
}

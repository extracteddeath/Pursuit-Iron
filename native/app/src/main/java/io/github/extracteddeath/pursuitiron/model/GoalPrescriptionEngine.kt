// Pursuit Iron — model/GoalPrescriptionEngine.kt
//
// Maps block goal and lift role (primary, accessory, isolation) to rep range,
// RIR bounds and progression method for the builder and editor.
//
// STATUS: screen-side rule table, not the engine's prescription. Superseded by
// :engine prescription once ported.

package io.github.extracteddeath.pursuitiron.model

enum class LiftRole(val label: String) {
    Primary("Primary"),
    Accessory("Accessory"),
    Isolation("Isolation"),
}

data class RolePrescription(
    val role: LiftRole,
    val repsLow: Int,
    val repsHigh: Int,
    val rirLow: Int,
    val rirHigh: Int,
    val progression: ProgressionMethod,
) {
    val repRangeLabel: String get() = "$repsLow–$repsHigh"
    val rirLabel: String get() = if (rirLow == rirHigh) "$rirLow RIR" else "$rirLow–$rirHigh RIR"
    val compactLabel: String get() = "$repRangeLabel · $rirLabel"
}

data class BlockGoalPrescription(
    val label: String,
    val focusTag: String,
    val weeks: Int,
    val isDeload: Boolean,
    val primary: RolePrescription,
    val accessory: RolePrescription,
    val isolation: RolePrescription,
    val progressionSummary: String,
)

/**
 * Single source of truth mapping block goals and exercise lift roles to
 * target rep ranges, RIR bounds, and progression methods.
 */
object GoalPrescriptionEngine {

    private val naturalRangePatterns = setOf(
        MovementPattern.CalfRaise,
        MovementPattern.Core,
        MovementPattern.ForearmTrap,
    )

    private val isolationPatterns = setOf(
        MovementPattern.ChestIsolation,
        MovementPattern.QuadIsolation,
        MovementPattern.HamstringIsolation,
        MovementPattern.GluteIsolation,
        MovementPattern.LateralDelt,
        MovementPattern.RearDelt,
        MovementPattern.BicepsCurl,
        MovementPattern.TricepsExtension,
        MovementPattern.CalfRaise,
        MovementPattern.Core,
        MovementPattern.ForearmTrap,
    )

    private val primaryCompoundPatterns = setOf(
        MovementPattern.Squat,
        MovementPattern.Hinge,
        MovementPattern.HorizontalPush,
        MovementPattern.VerticalPush,
    )

    fun isNaturalCatalogPattern(pattern: MovementPattern?): Boolean =
        pattern != null && pattern in naturalRangePatterns

    fun isDeloadTag(focusTag: String, phaseName: String = ""): Boolean {
        val combined = "$focusTag $phaseName".lowercase()
        return combined.contains("deload") || combined.contains("taper") || combined.contains("resensit")
    }

    fun resolveGoalFromTag(focusTag: String, fallback: TrainingGoal): TrainingGoal {
        val tag = focusTag.trim().lowercase()
        return when {
            tag.contains("strength") || tag.contains("peak") || tag.contains("power") && !tag.contains("powerbuild") || tag.contains("intens") ->
                TrainingGoal.Strength
            tag.contains("powerbuild") || tag.contains("hybrid") ->
                TrainingGoal.Powerbuilding
            tag.contains("fitness") || tag.contains("condition") || tag.contains("recomp") || tag.contains("general") ->
                TrainingGoal.GeneralFitness
            tag.contains("hyper") || tag.contains("accum") || tag.contains("volume") || tag.contains("metabol") ->
                TrainingGoal.Hypertrophy
            else -> fallback
        }
    }

    fun classifyLiftRole(
        name: String,
        slotIndex: Int,
        catalog: CatalogExercise? = null,
    ): LiftRole {
        val resolved = catalog ?: ExerciseCatalog.findByIdOrName(null, name)
        val pattern = resolved?.pattern
        if (pattern != null) {
            if (pattern in isolationPatterns) return LiftRole.Isolation
            if (slotIndex == 0 && pattern in primaryCompoundPatterns) return LiftRole.Primary
            if (resolved.equipment == EquipmentType.Barbell && pattern in primaryCompoundPatterns && slotIndex <= 1) {
                return LiftRole.Primary
            }
            return LiftRole.Accessory
        }
        val lower = name.lowercase()
        val looksIsolated = listOf(
            "curl", "raise", "fly", "extension", "pushdown", "pulldown", "calf",
            "crunch", "plank", "wrist", "shrug", "face pull", "pullover",
        ).any { lower.contains(it) }
        return when {
            looksIsolated -> LiftRole.Isolation
            slotIndex == 0 -> LiftRole.Primary
            slotIndex == 1 && (lower.contains("squat") || lower.contains("bench") || lower.contains("deadlift") || lower.contains("rdl") || lower.contains("press")) ->
                LiftRole.Primary
            else -> LiftRole.Accessory
        }
    }

    fun prescriptionForRole(
        goal: TrainingGoal,
        role: LiftRole,
        volumeStyle: TrainingVolume,
        autoCoachEnabled: Boolean,
        isDeload: Boolean = false,
    ): RolePrescription {
        if (isDeload) {
            val (lo, hi, rirLo, rirHi) = when (role) {
                LiftRole.Primary -> Quad(5, 8, 4, 4)
                LiftRole.Accessory -> Quad(8, 10, 4, 4)
                LiftRole.Isolation -> Quad(10, 12, 3, 4)
            }
            return RolePrescription(
                role = role,
                repsLow = lo,
                repsHigh = hi,
                rirLow = rirLo,
                rirHigh = rirHi,
                progression = ProgressionMethod.DoubleProgression,
            )
        }

        val rirShift = volumeStyle.rirOffset
        val base = when (goal) {
            TrainingGoal.Strength -> when (role) {
                LiftRole.Primary -> Triple(3..5, 1..2, if (autoCoachEnabled) ProgressionMethod.Auto else ProgressionMethod.LinearLp)
                LiftRole.Accessory -> Triple(5..8, 2..2, ProgressionMethod.DoubleProgression)
                LiftRole.Isolation -> Triple(8..12, 1..2, ProgressionMethod.DoubleProgression)
            }
            TrainingGoal.Powerbuilding -> when (role) {
                LiftRole.Primary -> Triple(4..6, 1..2, if (autoCoachEnabled) ProgressionMethod.Auto else ProgressionMethod.LinearLp)
                LiftRole.Accessory -> Triple(6..10, 1..2, ProgressionMethod.DoubleProgression)
                LiftRole.Isolation -> Triple(10..15, 0..2, ProgressionMethod.DoubleProgression)
            }
            TrainingGoal.Hypertrophy -> when (role) {
                LiftRole.Primary -> Triple(6..8, 1..2, if (autoCoachEnabled) ProgressionMethod.Auto else ProgressionMethod.DoubleProgression)
                LiftRole.Accessory -> Triple(8..12, 1..2, ProgressionMethod.DoubleProgression)
                LiftRole.Isolation -> Triple(12..16, 0..2, ProgressionMethod.DoubleProgression)
            }
            TrainingGoal.GeneralFitness -> when (role) {
                LiftRole.Primary -> Triple(6..10, 2..3, ProgressionMethod.DoubleProgression)
                LiftRole.Accessory -> Triple(8..12, 2..3, ProgressionMethod.DoubleProgression)
                LiftRole.Isolation -> Triple(12..15, 1..2, ProgressionMethod.DoubleProgression)
            }
        }
        val adjLow = (base.second.first + rirShift).coerceIn(0, 4)
        val adjHigh = (base.second.last + rirShift).coerceIn(adjLow, 4)
        return RolePrescription(
            role = role,
            repsLow = base.first.first,
            repsHigh = base.first.last,
            rirLow = adjLow,
            rirHigh = adjHigh,
            progression = base.third,
        )
    }

    fun buildBlockPreview(
        label: String,
        focusTag: String,
        weeks: Int,
        goal: TrainingGoal,
        volumeStyle: TrainingVolume,
        autoCoachEnabled: Boolean,
        isDeload: Boolean = isDeloadTag(focusTag, label),
    ): BlockGoalPrescription {
        val primary = prescriptionForRole(goal, LiftRole.Primary, volumeStyle, autoCoachEnabled, isDeload)
        val accessory = prescriptionForRole(goal, LiftRole.Accessory, volumeStyle, autoCoachEnabled, isDeload)
        val isolation = prescriptionForRole(goal, LiftRole.Isolation, volumeStyle, autoCoachEnabled, isDeload)
        val progSummary = when {
            isDeload -> "Hold load · recover"
            primary.progression == accessory.progression -> primary.progression.title
            else -> "${shortProgName(primary.progression)} (primary) · ${shortProgName(accessory.progression)}"
        }
        return BlockGoalPrescription(
            label = label,
            focusTag = if (isDeload) "Deload" else focusTag.ifBlank { goal.label },
            weeks = weeks,
            isDeload = isDeload,
            primary = primary,
            accessory = accessory,
            isolation = isolation,
            progressionSummary = progSummary,
        )
    }

    fun buildBlockPreviews(draft: BuilderDraft): List<BlockGoalPrescription> {
        val c = draft.constraints
        val phases = draft.activePhases
        if (phases.isNotEmpty()) {
            val base = phases.map { ph ->
                val deload = isDeloadTag(ph.focusTag, ph.name)
                val blockGoal = resolveGoalFromTag(ph.focusTag, draft.goal)
                buildBlockPreview(
                    label = ph.name,
                    focusTag = if (deload) "Deload" else ph.focusTag,
                    weeks = ph.weeks,
                    goal = blockGoal,
                    volumeStyle = c.volumeStyle,
                    autoCoachEnabled = c.autoCoachEnabled,
                    isDeload = deload,
                )
            }
            return if (c.deloadAtEndOfBlock && base.none { it.isDeload }) {
                base + buildBlockPreview(
                    label = "Deload",
                    focusTag = "Deload",
                    weeks = 1,
                    goal = draft.goal,
                    volumeStyle = c.volumeStyle,
                    autoCoachEnabled = c.autoCoachEnabled,
                    isDeload = true,
                )
            } else {
                base
            }
        }
        val primary = buildBlockPreview(
            label = draft.goal.label,
            focusTag = draft.goal.label,
            weeks = c.blockWeeks,
            goal = draft.goal,
            volumeStyle = c.volumeStyle,
            autoCoachEnabled = c.autoCoachEnabled,
            isDeload = false,
        )
        return if (c.deloadAtEndOfBlock) {
            listOf(
                primary,
                buildBlockPreview(
                    label = "Deload",
                    focusTag = "Deload",
                    weeks = 1,
                    goal = draft.goal,
                    volumeStyle = c.volumeStyle,
                    autoCoachEnabled = c.autoCoachEnabled,
                    isDeload = true,
                ),
            )
        } else {
            listOf(primary)
        }
    }

    private fun shortProgName(method: ProgressionMethod): String = when (method) {
        ProgressionMethod.Auto -> "Auto top set"
        ProgressionMethod.DoubleProgression -> "Double prog"
        ProgressionMethod.LinearLp -> "Linear LP"
        ProgressionMethod.WaveLoading -> "Wave"
        ProgressionMethod.DynamicDouble -> "Dynamic double"
        ProgressionMethod.RepLadder -> "Rep ladder"
        ProgressionMethod.E1rmAuto -> "e1RM auto"
    }

    private data class Quad(val a: Int, val b: Int, val c: Int, val d: Int)
}

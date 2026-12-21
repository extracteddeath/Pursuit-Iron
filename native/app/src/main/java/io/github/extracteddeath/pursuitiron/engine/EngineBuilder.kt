// Pursuit Iron — engine/EngineBuilder.kt
//
// The program builder's choices in the shared engine's terms. When the lifter
// creates a program (or activates a template), the same choices go to the
// engine, which builds the program the web app would build from them. A split
// the engine doesn't have (Anterior / Posterior, Upper-Focused) or a day count
// it refuses leaves the program on the preview rules only; nothing is guessed.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.BuilderDraft
import io.github.extracteddeath.pursuitiron.model.CyclePhase
import io.github.extracteddeath.pursuitiron.model.ExperienceLevel
import io.github.extracteddeath.pursuitiron.model.ProgramMode
import io.github.extracteddeath.pursuitiron.model.ProgramSplit
import io.github.extracteddeath.pursuitiron.model.TrainingGoal
import io.github.extracteddeath.pursuitiron.model.TrainingVolume
import iron.shared.BuilderChoices

object EngineBuilder {
  /** Native split → engine split (rewrite-engine/automatic-topologies.mjs). */
  val SPLITS: Map<ProgramSplit, String> = mapOf(
    ProgramSplit.ULPPL to "ulppl",
    ProgramSplit.PPLUL to "pplul",
    ProgramSplit.FullBody to "full_body",
    ProgramSplit.BroSplit to "bro",
    ProgramSplit.PplPlusArms to "ppla",
    ProgramSplit.TorsoLimbs to "torso_limbs",
    ProgramSplit.UlPlusArms to "ula",
    ProgramSplit.GlutesLowerDominant to "glute_focus",
    ProgramSplit.Arnold to "arnold",
    ProgramSplit.PHAT to "phat",
  )

  private fun goalPhase(goal: TrainingGoal) = when (goal) {
    TrainingGoal.Strength -> "strength_accumulation"
    TrainingGoal.Hypertrophy -> "hypertrophy_accumulation"
    TrainingGoal.Powerbuilding -> "mixed_accumulation"
    TrainingGoal.GeneralFitness -> "foundation"
  }

  /** A cycle phase by its name, then its focus tag. */
  fun phaseOf(p: CyclePhase): String? {
    val name = p.name.lowercase()
    val byName = when {
      name.startsWith("hypertrophy") || name == "grow" || name.startsWith("volume") -> "hypertrophy_accumulation"
      name.startsWith("strength") || name == "base" -> "strength_accumulation"
      name.startsWith("intensif") -> "intensification"
      name == "peak" || name == "realize" -> "peak"
      name == "foundation" -> "foundation"
      name == "deload" || name == "recovery" -> "recovery"
      name == "maintenance" -> "maintenance"
      else -> null
    }
    return byName ?: when (p.focusTag.lowercase()) {
      "volume", "hypertrophy", "accumulate", "overreach" -> "hypertrophy_accumulation"
      "load", "intensity", "strength" -> "strength_accumulation"
      "peak", "specificity" -> "peak"
      "technique" -> "foundation"
      else -> null
    }
  }

  fun choices(draft: BuilderDraft, experience: ExperienceLevel): BuilderChoices? {
    val split = SPLITS[draft.split] ?: return null
    val c = draft.constraints
    val single = listOf(goalPhase(draft.goal) to c.blockWeeks.coerceIn(1, 104))
    val phases = when {
      // PHAT runs as power/hypertrophy blocks throughout (two power days, three
      // hypertrophy days): the engine has no other form of it.
      draft.split == ProgramSplit.PHAT ->
        listOf("mixed_accumulation" to (if (draft.mode == ProgramMode.TrainingCycle) draft.activePhases.sumOf { it.weeks } else c.blockWeeks).coerceIn(1, 104))
      // Auto Coach, as the web builder sends it: a hypertrophy goal, or one
      // block of the goal's phase that the coach manages.
      draft.mode == ProgramMode.AutoCoach ->
        listOf((if (draft.goal == TrainingGoal.GeneralFitness) "hypertrophy_accumulation" else goalPhase(draft.goal)) to c.blockWeeks.coerceIn(1, 104))
      draft.mode == ProgramMode.TrainingCycle -> draft.activePhases
        .map { (phaseOf(it) ?: goalPhase(draft.goal)) to it.weeks.coerceAtLeast(1) }
        // Two consecutive phases of the same kind are one engine phase.
        .fold(mutableListOf<Pair<String, Int>>()) { acc, p ->
          if (acc.lastOrNull()?.first == p.first) acc[acc.lastIndex] = p.first to acc.last().second + p.second else acc += p
          acc
        }
        .ifEmpty { single }
      else -> single
    }
    return BuilderChoices(
      name = draft.name.trim().take(80).ifBlank { "My program" },
      split = split,
      count = c.daysPerWeek,
      minutes = (c.customMaxMinutes ?: c.sessionBounds.maxMinutes).coerceIn(20, 240),
      phases = phases.take(8),
      operation = when (draft.mode) {
        ProgramMode.AutoCoach -> "create_continuous"
        ProgramMode.TrainingCycle -> "create_cycle"
        ProgramMode.CustomProgram -> "create_program"
      },
      experience = when (experience) {
        ExperienceLevel.Beginner -> "novice"
        ExperienceLevel.Intermediate -> "intermediate"
        ExperienceLevel.Advanced -> "advanced"
      },
      volumeApproach = if (c.volumeStyle == TrainingVolume.Minimalist) "minimalist" else "balanced",
      barbellCap = c.barbellLimit.maxPerDay ?: 12,
      allowBodyweight = c.allowBodyweight,
      allowSupersets = c.allowSupersets,
      preset = if (draft.mode == ProgramMode.AutoCoach) "auto_coach" else null,
      goal = if (draft.mode == ProgramMode.AutoCoach) (if (draft.goal == TrainingGoal.Hypertrophy) "hypertrophy" else "manual") else null,
    )
  }
}

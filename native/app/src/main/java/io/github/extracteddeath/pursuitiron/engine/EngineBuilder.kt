// Pursuit Iron — engine/EngineBuilder.kt
//
// The program builder's choices in the shared engine's terms. When the lifter
// creates a program (or activates a template), the same choices go to the
// engine, which builds its program from them. A choice the engine can't take
// (a split it doesn't have, more than eight blocks) leaves the program on the
// preview rules, and the lifter is told why.
//
// Training weekdays are not sent. The engine records a workout on a fixed
// schedule only on its own date (WORKOUT_REVIEW_STALE otherwise), and this app
// can't move a workout yet, so a session done a day late would stop counting.
// Plans run as the engine's flexible queue until it can.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.BuilderDraft
import io.github.extracteddeath.pursuitiron.model.CyclePhase
import io.github.extracteddeath.pursuitiron.model.ExperienceLevel
import io.github.extracteddeath.pursuitiron.model.MuscleFocusState
import io.github.extracteddeath.pursuitiron.model.MuscleGroupOption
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

  private const val RECOVERY = "recovery"

  /** BUILDER_PHASE_COUNT.max in rewrite-engine/browser-builder-choices.mjs. */
  private const val MAX_BLOCKS = 8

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

  /**
   * "Deload week after each block" as the engine's one-week recovery blocks. A
   * block already followed by a recovery block of the lifter's own gets no second one.
   */
  private fun withDeloads(blocks: List<Pair<String, Int>>, deload: Boolean): List<Pair<String, Int>> =
    if (!deload) blocks
    else blocks.flatMapIndexed { i, b ->
      if (b.first == RECOVERY || blocks.getOrNull(i + 1)?.first == RECOVERY) listOf(b) else listOf(b, RECOVERY to 1)
    }

  /**
   * More / Less per muscle as engine priorities; Normal is left out. The
   * builder's one Shoulders choice is side and rear delts: front delts are
   * trained by pressing, and raising them too takes sets from the chest.
   */
  private fun priorities(focus: Map<MuscleGroupOption, MuscleFocusState>): Map<String, String> = buildMap {
    focus.forEach { (muscle, state) ->
      val level = when (state) {
        MuscleFocusState.Focus -> "high"
        MuscleFocusState.Reduce -> "maintenance"
        MuscleFocusState.Normal -> return@forEach
      }
      val ids = if (muscle == MuscleGroupOption.Shoulders) listOf("side_delts", "rear_delts") else listOf(muscle.id)
      ids.forEach { put(it, level) }
    }
  }

  /**
   * Why the engine can't build this program, in the lifter's words, or null
   * when [choices] can be sent. Such a program stays a preview; a shortened or
   * merged version is never built in its place.
   */
  fun refusal(draft: BuilderDraft): String? {
    if (draft.split !in SPLITS) return "${draft.split.label} isn't in the engine yet"
    val blocks = phases(draft).size
    return if (blocks <= MAX_BLOCKS) null
    else "the engine takes up to $MAX_BLOCKS blocks counting deload weeks, and this has $blocks"
  }

  /** What the engine's version leaves out of a program it can build, or null when nothing. */
  fun omission(draft: BuilderDraft): String? = when {
    draft.split != ProgramSplit.PHAT -> null
    draft.mode == ProgramMode.TrainingCycle && draft.activePhases.size > 1 -> "PHAT runs as one block, without separate phases or deload weeks"
    draft.mode != ProgramMode.AutoCoach && draft.constraints.deloadAtEndOfBlock -> "PHAT runs without a deload week"
    else -> null
  }

  /** The engine's blocks for this draft. */
  private fun phases(draft: BuilderDraft): List<Pair<String, Int>> {
    val c = draft.constraints
    val single = listOf(goalPhase(draft.goal) to c.blockWeeks.coerceIn(1, 104))
    return when {
      // PHAT runs as power/hypertrophy blocks throughout (two power days, three
      // hypertrophy days): the engine has no other form of it.
      draft.split == ProgramSplit.PHAT ->
        listOf("mixed_accumulation" to (if (draft.mode == ProgramMode.TrainingCycle) draft.activePhases.sumOf { it.weeks } else c.blockWeeks).coerceIn(1, 104))
      // The coach's three blocks for the goal, with the web builder's lengths.
      draft.usesCoachBlocks ->
        if (draft.goal == TrainingGoal.Strength) listOf("strength_accumulation" to 4, "intensification" to 4, "peak" to 2)
        else listOf("hypertrophy_accumulation" to 4, "strength_accumulation" to 4, "peak" to 2)
      // Otherwise Auto Coach, as the web builder sends it: a hypertrophy goal, or one
      // block of the goal's phase that the coach manages. The coach plans its own recovery, so none is added.
      draft.mode == ProgramMode.AutoCoach ->
        listOf((if (draft.goal == TrainingGoal.GeneralFitness) "hypertrophy_accumulation" else goalPhase(draft.goal)) to c.blockWeeks.coerceIn(1, 104))
      // Every block stays its own block, in order: two hypertrophy waves are two
      // blocks to the engine, not one long one.
      draft.mode == ProgramMode.TrainingCycle -> withDeloads(
        draft.activePhases.map { (phaseOf(it) ?: goalPhase(draft.goal)) to it.weeks.coerceAtLeast(1) }.ifEmpty { single },
        c.deloadAtEndOfBlock,
      )
      else -> withDeloads(single, c.deloadAtEndOfBlock)
    }
  }

  private fun coachGoal(draft: BuilderDraft): String = when {
    draft.goal == TrainingGoal.Hypertrophy -> "hypertrophy"
    !draft.usesCoachBlocks -> "manual"
    draft.goal == TrainingGoal.Strength -> "strength"
    else -> "powerbuilding"
  }

  /** The draft as the engine takes it, or null when [refusal] says why not. */
  fun choices(draft: BuilderDraft, experience: ExperienceLevel): BuilderChoices? {
    if (refusal(draft) != null) return null
    val split = SPLITS[draft.split] ?: return null
    val c = draft.constraints
    val phases = phases(draft)
    return BuilderChoices(
      name = draft.name.trim().take(80).ifBlank { "My program" },
      split = split,
      count = c.daysPerWeek,
      minutes = (c.customMaxMinutes ?: c.sessionBounds.maxMinutes).coerceIn(20, 240),
      phases = phases,
      operation = when (draft.mode) {
        ProgramMode.AutoCoach -> "create_continuous"
        ProgramMode.TrainingCycle -> "create_cycle"
        // A fixed program is one block. With its deload week it is two, which
        // the engine takes as a cycle.
        ProgramMode.CustomProgram -> if (phases.size > 1) "create_cycle" else "create_program"
      },
      experience = when (experience) {
        ExperienceLevel.Beginner -> "novice"
        ExperienceLevel.Intermediate -> "intermediate"
        ExperienceLevel.Advanced -> "advanced"
      },
      volumeApproach = when (c.volumeStyle) {
        TrainingVolume.Minimalist -> "minimalist"
        TrainingVolume.Standard -> "balanced"
        TrainingVolume.High -> "high_volume"
      },
      barbellCap = c.barbellLimit.maxPerDay ?: 12,
      allowBodyweight = c.allowBodyweight,
      allowSupersets = c.allowSupersets,
      preset = if (draft.mode == ProgramMode.AutoCoach) "auto_coach" else null,
      goal = if (draft.mode == ProgramMode.AutoCoach) coachGoal(draft) else null,
      mainLifts = when (draft.goal) {
        TrainingGoal.Strength -> "strength"
        TrainingGoal.Powerbuilding -> "powerbuilding"
        else -> null
      },
      musclePriorities = priorities(c.muscleFocus),
    )
  }
}

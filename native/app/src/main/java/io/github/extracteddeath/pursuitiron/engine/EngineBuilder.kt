// Pursuit Iron — engine/EngineBuilder.kt
//
// The program builder's picks in the web builder's terms (iron.shared.BuilderRequest).
// The engine makes the program from them with the web's rules, and says in the
// web's words why when it can't. Only what the web builder can't pick is
// answered here: a split the engine doesn't have, and more than eight blocks.
//
// Training weekdays are set on the program once it exists (changeSchedule).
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
import iron.shared.BuilderBlock
import iron.shared.BuilderLift
import iron.shared.BuilderOptions
import iron.shared.BuilderRequest

/** The builder's last step: the engine's program, still being built, or why there is none. */
sealed interface PreviewState {
  data object Checking : PreviewState
  /** [review]: the shared cycle review (null when the engine couldn't draw it); [raised]: muscle keys the lifter asked more for. */
  data class Ready(
    val weeks: iron.shared.PlanWeeks, val review: iron.shared.CycleReview? = null,
    val raised: Set<String> = emptySet(), val note: String? = null,
    /** What became of the swaps picked on the preview. */
    val swaps: List<iron.shared.LiftSwapResult> = emptyList(),
    /** A swap is being made: the program stays on screen meanwhile (Haiden, Dec 28). */
    val updating: Boolean = false,
  ) : PreviewState
  data class None(val why: String) : PreviewState
}

/** The engine's answers for the builder's split and main lift steps. */
data class BuilderGuide(val splits: List<iron.shared.SplitChoice>, val lifts: iron.shared.LiftChoices)

object EngineBuilder {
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
   * More / Less per muscle as engine priorities; Normal is left out.
   */
  fun priorities(focus: Map<MuscleGroupOption, MuscleFocusState>): Map<String, String> = buildMap {
    MuscleGroupOption.split(focus).forEach { (muscle, state) ->
      val level = when (state) {
        MuscleFocusState.Focus -> "high"
        MuscleFocusState.Reduce -> "maintenance"
        MuscleFocusState.Normal -> return@forEach
      }
      put(muscle.id, level)
    }
  }

  /** Why the engine can't be asked for this program, in the lifter's words, or null when it can. A shorter version is never built in its place. */
  fun refusal(draft: BuilderDraft): String? {
    if (draft.split.engineId == null) return "${draft.split.label} isn't in the engine yet"
    if (draft.split.method) return null
    val blocks = blocks(draft).orEmpty().sumOf { if (it.deload) 2 else 1 }
    return if (blocks <= MAX_BLOCKS) null
    else "the engine takes up to $MAX_BLOCKS blocks counting deload weeks, and this has $blocks"
  }

  /** What the engine's version leaves out of a program it can build, or null when nothing. */
  fun omission(draft: BuilderDraft): String? = draft.split.takeIf { it.method && draft.mode != ProgramMode.AutoCoach }
    ?.let { "${it.label} runs as its own block, without separate phases or deload weeks" }

  /**
   * The draft's own blocks, or null when its goal and length say it all. "Deload
   * week after each block" is one recovery week; a block already followed by the
   * lifter's own recovery block gets no second one.
   */
  /** The blocks the engine is asked for, in order, as the review's roadmap shows them; null when the goal and length say it all. */
  fun roadmap(draft: BuilderDraft): List<BuilderBlock>? = blocks(draft)

  /** A block's name, as the web's cycle editor calls it. */
  fun blockName(phase: String) = when (phase) {
    "foundation" -> "Foundation"; "hypertrophy_accumulation" -> "Hypertrophy"; "mixed_accumulation" -> "Mixed"
    "strength_accumulation" -> "Strength"; "intensification" -> "Intensification"; "peak" -> "Peak"; "maintenance" -> "Maintain"
    RECOVERY -> "Recovery"; else -> phase.replace('_', ' ').replaceFirstChar { it.uppercase() }
  }

  private fun blocks(draft: BuilderDraft): List<BuilderBlock>? {
    val c = draft.constraints
    val single = listOf(goalPhase(draft.goal) to c.blockWeeks.coerceIn(1, 104))
    val own = when (draft.mode) {
      ProgramMode.AutoCoach -> return null // The coach plans its own recovery.
      ProgramMode.TrainingCycle -> draft.activePhases.map { (phaseOf(it) ?: goalPhase(draft.goal)) to it.weeks.coerceAtLeast(1) }.ifEmpty { single }
      // The web has no general fitness goal, so its foundation block is named.
      ProgramMode.CustomProgram -> if (c.deloadAtEndOfBlock || draft.goal == TrainingGoal.GeneralFitness) single else return null
    }
    return own.mapIndexed { i, (phase, weeks) -> BuilderBlock(phase, weeks, c.deloadAtEndOfBlock && phase != RECOVERY && own.getOrNull(i + 1)?.first != RECOVERY) }
  }

  private val ORDINARY = setOf("full_body", "full_body_patterns", "upper_lower", "ppl", "ulppl", "pplul")

  /** The engine takes a flat ramp and set caps only for a fixed hypertrophy program without a deload week. */
  fun takesSetLimits(draft: BuilderDraft): Boolean =
    draft.mode == ProgramMode.CustomProgram && draft.goal == TrainingGoal.Hypertrophy && !draft.constraints.deloadAtEndOfBlock && draft.split.engineId in ORDINARY

  /** Weekly minimums need hypertrophy blocks throughout, and no Auto Coach. */
  fun takesMinimums(draft: BuilderDraft): Boolean =
    draft.mode != ProgramMode.AutoCoach && draft.goal == TrainingGoal.Hypertrophy && draft.split.engineId in ORDINARY &&
      blocks(draft).orEmpty().all { it.phase == goalPhase(TrainingGoal.Hypertrophy) || it.phase == RECOVERY }

  /** Options that don't fit the program stay with the draft but aren't sent, so changing the goal never leaves a hidden refusal. */
  private fun options(draft: BuilderDraft): BuilderOptions {
    val a = draft.constraints.advanced
    val limits = takesSetLimits(draft)
    val paired = draft.constraints.allowSupersets && a.pairing != "none"
    return BuilderOptions(
      balanceSessions = a.balanceSessions, forearmsOnLower = a.forearmsOnLower, tricepsOnLower = a.tricepsOnLower,
      straightSets = a.straightSets, warmups = a.warmups, pairing = if (paired) a.pairing else "none",
      flatRamp = limits && a.flatRamp,
      maxAccessorySets = a.maxAccessorySets?.takeIf { limits && !paired },
      sessionCaps = if (limits && !paired) a.sessionCaps else emptyMap(),
      minimumSets = if (takesMinimums(draft)) a.minimumSets else emptyMap(),
    )
  }

  /** The draft as the engine takes it, or null when [refusal] says why not. */
  fun request(draft: BuilderDraft, experience: ExperienceLevel): BuilderRequest? = if (refusal(draft) != null) null else ask(draft, experience)

  /** The draft for the split and main lift steps, which also explain one that can't be built yet. */
  fun guide(draft: BuilderDraft, experience: ExperienceLevel): BuilderRequest =
    ask(if (draft.split.engineId == null) draft.copy(split = ProgramSplit.suggested(draft.constraints.daysPerWeek)) else draft, experience)

  private fun ask(draft: BuilderDraft, experience: ExperienceLevel): BuilderRequest {
    val c = draft.constraints
    val blocks = blocks(draft)
    return BuilderRequest(
      selectionSeed = draft.selectionSeed,
      // Blank: the engine suggests one from the plan, numbered past the saved names (Haiden, Dec 30).
      name = draft.name.trim().take(80),
      kind = if (draft.mode == ProgramMode.AutoCoach) BuilderRequest.Kind.AutoCoach else if (blocks != null) BuilderRequest.Kind.Cycle else BuilderRequest.Kind.Fixed,
      goal = when (draft.goal) {
        TrainingGoal.Strength -> BuilderRequest.Goal.Strength
        TrainingGoal.Powerbuilding -> BuilderRequest.Goal.Powerbuilding
        TrainingGoal.Hypertrophy, TrainingGoal.GeneralFitness -> BuilderRequest.Goal.Hypertrophy
      },
      split = draft.split.engineId!!,
      days = c.daysPerWeek,
      minutes = (c.customMaxMinutes ?: c.sessionBounds.maxMinutes).coerceIn(20, 240),
      experience = experience.engineId,
      muscles = priorities(c.muscleFocus).mapValues { it.value == "high" },
      blockWeeks = c.blockWeeks.coerceIn(1, 104),
      blocks = blocks,
      threeBlocks = draft.usesCoachBlocks,
      volumeApproach = when (c.volumeStyle) {
        TrainingVolume.Minimalist -> "minimalist"
        TrainingVolume.Standard -> "balanced"
        TrainingVolume.High -> "high_volume"
      },
      barbellCap = c.barbellLimit.maxPerDay ?: 12,
      allowBodyweight = c.allowBodyweight,
      allowSupersets = c.allowSupersets,
      options = options(draft),
      lifts = c.mainLifts?.mapValues { (_, x) -> BuilderLift(x.on, x.importance, x.perWeek, x.variant, x.first) },
      liftSwaps = draft.liftSwaps.map { iron.shared.LiftSwap(it.dayId, it.slotId, it.exerciseId) },
    )
  }
}

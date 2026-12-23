// Pursuit Iron — engine/EngineCoach.kt
//
// The engine's Coach (iron.shared.CoachView) in words. The engine answers with
// reason codes; these are their words on the phone.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.ProgramMode
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import iron.shared.CoachDecision
import iron.shared.CoachDraft
import iron.shared.CoachView

/** The Coach of the active program, or none when it isn't the engine's selected program. */
fun PursuitUiState.engineCoach(from: CoachView?): CoachView? = from?.takeIf { enginePlans[activeProgramId] == it.planId }

/** The program's own label follows the engine: Auto Coach only while Coach drafts its blocks. */
fun PursuitUiState.withCoachMode(coach: CoachView?): PursuitUiState {
  if (coach == null || !hasProgram || (activeProgram.mode == ProgramMode.AutoCoach) == coach.auto) return this
  val mode = if (coach.auto) ProgramMode.AutoCoach else if (activeProgram.phases.size > 1) ProgramMode.TrainingCycle else ProgramMode.CustomProgram
  return copy(savedPrograms = savedPrograms.map { if (it.id == activeProgramId) it.copy(mode = mode) else it })
}

/** Today's Coach button: who drives the program, or that a finished block waits for review. */
val CoachView.status: String get() = if (!auto) "Guided" else if (blockDone) "Review" else "Auto"

/** The review screen: the draft being made, then the draft (or why there is none). */
data class DraftState(val loading: Boolean, val draft: CoachDraft? = null)

object CoachText {
  val permissions = mapOf(
    "volume" to ("Volume" to "Add or trim sets from repeated comparable workouts"),
    "deload" to ("Deload and recovery" to "Only after broad repeated hard misses"),
    "exercises" to ("Exercises" to "Swap lifts that stall or bother you"),
    "phase" to ("Phase" to "Advance or repeat a phase from your training"),
    "split" to ("Split" to "Change how days are organised"),
    "frequency" to ("Frequency" to "Change training days per week"),
  )

  private const val CANT_CONVERT = "This program can't switch to Auto Coach. Create a new Auto Coach program instead."

  private val reasons = mapOf(
    "TWO_PRODUCTIVE_WEEKS_REQUIRED" to "Coach needs two finished training weeks before it can assess repeated hard misses.",
    "FRESH_COMPARABLE_PRODUCTIVE_WEEKS_REQUIRED" to "Coach needs recent training weeks it can compare.",
    "TIME_LIMITED_TRAINING_NOT_RECOVERY_EVIDENCE" to "Shortened workouts count as training but don't show a recovery problem.",
    "COMPLETE_VERIFIED_WEEK_RECEIPTS_REQUIRED" to "Coach needs complete training weeks.",
    "INTERRUPTED_OR_INCOMPLETE_EVIDENCE" to "Some sets or effort ratings are missing.",
    "NO_BROAD_RECOVERY_SIGNAL" to "The reviewed weeks don't show a repeated recovery problem.",
    "REPEATED_BROAD_HARD_MISSES" to "Repeated hard misses support a review, not an automatic change.",
    "COMPLETED_RECOVERY_WITHOUT_HARD_MISSES" to "The recovery week went well, so Coach can review a return to normal training.",
    "PAIN_REPORTED" to "You reported discomfort, so this needs your review.",
    "TRAINING_BOUNDARY_NOT_COMPLETED" to "This block isn't finished yet. Coach drafts the next one after its last workout.",
    "CONTINUOUS_PLAN_REQUIRED" to "This program has a fixed end, so there is no next block to draft.",
    "FIXED_COACH_CONVERSION_WEEK_IN_PROGRESS" to "Finish this week's workouts, then turn on Auto Coach.",
    "FIXED_COACH_CONVERSION_REQUIRES_NATIVE_PRODUCTIVE_BLOCK" to CANT_CONVERT,
    "FIXED_COACH_CONVERSION_REQUIRES_VERIFIED_RECIPE" to CANT_CONVERT,
    "FIXED_COACH_CONVERSION_RENEWAL_UNAVAILABLE" to CANT_CONVERT,
    "AUTOMATIC_PROGRAM_REQUIRED" to "This program's days weren't built by the engine, so it can't rebuild them around a focus.",
    "MINIMUM_DOSE_UNRESOLVED" to "Your days and session length can't hold that focus and still train everything enough.",
    "ENGINE_UNAVAILABLE" to "The engine isn't running. Restart the app and try again.",
    "ACTIVE_WORKOUT_LOCK" to "Finish the workout in progress first.",
    "PHASE_TRANSITION_EVIDENCE_REQUIRED" to "Coach can't move to the next phase: the last two weeks need every set done as planned.",
    "PHASE_TRANSITION_ROSTER_NOT_COMPARABLE" to "Coach can't move to the next phase: the exercises in the last two weeks differ too much to compare.",
  )

  val sizes = mapOf("small" to "Small", "medium" to "Medium", "large" to "Large")

  // Why a draft repeats its phase. A repeated phase the lifter chose needs no reason.
  private val phaseReasons = mapOf(
    "PHASE_TRANSITION_EVIDENCE_REQUIRED" to "This phase repeats because moving on needs every set of the last two weeks done as planned.",
    "PHASE_TRANSITION_ROSTER_NOT_COMPARABLE" to "This phase repeats because the exercises in the last two weeks differ too much to compare.",
    "MINIMUM_PHASE_DURATION_NOT_MET" to "This phase repeats because it hasn't run its planned length yet.",
    "COACH_PHASE_PERMISSION_REQUIRED" to "This phase repeats because Coach may not change phases. You can allow it in Coach.",
  )

  fun phaseReason(code: String?): String? = phaseReasons[code]

  fun reason(code: String?): String? = code?.let { reasons[it] ?: "Coach can't decide yet (${it.lowercase().replace('_', ' ')})." }

  /** Why there is no draft, naming the muscles a chosen focus would leave short. */
  fun unavailable(d: iron.shared.CoachDraft.Unavailable): String = reason(d.reason).orEmpty() +
    if (d.short.isEmpty()) "" else " Too little for: " + d.short.joinToString(", ") { it.replace('_', ' ') } + "."

  fun decision(d: CoachDecision): String {
    val what = when {
      d.operation == "advance_continuous" -> "Next block"
      d.operation.startsWith("configure") || d.operation == "migrate_continuous" -> "Coach settings"
      else -> d.operation.replace('_', ' ').replaceFirstChar { it.uppercase() }
    }
    return "$what ${d.outcome}"
  }
}

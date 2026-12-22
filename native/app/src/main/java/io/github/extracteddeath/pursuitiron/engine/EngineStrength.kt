// Pursuit Iron — engine/EngineStrength.kt
//
// The lifter's details for the engine, and a lift's level from its answer
// (iron.shared.StrengthView). Details the lifter never gave are not sent: the
// defaults on the profile are only starting values for the form.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.ExperienceLevel
import io.github.extracteddeath.pursuitiron.model.UserGender
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import iron.shared.LiftLevel
import iron.shared.LifterDetails
import iron.shared.StrengthView

val ExperienceLevel.engineId: String
  get() = when (this) {
    ExperienceLevel.Beginner -> "novice"
    ExperienceLevel.Intermediate -> "intermediate"
    ExperienceLevel.Advanced -> "advanced"
  }

fun PursuitUiState.lifterDetails(): LifterDetails = LifterDetails(
  reference = if (!profileKnown) null else when (userProfile.gender) {
    UserGender.Male -> "male"
    UserGender.Female -> "female"
    UserGender.NonBinary -> "unadjusted"
  },
  age = userProfile.age.takeIf { profileKnown },
  experience = userProfile.experience.engineId.takeIf { profileKnown },
  bodyWeightLbs = bodyweightHistory.lastOrNull()?.weightLbs?.let { Math.round(it * 10) / 10.0 },
)

/** This lift's level: by the engine's exercise id, or its name for a library lift. */
fun StrengthView.levelOf(exercise: WorkoutExercise): LiftLevel? {
  val id = exercise.id.substringAfter(':')
  return levels.find { it.exerciseId == id } ?: levels.find { it.name.equals(exercise.name, ignoreCase = true) }
}

/** Why there is no level yet, in words. */
fun StrengthView?.missingText(): String = when {
  this == null -> "Strength levels need the engine, which isn't ready yet."
  needsBodyWeight && needsSex -> "Add your bodyweight and sex to see strength levels."
  needsBodyWeight -> "Log your bodyweight to see strength levels."
  needsSex -> "Add your sex to see strength levels."
  else -> "Log a squat, bench press, deadlift or overhead press to see your strength level."
}

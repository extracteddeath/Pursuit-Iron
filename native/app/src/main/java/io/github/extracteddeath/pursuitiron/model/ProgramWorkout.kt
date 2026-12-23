// Pursuit Iron — model/ProgramWorkout.kt
//
// A program day as a workout, for a program the engine didn't build: its lifts,
// sets, reps, effort goals and rest, with last time's weights.

package io.github.extracteddeath.pursuitiron.model

object ProgramWorkout {
    /** The day to train next: today's, otherwise the first not done. */
    fun nextDay(program: TrainingProgram): ProgramDayDraft? {
        val next = program.planDays.find { it.isToday && !it.isDone } ?: program.planDays.find { !it.isDone }
        return program.dayDrafts.find { it.name == next?.title } ?: program.dayDrafts.firstOrNull()
    }

    fun exercises(day: ProgramDayDraft, history: List<CompletedWorkout>): List<WorkoutExercise> = day.exercises.map { d ->
        val lift = ExerciseCatalog.findByIdOrName(d.catalogId, d.name)
        val base = lift?.let(ExerciseCatalog::toWorkoutExercise) ?: WorkoutExercise(
            id = d.id, initials = d.name.take(2).uppercase(), name = d.name, subtitle = "", equipment = "", progressionMethod = "",
            coachingCue = "", setSummary = "", usesBarbell = false, primaryMuscles = emptyList(), secondaryMuscles = emptyList(),
            techniqueCues = emptyList(), sets = emptyList(), category = ExerciseCategory.Today,
        )
        WorkoutHistory.withLast(
            base.copy(
                id = d.id, name = d.name, catalogId = d.catalogId ?: ExerciseCatalog.sameLift(d.name)?.id, isToday = true, setSummary = d.prescriptionLabel,
                progressionMethod = d.progression.title, progressionType = d.progression, defaultRestSeconds = d.restSeconds,
                sets = (1..d.sets).map { n ->
                    ExerciseSet(
                        id = "${d.id}_s$n", number = n, targetLabel = formatRepsAndRir(d.repsLow, d.repsHigh, d.rirLow, d.rirHigh),
                        weightLbs = 0, reps = d.repsLow, rir = d.rir, targetRirLow = d.rirLow, targetRirHigh = d.rirHigh,
                        lastWeightLbs = 0, lastReps = 0, restSeconds = d.restSeconds,
                    )
                },
            ),
            history,
        )
    }
}

// Pursuit Iron — model/HandPrograms.kt
//
// A program the lifter wrote by hand, as the phone's own program record. The
// engine holds the real one; these days show until its weeks have loaded.
package io.github.extracteddeath.pursuitiron.model

import iron.shared.HandDraft
import iron.shared.HandReview

object HandPrograms {
    private val methods = mapOf(
        "double" to ProgressionMethod.DoubleProgression, "dynamic" to ProgressionMethod.DynamicDouble,
        "linear" to ProgressionMethod.LinearLp, "ladder" to ProgressionMethod.RepLadder,
    )

    fun program(draft: HandDraft, review: HandReview, id: String): TrainingProgram {
        val days = draft.days.mapIndexed { i, day ->
            ProgramDayDraft(
                id = "${id}_day_$i",
                name = day.label.trim().ifEmpty { "Day ${i + 1}" },
                exercises = day.lifts.mapIndexed { j, l ->
                    val group = when {
                        l.withNext -> "${id}_d${i}_s$j"
                        day.lifts.getOrNull(j - 1)?.withNext == true -> "${id}_d${i}_s${j - 1}"
                        else -> null
                    }
                    ProgramExerciseDraft(
                        id = "${id}_d${i}_e$j", name = ExerciseCatalog.findByIdOrName(l.exerciseId)?.name ?: l.exerciseId,
                        sets = l.sets, repsLow = l.reps.first(), repsHigh = l.reps.last(), rir = l.rir, restSeconds = l.rest,
                        progression = methods[l.method] ?: ProgressionMethod.DoubleProgression, supersetGroupId = group, catalogId = l.exerciseId,
                    )
                },
            )
        }
        val minutes = review.days.map { it.minutes }
        val longest = minutes.maxOrNull() ?: 60
        val count = draft.days.size
        return TrainingProgram(
            id = id,
            name = draft.name.trim(),
            subtitle = "Written by hand · $count ${if (count == 1) "day" else "days"} · ${draft.weeks} ${if (draft.weeks == 1) "week" else "weeks"}",
            mode = ProgramMode.CustomProgram,
            split = ProgramSplit.suggested(count.coerceIn(2, 6)),
            goal = when (draft.goal) { "size" -> TrainingGoal.Hypertrophy; "strength" -> TrainingGoal.Strength; else -> TrainingGoal.Powerbuilding },
            constraints = ProgramConstraints(
                daysPerWeek = count, blockWeeks = draft.weeks + if (draft.deload) 1 else 0,
                sessionLength = SessionLengthPool.entries.filterNot { it.isLegacy }.firstOrNull { longest <= it.maxMinutes } ?: SessionLengthPool.Over120,
                allowSupersets = draft.days.any { d -> d.lifts.any { it.withNext } }, autoCoachEnabled = false,
                deloadAtEndOfBlock = draft.deload, flexibleSchedule = true, trainingWeekdays = ProgramCatalog.defaultWeekdaysFor(count),
            ),
            dayDrafts = days,
            planDays = days.mapIndexed { i, d ->
                PlanDayItem(
                    id = "${id}_plan_$i", dayName = "Day", dateNum = "${i + 1}", title = d.name, liftsCount = d.exercises.size, setsCount = d.exercises.sumOf { it.sets },
                    durationMin = minutes.getOrNull(i) ?: PlanTime.minutes(d.exercises), isDone = false, isToday = i == 0,
                    previewLifts = d.exercises.take(5).map { it.name to "${it.sets} × ${it.repsLow}–${it.repsHigh} @ ${it.rir} RIR" },
                )
            },
            handWritten = true,
        )
    }
}

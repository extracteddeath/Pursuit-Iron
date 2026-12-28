// Pursuit Iron — model/StartingPoints.kt
//
// Progress › PR Vault: a lift's first logged sets, its starting point, until a
// later workout beats it and a record is kept. The same rule as the web's
// rewrite-engine/starting-points.mjs, on the phone's own history. Haiden, Dec 28:
// after three workouts the vault said there were no records yet.

package io.github.extracteddeath.pursuitiron.model

import kotlin.math.roundToInt

data class StartingPoint(val exerciseId: String, val name: String, val headline: String, val detail: String, val dateLabel: String, val epochDay: Long)

object StartingPoints {
    /** Epley's estimate, as a rough mark to beat; a set of one is its own load. */
    fun estimate(load: Double, reps: Int): Double = if (reps <= 1) load else load * (1 + reps / 30.0)

    /** [recorded]: ids and names of lifts that already have a record in the vault. */
    fun of(history: List<CompletedWorkout>, recorded: Set<String>, limit: Int = 6): List<StartingPoint> {
        val first = LinkedHashMap<String, StartingPoint>()
        for (w in history.sortedBy { it.epochDay }) {
            val best = HashMap<String, Triple<Double, CompletedSet, String>>()
            for (e in w.exercises) {
                val id = PrRecordEngine.recordKey(e.catalogId, e.name, e.exerciseId)
                if (id in first) continue
                for (s in e.sets) {
                    if (!s.isWorking || s.reps <= 0) continue
                    val est = estimate(s.load, s.reps)
                    val b = best[id]
                    if (b == null || est > b.first || (est == b.first && s.reps > b.second.reps)) best[id] = Triple(est, s, e.name)
                }
            }
            for ((id, b) in best) {
                val (est, s, name) = b
                first[id] = StartingPoint(
                    exerciseId = id, name = name,
                    headline = if (s.load > 0) "${loadText(s.load)} lb × ${s.reps}" else "${s.reps} ${if (s.reps == 1) "rep" else "reps"}",
                    detail = if (s.load > 0 && s.reps > 1) "e1RM about ${est.roundToInt()} lb" else "",
                    dateLabel = w.dateLabel, epochDay = w.epochDay,
                )
            }
        }
        return first.values.filter { it.exerciseId !in recorded && it.name !in recorded }.sortedByDescending { it.epochDay }.take(limit)
    }
}

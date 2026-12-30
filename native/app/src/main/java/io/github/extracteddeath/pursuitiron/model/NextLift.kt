// Pursuit Iron — model/NextLift.kt
//
// The one button at the bottom of a workout: the next lift in the list that
// still has sets to do (Haiden, Dec 29). It follows every tap, so it is worked
// out here rather than asked of the engine; EngineCheckInTest holds it to
// the engine's own answers (rewrite-engine/next-lift.mjs).

package io.github.extracteddeath.pursuitiron.model

data class NextLiftBar(
    /** The lift the button opens; null when it finishes the workout. */
    val next: Int?,
    /** Nothing is left to do at all. */
    val done: Boolean,
    val text: String,
    val spoken: String,
    /** The lift the arrow beside it goes back to, finished or not; null on the first one. */
    val back: Int?,
    val backSpoken: String,
)

object NextLift {
    data class Lift(val name: String, val open: Boolean, val group: String?)

    fun of(exercises: List<WorkoutExercise>, current: Int): NextLiftBar =
        bar(exercises.map { Lift(it.name, it.hasSetsLeft, WorkoutFocusEngine.supersetGroupPrefix(it.supersetBadge)) }, current)

    /** Looks on from the lift on screen, then back at the start. Lifts done back to back alternate until all are done. */
    fun next(lifts: List<Lift>, current: Int): Int? {
        val on = (1 until lifts.size).map { (current + it) % lifts.size }.filter { lifts[it].open }
        val group = lifts.getOrNull(current)?.group
        return on.firstOrNull { group != null && lifts[it].group == group } ?: on.firstOrNull()
    }

    fun bar(lifts: List<Lift>, current: Int): NextLiftBar {
        val next = next(lifts, current)
        val done = lifts.none { it.open }
        val back = (current - 1).takeIf { it >= 0 }
        val behind = if (back == null) "No previous exercise" else "Previous exercise: ${lifts[back].name}"
        return if (next == null) NextLiftBar(null, done, "Finish workout", "Finish workout", back, behind)
        else NextLiftBar(next, done, "Next · ${shortName(lifts[next].name)}", "Next exercise: ${lifts[next].name}", back, behind)
    }

    private val words = mapOf(
        "barbell" to "BB", "dumbbell" to "DB", "dumbbells" to "DBs", "extension" to "Ext.", "extensions" to "Ext.",
        "machine" to "Mach.", "incline" to "Incl.", "decline" to "Decl.", "overhead" to "OH",
        "alternating" to "Alt.", "supported" to "Supp.", "reverse" to "Rev.",
    )
    private val word = Regex("\\b(${words.keys.sortedByDescending { it.length }.joinToString("|")})\\b", RegexOption.IGNORE_CASE)

    /** The lift chips' and this button's short name, the web's own (modules/workout-nav-labels.js). Screen readers get the full one. */
    fun shortName(name: String): String =
        name.trim().replace(Regex("\\s+"), " ").replace(word) { words.getValue(it.value.lowercase()) }.ifEmpty { "Exercise" }
}

/** A set is left to do, or a drop set or rest-pause is under way. */
val WorkoutExercise.hasSetsLeft: Boolean get() = sets.any { !it.isLogged } || amplifier?.status == AmplifierStatus.Active

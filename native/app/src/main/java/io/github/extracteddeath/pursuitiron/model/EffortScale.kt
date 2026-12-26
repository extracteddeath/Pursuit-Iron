// Pursuit Iron — model/EffortScale.kt
//
// How effort is shown: reps in reserve, or RPE, which is 10 minus them. Only the
// words and numbers on screen change; every set is saved and sent to the engine
// in reps in reserve, as on the web.

package io.github.extracteddeath.pursuitiron.model

enum class EffortScale(val label: String) {
    Rir("RIR"),
    Rpe("RPE");

    /** "2", or "8" as RPE. */
    fun value(rir: Int): String = "${if (this == Rpe) 10 - rir else rir}"

    /** "1–3", or "7–9" as RPE. */
    fun range(low: Int, high: Int): String = when {
        low == high -> value(low)
        this == Rpe -> "${value(high)}–${value(low)}"
        else -> "$low–$high"
    }

    /** "2 RIR" or "RPE 8", as each is said. */
    fun named(rir: Int): String = named(rir, rir)
    fun named(low: Int, high: Int): String = if (this == Rpe) "RPE ${range(low, high)}" else "${range(low, high)} RIR"

    /** A target written when the workout was made ("135 lb · 8 reps · 2 RIR", "RIR 1–3"), in this scale,
     * or words that only name the scale ("the RIR shown"). */
    fun text(written: String): String = if (this == Rir) written else WRITTEN.replace(written) { m ->
        val (a, b, c, d) = m.destructured
        val low = (a + c).toInt()
        named(low, (b + d).toIntOrNull() ?: low)
    }.replace(WORD, "RPE")

    /** What the lifter typed on this scale, as reps in reserve; null when it isn't on it. */
    fun rirOf(typed: Int): Int? = (if (this == Rpe) 10 - typed else typed).takeIf { it in 0..10 }

    private companion object {
        val WRITTEN = Regex("""(\d+)(?:–(\d+))? RIR\b|\bRIR (\d+)(?:–(\d+))?""")
        val WORD = Regex("""\bRIR\b""")
    }
}

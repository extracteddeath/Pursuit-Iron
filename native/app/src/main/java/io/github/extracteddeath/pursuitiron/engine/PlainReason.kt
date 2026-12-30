// Pursuit Iron — engine/PlainReason.kt
package io.github.extracteddeath.pursuitiron.engine

/**
 * What to say when the engine refuses something and the app has no words of
 * its own for the reason (the web's models/plain-reason.mjs). The usual causes
 * read as plain advice; anything else keeps the code for a problem report.
 */
object PlainReason {
  private val known = listOf(
    Regex("^STARTING_LOAD_REQUIRED$") to "a main lift has no set yet, and this program needs one to set its weights",
    Regex("^NO_LOGGED_SETS$") to "no set was logged",
    Regex("^TRAINING_COMMAND_PENDING$") to "the last change is still being saved. Try again in a moment",
    Regex("^ACTIVE_WORKOUT_USES_THIS_EQUIPMENT$") to "the workout you have open uses it. Everything else in the gym can change now",
    Regex("^ACTIVE_WORKOUT|ACTIVE_WORKOUT_(LOCK|REQUIRED_FINISH)|INACTIVE_.*WORKSPACE_REQUIRED$|WORKOUT_GYM_SETTINGS_LOCK") to "finish or discard the workout you have open first",
    Regex("STALE_OR_ACTIVE$") to "something changed in the meantime, or a workout is open. Try again",
    Regex("STALE|INVALIDATED$|^CONCURRENT_WORKSPACE_CHANGE$") to "something changed in the meantime. Try again",
    Regex("CLOCK_REVIEW_REQUIRED|CLOCK_TIMEBASE_CHANGED") to "the workout’s clock is catching up. Try again",
    Regex("DOSE_OR_TIME_REFUSED$") to "it doesn’t fit today’s sets, time or barbell lifts. Try another",
    Regex("^CONTINUOUS_PLAN_REQUIRED$") to "this needs an Auto Coach plan",
  )

  fun of(code: String?): String {
    if (code == null) return "something stopped it. Try again"
    val lower = code.lowercase().replace('_', ' ')
    if (!Regex("^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$").matches(code)) return lower
    return known.firstOrNull { it.first.containsMatchIn(code) }?.second
      ?: "something stopped it. If it keeps happening, report it in Help and about ($lower)"
  }
}

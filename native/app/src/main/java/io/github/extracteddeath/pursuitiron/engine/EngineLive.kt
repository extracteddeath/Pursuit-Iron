// Pursuit Iron — engine/EngineLive.kt
//
// Keeps the engine's workout in step with the logger. The logger stays what
// the lifter sees and edits; after each change the sets it holds are compared
// with the engine's and only the differences are sent. Because it compares
// rather than replays, an Undo, a correction or a restart of the app all come
// right the same way. The engine starts its workout at the first logged set,
// so until then the program can still change freely.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.ExerciseSet
import io.github.extracteddeath.pursuitiron.model.SetType
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import iron.shared.LiveChange
import iron.shared.LiveLift
import iron.shared.LiveWorkout
import iron.shared.LoggedSet
import iron.shared.QuickLift
import iron.shared.SharedEngine
import iron.shared.addLive
import iron.shared.addLiveSet
import iron.shared.discardLive
import iron.shared.editLive
import iron.shared.liveWorkout
import iron.shared.logLive
import iron.shared.startLive
import iron.shared.startQuickLive
import iron.shared.swapLive
import iron.shared.trainToday
import iron.shared.undoLive
import iron.shared.undoSwapLive

/**
 * After a sync: [complete] when the engine holds every set it can plan for,
 * [outside] counts logged sets it won't take (a lift it doesn't know, or a set
 * more than the day has room for), and [starts] is the
 * weight to fill in for a set still to do, by set id. [reasons] are the engine's
 * own words for what it turned down in this sync.
 */
data class LiveSync(val complete: Boolean, val outside: Int, val starts: Map<String, Double>, val reasons: Set<String> = emptySet(),
  /** The engine's row for each set, and its slot for each lift, by the logger's ids. */
  val rows: Map<String, String> = emptyMap(), val slots: Map<String, String> = emptyMap(),
)

class EngineLive {
  /** A lift of the logger the engine can hold. Its sets keep their place, counted from 0. */
  private class Wanted(val exercise: WorkoutExercise, quick: Boolean) {
    val swap = exercise.swappedTo
    // In a quick workout every lift is one the lifter added: the engine knows it by its catalog id.
    val added = exercise.addedAs ?: exercise.catalogId.takeIf { quick }
    /** The program's own sets, then the ones the lifter put after them. */
    val sets: List<Pair<Int, ExerciseSet>> = run {
      val (extra, own) = exercise.sets.filter { it.type != SetType.WarmUp }.partition { it.isUserAdded }
      // A planned lift whose other sets moved to a swap keeps its sets' own places.
      val places = own.mapIndexed { n, s -> (if (swap == null && added == null) s.id.removePrefix("${exercise.id}_").toIntOrNull() else null) ?: n }
      val after = (places.maxOrNull() ?: -1) + 1
      own.mapIndexed { n, s -> places[n] to s } + extra.mapIndexed { n, s -> after + n to s }
    }
    val done = sets.filter { (_, s) -> s.isLogged && s.reps > 0 }
    /** What the engine holds it as, when that isn't the planned lift. */
    val other = swap ?: added
    fun isIn(l: LiveLift) = if (other != null) l.exerciseId == other else l.slotId == exercise.slotId
  }

  // Sets the engine turned down, so the same one isn't sent again after every tap.
  private val refused = mutableSetOf<String>()

  // A shortened workout takes no added or swapped lift, so it carries on as the whole one.
  private var whole = false

  private fun logged(s: ExerciseSet) = LoggedSet(s.load, s.reps, s.rir.takeIf { s.rirRated })

  /** [quick]: the logger holds a quick workout, outside the program, which the engine starts at its first logged set. */
  suspend fun sync(engine: SharedEngine, exercises: List<WorkoutExercise>, minutes: Int?, quick: Boolean = false): LiveSync {
    val (known, unknown) = exercises.partition { if (quick) it.catalogId != null else ':' in it.id || it.addedAs != null }
    var outside = unknown.sumOf { ex -> ex.sets.count { it.isLogged && it.type != SetType.WarmUp && it.reps > 0 } }
    val wanted = known.map { Wanted(it, quick) }
    var live = engine.liveWorkout()
    if (wanted.all { it.done.isEmpty() }) {
      // The only set was taken back: the program is free to change again.
      if (live != null) engine.discardLive()
      refused.clear()
      whole = false
      return LiveSync(true, outside, emptyMap())
    }
    if (live == null && quick) {
      refused.clear()
      // The lifts with a set logged; the others join once they have one.
      val start = engine.startQuickLive(wanted.filter { it.done.isNotEmpty() }.map { w ->
        val first = logged(w.done.first().second)
        QuickLift(w.other!!, w.sets.size, first.reps, first.rir)
      })
      live = start.workout ?: return LiveSync(false, outside, emptyMap(), setOfNotNull(start.reason))
    }
    if (live == null) {
      refused.clear()
      engine.trainToday()
      val first = wanted.filter { it.swap == null && it.added == null && it.done.isNotEmpty() }.associate { it.exercise.slotId to logged(it.done.first().second) }
      // A shorter workout can need a weight for a lift it leaves out. The whole one doesn't.
      var start = engine.startLive(minutes.takeUnless { whole }, first)
      if (start.workout == null && minutes != null && !whole) start = engine.startLive(null, first)
      // A main lift needs its weight before the start, also when it is swapped before its first set.
      val swapped = wanted.filter { it.swap != null && it.done.isNotEmpty() && it.exercise.slotId !in first }.associate { it.exercise.slotId to logged(it.done.first().second) }
      if (start.workout == null && swapped.isNotEmpty()) start = engine.startLive(null, swapped + first)
      live = start.workout ?: return LiveSync(false, outside, emptyMap(), setOfNotNull(start.reason))
    }
    var now: LiveWorkout = live
    var missed = 0
    val reasons = mutableSetOf<String>()
    fun take(change: LiveChange): Boolean { change.reason?.let(reasons::add); change.workout?.let { now = it }; return change.workout != null }
    fun lift(w: Wanted) = now.lifts.find(w::isIn)

    // First what the logger no longer has, so its places are free.
    for (l in now.lifts) {
      val w = wanted.find { it.isIn(l) }
      l.sets.forEachIndexed { place, set -> if (set.done != null && w?.done?.none { it.first == place } != false && !take(engine.undoLive(set))) missed++ }
    }
    // A swap the logger took back, the newest first, gives the lift it stood in for its sets again.
    while (true) {
      val gone = now.lifts.lastOrNull { l -> l.swappedFrom != null && wanted.none { it.isIn(l) } && l.sets.all { it.done == null } && now.lifts.none { it.swappedFrom == l.slotId } } ?: break
      if (!take(engine.undoSwapLive(gone.slotId))) break
    }
    for (w in wanted) {
      if (w.done.isEmpty()) continue
      val first = logged(w.done.first().second)
      if (lift(w) == null) {
        val key = "${w.exercise.id}:${first.loadLbs}"
        val made = if (key in refused) false else take(when {
          w.added != null -> engine.addLive(w.other!!, w.sets.size, first)
          w.swap != null -> engine.swapLive(w.exercise.slotId, w.swap, first)
          else -> LiveChange(null, "NOT_IN_WORKOUT")
        })
        if (!made && minutes != null && !whole && key !in refused) {
          whole = true
          engine.discardLive()
          return sync(engine, exercises, minutes, quick)
        }
        if (!made || lift(w) == null) { refused += key; missed += w.done.size; continue }
      }
      for ((place, s) in w.done) {
        val set = logged(s)
        if (lift(w)!!.sets.getOrNull(place) == null) take(engine.addLiveSet(lift(w)!!.slotId))
        val at = lift(w)!!.sets.getOrNull(place)
        // The day has no room for one more set: it stays on the phone, and finishing says so.
        if (at == null) { if (s.isUserAdded) outside++ else missed++; continue }
        val key = "${at.rowId}:${set.loadLbs}:${set.reps}:${set.rir}"
        val held = when {
          key in refused -> false
          at.holds(set) -> true
          at.done != null -> take(engine.editLive(at, set))
          at.pending -> take(engine.logLive(at, set))
          // Skipped in the engine: back to do, then logged.
          else -> take(engine.undoLive(at)) && take(engine.logLive(at, set))
        }
        if (!held) { refused += key; missed++ }
      }
    }
    val starts = wanted.flatMap { w ->
      val sets = lift(w)?.sets.orEmpty()
      w.sets.filter { (_, s) -> !s.isLogged }.mapNotNull { (place, s) -> sets.getOrNull(place)?.startLbs?.takeIf { it > 0 }?.let { s.id to it } }
    }.toMap()
    val rows = wanted.flatMap { w -> w.sets.mapNotNull { (place, s) -> lift(w)?.sets?.getOrNull(place)?.let { s.id to it.rowId } } }.toMap()
    val slots = wanted.mapNotNull { w -> lift(w)?.let { w.exercise.id to it.slotId } }.toMap()
    return LiveSync(missed == 0, outside, starts, reasons, rows, slots)
  }
}

/** The engine's suggestions on the logger's own lift and sets. */
data class LoggerAdvice(val exerciseId: String, val nextSetId: String?, val restSetId: String?, val advice: iron.shared.WorkoutAdvice)

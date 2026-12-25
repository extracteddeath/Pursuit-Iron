// Pursuit Iron — engine/EngineHistory.kt
//
// The engine's records and trend for a lift (iron.shared.LiftInfo), in the
// shapes the lift sheet draws. The phone also keeps workouts the engine never
// saw (quick workouts), so its own numbers stay when the engine has fewer.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.LiftAnalyticsSnapshot
import io.github.extracteddeath.pursuitiron.model.LiftRecordProfile
import io.github.extracteddeath.pursuitiron.model.PrEvent
import io.github.extracteddeath.pursuitiron.model.PrRecordEngine
import io.github.extracteddeath.pursuitiron.model.PrType
import io.github.extracteddeath.pursuitiron.model.RepBestEntry
import io.github.extracteddeath.pursuitiron.model.RepBucketStat
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import io.github.extracteddeath.pursuitiron.model.ExerciseSet
import iron.shared.LiftInfo
import iron.shared.LiftRecords
import iron.shared.SetRecord
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToInt

object EngineHistory {
  /** The logger's badge for each record the engine names on one set. */
  val recordTypes = mapOf(
    "estimated1RM" to PrType.E1rm, "heaviestLoad" to PrType.Weight, "highestSetVolume" to PrType.SetVolume, "loadAtReps" to PrType.RepCountBest,
  )

  fun events(exercise: WorkoutExercise, set: ExerciseSet, records: List<SetRecord>): List<PrEvent> = records.mapNotNull { r ->
    val type = recordTypes[r.metric] ?: return@mapNotNull null
    PrEvent(
      id = "${exercise.id}_${r.metric}_${System.currentTimeMillis()}", exerciseId = PrRecordEngine.recordKey(exercise.catalogId, exercise.name, exercise.id),
      exerciseName = exercise.name, type = type, headline = "${exercise.name} · ${r.label}", detail = "${set.loadText} lb × ${set.reps}",
      valueLabel = r.value, deltaLabel = r.up, dateLabel = "Today", reps = set.reps,
    )
  }

  private fun day(at: Long) = DateTimeFormatter.ofPattern("MMM d", Locale.getDefault()).format(Instant.ofEpochMilli(at).atZone(ZoneId.systemDefault()))

  /** [phone] with the engine's numbers, or null when the engine is missing a workout or a set the phone has. */
  fun snapshot(info: LiftInfo?, phone: LiftAnalyticsSnapshot): LiftAnalyticsSnapshot? {
    val past = phone.sessionHistory.filterNot { it.isToday }
    if (info == null || info.sessionCount != past.size || info.setCount != past.sumOf { it.sets.size }) return null
    return phone.copy(
      e1rmPoints = info.e1rm.map { day(it.at) to it.value.toFloat() },
      volumePoints = info.volume.map { day(it.at) to it.value.toFloat() },
      repBuckets = info.repRanges.map { (label, sets) -> RepBucketStat(label, sets, 0) },
      // Both lists run latest first. A session without an estimate shows none.
      sessionHistory = phone.sessionHistory.filter { it.isToday } + past.zip(info.history) { mine, its -> mine.copy(topE1rm = its.e1rm?.roundToInt() ?: 0) },
      bestE1rmLbs = info.bestE1rm?.value?.roundToInt() ?: 0,
      totalLoggedSets = info.setCount, totalTonnageLbs = info.tonnage.roundToInt(), avgRepsPerSet = info.averageReps?.toFloat() ?: 0f,
      trendDeltaLbs = info.trend?.first?.roundToInt() ?: 0, trendDeltaPct = info.trend?.second?.toFloat() ?: 0f,
    )
  }

  /** A lift's records from the engine's saved workouts, as the lists and the logger show them. */
  fun records(r: LiftRecords, name: String) = LiftRecordProfile(
    exerciseId = r.exerciseId, exerciseName = name,
    heaviestWeightLbs = r.heaviest?.value?.roundToInt() ?: 0, bestE1rmLbs = r.bestE1rm?.value?.roundToInt() ?: 0,
    bestSetVolume = r.bestSet?.value?.roundToInt() ?: 0, bestSessionVolume = r.bestSession?.value?.roundToInt() ?: 0,
    bestByRepCount = r.repMaxes.associate { it.reps to RepBestEntry(it.reps, it.load.roundToInt(), (it.load * it.reps).roundToInt(), 0, day(it.at), exactLbs = it.load) },
  )

  fun records(info: LiftInfo, id: String, name: String) = LiftRecordProfile(
    exerciseId = id, exerciseName = name,
    heaviestWeightLbs = info.heaviest?.value?.roundToInt() ?: 0, bestE1rmLbs = info.bestE1rm?.value?.roundToInt() ?: 0,
    bestSetVolume = info.bestSet?.value?.roundToInt() ?: 0, bestSessionVolume = info.bestSession?.value?.roundToInt() ?: 0,
    bestByRepCount = info.repMaxes.associate { it.reps to RepBestEntry(it.reps, it.load.roundToInt(), (it.load * it.reps).roundToInt(), 0, day(it.at), exactLbs = it.load) },
  )
}

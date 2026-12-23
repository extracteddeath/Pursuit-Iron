// Pursuit Iron — engine/EngineDetails.kt
//
// Program details for a program the engine built: one block of its weeks, with
// the sets, muscles and doses the engine planned.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.BlockMuscleMatrixRow
import io.github.extracteddeath.pursuitiron.model.BlockWeekWavePoint
import iron.shared.PlanWeek

/** One lift's dose in each week of the block; "—" in a week without it. */
data class LiftDoses(val name: String, val day: String, val weeks: List<String>)

data class BlockDetails(
  val title: String,
  val weeks: List<PlanWeek>,
  val wave: List<BlockWeekWavePoint>,
  val muscles: List<BlockMuscleMatrixRow>,
  val lifts: List<LiftDoses>,
) {
  val hasRecovery get() = wave.any { it.isDeload }
}

object EngineDetails {
  private fun recovery(w: PlanWeek) = w.phase == "Recovery" || w.phase == "Deload"

  /** The program's blocks in order. */
  fun blocks(weeks: List<PlanWeek>): List<BlockDetails> {
    val runs = mutableListOf<MutableList<PlanWeek>>()
    weeks.forEach { w -> if (runs.lastOrNull()?.last()?.blockId == w.blockId) runs.last() += w else runs += mutableListOf(w) }
    return runs.map(::block)
  }

  private fun block(weeks: List<PlanWeek>): BlockDetails {
    val names = weeks.flatMap { w -> w.muscles.map { it.name } }.distinct()
    // A lift keeps its row while it stays on the same day, whatever its place there.
    val rows = weeks.flatMap { w -> w.days.flatMap { d -> d.preview.map { d.dayId to it.first } } }.distinct()
    val days = weeks.flatMap { it.days }.associate { it.dayId to it.title }
    return BlockDetails(
      title = weeks.first().phase, weeks = weeks,
      wave = weeks.map { BlockWeekWavePoint(it.week, it.planned, recovery(it)) },
      muscles = names.map { name ->
        val each = weeks.map { w -> w.muscles.find { it.name == name } }
        BlockMuscleMatrixRow(name, each.map { m -> m?.let { it.direct + it.credited } ?: 0f }, 0, 0, each.map { m -> m != null && m.direct < m.minimum })
      },
      lifts = rows.sortedBy { (day, _) -> days.keys.indexOf(day) }.map { (day, lift) ->
        LiftDoses(lift, days.getValue(day), weeks.map { w -> w.days.find { it.dayId == day }?.preview?.find { it.first == lift }?.second ?: "—" })
      },
    )
  }
}

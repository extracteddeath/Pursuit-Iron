// Pursuit Iron — model/LoggerSetCard.kt
//
// The bar and the live estimated max on the logger's set card. These follow
// every tap, so they are worked out here rather than asked of the engine;
// EngineCheckInTest holds them to its own answers (rewrite-engine/logger-set-card.mjs).

package io.github.extracteddeath.pursuitiron.model

import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.roundToLong

object LoggerSetCard {
    /** Estimated max for one to ten reps; null otherwise, because more reps say too little about strength. */
    fun e1rm(loadLbs: Double, reps: Int): Double? {
        if (loadLbs <= 0 || reps !in 1..10) return null
        val hundredths = (loadLbs * 100).roundToLong()
        return (if (reps == 1) hundredths else (hundredths * (30 + reps) / 30.0).roundToLong()) / 100.0
    }

    fun e1rmText(loadLbs: Double, reps: Int): String = e1rm(loadLbs, reps)?.let { "e1RM ${it.roundToInt()} lb" } ?: "e1RM —"

    /** What goes on the bar, or null when these plates can't make the load exactly. */
    fun barText(loadLbs: Double, barLbs: Int, platePairs: Map<Double, Int>?): String? {
        if (loadLbs <= 0) return "Bar ${loadText(barLbs.toDouble())} lb"
        val plates = plates(loadLbs, barLbs, platePairs) ?: return null
        return if (plates.isEmpty()) "Bar only · $barLbs lb" else plates.joinToString(" · ") { if (it % 1.0 == 0.0) "${it.toInt()}" else "$it" } + " / side"
    }

    /** The plates on one side, heaviest first. With no gym known it draws a standard rack; a plate the gym has none of is never used. */
    fun plates(loadLbs: Double, barLbs: Int, platePairs: Map<Double, Int>?): List<Double>? {
        val rack = platePairs?.filterValues { it > 0 } ?: listOf(45.0, 35.0, 25.0, 10.0, 5.0, 2.5).associateWith { if (it == 45.0) 10 else 4 }
        var left = (loadLbs - barLbs) / 2
        if (left < -0.001) return null
        val out = mutableListOf<Double>()
        rack.keys.sortedDescending().forEach { plate ->
            repeat(rack.getValue(plate)) { if (left + 0.001 >= plate) { out += plate; left -= plate } }
        }
        return out.takeIf { abs(left) < 0.001 }
    }
}

// Pursuit Iron — engine/EngineGym.kt
//
// The active gym as the engine's gym (iron.shared.HostGym), so the engine can
// set loads for barbell, smith and dumbbell lifts. Machines and cables have no
// known stack yet: they stay the lifter's to load, as before. Once the gym
// screen records stacks and attachments (#1355), they go in HostGym.stations.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.GymProfile
import iron.shared.HostGym

object EngineGym {
  fun from(g: GymProfile): HostGym {
    val on = g.machines.filter { it.enabled }.map { it.id }.toSet()
    // The logger keeps whole pounds, so only plates that add whole pounds per
    // pair, and dumbbells in whole-pound steps (the 2.5 lb step becomes 5).
    val plates = g.platePairsOwned.filter { (w, n) -> w > 0 && n > 0 && (w * 2) % 1.0 == 0.0 }
    val d = g.dumbbells
    val hasDumbbells = d.maxLbs > 0 && d.minLbs > 0 && d.minLbs <= d.maxLbs
    val equipment = buildList {
      if (plates.isNotEmpty()) add("barbell")
      if ("power_rack" in on) addAll(listOf("rack", "bench", "inclinebench"))
      if (hasDumbbells) add("dumbbell")
      if ("pullup_bar" in on) add("pullup_bar")
      if ("cables" in on) add("cable")
      if (g.machines.any { it.enabled && it.category == "Machines" && it.id != "smith" }) add("machine")
      if ("leg_press" in on) add("leg_press")
      if ("smith" in on) add("smith")
    }
    return HostGym(
      id = g.id,
      label = g.name,
      equipment = equipment,
      barbellLbs = if (plates.isNotEmpty()) g.barWeights.barbellLbs.toDouble() else null,
      platePairs = plates.toSortedMap(compareByDescending { it }),
      smithLbs = if ("smith" in on && plates.isNotEmpty()) g.barWeights.smithBarLbs.toDouble() else null,
      dumbbellMinLbs = if (hasDumbbells) d.minLbs.toDouble() else null,
      dumbbellMaxLbs = if (hasDumbbells) d.maxLbs.toDouble() else null,
      dumbbellStepLbs = if (hasDumbbells) (if (d.stepLbs <= 2) 5 else d.stepLbs).toDouble() else null,
    )
  }
}

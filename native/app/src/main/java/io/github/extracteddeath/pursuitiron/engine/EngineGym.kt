// Pursuit Iron — engine/EngineGym.kt
//
// The active gym as the engine's gym (iron.shared.HostGym), so the engine can
// set loads for barbell, smith and dumbbell lifts, and for cable stations and
// machines whose weight stack is set (cable lifts with the station's
// attachments). Anything without a stack stays the lifter's to load.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.GymProfile
import io.github.extracteddeath.pursuitiron.model.GymStations
import iron.shared.HostGym
import iron.shared.HostStation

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
      stations = stations(g),
    )
  }

  private fun stations(g: GymProfile): List<HostStation> {
    // The old single attachments switch named V-bar, rope and straight bar.
    val legacy = if (g.machines.any { it.id == "attachments" && it.enabled }) GymStations.LEGACY_ATTACHMENTS else emptyList()
    return g.machines.filter { it.enabled && GymStations.takesStack(it) }.mapNotNull { m ->
      val st = m.stack?.takeIf { it.stepLbs > 0 && it.minLbs >= 0 && it.minLbs <= it.maxLbs } ?: return@mapNotNull null
      val cable = GymStations.isCable(m)
      HostStation(
        id = m.id, label = m.name, kind = if (cable) "cable" else "machine",
        minLbs = st.minLbs.toDouble(), maxLbs = st.maxLbs.toDouble(), stepLbs = st.stepLbs.toDouble(),
        attachments = if (!cable) emptyList() else m.attachments.ifEmpty { legacy },
        exerciseIds = if (cable) emptyList() else GymStations.MACHINE_LIFTS[m.id].orEmpty(),
      )
    }
  }
}

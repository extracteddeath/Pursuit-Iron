// Pursuit Iron — engine/EngineGym.kt
//
// The active gym as the engine's gym (iron.shared.HostGym), so the engine can
// set loads for barbell, smith and dumbbell lifts, and for cable stations and
// machines whose weight stack is set (cable lifts with the station's
// attachments). Anything without a stack stays the lifter's to load.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.DumbbellInventory
import io.github.extracteddeath.pursuitiron.model.GymProfile
import io.github.extracteddeath.pursuitiron.model.GymStations
import io.github.extracteddeath.pursuitiron.model.GymType
import iron.shared.BuilderChoices
import iron.shared.CatalogLift
import iron.shared.HostGym
import iron.shared.HostStation

object EngineGym {
  fun from(g: GymProfile): HostGym {
    val on = g.machines.filter { it.enabled }.map { it.id }.toSet()
    // The logger keeps whole pounds, so only plates that add whole pounds per
    // pair. Dumbbells keep their own step.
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
      dumbbellStepLbs = if (hasDumbbells) dumbbellStep(d) else null,
      stations = stations(g),
    )
  }

  /** The profile keeps a 2.5 lb step as 2 (DumbbellInventory). */
  private fun dumbbellStep(d: DumbbellInventory): Double = when {
    d.stepLbs == 2 -> 2.5
    d.stepLbs <= 0 -> 5.0
    else -> d.stepLbs.toDouble()
  }

  /** The − / + step for a lift in the logger: the dumbbells' own when it uses them, otherwise 5 lb. */
  fun loadStep(g: GymProfile, lift: CatalogLift?): Double =
    if (lift != null && "dumbbell" in lift.setups.first()) dumbbellStep(g.dumbbells) else 5.0

  /**
   * The same choices, for this gym: its equipment, without the machine lifts it
   * doesn't have. The engine's "machine" covers every machine on a full gym
   * floor, so a home gym with one leg curl would otherwise get a pec deck.
   */
  fun fit(choices: BuilderChoices, g: GymProfile, catalog: List<CatalogLift>): BuilderChoices =
    choices.copy(equipment = from(g).equipment, excludedExerciseIds = missingMachineLifts(g, catalog))

  /**
   * Lifts that need a machine this gym doesn't have. A commercial gym has a full
   * floor, less any listed machine switched off. Any other gym has only the
   * machines it lists; one the lifter added counts for the lifts it is named after.
   */
  fun missingMachineLifts(g: GymProfile, catalog: List<CatalogLift>): List<String> {
    val (on, off) = g.machines.filter { it.category == "Machines" && it.id != "smith" }.partition { it.enabled }
    val named = on.filter { it.id !in GymStations.MACHINE_LIFTS }.map { it.name.trim().lowercase() }.filter { it.isNotEmpty() }
    val owned = on.flatMap { GymStations.MACHINE_LIFTS[it.id].orEmpty() }.toSet()
    val switchedOff = off.flatMap { GymStations.MACHINE_LIFTS[it.id].orEmpty() }.toSet()
    val everything = from(g).equipment.toSet()
    val withoutMachines = everything - setOf("machine", "leg_press")
    return catalog.filter { lift ->
      val name = lift.name.lowercase()
      val here = lift.id in owned || named.any { it in name || name in it }
      !here && lift.possibleWith(everything) && !lift.possibleWith(withoutMachines) &&
        (g.gymType != GymType.Commercial || lift.id in switchedOff)
    }.map { it.id }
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

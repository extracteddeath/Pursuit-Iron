// Pursuit Iron — engine/EngineGym.kt
//
// The active gym as the engine's gym (iron.shared.HostGym), so the engine can
// set loads for barbell, smith and dumbbell lifts, and for cable stations and
// machines whose weight stack is set (cable lifts with the station's
// attachments). Anything without a stack stays the lifter's to load.
package io.github.extracteddeath.pursuitiron.engine

import io.github.extracteddeath.pursuitiron.model.DumbbellInventory
import io.github.extracteddeath.pursuitiron.model.GymGear
import io.github.extracteddeath.pursuitiron.model.GymProfile
import io.github.extracteddeath.pursuitiron.model.GymStations
import iron.shared.BuilderChoices
import iron.shared.CatalogLift
import iron.shared.GearFit
import iron.shared.HostGym
import iron.shared.HostStation

object EngineGym {
  fun from(g: GymProfile): HostGym {
    val on = GymGear.of(g).toSet()
    fun oneOf(vararg items: String) = items.any { it in on }
    // The logger keeps whole pounds, so only plates that add whole pounds per
    // pair. Dumbbells keep their own step.
    val plates = g.platePairsOwned.filter { (w, n) -> w > 0 && n > 0 && (w * 2) % 1.0 == 0.0 }
    val d = g.dumbbells
    val hasDumbbells = d.maxLbs > 0 && d.minLbs > 0 && d.minLbs <= d.maxLbs
    val equipment = buildList {
      if (plates.isNotEmpty() && oneOf("barbell", "ezbar", "trapbar", "landmine")) add("barbell")
      if (oneOf("bench", "inclinebench", "declinebench", "preacher")) add("bench")
      if (hasDumbbells && "dumbbell" in on) add("dumbbell")
      listOf("rack", "inclinebench", "bands", "pullup_bar", "leg_press", "smith", "abwheel", "wristroller", "gripper", "neckharness").filterTo(this) { it in on }
      if (g.machines.any { it.enabled && GymStations.isStation(it) }) add("cable")
      if (on.any { it in MACHINES } || addedMachines(g).isNotEmpty()) add("machine")
    }
    return HostGym(
      id = g.id,
      label = g.name,
      equipment = equipment,
      barbellLbs = if ("barbell" in equipment) g.barWeights.barbellLbs.toDouble() else null,
      platePairs = plates.toSortedMap(compareByDescending { it }),
      smithLbs = if ("smith" in on && plates.isNotEmpty()) g.barWeights.smithBarLbs.toDouble() else null,
      dumbbellMinLbs = if ("dumbbell" in equipment) d.minLbs.toDouble() else null,
      dumbbellMaxLbs = if ("dumbbell" in equipment) d.maxLbs.toDouble() else null,
      dumbbellStepLbs = if ("dumbbell" in equipment) dumbbellStep(d) else null,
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

  /** Items the engine's one word "machine" stands for. */
  private val MACHINES: Set<String> =
    GymGear.GROUPS.filter { (group, _) -> group.endsWith("machines") }.flatMap { (_, items) -> items.map { it.first } }.toSet() - "smith" + "reversehyper"

  /** Machines the lifter added by name. */
  private fun addedMachines(g: GymProfile) = g.machines.filter { it.enabled && GymGear.isCustom(it) && it.category == "Machines" && it.id !in GymStations.MACHINE_LIFTS }

  /**
   * The same choices, for this gym: its equipment, without the lifts it can't
   * do. [fit] is the engine's own answer for the gym's items. A machine added by
   * name brings back the lifts it is named after.
   */
  fun fit(choices: BuilderChoices, g: GymProfile, fit: GearFit, catalog: List<CatalogLift>): BuilderChoices {
    val added = addedMachines(g).map { it.name.trim().lowercase() }.filter { it.isNotEmpty() }
    if (added.isEmpty()) return choices.copy(equipment = fit.equipment, excludedExerciseIds = fit.excludedExerciseIds)
    val equipment = (fit.equipment + "machine").distinct()
    val opened = catalog.filter { it.possibleWith(equipment.toSet()) && !it.possibleWith(fit.equipment.toSet()) }.map { it.id }
    val named = catalog.filter { lift -> lift.name.lowercase().let { name -> added.any { it in name || name in it } } }.map { it.id }.toSet()
    return choices.copy(equipment = equipment, excludedExerciseIds = (fit.excludedExerciseIds + opened).distinct() - named)
  }

  private fun stations(g: GymProfile): List<HostStation> {
    // The gym's attachments in the registry's names, for a station without its own list.
    val shared = GymGear.of(g).filter { it.startsWith("attachment:") }.flatMap {
      when (val name = it.substringAfter(':')) { "handle" -> listOf("single_handle", "d_handle"); "dual_rope" -> listOf("rope"); else -> listOf(name) }
    }.distinct()
    return g.machines.filter { it.enabled && GymStations.takesStack(it) }.mapNotNull { m ->
      val st = m.stack?.takeIf { it.stepLbs > 0 && it.minLbs >= 0 && it.minLbs <= it.maxLbs } ?: return@mapNotNull null
      val cable = GymStations.isCable(m)
      HostStation(
        id = m.id, label = m.name, kind = if (cable) "cable" else "machine",
        minLbs = st.minLbs.toDouble(), maxLbs = st.maxLbs.toDouble(), stepLbs = st.stepLbs.toDouble(),
        attachments = if (!cable) emptyList() else m.attachments.ifEmpty { shared },
        exerciseIds = if (cable) emptyList() else GymStations.MACHINE_LIFTS[m.id].orEmpty(),
      )
    }
  }
}

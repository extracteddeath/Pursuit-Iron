// Pursuit Iron — EngineGymTest.kt
//
// The active gym as the engine's gym: barbell plates, smith only when it is
// switched on, dumbbells in whole-pound steps, and the builder's equipment names.

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.engine.EngineGym
import io.github.extracteddeath.pursuitiron.model.DumbbellInventory
import io.github.extracteddeath.pursuitiron.model.GymGear
import io.github.extracteddeath.pursuitiron.model.GymProfile
import io.github.extracteddeath.pursuitiron.model.GymType
import io.github.extracteddeath.pursuitiron.model.MachineToggleItem
import io.github.extracteddeath.pursuitiron.model.PursuitSeedData
import io.github.extracteddeath.pursuitiron.model.WeightStack
import iron.shared.BuilderChoices
import iron.shared.GraalRuntime
import iron.shared.MemoryStore
import iron.shared.SharedEngine
import iron.shared.catalog
import iron.shared.fitGymGear
import iron.shared.gymGear
import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class EngineGymTest {
  private val home = PursuitSeedData.initialGyms.first { it.id == "home" }

  // A home gym with a few machines and a cable, as a lifter might pick it.
  private val gear = GymGear.PRESETS.getValue("home") +
    listOf("inclinebench", "leg_press", "legcurl", "hacksquat", "cable", "attachment:rope", "attachment:v_bar", "attachment:straight_bar")
  private val equipped = home.copy(machines = GymGear.items(gear))

  private fun switchOff(gym: GymProfile, vararg ids: String) =
    gym.copy(machines = gym.machines.map { if (it.id in ids) it.copy(enabled = false) else it })

  @Test
  fun homeGymMapsToTheEnginesGym() {
    val g = EngineGym.from(equipped)
    assertEquals(45.0, g.barbellLbs)
    assertEquals(listOf(45.0, 35.0, 25.0, 10.0, 5.0, 2.5), g.platePairs.keys.toList())
    assertNull("smith is switched off at home", g.smithLbs)
    assertEquals(listOf(5.0, 75.0, 5.0), listOf(g.dumbbellMinLbs, g.dumbbellMaxLbs, g.dumbbellStepLbs))
    assertEquals(
      setOf("barbell", "rack", "bench", "inclinebench", "dumbbell", "pullup_bar", "cable", "machine", "leg_press"),
      g.equipment.toSet(),
    )
    assertEquals(setOf("barbell", "rack", "bench", "dumbbell", "pullup_bar"), EngineGym.from(home).equipment.toSet())
  }

  @Test
  fun platesStayWholePoundsAndDumbbellsKeepTheirStep() {
    val g = EngineGym.from(home.copy(platePairsOwned = mapOf(45.0 to 2, 1.25 to 2), dumbbells = DumbbellInventory(5, 50, 2)))
    assertEquals("a 1.25 lb pair adds 2.5 lb, which the logger can't show", listOf(45.0), g.platePairs.keys.toList())
    assertEquals("a 2.5 lb step is kept as 2 in the profile", 2.5, g.dumbbellStepLbs)
  }

  @Test
  fun noPlatesNoBarbell() {
    val g = EngineGym.from(home.copy(platePairsOwned = emptyMap()))
    assertNull(g.barbellLbs); assertTrue("barbell" !in g.equipment)
  }

  @Test
  fun noStackNoStation() {
    assertTrue("cables and machines stay manual until a stack is set", EngineGym.from(equipped).stations.isEmpty())
  }

  @Test
  fun stacksBecomeStationsWithAttachments() {
    val gym = equipped.copy(machines = equipped.machines.map {
      when (it.id) {
        "cables" -> it.copy(stack = WeightStack(5, 200, 5), attachments = listOf("rope", "lat_bar"))
        "leg_curl" -> it.copy(stack = WeightStack(10, 150, 10))
        "pullup_bar" -> it.copy(stack = WeightStack(10, 100, 10))
        else -> it
      }
    })
    val st = EngineGym.from(gym).stations.associateBy { it.id }
    assertEquals(setOf("cables", "leg_curl"), st.keys)
    assertEquals("cable", st.getValue("cables").kind)
    assertEquals(listOf("rope", "lat_bar"), st.getValue("cables").attachments)
    assertEquals(listOf(5.0, 200.0, 5.0), st.getValue("cables").let { listOf(it.minLbs, it.maxLbs, it.stepLbs) })
    assertEquals("machine", st.getValue("leg_curl").kind)
    assertEquals(listOf("seated_leg_curl"), st.getValue("leg_curl").exerciseIds)
  }

  @Test
  fun aStationWithoutItsOwnAttachmentsHasTheGyms() {
    val gym = equipped.copy(machines = equipped.machines.map { if (it.id == "cables") it.copy(stack = WeightStack(5, 200, 5)) else it })
    assertEquals(setOf("rope", "v_bar", "straight_bar"), EngineGym.from(gym).stations.single().attachments.toSet())
    val none = switchOff(gym, "attachment:rope", "attachment:v_bar", "attachment:straight_bar")
    assertTrue(EngineGym.from(none).stations.single().attachments.isEmpty())
  }

  @Test
  fun aGymSavedBeforeTheListKeepsWhatItHad() {
    fun old(id: String, on: Boolean, category: String = "Machines") = MachineToggleItem(id, id, "", on, category)
    val stack = WeightStack(10, 150, 10)
    val saved = home.copy(machines = listOf(
      old("power_rack", true, "Racks & Free Weights"), old("pullup_bar", false, "Racks & Free Weights"),
      old("hack_a", false), old("hack_b", true), old("leg_curl", true).copy(stack = stack), old("smith", false),
      old("cables", true, "Cables & Attachments"), old("attachments", true, "Cables & Attachments"),
      old("custom_1", true).copy(name = "Belt squat"),
    ))
    val gym = GymGear.complete(saved)
    assertEquals(
      setOf("barbell", "dumbbell", "rack", "bench", "inclinebench", "hacksquat", "legcurl", "cable", "attachment:rope", "attachment:v_bar", "attachment:straight_bar"),
      GymGear.of(gym).toSet(),
    )
    assertEquals(stack, gym.machines.first { it.id == "leg_curl" }.stack)
    assertEquals("an added station stays", "Belt squat", gym.machines.last().name)
    assertSame("already complete", gym, GymGear.complete(gym))
    // A commercial gym was treated as a full floor, except what it had switched off.
    val floor = GymGear.of(GymGear.complete(saved.copy(gymType = GymType.Commercial)))
    assertTrue("pecdeck" in floor && "latpulldown" in floor && "smith" !in floor && "pullup_bar" !in floor)
  }

  @Test
  fun theListAndItsRulesAreTheEngines() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-21").use { engine ->
      engine.start(File(System.getProperty("pursuit.engine.bundle")).readText())
      val options = engine.gymGear()
      assertEquals(options.groups, GymGear.GROUPS)
      assertEquals(options.presets.mapValues { it.value.toSet() }, GymGear.PRESETS.mapValues { it.value.toSet() })

      val catalog = engine.catalog()
      val base = BuilderChoices("A", "ulppl", 5, 60, listOf("hypertrophy_accumulation" to 5))
      suspend fun fit(gym: GymProfile) = EngineGym.fit(base, gym, engine.fitGymGear(GymGear.of(gym)), catalog)
      for (gym in PursuitSeedData.initialGyms + equipped) {
        assertEquals("${gym.name}: the gym and the builder name the same equipment", EngineGym.from(gym).equipment.toSet(), fit(gym).equipment.toSet())
      }

      val out = fit(equipped).excludedExerciseIds
      assertTrue("$out", out.containsAll(listOf("pec-deck", "machine-crunch", "leg_extension", "lat-pulldown", "cable_lateral_raise", "trap-bar-deadlift")))
      assertTrue("$out", listOf("seated_leg_curl", "leg_press", "hack_squat", "barbell_bench", "rope-pushdown").none { it in out })
      assertEquals(emptyList<String>(), fit(PursuitSeedData.initialGyms.first { it.id == "commercial" }).excludedExerciseIds)

      // A machine added by name brings back only the lifts it is named after.
      val added = home.copy(machines = home.machines + MachineToggleItem("custom_1", "Pec deck", "Custom station", true, "Machines"))
      val withPecDeck = fit(added)
      assertTrue("machine" in withPecDeck.equipment)
      assertTrue("pec-deck" !in withPecDeck.excludedExerciseIds && "machine-crunch" in withPecDeck.excludedExerciseIds)
    }
  }
}

// Pursuit Iron — EngineGymTest.kt
//
// The active gym as the engine's gym: barbell plates, smith only when it is
// switched on, dumbbells in whole-pound steps, and the builder's equipment names.

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.engine.EngineGym
import io.github.extracteddeath.pursuitiron.model.DumbbellInventory
import io.github.extracteddeath.pursuitiron.model.MachineToggleItem
import io.github.extracteddeath.pursuitiron.model.PursuitSeedData
import io.github.extracteddeath.pursuitiron.model.WeightStack
import iron.shared.BuilderChoices
import iron.shared.GraalRuntime
import iron.shared.MemoryStore
import iron.shared.SharedEngine
import iron.shared.catalog
import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EngineGymTest {
  private val home = PursuitSeedData.initialGyms.first { it.id == "home" }

  @Test
  fun homeGymMapsToTheEnginesGym() {
    val g = EngineGym.from(home)
    assertEquals(45.0, g.barbellLbs)
    assertEquals(listOf(45.0, 35.0, 25.0, 10.0, 5.0, 2.5), g.platePairs.keys.toList())
    assertNull("smith is switched off at home", g.smithLbs)
    assertEquals(listOf(5.0, 75.0, 5.0), listOf(g.dumbbellMinLbs, g.dumbbellMaxLbs, g.dumbbellStepLbs))
    assertTrue(g.equipment.containsAll(listOf("barbell", "rack", "bench", "dumbbell", "pullup_bar", "cable", "machine", "leg_press")))
    assertTrue("smith" !in g.equipment)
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
    assertTrue("cables and machines stay manual until a stack is set", EngineGym.from(home).stations.isEmpty())
  }

  @Test
  fun stacksBecomeStationsWithAttachments() {
    val gym = home.copy(machines = home.machines.map {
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
  fun theOldAttachmentsSwitchStillCounts() {
    val gym = home.copy(machines = home.machines.map { if (it.id == "cables") it.copy(stack = WeightStack(5, 200, 5)) else it })
    assertEquals(listOf("rope", "v_bar", "straight_bar"), EngineGym.from(gym).stations.single().attachments)
    val off = gym.copy(machines = gym.machines.map { if (it.id == "attachments") it.copy(enabled = false) else it })
    assertTrue(EngineGym.from(off).stations.single().attachments.isEmpty())
  }

  @Test
  fun programsLeaveOutMachinesTheGymDoesNotHave() = runBlocking {
    val catalog = SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-21").use { engine ->
      engine.start(File(System.getProperty("pursuit.engine.bundle")).readText())
      engine.catalog()
    }
    val missing = EngineGym.missingMachineLifts(home, catalog).toSet()
    assertTrue("$missing", missing.containsAll(listOf("pec-deck", "machine-crunch", "leg_extension", "machine_press")))
    // The home gym's own machines stay, and so does a lift dumbbells can do.
    assertTrue("$missing", listOf("seated_leg_curl", "leg_press", "hack_squat", "preacher_curl", "barbell_bench").none { it in missing })

    // A machine the lifter added by name counts.
    val added = home.copy(machines = home.machines + MachineToggleItem("custom_1", "Pec deck", "Custom station", true, "Machines"))
    assertTrue("pec-deck" !in EngineGym.missingMachineLifts(added, catalog))

    // A commercial gym has a full floor, except what is switched off.
    val commercial = PursuitSeedData.initialGyms.first { it.id == "commercial" }
    assertEquals(emptyList<String>(), EngineGym.missingMachineLifts(commercial, catalog))
    val noLegExt = commercial.copy(machines = commercial.machines.map { if (it.id == "leg_ext") it.copy(enabled = false) else it })
    assertEquals(listOf("leg_extension"), EngineGym.missingMachineLifts(noLegExt, catalog))

    val choices = EngineGym.fit(BuilderChoices("A", "ulppl", 5, 60, listOf("hypertrophy_accumulation" to 5)), home, catalog)
    assertEquals(EngineGym.from(home).equipment, choices.equipment)
    assertEquals(missing, choices.excludedExerciseIds.toSet())
  }
}

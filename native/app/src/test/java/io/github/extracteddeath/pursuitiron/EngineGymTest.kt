// Pursuit Iron — EngineGymTest.kt
//
// The active gym as the engine's gym: barbell plates, smith only when it is
// switched on, dumbbells in whole-pound steps, and the builder's equipment names.

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.engine.EngineGym
import io.github.extracteddeath.pursuitiron.model.DumbbellInventory
import io.github.extracteddeath.pursuitiron.model.PursuitSeedData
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
  fun loadsStayWholePounds() {
    val g = EngineGym.from(home.copy(platePairsOwned = mapOf(45.0 to 2, 1.25 to 2), dumbbells = DumbbellInventory(5, 50, 2)))
    assertEquals("a 1.25 lb pair adds 2.5 lb, which the logger can't show", listOf(45.0), g.platePairs.keys.toList())
    assertEquals(5.0, g.dumbbellStepLbs)
  }

  @Test
  fun noPlatesNoBarbell() {
    val g = EngineGym.from(home.copy(platePairsOwned = emptyMap()))
    assertNull(g.barbellLbs); assertTrue("barbell" !in g.equipment)
  }
}

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.ui.components.dropIndex
import org.junit.Assert.assertEquals
import org.junit.Test

class ReorderColumnTest {
  private val rows = listOf(100, 100, 200, 100, 100)

  @Test
  fun aDraggedRowPassesANeighbourOnceItCoversHalfOfIt() {
    val all = List(5) { true }
    assertEquals(3, dropIndex(3, 40f, rows, all))
    assertEquals(4, dropIndex(3, 60f, rows, all))
    assertEquals(1, dropIndex(1, 90f, rows, all))
    assertEquals(2, dropIndex(1, 110f, rows, all))
    assertEquals(0, dropIndex(3, -900f, rows, all))
    assertEquals(4, dropIndex(0, 900f, rows, all))
  }

  @Test
  fun itStopsAtARowThatKeepsItsPlace() {
    val accessories = listOf(false, false, true, true, true)
    assertEquals(2, dropIndex(4, -900f, rows, accessories))
    assertEquals(4, dropIndex(2, 900f, rows, accessories))
    assertEquals(1, dropIndex(1, -60f, rows, accessories))
  }
}

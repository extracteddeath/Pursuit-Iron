package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.model.BodyPath
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BodyPathTest {
    // Two shapes as the engine writes them (rewrite-engine/body-map-art.mjs).
    private val chest = "M101.5 77C108 73 116 73 122 76C126 88 131 98 137 105C136 114 128 120 118 120C110 120 104 117 101.5 113Z"
    private val neck = "M101.5 53L108 50L109 61C107 66 104 69 101.5 70Z"
    private val muscles = mapOf("chest" to listOf(BodyPath.points(chest)), "neck" to listOf(BodyPath.points(neck)))

    @Test
    fun readsEveryStepOfAPath() {
        assertEquals("MCCCCZ", BodyPath.parse(chest).joinToString("") { it.kind.toString() })
        assertEquals("MLLCZ", BodyPath.parse(neck).joinToString("") { it.kind.toString() })
        assertEquals(listOf(108f, 73f, 116f, 73f, 122f, 76f), BodyPath.parse(chest)[1].at)
        assertEquals("one letter can carry several curves", 2, BodyPath.parse("M0 0C1 1 2 2 3 3 4 4 5 5 6 6Z").count { it.kind == 'C' })
    }

    @Test
    fun aTapFindsItsMuscleOrTheNearestOneInReach() {
        assertTrue(BodyPath.contains(muscles.getValue("chest").single(), 115f, 95f))
        assertFalse(BodyPath.contains(muscles.getValue("chest").single(), 136f, 80f))
        assertEquals("chest", BodyPath.hit(muscles, 115f, 95f, 10f))
        assertEquals("a thumb beside the neck", "neck", BodyPath.hit(muscles, 113f, 58f, 10f))
        assertNull(BodyPath.hit(muscles, 100f, 300f, 10f))
    }
}

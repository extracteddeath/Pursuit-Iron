package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.model.EquipmentType
import io.github.extracteddeath.pursuitiron.model.needsWeight
import io.github.extracteddeath.pursuitiron.model.weightText
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** A set was logged at 0 lb when the plan had no weight yet and Log was pressed first. */
class MissingWeightTest {
    private val lift = SampleWorkout.exercises.first().copy(equipmentType = EquipmentType.Barbell)
    private val set = lift.sets.first().copy(isLogged = false).withLoad(0.0)

    @Test fun aLiftDoneWithWeightWaitsForOne() {
        assertTrue(lift.needsWeight(set))
        assertEquals("", lift.weightText(set))
        assertFalse(lift.needsWeight(set.withLoad(45.0)))
        assertEquals("45", lift.weightText(set.withLoad(45.0)))
        assertFalse(lift.needsWeight(set.copy(isLogged = true)))
    }

    @Test fun aPullUpOrABandNeedsNone() {
        for (type in listOf(EquipmentType.Bodyweight, EquipmentType.Band, EquipmentType.Small)) {
            assertFalse(lift.copy(equipmentType = type).needsWeight(set))
            assertEquals("0", lift.copy(equipmentType = type).weightText(set))
        }
    }
}

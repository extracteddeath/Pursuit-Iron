package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.data.ProgressPhoto
import io.github.extracteddeath.pursuitiron.data.ProgressPhotos
import io.github.extracteddeath.pursuitiron.data.cameraDate
import io.github.extracteddeath.pursuitiron.data.decodePhotos
import io.github.extracteddeath.pursuitiron.data.encodePhotos
import io.github.extracteddeath.pursuitiron.data.pair
import io.github.extracteddeath.pursuitiron.data.weightFor
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.ZoneId

class ProgressPhotosTest {
    private val day = 86_400_000L
    private val photos = listOf(ProgressPhoto("c", 40 * day, 176f), ProgressPhoto("b", 20 * day), ProgressPhoto("a", 10 * day, 180.5f))

    @Test
    fun comparesTheFirstCheckInOrTheChosenOneWithTheNewest() {
        val all = photos.pair()!!
        assertEquals("a" to "c", all.before.id to all.after.id)
        assertEquals(30, all.days)
        assertEquals(-4.5f, all.weightChange!!, 0.001f)
        val chosen = photos.pair("b")!!
        assertEquals("b", chosen.before.id)
        assertNull("no weight on one of them", chosen.weightChange)
        // The newest can't be compared with itself, and one photo has nothing beside it.
        assertEquals("a", photos.pair("c")!!.before.id)
        assertNull(photos.take(1).pair())
        assertNull(emptyList<ProgressPhoto>().pair())
    }

    @Test
    fun aPhotoCarriesTodaysWeightOnlyWhenItIsRecent() {
        assertEquals(180f, weightFor(98 * day, 100 * day, 180f))
        assertNull(weightFor(60 * day, 100 * day, 180f))
        assertNull(weightFor(100 * day, 100 * day, null))
    }

    @Test
    fun readsTheCamerasDateAndIgnoresABrokenOrFutureOne() {
        val utc = ZoneId.of("UTC")
        val now = 1_798_300_000_000L
        assertEquals(1_798_273_800_000L, cameraDate("2026:12:26 08:30:00", now, utc))
        assertNull(cameraDate("0000:00:00 00:00:00", now, utc))
        assertNull(cameraDate("2031:01:01 08:30:00", now, utc))
        assertNull(cameraDate(null, now, utc))
    }

    @Test
    fun thePhotoListReadsBackAndPicturesAreReadNoLargerThanNeeded() {
        assertEquals(photos, decodePhotos(encodePhotos(photos)))
        assertEquals(2, ProgressPhotos.sampleSize(4000, 1600))
        assertEquals(8, ProgressPhotos.sampleSize(4000, 300))
        assertEquals(1, ProgressPhotos.sampleSize(800, 1600))
    }
}

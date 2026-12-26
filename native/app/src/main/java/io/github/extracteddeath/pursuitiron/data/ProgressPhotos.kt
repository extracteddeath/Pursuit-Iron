// Pursuit Iron — data/ProgressPhotos.kt
//
// Check-in photos, kept only on this phone: the app's own private folder, which
// other apps and the gallery can't read, and which Android's backup and phone
// transfer leave out (res/xml/backup_rules.xml, data_extraction_rules.xml).
//
// A photo is saved as a new, smaller JPEG, so nothing the camera wrote into the
// original (its place, above all) is kept. The original stays where it was.

package io.github.extracteddeath.pursuitiron.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.util.Log
import androidx.core.util.AtomicFile
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import java.io.File
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.UUID
import kotlin.math.max
import kotlin.math.roundToInt

/** One check-in photo. weightLbs is the bodyweight logged around that day, or null. */
@Serializable
data class ProgressPhoto(val id: String, val takenAt: Long, val weightLbs: Float? = null)

/** What two check-ins say side by side: the older one first. */
data class PhotoPair(val before: ProgressPhoto, val after: ProgressPhoto) {
    val days: Int get() = ((after.takenAt - before.takenAt) / DAY_MS).toInt()
    val weightChange: Float? get() = after.weightLbs?.let { a -> before.weightLbs?.let { a - it } }
}

private const val DAY_MS = 86_400_000L

/** The photo to compare from ([fromId], else the first check-in) against the newest. Null with fewer than two. */
fun List<ProgressPhoto>.pair(fromId: String? = null): PhotoPair? {
    val byDate = sortedBy { it.takenAt }
    val after = byDate.lastOrNull() ?: return null
    val before = byDate.find { it.id == fromId && it.id != after.id } ?: byDate.first()
    return if (before.id == after.id) null else PhotoPair(before, after)
}

/** The bodyweight to put on a photo: today's, when the photo is from the last few days. */
fun weightFor(takenAt: Long, now: Long, latestWeightLbs: Float?): Float? = latestWeightLbs?.takeIf { now - takenAt in 0..3 * DAY_MS }

/** A camera's date ("2026:12:26 08:15:00"), read as this phone's local time; null when missing or in the future. */
fun cameraDate(text: String?, now: Long, zone: ZoneId = ZoneId.systemDefault()): Long? = runCatching {
    LocalDateTime.parse(text!!.trim(), DateTimeFormatter.ofPattern("yyyy:MM:dd HH:mm:ss")).atZone(zone).toInstant().toEpochMilli()
}.getOrNull()?.takeIf { it in 1..now }

internal fun encodePhotos(photos: List<ProgressPhoto>): ByteArray = stateJson.encodeToString(ListSerializer(ProgressPhoto.serializer()), photos).encodeToByteArray()
internal fun decodePhotos(bytes: ByteArray): List<ProgressPhoto> = stateJson.decodeFromString(ListSerializer(ProgressPhoto.serializer()), bytes.decodeToString())

class ProgressPhotos(private val context: Context) {
    private val folder = File(context.filesDir, FOLDER)
    private val index = AtomicFile(File(folder, "index.json"))

    private fun file(id: String) = File(folder, "$id.jpg")

    /** Newest first. An entry whose picture is gone is left out. */
    fun load(): List<ProgressPhoto> {
        if (!index.baseFile.exists()) return emptyList()
        return runCatching { decodePhotos(index.readFully()) }
            .onFailure { Log.e(TAG, "Photo list unreadable", it) }.getOrDefault(emptyList())
            .filter { file(it.id).exists() }.sortedByDescending { it.takenAt }
    }

    private fun save(photos: List<ProgressPhoto>) {
        val out = index.startWrite()
        try {
            out.write(encodePhotos(photos))
            index.finishWrite(out)
        } catch (e: Exception) {
            index.failWrite(out)
            throw e
        }
    }

    /** Copies a picture in. Throws when it can't be read or saved; the list is then unchanged. */
    fun add(from: Uri, latestWeightLbs: Float?, now: Long = System.currentTimeMillis()): List<ProgressPhoto> {
        folder.mkdirs()
        val exif = runCatching { context.contentResolver.openInputStream(from)!!.use { ExifInterface(it) } }.getOrNull()
        val takenAt = cameraDate(exif?.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL), now) ?: now
        val photo = ProgressPhoto(UUID.randomUUID().toString(), takenAt, weightFor(takenAt, now, latestWeightLbs))
        val target = file(photo.id)
        try {
            val picture = upright(decode(MAX_SIDE) { context.contentResolver.openInputStream(from)!! }, exif)
            target.outputStream().use { check(picture.compress(Bitmap.CompressFormat.JPEG, 88, it)) }
            save((load() + photo).sortedByDescending { it.takenAt })
        } catch (e: Exception) {
            target.delete()
            throw e
        }
        return load()
    }

    /** Removes the picture for good. */
    fun remove(id: String): List<ProgressPhoto> {
        save(load().filterNot { it.id == id })
        file(id).delete()
        return load()
    }

    /** The picture at about [side] pixels on its longer side, or null when it can't be read. */
    fun picture(id: String, side: Int): Bitmap? = runCatching { decode(side) { file(id).inputStream() } }.getOrNull()

    /** A file the camera app writes one new picture into; [clearCamera] removes it once copied. */
    fun cameraFile(): File = File(File(context.cacheDir, CAMERA).apply { mkdirs() }, "check-in.jpg")
    fun clearCamera() { cameraFile().delete() }

    private fun decode(side: Int, open: () -> java.io.InputStream): Bitmap {
        val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        open().use { BitmapFactory.decodeStream(it, null, size) }
        val longest = max(size.outWidth, size.outHeight)
        check(longest > 0) { "not a picture" }
        val options = BitmapFactory.Options().apply { inSampleSize = sampleSize(longest, side) }
        val read = checkNotNull(open().use { BitmapFactory.decodeStream(it, null, options) }) { "not a picture" }
        val scale = side.toFloat() / max(read.width, read.height)
        if (scale >= 1f) return read
        return Bitmap.createScaledBitmap(read, (read.width * scale).roundToInt().coerceAtLeast(1), (read.height * scale).roundToInt().coerceAtLeast(1), true)
    }

    // Cameras save the sensor's picture and note which way up it is.
    private fun upright(picture: Bitmap, exif: ExifInterface?): Bitmap {
        val turn = when (exif?.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
            ExifInterface.ORIENTATION_ROTATE_90 -> 90f
            ExifInterface.ORIENTATION_ROTATE_180 -> 180f
            ExifInterface.ORIENTATION_ROTATE_270 -> 270f
            else -> return picture
        }
        return Bitmap.createBitmap(picture, 0, 0, picture.width, picture.height, Matrix().apply { postRotate(turn) }, true)
    }

    companion object {
        private const val TAG = "ProgressPhotos"
        private const val MAX_SIDE = 1600
        // The same names as in res/xml/backup_rules.xml, data_extraction_rules.xml and camera_paths.xml.
        const val FOLDER = "progress_photos"
        const val CAMERA = "camera"

        /** The largest power of two that still leaves at least [side] pixels. */
        fun sampleSize(longest: Int, side: Int): Int {
            var n = 1
            while (longest / (n * 2) >= side) n *= 2
            return n
        }
    }
}

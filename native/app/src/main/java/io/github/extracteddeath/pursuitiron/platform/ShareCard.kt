// Pursuit Iron — platform/ShareCard.kt
//
// The picture shared after a workout or a record: drawn on the phone, the same
// layout as the web's share card. Nothing leaves the phone until the lifter
// picks where to send it.
package io.github.extracteddeath.pursuitiron.platform

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.text.TextPaint
import android.text.TextUtils
import androidx.core.content.FileProvider
import io.github.extracteddeath.pursuitiron.model.loadText
import java.io.File

/**
 * What the picture says. [weighed] rows and lines hold a weight, which the
 * lifter can leave out: then [plainValue] stands in for a row's value.
 */
data class ShareCard(
    val kicker: String,
    val title: String,
    val line: String,
    /** Added to [line] while weights show, such as the volume. */
    val weighedLine: String = "",
    /** A record's own number, drawn large. */
    val big: String? = null,
    val rows: List<Row> = emptyList(),
) {
    data class Row(val name: String, val value: String, val plainValue: String = "PR")

    fun subtitle(weights: Boolean) = if (weights && weighedLine.isNotBlank()) "$line · $weighedLine" else line
    fun bigText(weights: Boolean) = if (weights) big else big?.let { "New record" }

    companion object {
        /** A lift with its best set (pounds to reps), or how many sets without weights. Null when none was done. */
        fun lift(name: String, sets: List<Pair<Double, Int>>): Row? {
            val (load, reps) = sets.maxWithOrNull(compareBy({ it.first }, { it.second })) ?: return null
            return Row(name, if (load > 0) "${loadText(load)} lb × $reps" else "$reps reps", "${sets.size} set" + if (sets.size == 1) "" else "s")
        }
    }

    /** The words that go with the picture, for apps that show them. */
    fun caption(weights: Boolean) = listOfNotNull(title, subtitle(weights), bigText(weights)).joinToString("\n")
}

object ShareCardPicture {
    private const val TOP = 0xFF8F4C38.toInt()
    private const val BOTTOM = 0xFF3D1A10.toInt()
    private const val SOFT = 0xFFFFDBD1.toInt()
    private const val GOLD = 0xFFFBDFA6.toInt()
    private const val WHITE = 0xFFFFFFFF.toInt()
    private const val PAD = 96f

    fun height(story: Boolean) = if (story) 1920 else 1080

    fun draw(card: ShareCard, story: Boolean, weights: Boolean): Bitmap {
        val w = 1080; val h = height(story)
        val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bitmap)
        c.drawRect(0f, 0f, w.toFloat(), h.toFloat(), Paint().apply { shader = LinearGradient(0f, 0f, w * 0.4f, h.toFloat(), TOP, BOTTOM, Shader.TileMode.CLAMP) })
        c.save(); c.rotate(20f, w - 60f, h - 60f)
        c.drawRoundRect(RectF(w - 340f, h - 340f, w + 180f, h + 180f), 200f, 200f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = GOLD; alpha = 51 })
        c.restore()

        fun text(size: Float, color: Int, bold: Boolean = true) = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = size; this.color = color; typeface = Typeface.create(Typeface.SANS_SERIF, if (bold) Typeface.BOLD else Typeface.NORMAL)
        }
        val wide = w - 2 * PAD
        fun fit(s: String, p: TextPaint, room: Float) = TextUtils.ellipsize(s, p, room, TextUtils.TruncateAt.END).toString()
        /** Smaller type before it is cut off. */
        fun line(s: String, p: TextPaint, y: Float, smallest: Float) {
            while (p.measureText(s) > wide && p.textSize > smallest) p.textSize -= 2f
            c.drawText(fit(s, p, wide), PAD, y, p)
        }

        var y = if (story) 260f else 150f
        line(card.kicker.uppercase(), text(36f, SOFT).apply { letterSpacing = 0.08f }, y, 26f); y += 112f
        line(card.title, text(92f, WHITE), y, 56f); y += 72f
        line(card.subtitle(weights), text(44f, SOFT, bold = false), y, 30f)

        card.bigText(weights)?.let { line(it, text(if (weights) 220f else 140f, GOLD), if (story) h * 0.52f else h * 0.62f, 90f) }

        // Records sit at the foot, as many as fit; the rest are counted.
        val step = 96f
        val room = ((h - PAD - y - 60f) / step).toInt().coerceAtLeast(1)
        val shown = if (card.rows.size <= room) card.rows else card.rows.take((room - 1).coerceAtLeast(1))
        val more = card.rows.size - shown.size
        var at = h - PAD - (shown.size + if (more > 0) 1 else 0) * step + 30f
        val rule = Paint().apply { color = SOFT; alpha = 64; strokeWidth = 3f }
        shown.forEach { r ->
            val value = text(44f, GOLD); val v = if (weights) r.value else r.plainValue
            c.drawLine(PAD, at - 62f, w - PAD, at - 62f, rule)
            c.drawText(v, w - PAD - value.measureText(v), at, value)
            val name = text(44f, WHITE)
            c.drawText(fit(r.name, name, wide - value.measureText(v) - 40f), PAD, at, name)
            at += step
        }
        if (more > 0) c.drawText("and $more more", PAD, at, text(40f, SOFT, bold = false))
        return bitmap
    }

    /** The share sheet with the picture. It is written to a cache folder only the picked app is let into. */
    fun intent(context: Context, picture: Bitmap, caption: String): Intent {
        val file = File(context.cacheDir, "share").apply { mkdirs() }.resolve("pursuit-iron.png")
        file.outputStream().use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.camera", file)
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "image/png"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_TEXT, caption)
            clipData = android.content.ClipData.newRawUri(null, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        return Intent.createChooser(send, "Share picture")
    }
}

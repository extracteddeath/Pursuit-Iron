// Pursuit Iron — model/BodyPath.kt
//
// The muscle map's shapes: the engine sends closed paths of absolute M, L, C
// and Z (rewrite-engine/body-map-art.mjs), the same strings the web draws.

package io.github.extracteddeath.pursuitiron.model

/** One step of a path. A curve has two control points before its end. */
data class PathStep(val kind: Char, val at: List<Float>)

object BodyPath {
    private val STEP = Regex("([MLCZ])([^MLCZ]*)")

    fun parse(path: String): List<PathStep> = STEP.findAll(path).flatMap { m ->
        val kind = m.groupValues[1][0]
        val n = m.groupValues[2].trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.map { it.toFloat() }
        if (kind == 'Z') listOf(PathStep(kind, emptyList())) else n.chunked(if (kind == 'C') 6 else 2).map { PathStep(kind, it) }
    }.toList()

    /** The outline as points, close enough to tell what was tapped. */
    fun points(path: String): List<Pair<Float, Float>> {
        val out = mutableListOf<Pair<Float, Float>>()
        for (s in parse(path)) when (s.kind) {
            'M', 'L' -> out += s.at[0] to s.at[1]
            'C' -> {
                val (x0, y0) = out.last()
                for (k in 1..8) {
                    val t = k / 8f
                    val u = 1 - t
                    fun mix(a: Float, b: Float, c: Float, d: Float) = u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d
                    out += mix(x0, s.at[0], s.at[2], s.at[4]) to mix(y0, s.at[1], s.at[3], s.at[5])
                }
            }
        }
        return out
    }

    fun contains(shape: List<Pair<Float, Float>>, x: Float, y: Float): Boolean {
        var inside = false
        for (i in shape.indices) {
            val (x1, y1) = shape[i]
            val (x2, y2) = shape[(i + 1) % shape.size]
            if ((y1 > y) != (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) inside = !inside
        }
        return inside
    }

    /** The muscle at a point, or the nearest one within [reach], so a small one can be hit with a thumb. */
    fun hit(muscles: Map<String, List<List<Pair<Float, Float>>>>, x: Float, y: Float, reach: Float): String? {
        muscles.entries.firstOrNull { (_, shapes) -> shapes.any { contains(it, x, y) } }?.let { return it.key }
        fun distance(shape: List<Pair<Float, Float>>) = shape.minOf { (px, py) -> (px - x) * (px - x) + (py - y) * (py - y) }
        return muscles.entries.map { (key, shapes) -> key to shapes.minOf(::distance) }.filter { it.second <= reach * reach }.minByOrNull { it.second }?.first
    }
}

package iron.portable

data class StrengthBlock(val phase: String, val blockId: String, val week: Int, val weeks: Int)
data class StrengthCurve(val block: StrengthBlock, val stage: String, val topReps: Int,
    val backoffReps: Int, val topRir: Int, val backoffRir: Int,
    val exposure: String, val minimumReps: Int)

// Same positive half-up rounding as compileStrengthCurve, including two-week peaks.
fun compileStrengthCurve(block: StrengthBlock, exposure: String = "heavy", minimumReps: Int = 1): StrengthCurve? {
    if (block.blockId.length !in 1..160 || block.weeks !in 2..104 || block.week !in 1..block.weeks ||
        minimumReps !in 1..8 || (exposure == "heavy" && minimumReps != 1)) return null
    val offset = listOf("heavy", "moderate", "light").indexOf(exposure)
    if (offset < 0) return null
    val peak = block.phase == "peak"
    val taper = peak && block.week == block.weeks
    val n = if (peak) block.weeks - 1 else block.weeks
    val i = minOf(block.week, n) - 1
    fun interpolate(a: Int, b: Int) = if (n == 1) b else
        (2 * (a * (n - 1 - i) + b * i) + n - 1) / (2 * (n - 1))
    val reps = when (block.phase) {
        "strength_accumulation" -> interpolate(5, 3)
        "intensification" -> interpolate(4, 2)
        "peak" -> interpolate(2, 1)
        else -> return null
    } + offset
    val rir = if (taper) 4 else minOf(4, offset + if (peak) 2 else interpolate(3, 2))
    val stage = when {
        taper -> "taper"
        block.phase == "strength_accumulation" -> "accumulation"
        else -> "intensification"
    }
    return StrengthCurve(block, stage, maxOf(minimumReps, reps), maxOf(minimumReps, reps + 1),
        rir, minOf(5, rir + 1), exposure, minimumReps)
}

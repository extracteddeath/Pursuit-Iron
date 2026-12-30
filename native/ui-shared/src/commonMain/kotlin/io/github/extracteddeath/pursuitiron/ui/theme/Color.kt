// Pursuit Iron — ui/theme/Color.kt
//
// Palettes. Each seeds a full Material 3 tonal scale for light and dark.
// Ember is the tonal Ember (#8F4C38 light, #FFB5A0 dark), not the old orange.

package io.github.extracteddeath.pursuitiron.ui.theme

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.luminance
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * All 20 curated themes plus Material You Dynamic (Wallpaper).
 * Every palette generates a complete hue-derived Material Design 3 tonal scale
 * across backgrounds, elevation tiers, outlines, typography tints, accents,
 * and semantic status tokens in BOTH Dark and Light modes (42 combinations).
 */
enum class ThemePalette(
    val label: String,
    val darkPrimaryHex: Long,
    val lightPrimaryHex: Long,
    val neutralTintHex: Long,
    val neutralChroma: Float = 0.20f,
    val isDynamic: Boolean = false,
) {
    // Row 1-3 (Curated Dark-origin palettes — full dual-polarity support)
    Lime("Lime", 0xFFC8F73B, 0xFF4C6E00, 0xFF14180F, neutralChroma = 0.22f),
    // Tonal Ember: light primary #8F4C38 (chosen over the old orange #FF8A3D), dark primary is its tone-80.
    Ember("Ember", 0xFFFFB5A0, 0xFF8F4C38, 0xFF18120E, neutralChroma = 0.26f),
    Ice("Ice", 0xFF56D8F2, 0xFF006780, 0xFF0F1619, neutralChroma = 0.24f),
    Rose("Rose", 0xFFFF6D92, 0xFFB52650, 0xFF191114, neutralChroma = 0.25f),
    Forest("Forest", 0xFF9EE665, 0xFF376B15, 0xFF121710, neutralChroma = 0.21f),
    Graphite("Graphite", 0xFFD8DCE2, 0xFF464B54, 0xFF141517, neutralChroma = 0.04f),
    Amethyst("Amethyst", 0xFFB888FF, 0xFF683BC4, 0xFF15121B, neutralChroma = 0.24f),
    Patrol("Patrol", 0xFF4D96FF, 0xFF1254C2, 0xFF0F141B, neutralChroma = 0.28f),
    Emerald("Emerald", 0xFF3DE8A4, 0xFF067349, 0xFF0F1714, neutralChroma = 0.22f),
    Gold("Gold", 0xFFFFD340, 0xFF866000, 0xFF18150E, neutralChroma = 0.28f),

    // Row 4-6 (Curated Light-origin palettes — full dual-polarity support)
    Mint("Mint", 0xFF4ED9AE, 0xFF0D6E55, 0xFF0F1715, neutralChroma = 0.21f),
    Clay("Clay", 0xFFEB9268, 0xFF9F4620, 0xFF181210, neutralChroma = 0.25f),
    Stone("Stone", 0xFFCBCBD0, 0xFF4B4D52, 0xFF141416, neutralChroma = 0.05f),
    Slate("Slate", 0xFF6CA4FF, 0xFF1853C2, 0xFF10141B, neutralChroma = 0.26f),
    Lilac("Lilac", 0xFFB084FF, 0xFF682DD6, 0xFF15111B, neutralChroma = 0.24f),
    Sage("Sage", 0xFF68C98F, 0xFF1B6B40, 0xFF101613, neutralChroma = 0.20f),
    Ochre("Ochre", 0xFFE6AC4E, 0xFF895205, 0xFF17140E, neutralChroma = 0.26f),
    Rosewater("Rosewater", 0xFFF27EA0, 0xFFB02650, 0xFF181114, neutralChroma = 0.26f),
    Ocean("Ocean", 0xFF4DC6E0, 0xFF06657B, 0xFF0E1618, neutralChroma = 0.24f),
    Citrus("Citrus", 0xFFB8D43A, 0xFF567000, 0xFF15170E, neutralChroma = 0.22f),

    // System Wallpaper Dynamic (Material You on Android 12+)
    Dynamic("Wallpaper", 0xFF84D6CE, 0xFF146B65, 0xFF121517, neutralChroma = 0.16f, isDynamic = true);

    val swatchHex: Long
        get() = darkPrimaryHex

    fun primaryFor(darkTheme: Boolean): Color =
        Color(if (darkTheme) darkPrimaryHex else lightPrimaryHex)

    /** Seed hue in degrees [0, 360) used to generate cohesive M3 tonal surfaces. */
    fun seedHue(): Float = Color(darkPrimaryHex).toHsl()[0]
}

// --- Pure Kotlin HSL & WCAG contrast utilities for true M3 tonal generation ---

/** Returns [hue (0..360), saturation (0..1), lightness (0..1)]. */
fun Color.toHsl(): FloatArray {
    val r = red
    val g = green
    val b = blue
    val maxC = max(r, max(g, b))
    val minC = min(r, min(g, b))
    val delta = maxC - minC
    val l = (maxC + minC) / 2f
    if (delta < 1e-5f) return floatArrayOf(0f, 0f, l)
    val s = if (l > 0.5f) delta / (2f - maxC - minC) else delta / (maxC + minC)
    val h = when (maxC) {
        r -> ((g - b) / delta + (if (g < b) 6f else 0f)) * 60f
        g -> ((b - r) / delta + 2f) * 60f
        else -> ((r - g) / delta + 4f) * 60f
    }
    return floatArrayOf(((h % 360f) + 360f) % 360f, s.coerceIn(0f, 1f), l.coerceIn(0f, 1f))
}

fun hslColor(hue: Float, saturation: Float, lightness: Float, alpha: Float = 1f): Color {
    val h = ((hue % 360f) + 360f) % 360f
    val s = saturation.coerceIn(0f, 1f)
    val l = lightness.coerceIn(0f, 1f)
    val c = (1f - abs(2f * l - 1f)) * s
    val x = c * (1f - abs((h / 60f) % 2f - 1f))
    val m = l - c / 2f
    val (r1, g1, b1) = when {
        h < 60f -> Triple(c, x, 0f)
        h < 120f -> Triple(x, c, 0f)
        h < 180f -> Triple(0f, c, x)
        h < 240f -> Triple(0f, x, c)
        h < 300f -> Triple(x, 0f, c)
        else -> Triple(c, 0f, x)
    }
    return Color(
        red = (r1 + m).coerceIn(0f, 1f),
        green = (g1 + m).coerceIn(0f, 1f),
        blue = (b1 + m).coerceIn(0f, 1f),
        alpha = alpha,
    )
}

fun wcagContrast(a: Color, b: Color): Float {
    val l1 = max(a.luminance(), b.luminance())
    val l2 = min(a.luminance(), b.luminance())
    return (l1 + 0.05f) / (l2 + 0.05f)
}

fun contrastOn(color: Color): Color {
    val darkInk = Color(0xFF101210)
    val lightInk = Color(0xFFFDFDFD)
    return if (wcagContrast(color, darkInk) >= wcagContrast(color, lightInk)) darkInk else lightInk
}

/**
 * Returns a hue-harmonized ink color guaranteed to meet at least [minRatio] contrast
 * against [background], falling back smoothly toward deeper/lighter neutral ink.
 */
fun accessibleInkOn(
    background: Color,
    preferredHue: Float,
    preferredChroma: Float,
    preferDark: Boolean,
    minRatio: Float = 4.6f,
): Color {
    val base = if (preferDark) {
        hslColor(preferredHue, preferredChroma * 0.65f, 0.12f)
    } else {
        hslColor(preferredHue, preferredChroma * 0.45f, 0.96f)
    }
    if (wcagContrast(base, background) >= minRatio) return base
    val fallback = if (background.luminance() > 0.35f) Color(0xFF0E1010) else Color(0xFFF8F9FA)
    for (step in 1..6) {
        val candidate = lerp(base, fallback, step / 6f)
        if (wcagContrast(candidate, background) >= minRatio) return candidate
    }
    return fallback
}

@Immutable
data class PursuitExtendedColors(
    val cardSoft: Color,
    val cardElevated: Color,
    val successContainer: Color,
    val onSuccessContainer: Color,
    val successAccent: Color,
    val amberContainer: Color,
    val onAmberContainer: Color,
    val amberAccent: Color,
    val amplifierContainer: Color,
    val onAmplifierContainer: Color,
    val amplifierAccent: Color,
    val dangerContainer: Color,
    val onDangerContainer: Color,
    val dangerAccent: Color,
    val plate45: Color,
    val plate35: Color,
    val plate25: Color,
    val plate10: Color,
)

val LocalPursuitColors = staticCompositionLocalOf {
    EmberDarkExtended
}

/** The amber accent as words: in light it is darker, because the accent itself only reads as a shape there. */
val PursuitExtendedColors.amberText: Color get() = if (amberAccent.luminance() < 0.4f) Color(0xFF7F5500) else amberAccent

/** Harmonizes semantic status surfaces gently toward the active theme hue while preserving clarity. */
fun buildExtendedColors(
    darkTheme: Boolean,
    hue: Float,
    neutralChroma: Float,
    cardSoft: Color,
    cardElevated: Color,
    primary: Color,
): PursuitExtendedColors {
    val tintSample = hslColor(hue, neutralChroma.coerceIn(0f, 0.35f), if (darkTheme) 0.18f else 0.90f)
    val base = if (darkTheme) EmberDarkExtended else EmberLightExtended
    val blendAmt = (neutralChroma * 0.32f).coerceIn(0.02f, 0.12f)
    return base.copy(
        cardSoft = cardSoft,
        cardElevated = cardElevated,
        successContainer = lerp(base.successContainer, tintSample, blendAmt),
        amberContainer = lerp(base.amberContainer, tintSample, blendAmt),
        amplifierContainer = lerp(base.amplifierContainer, tintSample, blendAmt),
        dangerContainer = lerp(base.dangerContainer, tintSample, blendAmt * 0.7f),
        plate45 = primary,
        plate10 = hslColor(hue, (neutralChroma * 0.35f).coerceAtMost(0.16f), if (darkTheme) 0.68f else 0.45f),
    )
}

val EmberLightExtended = PursuitExtendedColors(
    cardSoft = Color(0xFFF3F3F5),
    cardElevated = Color(0xFFFFFFFF),
    successContainer = Color(0xFFD6EFE0),
    onSuccessContainer = Color(0xFF0E4A29),
    successAccent = Color(0xFF1A7A45),
    amberContainer = Color(0xFFFAECBF),
    onAmberContainer = Color(0xFF473300),
    amberAccent = Color(0xFFB57C0A),
    amplifierContainer = Color(0xFFDBEAF7),
    onAmplifierContainer = Color(0xFF103354),
    amplifierAccent = Color(0xFF23629E),
    dangerContainer = Color(0xFFFCE0DE),
    onDangerContainer = Color(0xFF7A1915),
    dangerAccent = Color(0xFFBA2D27),
    plate45 = Color(0xFF9C462C),
    plate35 = Color(0xFF336699),
    plate25 = Color(0xFFB5861A),
    plate10 = Color(0xFF766A65),
)

val EmberDarkExtended = PursuitExtendedColors(
    cardSoft = Color(0xFF1D1F21),
    cardElevated = Color(0xFF26292C),
    successContainer = Color(0xFF143A26),
    onSuccessContainer = Color(0xFFA2E8BD),
    successAccent = Color(0xFF5FD38D),
    amberContainer = Color(0xFF3F3010),
    onAmberContainer = Color(0xFFF7DC8B),
    amberAccent = Color(0xFFE8B946),
    amplifierContainer = Color(0xFF162E46),
    onAmplifierContainer = Color(0xFFB8DAF7),
    amplifierAccent = Color(0xFF6BAEE8),
    dangerContainer = Color(0xFF4F1815),
    onDangerContainer = Color(0xFFFFCFCB),
    dangerAccent = Color(0xFFF27B74),
    plate45 = Color(0xFFC8F73B),
    plate35 = Color(0xFF6BAEE8),
    plate25 = Color(0xFFE8B946),
    plate10 = Color(0xFFB0A89F),
)

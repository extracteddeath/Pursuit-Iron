// Pursuit Iron — ui/theme/Theme.kt
//
// PursuitIronTheme: builds light and dark colour schemes from the chosen
// palette, or uses dynamic colour on Android 12+.

package io.github.extracteddeath.pursuitiron.ui.theme

import android.app.Activity
import android.os.Build
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.AnimationSpec
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.tween
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.MaterialExpressiveTheme
import androidx.compose.material3.MotionScheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat

/**
 * Generates an official-spec Material 3 Light ColorScheme whose entire neutral ramp
 * (canvas, 5 surfaceContainer tiers, outlines, text ink, and inverse roles) plus
 * harmonic secondary & tertiary accents derive directly from the palette's seed hue.
 */
private fun buildLightScheme(palette: ThemePalette): ColorScheme {
    val primary = Color(palette.lightPrimaryHex)
    val hue = palette.seedHue()
    val nC = palette.neutralChroma
    val secHue = (hue + 14f) % 360f
    val terHue = (hue + 64f) % 360f

    // Tonal surface ramp (bright, crisp porcelain cards over airy hue-tinted canvas)
    val surfaceLowest = hslColor(hue, nC * 0.42f, 0.996f)
    val bg = hslColor(hue, nC * 0.78f, 0.972f)
    val surfaceLow = hslColor(hue, nC * 0.88f, 0.952f)
    val surfaceContainer = hslColor(hue, nC * 0.96f, 0.926f)
    val surfaceHigh = hslColor(hue, nC * 1.04f, 0.896f)
    val surfaceHighest = hslColor(hue, nC * 1.10f, 0.862f)
    val surfaceDim = hslColor(hue, nC * 1.02f, 0.882f)
    val surfaceBright = hslColor(hue, nC * 0.62f, 0.986f)

    // Content & hairline outlines (high WCAG contrast, harmonized to seed hue)
    val onBg = hslColor(hue, nC * 0.48f, 0.095f)
    val onSurfaceVar = accessibleInkOn(
        background = surfaceContainer,
        preferredHue = hue,
        preferredChroma = (nC * 0.80f).coerceAtMost(0.20f),
        preferDark = true,
        minRatio = 5.4f,
    )
    val outline = hslColor(hue, nC * 0.75f, 0.58f)
    val outlineVar = hslColor(hue, nC * 0.82f, 0.835f)

    // Accent families
    val primaryContainer = hslColor(hue, (nC * 2.55f).coerceIn(0.10f, 0.80f), 0.885f)
    val onPrimaryContainer = accessibleInkOn(
        background = primaryContainer,
        preferredHue = hue,
        preferredChroma = 0.70f,
        preferDark = true,
        minRatio = 6.0f,
    )
    val secondary = hslColor(secHue, (nC * 1.35f).coerceIn(0.08f, 0.42f), 0.34f)
    val secondaryContainer = hslColor(secHue, (nC * 1.65f).coerceIn(0.08f, 0.54f), 0.88f)
    val onSecondaryContainer = accessibleInkOn(secondaryContainer, secHue, 0.45f, preferDark = true, minRatio = 5.5f)

    val tertiary = hslColor(terHue, (nC * 1.9f).coerceIn(0.10f, 0.55f), 0.35f)
    val tertiaryContainer = hslColor(terHue, (nC * 2.1f).coerceIn(0.10f, 0.62f), 0.89f)
    val onTertiaryContainer = accessibleInkOn(tertiaryContainer, terHue, 0.50f, preferDark = true, minRatio = 5.5f)

    val inverseSurface = hslColor(hue, nC * 0.55f, 0.16f)
    val inverseOnSurface = hslColor(hue, nC * 0.35f, 0.95f)
    val inversePrimary = Color(palette.darkPrimaryHex)

    return lightColorScheme(
        primary = primary,
        onPrimary = contrastOn(primary),
        primaryContainer = primaryContainer,
        onPrimaryContainer = onPrimaryContainer,
        secondary = secondary,
        onSecondary = contrastOn(secondary),
        secondaryContainer = secondaryContainer,
        onSecondaryContainer = onSecondaryContainer,
        tertiary = tertiary,
        onTertiary = contrastOn(tertiary),
        tertiaryContainer = tertiaryContainer,
        onTertiaryContainer = onTertiaryContainer,
        background = bg,
        onBackground = onBg,
        surface = surfaceLowest,
        onSurface = onBg,
        surfaceDim = surfaceDim,
        surfaceBright = surfaceBright,
        surfaceVariant = surfaceHigh,
        onSurfaceVariant = onSurfaceVar,
        surfaceContainerLowest = surfaceLowest,
        surfaceContainerLow = surfaceLow,
        surfaceContainer = surfaceContainer,
        surfaceContainerHigh = surfaceHigh,
        surfaceContainerHighest = surfaceHighest,
        inverseSurface = inverseSurface,
        inverseOnSurface = inverseOnSurface,
        inversePrimary = inversePrimary,
        outline = outline,
        outlineVariant = outlineVar,
        scrim = hslColor(hue, nC * 0.45f, 0.04f),
        error = Color(0xFFBA1A1A),
        onError = Color.White,
        errorContainer = Color(0xFFFFDAD6),
        onErrorContainer = Color(0xFF410002),
    )
}

/**
 * Generates an official-spec Material 3 Dark ColorScheme whose entire neutral ramp
 * (canvas, 5 surfaceContainer tiers, outlines, text ink, and inverse roles) plus
 * harmonic secondary & tertiary accents derive directly from the palette's seed hue.
 * Calibrated for strong card-to-canvas contrast and bright legible typography — never muddy or overly dim.
 */
private fun buildDarkScheme(palette: ThemePalette): ColorScheme {
    val primary = Color(palette.darkPrimaryHex)
    val hue = palette.seedHue()
    val nC = palette.neutralChroma
    val secHue = (hue + 14f) % 360f
    val terHue = (hue + 64f) % 360f

    // Tonal surface ramp (strong separation matching original high-contrast PDF aesthetic)
    val surfaceLowest = hslColor(hue, nC * 0.80f, 0.048f)
    val bg = hslColor(hue, nC * 0.88f, 0.068f)
    val surfaceLow = hslColor(hue, nC * 0.86f, 0.118f)
    val surfaceContainer = hslColor(hue, nC * 0.88f, 0.142f)
    val surfaceHigh = hslColor(hue, nC * 0.86f, 0.178f)
    val surfaceHighest = hslColor(hue, nC * 0.82f, 0.218f)
    val surfaceDim = hslColor(hue, nC * 0.88f, 0.062f)
    val surfaceBright = hslColor(hue, nC * 0.78f, 0.252f)

    // Content & hairline outlines (bright, sharp WCAG contrast with gentle hue tint)
    val onBg = hslColor(hue, (nC * 0.26f).coerceAtMost(0.08f), 0.955f)
    val onSurfaceVar = accessibleInkOn(
        background = surfaceContainer,
        preferredHue = hue,
        preferredChroma = (nC * 0.45f).coerceAtMost(0.14f),
        preferDark = false,
        minRatio = 6.2f,
    )
    val outline = hslColor(hue, nC * 0.68f, 0.45f)
    val outlineVar = hslColor(hue, nC * 0.78f, 0.255f)

    // Accent families (vivid container separation without dimming)
    val primaryContainer = hslColor(hue, (nC * 2.25f).coerceIn(0.10f, 0.64f), 0.255f)
    val onPrimaryContainer = accessibleInkOn(
        background = primaryContainer,
        preferredHue = hue,
        preferredChroma = 0.80f,
        preferDark = false,
        minRatio = 6.2f,
    )
    val secondary = hslColor(secHue, (nC * 1.30f).coerceIn(0.08f, 0.38f), 0.80f)
    val secondaryContainer = hslColor(secHue, (nC * 1.40f).coerceIn(0.08f, 0.42f), 0.245f)
    val onSecondaryContainer = accessibleInkOn(secondaryContainer, secHue, 0.45f, preferDark = false, minRatio = 5.8f)

    val tertiary = hslColor(terHue, (nC * 1.85f).coerceIn(0.10f, 0.58f), 0.78f)
    val tertiaryContainer = hslColor(terHue, (nC * 1.70f).coerceIn(0.10f, 0.48f), 0.255f)
    val onTertiaryContainer = accessibleInkOn(tertiaryContainer, terHue, 0.52f, preferDark = false, minRatio = 5.8f)

    val inverseSurface = hslColor(hue, nC * 0.28f, 0.92f)
    val inverseOnSurface = hslColor(hue, nC * 0.45f, 0.13f)
    val inversePrimary = Color(palette.lightPrimaryHex)

    return darkColorScheme(
        primary = primary,
        onPrimary = contrastOn(primary),
        primaryContainer = primaryContainer,
        onPrimaryContainer = onPrimaryContainer,
        secondary = secondary,
        onSecondary = contrastOn(secondary),
        secondaryContainer = secondaryContainer,
        onSecondaryContainer = onSecondaryContainer,
        tertiary = tertiary,
        onTertiary = contrastOn(tertiary),
        tertiaryContainer = tertiaryContainer,
        onTertiaryContainer = onTertiaryContainer,
        background = bg,
        onBackground = onBg,
        surface = surfaceLow,
        onSurface = onBg,
        surfaceDim = surfaceDim,
        surfaceBright = surfaceBright,
        surfaceVariant = surfaceHigh,
        onSurfaceVariant = onSurfaceVar,
        surfaceContainerLowest = surfaceLowest,
        surfaceContainerLow = surfaceLow,
        surfaceContainer = surfaceContainer,
        surfaceContainerHigh = surfaceHigh,
        surfaceContainerHighest = surfaceHighest,
        inverseSurface = inverseSurface,
        inverseOnSurface = inverseOnSurface,
        inversePrimary = inversePrimary,
        outline = outline,
        outlineVariant = outlineVar,
        scrim = hslColor(hue, nC * 0.6f, 0.02f),
        error = Color(0xFFFFB4AB),
        onError = Color(0xFF690005),
        errorContainer = Color(0xFF93000A),
        onErrorContainer = Color(0xFFFFDAD6),
    )
}

@Composable
private fun animateColor(target: Color, spec: AnimationSpec<Color>): Color =
    animateColorAsState(targetValue = target, animationSpec = spec, label = "themeColor").value

@Composable
private fun animatedColorScheme(target: ColorScheme, comfortMotion: Boolean): ColorScheme {
    val spec: AnimationSpec<Color> = if (comfortMotion) snap() else tween(durationMillis = 260)
    return target.copy(
        primary = animateColor(target.primary, spec),
        onPrimary = animateColor(target.onPrimary, spec),
        primaryContainer = animateColor(target.primaryContainer, spec),
        onPrimaryContainer = animateColor(target.onPrimaryContainer, spec),
        secondary = animateColor(target.secondary, spec),
        onSecondary = animateColor(target.onSecondary, spec),
        secondaryContainer = animateColor(target.secondaryContainer, spec),
        onSecondaryContainer = animateColor(target.onSecondaryContainer, spec),
        tertiary = animateColor(target.tertiary, spec),
        onTertiary = animateColor(target.onTertiary, spec),
        tertiaryContainer = animateColor(target.tertiaryContainer, spec),
        onTertiaryContainer = animateColor(target.onTertiaryContainer, spec),
        background = animateColor(target.background, spec),
        onBackground = animateColor(target.onBackground, spec),
        surface = animateColor(target.surface, spec),
        onSurface = animateColor(target.onSurface, spec),
        surfaceDim = animateColor(target.surfaceDim, spec),
        surfaceBright = animateColor(target.surfaceBright, spec),
        surfaceVariant = animateColor(target.surfaceVariant, spec),
        onSurfaceVariant = animateColor(target.onSurfaceVariant, spec),
        surfaceContainerLowest = animateColor(target.surfaceContainerLowest, spec),
        surfaceContainerLow = animateColor(target.surfaceContainerLow, spec),
        surfaceContainer = animateColor(target.surfaceContainer, spec),
        surfaceContainerHigh = animateColor(target.surfaceContainerHigh, spec),
        surfaceContainerHighest = animateColor(target.surfaceContainerHighest, spec),
        inverseSurface = animateColor(target.inverseSurface, spec),
        inverseOnSurface = animateColor(target.inverseOnSurface, spec),
        inversePrimary = animateColor(target.inversePrimary, spec),
        outline = animateColor(target.outline, spec),
        outlineVariant = animateColor(target.outlineVariant, spec),
        scrim = animateColor(target.scrim, spec),
        error = animateColor(target.error, spec),
        onError = animateColor(target.onError, spec),
        errorContainer = animateColor(target.errorContainer, spec),
        onErrorContainer = animateColor(target.onErrorContainer, spec),
    )
}

@Composable
private fun animatedExtendedColors(target: PursuitExtendedColors, comfortMotion: Boolean): PursuitExtendedColors {
    val spec: AnimationSpec<Color> = if (comfortMotion) snap() else tween(durationMillis = 260)
    return target.copy(
        cardSoft = animateColor(target.cardSoft, spec),
        cardElevated = animateColor(target.cardElevated, spec),
        successContainer = animateColor(target.successContainer, spec),
        onSuccessContainer = animateColor(target.onSuccessContainer, spec),
        successAccent = animateColor(target.successAccent, spec),
        amberContainer = animateColor(target.amberContainer, spec),
        onAmberContainer = animateColor(target.onAmberContainer, spec),
        amberAccent = animateColor(target.amberAccent, spec),
        amplifierContainer = animateColor(target.amplifierContainer, spec),
        onAmplifierContainer = animateColor(target.onAmplifierContainer, spec),
        amplifierAccent = animateColor(target.amplifierAccent, spec),
        dangerContainer = animateColor(target.dangerContainer, spec),
        onDangerContainer = animateColor(target.onDangerContainer, spec),
        dangerAccent = animateColor(target.dangerAccent, spec),
        plate45 = animateColor(target.plate45, spec),
        plate35 = animateColor(target.plate35, spec),
        plate25 = animateColor(target.plate25, spec),
        plate10 = animateColor(target.plate10, spec),
    )
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun PursuitIronTheme(
    palette: ThemePalette = ThemePalette.Lime,
    darkTheme: Boolean = true,
    comfortMotion: Boolean = false,
    content: @Composable () -> Unit,
) {
    val context = LocalContext.current
    val useDynamic = palette == ThemePalette.Dynamic && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
    val targetScheme = when {
        useDynamic && darkTheme -> dynamicDarkColorScheme(context)
        useDynamic && !darkTheme -> dynamicLightColorScheme(context)
        darkTheme -> buildDarkScheme(palette)
        else -> buildLightScheme(palette)
    }
    val dynamicHue = targetScheme.primary.toHsl()[0]
    val targetExtended = buildExtendedColors(
        darkTheme = darkTheme,
        hue = if (useDynamic) dynamicHue else palette.seedHue(),
        neutralChroma = if (useDynamic) 0.14f else palette.neutralChroma,
        cardSoft = if (darkTheme) targetScheme.surfaceContainer else targetScheme.surfaceContainerLow,
        cardElevated = if (darkTheme) targetScheme.surfaceContainerHigh else targetScheme.surfaceContainerLowest,
        primary = targetScheme.primary,
    )

    val colorScheme = animatedColorScheme(targetScheme, comfortMotion)
    val extended = animatedExtendedColors(targetExtended, comfortMotion)
    val motion = PursuitMotion(comfortMode = comfortMotion)
    val motionScheme = if (comfortMotion) MotionScheme.standard() else MotionScheme.expressive()

    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as? Activity)?.window
            if (window != null) {
                val controller = WindowCompat.getInsetsController(window, view)
                controller.isAppearanceLightStatusBars = !darkTheme
                controller.isAppearanceLightNavigationBars = !darkTheme
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    window.isNavigationBarContrastEnforced = false
                }
            }
        }
    }

    CompositionLocalProvider(
        LocalPursuitColors provides extended,
        LocalPursuitMotion provides motion,
    ) {
        MaterialExpressiveTheme(
            colorScheme = colorScheme,
            motionScheme = motionScheme,
            typography = PursuitTypography,
            shapes = PursuitShapes,
            content = content,
        )
    }
}

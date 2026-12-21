// Pursuit Iron — ui/theme/Type.kt
//
// Type scale: Barlow Condensed for numbers and headlines, Plus Jakarta Sans for
// body, Roboto Flex and JetBrains Mono where needed.

package io.github.extracteddeath.pursuitiron.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

/**
 * The app's four typefaces. The platform installs them before the first frame:
 * Android from the app's res/font, the web from the same files fetched by the
 * browser. Until then the platform default is used.
 */
object PursuitFonts {
    var barlowCondensed: FontFamily = FontFamily.Default
        private set
    var plusJakartaSans: FontFamily = FontFamily.Default
        private set
    var robotoFlex: FontFamily = FontFamily.Default
        private set
    var jetBrainsMono: FontFamily = FontFamily.Default
        private set

    fun install(barlowCondensed: FontFamily, plusJakartaSans: FontFamily, robotoFlex: FontFamily, jetBrainsMono: FontFamily) {
        this.barlowCondensed = barlowCondensed
        this.plusJakartaSans = plusJakartaSans
        this.robotoFlex = robotoFlex
        this.jetBrainsMono = jetBrainsMono
    }
}

val BarlowCondensedFamily: FontFamily get() = PursuitFonts.barlowCondensed
val PlusJakartaSansFamily: FontFamily get() = PursuitFonts.plusJakartaSans
val RobotoFlexFamily: FontFamily get() = PursuitFonts.robotoFlex
val JetBrainsMonoFamily: FontFamily get() = PursuitFonts.jetBrainsMono

val PursuitTypography: Typography get() = Typography(
    displayLarge = TextStyle(
        fontFamily = BarlowCondensedFamily,
        fontWeight = FontWeight.ExtraBold,
        fontSize = 42.sp,
        lineHeight = 44.sp,
        letterSpacing = (-0.4).sp,
    ),
    displayMedium = TextStyle(
        fontFamily = BarlowCondensedFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 34.sp,
        lineHeight = 36.sp,
        letterSpacing = (-0.2).sp,
    ),
    headlineLarge = TextStyle(
        fontFamily = BarlowCondensedFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 28.sp,
        lineHeight = 32.sp,
        letterSpacing = (-0.1).sp,
    ),
    headlineMedium = TextStyle(
        fontFamily = BarlowCondensedFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 24.sp,
        lineHeight = 28.sp,
    ),
    titleLarge = TextStyle(
        fontFamily = PlusJakartaSansFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 18.sp,
        lineHeight = 24.sp,
        letterSpacing = (-0.15).sp,
    ),
    titleMedium = TextStyle(
        fontFamily = PlusJakartaSansFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 15.sp,
        lineHeight = 20.sp,
    ),
    titleSmall = TextStyle(
        fontFamily = PlusJakartaSansFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 13.sp,
        lineHeight = 18.sp,
    ),
    bodyLarge = TextStyle(
        fontFamily = PlusJakartaSansFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 15.sp,
        lineHeight = 21.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = PlusJakartaSansFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 13.5.sp,
        lineHeight = 19.sp,
    ),
    bodySmall = TextStyle(
        fontFamily = PlusJakartaSansFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 16.sp,
    ),
    labelLarge = TextStyle(
        fontFamily = PlusJakartaSansFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
        lineHeight = 18.sp,
    ),
    labelMedium = TextStyle(
        fontFamily = PlusJakartaSansFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 12.sp,
        lineHeight = 16.sp,
    ),
    labelSmall = TextStyle(
        fontFamily = PlusJakartaSansFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 11.sp,
        lineHeight = 14.sp,
        letterSpacing = 0.4.sp,
    ),
)

val MonoStatLarge: TextStyle get() = TextStyle(
    fontFamily = BarlowCondensedFamily,
    fontWeight = FontWeight.Bold,
    fontSize = 34.sp,
    lineHeight = 36.sp,
    fontFeatureSettings = "tnum",
)

val MonoStatMedium: TextStyle get() = TextStyle(
    fontFamily = BarlowCondensedFamily,
    fontWeight = FontWeight.Bold,
    fontSize = 22.sp,
    lineHeight = 24.sp,
    fontFeatureSettings = "tnum",
)

val MonoStatSmall: TextStyle get() = TextStyle(
    fontFamily = PlusJakartaSansFamily,
    fontWeight = FontWeight.Bold,
    fontSize = 13.5.sp,
    lineHeight = 18.sp,
    fontFeatureSettings = "tnum",
)

val CodeMonoSmall: TextStyle get() = TextStyle(
    fontFamily = JetBrainsMonoFamily,
    fontWeight = FontWeight.Medium,
    fontSize = 12.sp,
    lineHeight = 16.sp,
    fontFeatureSettings = "tnum",
)

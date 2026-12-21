// Pursuit Iron — ui/theme/AndroidFonts.kt
//
// The app's fonts from res/font, installed into the shared theme
// (ui-shared PursuitFonts) before the first frame.
package io.github.extracteddeath.pursuitiron.ui.theme

import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import io.github.extracteddeath.pursuitiron.R

object AndroidFonts {
    fun install() = PursuitFonts.install(
        barlowCondensed = FontFamily(
            Font(R.font.barlow_condensed, FontWeight.Normal),
            Font(R.font.barlow_condensed, FontWeight.Medium),
            Font(R.font.barlow_condensed, FontWeight.SemiBold),
            Font(R.font.barlow_condensed, FontWeight.Bold),
            Font(R.font.barlow_condensed, FontWeight.ExtraBold),
        ),
        plusJakartaSans = FontFamily(
            Font(R.font.plus_jakarta_sans, FontWeight.Normal),
            Font(R.font.plus_jakarta_sans, FontWeight.Medium),
            Font(R.font.plus_jakarta_sans, FontWeight.SemiBold),
            Font(R.font.plus_jakarta_sans, FontWeight.Bold),
        ),
        robotoFlex = FontFamily(
            Font(R.font.roboto_flex, FontWeight.Normal),
            Font(R.font.roboto_flex, FontWeight.Medium),
            Font(R.font.roboto_flex, FontWeight.SemiBold),
            Font(R.font.roboto_flex, FontWeight.Bold),
            Font(R.font.roboto_flex, FontWeight.ExtraBold),
        ),
        jetBrainsMono = FontFamily(
            Font(R.font.jetbrains_mono, FontWeight.Normal),
            Font(R.font.jetbrains_mono, FontWeight.Medium),
            Font(R.font.jetbrains_mono, FontWeight.Bold),
        ),
    )
}

package io.github.extracteddeath.pursuitiron.ui.theme

/**
 * The bottom bar and pop-up sheets, as Android's own panels: ui-next/tokens.json
 * "glass", which the web's kit.css uses too (ui-next/models/glass.test.mjs
 * checks all three). Tints and dims are percent of the solid color.
 */
object GlassTokens {
    /** CSS blur(), so the standard deviation of the blur. */
    const val BLUR_DP = 32
    const val SHEET_CORNER_DP = 28
    const val BAR_TINT = 82
    const val SHEET_TINT_DARK = 86
    const val SHEET_TINT_LIGHT = 90
    const val SHEET_DIM_DARK = 55
    const val SHEET_DIM_LIGHT = 32
    /** The tone above surfaceContainerHighest on a sheet: this much of the text's ink in it. */
    const val ROW_TOP_INK = 8
}

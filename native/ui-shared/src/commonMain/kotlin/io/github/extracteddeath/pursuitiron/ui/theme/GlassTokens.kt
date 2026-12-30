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
    /** On a sheet: this much of the text's ink in surfaceContainerHighest, for a control on a row and for what sits on that. */
    const val ROW_ON_INK = 5
    const val ROW_TOP_INK = 12
}

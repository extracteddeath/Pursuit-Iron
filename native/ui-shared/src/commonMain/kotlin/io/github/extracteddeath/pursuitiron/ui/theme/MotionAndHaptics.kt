// Pursuit Iron — ui/theme/MotionAndHaptics.kt
//
// Motion springs and haptics. Comfort motion swaps every spring for a snap.

package io.github.extracteddeath.pursuitiron.ui.theme

import androidx.compose.animation.core.FiniteAnimationSpec
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.hapticfeedback.HapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback

@Immutable
data class PursuitMotion(
    val comfortMode: Boolean,
) {
    fun <T> fastSpatial(): FiniteAnimationSpec<T> =
        if (comfortMode) snap() else spring(dampingRatio = 0.6f, stiffness = 800f)

    fun <T> defaultSpatial(): FiniteAnimationSpec<T> =
        if (comfortMode) snap() else spring(dampingRatio = 0.8f, stiffness = 380f)

    fun <T> slowSpatial(): FiniteAnimationSpec<T> =
        if (comfortMode) snap() else spring(dampingRatio = 0.85f, stiffness = 200f)

    fun <T> effects(): FiniteAnimationSpec<T> =
        if (comfortMode) snap() else spring(dampingRatio = 1.0f, stiffness = 1600f)
}

val LocalPursuitMotion = staticCompositionLocalOf {
    PursuitMotion(comfortMode = false)
}

class PursuitHaptics(private val haptic: HapticFeedback) {
    fun tick() {
        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
    }

    fun confirm() {
        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
    }

    fun reject() {
        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
    }
}

@Composable
fun rememberPursuitHaptics(): PursuitHaptics {
    val haptic = LocalHapticFeedback.current
    return androidx.compose.runtime.remember(haptic) { PursuitHaptics(haptic) }
}

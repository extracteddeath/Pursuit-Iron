// Pursuit Iron — ui/theme/PlatformTheme.wasmJs.kt
//
// The browser has no wallpaper palette and no system bars: the Dynamic palette
// falls back to the app's own seed colors.
package io.github.extracteddeath.pursuitiron.ui.theme

import androidx.compose.material3.ColorScheme
import androidx.compose.runtime.Composable

@Composable
internal actual fun platformDynamicColorScheme(darkTheme: Boolean): ColorScheme? = null

@Composable
internal actual fun PlatformSystemBars(darkTheme: Boolean) = Unit

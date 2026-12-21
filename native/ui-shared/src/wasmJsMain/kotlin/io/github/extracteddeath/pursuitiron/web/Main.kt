// Pursuit Iron — web/Main.kt
//
// The web page for the shared Compose UI (first test, Dec 21): loads the app's
// fonts, then shows the Appearance picker in the app's theme, exactly as the
// Android app draws it. Screens join here as they move into ui-shared.
package io.github.extracteddeath.pursuitiron.web

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.platform.Font
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.ComposeViewport
import io.github.extracteddeath.pursuitiron.ui.components.AppearanceThemePicker
import io.github.extracteddeath.pursuitiron.ui.theme.PursuitFonts
import io.github.extracteddeath.pursuitiron.ui.theme.PursuitIronTheme
import io.github.extracteddeath.pursuitiron.ui.theme.ThemePalette
import kotlinx.browser.document
import kotlinx.browser.window
import org.khronos.webgl.ArrayBuffer
import org.khronos.webgl.Int8Array
import org.khronos.webgl.get
import org.w3c.fetch.Response
import kotlin.js.Promise
import kotlinx.coroutines.launch

private suspend fun <T : JsAny?> Promise<T>.awaitValue(): T = kotlin.coroutines.suspendCoroutine { c ->
    then({ v -> c.resumeWith(Result.success(v)); null }, { e -> c.resumeWith(Result.failure(Exception(e.toString()))); null })
}

private suspend fun fontBytes(file: String): ByteArray {
    val response = window.fetch(file).awaitValue() as Response
    val buffer: ArrayBuffer = response.arrayBuffer().awaitValue() as ArrayBuffer
    val view = Int8Array(buffer)
    return ByteArray(view.length) { view[it] }
}

private suspend fun family(file: String, vararg weights: FontWeight): FontFamily {
    val bytes = fontBytes(file)
    return FontFamily(weights.map { Font(identity = "$file-${it.weight}", data = bytes, weight = it) })
}

private suspend fun installFonts() {
    PursuitFonts.install(
        barlowCondensed = family("barlow_condensed.ttf", FontWeight.Normal, FontWeight.Medium, FontWeight.SemiBold, FontWeight.Bold, FontWeight.ExtraBold),
        plusJakartaSans = family("plus_jakarta_sans.ttf", FontWeight.Normal, FontWeight.Medium, FontWeight.SemiBold, FontWeight.Bold),
        robotoFlex = family("roboto_flex.ttf", FontWeight.Normal, FontWeight.Medium, FontWeight.SemiBold, FontWeight.Bold, FontWeight.ExtraBold),
        jetBrainsMono = family("jetbrains_mono.ttf", FontWeight.Normal, FontWeight.Medium, FontWeight.Bold),
    )
}

@OptIn(ExperimentalComposeUiApi::class)
fun main() {
    kotlinx.coroutines.MainScope().launch {
        runCatching { installFonts() }
        ComposeViewport(document.body!!) { WebApp() }
    }
}

@androidx.compose.runtime.Composable
private fun WebApp() {
    var palette by remember { mutableStateOf(ThemePalette.Lime) }
    var dark by remember { mutableStateOf(true) }
    PursuitIronTheme(palette = palette, darkTheme = dark) {
        Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background), contentAlignment = Alignment.TopCenter) {
            Column(Modifier.widthIn(max = 480.dp).padding(16.dp).verticalScroll(rememberScrollState())) {
                Text("Pursuit Iron", style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.onBackground)
                Text("Shared Compose UI on the web: first test", style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(bottom = 16.dp))
                AppearanceThemePicker(
                    selectedPalette = palette,
                    isDarkTheme = dark,
                    onSelectPalette = { palette = it },
                    onSetDarkTheme = { dark = it },
                    collapsible = false,
                )
            }
        }
    }
}

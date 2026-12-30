// Pursuit Iron — ui/theme/Glass.kt
//
// The bottom bar and pop-up sheets look like Android 17's own panels (the
// volume panel, Quick Settings): what is behind them is blurred until it can't
// be read, under a mostly solid tint of the theme. No outline and no shine, and
// controls on them stay solid. The numbers are GlassTokens, the web's too.
//
// The screen behind draws itself into a layer (glassSource); the bar and the
// sheets draw that layer again, blurred, where they stand. Blur needs Android
// 12, and Android can turn it off (battery saver, its own settings, a phone too
// slow for it): then they are the solid color. The same when this phone's own
// frames take too long to draw with it (GlassPace).

package io.github.extracteddeath.pursuitiron.ui.theme

import android.app.Activity
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.FrameMetrics
import android.view.ViewTreeObserver
import android.view.Window
import android.view.WindowManager
import androidx.annotation.RequiresApi
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SheetState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.BlurEffect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.layer.GraphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionOnScreen
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import java.util.function.Consumer
import kotlin.math.ceil

/** What stands behind the glass: [layer] holds the screen as it last drew, with its top left corner at [origin] on the display. */
class GlassBackdrop internal constructor(internal val layer: GraphicsLayer) {
    internal var origin = Offset.Zero
    internal var size = IntSize.Zero
}

/** The whole app, for the sheets over it; null where Android has blur off. */
val LocalGlassBackdrop = staticCompositionLocalOf<GlassBackdrop?> { null }

/** A layer for a screen to draw itself into, or null where Android has blur off. */
@Composable
fun rememberGlassBackdrop(): GlassBackdrop? {
    val layer = rememberGraphicsLayer()
    return if (systemBlurOn() && !tooSlowForBlur()) remember(layer) { GlassBackdrop(layer) } else null
}

/**
 * Counts how long the phone's graphics chip takes for each frame, a hundred at
 * a time. When a quarter of them leave too little of the frame's time, the blur
 * goes, and stays away until the app is started again.
 */
class GlassPace(private val budgetNanos: Long) {
    private var frames = 0
    private var slow = 0

    /** Adds one frame; true once the blur is too much for this phone. */
    fun tooSlow(gpuNanos: Long): Boolean {
        if (gpuNanos <= 0) return false
        frames++
        if (gpuNanos > budgetNanos * 7 / 10) slow++
        if (frames < FRAMES) return false
        val over = slow * 4 >= frames
        frames = 0; slow = 0
        return over
    }

    companion object {
        const val FRAMES = 100
        internal var given by mutableStateOf(false)
    }
}

@Composable
private fun tooSlowForBlur(): Boolean {
    if (Build.VERSION.SDK_INT >= 31 && !GlassPace.given) FramePace()
    return GlassPace.given
}

@RequiresApi(31)
@Composable
private fun FramePace() {
    val view = LocalView.current
    DisposableEffect(view) {
        val window = (view.context as? Activity)?.window
        val pace = GlassPace((1_000_000_000L / (view.display?.refreshRate ?: 60f).coerceAtLeast(30f)).toLong())
        val listen = Window.OnFrameMetricsAvailableListener { _, m, _ -> if (pace.tooSlow(m.getMetric(FrameMetrics.GPU_DURATION))) GlassPace.given = true }
        window?.addOnFrameMetricsAvailableListener(listen, Handler(Looper.getMainLooper()))
        onDispose { window?.removeOnFrameMetricsAvailableListener(listen) }
    }
}

/** Android's own word on blur: false in battery saver, when turned off in its settings, and on phones that can't. */
@Composable
private fun systemBlurOn(): Boolean = if (Build.VERSION.SDK_INT >= 31) crossWindowBlur() else false

@RequiresApi(31)
@Composable
private fun crossWindowBlur(): Boolean {
    val context = LocalContext.current
    val windows = remember(context) { context.getSystemService(WindowManager::class.java) }
    var on by remember(windows) { mutableStateOf(windows.isCrossWindowBlurEnabled) }
    DisposableEffect(windows) {
        val listen = Consumer<Boolean> { on = it }
        windows.addCrossWindowBlurEnabledListener(listen)
        onDispose { windows.removeCrossWindowBlurEnabledListener(listen) }
    }
    return on
}

/** Draws this as before, by way of [backdrop], so glass in front can draw it again. */
fun Modifier.glassSource(backdrop: GlassBackdrop?): Modifier = if (backdrop == null) this else this
    .onGloballyPositioned { backdrop.origin = it.positionOnScreen(); backdrop.size = it.size }
    .drawWithContent {
        backdrop.layer.record { this@drawWithContent.drawContent() }
        drawLayer(backdrop.layer)
    }

/** [area] of the backdrop, blurred; [at] is where this draws from on the display. */
private fun DrawScope.drawBlurred(backdrop: GlassBackdrop, blurred: GraphicsLayer, at: Offset, area: Rect) {
    // CSS counts a blur by its standard deviation, Android by a radius of which 0.57735 is that.
    val radius = (GlassTokens.BLUR_DP.dp.toPx() - 0.5f) / 0.57735f
    blurred.renderEffect = BlurEffect(radius, radius, TileMode.Clamp)
    val from = backdrop.origin - at - area.topLeft
    blurred.record(size = IntSize(ceil(area.width).toInt(), ceil(area.height).toInt())) { translate(from.x, from.y) { drawLayer(backdrop.layer) } }
    translate(area.left, area.top) { drawLayer(blurred) }
}

/** The glass of the bottom bar, inside a shape that clips it. [solid] without a [backdrop]. */
@Composable
fun Modifier.glassBar(backdrop: GlassBackdrop?, solid: Color): Modifier {
    if (backdrop == null) return this
    val blurred = rememberGraphicsLayer()
    var moved by remember { mutableIntStateOf(0) }
    val place = remember { arrayOfNulls<LayoutCoordinates>(1) }
    val frame = if (Build.VERSION.SDK_INT == 31) framesOnAndroid12() else null
    return this
        .onGloballyPositioned { place[0] = it; moved++ }
        .clipToBounds()
        .drawBehind {
            moved; frame?.invoke()
            val here = place[0]?.takeIf { it.isAttached } ?: return@drawBehind drawRect(solid)
            drawRect(solid)
            // A little more than the bar, so its edges blend with what is beside it.
            val more = GlassTokens.BLUR_DP.dp.toPx() * 2
            drawBlurred(backdrop, blurred, here.positionOnScreen(), Rect(-more, -more, size.width + more, size.height + more))
            drawRect(solid.copy(alpha = GlassTokens.BAR_TINT / 100f))
        }
}

/**
 * Android 12 itself doesn't draw a layer again in a second place when only its
 * inside changed. This redraws the glass on the frame after each one the app draws.
 */
@Composable
private fun framesOnAndroid12(): () -> Int {
    val view = LocalView.current
    var frame by remember { mutableIntStateOf(0) }
    DisposableEffect(view) {
        var ours = false
        val listen = ViewTreeObserver.OnPreDrawListener { if (ours) ours = false else { ours = true; frame++ }; true }
        view.viewTreeObserver.addOnPreDrawListener(listen)
        onDispose { view.viewTreeObserver.removeOnPreDrawListener(listen) }
    }
    return { frame }
}

/** Every pop-up sheet of the app: Material's own, with its gestures and insets, in the system's look. */
@OptIn(ExperimentalMaterial3Api::class, androidx.compose.ui.ExperimentalComposeUiApi::class)
@Composable
fun GlassSheet(
    onDismissRequest: () -> Unit,
    sheetState: SheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
    content: @Composable ColumnScope.() -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val dark = scheme.surface.luminance() < 0.5f
    val backdrop = LocalGlassBackdrop.current
    val solid = if (dark) scheme.surfaceContainerLow else scheme.surfaceContainerLowest
    val dim = Color.Black.copy(alpha = (if (dark) GlassTokens.SHEET_DIM_DARK else GlassTokens.SHEET_DIM_LIGHT) / 100f)
    val corner = GlassTokens.SHEET_CORNER_DP.dp
    ModalBottomSheet(
        onDismissRequest = onDismissRequest,
        modifier = Modifier.semantics { testTagsAsResourceId = true }, // a sheet is a window of its own
        sheetState = sheetState,
        shape = RoundedCornerShape(topStart = corner, topEnd = corner),
        containerColor = solid,
        contentColor = scheme.onSurface,
        scrimColor = dim,
    ) {
        if (backdrop != null) SheetGlass(backdrop, solid, dim, if (dark) GlassTokens.SHEET_TINT_DARK else GlassTokens.SHEET_TINT_LIGHT)
        MaterialTheme(colorScheme = scheme.onSheet()) { content() }
    }
}

/**
 * The colors of what stands on a sheet, a clear step from the sheet in every
 * theme (tokens.json "glass.rows", as the web's kit.css): the page's own tones
 * are the sheet's color or next to it, so here they are the row tone, and what
 * stands on a row goes a tone further. No screen has to know that it is on a sheet.
 */
internal fun ColorScheme.onSheet(): ColorScheme {
    val row = surfaceContainerHigh
    val on = lerp(surfaceContainerHighest, onSurfaceVariant, GlassTokens.ROW_ON_INK / 100f)
    val top = lerp(surfaceContainerHighest, onSurfaceVariant, GlassTokens.ROW_TOP_INK / 100f)
    return copy(surface = row, surfaceContainerLow = row, surfaceContainer = row, surfaceContainerHigh = on, surfaceVariant = on, surfaceContainerHighest = top)
}

/**
 * The whole screen, blurred, dimmed and tinted, held still on the display while
 * the sheet slides over it; the sheet's own shape cuts it out. Behind the drag
 * handle and the content, and it takes no room.
 */
@Composable
private fun SheetGlass(backdrop: GlassBackdrop, solid: Color, dim: Color, tint: Int) {
    val blurred = rememberGraphicsLayer()
    var moved by remember { mutableIntStateOf(0) }
    val place = remember { arrayOfNulls<LayoutCoordinates>(1) }
    Spacer(
        Modifier.zIndex(-1f).fillMaxWidth().height(0.dp)
            .onGloballyPositioned { place[0] = it; moved++ }
            .drawBehind {
                moved
                val here = place[0]?.takeIf { it.isAttached }?.positionOnScreen() ?: return@drawBehind
                val whole = Rect(backdrop.origin - here, androidx.compose.ui.geometry.Size(backdrop.size.width.toFloat(), backdrop.size.height.toFloat()))
                if (whole.isEmpty) return@drawBehind
                drawBlurred(backdrop, blurred, here, whole)
                drawRect(dim, whole.topLeft, whole.size)
                drawRect(solid.copy(alpha = tint / 100f), whole.topLeft, whole.size)
            },
    )
}

// Pursuit Iron — ui/screens/ProgressPhotosCard.kt
//
// Progress › Body: check-in photos, kept only on this phone (data/ProgressPhotos.kt).
// The first check-in and the newest side by side, then every one by date. Android
// only: the web app says so on its own Photos tab.

package io.github.extracteddeath.pursuitiron.ui.screens

import android.content.ActivityNotFoundException
import android.graphics.Bitmap
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import io.github.extracteddeath.pursuitiron.data.ProgressPhoto
import io.github.extracteddeath.pursuitiron.data.pair
import io.github.extracteddeath.pursuitiron.model.WeightUnit
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs

/** What the card can do with the photos; the view model keeps them. */
class PhotoActions(
    val load: () -> Unit,
    val add: (android.net.Uri) -> Unit,
    /** Where the camera app puts the picture, and copying it in once it has. */
    val cameraTarget: () -> android.net.Uri,
    val addFromCamera: () -> Unit,
    val remove: (String) -> Unit,
    val picture: suspend (id: String, side: Int) -> Bitmap?,
    val noCamera: () -> Unit,
)

private fun date(at: Long) = DateTimeFormatter.ofPattern("MMM d, yyyy", Locale.getDefault()).format(Instant.ofEpochMilli(at).atZone(ZoneId.systemDefault()))
private fun weight(lbs: Float, unit: WeightUnit) = "%.1f %s".format(if (unit == WeightUnit.Kg) lbs * 0.45359237f else lbs, unit.label)
private fun span(days: Int) = when {
    days < 1 -> "same day"
    days < 14 -> "$days ${if (days == 1) "day" else "days"} apart"
    days < 60 -> "${days / 7} weeks apart"
    else -> "${days / 30} months apart"
}

@Composable
internal fun ProgressPhotosCard(photos: List<ProgressPhoto>, unit: WeightUnit, actions: PhotoActions) {
    LaunchedEffect(Unit) { actions.load() }
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    var from by rememberSaveable { mutableStateOf<String?>(null) }
    val gallery = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> if (uri != null) actions.add(uri) }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { taken -> if (taken) actions.addFromCamera() }

    Surface(
        shape = MaterialTheme.shapes.extraLarge, color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Progress photos", style = MaterialTheme.typography.titleLarge, modifier = Modifier.asHeading())
            Text(
                if (photos.isEmpty()) "Add a check-in photo now and then to see what the scale can't show."
                else "${photos.size} ${if (photos.size == 1) "check-in" else "check-ins"} · only on this phone",
                style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            photos.pair(from)?.let { p ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(p.before, p.after).forEach { photo ->
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Picture(photo, 900, actions, Modifier.fillMaxWidth().aspectRatio(3f / 4f)) { open = photo.id }
                            Text(date(photo.takenAt), style = MaterialTheme.typography.titleSmall)
                            photo.weightLbs?.let { Text(weight(it, unit), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        }
                    }
                }
                val change = p.weightChange
                Text(
                    span(p.days).replaceFirstChar { it.uppercase() } + (change?.let { " · ${if (it >= 0) "+" else "−"}${weight(abs(it), unit)}" } ?: ""),
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            if (photos.isNotEmpty()) LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(photos, key = { it.id }) { photo -> Picture(photo, 300, actions, Modifier.width(72.dp).height(96.dp)) { open = photo.id } }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = { try { camera.launch(actions.cameraTarget()) } catch (e: ActivityNotFoundException) { actions.noCamera() } },
                    modifier = Modifier.weight(1f).height(48.dp).testTag("photo_take"),
                ) { Text("Take photo") }
                FilledTonalButton(
                    onClick = { gallery.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                    modifier = Modifier.weight(1f).height(48.dp).testTag("photo_choose"),
                ) { Text("Choose photo") }
            }
            Text(
                "Photos stay in this app on this phone, without their location. They aren't in backups, and removing the app removes them.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }

    photos.find { it.id == open }?.let { photo ->
        PhotoDialog(
            photo, unit, actions, canCompare = photo.id != photos.maxByOrNull { it.takenAt }?.id && photos.size > 2,
            onCompare = { from = photo.id; open = null }, onRemove = { actions.remove(photo.id); if (from == photo.id) from = null; open = null }, onClose = { open = null },
        )
    }
}

@Composable
private fun PhotoDialog(photo: ProgressPhoto, unit: WeightUnit, actions: PhotoActions, canCompare: Boolean, onCompare: () -> Unit, onRemove: () -> Unit, onClose: () -> Unit) {
    var confirm by remember(photo.id) { mutableStateOf(false) }
    if (confirm) {
        AlertDialog(
            onDismissRequest = { confirm = false },
            title = { Text("Delete this photo?") },
            text = { Text("The check-in photo from ${date(photo.takenAt)} is removed from this app for good. A copy in your gallery stays there.") },
            confirmButton = { TextButton(onClick = onRemove) { Text("Delete") } },
            dismissButton = { TextButton(onClick = { confirm = false }) { Text("Keep") } },
        )
        return
    }
    Dialog(onDismissRequest = onClose) {
        Surface(shape = MaterialTheme.shapes.extraLarge, color = MaterialTheme.colorScheme.surfaceContainerHigh) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Picture(photo, 1600, actions, Modifier.fillMaxWidth().aspectRatio(3f / 4f), ContentScale.Fit, null)
                Text(date(photo.takenAt) + (photo.weightLbs?.let { " · ${weight(it, unit)}" } ?: ""), style = MaterialTheme.typography.titleMedium)
                if (canCompare) FilledTonalButton(onClick = onCompare, modifier = Modifier.fillMaxWidth()) { Text("Compare from this one") }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { confirm = true }, modifier = Modifier.weight(1f)) { Text("Delete") }
                    Button(onClick = onClose, modifier = Modifier.weight(1f)) { Text("Done") }
                }
            }
        }
    }
}

@Composable
private fun Picture(photo: ProgressPhoto, side: Int, actions: PhotoActions, modifier: Modifier, scale: ContentScale = ContentScale.Crop, onClick: (() -> Unit)?) {
    val bitmap by produceState<Bitmap?>(null, photo.id, side) { value = actions.picture(photo.id, side) }
    Box(
        modifier = modifier.clip(MaterialTheme.shapes.medium).background(MaterialTheme.colorScheme.surfaceContainerHighest)
            .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier),
        contentAlignment = Alignment.Center,
    ) {
        bitmap?.let { Image(it.asImageBitmap(), contentDescription = "Check-in photo ${date(photo.takenAt)}", contentScale = scale, modifier = Modifier.fillMaxSize()) }
    }
}

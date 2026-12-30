// Pursuit Iron — ui/screens/AboutScreen.kt
//
// Help and about (Settings › Help and about): the app's version, a problem
// report by email, the privacy policy and the health note, as on the web
// (ui-next/screens/about.js). Also the card shown when the training engine
// can't start.
package io.github.extracteddeath.pursuitiron.ui.screens

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.webkit.WebView
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.engine.EngineStatus
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape

@Composable
fun AboutScreen(
    engine: EngineStatus,
    onBack: () -> Unit,
    onHelp: () -> Unit,
    onNotice: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val version = remember { appVersion(context) }
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack, modifier = Modifier.testTag("about_back_button")) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.cd_back))
                }
                Column {
                    Text(AboutText.title, style = MaterialTheme.typography.headlineMedium, modifier = Modifier.asHeading())
                    Text("Version $version", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.testTag("about_version"))
                }
            }
        },
        modifier = modifier,
    ) { innerPadding ->
        Box(modifier = Modifier.fillMaxSize().padding(innerPadding), contentAlignment = Alignment.TopCenter) {
            LazyColumn(
                modifier = Modifier.widthIn(max = 700.dp).fillMaxSize(),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                item { Heading("HELP") }
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        AboutRow(AboutText.helpTitle, AboutText.helpSub, "Open", 0, 3, "about_help", onHelp)
                        AboutRow(AboutText.reportTitle, AboutText.reportSub, "Email", 1, 3, "about_report") { reportProblem(context, engine, onNotice) }
                        AboutRow(AboutText.copyTitle, AboutText.support, "Copy", 2, 3, "about_copy") { copyAddress(context); onNotice(AboutText.copied) }
                    }
                }
                item { Heading("PRIVACY") }
                item {
                    AboutRow(AboutText.policyTitle, AboutText.policySub, "Open", 0, 1, "about_privacy") {
                        if (!open(context, Intent(Intent.ACTION_VIEW, Uri.parse(AboutText.policyUrl)))) onNotice("No web browser found on this phone")
                    }
                }
                item { Heading("HEALTH") }
                item {
                    Surface(shape = MaterialTheme.shapes.large, color = MaterialTheme.colorScheme.surfaceContainerLow, modifier = Modifier.fillMaxWidth().testTag("about_health")) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(AboutText.healthTitle, style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
                            Text(AboutText.health, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Heading(text: String) = Text(text, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)

@Composable
private fun AboutRow(title: String, sub: String, trail: String, index: Int, count: Int, tag: String, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = groupedCardShape(index, count, outer = 22.dp, inner = 6.dp),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth().testTag(tag),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(title, style = MaterialTheme.typography.titleMedium)
                Text(sub, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Text(trail, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
        }
    }
}

/**
 * Says that the training engine didn't start, what still works and what to do.
 * Nothing is drawn while it starts or runs.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun EngineProblemCard(engine: EngineStatus, retrying: Boolean, onRetry: () -> Unit, onNotice: (String) -> Unit) {
    val update = when (engine) {
        is EngineStatus.Unsupported -> true
        is EngineStatus.Failed -> false
        else -> return
    }
    val context = LocalContext.current
    Surface(shape = MaterialTheme.shapes.large, color = MaterialTheme.colorScheme.errorContainer, contentColor = MaterialTheme.colorScheme.onErrorContainer, modifier = Modifier.fillMaxWidth().testTag("engine_problem")) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(if (update) "Update Android System WebView" else "Your training plan didn't load", style = MaterialTheme.typography.titleMedium)
            Text(
                if (update) "Pursuit Iron uses it to work out your training, and the one on this phone is missing, turned off or too old. Update or turn it on in the Play Store, then try again. What you've saved is still on this phone."
                else "The part of the app that works out your training didn't start. What you've saved is still on this phone. Try again, and if this stays, restart the phone or report it.",
                style = MaterialTheme.typography.bodyMedium,
            )
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Button(onClick = onRetry, enabled = !retrying, modifier = Modifier.testTag("engine_problem_retry")) { Text(if (retrying) "Trying…" else "Try again") }
                if (update) OutlinedButton(onClick = { openWebViewUpdate(context, onNotice) }, modifier = Modifier.testTag("engine_problem_update")) { Text("Open Play Store") }
                OutlinedButton(onClick = { reportProblem(context, engine, onNotice) }, modifier = Modifier.testTag("engine_problem_report")) { Text(AboutText.reportTitle) }
            }
        }
    }
}

private fun appVersion(context: Context): String = runCatching { context.packageManager.getPackageInfo(context.packageName, 0).versionName }.getOrNull() ?: "unknown"

private fun webView() = runCatching { WebView.getCurrentWebViewPackage() }.getOrNull()

private fun open(context: Context, intent: Intent): Boolean = try { context.startActivity(intent); true } catch (e: ActivityNotFoundException) { false }

private fun copyAddress(context: Context) =
    context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText(AboutText.support, AboutText.support))

/** Opens the lifter's email app with the report written; they read it and send it themselves. */
private fun reportProblem(context: Context, engine: EngineStatus, onNotice: (String) -> Unit) {
    val report = problemReport(
        "Pursuit Iron for Android ${appVersion(context)}",
        listOf(
            "Phone: ${Build.MANUFACTURER} ${Build.MODEL}, Android ${Build.VERSION.RELEASE}",
            "WebView: ${webView()?.let { "${it.packageName} ${it.versionName}" } ?: "none"}",
            "Training engine: " + when (engine) {
                EngineStatus.Starting -> "starting"
                is EngineStatus.Ready -> "running"
                is EngineStatus.Unsupported -> "not supported (${engine.feature})"
                is EngineStatus.Failed -> "didn't start (${engine.code})"
            },
        ),
    )
    val link = "mailto:${report.to}?subject=${Uri.encode(report.subject)}&body=${Uri.encode(report.body.replace("\n", "\r\n"))}"
    if (!open(context, Intent(Intent.ACTION_SENDTO, Uri.parse(link)))) { copyAddress(context); onNotice("No email app found. ${AboutText.copied}") }
}

private fun openWebViewUpdate(context: Context, onNotice: (String) -> Unit) {
    val app = webView()?.packageName ?: "com.google.android.webview"
    if (!open(context, Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$app")))) onNotice("The Play Store isn't on this phone. Look for Android System WebView where you get your apps.")
}

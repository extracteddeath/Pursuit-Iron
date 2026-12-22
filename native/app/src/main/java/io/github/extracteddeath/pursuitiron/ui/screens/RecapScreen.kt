// Pursuit Iron — ui/screens/RecapScreen.kt
//
// The post-workout recap.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import android.content.Intent
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.PrType
import io.github.extracteddeath.pursuitiron.model.WorkoutEffort
import io.github.extracteddeath.pursuitiron.ui.components.AnimatedStatText
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveBadgeShape
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.MorphingShapeBadge
import io.github.extracteddeath.pursuitiron.engine.currentWeek
import io.github.extracteddeath.pursuitiron.engine.muscleVolumes
import io.github.extracteddeath.pursuitiron.ui.components.VolumeUnavailableCard
import io.github.extracteddeath.pursuitiron.ui.components.WeeklySetsVolumeCard
import iron.shared.PlanWeek
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatMedium
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState

@Composable
fun WorkoutRecapScreen(
    uiState: PursuitUiState,
    engineWeeks: List<PlanWeek>,
    onSelectEffort: (WorkoutEffort) -> Unit,
    onDone: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val context = LocalContext.current
    val recap = uiState.sessionRecapSummary
    val mins = uiState.workoutClockSeconds / 60
    val secs = uiState.workoutClockSeconds % 60
    val absDrift = kotlin.math.abs(recap.avgRirDrift)
    val nextDayLabel = rememberNextDayLabel(uiState)
    val driftBg = when {
        absDrift < 0.35f -> extended.successContainer
        recap.avgRirDrift > 0f -> extended.amberContainer
        else -> extended.dangerContainer
    }
    val driftFg = when {
        absDrift < 0.35f -> extended.onSuccessContainer
        recap.avgRirDrift > 0f -> extended.onAmberContainer
        else -> extended.onDangerContainer
    }
    val driftLabel = when {
        recap.loggedSets == 0 -> "No sets logged yet"
        absDrift < 0.35f -> "Avg RIR on goal (%.1f)".format(recap.avgRirDrift)
        recap.avgRirDrift > 0f -> "Avg RIR +%.1f easier than goal".format(recap.avgRirDrift)
        else -> "Avg RIR %.1f harder than goal".format(recap.avgRirDrift)
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onDone, modifier = Modifier.testTag("recap_close_button")) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
                IconButton(
                    onClick = {
                        val shareText = buildString {
                            appendLine(uiState.workoutTitle + if (uiState.hasProgram) " · ${uiState.activeProgram.name}" else "")
                            appendLine("%02d:%02d · ${recap.loggedSets}/${recap.totalSets} sets · %.1fk lb moved".format(mins, secs, recap.totalVolumeLbs / 1000f))
                            appendLine("PRs today: ${recap.prCount} · All-time PRs: ${uiState.allTimePrCount}")
                            appendLine(driftLabel)
                        }
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_SUBJECT, "${uiState.workoutTitle} recap")
                            putExtra(Intent.EXTRA_TEXT, shareText.trim())
                        }
                        context.startActivity(Intent.createChooser(intent, "Share workout recap"))
                    },
                    modifier = Modifier.testTag("recap_share_button"),
                ) {
                    Icon(Icons.Filled.Share, contentDescription = stringResource(R.string.cd_share))
                }
            }
        },
        modifier = modifier,
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter,
        ) {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = 720.dp),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                item {
                    Surface(
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.primaryContainer,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(20.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    Text(
                                        text = "WORKOUT COMPLETE · " + java.time.LocalDate.now().format(java.time.format.DateTimeFormatter.ofPattern("EEE, MMM d", java.util.Locale.getDefault())).uppercase(),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.78f),
                                    )
                                    Text(
                                        text = uiState.workoutTitle,
                                        style = MaterialTheme.typography.displayMedium,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                                    )
                                    Text(
                                        text = if (uiState.hasProgram) "Week ${uiState.selectedWeek} of ${uiState.activeProgram.durationWeeks} · ${uiState.activeProgram.name}" else "No program",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                                    )
                                }
                                MorphingShapeBadge(
                                    badgeShape = ExpressiveBadgeShape.SoftBurst,
                                    size = 56.dp,
                                    containerColor = if (recap.prCount > 0) extended.amberContainer else MaterialTheme.colorScheme.surface.copy(alpha = 0.7f),
                                    active = recap.prCount > 0,
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.EmojiEvents,
                                        contentDescription = "Session complete",
                                        tint = if (recap.prCount > 0) extended.onAmberContainer else MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(26.dp),
                                    )
                                }
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                RecapMiniTile("%02d:%02d".format(mins, secs), "time", Modifier.weight(1f))
                                RecapMiniTile("${recap.loggedSets}/${recap.totalSets}", "sets", Modifier.weight(1f))
                                RecapMiniTile("%.1fk".format(recap.totalVolumeLbs / 1000f), "lb moved", Modifier.weight(1f))
                                RecapMiniTile("${recap.prCount}", "PRs", Modifier.weight(1f))
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                ExpressiveChipBadge(
                                    text = driftLabel,
                                    containerColor = driftBg,
                                    contentColor = driftFg,
                                )
                                if (recap.amplifierEffectiveReps > 0) {
                                    ExpressiveChipBadge(
                                        text = "+${recap.amplifierEffectiveReps} amp reps",
                                        containerColor = extended.amplifierContainer,
                                        contentColor = extended.onAmplifierContainer,
                                    )
                                }
                            }
                        }
                    }
                }

                item {
                    val prSets = uiState.workoutExercises.flatMap { ex ->
                        ex.sets.filter { it.isLogged && it.isPr }.map { ex to it }
                    }
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Personal records", style = MaterialTheme.typography.titleMedium)
                            Text("${recap.prCount} today · ${uiState.allTimePrCount} all-time", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        if (prSets.isEmpty()) {
                            RecapPrRow(
                                name = "No new PRs logged",
                                sub = "Keep stacking consistent exposures",
                                value = "—",
                                delta = "Solid",
                                badgeShape = ExpressiveBadgeShape.Pill,
                                shape = MaterialTheme.shapes.large,
                            )
                        } else {
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                prSets.forEachIndexed { idx, (ex, set) ->
                                    val e1rm = (set.weightLbs * (1f + set.reps / 30f)).toInt()
                                    val prLabel = if (set.prTypes.isNotEmpty()) {
                                        set.prTypes.joinToString(" · ") { it.shortBadge }
                                    } else "e1RM PR"
                                    val prBadgeShape = when {
                                        set.prTypes.any { it == PrType.Weight || it == PrType.E1rm } -> ExpressiveBadgeShape.SoftBurst
                                        set.prTypes.any { it == PrType.SetVolume || it == PrType.SessionVolume } -> ExpressiveBadgeShape.Clover4
                                        set.prTypes.any { it == PrType.RepPr || it == PrType.RepCountBest } -> ExpressiveBadgeShape.Cookie9
                                        else -> ExpressiveBadgeShape.SoftBurst
                                    }
                                    RecapPrRow(
                                        name = ex.name,
                                        sub = "Set ${set.number} · ${set.weightLbs} × ${set.reps} at ${set.rir}/${set.targetRirText}",
                                        value = "$e1rm",
                                        delta = prLabel,
                                        badgeShape = prBadgeShape,
                                        shape = groupedCardShape(idx, prSets.size, outer = 22.dp, inner = 6.dp),
                                    )
                                }
                            }
                        }
                    }
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Next time", style = MaterialTheme.typography.titleMedium)
                            Text(nextDayLabel, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Surface(
                            shape = MaterialTheme.shapes.large,
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                recap.nextTimeCues.forEach { cue ->
                                    NextTimeRow(cue.arrow, cue.name, cue.note, cue.target)
                                }
                            }
                        }
                    }
                }

                item {
                    val week = engineWeeks.currentWeek()
                    if (week == null) VolumeUnavailableCard() else WeeklySetsVolumeCard(
                        title = "Weekly sets",
                        subtitle = "Direct · Credited",
                        volumes = week.muscleVolumes(),
                        showTodaySplit = false,
                        footerText = "Planned for week ${week.week}. Tick = the week's minimum. Credited sets come from other lifts.",
                    )
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("How hard was today overall?", style = MaterialTheme.typography.titleMedium)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(3.dp),
                        ) {
                            val effortItems = WorkoutEffort.entries
                            effortItems.forEachIndexed { idx, eff ->
                                val selected = uiState.workoutEffort == eff
                                val connectedShape = when {
                                    selected -> RoundedCornerShape(24.dp)
                                    idx == 0 -> RoundedCornerShape(topStart = 24.dp, bottomStart = 24.dp, topEnd = 8.dp, bottomEnd = 8.dp)
                                    idx == effortItems.lastIndex -> RoundedCornerShape(topStart = 8.dp, bottomStart = 8.dp, topEnd = 24.dp, bottomEnd = 24.dp)
                                    else -> RoundedCornerShape(8.dp)
                                }
                                Surface(
                                    onClick = { onSelectEffort(eff) },
                                    shape = connectedShape,
                                    color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerLow,
                                    modifier = Modifier
                                        .weight(1f)
                                        .minimumInteractiveComponentSize()
                                        .testTag("recap_effort_${eff.name.lowercase()}"),
                                ) {
                                    Column(
                                        modifier = Modifier.padding(vertical = 12.dp, horizontal = 8.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                    ) {
                                        Text(eff.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface)
                                        Text(eff.subtitle, style = MaterialTheme.typography.bodySmall, color = if (selected) MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.85f) else MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                            }
                        }
                    }
                }

                item {
                    Button(
                        onClick = onDone,
                        shape = RoundedCornerShape(50),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                            .testTag("recap_done_button"),
                    ) {
                        Text("Done", style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }
    }
}

@Composable
private fun RecapMiniTile(value: String, label: String, modifier: Modifier) {
    Surface(
        modifier = modifier,
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.78f),
    ) {
        Column(
            modifier = Modifier.padding(vertical = 10.dp, horizontal = 6.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            AnimatedStatText(value, style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold), color = MaterialTheme.colorScheme.onSurface)
            Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun RecapPrRow(
    name: String,
    sub: String,
    value: String,
    delta: String,
    badgeShape: ExpressiveBadgeShape = ExpressiveBadgeShape.SoftBurst,
    shape: androidx.compose.ui.graphics.Shape = MaterialTheme.shapes.large,
) {
    val extended = LocalPursuitColors.current
    Surface(
        shape = shape,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            MorphingShapeBadge(
                badgeShape = badgeShape,
                size = 44.dp,
                containerColor = if (badgeShape == ExpressiveBadgeShape.Pill) MaterialTheme.colorScheme.surfaceContainerHigh else extended.amberContainer,
                active = badgeShape != ExpressiveBadgeShape.Pill,
            ) {
                Icon(
                    imageVector = Icons.Filled.EmojiEvents,
                    contentDescription = null,
                    tint = if (badgeShape == ExpressiveBadgeShape.Pill) MaterialTheme.colorScheme.onSurfaceVariant else extended.onAmberContainer,
                    modifier = Modifier.size(18.dp),
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(name, style = MaterialTheme.typography.titleSmall)
                Text(sub, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Column(horizontalAlignment = Alignment.End) {
                AnimatedStatText(value, style = MonoStatMedium, color = MaterialTheme.colorScheme.onSurface)
                Text(delta, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
            }
        }
    }
}

@Composable
private fun NextTimeRow(arrow: String, name: String, note: String, target: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Surface(
            shape = CircleShape,
            color = MaterialTheme.colorScheme.primaryContainer,
            modifier = Modifier.size(28.dp),
        ) {
            Box(contentAlignment = Alignment.Center) {
                if (arrow == "↑") {
                    Icon(Icons.Filled.ArrowUpward, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(14.dp))
                } else {
                    Text("=", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onPrimaryContainer)
                }
            }
        }
        Column(modifier = Modifier.weight(1f)) {
            Text(name, style = MaterialTheme.typography.titleSmall)
            Text(note, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Text(target, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
    }
}

private fun rememberNextDayLabel(uiState: PursuitUiState): String {
    val upcoming = uiState.planDays.firstOrNull { !it.isDone && !it.title.contains("Rest", ignoreCase = true) && it.title != uiState.workoutTitle }
        ?: uiState.programDayDrafts.firstOrNull { !it.name.equals(uiState.workoutTitle, ignoreCase = true) }?.let {
            return "${it.name} · Next"
        }
    return upcoming?.let { "${it.title} · Next" } ?: if (uiState.hasProgram) "Up next · ${uiState.activeProgram.name}" else "Nothing planned"
}

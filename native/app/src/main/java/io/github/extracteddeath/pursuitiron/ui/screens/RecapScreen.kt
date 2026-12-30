// Pursuit Iron — ui/screens/RecapScreen.kt
//
// The post-workout recap.

package io.github.extracteddeath.pursuitiron.ui.screens

import io.github.extracteddeath.pursuitiron.ui.LocalEffortScale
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.PrType
import io.github.extracteddeath.pursuitiron.model.SetType
import io.github.extracteddeath.pursuitiron.model.WorkoutEffort
import io.github.extracteddeath.pursuitiron.model.todayLabel
import io.github.extracteddeath.pursuitiron.platform.ShareCard
import io.github.extracteddeath.pursuitiron.ui.components.AnimatedStatText
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveBadgeShape
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.MorphingShapeBadge
import io.github.extracteddeath.pursuitiron.engine.currentWeek
import io.github.extracteddeath.pursuitiron.engine.muscleVolumes
import io.github.extracteddeath.pursuitiron.ui.components.VolumeUnavailableCard
import io.github.extracteddeath.pursuitiron.ui.components.WeeklySetsVolumeCard
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.ui.components.chosen
import iron.shared.PlanWeek
import iron.shared.SessionPreview
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatMedium
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState

@Composable
fun WorkoutRecapScreen(
    uiState: PursuitUiState,
    engineWeeks: List<PlanWeek>,
    /** The program's next workout, from the engine; null while it is unknown. */
    next: SessionPreview?,
    /** The engine's records and volume; null for a workout it didn't record, or not yet. */
    engineRecap: iron.shared.Recap?,
    onSelectEffort: (WorkoutEffort) -> Unit,
    onDone: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val extended = LocalPursuitColors.current
    val recap = uiState.sessionRecapSummary
    val prCount = engineRecap?.records?.size ?: recap.prCount
    val volume = engineRecap?.takeIf { it.volumeLabel.isNotBlank() }?.let { it.volume to it.volumeLabel } ?: ("%.1fk".format(recap.totalVolumeLbs / 1000f) to "lb moved")
    val elapsed = LocalWorkoutClocks.current.value.workoutSeconds
    val mins = elapsed / 60
    val secs = elapsed % 60
    val drift = recap.avgRirDrift
    val onGoal = drift != null && kotlin.math.abs(drift) < 0.35f
    val (driftBg, driftFg) = when {
        drift == null -> MaterialTheme.colorScheme.surface.copy(alpha = 0.7f) to MaterialTheme.colorScheme.onSurface
        onGoal -> extended.successContainer to extended.onSuccessContainer
        drift > 0f -> extended.amberContainer to extended.onAmberContainer
        else -> extended.dangerContainer to extended.onDangerContainer
    }
    val scale = LocalEffortScale.current
    val rated = "${recap.ratedSets} of ${recap.loggedSets} sets rated"
    val driftLabel = when {
        recap.loggedSets == 0 -> "No sets logged"
        drift == null -> "Effort not rated"
        onGoal -> "Effort on goal · $rated"
        drift > 0f -> "%.1f ${scale.label} easier than goal · $rated".format(drift)
        else -> "%.1f ${scale.label} harder than goal · $rated".format(-drift)
    }

    // The pictures to share: the whole workout with its records, or one record.
    var sharing by remember { mutableStateOf<ShareCard?>(null) }
    val kicker = "Pursuit Iron · " + todayLabel()
    val prSets = uiState.workoutExercises.flatMap { ex -> ex.sets.filter { it.isLogged && it.isPr }.map { ex to it } }
    fun workoutCard() = ShareCard(
        kicker = kicker, title = uiState.workoutTitle,
        line = "$mins min · ${recap.loggedSets} set" + if (recap.loggedSets == 1) "" else "s", weighedLine = "${volume.first} ${volume.second}",
        rows = (engineRecap?.records?.map { ShareCard.Row(it.name, it.value) } ?: prSets.map { (ex, set) -> ShareCard.Row(ex.name, "${set.loadText} lb × ${set.reps}") })
            // Without a record, the lifts that were done.
            .ifEmpty { uiState.workoutExercises.mapNotNull { ex -> ShareCard.lift(ex.name, ex.sets.filter { it.isLogged && it.type != SetType.WarmUp }.map { it.load to it.reps }) } },
    )
    fun recordCard(name: String, value: String, detail: String) =
        ShareCard(kicker = kicker, title = name, line = "New personal record", weighedLine = detail, big = value)
    sharing?.let { ShareCardSheet(it) { sharing = null } }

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
                    onClick = { sharing = workoutCard() },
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
                                        style = MaterialTheme.typography.displayMedium, modifier = Modifier.asHeading(),
                                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                                    )
                                    Text(
                                        text = if (uiState.hasProgram) uiState.activeProgram.name else "No program",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                                    )
                                }
                                MorphingShapeBadge(
                                    badgeShape = ExpressiveBadgeShape.SoftBurst,
                                    size = 56.dp,
                                    containerColor = if (prCount > 0) extended.amberContainer else MaterialTheme.colorScheme.surface.copy(alpha = 0.7f),
                                    active = prCount > 0,
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.EmojiEvents,
                                        contentDescription = "Session complete",
                                        tint = if (prCount > 0) extended.onAmberContainer else MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(26.dp),
                                    )
                                }
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                RecapMiniTile(if (mins >= 60) "%dh %02dm".format(mins / 60, mins % 60) else "%d:%02d".format(mins, secs), "time", Modifier.weight(1f))
                                RecapMiniTile("${recap.loggedSets}/${recap.totalSets}", "sets", Modifier.weight(1f))
                                RecapMiniTile(volume.first, volume.second, Modifier.weight(1f))
                                RecapMiniTile("$prCount", "PRs", Modifier.weight(1f))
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
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Personal records", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
                            Text("$prCount today · ${uiState.allTimePrCount} all-time", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        if (engineRecap != null && engineRecap.records.isNotEmpty()) {
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                engineRecap.records.forEachIndexed { idx, r ->
                                    RecapPrRow(name = r.name, sub = r.detail, value = r.value, delta = r.up, shape = groupedCardShape(idx, engineRecap.records.size, outer = 22.dp, inner = 6.dp),
                                        onShare = { sharing = recordCard(r.name, r.value, r.detail) })
                                }
                            }
                        } else if (engineRecap != null || prSets.isEmpty()) {
                            RecapPrRow(
                                name = "No new records",
                                sub = "Records count from a lift's second workout",
                                value = "—",
                                delta = "",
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
                                        sub = "Set ${set.number} · ${set.weightLbs} × ${set.reps}" + (set.shownRir?.let { " at ${LocalEffortScale.current.named(it)}" } ?: ""),
                                        value = "$e1rm",
                                        delta = prLabel,
                                        badgeShape = prBadgeShape,
                                        shape = groupedCardShape(idx, prSets.size, outer = 22.dp, inner = 6.dp),
                                        onShare = { sharing = recordCard(ex.name, "${set.loadText} lb", "${set.loadText} lb × ${set.reps}") },
                                    )
                                }
                            }
                        }
                    }
                }

                if (next != null) item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Next workout", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
                            Text("${next.title} · ~${minutes(next.seconds)} min", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Surface(
                            shape = MaterialTheme.shapes.large,
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                next.lifts.forEach { lift ->
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                        Text(lift.name, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                                        Text(lift.dose, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                    }
                                }
                                Text("Weights are set from what you logged when you start it.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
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
                        Text("How hard was today overall?", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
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
                                        .testTag("recap_effort_${eff.name.lowercase()}").chosen(selected),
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
    /** Shares this record as a picture. */
    onShare: (() -> Unit)? = null,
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
            if (onShare != null) IconButton(onClick = onShare, modifier = Modifier.testTag("recap_share_record")) {
                Icon(Icons.Filled.Share, contentDescription = "Share $name record", modifier = Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

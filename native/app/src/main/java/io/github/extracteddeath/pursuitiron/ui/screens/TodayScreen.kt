// Pursuit Iron — ui/screens/TodayScreen.kt
//
// Today tab: next workout, readiness check-in, workout outline, rest-day preview
// and coach entry.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material3.IconButton
import io.github.extracteddeath.pursuitiron.ui.LocalEffortScale
import io.github.extracteddeath.pursuitiron.model.WorkoutExercise
import io.github.extracteddeath.pursuitiron.engine.slotId
import io.github.extracteddeath.pursuitiron.model.formatRestDuration
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.material3.TextButton
import androidx.compose.material3.AlertDialog
import iron.shared.SessionPreview
import io.github.extracteddeath.pursuitiron.model.WorkoutHistory

import io.github.extracteddeath.pursuitiron.model.HistoryStats

import androidx.compose.animation.AnimatedContentScope
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionScope
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.TrendingUp
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.toShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.ReadinessMood
import io.github.extracteddeath.pursuitiron.ui.components.AnimatedStatText
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveBadgeShape
import io.github.extracteddeath.pursuitiron.ui.components.MorphingShapeBadge
import io.github.extracteddeath.pursuitiron.ui.components.WavyExpressiveProgressBar
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState

@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
fun TodayScreen(
    uiState: PursuitUiState,
    blockDone: Boolean,
    onStartWorkout: () -> Unit,
    onOpenSearch: () -> Unit,
    onOpenCoach: () -> Unit,
    onOpenCoachReview: () -> Unit,
    onSelectMood: (ReadinessMood) -> Unit,
    /** The engine's question and advice for today; null for a program it doesn't have. */
    feel: iron.shared.TodayFeel?,
    insight: iron.shared.TodayInsight?,
    /** What the next workout trains and where it leaves each muscle's week (shared todayPlanView). */
    todayPlan: iron.shared.TodayPlan? = null,
    /** The engine's line over the workout (program, days, week of the block, phase), as the web's Today. */
    engineOver: String? = null,
    onToggleOutline: () -> Unit,
    preview: SessionPreview?,
    /** The engine is still building this program. */
    building: Boolean,
    coachStatus: String?,
    onStartShorter: (Int) -> Unit,
    onDiscard: () -> Unit,
    onSwap: (WorkoutExercise) -> Unit,
    /** The engine's rows of the next workout: which lifts can be swapped for it, and what a swapped one stands in for. Empty during a workout. */
    outline: List<iron.shared.TodayOutlineItem> = emptyList(),
    onQuickWorkout: () -> Unit,
    onBuildProgram: () -> Unit,
    onOpenTemplates: () -> Unit,
    onNavigateToPlan: () -> Unit,
    onInspectExercise: (String) -> Unit,
    modifier: Modifier = Modifier,
    sharedTransitionScope: SharedTransitionScope? = null,
    animatedContentScope: AnimatedContentScope? = null,
) {
    var previewOpen by remember { mutableStateOf(false) }
    var discarding by remember { mutableStateOf(false) }
    // The engine's program shows the workout with its rest note (the insight), as the web's Today does, not a rest-day card (audit, Dec 29).
    val restDayCard = uiState.isRestDayPreview && engineOver == null
    if (previewOpen) SessionPreviewSheet(
        title = uiState.workoutTitle, exercises = uiState.workoutExercises, preview = preview, inProgress = uiState.hasActiveWorkout,
        restDay = restDayCard,
        onStart = { minutes -> previewOpen = false; if (minutes == null) onStartWorkout() else onStartShorter(minutes) },
        onInspect = { previewOpen = false; onInspectExercise(it) },
        onSwap = onSwap, swappable = outline.filter { it.swap }.mapNotNull { it.slotId }.toSet(),
        onDismiss = { previewOpen = false },
    )
    if (discarding) DiscardWorkoutDialog(uiState.loggedSetsCount, onDiscard = { discarding = false; onDiscard() }, onKeep = { discarding = false })
    val listState = rememberLazyListState()
    val headerCollapse by remember {
        derivedStateOf {
            if (listState.firstVisibleItemIndex > 0) 1f
            else (listState.firstVisibleItemScrollOffset / 180f).coerceIn(0f, 1f)
        }
    }

    BoxWithConstraints(modifier = modifier.fillMaxSize()) {
        val isWide = maxWidth >= 680.dp

        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 112.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            item {
                TodayTopHeader(
                    isRestDay = restDayCard,
                    collapseFraction = headerCollapse,
                    onOpenSearch = onOpenSearch,
                    onOpenCoach = onOpenCoach,
                    coachStatus = coachStatus,
                )
            }

            if (!uiState.hasProgram) {
                item { NoProgramCard(onBuildProgram, onOpenTemplates) }
                item { QuickWorkoutCard(onClick = onQuickWorkout) }
                return@LazyColumn
            }

            if (isWide) {
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(16.dp),
                        verticalAlignment = Alignment.Top,
                    ) {
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(16.dp),
                        ) {
                            if (restDayCard) {
                                RestDayHeroCard(
                                    programName = uiState.activeProgram.name,
                                    weekLabel = "Week ${uiState.selectedWeek} of ${uiState.activeProgram.durationWeeks}",
                                    nextSessionTitle = uiState.planDays.firstOrNull { !it.isDone && !it.title.contains("Rest", ignoreCase = true) }?.title ?: "Next session",
                                    onPreview = { previewOpen = true },
                                    onTrainAnyway = onStartWorkout,
                                )
                            } else {
                                ActiveWorkoutHeroCard(
                                    uiState = uiState,
                                    onStartWorkout = onStartWorkout,
                                    preview = preview,
                                    building = building,
                                    onPreview = { previewOpen = true },
                                    onStartShorter = onStartShorter,
                                    onDiscard = { discarding = true },
                            engineOver = engineOver,
                                    sharedTransitionScope = sharedTransitionScope,
                                    animatedContentScope = animatedContentScope,
                                )
                            }
                            if (insight != null && !uiState.hasActiveWorkout) InsightCard(insight)
                            FeelingReadinessCard(
                                feel = feel,
                                selectedMood = uiState.selectedMood,
                                onSelectMood = onSelectMood,
                            )
                            if (blockDone) BlockEndsBannerCard(onClick = onOpenCoachReview)
                        }
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(16.dp),
                        ) {
                            SessionOutlineCard(
                                uiState = uiState,
                                preview = preview,
                                building = building,
                                onToggleExpand = onToggleOutline,
                                onInspectExercise = onInspectExercise,
                                outline = outline, onSwap = onSwap,
                            )
                            todayPlan?.takeIf { it.muscles.isNotEmpty() }?.let { TodayPlanCard(it) }
                            ThisWeekStripCard(
                                uiState = uiState,
                                onPlanClick = onNavigateToPlan,
                            )
                            QuickWorkoutCard(onClick = onQuickWorkout)
                        }
                    }
                }
            } else {
                item {
                    if (restDayCard) {
                        RestDayHeroCard(
                            programName = uiState.activeProgram.name,
                            weekLabel = "Week ${uiState.selectedWeek} of ${uiState.activeProgram.durationWeeks}",
                            nextSessionTitle = uiState.planDays.firstOrNull { !it.isDone && !it.title.contains("Rest", ignoreCase = true) }?.title ?: "Next session",
                            onPreview = { previewOpen = true },
                            onTrainAnyway = onStartWorkout,
                        )
                    } else {
                        ActiveWorkoutHeroCard(
                            uiState = uiState,
                            onStartWorkout = onStartWorkout,
                            preview = preview,
                            building = building,
                            onPreview = { previewOpen = true },
                            onStartShorter = onStartShorter,
                            onDiscard = { discarding = true },
                            engineOver = engineOver,
                            sharedTransitionScope = sharedTransitionScope,
                            animatedContentScope = animatedContentScope,
                        )
                    }
                }

                if (insight != null && !uiState.hasActiveWorkout && !restDayCard) item { InsightCard(insight) }

                item {
                    if (restDayCard) {
                        RecoveryMetricsRow(stats = WorkoutHistory.stats(uiState.workoutHistory))
                    } else {
                        FeelingReadinessCard(
                            feel = feel,
                            selectedMood = uiState.selectedMood,
                            onSelectMood = onSelectMood,
                        )
                    }
                }

                item {
                    SessionOutlineCard(
                        uiState = uiState,
                        preview = preview,
                        building = building,
                        onToggleExpand = onToggleOutline,
                        onInspectExercise = onInspectExercise,
                        outline = outline, onSwap = onSwap,
                    )
                }

                todayPlan?.takeIf { it.muscles.isNotEmpty() }?.let { plan -> item { TodayPlanCard(plan) } }

                item {
                    ThisWeekStripCard(
                        uiState = uiState,
                        onPlanClick = onNavigateToPlan,
                    )
                }

                item {
                    QuickWorkoutCard(onClick = onQuickWorkout)
                }

                if (blockDone) item { BlockEndsBannerCard(onClick = onOpenCoachReview) }
            }
        }
    }
}

@Composable
private fun TodayTopHeader(
    isRestDay: Boolean,
    collapseFraction: Float,
    onOpenSearch: () -> Unit,
    onOpenCoach: () -> Unit,
    coachStatus: String?,
) {
    val extended = LocalPursuitColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .graphicsLayer {
                alpha = 1f - (collapseFraction * 0.2f)
                translationY = -collapseFraction * 12f
            },
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(
            modifier = Modifier.graphicsLayer {
                val s = 1f - (collapseFraction * 0.14f)
                scaleX = s
                scaleY = s
                transformOrigin = androidx.compose.ui.graphics.TransformOrigin(0f, 0.5f)
            },
        ) {
            Text(
                text = java.time.LocalDate.now().format(java.time.format.DateTimeFormatter.ofPattern("EEEE, MMM d")),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(
                text = "Today",
                style = MaterialTheme.typography.displayLarge,
                color = MaterialTheme.colorScheme.onBackground,
            )
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Surface(
                onClick = onOpenSearch,
                shape = CircleShape,
                color = MaterialTheme.colorScheme.surfaceVariant,
                modifier = Modifier
                    .size(48.dp)
                    .testTag("today_search_button"),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = Icons.Filled.Search,
                        contentDescription = stringResource(R.string.cd_search),
                        tint = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.size(20.dp),
                    )
                }
            }

            Surface(
                onClick = onOpenCoach,
                shape = RoundedCornerShape(50),
                color = extended.amberContainer,
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .testTag("today_auto_coach_pill"),
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(
                        imageVector = Icons.Filled.Star,
                        contentDescription = null,
                        tint = extended.onAmberContainer,
                        modifier = Modifier.size(16.dp),
                    )
                    Text(
                        text = if (coachStatus == null) "Coach" else "Coach · $coachStatus",
                        maxLines = 1,
                        style = MaterialTheme.typography.labelMedium,
                        color = extended.onAmberContainer,
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class, ExperimentalSharedTransitionApi::class)
@Composable
private fun ActiveWorkoutHeroCard(
    uiState: PursuitUiState,
    onStartWorkout: () -> Unit,
    preview: SessionPreview?,
    building: Boolean,
    onStartShorter: (Int) -> Unit,
    onPreview: () -> Unit,
    onDiscard: () -> Unit,
    engineOver: String? = null,
    sharedTransitionScope: SharedTransitionScope? = null,
    animatedContentScope: AnimatedContentScope? = null,
) {
    val extended = LocalPursuitColors.current

    val heroTitleModifier = if (sharedTransitionScope != null && animatedContentScope != null) {
        with(sharedTransitionScope) {
            Modifier.sharedBounds(
                sharedContentState = rememberSharedContentState(key = "workout_title_hero"),
                animatedVisibilityScope = animatedContentScope,
            )
        }
    } else Modifier

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.primaryContainer,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Box(modifier = Modifier.fillMaxWidth()) {
            // Expressive SoftBurst corner motif from native MaterialShapes
            Box(
                modifier = Modifier
                    .size(124.dp)
                    .align(Alignment.TopEnd)
                    .offset(x = 28.dp, y = (-28).dp)
                    .clip(MaterialShapes.SoftBurst.toShape())
                    .background(extended.amberContainer.copy(alpha = 0.62f)),
            )

            Column(
                modifier = Modifier.padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                val volTag = uiState.activeProgram.constraints.volumeStyle
                    .takeIf { it != io.github.extracteddeath.pursuitiron.model.TrainingVolume.Standard }?.let { " · ${it.shortLabel.uppercase()}" }.orEmpty()
                Column(
                    modifier = Modifier.padding(end = 52.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    Text(
                        text = engineOver?.uppercase() ?: "${uiState.activeProgram.name.uppercase()} · W${uiState.selectedWeek}/${uiState.activeProgram.constraints.blockWeeks}$volTag",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = "${uiState.activeGym.name} · ${uiState.activeGym.barWeights.barbellLbs} lb bar",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.65f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }

                Text(
                    text = uiState.workoutTitle,
                    style = MaterialTheme.typography.displayMedium,
                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = heroTitleModifier,
                )

                val logged = uiState.loggedSetsCount
                val total = uiState.totalSetsCount.coerceAtLeast(1)
                val progress = (logged.toFloat() / total).coerceIn(0f, 1f)
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = if (building) "Building your program…" else listOfNotNull(
                                "${uiState.workoutExercises.size} exercises", "${uiState.totalSetsCount} working sets",
                                preview?.seconds?.let { "~${minutes(it)} min" },
                            ).joinToString(" · "),
                            modifier = Modifier.weight(1f),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.88f),
                        )
                        if (logged > 0) {
                            AnimatedStatText(
                                text = "$logged/$total done",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.primary,
                            )
                        }
                    }
                    if (logged > 0) {
                        WavyExpressiveProgressBar(
                            progress = progress,
                            height = 10.dp,
                            activeColor = MaterialTheme.colorScheme.primary,
                            trackColor = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.14f),
                        )
                    }
                }

                // The next set, with last time's when there is one.
                val scale = LocalEffortScale.current
                val highlight = uiState.workoutExercises.firstNotNullOfOrNull { ex ->
                    val set = ex.sets.firstOrNull { !it.isLogged && it.targetLabel.isNotBlank() } ?: return@firstNotNullOfOrNull null
                    if (!uiState.hasActiveWorkout && set.lastReps == 0) null
                    else "${ex.name}: ${scale.text(set.targetLabel)}" + if (set.lastReps > 0) " (last ${set.lastWeightLbs} lb × ${set.lastReps})" else ""
                }
                if (highlight != null) Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.72f),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.Top,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Filled.TrendingUp,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(18.dp),
                        )
                        Text(
                            text = highlight,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                    }
                }

                HeroActions(uiState.hasActiveWorkout, building, preview, onStartWorkout, onStartShorter, onPreview, onDiscard)

                Text(
                    text = "Active gym: ${uiState.activeGym.name} · plates to ${uiState.activeGym.maxLoadLbs()} lb",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.78f),
                )
            }
        }
    }
}

@Composable
private fun RestDayHeroCard(
    programName: String,
    weekLabel: String,
    nextSessionTitle: String,
    onPreview: () -> Unit,
    onTrainAnyway: () -> Unit,
) {
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.primaryContainer,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                text = "REST DAY · ${programName.uppercase()}",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f),
            )
            Text(
                text = "Recover",
                style = MaterialTheme.typography.displayMedium,
                color = MaterialTheme.colorScheme.onPrimaryContainer,
            )
            Text(
                text = "Next: $nextSessionTitle · $weekLabel",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.88f),
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Button(
                    onClick = onPreview,
                    shape = RoundedCornerShape(50),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("rest_preview_button"),
                ) {
                    Text("Preview", style = MaterialTheme.typography.labelLarge)
                }
                OutlinedButton(
                    onClick = onTrainAnyway,
                    shape = RoundedCornerShape(50),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("rest_train_anyway_button"),
                ) {
                    Text("Train anyway", style = MaterialTheme.typography.labelLarge)
                }
            }
        }
    }
}

@Composable
private fun RecoveryMetricsRow(stats: HistoryStats) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Recovery", style = MaterialTheme.typography.titleMedium)
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            // Only numbers the app actually has. Sleep and heart rate need a
            // Health Connect source, which isn't wired yet.
            val last = stats.daysSinceLast
            RecoveryTile(
                "Last workout",
                when (last) { null -> "—"; 0 -> "Today"; 1 -> "1 day"; else -> "$last days" },
                if (last == null) "none logged yet" else "ago",
                Modifier.weight(1f),
            )
            RecoveryTile("This week", "${stats.workoutsThisWeek}", if (stats.workoutsThisWeek == 1) "workout" else "workouts", Modifier.weight(1f))
            RecoveryTile("Weekly sets", "${stats.workingSetsThisWeek}", "working sets", Modifier.weight(1f))
        }
    }
}

@Composable
private fun RecoveryTile(label: String, value: String, sub: String, modifier: Modifier) {
    Surface(
        modifier = modifier,
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(value, style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurface)
            Text(sub, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
        }
    }
}

@Composable
private fun InsightCard(insight: iron.shared.TodayInsight) {
    Surface(shape = MaterialTheme.shapes.large, color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.6f), modifier = Modifier.fillMaxWidth().testTag("today_insight")) {
        Column(modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(insight.title, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSecondaryContainer, fontWeight = FontWeight.Bold)
            Text(LocalEffortScale.current.text(insight.text), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSecondaryContainer)
        }
    }
}

@Composable
private fun FeelingReadinessCard(
    feel: iron.shared.TodayFeel?,
    selectedMood: ReadinessMood,
    onSelectMood: (ReadinessMood) -> Unit,
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    // Nothing is marked until it is answered today.
    val answered = feel == null || feel.chosen != null
    val coachingNote = feel?.note?.ifBlank { null } ?: when (selectedMood) {
        ReadinessMood.Fresh -> "Train as planned."
        ReadinessMood.Normal -> "Train as planned."
        ReadinessMood.BeatUp -> "The workout will offer to leave one more rep in reserve."
    }
    val noteColor = when (selectedMood) {
        ReadinessMood.Fresh -> extended.successAccent
        ReadinessMood.Normal -> MaterialTheme.colorScheme.onSurfaceVariant
        ReadinessMood.BeatUp -> extended.amberAccent
    }
    val badgeShape = when (selectedMood) {
        ReadinessMood.Fresh -> ExpressiveBadgeShape.Clover4
        ReadinessMood.Normal -> ExpressiveBadgeShape.Cookie9
        ReadinessMood.BeatUp -> ExpressiveBadgeShape.SoftBurst
    }

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.weight(1f),
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = "How do you feel?",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        Text(
                            text = "Your plan's targets stay as written",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                MorphingShapeBadge(
                    badgeShape = badgeShape,
                    size = 38.dp,
                    containerColor = when (selectedMood) {
                        ReadinessMood.Fresh -> extended.successContainer
                        ReadinessMood.Normal -> MaterialTheme.colorScheme.primaryContainer
                        ReadinessMood.BeatUp -> extended.amberContainer
                    },
                    active = selectedMood != ReadinessMood.Normal,
                ) {
                    Icon(
                        imageVector = Icons.Filled.Bolt,
                        contentDescription = null,
                        tint = noteColor,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                ReadinessMood.entries.forEachIndexed { idx, mood ->
                    val selected = answered && selectedMood == mood
                    val isFirst = idx == 0
                    val isLast = idx == ReadinessMood.entries.lastIndex
                    val chipShape = RoundedCornerShape(
                        topStart = if (selected || isFirst) 22.dp else 8.dp,
                        bottomStart = if (selected || isFirst) 22.dp else 8.dp,
                        topEnd = if (selected || isLast) 22.dp else 8.dp,
                        bottomEnd = if (selected || isLast) 22.dp else 8.dp,
                    )
                    Surface(
                        onClick = {
                            if (!selected) haptics.tick()
                            onSelectMood(mood)
                        },
                        shape = chipShape,
                        color = if (selected) {
                            MaterialTheme.colorScheme.primaryContainer
                        } else {
                            MaterialTheme.colorScheme.surfaceContainerHigh
                        },
                        border = if (selected) {
                            BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.55f))
                        } else {
                            null
                        },
                        modifier = Modifier
                            .weight(if (selected) 1.08f else 1f)
                            .minimumInteractiveComponentSize()
                            .testTag("today_mood_${mood.name.lowercase()}"),
                    ) {
                        Column(
                            modifier = Modifier.padding(vertical = 10.dp, horizontal = 8.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                        ) {
                            Text(
                                text = mood.label,
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                color = if (selected) {
                                    MaterialTheme.colorScheme.onPrimaryContainer
                                } else {
                                    MaterialTheme.colorScheme.onSurface
                                },
                            )
                            Text(
                                text = mood.subtitle,
                                style = MaterialTheme.typography.bodySmall,
                                color = if (selected) {
                                    MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.82f)
                                } else {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                },
                            )
                        }
                    }
                }
            }

            Text(
                text = coachingNote,
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.Medium,
                color = noteColor,
                modifier = Modifier.padding(horizontal = 2.dp),
            )
        }
    }
}

@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun SessionOutlineCard(
    uiState: PursuitUiState,
    preview: SessionPreview?,
    building: Boolean,
    onToggleExpand: () -> Unit,
    onInspectExercise: (String) -> Unit,
    outline: List<iron.shared.TodayOutlineItem>,
    onSwap: (WorkoutExercise) -> Unit,
) {
    Surface(
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(vertical = 8.dp)) {
            Surface(
                onClick = onToggleExpand,
                color = Color.Transparent,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("today_session_outline_toggle"),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 18.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = (if (uiState.isRestDayPreview) "Next: ${uiState.workoutTitle}" else "Session outline") + " · ${uiState.workoutExercises.size}",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        val note = when {
                            building -> "The engine is building your program. A long one can take a minute."
                            uiState.hasActiveWorkout -> "${uiState.loggedSetsCount} of ${uiState.totalSetsCount} sets done"
                            preview != null -> "~${minutes(preview.seconds)} min" + if (uiState.isRestDayPreview) "" else " · ${doneAround(preview.seconds)}"
                            else -> null
                        }
                        if (note != null) Text(note, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Icon(
                        imageVector = if (uiState.outlineExpanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                        contentDescription = "Toggle session outline",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            AnimatedVisibility(visible = uiState.outlineExpanded) {
                Column(
                    modifier = Modifier.padding(start = 10.dp, end = 10.dp, bottom = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    uiState.workoutExercises.forEachIndexed { idx, ex ->
                        val extended = LocalPursuitColors.current
                        val exLogged = ex.sets.count { it.isLogged }
                        val exTotal = ex.sets.size
                        val isComplete = exTotal > 0 && exLogged == exTotal
                        val row = outline.find { it.slotId == ex.slotId }
                        val swaps = outline.any { it.swap }
                        val dose: @Composable () -> Unit = {
                            Text(
                                text = if (exLogged > 0) "$exLogged/$exTotal done" else LocalEffortScale.current.text(ex.setSummary),
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                                color = if (exLogged > 0) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                            )
                            val planned = preview?.lifts?.find { it.slotId == ex.slotId }
                            if (planned != null && !isComplete) Text(
                                text = "~${minutes(planned.seconds)} min · rest ${formatRestDuration(planned.restSeconds)}",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Surface(
                            onClick = { onInspectExercise(ex.id) },
                            shape = groupedCardShape(idx, uiState.workoutExercises.size, outer = 18.dp, inner = 5.dp),
                            color = MaterialTheme.colorScheme.surfaceContainer,
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("today_outline_row_${ex.id}"),
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(start = 18.dp, end = if (swaps) 6.dp else 18.dp, top = 10.dp, bottom = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                if (isComplete) {
                                    Surface(
                                        shape = CircleShape,
                                        color = extended.successContainer,
                                        modifier = Modifier.size(22.dp),
                                    ) {
                                        Box(contentAlignment = Alignment.Center) {
                                            Icon(
                                                imageVector = Icons.Filled.Check,
                                                contentDescription = "Complete",
                                                tint = extended.onSuccessContainer,
                                                modifier = Modifier.size(13.dp),
                                            )
                                        }
                                    }
                                } else {
                                    Text(
                                        text = "${idx + 1}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.width(22.dp),
                                    )
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = ex.name,
                                        style = MaterialTheme.typography.titleSmall,
                                        color = MaterialTheme.colorScheme.onSurface,
                                    )
                                    Text(
                                        text = row?.swapped?.let { "In for $it this workout" } ?: ex.progressionMethod,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    // Beside a swap button the sets go under the name, so the name has room (the web's row does the same).
                                    if (swaps) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) { dose() }
                                }
                                if (!swaps) Column(horizontalAlignment = Alignment.End) { dose() }
                                // A swap for this workout alone, as on the web's Today; gone once the workout has started.
                                if (row?.swap == true) IconButton(onClick = { onSwap(ex) }, modifier = Modifier.size(44.dp).testTag("today_swap_${ex.slotId}")) {
                                    Icon(Icons.Filled.SwapHoriz, contentDescription = "Swap ${ex.name} for this workout", tint = MaterialTheme.colorScheme.primary)
                                } else if (swaps) Spacer(modifier = Modifier.width(44.dp))
                            }
                        }
                    }
                }
            }
        }
    }
}

// Today's plan, as the web draws it: per muscle, today's direct sets and a bar
// of the week's planned sets (done tinted, today solid, still to come outlined)
// with a mark at the week's minimum, all on one scale.
@Composable
private fun TodayPlanCard(plan: iron.shared.TodayPlan) {
    val cs = MaterialTheme.colorScheme
    Surface(shape = MaterialTheme.shapes.extraLarge, color = cs.surfaceContainerLow, modifier = Modifier.fillMaxWidth().testTag("today_plan")) {
        Column(modifier = Modifier.padding(horizontal = 18.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Bottom) {
                Text(plan.title, style = MaterialTheme.typography.titleMedium, color = cs.onSurface, fontWeight = FontWeight.Bold)
                Text(plan.week, style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
            }
            plan.muscles.forEach { m ->
                HorizontalDivider(color = cs.surfaceContainerHighest, modifier = Modifier.padding(top = 6.dp))
                Column(modifier = Modifier.fillMaxWidth().padding(top = 6.dp).testTag("today_plan_muscle_${m.key}"), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(m.name, style = MaterialTheme.typography.bodyMedium, color = cs.onSurface)
                        Text(m.text, style = MaterialTheme.typography.bodyMedium, color = cs.onSurface, fontWeight = FontWeight.Bold)
                    }
                    WeekSetsBar(m, plan.scale)
                    Text(m.weekText, style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
                }
            }
            Row(modifier = Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(12.dp, 10.dp).clip(RoundedCornerShape(3.dp)).background(cs.primary.copy(alpha = 0.45f)))
                Text("Done", style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
                Box(Modifier.size(12.dp, 10.dp).clip(RoundedCornerShape(3.dp)).background(cs.primary))
                Text("Today", style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
                Box(Modifier.size(12.dp, 10.dp).border(1.5.dp, cs.outline, RoundedCornerShape(3.dp)))
                Text("Still to come", style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
                Box(Modifier.size(2.dp, 12.dp).background(cs.onSurface))
                Text("Week's minimum", style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant)
            }
            plan.next?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cs.onSurfaceVariant) }
        }
    }
}

@Composable
private fun WeekSetsBar(m: iron.shared.TodayPlanMuscle, scale: Double) {
    val cs = MaterialTheme.colorScheme
    BoxWithConstraints(modifier = Modifier.fillMaxWidth().height(10.dp)) {
        val w = maxWidth
        fun span(n: Double) = w * (n / scale).toFloat().coerceIn(0f, 1f)
        Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            if (m.done > 0) Box(Modifier.width(span(m.done)).fillMaxHeight().clip(RoundedCornerShape(3.dp)).background(cs.primary.copy(alpha = 0.45f)))
            Box(Modifier.width(span(m.today)).fillMaxHeight().clip(RoundedCornerShape(3.dp)).background(cs.primary))
            if (m.later > 0) Box(Modifier.width(span(m.later)).fillMaxHeight().border(1.5.dp, cs.outline, RoundedCornerShape(3.dp)))
        }
        if (m.minimum > 0) Box(Modifier.offset(x = span(m.minimum) - 1.dp, y = (-3).dp).size(2.dp, 16.dp).background(cs.onSurface))
    }
}

@Composable
private fun ThisWeekStripCard(
    uiState: PursuitUiState,
    onPlanClick: () -> Unit,
) {
    val isFlexible = uiState.activeProgram.constraints.flexibleSchedule || uiState.trainingPrefs.flexibleSchedule
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "This week",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                )
                if (isFlexible) {
                    val doneCount = uiState.planDays.count { it.isDone }
                    Text(
                        text = "$doneCount of ${uiState.planDays.size} ${if (uiState.planDays.size == 1) "workout" else "workouts"} done",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            Surface(
                onClick = onPlanClick,
                color = Color.Transparent,
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .testTag("today_plan_link"),
            ) {
                Text(
                    text = "Plan",
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                )
            }
        }

        if (isFlexible) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                uiState.planDays.forEachIndexed { idx, day ->
                    val bg = when {
                        day.isToday -> MaterialTheme.colorScheme.primary
                        day.isDone -> MaterialTheme.colorScheme.primaryContainer
                        else -> MaterialTheme.colorScheme.surfaceContainerLow
                    }
                    val fg = when {
                        day.isToday -> MaterialTheme.colorScheme.onPrimary
                        day.isDone -> MaterialTheme.colorScheme.onPrimaryContainer
                        else -> MaterialTheme.colorScheme.onSurfaceVariant
                    }
                    Surface(
                        onClick = onPlanClick,
                        shape = if (day.isToday) RoundedCornerShape(20.dp) else RoundedCornerShape(14.dp),
                        color = bg,
                        modifier = Modifier
                            .weight(1f)
                            .minimumInteractiveComponentSize()
                            .testTag("today_rotation_cell_${idx + 1}"),
                    ) {
                        Column(
                            modifier = Modifier.padding(vertical = 10.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            // The workout's name, as the web's strip shows it (shared weekQueue).
                            Text(
                                text = day.title.ifBlank { "Day ${idx + 1}" },
                                style = MaterialTheme.typography.labelMedium,
                                color = fg,
                                maxLines = 1,
                                overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                                modifier = Modifier.padding(horizontal = 4.dp),
                            )
                            Text(
                                text = when {
                                    // As the web's strip: the workout under way reads so (audit, Dec 29).
                                    day.isToday && uiState.hasActiveWorkout && !uiState.isQuickWorkout -> "In progress"
                                    day.isToday -> "Next"
                                    day.isDone -> "Done"
                                    else -> ""
                                },
                                style = MaterialTheme.typography.labelSmall,
                                color = fg.copy(alpha = 0.85f),
                            )
                        }
                    }
                }
            }
        } else {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                uiState.weekStrip.ifEmpty { WorkoutHistory.weekStrip(uiState.workoutHistory) }.forEach { cell ->
                    val bg = when {
                        cell.isToday -> MaterialTheme.colorScheme.primary
                        cell.isDone -> MaterialTheme.colorScheme.primaryContainer
                        else -> MaterialTheme.colorScheme.surfaceContainerLow
                    }
                    val fg = when {
                        cell.isToday -> MaterialTheme.colorScheme.onPrimary
                        cell.isDone -> MaterialTheme.colorScheme.onPrimaryContainer
                        else -> MaterialTheme.colorScheme.onSurfaceVariant
                    }
                    Surface(
                        onClick = onPlanClick,
                        shape = if (cell.isToday) RoundedCornerShape(20.dp) else RoundedCornerShape(14.dp),
                        color = bg,
                        modifier = Modifier
                            .weight(1f)
                            .minimumInteractiveComponentSize()
                            .testTag("today_week_cell_${cell.shortDay.lowercase()}"),
                    ) {
                        Column(
                            modifier = Modifier.padding(vertical = 10.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            Text(
                                text = cell.shortDay,
                                style = MaterialTheme.typography.titleSmall,
                                color = fg,
                            )
                            Text(
                                text = cell.status,
                                style = MaterialTheme.typography.labelSmall,
                                color = fg.copy(alpha = 0.85f),
                            )
                        }
                    }
                }
            }
        }
    }
}

/** Start or Resume with its options, and Preview, across the whole card. */
@Composable
private fun HeroActions(
    inProgress: Boolean, building: Boolean, preview: SessionPreview?,
    onStart: () -> Unit, onStartShorter: (Int) -> Unit, onPreview: () -> Unit, onDiscard: () -> Unit,
) {
    val haptics = rememberPursuitHaptics()
    var menu by remember { mutableStateOf(false) }
    Row(modifier = Modifier.fillMaxWidth().height(54.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(modifier = Modifier.weight(1.5f), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
            Button(
                onClick = { haptics.confirm(); onStart() },
                enabled = !building,
                shape = RoundedCornerShape(topStart = 27.dp, bottomStart = 27.dp, topEnd = 6.dp, bottomEnd = 6.dp),
                contentPadding = PaddingValues(horizontal = 12.dp),
                modifier = Modifier.weight(1f).fillMaxHeight().testTag("today_start_workout_button"),
            ) {
                Icon(Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(22.dp))
                Spacer(modifier = Modifier.width(6.dp))
                Text(if (inProgress) "Resume" else "Start", style = MaterialTheme.typography.titleMedium, maxLines = 1)
            }
            Box {
                Button(
                    onClick = { haptics.tick(); menu = true },
                    // A program the engine didn't build has no shorter version.
                    enabled = !building && (inProgress || preview != null),
                    shape = RoundedCornerShape(topStart = 6.dp, bottomStart = 6.dp, topEnd = 27.dp, bottomEnd = 27.dp),
                    contentPadding = PaddingValues(0.dp),
                    modifier = Modifier.width(52.dp).fillMaxHeight().testTag("today_workout_more_button"),
                ) { Icon(Icons.Filled.KeyboardArrowDown, contentDescription = stringResource(R.string.cd_more)) }
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                    if (inProgress) DropdownMenuItem(text = { Text("Discard workout") }, onClick = { menu = false; onDiscard() })
                    else listOf(45, 30, 20).forEach { m ->
                        val option = preview?.lengths?.find { it.minutes == m }
                        DropdownMenuItem(
                            text = { Text("Start $m min · ${option?.note().orEmpty()}") },
                            enabled = option?.status == "shorter",
                            onClick = { menu = false; onStartShorter(m) },
                        )
                    }
                }
            }
        }
        OutlinedButton(
            onClick = { haptics.tick(); onPreview() },
            enabled = !building,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.5f)),
            colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.onPrimaryContainer),
            contentPadding = PaddingValues(horizontal = 10.dp),
            modifier = Modifier.weight(1f).fillMaxHeight().testTag("today_preview_button"),
        ) { Text("Preview", style = MaterialTheme.typography.titleMedium, maxLines = 1) }
    }
}

@Composable
private fun DiscardWorkoutDialog(logged: Int, onDiscard: () -> Unit, onKeep: () -> Unit) = AlertDialog(
    onDismissRequest = onKeep,
    title = { Text("Discard this workout?") },
    text = { Text("${if (logged == 1) "The set" else "The $logged sets"} you logged won't be saved, and your program stays where it was.") },
    confirmButton = { TextButton(onClick = onDiscard, modifier = Modifier.testTag("discard_confirm")) { Text("Discard", color = MaterialTheme.colorScheme.error) } },
    dismissButton = { TextButton(onClick = onKeep) { Text("Keep") } },
)

/** Today and Plan before there is a program. */
@Composable
internal fun NoProgramCard(onBuildProgram: () -> Unit, onOpenTemplates: () -> Unit) {
    Surface(shape = MaterialTheme.shapes.extraLarge, color = MaterialTheme.colorScheme.primaryContainer, modifier = Modifier.fillMaxWidth().testTag("no_program_card")) {
        Column(modifier = Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("No program yet", style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.onPrimaryContainer)
            Text(
                "Build one for your days, time and equipment, or start from a template.",
                style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onPrimaryContainer,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Button(onClick = onBuildProgram, modifier = Modifier.testTag("no_program_build")) { Text("Build a program") }
                OutlinedButton(onClick = onOpenTemplates, modifier = Modifier.testTag("no_program_templates")) { Text("Templates") }
            }
        }
    }
}

@Composable
private fun QuickWorkoutCard(onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier
            .fillMaxWidth()
            .testTag("today_quick_workout_card"),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = MaterialTheme.colorScheme.primaryContainer,
                modifier = Modifier.size(42.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = Icons.Filled.Bolt,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                    )
                }
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Quick workout",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Text(
                    text = "Pick lifts and go. Your program stays as it is.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Icon(
                imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun BlockEndsBannerCard(
    onClick: () -> Unit,
) {
    val extended = LocalPursuitColors.current
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.large,
        color = extended.amberContainer.copy(alpha = 0.6f),
        border = BorderStroke(
            1.dp,
            extended.amberAccent.copy(alpha = 0.4f),
        ),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("today_block_ends_card"),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Surface(
                shape = CircleShape,
                color = extended.amberContainer,
                modifier = Modifier.size(42.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = Icons.Filled.Schedule,
                        contentDescription = null,
                        tint = extended.onAmberContainer,
                    )
                }
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "This block is finished",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Text(
                    text = "Coach can draft the next one from your workouts. Nothing changes until you approve it.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Icon(
                imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

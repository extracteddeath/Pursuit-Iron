// Pursuit Iron — ui/screens/TodayScreen.kt
//
// Today tab: next workout, readiness check-in, workout outline, rest-day preview
// and coach entry.

package io.github.extracteddeath.pursuitiron.ui.screens

import io.github.extracteddeath.pursuitiron.model.WorkoutHistory

import io.github.extracteddeath.pursuitiron.model.HistoryStats

import androidx.compose.animation.AnimatedContentScope
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionScope
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.material.icons.filled.CheckCircle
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
import androidx.compose.material3.SplitButtonDefaults
import androidx.compose.material3.SplitButtonLayout
import androidx.compose.material3.Surface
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
import io.github.extracteddeath.pursuitiron.model.formatRirRange
import io.github.extracteddeath.pursuitiron.ui.components.AnimatedStatText
import io.github.extracteddeath.pursuitiron.ui.components.CircularScoreRing
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveBadgeShape
import io.github.extracteddeath.pursuitiron.ui.components.MorphingShapeBadge
import io.github.extracteddeath.pursuitiron.ui.components.WavyExpressiveProgressBar
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitMotion
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState

@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
fun TodayScreen(
    uiState: PursuitUiState,
    onStartWorkout: () -> Unit,
    onOpenSearch: () -> Unit,
    onOpenCoach: () -> Unit,
    onOpenCoachReview: () -> Unit,
    onSelectMood: (ReadinessMood) -> Unit,
    onToggleOutline: () -> Unit,
    onToggleRestDayPreview: () -> Unit,
    onNavigateToPlan: () -> Unit,
    onInspectExercise: (String) -> Unit,
    modifier: Modifier = Modifier,
    sharedTransitionScope: SharedTransitionScope? = null,
    animatedContentScope: AnimatedContentScope? = null,
) {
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
                    isRestDay = uiState.isRestDayPreview,
                    block4Ready = !uiState.block4Approved,
                    readinessScore = uiState.coachTelemetry.readinessScore,
                    collapseFraction = headerCollapse,
                    onOpenSearch = onOpenSearch,
                    onOpenCoach = onOpenCoach,
                )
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
                            if (uiState.isRestDayPreview) {
                                RestDayHeroCard(
                                    programName = uiState.activeProgram.name,
                                    weekLabel = "Week ${uiState.selectedWeek} of ${uiState.activeProgram.durationWeeks}",
                                    nextSessionTitle = uiState.planDays.firstOrNull { !it.isDone && !it.title.contains("Rest", ignoreCase = true) }?.title ?: "Next session",
                                    onSeeTomorrow = onNavigateToPlan,
                                    onTrainAnyway = onStartWorkout,
                                )
                            } else {
                                ActiveWorkoutHeroCard(
                                    uiState = uiState,
                                    onStartWorkout = onStartWorkout,
                                    onToggleRestDay = onToggleRestDayPreview,
                                    sharedTransitionScope = sharedTransitionScope,
                                    animatedContentScope = animatedContentScope,
                                )
                            }
                            FeelingReadinessCard(
                                selectedMood = uiState.selectedMood,
                                readinessScore = uiState.coachTelemetry.readinessScore,
                                onSelectMood = onSelectMood,
                            )
                            BlockEndsBannerCard(
                                blockApproved = uiState.block4Approved,
                                onClick = onOpenCoachReview,
                            )
                        }
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(16.dp),
                        ) {
                            SessionOutlineCard(
                                uiState = uiState,
                                onToggleExpand = onToggleOutline,
                                onInspectExercise = onInspectExercise,
                            )
                            ThisWeekStripCard(
                                uiState = uiState,
                                onPlanClick = onNavigateToPlan,
                            )
                            QuickWorkoutCard(onClick = onStartWorkout)
                        }
                    }
                }
            } else {
                item {
                    if (uiState.isRestDayPreview) {
                        RestDayHeroCard(
                            programName = uiState.activeProgram.name,
                            weekLabel = "Week ${uiState.selectedWeek} of ${uiState.activeProgram.durationWeeks}",
                            nextSessionTitle = uiState.planDays.firstOrNull { !it.isDone && !it.title.contains("Rest", ignoreCase = true) }?.title ?: "Next session",
                            onSeeTomorrow = onNavigateToPlan,
                            onTrainAnyway = onStartWorkout,
                        )
                    } else {
                        ActiveWorkoutHeroCard(
                            uiState = uiState,
                            onStartWorkout = onStartWorkout,
                            onToggleRestDay = onToggleRestDayPreview,
                            sharedTransitionScope = sharedTransitionScope,
                            animatedContentScope = animatedContentScope,
                        )
                    }
                }

                item {
                    if (uiState.isRestDayPreview) {
                        RecoveryMetricsRow(stats = WorkoutHistory.stats(uiState.workoutHistory), onSwitchBack = onToggleRestDayPreview)
                    } else {
                        FeelingReadinessCard(
                            selectedMood = uiState.selectedMood,
                            readinessScore = uiState.coachTelemetry.readinessScore,
                            onSelectMood = onSelectMood,
                        )
                    }
                }

                if (!uiState.isRestDayPreview) {
                    item {
                        SessionOutlineCard(
                            uiState = uiState,
                            onToggleExpand = onToggleOutline,
                            onInspectExercise = onInspectExercise,
                        )
                    }
                }

                item {
                    ThisWeekStripCard(
                        uiState = uiState,
                        onPlanClick = onNavigateToPlan,
                    )
                }

                item {
                    QuickWorkoutCard(onClick = onStartWorkout)
                }

                item {
                    BlockEndsBannerCard(
                        blockApproved = uiState.block4Approved,
                        onClick = onOpenCoachReview,
                    )
                }
            }
        }
    }
}

@Composable
private fun TodayTopHeader(
    isRestDay: Boolean,
    block4Ready: Boolean,
    readinessScore: Int,
    collapseFraction: Float,
    onOpenSearch: () -> Unit,
    onOpenCoach: () -> Unit,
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
                text = if (isRestDay) "Sunday, Dec 13" else "Saturday, Dec 12",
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
                        text = if (block4Ready) "Coach · $readinessScore" else "Active · $readinessScore",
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
    onToggleRestDay: () -> Unit,
    sharedTransitionScope: SharedTransitionScope? = null,
    animatedContentScope: AnimatedContentScope? = null,
) {
    val extended = LocalPursuitColors.current
    val motion = LocalPursuitMotion.current
    val haptics = rememberPursuitHaptics()
    var menuExpanded by remember { mutableStateOf(false) }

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
                        text = "${uiState.activeProgram.name.uppercase()} · W${uiState.selectedWeek}/${uiState.activeProgram.constraints.blockWeeks}$volTag",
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
                            text = "${uiState.workoutExercises.size} exercises · $total working sets · ~58 min",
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

                // Progression highlight: the first open suggestion in today's
                // workout. Hidden when there is none rather than showing a sample.
                val highlight = uiState.workoutExercises.firstNotNullOfOrNull { ex ->
                    ex.sets.firstNotNullOfOrNull { it.suggestion?.takeIf { s -> !s.resolved } }
                        ?.let { "${ex.name}: ${it.deltaLabel} to ${it.targetWeightLbs} lb. ${it.reason}" }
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

                // Expressive SplitButtonLayout: primary Start/Resume + attached options chevron
                Box(
                    modifier = Modifier.fillMaxWidth(),
                    contentAlignment = Alignment.CenterStart,
                ) {
                    SplitButtonLayout(
                        leadingButton = {
                            SplitButtonDefaults.LeadingButton(
                                onClick = {
                                    haptics.confirm()
                                    onStartWorkout()
                                },
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = MaterialTheme.colorScheme.primary,
                                    contentColor = MaterialTheme.colorScheme.onPrimary,
                                ),
                                contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 28.dp, vertical = 0.dp),
                                modifier = Modifier
                                    .height(50.dp)
                                    .testTag("today_start_workout_button"),
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.PlayArrow,
                                    contentDescription = null,
                                    modifier = Modifier.size(SplitButtonDefaults.LeadingIconSize),
                                )
                                Spacer(modifier = Modifier.width(ButtonDefaults.IconSpacing))
                                Text(
                                    text = if (uiState.loggedSetsCount > 1) "Resume workout" else "Start workout",
                                    style = MaterialTheme.typography.labelLarge,
                                )
                            }
                        },
                        trailingButton = {
                            val chevronRotation by animateFloatAsState(
                                targetValue = if (menuExpanded) 180f else 0f,
                                animationSpec = motion.fastSpatial(),
                                label = "splitChevronRotation",
                            )
                            SplitButtonDefaults.TrailingButton(
                                checked = menuExpanded,
                                onCheckedChange = {
                                    haptics.tick()
                                    menuExpanded = it
                                },
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = MaterialTheme.colorScheme.primary,
                                    contentColor = MaterialTheme.colorScheme.onPrimary,
                                ),
                                modifier = Modifier
                                    .height(50.dp)
                                    .testTag("today_workout_more_button"),
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.KeyboardArrowDown,
                                    contentDescription = stringResource(R.string.cd_more),
                                    modifier = Modifier
                                        .size(SplitButtonDefaults.TrailingIconSize)
                                        .graphicsLayer { rotationZ = chevronRotation },
                                )
                            }
                        },
                    )

                    DropdownMenu(
                        expanded = menuExpanded,
                        onDismissRequest = { menuExpanded = false },
                    ) {
                        DropdownMenuItem(
                            text = { Text("Preview rest day state") },
                            onClick = {
                                menuExpanded = false
                                onToggleRestDay()
                            },
                        )
                        DropdownMenuItem(
                            text = { Text("Shorten session (40 min)") },
                            onClick = {
                                menuExpanded = false
                                onStartWorkout()
                            },
                        )
                    }
                }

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
    onSeeTomorrow: () -> Unit,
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
                    onClick = onSeeTomorrow,
                    shape = RoundedCornerShape(50),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("rest_see_tomorrow_button"),
                ) {
                    Text("See tomorrow", style = MaterialTheme.typography.labelLarge)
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
private fun RecoveryMetricsRow(stats: HistoryStats, onSwitchBack: () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Recovery", style = MaterialTheme.typography.titleMedium)
            Surface(
                onClick = onSwitchBack,
                shape = RoundedCornerShape(50),
                color = MaterialTheme.colorScheme.primaryContainer,
                modifier = Modifier.minimumInteractiveComponentSize(),
            ) {
                Text(
                    text = "Back to training day",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                )
            }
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
private fun FeelingReadinessCard(
    selectedMood: ReadinessMood,
    readinessScore: Int,
    onSelectMood: (ReadinessMood) -> Unit,
) {
    val extended = LocalPursuitColors.current
    val haptics = rememberPursuitHaptics()
    val coachingNote = when (selectedMood) {
        ReadinessMood.Fresh -> "Full targets stay locked. Push top set if RIR drifts easy."
        ReadinessMood.Normal -> "Standard double progression active across today's lifts."
        ReadinessMood.BeatUp -> "Auto Coach suggests +1 RIR buffer on secondary work today."
    }
    val noteColor = when (selectedMood) {
        ReadinessMood.Fresh -> extended.successAccent
        ReadinessMood.Normal -> MaterialTheme.colorScheme.onSurfaceVariant
        ReadinessMood.BeatUp -> extended.amberAccent
    }
    val ringColor = when (selectedMood) {
        ReadinessMood.Fresh -> extended.successAccent
        ReadinessMood.Normal -> MaterialTheme.colorScheme.primary
        ReadinessMood.BeatUp -> extended.amberAccent
    }
    val scoreAdjusted = (readinessScore + when (selectedMood) {
        ReadinessMood.Fresh -> 4
        ReadinessMood.Normal -> 0
        ReadinessMood.BeatUp -> -11
    }).coerceIn(45, 99)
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
                    CircularScoreRing(
                        fraction = scoreAdjusted / 100f,
                        centerText = "$scoreAdjusted",
                        size = 54.dp,
                        ringColor = ringColor,
                        trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
                    )
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = "How do you feel?",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        Text(
                            text = "Your answer adjusts today's targets",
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
                    val selected = selectedMood == mood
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

@Composable
private fun SessionOutlineCard(
    uiState: PursuitUiState,
    onToggleExpand: () -> Unit,
    onInspectExercise: (String) -> Unit,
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
                    Text(
                        text = "Session outline · ${uiState.workoutExercises.size}",
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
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
                                    .padding(horizontal = 18.dp, vertical = 10.dp),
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
                                        text = ex.progressionMethod,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                Column(horizontalAlignment = Alignment.End) {
                                    val rirRange = if (ex.sets.isNotEmpty()) {
                                        formatRirRange(
                                            ex.sets.minOf { it.targetRirLow },
                                            ex.sets.maxOf { it.targetRirHigh },
                                        )
                                    } else null
                                    val summaryText = if (rirRange != null && !ex.setSummary.contains("RIR")) {
                                        "${ex.setSummary} @ $rirRange"
                                    } else ex.setSummary
                                    Text(
                                        text = summaryText,
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.onSurface,
                                    )
                                    if (exLogged > 0) {
                                        Text(
                                            text = if (isComplete) "Done" else "$exLogged/$exTotal logged",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = if (isComplete) extended.successAccent else MaterialTheme.colorScheme.primary,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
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
                    text = if (isFlexible) "Rotation progress" else "This week",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                )
                if (isFlexible) {
                    val doneCount = uiState.planDays.count { it.isDone }
                    val nextTitle = uiState.planDays.firstOrNull { it.isToday }?.title
                        ?: uiState.planDays.firstOrNull { !it.isDone }?.title
                        ?: "Rotation complete"
                    Text(
                        text = "$doneCount / ${uiState.planDays.size} complete · Next: $nextTitle",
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
                    text = if (isFlexible) "Queue" else "Plan",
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
                            Text(
                                text = "D${idx + 1}",
                                style = MaterialTheme.typography.titleSmall,
                                color = fg,
                            )
                            Text(
                                text = when {
                                    day.isToday -> "Next"
                                    day.isDone -> "Done"
                                    else -> "—"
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
                uiState.weekStrip.forEach { cell ->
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
                    text = "Pick lifts or a routine and go. Your plan stays put.",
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
    blockApproved: Boolean,
    onClick: () -> Unit,
) {
    val extended = LocalPursuitColors.current
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.large,
        color = if (blockApproved) MaterialTheme.colorScheme.surfaceContainerLow else extended.amberContainer.copy(alpha = 0.6f),
        border = BorderStroke(
            1.dp,
            if (blockApproved) MaterialTheme.colorScheme.outlineVariant else extended.amberAccent.copy(alpha = 0.4f),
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
                color = if (blockApproved) MaterialTheme.colorScheme.primary.copy(alpha = 0.14f) else extended.amberContainer,
                modifier = Modifier.size(42.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = if (blockApproved) Icons.Filled.CheckCircle else Icons.Filled.Schedule,
                        contentDescription = null,
                        tint = if (blockApproved) MaterialTheme.colorScheme.primary else extended.onAmberContainer,
                    )
                }
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = if (blockApproved) "Block 4 approved · Starts Mon" else "Block ends after today",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Text(
                    text = if (blockApproved) {
                        "Deload week 6 followed by 4-week Strength phase is queued."
                    } else {
                        "Auto Coach reviews weeks 1–5 and drafts the next block. Nothing changes until you approve."
                    },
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

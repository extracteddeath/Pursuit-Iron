// Pursuit Iron — ui/screens/ProgramDetailsSheet.kt
//
// Program details sheet: volume by muscle, block wave and day breakdown for a
// saved program.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Insights
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.BlockMuscleMatrixRow
import io.github.extracteddeath.pursuitiron.model.BlockWeekWavePoint
import io.github.extracteddeath.pursuitiron.model.MuscleWeeklyVolume
import io.github.extracteddeath.pursuitiron.model.ProgramDayDraft
import io.github.extracteddeath.pursuitiron.model.ProgramVolumeEngine
import io.github.extracteddeath.pursuitiron.model.SubHeadVolume
import io.github.extracteddeath.pursuitiron.model.TrainingProgram
import io.github.extracteddeath.pursuitiron.model.VolumeZone
import io.github.extracteddeath.pursuitiron.model.formatCredits
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitMotion
import io.github.extracteddeath.pursuitiron.ui.theme.MonoStatSmall
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun ProgramDetailsSheet(
    program: TrainingProgram,
    dayDrafts: List<ProgramDayDraft>,
    onDismiss: () -> Unit,
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val extended = LocalPursuitColors.current
    val motion = LocalPursuitMotion.current
    val haptics = rememberPursuitHaptics()

    val snapshot = remember(program, dayDrafts) {
        ProgramVolumeEngine.analyzeProgram(program, dayDrafts)
    }

    var selectedWaveWeek by remember(snapshot.wavePoints) {
        mutableIntStateOf(program.currentWeek.coerceIn(1, snapshot.blockWeeks))
    }
    var howBuiltExpanded by remember { mutableStateOf(false) }
    var weeklyVolExpanded by remember { mutableStateOf(true) }
    var showSubHeads by remember { mutableStateOf(true) }
    var matrixExpanded by remember { mutableStateOf(true) }
    var progressionExpanded by remember { mutableStateOf(false) }
    var progressionPageStart by remember { mutableIntStateOf(0) }

    val maxPageStart = (snapshot.blockWeeks - 2).coerceAtLeast(0)
    val safePageStart = progressionPageStart.coerceIn(0, maxPageStart)
    val visibleWeekIndices = (safePageStart until (safePageStart + 2).coerceAtMost(snapshot.blockWeeks)).toList()

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        scrimColor = MaterialTheme.colorScheme.scrim.copy(alpha = 0.55f),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.92f),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp)
                    .padding(bottom = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f),
                ) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.primaryContainer,
                    ) {
                        Box(modifier = Modifier.size(40.dp), contentAlignment = Alignment.Center) {
                            Icon(
                                Icons.Filled.Insights,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                    }
                    Column {
                        Text(
                            text = "Program details",
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.Bold,
                        )
                        Text(
                            text = "${program.name} · ${snapshot.blockWeeks}-week block · ${snapshot.totalWeeklySets} sets/wk",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                IconButton(
                    onClick = onDismiss,
                    modifier = Modifier.testTag("program_details_close"),
                ) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                }
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))

            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 14.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                // 1. Volume Load Wave
                item {
                    VolumeLoadWaveCard(
                        wavePoints = snapshot.wavePoints,
                        selectedWeek = selectedWaveWeek,
                        onSelectWeek = {
                            haptics.tick()
                            selectedWaveWeek = it
                        },
                    )
                }

                // 2. How this was built
                item {
                    ExpandableAnalyticsCard(
                        title = "How this was built",
                        subtitle = "${snapshot.howBuiltChips.size} constraints & choices",
                        expanded = howBuiltExpanded,
                        onToggle = {
                            haptics.tick()
                            howBuiltExpanded = !howBuiltExpanded
                        },
                        testTag = "details_how_built_card",
                    ) {
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            snapshot.howBuiltChips.forEach { (k, v) ->
                                Surface(
                                    shape = RoundedCornerShape(10.dp),
                                    color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f)),
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Text(
                                            text = k,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                        Text(
                                            text = v,
                                            style = MaterialTheme.typography.labelMedium,
                                            fontWeight = FontWeight.SemiBold,
                                            color = MaterialTheme.colorScheme.onSurface,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                // 3. Weekly volume vs. MEV–MRV (with sub-heads toggle + "From your training")
                item {
                    ExpandableAnalyticsCard(
                        title = "Weekly volume vs. MEV–MRV",
                        subtitle = "Fractional credit · primary 1.0, secondary 0.5",
                        expanded = weeklyVolExpanded,
                        onToggle = {
                            haptics.tick()
                            weeklyVolExpanded = !weeklyVolExpanded
                        },
                        testTag = "details_weekly_volume_card",
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                FilterChip(
                                    selected = showSubHeads,
                                    onClick = {
                                        haptics.tick()
                                        showSubHeads = !showSubHeads
                                    },
                                    label = { Text("Show sub-heads & detail") },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = MaterialTheme.colorScheme.primaryContainer,
                                        selectedLabelColor = MaterialTheme.colorScheme.onPrimaryContainer,
                                    ),
                                    modifier = Modifier.testTag("details_subheads_toggle"),
                                )
                            }

                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                snapshot.muscleVolumes.forEach { row ->
                                    MevMrvBandRow(
                                        row = row,
                                        showSubHeads = showSubHeads,
                                    )
                                }
                            }

                            // Legend
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(14.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                LegendDot(extended.amberAccent, "Below MEV")
                                LegendDot(extended.successAccent, "Productive")
                                LegendDot(extended.dangerAccent, "Over MRV")
                            }

                            // "From your training" callouts
                            if (snapshot.trainingInsights.isNotEmpty()) {
                                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))
                                Text(
                                    text = "FROM YOUR TRAINING",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.primary,
                                    fontWeight = FontWeight.Bold,
                                )
                                snapshot.trainingInsights.forEach { note ->
                                    val (bg, fg) = when (note.badge) {
                                        "MRV" -> extended.dangerContainer to extended.onDangerContainer
                                        "MEV", "HEAD" -> extended.amberContainer to extended.onAmberContainer
                                        else -> extended.successContainer to extended.onSuccessContainer
                                    }
                                    Surface(
                                        shape = RoundedCornerShape(14.dp),
                                        color = bg,
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(12.dp),
                                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                                            verticalAlignment = Alignment.Top,
                                        ) {
                                            ExpressiveChipBadge(
                                                text = note.badge,
                                                containerColor = fg.copy(alpha = 0.14f),
                                                contentColor = fg,
                                            )
                                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                                Text(
                                                    text = note.headline,
                                                    style = MaterialTheme.typography.titleSmall,
                                                    color = fg,
                                                )
                                                Text(
                                                    text = note.detail,
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = fg.copy(alpha = 0.9f),
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // 4. Volume across the block matrix
                item {
                    ExpandableAnalyticsCard(
                        title = "Volume across the block",
                        subtitle = "Sets per muscle · W1–W${snapshot.blockWeeks}",
                        expanded = matrixExpanded,
                        onToggle = {
                            haptics.tick()
                            matrixExpanded = !matrixExpanded
                        },
                        testTag = "details_block_matrix_card",
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    text = "Muscle",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.width(86.dp),
                                )
                                (1..snapshot.blockWeeks).forEach { wk ->
                                    val isDeload = snapshot.hasDeload && wk == snapshot.blockWeeks
                                    Text(
                                        text = if (isDeload) "DL" else "W$wk",
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = if (wk == selectedWaveWeek) FontWeight.Bold else FontWeight.Medium,
                                        color = if (isDeload) extended.amberAccent else MaterialTheme.colorScheme.onSurfaceVariant,
                                        textAlign = TextAlign.Center,
                                        modifier = Modifier.weight(1f),
                                    )
                                }
                            }
                            snapshot.blockMatrix.forEach { row ->
                                BlockMatrixGridRow(
                                    row = row,
                                    hasDeload = snapshot.hasDeload,
                                    selectedWeek = selectedWaveWeek,
                                )
                            }
                        }
                    }
                }

                // 5. Lift progression 2-week pager
                item {
                    ExpandableAnalyticsCard(
                        title = "Lift progression",
                        subtitle = "${snapshot.liftProgressions.size} lifts · 2-week view",
                        expanded = progressionExpanded,
                        onToggle = {
                            haptics.tick()
                            progressionExpanded = !progressionExpanded
                        },
                        testTag = "details_lift_progression_card",
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    text = "Weeks ${visibleWeekIndices.firstOrNull()?.plus(1) ?: 1}–${visibleWeekIndices.lastOrNull()?.plus(1) ?: 1} of ${snapshot.blockWeeks}",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    color = MaterialTheme.colorScheme.onSurface,
                                )
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    IconButton(
                                        onClick = {
                                            haptics.tick()
                                            progressionPageStart = (safePageStart - 2).coerceAtLeast(0)
                                        },
                                        enabled = safePageStart > 0,
                                        modifier = Modifier.testTag("details_progression_prev"),
                                    ) {
                                        Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, contentDescription = "Previous weeks")
                                    }
                                    IconButton(
                                        onClick = {
                                            haptics.tick()
                                            progressionPageStart = (safePageStart + 2).coerceAtMost(maxPageStart)
                                        },
                                        enabled = safePageStart < maxPageStart,
                                        modifier = Modifier.testTag("details_progression_next"),
                                    ) {
                                        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = "Next weeks")
                                    }
                                }
                            }

                            snapshot.liftProgressions.forEach { lift ->
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(
                                        modifier = Modifier.padding(12.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Text(
                                                text = lift.name,
                                                style = MaterialTheme.typography.titleSmall,
                                                modifier = Modifier.weight(1f),
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                            )
                                            Text(
                                                text = lift.dayName,
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        ) {
                                            visibleWeekIndices.forEach { wkIdx ->
                                                val isDeload = snapshot.hasDeload && wkIdx == snapshot.blockWeeks - 1
                                                Surface(
                                                    shape = RoundedCornerShape(8.dp),
                                                    color = if (isDeload) extended.amberContainer else MaterialTheme.colorScheme.surface,
                                                    modifier = Modifier.weight(1f),
                                                ) {
                                                    Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)) {
                                                        Text(
                                                            text = if (isDeload) "W${wkIdx + 1} Deload" else "W${wkIdx + 1}",
                                                            style = MaterialTheme.typography.labelSmall,
                                                            color = if (isDeload) extended.onAmberContainer else MaterialTheme.colorScheme.onSurfaceVariant,
                                                        )
                                                        Text(
                                                            text = lift.weekPrescriptions.getOrElse(wkIdx) { "—" },
                                                            style = MonoStatSmall,
                                                            fontWeight = FontWeight.Bold,
                                                            color = if (isDeload) extended.onAmberContainer else MaterialTheme.colorScheme.onSurface,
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
            }
        }
    }
}

@Composable
internal fun VolumeLoadWaveCard(
    wavePoints: List<BlockWeekWavePoint>,
    selectedWeek: Int,
    onSelectWeek: (Int) -> Unit,
) {
    val extended = LocalPursuitColors.current
    val maxSets = (wavePoints.maxOfOrNull { it.totalSets } ?: 1).coerceAtLeast(1)
    val minSets = wavePoints.minOfOrNull { it.totalSets } ?: 0
    val selected = wavePoints.find { it.week == selectedWeek } ?: wavePoints.firstOrNull()

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth().testTag("details_volume_wave_card"),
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
                Column {
                    Text(
                        text = "Volume load wave",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        text = "$minSets–$maxSets total weekly sets across block",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                selected?.let { pt ->
                    ExpressiveChipBadge(
                        text = if (pt.isDeload) "W${pt.week} · ${pt.totalSets} (Deload)" else "W${pt.week} · ${pt.totalSets} sets",
                        containerColor = if (pt.isDeload) extended.amberContainer else MaterialTheme.colorScheme.primaryContainer,
                        contentColor = if (pt.isDeload) extended.onAmberContainer else MaterialTheme.colorScheme.onPrimaryContainer,
                    )
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(112.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.Bottom,
            ) {
                wavePoints.forEach { pt ->
                    val isSelected = pt.week == selectedWeek
                    val frac = (pt.totalSets.toFloat() / maxSets.toFloat()).coerceIn(0.12f, 1f)
                    val barColor = when {
                        pt.isDeload -> if (isSelected) extended.amberAccent else extended.amberAccent.copy(alpha = 0.55f)
                        isSelected -> MaterialTheme.colorScheme.primary
                        else -> MaterialTheme.colorScheme.primary.copy(alpha = 0.42f)
                    }
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(10.dp))
                            .clickable { onSelectWeek(pt.week) }
                            .padding(vertical = 2.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Bottom,
                    ) {
                        Text(
                            text = "${pt.totalSets}",
                            style = MonoStatSmall,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                            color = if (isSelected) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Spacer(Modifier.height(4.dp))
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(0.76f)
                                .height((64f * frac).dp)
                                .clip(RoundedCornerShape(topStart = 8.dp, topEnd = 8.dp, bottomStart = 3.dp, bottomEnd = 3.dp))
                                .background(barColor),
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = if (pt.isDeload) "DL" else "W${pt.week}",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                            color = if (pt.isDeload) extended.amberAccent else MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun MevMrvBandRow(
    row: MuscleWeeklyVolume,
    showSubHeads: Boolean,
) {
    val extended = LocalPursuitColors.current
    val motion = LocalPursuitMotion.current
    val (accent, container, onContainer) = when (row.zone) {
        VolumeZone.BelowMev -> Triple(extended.amberAccent, extended.amberContainer, extended.onAmberContainer)
        VolumeZone.Productive -> Triple(extended.successAccent, extended.successContainer, extended.onSuccessContainer)
        VolumeZone.High -> Triple(MaterialTheme.colorScheme.primary, MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer)
        VolumeZone.OverMrv -> Triple(extended.dangerAccent, extended.dangerContainer, extended.onDangerContainer)
    }

    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = row.muscle,
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.width(88.dp),
            )
            Box(
                modifier = Modifier
                    .weight(1f)
                    .height(16.dp)
                    .padding(horizontal = 6.dp),
            ) {
                val trackColor = MaterialTheme.colorScheme.surfaceContainerHighest
                val bandColor = extended.successAccent.copy(alpha = 0.28f)
                val maxScale = (maxOf(row.mrv + 4, row.sets.toInt() + 2)).toFloat().coerceAtLeast(16f)
                Canvas(modifier = Modifier.fillMaxWidth().height(16.dp)) {
                    val h = 10.dp.toPx()
                    val y = (size.height - h) / 2f
                    // Track
                    drawRoundRect(
                        color = trackColor,
                        topLeft = Offset(0f, y),
                        size = Size(size.width, h),
                        cornerRadius = CornerRadius(h / 2f, h / 2f),
                    )
                    // MEV -> MRV shaded productive zone
                    val mevX = (row.mev / maxScale).coerceIn(0f, 1f) * size.width
                    val mrvX = (row.mrv / maxScale).coerceIn(0f, 1f) * size.width
                    drawRoundRect(
                        color = bandColor,
                        topLeft = Offset(mevX, y),
                        size = Size((mrvX - mevX).coerceAtLeast(4f), h),
                        cornerRadius = CornerRadius(4f, 4f),
                    )
                    // Actual volume fill bar
                    val fillW = (row.sets / maxScale).coerceIn(0f, 1f) * size.width
                    if (fillW > 0f) {
                        drawRoundRect(
                            color = accent,
                            topLeft = Offset(0f, y + 2.dp.toPx()),
                            size = Size(fillW, (h - 4.dp.toPx()).coerceAtLeast(2f)),
                            cornerRadius = CornerRadius(h / 2f, h / 2f),
                        )
                    }
                    // Marker dot
                    drawCircle(
                        color = accent,
                        radius = 5.5.dp.toPx(),
                        center = Offset(fillW.coerceIn(5.5.dp.toPx(), size.width - 5.5.dp.toPx()), size.height / 2f),
                    )
                }
            }
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(
                    text = formatCredits(row.sets),
                    style = MonoStatSmall,
                    fontWeight = FontWeight.Bold,
                    color = onContainer,
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(container)
                        .padding(horizontal = 6.dp, vertical = 2.dp),
                )
                Text(
                    text = "/${row.mev}–${row.mrv}",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.width(42.dp),
                    textAlign = TextAlign.End,
                )
            }
        }

        AnimatedVisibility(
            visible = showSubHeads && row.subHeads.isNotEmpty(),
            enter = expandVertically(motion.fastSpatial()) + fadeIn(motion.effects()),
            exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects()),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 16.dp, top = 2.dp, bottom = 4.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                row.subHeads.forEach { sub ->
                    SubHeadMiniRow(sub)
                }
            }
        }
    }
}

@Composable
private fun SubHeadMiniRow(sub: SubHeadVolume) {
    val extended = LocalPursuitColors.current
    val fg = when (sub.zone) {
        VolumeZone.BelowMev -> extended.amberAccent
        VolumeZone.Productive -> extended.successAccent
        VolumeZone.High -> MaterialTheme.colorScheme.primary
        VolumeZone.OverMrv -> extended.dangerAccent
    }
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(5.dp)
                    .clip(CircleShape)
                    .background(fg),
            )
            Text(
                text = sub.name,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Box(
                modifier = Modifier
                    .width(72.dp)
                    .height(6.dp)
                    .clip(RoundedCornerShape(50))
                    .background(MaterialTheme.colorScheme.surfaceContainerHighest),
            ) {
                val frac = (sub.sets / sub.mrv.toFloat().coerceAtLeast(1f)).coerceIn(0f, 1f)
                Box(
                    modifier = Modifier
                        .fillMaxWidth(frac)
                        .height(6.dp)
                        .clip(RoundedCornerShape(50))
                        .background(fg),
                )
            }
            Text(
                text = "${formatCredits(sub.sets)} / ${sub.mev}–${sub.mrv}",
                style = MonoStatSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.width(64.dp),
                textAlign = TextAlign.End,
            )
        }
    }
}

@Composable
internal fun BlockMatrixGridRow(
    row: BlockMuscleMatrixRow,
    hasDeload: Boolean,
    selectedWeek: Int,
) {
    val extended = LocalPursuitColors.current
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = row.muscle,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.width(86.dp),
        )
        Row(
            modifier = Modifier.weight(1f),
            horizontalArrangement = Arrangement.spacedBy(3.dp),
        ) {
            row.weekSets.forEachIndexed { idx, value ->
                val isDeload = hasDeload && idx == row.weekSets.lastIndex
                val isSelected = (idx + 1) == selectedWeek
                val (bg, fg) = when {
                    isDeload -> MaterialTheme.colorScheme.surfaceContainerHigh to MaterialTheme.colorScheme.onSurfaceVariant
                    row.belowMinimum != null -> if (row.belowMinimum[idx]) extended.amberContainer to extended.onAmberContainer else extended.successContainer to extended.onSuccessContainer
                    value < row.mev -> extended.amberContainer to extended.onAmberContainer
                    value > row.mrv -> extended.dangerContainer to extended.onDangerContainer
                    else -> extended.successContainer to extended.onSuccessContainer
                }
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(6.dp))
                        .background(bg)
                        .then(
                            if (isSelected) Modifier.padding(1.dp) else Modifier,
                        )
                        .padding(vertical = 5.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = formatCredits(value),
                        style = MonoStatSmall,
                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                        color = fg,
                    )
                }
            }
        }
    }
}

@Composable
internal fun ExpandableAnalyticsCard(
    title: String,
    subtitle: String,
    expanded: Boolean,
    onToggle: () -> Unit,
    testTag: String,
    content: @Composable () -> Unit,
) {
    val motion = LocalPursuitMotion.current
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth().testTag(testTag),
    ) {
        Column {
            Surface(
                onClick = onToggle,
                color = Color.Transparent,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = title,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                        )
                        Text(
                            text = subtitle,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Icon(
                        imageVector = if (expanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                        contentDescription = if (expanded) "Collapse $title" else "Expand $title",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            AnimatedVisibility(
                visible = expanded,
                enter = expandVertically(motion.defaultSpatial()) + fadeIn(motion.effects()),
                exit = shrinkVertically(motion.fastSpatial()) + fadeOut(motion.effects()),
            ) {
                Box(modifier = Modifier.padding(start = 16.dp, end = 16.dp, bottom = 16.dp)) {
                    content()
                }
            }
        }
    }
}

@Composable
private fun LegendDot(color: Color, label: String) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Box(
            modifier = Modifier
                .size(8.dp)
                .clip(CircleShape)
                .background(color),
        )
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

// Pursuit Iron — ui/screens/ProgramTemplatesAndSwitcher.kt
//
// Template gallery and program switcher. The starter templates are samples
// carried over from the old app; their numbers are not significant.

package io.github.extracteddeath.pursuitiron.ui.screens

import io.github.extracteddeath.pursuitiron.ui.theme.GlassSheet
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitViewModel.PlanReview
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitViewModel.ReviewedChange
import androidx.compose.foundation.verticalScroll

import androidx.compose.foundation.rememberScrollState

import androidx.compose.foundation.layout.heightIn

import io.github.extracteddeath.pursuitiron.model.TrainingProgram

import io.github.extracteddeath.pursuitiron.model.ProgramOperations

import androidx.compose.runtime.remember

import androidx.compose.runtime.mutableStateOf

import androidx.compose.runtime.setValue

import androidx.compose.runtime.getValue

import androidx.compose.material.icons.filled.ContentCopy

import androidx.compose.material.icons.filled.RestartAlt

import androidx.compose.material.icons.filled.Refresh

import androidx.compose.material3.FilledTonalButton

import androidx.compose.material3.TextButton

import androidx.compose.material3.AlertDialog

import io.github.extracteddeath.pursuitiron.ui.components.ProgramCoverArt

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.GridView
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.ProgramCatalog
import io.github.extracteddeath.pursuitiron.model.ProgramMode
import io.github.extracteddeath.pursuitiron.model.ProgramSplit
import io.github.extracteddeath.pursuitiron.model.ProgramTemplate
import io.github.extracteddeath.pursuitiron.model.TrainingGoal
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveBadgeShape
import io.github.extracteddeath.pursuitiron.ui.components.ExpressiveChipBadge
import io.github.extracteddeath.pursuitiron.ui.components.MorphingShapeBadge
import io.github.extracteddeath.pursuitiron.ui.theme.LocalPursuitColors
import io.github.extracteddeath.pursuitiron.ui.theme.groupedCardShape
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProgramTemplatesScreen(
    cycleAction: suspend (kotlinx.serialization.json.JsonObject) -> iron.shared.CycleView,
    uiState: PursuitUiState,
    onBack: () -> Unit,
    onSelectFilter: (TrainingGoal?) -> Unit,
    onActivateTemplate: (String) -> Unit,
    onCustomizeTemplate: (String) -> Unit,
    onBuildSplit: (ProgramSplit) -> Unit,
    onCreateFromScratch: () -> Unit,
    modifier: Modifier = Modifier,
) {
    var cycleOpen by rememberSaveable { mutableStateOf(false) }
    if (cycleOpen) {
        androidx.activity.compose.BackHandler { cycleOpen = false }
        SekuFitScreen(cycleAction, initialPeak = true) { cycleOpen = false }
        return
    }
    val templates = ProgramCatalog.templates.filter {
        uiState.templateFilterGoal == null || it.goal == uiState.templateFilterGoal
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(
                        onClick = onBack,
                        modifier = Modifier.testTag("templates_back_button"),
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = stringResource(R.string.cd_back),
                        )
                    }
                    Column {
                        Text("Program templates", style = MaterialTheme.typography.headlineMedium)
                        Text(
                            text = "Start one now, or open any split in the builder",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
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
                    .widthIn(max = 760.dp),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                item {
                    FilledTonalButton(onClick = { cycleOpen = true }, modifier = Modifier.fillMaxWidth().testTag("sekufit_open")) {
                        Text("SekuFit Advanced · 18 weeks")
                    }
                }
                item {
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        SelectablePill(
                            label = "All",
                            selected = uiState.templateFilterGoal == null,
                            onClick = { onSelectFilter(null) },
                            tag = "template_filter_all",
                        )
                        TrainingGoal.entries.forEach { goal ->
                            SelectablePill(
                                label = goal.label,
                                selected = uiState.templateFilterGoal == goal,
                                onClick = { onSelectFilter(goal) },
                                tag = "template_filter_${goal.name.lowercase()}",
                            )
                        }
                    }
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        templates.forEachIndexed { idx, tpl ->
                            TemplateCard(
                                template = tpl,
                                shape = groupedCardShape(idx, templates.size, outer = 26.dp, inner = 8.dp),
                                onUse = { onActivateTemplate(tpl.id) },
                                onCustomize = { onCustomizeTemplate(tpl.id) },
                            )
                        }
                    }
                }

                item { SplitList(onBuildSplit) }

                item {
                    Surface(
                        onClick = onCreateFromScratch,
                        shape = MaterialTheme.shapes.extraLarge,
                        color = MaterialTheme.colorScheme.primaryContainer,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("templates_create_scratch_card"),
                    ) {
                        Row(
                            modifier = Modifier.padding(18.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(14.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Add,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onPrimaryContainer,
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Build from scratch",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                                )
                                Text(
                                    text = "Choose split, length pool, barbell cap, supersets & coaching",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

/** Every split the engine has, as the web's Templates tab lists them. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SplitList(onBuild: (ProgramSplit) -> Unit) {
    var named by rememberSaveable { mutableStateOf<Boolean?>(null) }
    val splits = ProgramSplit.entries.filter { it.engineId != null && (named == null || it.method == named) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Every split", style = MaterialTheme.typography.titleLarge)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(null to "All", true to "Named", false to "Splits").forEach { (value, label) ->
                SelectablePill(label = label, selected = named == value, onClick = { named = value }, tag = "split_filter_${label.lowercase()}")
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            splits.forEachIndexed { i, split ->
                Surface(
                    onClick = { onBuild(split) },
                    shape = groupedCardShape(i, splits.size, outer = 26.dp, inner = 8.dp),
                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                    modifier = Modifier.fillMaxWidth().testTag("template_split_${split.engineId}"),
                ) {
                    Row(modifier = Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(split.label, style = MaterialTheme.typography.titleMedium)
                            Text(
                                if (split.method) "Named method · Pursuit interpretation" else "Pursuit structure",
                                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Text(
                            split.days.let { if (it.first == it.last) "${it.first} days" else "${it.first}–${it.last} days" },
                            style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary,
                        )
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TemplateCard(
    template: ProgramTemplate,
    onUse: () -> Unit,
    onCustomize: () -> Unit,
    shape: androidx.compose.ui.graphics.Shape = MaterialTheme.shapes.extraLarge,
) {
    val extended = LocalPursuitColors.current
    val c = template.constraints
    val badges = buildList {
        add("${c.daysPerWeek}d/wk")
        add(c.sessionLength.shortLabel)
        add(c.barbellLimit.shortLabel)
        add(if (c.allowBodyweight) "BW ok" else "No BW")
        if (c.allowSupersets) add("Supersets")
        if (template.mode == ProgramMode.AutoCoach) add("Auto Coach")
    }

    Surface(
        shape = shape,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier
            .fillMaxWidth()
            .testTag("template_card_${template.id}"),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            ProgramCoverArt(goal = template.goal)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top,
            ) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(template.name, style = MaterialTheme.typography.titleLarge)
                    Text(
                        text = "${template.goal.label} · ${template.experience.label} · ${template.split.label}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary,
                    )
                }
                ExpressiveChipBadge(
                    text = template.mode.label,
                    containerColor = if (template.mode == ProgramMode.AutoCoach) extended.amberContainer else MaterialTheme.colorScheme.surfaceContainerHigh,
                    contentColor = if (template.mode == ProgramMode.AutoCoach) extended.onAmberContainer else MaterialTheme.colorScheme.onSurface,
                )
            }

            Text(
                text = template.tagline,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                badges.forEach { b ->
                    ExpressiveChipBadge(
                        text = b,
                        containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                        contentColor = MaterialTheme.colorScheme.onSurface,
                    )
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                template.facts.forEach { h ->
                    Text(
                        text = "• $h",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Button(
                    onClick = onUse,
                    shape = RoundedCornerShape(50),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("template_use_${template.id}"),
                ) {
                    Text("Use template", style = MaterialTheme.typography.labelLarge)
                }
                OutlinedButton(
                    onClick = onCustomize,
                    shape = RoundedCornerShape(50),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("template_customize_${template.id}"),
                ) {
                    Icon(Icons.Filled.Tune, contentDescription = null, modifier = Modifier.size(16.dp))
                    Text("  Customize", style = MaterialTheme.typography.labelLarge)
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun ProgramSwitcherSheet(
    cycleAction: suspend (kotlinx.serialization.json.JsonObject) -> iron.shared.CycleView,
    uiState: PursuitUiState,
    onSwitchProgram: (String) -> Unit,
    onNewProgram: () -> Unit,
    onBrowseTemplates: () -> Unit,
    onChangeAnything: () -> Unit,
    onDelete: (String) -> Unit,
    onDismiss: () -> Unit,
    onRefresh: (String) -> Unit = {},
    /** The engine's review of Refresh, Restart or Duplicate, asked for with [onReview] (null closes it). */
    planReview: ReviewedChange? = null,
    onReview: (String?, String) -> Unit = { _, _ -> },
    onRestart: (String) -> Unit = {},
    onDuplicate: (String) -> Unit = {},
    /** The engine's note on each program's banned lifts and lifts the gym can't do, by engine plan id. */
    flags: Map<String, String> = emptyMap(),
) {
    var cycle by remember { mutableStateOf<iron.shared.CycleView?>(null) }
    var openPeak by rememberSaveable { mutableStateOf(false) }
    var training by rememberSaveable { mutableStateOf(false) }
    if (training) {
        androidx.compose.ui.window.Dialog(
            onDismissRequest = { training = false },
            properties = androidx.compose.ui.window.DialogProperties(usePlatformDefaultWidth = false)
        ) { SekuFitScreen(cycleAction, initialPeak = openPeak) { training = false } }
        return
    }
    androidx.compose.runtime.LaunchedEffect(Unit) {
        cycle = runCatching { cycleAction(cycleRead()) }.getOrNull()
    }
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    // The program and operation (refresh, restart, duplicate) whose engine review is open.
    var reviewing by remember { mutableStateOf<Pair<String, String>?>(null) }
    fun review(id: String, op: String) { reviewing = id to op; onReview(id, op) }
    var confirmDeleteId by remember { mutableStateOf<String?>(null) }
    confirmDeleteId?.let { id ->
        val name = uiState.savedPrograms.find { it.id == id }?.name ?: return@let
        AlertDialog(
            onDismissRequest = { confirmDeleteId = null },
            title = { Text("Delete $name?") },
            text = { Text("The program goes away. Every workout you've logged stays in your history.") },
            confirmButton = { TextButton(onClick = { confirmDeleteId = null; onDelete(id) }, modifier = Modifier.testTag("switcher_delete_confirm")) { Text("Delete") } },
            dismissButton = { TextButton(onClick = { confirmDeleteId = null }) { Text("Cancel") } },
        )
    }
    reviewing?.let { (id, op) ->
        uiState.savedPrograms.find { it.id == id }?.let { program ->
            PlanChangeDialog(
                program = program,
                operation = op,
                review = planReview?.takeIf { it.programId == id && it.operation == op }?.review,
                onApply = {
                    reviewing = null
                    when (op) { "restart" -> onRestart(id); "duplicate" -> onDuplicate(id); else -> onRefresh(id) }
                },
                onDismiss = { reviewing = null; onReview(null, op) },
            )
        }
    }
    GlassSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text("Your programs", style = MaterialTheme.typography.headlineMedium)
                Text(
                    text = "Tap one to train it. Your place in each is kept.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                cycle?.takeUnless { it.stage == "template" }?.let { v ->
                    FilledTonalButton(onClick = { openPeak = false; training = true }, modifier = Modifier.fillMaxWidth()) {
                        val status = when (v.stage) {
                            "complete" -> "18 weeks complete"
                            "logging", "finish" -> "Resume · Week ${v.week}"
                            else -> "Week ${v.week} · Day ${v.day + 1}"
                        }
                        Text("SekuFit Advanced · $status")
                    }
                    TextButton(onClick = { openPeak = true; training = true }) { Text("Peak loads") }
                }
                uiState.savedPrograms.forEachIndexed { idx, prog ->
                    val isActive = prog.id == uiState.activeProgramId
                    Surface(
                        onClick = { onSwitchProgram(prog.id) },
                        shape = groupedCardShape(idx, uiState.savedPrograms.size, outer = 24.dp, inner = 6.dp),
                        color = if (isActive) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
                        border = if (isActive) BorderStroke(1.5.dp, MaterialTheme.colorScheme.primary) else null,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("switcher_program_${prog.id}"),
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = prog.name,
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = if (isActive) FontWeight.Bold else FontWeight.SemiBold,
                                        color = if (isActive) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface,
                                    )
                                    Text(
                                        text = "${prog.subtitle} · Block ${prog.currentBlock}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = if (isActive) MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f) else MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                    uiState.enginePlans[prog.id]?.let { flags[it] }?.let { note ->
                                        Text(
                                            text = note,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.error,
                                            modifier = Modifier.padding(top = 4.dp).testTag("switcher_flags_${prog.id}"),
                                        )
                                    }
                                }
                                if (isActive) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        Text(
                                            text = "Active",
                                            style = MaterialTheme.typography.labelSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = MaterialTheme.colorScheme.primary,
                                        )
                                        MorphingShapeBadge(
                                            badgeShape = ExpressiveBadgeShape.Cookie9,
                                            size = 30.dp,
                                            containerColor = MaterialTheme.colorScheme.primary,
                                            active = true,
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.Check,
                                                contentDescription = "Active",
                                                tint = MaterialTheme.colorScheme.onPrimary,
                                                modifier = Modifier.size(16.dp),
                                            )
                                        }
                                    }
                                } else if (prog.mode == ProgramMode.AutoCoach) {
                                    Icon(
                                        imageVector = Icons.Filled.AutoAwesome,
                                        contentDescription = "Auto Coach",
                                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.size(18.dp),
                                    )
                                }
                                if (uiState.savedPrograms.size > 1) {
                                    IconButton(onClick = { confirmDeleteId = prog.id }, modifier = Modifier.testTag("switcher_delete_${prog.id}")) {
                                        Icon(Icons.Filled.DeleteOutline, contentDescription = "Delete ${prog.name}")
                                    }
                                }
                            }
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                prog.badgeSummary.forEach { b ->
                                    ExpressiveChipBadge(
                                        text = b,
                                        containerColor = if (isActive) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.surfaceContainerHigh,
                                        contentColor = MaterialTheme.colorScheme.onSurface,
                                    )
                                }
                            }
                            if (isActive) {
                                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (uiState.enginePlans[prog.id] != null && uiState.activeProgram.handWritten) {
                                        FilledTonalButton(onClick = onChangeAnything, contentPadding = PaddingValues(horizontal = 12.dp), modifier = Modifier.testTag("switcher_change_anything")) {
                                            Icon(Icons.Filled.Edit, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Text(" Change anything", style = MaterialTheme.typography.labelMedium)
                                        }
                                    }
                                    FilledTonalButton(onClick = { review(prog.id, "refresh") }, contentPadding = PaddingValues(horizontal = 12.dp), modifier = Modifier.testTag("switcher_refresh_${prog.id}")) {
                                        Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Text(" Refresh", style = MaterialTheme.typography.labelMedium)
                                    }
                                    FilledTonalButton(onClick = { review(prog.id, "restart") }, contentPadding = PaddingValues(horizontal = 12.dp), modifier = Modifier.testTag("switcher_restart_${prog.id}")) {
                                        Icon(Icons.Filled.RestartAlt, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Text(" Restart", style = MaterialTheme.typography.labelMedium)
                                    }
                                    FilledTonalButton(onClick = { review(prog.id, "duplicate") }, contentPadding = PaddingValues(horizontal = 12.dp), modifier = Modifier.testTag("switcher_duplicate_${prog.id}")) {
                                        Icon(Icons.Filled.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Text(" Duplicate", style = MaterialTheme.typography.labelMedium)
                                    }
                                }
                            }
                        }
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Button(
                    onClick = onNewProgram,
                    shape = RoundedCornerShape(50),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("switcher_new_program_button"),
                ) {
                    Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                    Text("  Create a program", style = MaterialTheme.typography.labelLarge)
                }
                OutlinedButton(
                    onClick = onBrowseTemplates,
                    shape = RoundedCornerShape(50),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("switcher_templates_button"),
                ) {
                    Icon(Icons.Filled.GridView, contentDescription = null, modifier = Modifier.size(16.dp))
                    Text("  Templates", style = MaterialTheme.typography.labelLarge)
                }
            }
        }
    }
}

/**
 * The engine's review of Refresh, Restart or Duplicate, as the web's Update the
 * program screen shows it, before anything changes; Undo follows Apply.
 */
@Composable
private fun PlanChangeDialog(
    program: TrainingProgram,
    operation: String,
    review: PlanReview?,
    onApply: () -> Unit,
    onDismiss: () -> Unit,
) {
    val verb = when (operation) { "restart" -> "Restart"; "duplicate" -> "Duplicate"; else -> "Refresh" }
    val title = when (operation) {
        "restart" -> "Restart ${program.name} from week 1?"
        "duplicate" -> "Duplicate ${program.name} as a new program?"
        else -> "Refresh ${program.name}?"
    }
    val ready = review is PlanReview.Ready || review == PlanReview.NotInEngine
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            Column(
                modifier = Modifier.heightIn(max = 420.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                when (review) {
                    null, PlanReview.Checking -> Text("Asking the engine what ${verb.lowercase()} would do…", style = MaterialTheme.typography.bodyMedium)
                    PlanReview.Unchanged -> Text("No changes needed. $verb found nothing to change.", style = MaterialTheme.typography.titleSmall, modifier = Modifier.testTag("plan_review_unchanged"))
                    is PlanReview.Refused -> Text("Can't ${verb.lowercase()} this program · ${review.reason}", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
                    PlanReview.NotInEngine -> Text(
                        "The engine is still setting this program up, so it can't show what this does yet. It runs once the engine has it.",
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    is PlanReview.Ready -> {
                        if (operation == "refresh") Text("FUTURE WEEKS · CURRENT ENGINE RULES", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                        // A duplicate asks once more, as the web's does; refresh and restart list the engine's review.
                        val rows = when (operation) {
                            "refresh" -> review.rows + ("Kept" to "everything you logged")
                            "duplicate" -> listOf("New" to "a copy of this program, from week 1", "This one" to "kept in your library · every workout kept")
                            else -> review.rows
                        }
                        rows.forEach { (label, value) ->
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth().testTag("plan_review_row")) {
                                Text(label, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                                Text(value, style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                        Text("Undo puts the program back as it was.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        },
        confirmButton = {
            if (ready) TextButton(onClick = onApply, modifier = Modifier.testTag("plan_review_apply")) { Text(if (operation == "refresh") "Apply" else verb) }
            else TextButton(onClick = onDismiss) { Text("Close") }
        },
        dismissButton = { if (ready) TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}


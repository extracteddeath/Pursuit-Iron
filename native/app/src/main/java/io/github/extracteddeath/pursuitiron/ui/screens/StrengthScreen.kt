// Pursuit Iron — ui/screens/StrengthScreen.kt
//
// Strength levels from the shared engine, and the details they need. Nothing
// is shown as a level until the lifter has logged the lift.

package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.engine.missingText
import io.github.extracteddeath.pursuitiron.model.UserGender
import io.github.extracteddeath.pursuitiron.model.UserProfile
import io.github.extracteddeath.pursuitiron.ui.components.CircularScoreRing
import io.github.extracteddeath.pursuitiron.ui.components.WavyExpressiveProgressBar
import io.github.extracteddeath.pursuitiron.ui.components.asHeading
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import iron.shared.LiftLevel
import iron.shared.StrengthView

@Composable
fun StrengthStandardsScreen(
    uiState: PursuitUiState,
    strength: StrengthView?,
    onBack: () -> Unit,
    onUpdateProfile: ((UserProfile) -> UserProfile) -> Unit,
    onLogBodyweight: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack, modifier = Modifier.testTag("standards_back_button")) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.cd_back))
                }
                Text("Strength standards", style = MaterialTheme.typography.headlineMedium, modifier = Modifier.asHeading())
            }
        },
        modifier = modifier,
    ) { inner ->
        Box(modifier = Modifier.fillMaxSize().padding(inner), contentAlignment = Alignment.TopCenter) {
            LazyColumn(
                modifier = Modifier.fillMaxSize().widthIn(max = 720.dp),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                item {
                    StrengthCard(MaterialTheme.colorScheme.primaryContainer) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                            CircularScoreRing(fraction = (strength?.score ?: 0) / 100f, centerText = strength?.score?.toString() ?: "—", size = 70.dp)
                            Column {
                                Text("STRENGTH SCORE", style = MaterialTheme.typography.labelSmall)
                                Text(strength?.level ?: "No level yet", style = MaterialTheme.typography.headlineSmall)
                                if (strength?.score == null) Text(strength.missingText(), style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
                item { DetailsCard(uiState, onUpdateProfile, onLogBodyweight) }
                items(strength?.levels.orEmpty().sortedByDescending { it.score }, key = { it.exerciseId }) { LevelRow(it, weakest = strength?.lifts?.any { l -> l.weakest && l.exerciseId == it.exerciseId } == true) }
                item {
                    Text(
                        "Levels are a benchmark by bodyweight, sex and age, from your estimated 1RM. They aren't a ranking against other people.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@Composable
private fun DetailsCard(uiState: PursuitUiState, onUpdate: ((UserProfile) -> UserProfile) -> Unit, onLogBodyweight: () -> Unit) = StrengthCard {
    val known = uiState.profileKnown
    val profile = uiState.userProfile
    Text("Your details", style = MaterialTheme.typography.titleMedium, modifier = Modifier.asHeading())
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        UserGender.entries.forEach { g ->
            FilterChip(selected = known && profile.gender == g, onClick = { onUpdate { it.copy(gender = g) } }, label = { Text(g.label) }, modifier = Modifier.testTag("standards_sex_${g.name.lowercase()}"))
        }
    }
    if (known) Row(verticalAlignment = Alignment.CenterVertically) {
        Text("Age", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
        IconButton(onClick = { onUpdate { it.copy(age = (it.age - 1).coerceIn(14, 90)) } }) { Icon(Icons.Filled.Remove, contentDescription = "Decrease age") }
        Text("${profile.age}", style = MaterialTheme.typography.titleMedium)
        IconButton(onClick = { onUpdate { it.copy(age = (it.age + 1).coerceIn(14, 90)) } }) { Icon(Icons.Filled.Add, contentDescription = "Increase age") }
    }
    val bodyweight = uiState.bodyweightHistory.lastOrNull()
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(if (bodyweight == null) "No bodyweight logged" else "Bodyweight %.1f lb".format(bodyweight.weightLbs), style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
        OutlinedButton(onClick = onLogBodyweight, modifier = Modifier.testTag("standards_log_bodyweight")) { Text("Log") }
    }
}

@Composable
private fun LevelRow(lift: LiftLevel, weakest: Boolean) = StrengthCard {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(lift.name, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
        Text("${lift.load.toInt()} lb" + (lift.ratio?.let { " · %.2f×".format(it) } ?: ""), style = MaterialTheme.typography.titleSmall)
    }
    WavyExpressiveProgressBar(progress = lift.within, height = 10.dp)
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(lift.level + if (weakest) " · most room to grow" else "", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
        Text(lift.toGo?.let { "+$it lb to ${lift.nextLevel}" } ?: "Top level", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
    lift.related?.let { Text("Read as $it; doesn't count toward your score.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
}

@Composable
private fun StrengthCard(color: Color = MaterialTheme.colorScheme.surfaceContainerLow, content: @Composable ColumnScope.() -> Unit) {
    Surface(shape = MaterialTheme.shapes.extraLarge, color = color, modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp), content = content)
    }
}

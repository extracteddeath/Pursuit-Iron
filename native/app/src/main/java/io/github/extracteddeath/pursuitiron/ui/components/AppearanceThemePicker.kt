// Pursuit Iron — ui/components/AppearanceThemePicker.kt
//
// Theme picker used in onboarding and Settings: every palette in light and dark,
// plus Material You dynamic colour.

package io.github.extracteddeath.pursuitiron.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.Palette
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.extracteddeath.pursuitiron.ui.theme.ThemePalette
import io.github.extracteddeath.pursuitiron.ui.theme.accessibleInkOn
import io.github.extracteddeath.pursuitiron.ui.theme.contrastOn
import io.github.extracteddeath.pursuitiron.ui.theme.hslColor
import io.github.extracteddeath.pursuitiron.ui.theme.rememberPursuitHaptics

/**
 * Dual-polarity M3 Expressive theme picker showing all 20 curated tonal palettes + Material You Dynamic.
 * Each tile previews its own hue-tinted surface mood (canvas, container, and accent), and the header
 * renders a live 3-swatch atmosphere strip for the active palette.
 */
@Composable
fun AppearanceThemePicker(
    selectedPalette: ThemePalette,
    isDarkTheme: Boolean,
    onSelectPalette: (ThemePalette) -> Unit,
    onSetDarkTheme: (Boolean) -> Unit,
    collapsible: Boolean = true,
    initiallyExpanded: Boolean = true,
    testTagPrefix: String = "appearance",
    modifier: Modifier = Modifier,
) {
    val haptics = rememberPursuitHaptics()
    var expanded by remember(collapsible, initiallyExpanded) { mutableStateOf(initiallyExpanded) }
    val showContent = !collapsible || expanded

    val activeSwatchBg = if (selectedPalette.isDynamic) {
        MaterialTheme.colorScheme.primary
    } else {
        selectedPalette.primaryFor(isDarkTheme)
    }
    val activeSwatchFg = if (selectedPalette.isDynamic) {
        MaterialTheme.colorScheme.onPrimary
    } else {
        contrastOn(activeSwatchBg)
    }

    val palettes = remember { ThemePalette.entries.toList() }
    val rows = remember(palettes) { palettes.chunked(4) }

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            // Header row with active preview icon badge & 3-part atmosphere preview strip
            Surface(
                onClick = {
                    if (collapsible) {
                        haptics.tick()
                        expanded = !expanded
                    }
                },
                shape = MaterialTheme.shapes.large,
                color = Color.Transparent,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("${testTagPrefix}_theme_header"),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(activeSwatchBg),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = when {
                                selectedPalette.isDynamic -> Icons.Filled.Palette
                                isDarkTheme -> Icons.Filled.DarkMode
                                else -> Icons.Filled.LightMode
                            },
                            contentDescription = "${selectedPalette.label} ${if (isDarkTheme) "Dark" else "Light"}",
                            tint = activeSwatchFg,
                            modifier = Modifier.size(22.dp),
                        )
                    }

                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Theme",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Text(
                            text = "${selectedPalette.label} · ${if (isDarkTheme) "Dark" else "Light"} tonal palette",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }

                    // Live atmosphere strip: Canvas | SurfaceContainer | Primary
                    Row(
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.55f))
                            .padding(2.dp),
                        horizontalArrangement = Arrangement.spacedBy(2.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(12.dp)
                                .clip(CircleShape)
                                .background(MaterialTheme.colorScheme.background),
                        )
                        Box(
                            modifier = Modifier
                                .size(12.dp)
                                .clip(CircleShape)
                                .background(MaterialTheme.colorScheme.surfaceContainerHigh),
                        )
                        Box(
                            modifier = Modifier
                                .size(12.dp)
                                .clip(CircleShape)
                                .background(MaterialTheme.colorScheme.primary),
                        )
                    }

                    if (collapsible) {
                        Icon(
                            imageVector = if (expanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                            contentDescription = if (expanded) "Collapse themes" else "Expand themes",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }

            AnimatedVisibility(visible = showContent) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    // Polarity toggle: every theme supports both Dark & Light tonal ramps
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = "MODE",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Text(
                                text = "Full-surface M3 tonal palettes",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        SegmentedPillBar(
                            options = listOf("Dark", "Light"),
                            selectedIndex = if (isDarkTheme) 0 else 1,
                            onSelect = { idx ->
                                haptics.tick()
                                onSetDarkTheme(idx == 0)
                            },
                            testTagPrefix = "${testTagPrefix}_polarity",
                        )
                    }

                    // 4-column palette grid
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = if (isDarkTheme) "DARK PALETTES · 21" else "LIGHT PALETTES · 21",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        rows.forEach { rowItems ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                rowItems.forEach { palette ->
                                    ThemeGridTile(
                                        palette = palette,
                                        selected = selectedPalette == palette,
                                        isDarkTheme = isDarkTheme,
                                        onClick = {
                                            haptics.tick()
                                            onSelectPalette(palette)
                                        },
                                        testTag = "${testTagPrefix}_palette_${palette.name.lowercase()}",
                                        modifier = Modifier.weight(1f),
                                    )
                                }
                                repeat(4 - rowItems.size) {
                                    Spacer(modifier = Modifier.weight(1f))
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
private fun ThemeGridTile(
    palette: ThemePalette,
    selected: Boolean,
    isDarkTheme: Boolean,
    onClick: () -> Unit,
    testTag: String,
    modifier: Modifier = Modifier,
) {
    val dotColor = if (palette.isDynamic) {
        MaterialTheme.colorScheme.primary
    } else {
        palette.primaryFor(isDarkTheme)
    }
    val iconTint = if (palette.isDynamic) {
        MaterialTheme.colorScheme.onPrimary
    } else {
        contrastOn(dotColor)
    }

    val tileHue = palette.seedHue()
    val tileSurfaceTint = remember(palette, isDarkTheme) {
        if (isDarkTheme) {
            hslColor(tileHue, (palette.neutralChroma * 1.30f).coerceIn(0.06f, 0.30f), 0.175f)
        } else {
            hslColor(tileHue, (palette.neutralChroma * 1.40f).coerceIn(0.06f, 0.36f), 0.935f)
        }
    }
    val selectedTileTint = remember(palette, isDarkTheme) {
        if (isDarkTheme) {
            hslColor(tileHue, (palette.neutralChroma * 2.0f).coerceIn(0.10f, 0.50f), 0.245f)
        } else {
            hslColor(tileHue, (palette.neutralChroma * 2.05f).coerceIn(0.10f, 0.54f), 0.870f)
        }
    }
    val targetBg = when {
        palette.isDynamic && selected -> MaterialTheme.colorScheme.primaryContainer
        palette.isDynamic -> MaterialTheme.colorScheme.surfaceContainer
        selected -> selectedTileTint
        else -> tileSurfaceTint
    }
    val tileBg by animateColorAsState(targetValue = targetBg, label = "tileBg")
    val borderWidth by animateDpAsState(
        targetValue = if (selected) 2.dp else 1.dp,
        animationSpec = spring(dampingRatio = 0.72f, stiffness = 600f),
        label = "tileBorder",
    )
    val borderColor = if (selected) {
        dotColor
    } else {
        MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.82f)
    }
    val labelColor = if (palette.isDynamic) {
        if (selected) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface
    } else {
        accessibleInkOn(
            background = targetBg,
            preferredHue = tileHue,
            preferredChroma = (palette.neutralChroma * 0.65f).coerceAtMost(0.20f),
            preferDark = !isDarkTheme,
            minRatio = 5.6f,
        )
    }

    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(16.dp),
        color = tileBg,
        border = BorderStroke(borderWidth, borderColor),
        modifier = modifier
            .height(78.dp)
            .testTag(testTag),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 4.dp, vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterVertically),
        ) {
            Box(
                modifier = Modifier
                    .size(30.dp)
                    .clip(CircleShape)
                    .background(dotColor),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = when {
                        palette.isDynamic -> Icons.Filled.Palette
                        isDarkTheme -> Icons.Filled.DarkMode
                        else -> Icons.Filled.LightMode
                    },
                    contentDescription = null,
                    tint = iconTint,
                    modifier = Modifier.size(16.dp),
                )
            }
            Text(
                text = palette.label,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                color = labelColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            // Subtle bottom accent indicator bar when selected
            if (selected) {
                Box(
                    modifier = Modifier
                        .width(18.dp)
                        .height(3.dp)
                        .clip(CircleShape)
                        .background(dotColor),
                )
            }
        }
    }
}

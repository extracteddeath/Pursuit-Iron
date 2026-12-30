package io.github.extracteddeath.pursuitiron.ui.components

import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics

/** A title TalkBack can jump to, as the web's headings are. Not for words inside a button. */
fun Modifier.asHeading(): Modifier = semantics { heading() }

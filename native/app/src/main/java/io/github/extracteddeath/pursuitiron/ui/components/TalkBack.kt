package io.github.extracteddeath.pursuitiron.ui.components

import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics

/** A title TalkBack can jump to, as the web's headings are. Not for words inside a button. */
fun Modifier.asHeading(): Modifier = semantics { heading() }

/** One of a row of choices: TalkBack says which one is picked, not only its color. */
fun Modifier.chosen(on: Boolean): Modifier = semantics { selected = on }

/** The name TalkBack reads for a control whose words stand beside it, like a switch at the end of its row. */
fun Modifier.called(name: String): Modifier = semantics { contentDescription = name }

// Pursuit Iron — ui/screens/AboutText.kt
//
// The words of Help and about: a copy of rewrite-engine/app-info.mjs, which the
// web app reads. They are kept here because this screen has to open even when
// the training engine can't start. AboutTextTest checks that the two match.
package io.github.extracteddeath.pursuitiron.ui.screens

object AboutText {
    const val title = "Help and about"
    const val support = "pursuitiron@gmail.com"
    const val policyUrl = "https://extracteddeath.github.io/Pursuit-Iron/privacy.html"
    const val helpTitle = "Help questions"
    const val helpSub = "How Auto Coach decides, skipped workouts, loads and more"
    const val reportTitle = "Report a problem"
    const val reportSub = "Opens an email to us. Your workouts are not attached."
    const val copyTitle = "Copy the email address"
    const val copied = "Email address copied."
    const val policyTitle = "Privacy policy"
    const val policySub = "What the app keeps and where. Opens on the web."
    const val healthTitle = "Not medical advice"
    const val health = "Pursuit Iron is a training app, not a medical device. It does not diagnose, treat, cure or prevent any medical condition. Check with a doctor before you start a new program if you have a health condition or an injury, and stop and get help if you feel chest pain, dizziness or sharp pain."
}

/** The email a problem report opens, as problemReport() in app-info.mjs. [details] are lines about the app and phone only. */
data class ProblemReport(val to: String, val subject: String, val body: String)

private fun clean(text: String, max: Int) = text.replace(Regex("[\\r\\n]+"), " ").trim().take(max)

fun problemReport(app: String, details: List<String> = emptyList()): ProblemReport {
    val name = clean(app, 60).ifEmpty { "Pursuit Iron" }
    val lines = details.map { clean(it, 200) }.filter { it.isNotEmpty() }
    return ProblemReport(
        AboutText.support, "$name problem",
        (listOf("What happened:", "", "", "What I expected:", "", "", "How to make it happen again:", "", "", "About the app and device:", name) + lines).joinToString("\n"),
    )
}

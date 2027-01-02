package io.github.extracteddeath.pursuitiron.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import iron.shared.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.*

internal fun cycleRead(history: Boolean = false) = buildJsonObject {
    put("type", "read")
    put("history", history)
}

internal fun CycleLog.description(unit: String) =
    name + " · " + result(unit) + (extension?.let { " · " + amp + " " + it.result(unit) } ?: "")

private val mainLifts = mapOf("back_squat" to "Squat", "barbell_bench" to "Bench press",
    "conventional_deadlift" to "Deadlift", "barbell_ohp" to "Overhead press")

private typealias SendCycle = (String, JsonObject) -> Unit
private val emptyArgs = buildJsonObject {}

@Composable
internal fun SekuFitScreen(action: suspend (JsonObject) -> CycleView, initialPeak: Boolean = false, close: () -> Unit) {
    var peak by rememberSaveable { mutableStateOf(initialPeak) }
    val scope = rememberCoroutineScope()
    var current by remember { mutableStateOf<CycleView?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scroll = rememberScrollState()
    val send: SendCycle = { type, payload ->
        if (!busy) {
            busy = true
            error = null
            val request = buildJsonObject {
                put("type", type)
                current?.let { put("revision", it.revision) }
                payload.forEach { (k, v) -> put(k, v) }
            }
            scope.launch {
                try {
                    current = action(request)
                    if (current?.stage == "template" || type == "create") peak = false
                    if ("choices" !in payload) scroll.scrollTo(0)
                } catch (e: Exception) {
                    error = e.message ?: "Could not confirm the save. Reload before retrying."
                    scroll.scrollTo(0)
                } finally { busy = false }
            }
        }
    }
    LaunchedEffect(Unit) { send("read", emptyArgs) }
    Scaffold { padding ->
        Column(Modifier.padding(padding).imePadding().fillMaxSize().padding(horizontal = 18.dp),
            horizontalAlignment = Alignment.CenterHorizontally) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = close) { Text("Back") }
                Text("SekuFit Advanced", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
                if (busy) CircularProgressIndicator(Modifier.size(20.dp))
            }
            Column(Modifier.widthIn(max = 620.dp).verticalScroll(scroll).padding(bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)) {
                error?.let {
                    Text(it, color = MaterialTheme.colorScheme.error)
                    OutlinedButton(onClick = { send("read", emptyArgs) }) { Text("Reload saved workout") }
                }
                current?.let { v ->
                    val history = v.stage == "history"
                    if (v.stage != "template" && !history && v.stage != "complete" && peak) {
                        AlertDialog(
                            onDismissRequest = { peak = false },
                            confirmButton = { TextButton(onClick = { peak = false }) { Text("Back to workout") } },
                            text = {
                                Column(Modifier.verticalScroll(rememberScrollState()),
                                    verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                    if (!v.locked && (v.stage == "preview" || v.week <= 10)) {
                                        CycleSetup(v, send)
                                        if (v.max.isEmpty()) TextButton(onClick = { peak = false }) {
                                            Text("Skip maxes · estimate as I train")
                                        }
                                    }
                                    PeakResults(v)
                                }
                            }
                        )
                    }
                    if (v.stage != "template") Row {
                        if (!history && v.stage != "complete") TextButton(onClick = { peak = true }) { Text("Peak loads") }
                        TextButton(onClick = {
                            send("read", buildJsonObject { put("history", !history) })
                        }) { Text(if (history) "Back to cycle" else "Workout history") }
                    }
                    if (v.locked && !history) Text("Finish your open workout before training here.")
                    else key(v.stage, if (v.stage == "logging") v.logged.toLong() else v.revision) {
                        when (v.stage) {
                            "template" -> {
                                Text("18 weeks · Hypertrophy, strength and peak", style = MaterialTheme.typography.headlineSmall)
                                Text("Five sessions per week through week 17, then a primer and max test. Your existing programs stay saved.")
                                CycleSetup(v, send)
                            }
                            "preview" -> CyclePreview(v, send)
                            "logging", "finish" -> CycleLogger(v, send)
                            "history" -> {
                                if (v.history.isEmpty()) Text("No completed workouts yet.")
                                v.history.asReversed().forEach { day ->
                                    var expanded by remember { mutableStateOf(false) }
                                    OutlinedButton(onClick = { expanded = !expanded }, modifier = Modifier.fillMaxWidth()) {
                                        Text("Week ${day.week} · ${day.label} · ${day.date} · ${day.logs.size} sets")
                                    }
                                    if (expanded) day.logs.forEach { l ->
                                        Text(l.description(v.unit))
                                    }
                                }
                            }
                            "complete" -> {
                                PeakResults(v)
                            }
                        }
                    }
                }
            }
        }
    }
}

private fun CycleLog.result(unit: String) = if (skip) "Skipped" else "$load $unit × $reps" +
    (rir?.let { " · RIR $it" } ?: "")

@Composable
private fun NumberEntry(label: String, value: String, update: (String) -> Unit) {
    OutlinedTextField(value, { update(it.replace(',', '.')) }, label = { Text(label) }, singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth())
}

@Composable
private fun Option(label: String, checked: Boolean, enabled: Boolean = true, change: (Boolean) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Checkbox(checked, change, enabled = enabled)
        Text(label)
    }
}

private fun String.number() = toDoubleOrNull()?.takeIf { it.isFinite() } ?: -1.0

@Composable
private fun CycleSetup(v: CycleView, send: SendCycle) {
    val create = v.stage == "template"
    var unit by rememberSaveable { mutableStateOf(v.unit) }
    var step by rememberSaveable { mutableStateOf("5") }
    val maxes = remember { mutableStateMapOf<String, String>().apply { putAll(v.max.mapValues { it.value.toString() }) } }
    val alternatives = remember { mutableStateMapOf<String, Boolean>() }
    if (create) {
        Option("Use kilograms", unit == "kg") {
            unit = if (it) "kg" else "lb"
            step = if (it) "2.5" else "5"
        }
        NumberEntry("Load increment ($unit)", step) { step = it }
    }
    Text("Starting weights ($unit) · optional")
    Text("Enter known one-rep maxes. Leave the rest blank to use recent lifts or estimate from completed sets as you train.")
    mainLifts.forEach { (id, name) ->
        NumberEntry(name, maxes[id].orEmpty()) { maxes[id] = it }
        v.recent[id]?.let { Text("Recent lift · $it") }
    }
    if (create) mapOf("fly" to "Incline cable fly instead of pec deck", "rdl" to "Romanian deadlift instead of deadlift",
        "rope" to "Rope pushdown", "standing" to "Standing calf raise on Legs").forEach { (id, name) ->
        Option(name, alternatives[id] == true) { alternatives[id] = it }
    }
    fun save(skip: Boolean) {
        val targets = if (skip) emptyArgs else buildJsonObject { maxes.forEach { (id, text) -> if (text.isNotBlank()) put(id, text.number()) } }
        if (create) send("create", buildJsonObject {
            putJsonObject("config") {
                put("max", targets); put("step", step.number()); put("unit", unit)
                putJsonObject("alternate") { alternatives.forEach { (id, on) -> put(id, on) } }
            }
        }) else send("maxes", buildJsonObject { put("max", targets) })
    }
    Button(onClick = { save(false) }, modifier = Modifier.fillMaxWidth()) {
        Text(if (create) "Save SekuFit Advanced" else "Update percentage targets")
    }
    if (create) OutlinedButton(onClick = { save(true) }, modifier = Modifier.fillMaxWidth()) {
        Text("Skip maxes · estimate as I train")
    }
}

@Composable
private fun CyclePreview(v: CycleView, send: SendCycle) {
    val picks = remember { mutableStateMapOf<String, Set<String>>() }
    var fatigue by remember { mutableStateOf(false) }
    fun choices() = buildJsonObject {
        put("fatigue", fatigue)
        picks.forEach { (group, ids) -> putJsonArray(group) { ids.forEach { add(it) } } }
    }
    fun preview() = send("read", buildJsonObject { put("choices", choices()) })
    Text("Week ${v.week} · ${v.phase}", style = MaterialTheme.typography.labelLarge)
    Text(v.label, style = MaterialTheme.typography.headlineSmall)
    if (!v.canStart) Text("Rest today. The taper has reached its weekly limit.")
    else {
        Text("${v.total} scheduled sets")
        v.lifts.forEachIndexed { i, row ->
            Text(row.title() + " · ${row.sets} × ${row.lo}–${row.hi}" +
                when (row.amp) { "drop" -> " · final drop set"; "partials" -> " · final partials"; else -> "" })
            val group = when {
                row.id in v.priorities -> "recovered"
                v.week in 14..15 && row.mode == "wave" -> "single"
                v.week == 17 && !v.optional && i > 0 -> "extra"
                else -> null
            }
            if (group != null) {
                val ids = picks[group].orEmpty()
                val on = row.id in ids
                val label = when (group) {
                    "single" -> "Optional heavy single"
                    "extra" -> "Second light set"
                    else -> "Recovered for an extra set"
                }
                Option(label, on, !fatigue && (group != "extra" || on || ids.size < v.extraLeft)) {
                    picks[group] = if (it) ids + row.id else ids - row.id
                    preview()
                }
            }
        }
        if (v.week < 16) Option("Fatigued · hold increases and skip optional work", fatigue) {
            fatigue = it
            picks.clear()
            preview()
        }
        if (v.week == 17 && !v.optional) Text("Extra sets replace speed work to keep the week within 22 sets.")
        if (v.waitDays > 0) {
            Text("Test in ${v.waitDays} day(s). Keep two full rest days after the primer.")
            Button(onClick = { send("read", emptyArgs) }) { Text("Check date") }
        } else Button(onClick = { send("start", choices()) }, modifier = Modifier.fillMaxWidth().testTag("sekufit_start")) { Text("Start workout") }
    }
    if (v.optional) OutlinedButton(onClick = { send("rest", emptyArgs) }) { Text("Take a full rest day") }

}

private fun CycleRow.title() = (if (pair.isEmpty()) "" else "SS-$pair · ") + name

@Composable
private fun RestTime(until: Long) {
    var now by remember(until) { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(until) {
        while (now < until) {
            delay(500)
            now = System.currentTimeMillis()
        }
    }
    if (now < until) Text("Rest · ${(until - now + 999) / 1000} s", style = MaterialTheme.typography.titleLarge)
}

@Composable
private fun CycleLogger(v: CycleView, send: SendCycle) {
    Text("Week ${v.week} · ${v.label} · ${v.logged}/${v.total} logged")
    val row = v.set
    if (row == null) {
        Button(onClick = { send("finish", emptyArgs) }) { Text("Finish workout") }
    } else {
        RestTime(v.restUntil)
        Text(row.title(), style = MaterialTheme.typography.headlineSmall)
        Text("Set ${row.n} of ${row.sets} · ${row.mode} · ${row.lo}–${row.hi} reps" +
            if (row.rir.isEmpty()) "" else " · RIR " + row.rir.joinToString("–"))
        row.pct?.let { Text("$it% " + if (row.mode == "backoff") "of today's main lift" else "1RM") }
        Text(if (row.rest > 0) "Rest ${row.rest} s" else "Alternate immediately")
        if (row.note.isNotBlank()) Text(row.note)
        var load by rememberSaveable { mutableStateOf(row.load?.toString().orEmpty()) }
        var reps by rememberSaveable { mutableStateOf("") }
        var rir by rememberSaveable { mutableStateOf("") }
        var step by rememberSaveable { mutableStateOf("") }
        var speed by rememberSaveable { mutableStateOf(false) }
        var extra by rememberSaveable { mutableStateOf("") }
        var drop by rememberSaveable { mutableStateOf("") }
        var skip by rememberSaveable { mutableStateOf(false) }
        NumberEntry("Load (${v.unit})", load) { load = it }
        NumberEntry("Reps completed", reps) { reps = it }
        NumberEntry("Actual RIR", rir) { rir = it }
        if (row.mode == "wave") Option("Bar speed held", speed) { speed = it }
        if (row.mode in listOf("dynamic", "double", "wave")) NumberEntry("New increment (optional)", step) { step = it }
        if (row.amp.isNotEmpty()) {
            Text(if (row.amp == "drop") "Final drop set" else "Lengthened partials")
            Option("Skip extension", skip) { skip = it }
            if (!skip) {
                if (row.amp == "drop") NumberEntry("Reduced load", drop) { drop = it }
                NumberEntry("Additional reps", extra) { extra = it }
            }
        }
        Button(onClick = {
            send("log", buildJsonObject {
                put("load", load.number()); put("reps", reps.number()); put("rir", rir.number()); put("speed", speed)
                if (step.isNotBlank()) put("step", step.number())
                if (row.amp.isNotEmpty()) putJsonObject("extension") {
                    put("skip", skip); put("reps", extra.number()); put("load", drop.number())
                }
            })
        }, modifier = Modifier.fillMaxWidth().testTag("sekufit_log")) { Text("Log set") }
        if (row.mode == "single" || row.mode == "test") {
            OutlinedButton(onClick = { send("log", buildJsonObject { put("skip", true) }) }) { Text("Skip attempt") }
        }
    }
    if (v.logged > 0) TextButton(onClick = { send("undo", emptyArgs) }) { Text("Undo last set") }
}

@Composable
private fun PeakResults(v: CycleView) {
    Text("Peak · PR tracker", style = MaterialTheme.typography.headlineSmall)
    Text("Week 16 · 90% doubles or triples. Week 17 · 95% openers. Week 18 · Primer, 2–3 full rest days, then test.")
    mainLifts.forEach { (id, name) ->
        val rows = v.attempts.filter { it.id == id }
        val best = rows.filter { it.reps == 1 }.mapNotNull { it.load }.maxOrNull()
        Text(name, style = MaterialTheme.typography.titleMedium)
        val target = v.targets[id]
        if (target == null) {
            Text(v.missing[id] ?: "No qualifying completed sets yet. Log this lift or enter a max between workouts.")
        } else {
            val label = if (target.estimated) "Estimated max" else "Max"
            Text("$label ${target.value} ${v.unit} · ${target.source}")
            Text("Week 16 · ${target.week16}   Week 17 · ${target.week17}   Primer · ${target.primer}")
            Text("Test · ${target.opener} / ${target.second} / ${target.third} ${v.unit}")
        }
        val previous = v.max[id]
        if (rows.isNotEmpty()) Text(when {
            best != null -> "$best ${v.unit}" + if (previous != null && best > previous) " · New PR" else ""
            else -> "No successful attempt"
        })
        if (rows.isNotEmpty()) Text(rows.joinToString(" · ") { it.result(v.unit) })
    }
}

package iron.shared

import java.io.File
import java.time.LocalDate
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test

/** The release bundle on V8, with no browser globals. Exercise the production
 * Kotlin request, response and persistence path for every set. GraalJS has
 * separate coverage of setup, manual creation and mid-workout resumption. */
class SekuFitJourneyTest {
    private class TestV8 : JsRuntime {
        private val process = ProcessBuilder("node", "--input-type=module", "-e", """
            import vm from 'node:vm';
            import readline from 'node:readline';
            const context = vm.createContext({});
            for await (const line of readline.createInterface({input:process.stdin})) {
                const response = await vm.runInContext(JSON.parse(line), context);
                process.stdout.write(response+'\n');
            }
        """.trimIndent()).redirectError(ProcessBuilder.Redirect.INHERIT).start()
        private val input = process.outputStream.bufferedWriter(Charsets.UTF_8)
        private val output = process.inputStream.bufferedReader(Charsets.UTF_8)
        override suspend fun evaluate(script: String): String {
            input.write(SharedEngine.literal(script))
            input.newLine()
            input.flush()
            return checkNotNull(output.readLine()) { "V8 closed before it returned the engine result" }
        }
        override fun close() {
            input.close()
            output.close()
            process.destroy()
        }
    }

    @Test fun allEighteenWeeksThroughKotlin() = runBlocking {
        val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()
        val store = MemoryStore()
        var count = 0
        val start = LocalDate.parse("2027-01-01")
        for (i in 0 until 87) {
            val week = 1 + i / 5
            val day = i % 5
            val date = start.plusWeeks((week - 1).toLong()).plusDays(if (week == 18) day * 3L else day.toLong())
            SharedEngine(TestV8(), store, today = date.toString()).use { engine ->
                engine.start(bundle)
                var v = engine.sekuFit()
                suspend fun act(type: String, args: JsonObjectBuilder.() -> Unit = {}) {
                    v = engine.sekuFit(buildJsonObject {
                        put("type", type)
                        put("revision", v.revision)
                        args()
                    })
                }
                if (i == 0) act("create") {
                    putJsonObject("config") {
                        put("unit", "lb")
                    }
                }
                assertEquals(week, v.week)
                assertEquals(day, v.day)
                if (week >= 16) {
                    assertEquals(4, v.targets.size)
                    check(v.targets.values.all { it.source.startsWith("Week ") && it.week16 > 0 })
                }
                assertEquals(0, v.waitDays)
                act("start") {
                    putJsonArray("recovered") { v.priorities.forEach { add(it) } }
                    putJsonArray("single") {
                        if (week in 14..15) v.lifts.filter { it.mode == "wave" }.forEach { add(it.id) }
                    }
                }
                repeat(v.total) { index ->
                    assertEquals(index, v.logged)
                    val row = requireNotNull(v.set)
                    if (week >= 16 && (row.pct != null || row.mode == "test")) checkNotNull(row.load)
                    val weight = row.load ?: 50.0
                    act("log") {
                        put("load", weight); put("reps", row.hi); put("rir", row.rir.firstOrNull() ?: 0)
                        put("speed", true)
                        if (row.amp.isNotEmpty()) putJsonObject("extension") {
                            put("reps", 3); put("load", weight / 2)
                        }
                    }
                    count++
                }
                assertEquals("finish", v.stage)
                act("finish")
                if (i == 86) {
                    assertEquals("complete", v.stage)
                    assertEquals(12, v.attempts.size)
                    val history = engine.sekuFit(buildJsonObject { put("type", "read"); put("history", true) })
                    assertEquals(87, history.history.size)
                    assertEquals(1707, history.history.sumOf { it.logs.size })
                }
            }
        }
        assertEquals(1707, count)
    }
}

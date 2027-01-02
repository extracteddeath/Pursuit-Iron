package iron.shared

import java.io.File
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test

class SharedSekuFitTest {
    @Test fun guidedSaveAndCycleSurviveColdResume() = runBlocking {
        val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()
        val store = MemoryStore()
        val authored = HandLift("barbell_bench", 4, listOf(7, 9), 2, 165)
        val draft = HandDraft(name = "Guided", guided = true, experience = "advanced").addLift(0, authored)
        SharedEngine(GraalRuntime(), store, today = "2027-01-01").use { engine ->
            engine.start(bundle)
            val guide = engine.handGuidance(draft, 0, "back_squat")
            assertTrue(guide.suggestions.isNotEmpty())
            assertTrue(guide.bands.any { it.direct > 0 })
            val squat = requireNotNull(guide.lift)
            assertEquals("dynamic", squat.method)
            assertTrue(engine.saveHandProgram(draft.addLift(0, squat)) is HandSaved.Saved)
            val view = engine.sekuFit()
            assertEquals("template", view.stage)
            val preview = engine.sekuFit(buildJsonObject {
                put("type", "create"); put("revision", view.revision)
                putJsonObject("config") { put("unit", "kg") }
            })
            assertEquals(30, preview.total)
            val active = engine.sekuFit(buildJsonObject { put("type", "start"); put("revision", preview.revision) })
            val next = engine.sekuFit(buildJsonObject {
                put("type", "log"); put("revision", active.revision)
                put("reps", 10); put("load", 40); put("rir", 2)
            })
            assertEquals(1, next.logged)
            assertTrue(next.restUntil > 0)
        }
        SharedEngine(GraalRuntime(), store, today = "2027-01-02").use { engine ->
            engine.start(bundle)
            val resume = engine.sekuFit()
            assertEquals(2, resume.set?.n)
            assertEquals(authored, engine.handProgramDraft()!!.days.first().lifts.first())
            val undo = engine.sekuFit(buildJsonObject { put("type", "undo"); put("revision", resume.revision) })
            assertEquals(0, undo.logged)
        }
    }
}

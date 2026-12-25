package iron.shared

import java.io.File
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SharedEngineTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()

  private val choices = Json.parseToJsonElement("""
    {"name":"Native","operation":"create_cycle","experience":"intermediate","volumeApproach":"balanced","minutes":60,"barbellCap":2,
     "equipment":["barbell","bench","rack","dumbbell","machine","cable"],"musclePriorities":{},"allowBodyweight":true,
     "allowTricepsOnLower":true,"allowSupersets":false,"includeWarmups":true,"automaticPairing":"none","strengthStyle":"top_backoff",
     "split":"upper_lower","count":4,"phases":[{"phase":"hypertrophy_accumulation","weeks":4}],"anchors":[],"excludedExerciseIds":[]}
  """).jsonObject

  private fun JsonObject.str(key: String) = this[key]?.jsonPrimitive?.content

  @Test
  fun buildsAProgramSavesItAndReopens() = runBlocking {
    val store = MemoryStore()
    SharedEngine(GraalRuntime(), store, today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertTrue(engine.availableMethods.containsAll(listOf("read", "reviewCreatePlan", "acceptPlanSettings", "event")))
      assertEquals(1, store.writes) // the new empty workspace
      val unknown = engine.call("noSuchMethod")
      assertEquals("UNKNOWN_ENGINE_METHOD", unknown.error)

      val screen = engine.call("read").result!!.jsonObject
      val built = engine.call("normalizeBuilderChoices", choices).result!!.jsonObject
      assertEquals("builder_ready", built.str("status"))
      val review = engine.call("reviewCreatePlan", buildJsonObject {
        put("workspaceRevision", screen["workspaceRevision"]!!.jsonPrimitive.int)
        put("operation", "create_cycle")
        for (k in listOf("preferences", "kind", "input", "configuration", "calendar")) built[k]?.let { put(k, it) }
      }).result!!.jsonObject
      assertEquals("operation_review", review.str("status"))
      val writesBefore = store.writes
      val accepted = engine.call("acceptPlanSettings", buildJsonObject {
        put("accepted", true); put("fingerprint", review.str("approvalFingerprint"))
      }).result!!.jsonObject
      assertEquals("transaction_committed", accepted.str("status"))
      assertEquals("the committed plan is saved before the answer returns", writesBefore + 1, store.writes)
    }
    // A fresh engine reopens the saved envelope with the plan in it.
    SharedEngine(GraalRuntime(), store, today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val view = engine.call("read").result!!.jsonObject["view"]!!.jsonObject
      assertEquals(4, view["plan"]!!.jsonObject["weeks"]!!.jsonArray.size)
      assertNotNull(view["nextSession"])
    }
  }

  @Test
  fun refusesATamperedEnvelope() = runBlocking {
    val store = MemoryStore()
    SharedEngine(GraalRuntime(), store, today = "2026-12-14").use { it.start(bundle) }
    store.saved = store.saved!!.replace("\"revision\":0", "\"revision\":5")
    val error = runCatching { SharedEngine(GraalRuntime(), store, today = "2026-12-14").use { it.start(bundle) } }.exceptionOrNull()
    assertTrue(error is SharedEngineException && error.code == "WORKSPACE_INTEGRITY_CONFLICT")
  }

  @Test
  fun aFailedSaveRetiresTheEngine() = runBlocking {
    val store = MemoryStore()
    SharedEngine(GraalRuntime(), store, today = "2026-12-14").use { it.start(bundle) }
    val saved = store.saved
    val failing = object : EnvelopeStore {
      override fun read() = saved
      override fun write(envelope: String) = throw java.io.IOException("disk full")
    }
    SharedEngine(GraalRuntime(), failing, today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val screen = engine.call("read").result!!.jsonObject
      val built = engine.call("normalizeBuilderChoices", choices).result!!.jsonObject
      val review = engine.call("reviewCreatePlan", buildJsonObject {
        put("workspaceRevision", screen["workspaceRevision"]!!.jsonPrimitive.int)
        put("operation", "create_cycle")
        for (k in listOf("preferences", "kind", "input", "configuration", "calendar")) built[k]?.let { put(k, it) }
      }).result!!.jsonObject
      val commit = runCatching {
        engine.call("acceptPlanSettings", buildJsonObject { put("accepted", true); put("fingerprint", review.str("approvalFingerprint")) })
      }.exceptionOrNull()
      assertTrue("a commit that can't be saved is not reported as done", commit is SharedEngineException && commit.code == "ENGINE_SAVE_FAILED")
      assertEquals("ENGINE_SAVE_FAILED", engine.broken)
      val after = runCatching { engine.call("read") }.exceptionOrNull()
      assertTrue(after is SharedEngineException && after.code == "ENGINE_RESTART_REQUIRED")
    }
  }

  @Test
  fun aDeadRuntimeRetiresTheEngine() = runBlocking {
    val store = MemoryStore()
    var alive = true
    val real = GraalRuntime()
    val dying = object : JsRuntime {
      override suspend fun evaluate(script: String): String { check(alive) { "isolate terminated" }; return real.evaluate(script) }
      override fun close() = real.close()
    }
    SharedEngine(dying, store, today = "2026-12-14").use { engine ->
      engine.start(bundle)
      alive = false
      val error = runCatching { engine.call("read") }.exceptionOrNull()
      assertTrue(error is SharedEngineException && error.code == "ENGINE_RUNTIME_FAILED")
      assertEquals("ENGINE_RUNTIME_FAILED", engine.broken)
    }
  }

  @Test
  fun yourStatsBeforeAnyWorkout() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val you = engine.youStats()
      assertNotNull(you)
      assertEquals(0, you!!.workouts)
      assertEquals(null, you.lastWorkoutAt)
      assertEquals(1, you.milestoneTarget)
      assertEquals(0f, you.milestoneProgress)
      assertEquals(null, you.bestE1rm)
    }
  }

  @Test
  fun programDetailForTheProgramBuilt() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertEquals(null, engine.programDetail())
      assertEquals("transaction_committed", engine.call("createPlanFromChoices", choices).result!!.jsonObject.str("status"))
      val d = engine.programDetail()
      assertNotNull(d)
      assertEquals("Block 1 of 1 · week 1 of 4 · Hypertrophy", d!!.subtitle)
      assertEquals(listOf("Overview", "Lifts", "Muscles"), d.tabs)
      assertEquals(4, d.wave.size)
      assertTrue(d.wave.first().current && d.weeks.first().current)
      assertTrue(d.lifts.isNotEmpty() && d.muscles.isNotEmpty())
    }
  }

  /** Changing an answer while the engine works on the last one cancels that question; the engine must live on. */
  @Test
  fun aCancelledQuestionFinishesSavesAndLeavesTheEngineWorking() = runBlocking {
    val store = MemoryStore()
    val calls = mutableListOf<String>()
    val slow = object : JsRuntime {
      override suspend fun evaluate(script: String): String {
        if (script.startsWith("PursuitEngine.open")) return """{"methods":["a"]}"""
        if (!script.startsWith("PursuitEngine.call")) return "loaded"
        val method = script.substringAfter("(\"").substringBefore("\"")
        calls += method
        kotlinx.coroutines.delay(200)
        return """{"result":{"was":"$method"},"saved":"after $method"}"""
      }
      override fun close() {}
    }
    SharedEngine(slow, store, today = "2026-12-14").use { engine ->
      engine.start("")
      val first = kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.Default).launch { engine.call("first") }
      kotlinx.coroutines.delay(80)
      val waiting = kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.Default).launch { engine.call("waiting") }
      kotlinx.coroutines.delay(40)
      waiting.cancel(); first.cancel(); first.join(); waiting.join()
      assertEquals("the started call saved its change", "after first", store.read())
      assertEquals(null, engine.broken)
      assertTrue(engine.call("next").ok)
      assertEquals(listOf("first", "next"), calls)
    }
  }
}

// Pursuit Iron — shared engine bridge.
//
// The engine is the web app's own (rewrite-engine/), bundled into one script.
// A JsRuntime evaluates it on the device; SharedEngine opens the saved
// workspace, calls engine methods by name with JSON and saves every change
// the engine commits before returning the result. Nothing here decides
// training: every number comes from the engine.
package iron.shared

import java.security.SecureRandom
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** A JavaScript engine that evaluates a script whose value is a string or a promise of one. */
interface JsRuntime : AutoCloseable {
  suspend fun evaluate(script: String): String
}

/** Durable storage for the engine's saved workspace envelope. write must be atomic. */
interface EnvelopeStore {
  fun read(): String?
  fun write(envelope: String)
}

/** One engine answer: the result as JSON, or an error code with a message. */
data class EngineResult(val result: JsonElement?, val error: String?, val message: String?) {
  val ok: Boolean get() = error == null
}

class SharedEngineException(val code: String, message: String?) : Exception("$code${message?.let { ": $it" } ?: ""}")

class SharedEngine(
  private val runtime: JsRuntime,
  private val store: EnvelopeStore,
  private val random: SecureRandom = SecureRandom(),
  /** Fixed civil date for tests (YYYY-MM-DD); null uses the device clock. */
  private val today: String? = null,
) : AutoCloseable {
  private val mutex = Mutex()
  private var methods: List<String> = emptyList()
  val availableMethods: List<String> get() = methods

  /** Loads the bundle and opens the saved workspace (a new empty one when nothing is saved). */
  suspend fun start(bundle: String) = mutex.withLock {
    runtime.evaluate("$bundle\n;'loaded'")
    val saved = store.read()
    val answer = parse(runtime.evaluate("PursuitEngine.open(${literal(saved)}, ${literal(entropy())}, ${literal(today)})"))
    answer.error()?.let { throw SharedEngineException(it, answer.message()) }
    answer["saved"]?.jsonPrimitive?.contentOrNull?.let { store.write(it) }
    methods = answer["methods"]?.jsonArray?.map { it.jsonPrimitive.content } ?: emptyList()
  }

  /** Calls one engine method. A committed change is saved before this returns. */
  suspend fun call(method: String, arg: JsonElement? = null): EngineResult = mutex.withLock {
    val answer = parse(runtime.evaluate(
      "PursuitEngine.call(${literal(method)}, ${literal(arg?.toString())}, ${literal(entropy())})"))
    answer["saved"]?.jsonPrimitive?.contentOrNull?.let { store.write(it) }
    EngineResult(answer["result"], answer.error(), answer.message())
  }

  override fun close() = runtime.close()

  private fun entropy(): String {
    val bytes = ByteArray(32)
    random.nextBytes(bytes)
    return bytes.joinToString("") { "%02x".format(it) }
  }

  private fun parse(text: String): JsonObject =
    runCatching { Json.parseToJsonElement(text).jsonObject }.getOrElse { throw SharedEngineException("ENGINE_ANSWER_UNREADABLE", text.take(200)) }

  private fun JsonObject.error() = this["error"]?.jsonPrimitive?.contentOrNull
  private fun JsonObject.message() = this["message"]?.jsonPrimitive?.contentOrNull

  companion object {
    /** A JavaScript string literal (JSON quoting), or null. */
    fun literal(value: String?): String = if (value == null) "null" else JsonPrimitive(value).toString()
  }
}

// Pursuit Iron — engine/EngineHost.kt
//
// Starts the shared engine once for the app: loads the bundled engine
// (assets/pursuit-engine.js, built from rewrite-engine/ by
// scripts/build-shared-engine.mjs) into SandboxJsRuntime and opens the saved
// workspace. Screens move onto it one at a time (native/ENGINE-MAP.md); until a
// screen does, its preview rules in model/ still drive it.
package io.github.extracteddeath.pursuitiron.engine

import android.content.Context
import iron.shared.SharedEngine
import iron.shared.SharedEngineException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

sealed interface EngineStatus {
  data object Starting : EngineStatus
  data class Ready(val methods: Int) : EngineStatus
  data class Unsupported(val feature: String) : EngineStatus
  data class Failed(val code: String) : EngineStatus
}

object EngineHost {
  private val lock = Mutex()
  private var engine: SharedEngine? = null

  /**
   * The running engine, starting it on first use. A retired engine (runtime
   * died, or a save failed) is closed and replaced by a fresh one opened from
   * the saved envelope. Throws when the device can't run it.
   */
  // Starting takes seconds: a screen that closes meanwhile must not throw it away.
  suspend fun get(context: Context): SharedEngine = lock.withLock { withContext(NonCancellable) {
    engine?.takeIf { it.broken != null }?.let { runCatching { it.close() }; engine = null }
    engine ?: open(context.applicationContext).also { engine = it }
  } }

  private suspend fun open(app: Context): SharedEngine {
    val bundle = app.assets.open("pursuit-engine.js").bufferedReader().use { it.readText() }
    val started = SharedEngine(SandboxJsRuntime.create(app), FileEnvelopeStore(app))
    try { started.start(bundle) } catch (e: Exception) { started.close(); throw e }
    return started
  }

  /** The saved workspace as it stands, for a backup file; null before the engine saved one. */
  suspend fun workspace(context: Context): String? = lock.withLock { withContext(Dispatchers.IO) { FileEnvelopeStore(context.applicationContext).read() } }

  /** Opens another workspace (null: an empty one) in place of the saved one. When it can't be opened, the saved one stays. */
  suspend fun replaceWorkspace(context: Context, envelope: String?): SharedEngine = lock.withLock { withContext(NonCancellable) {
    val app = context.applicationContext
    val store = FileEnvelopeStore(app)
    val before = store.read()
    engine?.let { runCatching { it.close() } }; engine = null
    fun put(text: String?) = if (text == null) store.clear() else store.write(text)
    try { put(envelope); open(app).also { engine = it } } catch (e: Exception) { put(before); throw e }
  } }

  suspend fun start(context: Context): EngineStatus = try {
    EngineStatus.Ready(get(context).availableMethods.size)
  } catch (e: UnsupportedEngineException) {
    EngineStatus.Unsupported(e.feature)
  } catch (e: SharedEngineException) {
    EngineStatus.Failed(e.code)
  } catch (e: Exception) {
    EngineStatus.Failed(e.javaClass.simpleName)
  }
}

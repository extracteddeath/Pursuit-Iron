// Pursuit Iron — engine/FileEnvelopeStore.kt
//
// The shared engine's saved workspace: one file in app storage, written
// atomically (AtomicFile) before the engine's answer reaches the screen. The
// content is the web app's own envelope, so it can move between the two.
package io.github.extracteddeath.pursuitiron.engine

import android.content.Context
import android.util.AtomicFile
import iron.shared.EnvelopeStore
import java.io.File

class FileEnvelopeStore(context: Context) : EnvelopeStore {
  private val file = AtomicFile(File(context.filesDir, "engine-workspace.json"))

  override fun read(): String? = if (file.baseFile.exists()) file.readFully().toString(Charsets.UTF_8) else null

  fun clear() = file.delete()

  override fun write(envelope: String) {
    val out = file.startWrite()
    try {
      out.write(envelope.toByteArray(Charsets.UTF_8))
      file.finishWrite(out)
    } catch (e: Exception) {
      file.failWrite(out)
      throw e
    }
  }
}

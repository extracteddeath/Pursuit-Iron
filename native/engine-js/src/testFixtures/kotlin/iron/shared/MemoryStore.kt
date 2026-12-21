package iron.shared

/** EnvelopeStore in memory, for tests. */
class MemoryStore : EnvelopeStore {
  var saved: String? = null
  var writes = 0
  override fun read() = saved
  override fun write(envelope: String) { saved = envelope; writes++ }
}

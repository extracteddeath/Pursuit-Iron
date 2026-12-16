package iron.portable

import java.io.RandomAccessFile
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.util.concurrent.ConcurrentHashMap

// JVM file-backed acknowledgement port. All cooperating writers must use
// this lock protocol. Atomic rename is mandatory; no unsafe fallback.
class FileAlarmAcknowledgements(directory: Path) : AlarmAcknowledgements {
    private val root = Files.createDirectories(directory).toRealPath()
    private val record = root.resolve("alarm-ack")
    private val lock = root.resolve("alarm-ack.lock")
    companion object {
        private val monitors = ConcurrentHashMap<Path, Any>()
    }
    private fun <T> locked(block: () -> T): T = synchronized(monitors.computeIfAbsent(root) { Any() }) {
        RandomAccessFile(lock.toFile(), "rw").use { file ->
            file.channel.lock().use { block() }
        }
    }
    private fun readRecord(): String? {
        if (!Files.exists(record)) return null
        require(Files.size(record) in 1..65536) { "Invalid acknowledgement record" }
        return Files.readString(record).also { require(it.isNotBlank()) }
    }
    override fun read(): String? = locked { readRecord() }
    override fun compareAndSwap(expected: String?, next: String): Boolean = locked {
        require(next.isNotBlank() && next.toByteArray(Charsets.UTF_8).size <= 65536)
        if (readRecord() != expected) return@locked false
        val temp = Files.createTempFile(root, "alarm-ack-", ".tmp")
        try {
            RandomAccessFile(temp.toFile(), "rw").use {
                it.write(next.toByteArray(Charsets.UTF_8))
                it.fd.sync()
            }
            Files.move(temp, record, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING)
            true
        } finally {
            Files.deleteIfExists(temp)
        }
    }
}

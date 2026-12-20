package iron.portable

import java.io.RandomAccessFile
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.util.concurrent.ConcurrentHashMap
import java.security.MessageDigest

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
    private fun digest(payload: String): String = MessageDigest.getInstance("SHA-256")
        .digest(payload.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it.toInt() and 255) }
    // Versioned integrity envelope detects accidental nonempty corruption; not authentication.
    private fun encode(payload: String): String = "iron-alarm-ack-v1\n${digest(payload)}\n$payload"
    private fun readRecord(): String? {
        if (Files.notExists(record)) return null
        require(Files.size(record) in 1..65619) { "Invalid acknowledgement record" }
        val fields = Charsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(Files.readAllBytes(record))).toString().split('\n', limit = 3)
        require(fields.size == 3 && fields[0] == "iron-alarm-ack-v1") { "Invalid acknowledgement envelope" }
        val payload = fields[2]
        require(payload.isNotBlank() && payload.toByteArray(Charsets.UTF_8).size <= 65536 &&
            fields[1] == digest(payload)) { "Invalid acknowledgement integrity" }
        return payload
    }
    override fun read(): String? = locked { readRecord() }
    override fun compareAndSwap(expected: String?, next: String): Boolean = locked {
        validateGeneration(next)
        if (readRecord() != expected) return@locked false
        persist(next)
        true
    }

    // Call on callback and cold startup. The committed workout is the durable
    // source of pending work. Read it under the delivery lock, never from the
    // callback. The caller must serialize workout edits with this operation.
    // Neither callback may re-enter this store. Use the generation as a stable
    // notification key so a retry after a crash replaces the same notification.
    fun deliverDue(callbackGeneration: String?, replay: () -> Pair<AlarmIntent?, ClockSample>,
                   postOrReplace: (String) -> Boolean): AlarmDelivery = locked {
        val previous = readRecord()
        val (current, now) = replay()
        val due = reconcileAlarm(current, null, previous, now).due
            ?: return@locked AlarmDelivery.NO_ACTION
        if (callbackGeneration != null && callbackGeneration != due)
            return@locked AlarmDelivery.NO_ACTION
        validateGeneration(due)
        if (!postOrReplace(due)) return@locked AlarmDelivery.RETRY
        persist(due)
        AlarmDelivery.ACCEPTED
    }

    private fun validateGeneration(next: String) {
        require(next.isNotBlank() && next.length <= 65536 &&
            Charsets.UTF_8.newEncoder().canEncode(next) && next.toByteArray(Charsets.UTF_8).size <= 65536)
    }

    private fun persist(next: String) {
        val temp = Files.createTempFile(root, "alarm-ack-", ".tmp")
        try {
            RandomAccessFile(temp.toFile(), "rw").use {
                it.write(encode(next).toByteArray(Charsets.UTF_8))
                it.fd.sync()
            }
            Files.move(temp, record, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING)
        } finally {
            Files.deleteIfExists(temp)
        }
    }
}

enum class AlarmDelivery { NO_ACTION, RETRY, ACCEPTED }

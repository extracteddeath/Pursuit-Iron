package iron.portable

import java.nio.file.Files
import java.util.concurrent.Executors
import java.util.concurrent.CountDownLatch

fun testFileAlarmAcknowledgements() {
    val root = Files.createTempDirectory("iron-native-ack")
    try {
        val a = FileAlarmAcknowledgements(root)
        val b = FileAlarmAcknowledgements(root)
        check(a.read() == null)
        val alarm = AlarmIntent("generation-a", RestAnchor("boot-a", 1000, 60000))
        val due = ClockSample("boot-a", 61000)
        val pool = Executors.newFixedThreadPool(2)
        try {
            val start = CountDownLatch(1)
            val results = listOf(a,b).map { store -> pool.submit<Boolean> {
                start.await()
                claimDueAlarm(alarm, alarm.generation, due, store)
            } }
            start.countDown()
            check(results.count { it.get() } == 1)
        } finally { pool.shutdownNow() }
        val cold = FileAlarmAcknowledgements(root)
        check(cold.read() == alarm.generation)
        check(!claimDueAlarm(alarm, alarm.generation, due, cold))
        check(!cold.compareAndSwap(null, "wrong"))
        check(cold.compareAndSwap(alarm.generation, "generation-b"))
        check(FileAlarmAcknowledgements(root).read() == "generation-b")
        Files.writeString(root.resolve("alarm-ack"), "")
        check(runCatching { cold.read() }.isFailure)
        println("IRON_NATIVE_FILE_ACK 8/8")
        val record = root.resolve("alarm-ack")
        Files.delete(record)
        val unicode = "generation-α\nsecond-line"
        check(cold.compareAndSwap(null, unicode) && FileAlarmAcknowledgements(root).read() == unicode)
        val valid = Files.readString(record)
        val corruptions = listOf("generation-forged", valid.dropLast(1) + "X", valid.replace("iron-alarm-ack-v1", "iron-alarm-ack-v2"), valid.substringBeforeLast("\n"))
        for (corrupt in corruptions) {
            Files.writeString(record, corrupt)
            check(runCatching { cold.read() }.isFailure)
            check(runCatching { cold.compareAndSwap(null, "replacement") }.isFailure)
            check(Files.readString(record) == corrupt)
        }
        Files.writeString(record, valid)
        check(cold.read() == unicode)
        println("IRON_NATIVE_FILE_ACK_INTEGRITY 6/6")
    } finally { root.toFile().deleteRecursively() }
}

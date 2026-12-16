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
    } finally { root.toFile().deleteRecursively() }
}

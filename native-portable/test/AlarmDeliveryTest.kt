package iron.portable

import java.nio.file.Files
import java.nio.file.Path
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

private val intent = AlarmIntent("rest-α", RestAnchor("boot", 100, 500))
private val now = ClockSample("boot", 600)

// Model an external notification service with a persistent keyed replacement.
private fun post(root: Path, key: String): Boolean {
    check(key == intent.generation)
    Files.writeString(root.resolve("notification-$key"), "visible")
    return true
}

fun crashDelivery(path: String) {
    val root = Path.of(path)
    FileAlarmAcknowledgements(root).deliverDue(intent.generation, { intent to now }) {
        post(root, it)
        Runtime.getRuntime().halt(73)
        false
    }
    error("Expected process death during delivery")
}

fun testAlarmDelivery() {
    val root = Files.createTempDirectory("iron-delivery")
    try {
        val store = FileAlarmAcknowledgements(root)
        val key = intent.generation
        val replay = { intent to now }
        check(store.compareAndSwap(null, "prior"))
        fun ignored(callback: String?, alarm: AlarmIntent?, clock: ClockSample) =
            store.deliverDue(callback, { alarm to clock }) { error("unexpected post") } == AlarmDelivery.NO_ACTION
        check(ignored("stale", intent, now))
        check(ignored(null, null, now))
        check(ignored(key, intent, now.copy(elapsedMs = 599)))
        check(ignored(null, intent, now.copy(bootId = "changed")))
        check(store.deliverDue(key, replay) { false } == AlarmDelivery.RETRY && store.read() == "prior")
        val failure = IllegalStateException("publisher unavailable")
        check(runCatching { store.deliverDue(null, replay) { throw failure } }.exceptionOrNull() === failure &&
            store.read() == "prior")
        val child = ProcessBuilder(Path.of(System.getProperty("java.home"), "bin", "java").toString(),
            "-cp", System.getProperty("java.class.path"), "iron.portable.RestProjectionTestKt",
            "--crash-delivery", root.toString()).inheritIO().start()
        try {
            check(child.waitFor(15, TimeUnit.SECONDS) && child.exitValue() == 73 &&
                Files.exists(root.resolve("notification-$key")) && store.read() == "prior")
        } finally { child.destroyForcibly() }
        check(FileAlarmAcknowledgements(root).deliverDue(null, replay) { post(root, it) } == AlarmDelivery.ACCEPTED &&
            root.toFile().listFiles()!!.count { it.name.startsWith("notification-") } == 1 && store.read() == key)
        check(ignored(key, intent, now))
        val pool = Executors.newFixedThreadPool(4)
        try {
            val start = CountDownLatch(1)
            val posts = AtomicInteger()
            val results = List(4) { pool.submit<AlarmDelivery> {
                start.await()
                FileAlarmAcknowledgements(root).deliverDue(null, { intent.copy(generation = "new") to now }) {
                    posts.incrementAndGet()
                    true
                }
            } }
            start.countDown()
            check(results.map { it.get(10, TimeUnit.SECONDS) }.count { it == AlarmDelivery.ACCEPTED } == 1 &&
                posts.get() == 1 && store.read() == "new")
        } finally { pool.shutdownNow() }
        check(runCatching { ignored(null, intent.copy(generation = "x".repeat(65537)), now) }
            .exceptionOrNull() is IllegalArgumentException)
        Files.writeString(root.resolve("alarm-ack"), "corrupt")
        check(runCatching { ignored(null, intent, now) }.exceptionOrNull() is IllegalArgumentException)
        println("IRON_NATIVE_ALARM_DELIVERY 12/12")
    } finally { root.toFile().deleteRecursively() }
}

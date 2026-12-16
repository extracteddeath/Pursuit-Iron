package iron.portable
import java.nio.file.Files
import java.nio.file.Path

fun testSharedReplayEnvelope(path: String) {
    val lines = Files.readAllLines(Path.of(path))
    check(lines.first() == "iron-replay-envelope-tsv-v1")
    val names = mutableSetOf<String>()
    for (line in lines.drop(1)) {
        val f = line.split('\t', limit = 9)
        check(f.size == 9 && names.add(f[0]))
        val events = if (f[8].isEmpty()) emptyList() else f[8].split(';').map {
            val e = it.split('|'); check(e.size == 5)
            ReplayEventEnvelope(e[0], e[1], e[2], e[3].toLong(), e[4].toLong())
        }
        val snapshot = ReplayEnvelope(f[1], f[2].toLong(), f[3].toLong(), f[4].toLong(), f[5], events)
        val actual = validateReplayEnvelope(snapshot, f[6].toLong())
        val reason = when(actual) {
            is ReplayEnvelopeResult.Ready -> "ready"
            is ReplayEnvelopeResult.Refused -> actual.reason
        }
        check(reason == f[7]) { "Replay envelope mismatch ${f[0]}: $actual" }
    }
    check(names == setOf("issued","completed","paused","recovered","finished","duplicate","stale-revision",
        "wrong-workout","rollback","post-finish","revision-mismatch","last-event-mismatch","status-mismatch","unsupported"))
    println("IRON_NATIVE_SHARED_REPLAY_ENVELOPE ${names.size}/${names.size}")
}

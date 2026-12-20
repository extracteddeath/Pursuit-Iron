package iron.portable

import java.nio.file.Files
import java.nio.file.Path

// Narrow test-only transport. Actual web-generated identities are opaque;
// this does not claim native JSON validation or native workout reduction.
fun testSharedRestReplay(path: String) {
    val lines = Files.readAllLines(Path.of(path))
    check(lines.first() == "iron-rest-replay-tsv-v1")
    val names = mutableSetOf<String>()
    for (line in lines.drop(1)) {
        val f = line.split('\t')
        check(f.size == 15 && names.add(f[0])) { "Invalid fixture: ${f[0]}" }
        fun nullable(i: Int) = f[i].takeUnless { it == "-" }
        fun intent(i: Int): AlarmIntent? {
            val id = nullable(i) ?: return null.also { check(f.subList(i, i+4).all { it == "-" }) }
            return AlarmIntent(id, RestAnchor(f[i+1], f[i+2].toLong(), f[i+3].toLong()))
        }
        val now = ClockSample(f[10], f[11].toLong())
        val result = reconcileAlarm(intent(1), intent(5), nullable(9), now)
        check(result.cancel == nullable(12) && result.schedule?.generation == nullable(13) &&
            result.due == nullable(14)) { "Parity mismatch ${f[0]}: $result" }
    }
    check(names == setOf("pending","retained","wall-rollback","boundary-due","late-acknowledged",
        "reboot","monotonic-rollback","corrupt-retained","paused","reviewed-recovery","recovered-due","reanchored-retained","reanchored-due"))
    println("IRON_NATIVE_SHARED_REST_REPLAY ${names.size}/${names.size}")
}

package iron.portable
import java.nio.file.Files
import java.nio.file.Path

fun testSharedDurationReplay(path: String) {
    val lines = Files.readAllLines(Path.of(path))
    check(lines.first() == "iron-duration-replay-tsv-v1")
    val names = mutableSetOf<String>()
    for (line in lines.drop(1)) {
        val f = line.split('\t', limit = 7)
        check(f.size == 7 && names.add(f[0]))
        val events = if (f[6].isEmpty()) emptyList() else f[6].split(',').map {
            val e = it.split(':'); check(e.size == 2); DurationEvent(e[0], e[1].toLong())
        }
        val expected = if (f[3] == "-") null else WorkoutDuration(f[3].toLong(), f[4].toBooleanStrict(), f[5].toBooleanStrict())
        val actual = projectWorkoutDuration(f[1].toLong(), events, f[2].toLong())
        check(actual == expected) { "Duration parity mismatch ${f[0]}: $actual != $expected" }
    }
    check(names == setOf("empty","running","paused","resumed","recovery-gap","paused-recovery","reset-incomplete","reset-paused","finished","nonmonotonic","duplicate-pause","resume-without-pause"))
    println("IRON_NATIVE_SHARED_DURATION_REPLAY ${names.size}/${names.size}")
}

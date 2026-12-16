package iron.portable
import java.nio.file.Files
import java.nio.file.Path
import java.net.URLDecoder
import java.nio.charset.StandardCharsets

fun testSharedSetReplay(path: String) {
    val lines = Files.readAllLines(Path.of(path))
    check(lines.first() == "iron-ordinary-set-replay-tsv-v1")
    fun decode(s: String) = URLDecoder.decode(s, StandardCharsets.UTF_8)
    fun opt(s: String) = if(s == "~") null else decode(s)
    fun actual(s: String): SetActual? {
        if (s == "~") return null
        val a = s.split(',')
        check(a.size == 5)
        return SetActual(a[0].toLong(),a[1].toInt(),a[2].takeUnless { it=="~" }?.toInt(),decode(a[3]),opt(a[4]))
    }
    val names = mutableSetOf<String>()
    for (line in lines.drop(1)) {
        val f = line.split('\t',limit=10)
        check(f.size==10 && names.add(f[0]))
        val issued = f[6].split(';').map { val v=it.split('|'); OrdinaryIssuedRow(decode(v[0]),decode(v[1])) }
        val events = if(f[7].isEmpty()) emptyList() else f[7].split(';').map {
            val e=it.split('|'); check(e.size==9)
            OrdinarySetEvent(ReplayEventEnvelope(decode(e[0]),decode(e[1]),decode(e[2]),e[3].toLong(),e[4].toLong()),
                opt(e[5]),actual(e[6]),actual(e[7]),opt(e[8]))
        }
        val snapshot = ReplayEnvelope(decode(f[1]),f[2].toLong(),f[3].toLong(),f[4].toLong(),f[5],events.map { it.envelope })
        val result = replayOrdinarySets(snapshot,issued,events)
        if(f[8]=="ready") {
            check(result is OrdinarySetResult.Ready) { "Set replay ${f[0]}: $result" }
            val expected = f[9].split(';').map {
                val v=it.split('|'); OrdinarySetRow(issued.first { r -> r.id==decode(v[0]) },v[1],actual(v[2]),v[3].takeUnless { x -> x=="~" }?.toLong())
            }
            check(result.rows==expected) { "Set projection mismatch ${f[0]}: $result" }
        } else check(result==OrdinarySetResult.Refused(f[8])) { "Set refusal mismatch ${f[0]}: $result" }
    }
    check(names == setOf("issued","completed","edited","skipped","undo-skip","undo-complete","recompleted","finished",
        "corrected","undo-correction","wrong-unit","invalid-effort","duplicate-completion","undo-pending","edit-pending",
        "premature-finish","stale-correction","wrong-undo-correction","unchanged-correction","all-skipped"))
    println("IRON_NATIVE_SHARED_ORDINARY_SET_REPLAY ${names.size}/${names.size}")
}

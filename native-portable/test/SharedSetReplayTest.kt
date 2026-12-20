package iron.portable
import java.nio.file.Files
import java.nio.file.Path
import java.net.URLDecoder
import java.nio.charset.StandardCharsets

fun testSharedSetReplay(path: String) {
    val lines = Files.readAllLines(Path.of(path))
    check(lines.first() == "iron-ordinary-set-replay-tsv-v3")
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
        val f = line.split('\t',limit=12)
        check(f.size==12 && names.add(f[0]))
        val issued = f[6].split(';').map { val v=it.split('|'); OrdinaryIssuedRow(decode(v[0]),decode(v[1]),decode(v[2]),v[3].toInt(),v[4].toLong(),v[5].toInt(),v[6].takeUnless { x -> x=="~" }?.toInt(),v[7].toInt()) }
        val events = if(f[7].isEmpty()) emptyList() else f[7].split(';').map {
            val e=it.split('|'); check(e.size==16)
            OrdinarySetEvent(ReplayEventEnvelope(decode(e[0]),decode(e[1]),decode(e[2]),e[3].toLong(),e[4].toLong()),
                opt(e[5]),actual(e[6]),actual(e[7]),opt(e[8]),opt(e[9]),e[10].takeUnless { x -> x=="~" }?.toLong(),e[11].takeUnless { x -> x=="~" }?.toLong(),e[12].takeUnless { x -> x=="~" }?.toInt(),opt(e[13]),opt(e[14]),
                if(e[15]=="~") null else e[15].split(',').let { q ->
                    check(q.size==13)
                    OrdinaryRecovery(decode(q[0]),decode(q[1]),decode(q[2]),q[3].toLong(),q[4].toLong(),
                        q[5].toLong(),opt(q[6]),q[7].toLong(),q[8].toBooleanStrict(),decode(q[9]),decode(q[10]),
                        q[11].toLong(),q[12].toBooleanStrict())
                })
        }
        val snapshot = ReplayEnvelope(decode(f[1]),f[2].toLong(),f[3].toLong(),f[4].toLong(),f[5],events.map { it.envelope })
        val result = replayOrdinarySets(snapshot,issued,events)
        if(f[8]=="ready") {
            check(result is OrdinarySetResult.Ready) { "Set replay ${f[0]}: $result" }
            val expected = f[9].split(';').map {
                val v=it.split('|'); OrdinarySetRow(issued.first { r -> r.id==decode(v[0]) },v[1],actual(v[2]),v[3].takeUnless { x -> x=="~" }?.toLong())
            }
            check(result.rows==expected) { "Set projection mismatch ${f[0]}: $result" }
            val timer = if(f[10]=="~") null else f[10].split('|').let { v -> OrdinaryRestTimer(decode(v[0]),v[1].toLong(),v[2].toLong(),
                if(v[3]=="~") null else OrdinaryRestControl(v[3].toLong(),v[4].takeUnless { it=="~" }?.toLong(),v[5].toLong())) }
            check(result.timer==timer) { "Timer projection mismatch ${f[0]}: $result" }
            val cores = if(f[11].isEmpty()) emptyList() else f[11].split(';').map { raw ->
                val v=raw.split('|'); OrdinaryReceiptCore(decode(v[0]),decode(v[1]),v[2].toLong(),v[3].toLong(),v[4].split(':').map { rawSet ->
                    val a=rawSet.split(','); OrdinaryReceiptSet(a[0].toInt(),a[1],a[2].takeUnless { it=="~" }?.toLong(),a[3].takeUnless { it=="~" }?.toInt(),a[4].takeUnless { it=="~" }?.toInt())
                })
            }
            check(result.receiptCores==cores) { "Receipt core mismatch ${f[0]}: $result" }
        } else check(result==OrdinarySetResult.Refused(f[8])) { "Set refusal mismatch ${f[0]}: $result" }
    }
    check(names == setOf("issued","completed","edited","skipped","undo-skip","undo-complete","recompleted","finished",
        "corrected","undo-correction","wrong-unit","invalid-effort","duplicate-completion","undo-pending","edit-pending",
        "premature-finish","stale-correction","wrong-undo-correction","unchanged-correction","all-skipped","second-completion","undo-non-source","undo-source","adjust-rest","stale-adjust","dismiss-rest","stale-dismiss","zero-adjust","controlled-pause","controlled-resume","controlled-restart","controlled-adjust","controlled-dismiss","stale-control","double-pause","resume-running","controlled-stale-adjust","recovered-running","recovered-paused","recovery-dismiss","recovery-forged"))
    println("IRON_NATIVE_SHARED_ORDINARY_SET_REPLAY ${names.size}/${names.size}")
}

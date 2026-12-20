package iron.portable
import java.nio.file.Files
import java.nio.file.Path
import java.net.URLDecoder
import java.nio.charset.StandardCharsets

fun testSharedPairReplay(path: String) {
    val lines = Files.readAllLines(Path.of(path))
    check(lines.first()=="iron-paired-set-replay-tsv-v4")
    fun dec(s: String) = URLDecoder.decode(s,StandardCharsets.UTF_8)
    fun nullable(s: String) = s.takeUnless { it=="~" }?.let { dec(it) }
    val names=mutableSetOf<String>()
    for(line in lines.drop(1)) {
        val f=line.split('\t',limit=14)
        check(f.size==14 && names.add(f[0]))
        val issued=f[6].split(';').map { raw -> val v=raw.split('|')
            OrdinaryIssuedRow(dec(v[0]),v[1],dec(v[2]),v[3].toInt(),5000,10,2,v[4].toInt(),v[5].takeUnless { it=="~" }?.toInt(),v[6].toBooleanStrict()) }
        val pair=if(f[7]=="~") null else f[7].split('|').let { v -> OrdinaryPair(v[0],v[1],v[2],v[3],v[4].takeUnless { it=="~" }?.toInt()) }
        val events=if(f[8].isEmpty()) emptyList() else f[8].split(';').map { raw ->
            val v=raw.split('|')
            OrdinarySetEvent(ReplayEventEnvelope(v[0],v[1],f[1],v[2].toLong(),v[3].toLong()),
                nullable(v[4]),if(v[1]=="complete") SetActual(5000,10,2,"lb") else null,
                recovery=if(v[5]=="~") null else v[5].split(',').let { q ->
                    check(q.size==13)
                    OrdinaryRecovery(dec(q[0]),dec(q[1]),dec(q[2]),q[3].toLong(),q[4].toLong(),
                        q[5].toLong(),nullable(q[6]),q[7].toLong(),q[8].toBooleanStrict(),dec(q[9]),
                        dec(q[10]),q[11].toLong(),q[12].toBooleanStrict())
                },livePairChange=if(v[6]=="~") null else v[6].split(',').let { q -> OrdinaryLivePairChange(dec(q[0]),dec(q[1]),q[2].toBooleanStrict(),nullable(q[3]),nullable(q[4]),nullable(q[5])) })
        }
        val snapshot=ReplayEnvelope(f[1],f[2].toLong(),f[3].toLong(),f[4].toLong(),f[5],events.map { it.envelope })
        val result=replayOrdinarySets(snapshot,issued,events,listOfNotNull(pair),f[12].toBooleanStrict())
        if(f[9]=="ready") {
            check(result is OrdinarySetResult.Ready) { "Pair replay ${f[0]}: $result" }
            check(result.rows.map { it.status }==f[10].split(',')) { "Pair rows ${f[0]}" }
            val expectedGroups=if(f[13]=="~") emptyList() else f[13].split(';').map { it.split('|').map(::dec) }
            check(result.executionGroups.map { g ->
                listOf(g.pair.id,g.pair.kind,g.pair.firstSlot,g.pair.secondSlot)+g.rowIds
            }==expectedGroups) { "Pair membership and order ${f[0]}" }
            val timer=if(f[11]=="~") null else f[11].split('|').let { v ->
                OrdinaryRestTimer(dec(v[0]),v[1].toLong(),v[2].toLong(),executionGroupId=nullable(v[3]),nextRowId=nullable(v[4]))
            }
            check(result.timer==timer) { "Pair timer ${f[0]}: $result vs $timer" }
        } else check(result==OrdinarySetResult.Refused(f[9])) { "Pair refusal ${f[0]}: $result" }
    }
    check(names==setOf("alternating-start","alternating-a","alternating-b","alternating-next-a","alternating-skip",
        "alternating-wrong-order","alternating-outside","alternating-wrong-undo","alternating-undo",
        "sequence-start","sequence-a","sequence-unequal","sequence-wrong-order","sequence-cross","alternating-recovery","alternating-recovery-skip","alternating-recovery-complete","alternating-recovery-undo","sequence-recovery","sequence-recovery-cross","pair-recovery-dismiss-refused","pair-recovery-forged-refused","live-a-long-add","live-a-long-first","live-a-long-tail","live-a-long-tail-skip","live-a-long-tail-undo","live-a-long-recovered","live-b-long-add","live-b-long-tail","live-b-long-last","live-add-unapproved","live-add-started-refused","live-add-unauthorized",
        "live-convert-order", "live-convert-first", "live-convert-wrong", "live-convert-back", "live-back-first", "live-undo-convert", "live-remove", "live-unpaired-first", "live-undo-remove", "live-restored-first", "live-undo-add", "live-direct-order", "live-protected-issued", "live-protected-started", "live-unchanged", "live-stale-group", "live-unauthorized-convert", "live-stale-undo", "live-wrong-scope", "live-repeat-undo", "live-late-undo"))
    println("IRON_NATIVE_SHARED_PAIRED_SET_REPLAY ${names.size}/${names.size}")
}

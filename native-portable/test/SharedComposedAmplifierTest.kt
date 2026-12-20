package iron.portable
import java.nio.file.Files
import java.nio.file.Path
import java.net.URLDecoder
import java.nio.charset.StandardCharsets

fun testSharedComposedAmplifier(path: String) {
    val lines=Files.readAllLines(Path.of(path))
    check(lines.first()=="iron-composed-amplifier-tsv-v2")
    fun dec(s:String)=URLDecoder.decode(s,StandardCharsets.UTF_8)
    fun opt(s:String)=s.takeUnless { it=="~" }?.let { dec(it) }
    fun actual(s:String):SetActual? {
        if(s=="~") return null
        val a=s.split(',')
        return SetActual(a[0].toLong(),a[1].toInt(),a[2].takeUnless { it=="~" }?.toInt(),a[3],opt(a[4]))
    }
    val names=mutableSetOf<String>()
    for(line in lines.drop(1)) {
        val f=line.split('\t',limit=14)
        check(f.size==14 && names.add(f[0]))
        val issued=f[6].split(';').map { raw -> val a=raw.split('|')
            OrdinaryIssuedRow(dec(a[0]),"lb",dec(a[1]),a[2].toInt(),5000,10,2,90) }
        val plans=f[2].split(';').associate { raw -> val a=raw.split('|')
            dec(a[0]) to PlannedSlot(a[1],a[2].split(',').map { it.toLong() }) }
        val pairs=if(f[3]=="~") emptyList() else listOf(OrdinaryPair("seq","ordered_sequence","amp","other",null))
        val events=if(f[7].isEmpty()) emptyList() else f[7].split(';').map { raw -> val a=raw.split('|')
            PlannedWorkoutEvent(OrdinarySetEvent(ReplayEventEnvelope(dec(a[0]),a[1],f[1],a[2].toLong(),a[3].toLong()),opt(a[4]),actual(a[5]),recovery=if(a[7]=="~") null else a[7].split(',').let { q ->
                    check(q.size==13)
                    OrdinaryRecovery(dec(q[0]),dec(q[1]),dec(q[2]),q[3].toLong(),q[4].toLong(),
                        q[5].toLong(),opt(q[6]),q[7].toLong(),q[8].toBooleanStrict(),dec(q[9]),
                        dec(q[10]),q[11].toLong(),q[12].toBooleanStrict())
                }),a[6].toBooleanStrict()) }
        val snapshot=ReplayEnvelope(f[1],1000,f[4].toLong(),f[5].toLong(),f[8],events.map { it.event.envelope })
        val result=replayComposedAmplifiers(snapshot,issued,plans,pairs,events)
        if(f[9]!="ready") { check(result==ComposedAmplifierResult.Refused(f[9])) { f[0]+": "+result };continue }
        check(result is ComposedAmplifierResult.Ready) { f[0]+": "+result }
        val resolutions=if(f[10].isEmpty()) emptyMap() else f[10].split(';').associate { val a=it.split('|');dec(a[0]) to a[1] }
        check(result.resolutions==resolutions) { f[0]+": resolution" }
        val rows=f[11].split(';').mapIndexed { i,raw -> val a=raw.split('|')
            OrdinarySetRow(issued[i],a[0],actual(a[1]),a[2].takeUnless { it=="~" }?.toLong()) }
        check(result.rows==rows) { f[0]+": rows" }
        val ext=if(f[12].isEmpty()) emptyList() else f[12].split(';').map { raw -> val a=raw.split('|')
            ComposedExtension(dec(a[0]),AmplifierStage(a[1].toInt(),a[2].toInt(),a[3].toInt(),a[4].toInt(),a[5].toLong(),a[6],
                a[7],actual(a[8]),a[9].takeUnless { it=="~" }?.toLong(),opt(a[10]))) }
        check(result.extensions==ext) { f[0]+": extensions" }
        val timer=if(f[13]=="~") null else f[13].split('|').let { a ->
            OrdinaryRestTimer(dec(a[0]),a[1].toLong(),a[2].toLong(),executionGroupId=opt(a[3]),nextRowId=opt(a[4])) }
        check(result.timer==timer && result.finished==(f[8]=="finished")) { f[0]+": timer/status "+result+" expected "+timer }
    }
    check(names==setOf("multi-issued","multi-trigger","multi-blocked","multi-stop","multi-other","multi-two-protocols","multi-finished",
        "seq-issued","seq-trigger","seq-blocked","seq-stage","seq-stop","seq-cross","seq-finished","seq-undo","seq-recomplete","multi-recovery-trigger","multi-recovery-stop","multi-recovery-stage","multi-recovery-complete","multi-recovery-dismiss-refused","multi-recovery-forged","seq-recovery-trigger","seq-recovery-stop","seq-recovery-cross","seq-recovery-undo","seq-recovery-dismiss-refused","multi-resolved-dismiss"))
    println("IRON_NATIVE_SHARED_COMPOSED_AMPLIFIER "+names.size+"/"+names.size)
}

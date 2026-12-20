package iron.portable
import java.nio.file.Files
import java.nio.file.Path
import java.net.URLDecoder
import java.nio.charset.StandardCharsets

fun testSharedManualAmplifier(path:String) {
    val lines=Files.readAllLines(Path.of(path))
    check(lines.first()=="iron-manual-amplifier-tsv-v2")
    fun dec(s:String)=URLDecoder.decode(s,StandardCharsets.UTF_8)
    fun opt(s:String)=s.takeUnless { it=="~" }?.let { dec(it) }
    fun actual(s:String):SetActual? {
        if(s=="~") return null
        val a=s.split(',')
        return SetActual(a[0].toLong(),a[1].toInt(),a[2].takeUnless { it=="~" }?.toInt(),a[3],opt(a[4]))
    }
    val names=mutableSetOf<String>()
    for(line in lines.drop(1)) {
        val f=line.split('\t',limit=17)
        check(f.size==17 && names.add(f[0]))
        val issued=f[4].split(';').map { raw -> val a=raw.split('|'); OrdinaryIssuedRow(dec(a[0]),"lb","amp",a[1].toInt(),5000,10,2,90) }
        fun decodeEvents(wire:String):List<PlannedWorkoutEvent> = if(wire.isEmpty()) emptyList() else wire.split(';').map { raw -> val a=raw.split('|')
            PlannedWorkoutEvent(OrdinarySetEvent(ReplayEventEnvelope(dec(a[0]),a[1],f[1],a[2].toLong(),a[3].toLong()),opt(a[4]),actual(a[5]),
                recovery=if(a[7]=="~") null else a[7].split(',').let { q ->
                    OrdinaryRecovery(dec(q[0]),dec(q[1]),dec(q[2]),q[3].toLong(),q[4].toLong(),q[5].toLong(),opt(q[6]),
                        q[7].toLong(),q[8].toBooleanStrict(),dec(q[9]),dec(q[10]),q[11].toLong(),q[12].toBooleanStrict())
                }),a[6].toBooleanStrict()) }
        val events=decodeEvents(f[5])
        val snapshot=ReplayEnvelope(f[1],1000,f[2].toLong(),f[3].toLong(),"active",events.map { it.event.envelope })
        val c=f[6].split('|')
        val command=ReplayEventEnvelope(dec(c[0]),"start_manual_amplifier",f[1],c[1].toLong(),c[2].toLong())
        val q=f[7].split('|')
        val p=q[6].split(',')
        val protocol=ManualProtocol(p[0],p[1],p[2],p[3].toInt(),p[4].toInt(),p[5].toInt(),p[6].toInt(),p[7].toBooleanStrict(),
            q[7].split(';').map { raw -> val s=raw.split(',');ManualProtocolStage(s[0].toInt(),s[1].toInt(),s[2].toInt(),s[3].toInt(),s[4].toInt(),s[5].toInt(),s[6]) })
        val a=q[10].split(',')
        val review=ManualActivationReview(q[0],q[1],dec(q[2]),q[3].toLong(),dec(q[4]),dec(q[5]),protocol,q[8],
            q[9].split(',').map { it.toLong() },a[0].toInt(),a[1].toInt(),a[2].toInt(),a[3].toInt(),a[4].toInt())
        if(f[12]!="~") {
            val tail=decodeEvents(f[12])
            val fullEvents=events.map { it.event.envelope }+listOf(command)+tail.map { it.event.envelope }
            val full=ReplayEnvelope(f[1],1000,fullEvents.size.toLong(),fullEvents.last().at,f[13],fullEvents)
            val result=replayManualAmplifierWorkout(full,issued,events,command,c[3].toBooleanStrict(),review,tail)
            if(f[8]!="ready") { check(result==ManualWorkoutResult.Refused(f[8])) { f[0]+": "+result };continue }
            check(result is ManualWorkoutResult.Ready) { f[0]+": "+result }
            val stages=f[9].split(';').map { raw -> val a=raw.split('|')
                AmplifierStage(a[0].toInt(),a[1].toInt(),a[2].toInt(),a[3].toInt(),a[4].toLong(),a[5],
                    a[6],actual(a[7]),a[8].takeUnless { it=="~" }?.toLong(),opt(a[9])) }
            val timer=if(f[10]=="~") null else f[10].split('|').let { a -> OrdinaryRestTimer(dec(a[0]),a[1].toLong(),a[2].toLong()) }
            check(result.stages==stages && result.timer==timer && result.finished==(f[13]=="finished")) { f[0]+": "+result }
            val receipt=if(f[14]=="~") null else f[14].split('|').let { a ->
                OrdinaryReceiptCore(dec(a[0]),a[1],a[2].toLong(),a[3].toLong(),a[4].split(':').map { raw ->
                    val b=raw.split(',');OrdinaryReceiptSet(b[0].toInt(),b[1],b[2].takeUnless { it=="~" }?.toLong(),
                        b[3].takeUnless { it=="~" }?.toInt(),b[4].takeUnless { it=="~" }?.toInt()) })
            }
            check(result.receipt==receipt) { f[0]+": straight receipt "+result }
            val cores=if(f[15].isEmpty()) emptyList() else f[15].split(';').mapIndexed { i,raw -> val a=raw.split('|')
                ManualExtensionReceiptCore(dec(a[0]),dec(a[1]),dec(a[2]),dec(a[3]),a[4],a[5].toBooleanStrict(),stages[i]) }
            check(result.extensionReceipts==cores) { f[0]+": extension receipt "+result }
            check(f[16]=="true")
            continue
        }
        val result=reviewManualActivation(snapshot,issued,events,command,c[3].toBooleanStrict(),review)
        if(f[8]!="ready") { check(result==ManualActivationResult.Refused(f[8])) { f[0]+": "+result };continue }
        check(result is ManualActivationResult.Ready) { f[0]+": "+result }
        val stages=f[9].split(';').map { raw -> val s=raw.split('|');AmplifierStage(s[0].toInt(),s[1].toInt(),s[2].toInt(),s[3].toInt(),s[4].toLong(),s[5]) }
        val t=f[10].split('|')
        check(result.stages==stages && result.timer==OrdinaryRestTimer(dec(t[0]),t[1].toLong(),t[2].toLong())) { f[0]+": "+result }
        check(f[11]=="true")
    }
    check(names==setOf("manual-myo","manual-drop","manual-partials","manual-window-edge","manual-expired","manual-unapproved",
        "manual-stale-review","manual-audit-forged","manual-protocol-forged","manual-high-rir","manual-prefilled","manual-earlier-pain",
        "manual-earlier-skip","manual-no-stock","manual-recovered-old","manual-fresh-after-recovery","manual-wrong-base","manual-stale-command","exec-trigger","exec-stage","exec-full","exec-finish","exec-stop","exec-pain-stop","exec-drop","exec-partial","exec-recover","exec-recover-stop","exec-recover-finish","exec-pending-finish","exec-protect-base","exec-skip","exec-dismiss-refused","exec-forged-recovery"))
    println("IRON_NATIVE_SHARED_MANUAL_AMPLIFIER "+names.size+"/"+names.size)
}

package iron.portable
import java.nio.file.Files
import java.nio.file.Path
import java.net.URLDecoder
import java.nio.charset.StandardCharsets

fun testSharedAmplifierWorkout(path: String) {
    val lines=Files.readAllLines(Path.of(path))
    check(lines.first()=="iron-amplifier-workout-tsv-v1")
    fun dec(s: String)=URLDecoder.decode(s,StandardCharsets.UTF_8)
    fun opt(s: String)=s.takeUnless { it=="~" }?.let { dec(it) }
    fun actual(s: String): SetActual? {
        if(s=="~") return null
        val a=s.split(',')
        return SetActual(a[0].toLong(),a[1].toInt(),a[2].takeUnless { it=="~" }?.toInt(),a[3],opt(a[4]))
    }
    val names=mutableSetOf<String>()
    for(line in lines.drop(1)) {
        val f=line.split('\t',limit=14)
        check(f.size==14 && names.add(f[0]))
        val issued=f[6].split(';').map { raw -> val a=raw.split('|')
            OrdinaryIssuedRow(dec(a[0]),"lb","amp",a[1].toInt(),5000,10,2,90) }
        val events=if(f[7].isEmpty()) emptyList() else f[7].split(';').map { raw -> val a=raw.split('|')
            PlannedWorkoutEvent(OrdinarySetEvent(ReplayEventEnvelope(dec(a[0]),a[1],f[1],a[2].toLong(),a[3].toLong()),
                opt(a[4]),actual(a[5])),a[6].toBooleanStrict()) }
        val snapshot=ReplayEnvelope(f[1],1000,f[4].toLong(),f[5].toLong(),f[8],events.map { it.event.envelope })
        val result=replayPlannedAmplifierWorkout(snapshot,issued,f[2],f[3].split(',').map { it.toLong() },events)
        if(f[9]!="ready") { check(result==PlannedWorkoutResult.Refused(f[9])) { f[0]+": "+result };continue }
        check(result is PlannedWorkoutResult.Ready) { f[0]+": "+result }
        check(result.extensionResolution==opt(f[10])) { f[0]+": resolution "+result }
        val expectedBase=f[11].split(';').mapIndexed { i,raw -> val a=raw.split('|')
            OrdinarySetRow(issued[i],a[0],actual(a[1]),a[2].takeUnless { it=="~" }?.toLong()) }
        check(result.baseRows==expectedBase) { f[0]+": base mismatch" }
        val expectedExt=if(f[12].isEmpty()) emptyList() else f[12].split(';').map { raw -> val a=raw.split('|')
            AmplifierStage(a[0].toInt(),a[1].toInt(),a[2].toInt(),a[3].toInt(),a[4].toLong(),a[5],
                a[6],actual(a[7]),a[8].takeUnless { it=="~" }?.toLong(),opt(a[9])) }
        check(result.stages==expectedExt) { f[0]+": stages mismatch" }
        val timer=if(f[13]=="~") null else f[13].split('|').let { a -> OrdinaryRestTimer(dec(a[0]),a[1].toLong(),a[2].toLong()) }
        check(result.timer==timer && result.finished==(f[8]=="finished")) { f[0]+": timer/status "+result+" expected "+timer }
    }
    check(names==setOf("base-issued","base-first","myo-trigger","myo-interstage","myo-final-rest","myo-finished",
        "myo-athlete-stop","myo-technique-stop","drop-trigger","drop-interstage","drop-final-rest","partial-trigger","partial-final-rest",
        "base-undo","base-recomplete","hold-ordinary-rest","finish-pending-refused","resolved-base-undo-refused",
        "earlier-base-undo-refused","extension-skip-refused"))
    println("IRON_NATIVE_SHARED_AMPLIFIER_WORKOUT "+names.size+"/"+names.size)
}

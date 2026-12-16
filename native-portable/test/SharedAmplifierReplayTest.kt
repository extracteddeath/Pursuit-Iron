package iron.portable
import java.nio.file.Files
import java.nio.file.Path

fun testSharedAmplifierReplay(path: String) {
    val lines=Files.readAllLines(Path.of(path))
    check(lines.first()=="iron-amplifier-replay-tsv-v1")
    fun actual(v: String): SetActual? {
        if(v=="~") return null
        val a=v.split(',')
        check(a.size==5)
        return SetActual(a[0].toLong(),a[1].toInt(),a[2].takeUnless { it=="~" }?.toInt(),
            a[3],a[4].takeUnless { it=="~" })
    }
    val names=mutableSetOf<String>()
    for(line in lines.drop(1)) {
        val f=line.split('\t',limit=10)
        check(f.size==10 && names.add(f[0]))
        val stock=f[3].split(',').map { it.toLong() }
        val bases=f[4].split(';').map { raw -> val b=raw.split('|')
            AmplifierBase(b[0].toInt(),b[1],actual(b[2]),b[3].toBooleanStrict()) }
        val events=if(f[6].isEmpty()) emptyList() else f[6].split(';').map { raw -> val e=raw.split('|')
            AmplifierEvent(e[0].toInt(),e[1],e[2].toLong(),actual(e[3]),e[4].toBooleanStrict()) }
        val result=replayPlannedAmplifier(f[1],f[2],stock,bases,f[5].toLong(),events)
        if(f[7]=="ready") {
            check(result is AmplifierResult.Ready && result.reason==f[8]) { "Amplifier trigger "+f[0]+": "+result }
            val expected=if(f[9].isEmpty()) emptyList() else f[9].split(';').map { raw -> val s=raw.split('|')
                AmplifierStage(s[0].toInt(),s[1].toInt(),s[2].toInt(),s[3].toInt(),s[4].toLong(),s[5],
                    s[6],actual(s[7]),s[8].takeUnless { it=="~" }?.toLong(),s[9].takeUnless { it=="~" }) }
            check(result.stages==expected) { "Amplifier stages "+f[0]+": "+result+" != "+expected }
        } else check(result==AmplifierResult.Refused(f[8])) { "Amplifier refusal "+f[0]+": "+result }
    }
    check(names==setOf("myo-issued","myo-first","myo-full","myo-stop","myo-short-stop","myo-pain-stop",
        "drop-issued","drop-first","drop-full","drop-coarse","drop-no-lower",
        "partial-issued","partial-full","earlier-adverse","earlier-skipped","prefilled","high-rir",
        "unavailable-base","wrong-load","wrong-order"))
    println("IRON_NATIVE_SHARED_AMPLIFIER_REPLAY "+names.size+"/"+names.size)
}

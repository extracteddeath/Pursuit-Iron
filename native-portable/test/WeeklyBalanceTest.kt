package iron.portable
import java.io.File

fun testWeeklyBalance(path:String){
    testBuilderReview()
    val setupCases=File(path+".setups").readLines()
    check(setupCases.size==3)
    for(line in setupCases){
        val (id,alternatives,available,expected)=line.split('\t')
        val exercise=GuidedBuilder.Exercise(id,alternatives.split('|').map{it.split(',').toSet()},false,false,emptySet())
        val gym=GuidedBuilder.Gym(available.split(',').toSet(),BuilderReview.WorkoutRules(1,false,false))
        check(runCatching{gym.confirmSession(listOf(exercise),false)}.isSuccess==expected.toBooleanStrict())
    }
    println("IRON_BUILDER_SETUP_DIFFERENTIAL 3/3 reviewed catalog setups")
    val weeks=File(path).readLines().joinToString("\n").split(Regex("(?m)^W\\t")).drop(1)
    check(weeks.size==6)
    weeks.forEachIndexed { i,raw ->
        val records=raw.trimEnd().lines().drop(1).map{it.split('\t')}
        val days=records.filter{it[0]=="D"}.map{WeeklyBalance.Day(it[1],it[2].toInt(),it[3].toInt(),it[4].toInt(),it[5].toInt(),it[6].toInt())}
        val options=records.filter{it[0]=="O"}
        val slots=options.map{WeeklyBalance.Slot(it[1],it[2],it[3],it[4].toInt(),it[5].toInt(),it[6].toInt(),it[7].toInt(),
            it[8].toInt(),it[9]=="1",if(it[10]=="-")"" else it[10],it[11]=="1",it[12],it[13].toInt())}
        val actual=BuilderReview.balance(BuilderReview.Duration.SIXTY_TO_NINETY,days,slots,emptyList(),emptySet())
        check(actual==options.associate{it[1] to it[14].toInt()}){"Web/Kotlin allocation mismatch in week ${i+1}"}
        check(actual==WeeklyBalance.redistribute(days,slots.reversed()))
        if(i==0)check(days.map{d->slots.filter{it.day==d.id}.sumOf{actual.getValue(it.id)}}==listOf(24,24,20,25,24))
        check(runCatching{WeeklyBalance.redistribute(days,slots+slots.first())}.isFailure)
        check(WeeklyBalance.redistribute(days,slots.map{it.copy(locked=true)})==slots.associate{it.id to it.sets})
    }
    println("IRON_NATIVE_WORKLOAD 6/6 weeks, order, lock and duplicate checks passed")
}

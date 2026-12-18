package iron.portable
import java.io.File

fun testWeeklyBalance(path:String){
    testBuilderReview()
    checkSeededWeeks(File(path+".seeded").readText())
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

private fun checkSeededWeeks(input:String){
    val weeks=input.trimEnd().split("\nWEEK\t")
    val config=weeks.first().split('\t')
    check(config.take(3)==listOf("CONFIG","1729","75") && config[3].isNotBlank())
    val cap=BuilderReview.Duration(config[2].toInt())
    val gym=GuidedBuilder.Gym(config[4].split(',').toSet(),BuilderReview.WorkoutRules(1,false,false),setOf(config[3]))
    val blocks=listOf(
        BuilderReview.Block("strength_accumulation",BuilderReview.Style.STRAIGHT_CURVE),
        BuilderReview.Block("peak",BuilderReview.Style.TOP_BACKOFF))
    val timeline=GuidedBuilder.timeline(blocks.map{GuidedBuilder.Phase(it,2)},BuilderReview.Style.TOP_BACKOFF)
    check(weeks.size==5)
    for((index,week) in weeks.drop(1).withIndex()){
        val number=index+1
        val days=week.split("\nDAY\t")
        val header=days.first().split('\t')
        check(header.first().toInt()==number && days.size==6)
        val ledger=header.last().split(',').associate{
            val (id,actual)=it.split('=')
            id to actual.toInt()
        }
        val segment=timeline.single{number in it.first..it.last}
        val sessions=days.drop(1).mapIndexed{day,record->
            val lines=record.lines()
            val dayFields=lines.first().split('\t')
            check(dayFields.size==5)
            val (weekId,phase,id,time,incompatibleStock)=dayFields
            check(weekId.toInt()==number && phase==segment.phase && id=="d${day+1}")
            val rows=lines.drop(1).map{it.split('\t')}
            if(day==0)check(rows.single{it[1]=="barbell_bench"}.last()==segment.style!!.name.lowercase())
            val exercises=rows.map{row->
                check(row[0]=="ROW")
                GuidedBuilder.Exercise(row[1],row[3].split('|').map{it.split(',').toSet()},
                    row[4]=="1",row[5]=="1",emptySet())
            }
            gym.confirmSession(exercises,false)
            val reducedStock=incompatibleStock.split(',').toSet()
            check(reducedStock.isNotEmpty() && reducedStock!=gym.equipment && gym.equipment.containsAll(reducedStock))
            val changedGym=gym.copy(equipment=reducedStock)
            check(exercises.any{!changedGym.eligible(it)}){"Expected web/catalog stock refusal for week $number $id"}
            check(runCatching{changedGym.confirmSession(exercises,false)}.isFailure){"Incompatible saved stock accepted for week $number $id"}
            // The original roster must still be accepted; rejected reviews are read-only.
            gym.confirmSession(exercises,false)
            BuilderReview.SessionReview(id,time.toInt(),rows.map{it[1] to it[2].toInt()})
        }
        val original=BuilderReview.reviewWeek(cap,sessions,ledger)
        for(day in sessions.indices){
            val overCap=sessions.mapIndexed{i,s->if(i==day)s.copy(seconds=cap.cap*60+1) else s}
            check(runCatching{BuilderReview.reviewWeek(cap,overCap,ledger)}.isFailure){"Over-cap mutation accepted for week $number day ${day+1}"}
        }
        check(BuilderReview.reviewWeek(cap,sessions,ledger)==original)
    }
    println("IRON_SEEDED_BUILDER 1729: 4 weeks, 20 sessions reviewed, 20 stock and 20 cap mutations refused")
}

package iron.portable
import iron.portable.BuilderReview.Duration
import iron.portable.BuilderReview.Block
import iron.portable.BuilderReview.Style
import iron.portable.BuilderReview.Lift
import iron.portable.BuilderReview.Request
import iron.portable.BuilderReview.LocalProfile


fun testBuilderReview(){
    testGuidedBuilder()
    for(i in 15..245) check(runCatching{Duration(i)}.isSuccess==(i in 20..240 && i%5==0))
    val ranks=listOf("ulppl","pplul","full_body")
    check(BuilderReview.selectedSplit(ranks,null)=="ulppl")
    check(BuilderReview.selectedSplit(ranks,"full_body")=="full_body")
    check(BuilderReview.selectedSplit(ranks,"invalid")=="ulppl")
    val cycle=BuilderReview.powerbuildingCycle()
    check(cycle.sumOf{it.second}==11 && cycle.last()==("peak" to 2))
    val day=BuilderReview.SessionReview("upper",1200,List(10){"lift$it" to 2})
    val ledger=(1..20).associate{"direct.m$it" to (it-1)*1000}
    val review=BuilderReview.reviewWeek(Duration(20),listOf(day),ledger)
    check(review.sessions.single().exercises.size==10 && review.directSets.size==20 && review.directSets["m1"]==0.0)
    check(runCatching{BuilderReview.reviewWeek(Duration(20),listOf(day.copy(seconds=1201)),ledger)}.isFailure)
    println("IRON_BUILDER_REVIEW 45 caps, split selection, peak, complete days and direct ledgers passed")
    LocalProfile()
    check(runCatching{LocalProfile(weight=Double.NaN,unit="kg")}.isFailure)
    val days=listOf("upper","lower","push","pull","legs")
    val lifts=listOf(Request(Lift.DEADLIFT),Request(Lift.SQUAT),Request(Lift.BENCH,2))
    val a=BuilderReview.place(days,lifts,1,emptySet())
    check(a.map{it.day}==listOf(1,3,2,5) && a.map{it.sets}==listOf(3,2,3,3))
    check(runCatching{BuilderReview.place(days,lifts,1,setOf("back_squat"))}.isFailure)
    check(runCatching{BuilderReview.place(days,lifts+Request(Lift.OHP),1,emptySet())}.isFailure)
    val top=Style.TOP_BACKOFF
    val straight=Style.STRAIGHT_CURVE
    check(Block("hypertrophy_accumulation").loading(top,true)==null)
    check(Block("strength_accumulation").loading(top,true)==top)
    check(Block("peak",straight).loading(top,true)==straight)
    check(Block("peak",straight).loading(top,false)==null)
    check(runCatching{Block("peak",straight).loading(top,true,true)}.isFailure)
    val limits=days.indices.map{WeeklyBalance.Day("d"+(it+1),420,5400,0,12,1)}
    val rules=BuilderReview.WorkoutRules(1,false,false)
    rules.checkDay(1,false,false)
    check(runCatching{rules.checkDay(2,false,false)}.isFailure)
    check(runCatching{rules.checkDay(1,true,false)}.isFailure)
    check(runCatching{rules.checkDay(1,false,true)}.isFailure)
    check(rules.constrain(limits.map{it.copy(maxBarbells=3)}).all{it.maxBarbells==1})
    val slots=a.map{WeeklyBalance.Slot("lift"+it.day,"d"+it.day,it.exercise,2,4,165,35,150,true,"",true,"strength",it.sets)}
    check(BuilderReview.balance(Duration(75),limits,slots,a,emptySet()).values.sum()==11)
    check(runCatching{BuilderReview.balance(Duration.SIXTY_TO_NINETY,limits,slots.drop(1),a,emptySet())}.isFailure)
    println("IRON_NATIVE_BUILDER verified ULPPL anchors, exclusions, caps, block scope and locked review")
}

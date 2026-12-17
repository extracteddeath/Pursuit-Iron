package iron.portable
import iron.portable.BuilderReview.Duration
import iron.portable.BuilderReview.Block
import iron.portable.BuilderReview.Style
import iron.portable.BuilderReview.Lift
import iron.portable.BuilderReview.Request
import iron.portable.BuilderReview.LocalProfile


fun testBuilderReview(){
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
    val slots=a.map{WeeklyBalance.Slot("lift"+it.day,"d"+it.day,it.exercise,2,4,165,35,150,true,"",true,"strength",it.sets)}
    check(BuilderReview.balance(Duration.EXACT_75,limits,slots,a,emptySet()).values.sum()==11)
    check(runCatching{BuilderReview.balance(Duration.SIXTY_TO_NINETY,limits,slots.drop(1),a,emptySet())}.isFailure)
    println("IRON_NATIVE_BUILDER verified ULPPL anchors, exclusions, caps, block scope and locked review")
}

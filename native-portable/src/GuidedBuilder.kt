package iron.portable

/** Pure Builder state. Do not infer gym inventory from the chosen split. */
object GuidedBuilder {
    enum class Step { GYM_AND_PROGRAM, GOAL, SCHEDULE, SPLIT, PRIORITIES, REVIEW }
    fun steps(quick:Boolean)=Step.values().filterNot{quick && it in setOf(Step.SPLIT,Step.PRIORITIES)}
    val full=setOf("barbell","bench","rack","dumbbell","machine","cable","smith","inclinebench","leg_press","pullup_bar")
    data class Exercise(val id:String,val setups:List<Set<String>>,val barbell:Boolean,val bodyweight:Boolean,val direct:Set<String>)
    data class Gym(val equipment:Set<String>,val rules:BuilderReview.WorkoutRules,val excluded:Set<String> = emptySet()){
        init {require(equipment.isNotEmpty() && (full+setOf("bands")).containsAll(equipment))}
        fun eligible(e:Exercise):Boolean{
            if(e.id in excluded || (e.bodyweight && !rules.allowBodyweight) || (e.barbell && rules.barbellCap==0))return false
            return e.setups.any{setup->setup.all{if(it=="bodyweight")rules.allowBodyweight else it in equipment}}
        }
        fun confirmSession(exercises:List<Exercise>,paired:Boolean){
            require(exercises.isNotEmpty() && exercises.all(::eligible))
            rules.checkDay(exercises.count{it.barbell},paired,exercises.any{it.bodyweight})
        }
        fun search(candidates:List<Exercise>,labels:Map<String,String>,query:String)=
            candidates.filter{eligible(it)&&(labels[it.id]?:it.id).contains(query.trim(),ignoreCase=true)}
    }
    data class Phase(val block:BuilderReview.Block,val weeks:Int,val deload:Boolean=false)
    data class Segment(val phase:String,val first:Int,val last:Int,val recovery:Int?,val style:BuilderReview.Style?)
    fun timeline(blocks:List<Phase>,default:BuilderReview.Style):List<Segment>{
        require(blocks.size in 1..8 && blocks.size+blocks.count{it.deload}<=8)
        var next=1
        return blocks.map{b->
            require(b.weeks in 2..12)
            val start=next
            next+=b.weeks
            val end=next-1
            val recovery=if(b.deload)next++ else null
            require(next<=105)
            Segment(b.block.phase,start,end,recovery,b.block.loading(default,true))
        }
    }
    data class Candidate(val id:String,val intents:List<String>,val muscles:List<Set<String>>,
        val required:List<BuilderReview.Anchor> = emptyList(),val named:Boolean=false,val frequencyConflict:Boolean=false)
    data class Fit(val split:String,val score:Int,val issue:String?)
    fun rank(candidates:List<Candidate>,gym:Gym,catalog:List<Exercise>,focus:Set<String>,minutes:BuilderReview.Duration,
             strength:Boolean,novice:Boolean,coach:Boolean):List<Fit>{
        val available=catalog.filter(gym::eligible)
        val direct=available.flatMap{it.direct}.toSet()
        val n=candidates.first().intents.size
        require(n in 2..6)
        val preferred=when(n){2,3->"full_body";4->"upper_lower";5->"ulppl";else->"ppl"}
        return candidates.map{c->
            require(c.intents.size==n && c.muscles.size==n && c.required.all{it.day in 1..n})
            val upper=c.intents.count{it in BuilderReview.Lift.BENCH.fits}
            val lower=c.intents.count{it in BuilderReview.Lift.SQUAT.fits}
            val limit=c.required.groupBy{it.day}.values.any{lifts->lifts.count{a->catalog.any{it.id==a.exercise && it.barbell}}>gym.rules.barbellCap}
            val issue=when{
                available.isEmpty()->"equipment"
                c.frequencyConflict->"frequency"
                limit->"barbell_limit"
                c.required.any{a->available.none{it.id==a.exercise}}->"required_lift"
                !direct.containsAll(focus)->"priority"
                c.named && coach->"method"
                else->null
            }
            val target=if(n<=3)n else 2
            val hits=focus.sumOf{m->minOf(2,c.muscles.count{m in it && m in direct})}
            val thin=c.muscles.count{it.isNotEmpty() && it.intersect(direct).size<2}
            var score=2*hits-4*thin-kotlin.math.abs(upper-target)-kotlin.math.abs(lower-target)
            if(c.id==preferred)score+=3
            if(issue!=null)score-=40
            if(c.named)score-=12
            if(strength && upper>=2 && lower>=2)score+=3
            if(novice && c.id=="full_body")score+=4
            if(minutes.cap<=35)score-=c.muscles.count{it.size>8}
            if(c.id=="glute_focus" && "glutes" in focus)score+=5
            Fit(c.id,score,issue)
        }.sortedByDescending{it.score}
    }
}

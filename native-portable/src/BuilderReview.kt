package iron.portable

/** Review inputs only. Keep personal display fields out of all training records. */
object BuilderReview {
    class LocalProfile(val name:String?=null,val gender:String?=null,val age:Int?=null,val weight:Double?=null,val unit:String?=null){
        init {
            require(listOfNotNull(name,gender).all{it.length<=60})
            require(age==null || age in 1..125)
            require(if(weight==null) unit==null else weight.isFinite() && weight>=0.01 && unit in setOf("lb","kg"))
        }
    }
    enum class Duration(val cap:Int){
        SHORT(40), FORTY_TO_SIXTY(60), EXACT_75(75), SIXTY_TO_NINETY(90), NINETY_TO_120(120), LONG(150)
    }
    enum class Style { TOP_BACKOFF, STRAIGHT_CURVE }
    data class Block(val phase:String,val selection:Style?=null){
        fun loading(default:Style,heavy:Boolean,percentage:Boolean=false):Style?{
            val eligible=phase in setOf("strength_accumulation","intensification","peak")
            require(selection==null || (eligible && !percentage))
            return if(eligible && heavy && !percentage) selection?:default else null
        }
    }
    enum class Lift(val exercise:String,vararg val fits:String){
        BENCH("barbell_bench","full","upper","push","chest","torso","chest_back"),
        SQUAT("back_squat","full","lower","legs","limbs"),
        DEADLIFT("conventional_deadlift","full","lower","legs","limbs","glute"),
        OHP("barbell_ohp","full","upper","push","shoulders","torso","shoulders_arms")
    }
    data class Request(val lift:Lift,val frequency:Int=1,val primarySets:Int=3)
    data class Anchor(val day:Int,val exercise:String,val sets:Int,val primary:Boolean)
    /** Default barbell variants only. A collision requires review, never drop an exposure. */
    fun place(days:List<String>,requests:List<Request>,barbellCap:Int,excluded:Set<String>):List<Anchor>{
        require(days.size in 2..6 && requests.distinctBy{it.lift}.size==requests.size && barbellCap>=0)
        val counts=IntArray(days.size)
        val anchors=mutableListOf<Anchor>()
        fun fit(r:Request)=days.indices.filter{days[it] in r.lift.fits}
        val ordered=requests.sortedWith(compareBy<Request>{fit(it).size}.thenByDescending{it.primarySets}.thenBy{it.lift.ordinal})
        for(r in ordered){
            val available=fit(r)
            require(r.frequency in 1..available.size && r.primarySets in 2..4 && r.lift.exercise !in excluded)
            val chosen=(1 until (1 shl days.size)).map{mask->available.filter{mask and (1 shl it)!=0}}
                .filter{it.size==r.frequency}.distinct().sortedBy{it.joinToString("")}.maxBy{pick->
                    val gap=pick.indices.minOf{i->if(i==pick.lastIndex)days.size+pick.first()-pick.last() else pick[i+1]-pick[i]}
                    gap*100-pick.sumOf{counts[it]}
                }
            chosen.forEachIndexed{i,d->
                require(++counts[d]<=barbellCap){"Review barbell limit for day ${d+1}"}
                anchors.add(Anchor(d+1,r.lift.exercise,if(i==0)r.primarySets else maxOf(2,r.primarySets-1),i==0))
            }
        }
        return anchors
    }
    fun balance(duration:Duration,days:List<WeeklyBalance.Day>,options:List<WeeklyBalance.Slot>,anchors:List<Anchor>,excluded:Set<String>):Map<String,Int>{
        require(options.none{it.exercise in excluded})
        require(anchors.all{a->options.any{it.day=="d"+a.day && it.exercise==a.exercise && it.locked && it.sets==a.sets}})
        return WeeklyBalance.redistribute(days.map{it.copy(maximum=minOf(it.maximum,duration.cap*60))},options)
    }
}

package iron.portable

import kotlin.math.abs

/** A pre-qualified ordinary week. The caller supplies only eligible placements.
 * Lock authored lifts, pairs, techniques and historical claims before calling.
 * Context identifies identical dose credits, equipment, role and progression.
 * No re-issuance or writes. Window-constrained moves require a separate audit.
 */
object WeeklyBalance {
    data class Day(val id:String, val overhead:Int, val maximum:Int, val minVisits:Int, val maxVisits:Int, val maxBarbells:Int)
    data class Slot(val id:String, val day:String, val exercise:String, val minimum:Int, val maximum:Int,
        val setup:Int, val active:Int, val rest:Int, val barbell:Boolean, val family:String,
        val locked:Boolean, val context:String, val sets:Int, val retained:Boolean=false) {
        fun cost(n:Int) = if(n==0) 0 else setup+n*active+(n-1)*rest
    }
    private data class Move(val from:Slot,val to:Slot,val count:Int,val gain:Double,val churn:Int)
    private fun square(n:Double)=n*n
    private fun score(d:Day,seconds:Int,count:Int)=square(count/24.0)+square((seconds-d.overhead).toDouble()/(d.maximum-d.overhead))
    fun redistribute(days:List<Day>,slots:List<Slot>): Map<String,Int> {
        require(days.size in 1..6 && days.distinctBy{it.id}.size==days.size)
        require(slots.size in 1..600 && slots.distinctBy{it.id}.size==slots.size &&
            slots.distinctBy{it.day to it.exercise}.size==slots.size)
        val specs=days.associateBy{it.id}
        require(days.all { it.id.isNotBlank() && it.maximum in 1..14400 && it.overhead in 0 until it.maximum &&
            it.maxVisits in 1..30 && it.minVisits in 0..it.maxVisits && it.maxBarbells in 0..it.maxVisits })
        require(slots.all { it.day in specs && it.exercise.isNotBlank() && it.id.isNotBlank() && it.context.isNotBlank() &&
            it.minimum in 1..20 && it.maximum in it.minimum..20 && (it.sets==0 || it.sets in it.minimum..it.maximum) &&
            it.setup in 0..7200 && it.active in 1..600 && it.rest in 0..900 })
        val counts=slots.associate { it.id to it.sets }.toMutableMap()
        val groups=slots.sortedBy{it.id}.filterNot{it.locked}.groupBy{it.exercise to it.context}
        fun count(s:Slot)=counts.getValue(s.id)
        fun active(d:Day)=slots.filter{it.day==d.id && count(it)>0}
        fun audit(){
            for(d in days){
                val rows=active(d)
                require(rows.size in d.minVisits..d.maxVisits && rows.count{it.barbell}<=d.maxBarbells)
                require(rows.sumOf{it.cost(count(it))}+d.overhead<=d.maximum)
                require(rows.filter{it.family.isNotEmpty()}.groupBy{it.family}.values.all{it.size==1})
            }
            require(slots.all{(!it.locked || count(it)==it.sets) && (count(it)==0 || count(it) in it.minimum..it.maximum)})
            require(groups.values.all{group->group.sumOf{it.sets}==group.sumOf{count(it)}})
        }
        audit()
        for(step in 0 until 32){
            val rows=days.associateWith{active(it)}
            val seconds=days.associateWith{d->d.overhead+rows.getValue(d).sumOf{it.cost(count(it))}}
            val sets=days.associateWith{d->rows.getValue(d).sumOf{count(it)}}
            var best:Move?=null
            for(group in groups.values)for(from in group)for(to in group){
                val a=count(from);val b=count(to)
                if(a==0 || from.day==to.day)continue
                val s=specs.getValue(from.day);val t=specs.getValue(to.day)
                val dest=rows.getValue(t)
                if(b==0 && (dest.size>=t.maxVisits || (to.family.isNotEmpty() && dest.any{it.family==to.family}) ||
                    (to.barbell && dest.count{it.barbell}>=t.maxBarbells)))continue
                for(k in 1..minOf(a,to.maximum-b)){
                    if((a>k && a-k<from.minimum)||b+k<to.minimum||(a==k && rows.getValue(s).size<=s.minVisits))continue
                    val x=seconds.getValue(s);val y=seconds.getValue(t)
                    val u=x+from.cost(a-k)-from.cost(a);val v=y+to.cost(b+k)-to.cost(b)
                    if(u>s.maximum || v>t.maximum || u+v>x+y)continue
                    val m=sets.getValue(s);val n=sets.getValue(t)
                    val gain=score(s,x,m)+score(t,y,n)-score(s,u,m-k)-score(t,v,n+k)
                    if(gain<=1e-9)continue
                    val churn=(if(a==k && from.retained)1 else 0)+(if(b==0)1 else 0)
                    val old=best
                    if(old==null || gain>old.gain+1e-9 || (abs(gain-old.gain)<=1e-9 && churn<old.churn))
                        best=Move(from,to,k,gain,churn)
                }
            }
            val move=best?:break
            counts[move.from.id]=count(move.from)-move.count
            counts[move.to.id]=count(move.to)+move.count
        }
        audit()
        return counts.toMap()
    }
}

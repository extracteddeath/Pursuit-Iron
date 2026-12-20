package iron.portable
import java.io.File

fun testOrdinaryLongitudinal(path:String){
    val lines=File(path).readLines()
    check(lines.first()=="iron-stable-ordinary-longitudinal-v1")
    val identity=SlotIdentity("cable_triceps","accessory","g","cable","rope")
    var source:StableDoubleSource?=null
    var profile=""
    var weeks=0
    var weekIndex=0
    var unit=""
    var initial=0L
    var sessions=0
    var sets=0
    var profiles=0
    lateinit var p:StableDoublePrescription
    lateinit var stock:ExactStock
    val reasons=mutableSetOf<String>()
    for(line in lines.drop(1)){
        val fields=line.split('\t')
        if(fields.first()=="PROFILE"){
            check(weekIndex==weeks && fields.size==6)
            profile=fields[1];weeks=fields[2].toInt();unit=fields[3];initial=fields[5].toLong()
            check(weeks in listOf(12,26,52))
            p=StableDoublePrescription(fields[4].toInt(),8,12,2,90)
            stock=ExactStock(identity,unit,(0..100).map{2500L+it*250L})
            source=null;weekIndex=0;profiles++
            continue
        }
        check(fields.first()=="WEEK" && fields.size==7)
        val week=fields[1].toInt()
        check(week==++weekIndex)
        val mode=fields[2]
        val issuedAt=week*604800000L+1000
        val id="$profile-$week"
        val request=ScheduledRequest(PlanDay(profile,"r","w$week","d"),id,issuedAt)
        // Expected web targets are assertion-only; native computes targets before decoding them.
        val review=reviewStableOrdinaryDouble(p,identity,unit,stock,request,source,if(week==1)initial else null)
        check(review is StableDoubleReview.Ready && review.reason==fields[3]){"$id review $review expected ${fields[3]}"}
        check((review.referenceId?:"-")==fields[4])
        val exact=review.targets.joinToString(","){"${it.loadHundredths}:${it.reps}:${it.rir}"}
        check(exact==fields[5]){"$id targets $exact expected ${fields[5]}"}
        val authority=ScheduledAuthority(request,listOf(ScheduledSlot(identity,unit,ScheduledWork.Straight(review.targets))),
            listOf(stock),emptyList())
        val snapshot=ReplayEnvelope(id,issuedAt,0,issuedAt,"active",emptyList())
        val start=replayScheduledWorkout(authority,snapshot,emptyList())
        check(start is ScheduledResult.Ready)
        val events=mutableListOf<OrdinarySetEvent>()
        fun add(type:String,rowId:String?=null,actual:SetActual?=null,before:SetActual?=null){
            val n=events.size
            events.add(OrdinarySetEvent(ReplayEventEnvelope("e$n",type,id,n.toLong(),issuedAt+1000L*(n+1)),rowId,actual,before))
        }
        for((i,row) in start.issue.slots.single().rows.withIndex()){
            if(mode=="skip"&&i==p.sets-1){add("skip",row.id);continue}
            val reps=when(mode){"earn","unknown","corrected"->12;"miss"->6;"reserve"->11;"hold","skip"->9;else->error(mode)}
            val rir=when{mode=="unknown"&&i==0->null;mode=="miss"->0;mode=="reserve"->3;else->2}
            add("complete",row.id,SetActual(row.loadHundredths,reps,rir,unit))
            sets++
        }
        add("finish")
        if(mode=="corrected"){
            val before=events.first().actual!!
            add("correct_finished_actual",start.issue.slots.single().rows.first().id,before.copy(reps=10),before)
        }
        val finished=snapshot.copy(status="finished",revision=events.size.toLong(),
            lastEventAt=events.last().envelope.at,events=events.map{it.envelope})
        val result=replayScheduledWorkout(authority,finished,events,start.issue)
        check(result is ScheduledResult.Ready && result.receiptsJson==fields[6]){"$id receipt mismatch: $result"}
        val committed=StableDoubleSource(authority,finished,events.toList(),start.issue,p)
        check(replayScheduledWorkout(authority,finished,events.toList(),start.issue)==result)
        source=committed;reasons.add(review.reason);sessions++
        if(week==weeks){
            val next=request.copy(day=request.day.copy(weekId="w${week+1}"),workoutId="$profile-next",issuedAt=issuedAt+604800000L)
            fun reject(expected:String,changed:StableDoubleSource=committed,requested:ScheduledRequest=next,
                inventory:ExactStock=stock,prescription:StableDoublePrescription=p){
                val actual=reviewStableOrdinaryDouble(prescription,identity,unit,inventory,requested,changed)
                check(actual==StableDoubleReview.Refused(expected)){"$profile expected $expected got $actual"}
            }
            reject("INVALID_PROGRESS_HISTORY_TIME",requested=next.copy(workoutId=id))
            reject("STABLE_PRESCRIPTION_REVIEW_REQUIRED",prescription=p.copy(sets=p.sets+1))
            reject("EXACT_SLOT_INVENTORY_REQUIRED",inventory=stock.copy(unit=if(unit=="lb")"kg" else "lb"))
            reject("PROGRESSION_HISTORY_REPLAY_REQUIRED",changed=committed.copy(events=events.dropLast(1)))
            val painful=events.toMutableList()
            val index=painful.indexOfFirst{it.actual!=null}
            // Last profile weeks are not correction events, but if they were, a correction's
            // exact before value would need revision; keep the fixture scoped to real plain rows.
            check(mode!="corrected")
            painful[index]=painful[index].copy(actual=painful[index].actual!!.copy(pain=true))
            reject("NON_COMPARABLE_EXPOSURE_REVIEW_REQUIRED",changed=committed.copy(events=painful))
            check(replayScheduledWorkout(authority,finished,events,start.issue)==result)
        }
    }
    check(weekIndex==weeks&&profiles==3&&sessions==90)
    check(reasons.containsAll(listOf("EXPLICIT_CALIBRATION","ALL_SETS_EARNED_NEXT_INCREMENT","HOLD_VERIFIED_LOAD",
        "HOLD_INCOMPLETE_EXPOSURE","REPEATED_VERIFIED_HARD_MISS")))
    println("IRON_NATIVE_LONGITUDINAL 90 workouts, $sets performed sets, 12/26/52-week independent ordinary reviews, 15 refusals")
}

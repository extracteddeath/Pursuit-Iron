package iron.portable

import java.nio.file.Files
import java.nio.file.Path
import java.math.BigDecimal

private fun finish(a: ScheduledAuthority, mode: String): StrengthSource {
    val request = a.request
    val id = request.workoutId
    val empty = ReplayEnvelope(id,request.issuedAt,0,request.issuedAt,"active",emptyList())
    val start = replayScheduledWorkout(a,empty,emptyList())
    check(start is ScheduledResult.Ready) { "$mode start $start" }
    val rows = start.issue.slots.single().rows
    val events = mutableListOf<OrdinarySetEvent>()
    fun add(type: String, rowId: String? = null, actual: SetActual? = null, before: SetActual? = null) {
        val n = events.size
        val e = ReplayEventEnvelope("e$n",type,id,n.toLong(),request.issuedAt+1000L*(n+1))
        events.add(OrdinarySetEvent(e,rowId,actual,before))
    }
    rows.forEachIndexed { i,r ->
        val delta = when {
            mode=="earn" || mode=="edited" || mode=="weak-backoff" && i==0 -> 2
            i==0 && mode in setOf("miss","coarse","no-backoff") || mode=="back-miss" && i>1 || mode=="hold" && i==1 -> -1
            else -> 0
        }
        val effort = when {
            mode=="missing-rir" && i==2 -> null
            mode=="low-rir" && i==0 -> r.rir!!-1
            else -> r.rir
        }
        if(mode=="skip" && i==1) add("skip",r.id)
        else add("complete",r.id,SetActual(r.loadHundredths,r.reps+delta,effort,r.unit,pain=mode=="pain" && i==1))
    }
    add("finish")
    if(mode=="edited") {
        val before = events.first().actual!!
        add("correct_finished_actual",rows.first().id,before.copy(reps=4),before)
    }
    val snapshot = empty.copy(status="finished",revision=events.size.toLong(),
        lastEventAt=events.last().envelope.at,events=events.map { it.envelope })
    return StrengthSource(a,snapshot,events,start.issue)
}

fun testStrengthProgression(path: String) {
    val lines = Files.readAllLines(Path.of(path))
    check(lines.first()=="iron-strength-continuation-v1")
    val names = mutableSetOf<String>()
    var issued = 0
    for(line in lines.drop(1)) {
        val (mode,reason,evidence,receipt) = line.split('\t')
        check(names.add(mode))
        val id = SlotIdentity("barbell_bench","bench","g","bar","none")
        val day = PlanDay("p","r","w1","d")
        val phase = if(mode=="taper") "peak" else "strength_accumulation"
        val weeks = when(mode) { "taper" -> 2; "changed-week" -> 4; else -> 8 }
        val block = StrengthBlock(phase,"b",1,weeks)
        val slot = ScheduledSlot(id,"lb",ScheduledWork.Primary(block,4,"advanced",120))
        val stock = ExactStock(id,"lb",listOf(7500,8000,8500,9000,9225,10000,10250,10500))
        val a = ScheduledAuthority(ScheduledRequest(day,"prior",1000),listOf(slot),listOf(stock),
            listOf(InitialTopApproval(day,id,"lb",block,10000,true)))
        val source = finish(a,mode)
        val next = ScheduledRequest(day.copy(weekId="w2"),"next",10000)
        val nextBlock = block.copy(week=if(mode=="repeated-week") 1 else 2,
            phase=if(mode=="phase") "intensification" else phase,blockId=if(mode=="new-block") "other" else "b")
        val nextSlot = slot.copy(work=ScheduledWork.Primary(nextBlock,if(mode=="changed-sets") 3 else 4,"advanced",120))
        val inventory = stock.copy(loads=when(mode) {
            "lost-load" -> listOf(8000,10000)
            "no-backoff" -> listOf(9000,10000)
            "coarse" -> listOf(6000,9000,10000)
            else -> stock.loads
        })
        val review = reviewStrengthProgression(source,next,nextSlot,inventory)
        if(receipt=="-") {
            check(review == StrengthReview.Refused(reason)) { "$mode $review" }
            continue
        }
        check(review is StrengthReview.Ready && review.reason==reason) { "$mode $review" }
        fun amount(n: Long) = BigDecimal.valueOf(n,2).stripTrailingZeros().toPlainString()
        check(listOf(review.referenceId,"100",amount(review.targets.first().loadHundredths),
            review.allReady,review.topEarned,review.hardMisses).joinToString("|")==evidence)
        val consent = StrengthConsent(source,review,true)
        val destination = ScheduledAuthority(next,listOf(nextSlot),listOf(inventory),emptyList(),setOf(id),listOf(consent))
        val completed = finish(destination,"next")
        val replay = replayScheduledWorkout(destination,completed.snapshot,completed.events,completed.issue)
        check(replay is ScheduledResult.Ready && replay.receiptsJson==receipt) { "$mode receipt mismatch" }
        issued++
        fun reject(c: StrengthConsent, expected: String, stockNow: ExactStock = inventory) {
            val changed = destination.copy(continuations=listOf(c),inventory=listOf(stockNow))
            check(replayScheduledWorkout(changed,completed.snapshot,completed.events,completed.issue)==ScheduledResult.Refused(expected))
        }
        reject(consent.copy(approved=false),"STRENGTH_APPROVAL_REQUIRED")
        reject(consent.copy(reviewed=review.copy(targets=emptyList())),"STALE_STRENGTH_APPROVAL")
        reject(consent.copy(reviewed=review.copy(sourceRevision=0)),"STALE_STRENGTH_APPROVAL")
        reject(consent.copy(source=source.copy(events=source.events.dropLast(1))),"STALE_STRENGTH_APPROVAL")
        reject(consent,"STALE_STRENGTH_APPROVAL",inventory.copy(loads=inventory.loads+11000L))
        if(mode=="earn") {
            val corrected = finish(a,"edited")
            reject(consent.copy(source=corrected),"STALE_STRENGTH_APPROVAL")
        }
    }
    check(issued==7 && names.size==20)
    println("IRON_NATIVE_STRENGTH_CONTINUATION 20/20 (7 finished destinations, 13 refusals)")
}

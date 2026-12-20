package iron.portable

import java.nio.file.Files
import java.nio.file.Path

fun testScheduledManual(path: String) {
    val lines = Files.readAllLines(Path.of(path))
    check(lines.first()=="iron-scheduled-manual-v1")
    val cases = mutableSetOf<Pair<String,String>>()
    for(line in lines.drop(1)) {
        val (type,mode,expected) = line.split('\t')
        check(cases.add(type to mode))
        val stages = when(type) {
            "myo_reps" -> (1..3).map { ManualProtocolStage(it,3,5,20,20,1000,"full") }
            "drop_set" -> listOf(800,600).mapIndexed { i,n -> ManualProtocolStage(i+1,6,10,10,35,n,"full") }
            "lengthened_partials" -> listOf(ManualProtocolStage(1,4,6,0,25,1000,"lengthened_partial"))
            else -> error(type)
        }
        val protocol = ManualProtocol(type,"explicit-extension-v1","last_working_set",stages.sumOf { it.rest+it.active },
            0,0,stages.size,true,stages)
        val request = ScheduledRequest(PlanDay("p","r","w","d"),"manual",1000)
        val id = SlotIdentity("overhead_cable_triceps","amp","gym","cable","rope")
        val stock = (1L..10L).map { it*500 }
        val slot = ScheduledSlot(id,"lb",ScheduledWork.Straight(List(3) { WorkingTarget(5000,10,2,90) }))
        val a = ScheduledAuthority(request,listOf(slot),listOf(ExactStock(id,"lb",stock)),emptyList())
        val initial = ReplayEnvelope("manual",1000,0,1000,"active",emptyList())
        val issue = (replayScheduledWorkout(a,initial,emptyList()) as ScheduledResult.Ready).issue
        val eligibility = ManualEligibility(request,id,"hypertrophy_isolation",setOf(type),300,900)
        val base = issue.slots.single().rows
        val review = ManualActivationReview("manual_amplifier_review","manual-amplifier-v1","manual",3,
            "amp",base.last().id,protocol,"lb",stock,300,300+protocol.extraSeconds,900,3,stages.size)
        val events = mutableListOf<ReplayEventEnvelope>()
        fun event(kind: String): ReplayEventEnvelope {
            val i = events.size
            return ReplayEventEnvelope("event-$i",kind,"manual",i.toLong(),2000+i*1000L).also { events.add(it) }
        }
        val prefix = base.map { OrdinarySetEvent(event("complete"),it.id,SetActual(5000,10,1,"lb")) }
        val command = event("start_manual_amplifier")
        val tail = mutableListOf<OrdinarySetEvent>()
        fun replay(q: ManualActivationReview = review, grant: ManualEligibility = eligibility,
            approved: Boolean = true): ScheduledManualResult {
            val snapshot = initial.copy(revision=events.size.toLong(),lastEventAt=events.last().at,
                status=if(events.last().type=="finish") "finished" else "active",events=events.toList())
            return replayScheduledManual(a,issue,grant,snapshot,prefix,command,approved,q,tail)
        }
        check((replay() as ScheduledManualResult.Ready).receiptsJson==null)
        for(stage in stages) {
            val row = "[\"amp\",\"extension\",${stage.stage}]"
            if(mode=="stop") {
                tail.add(OrdinarySetEvent(event("stop_extensions"),row,null))
                break
            }
            tail.add(OrdinarySetEvent(event("complete"),row,SetActual(5L*stage.permille,stage.min,0,"lb",
                if(mode=="reported") "reported" else null,pain=mode=="pain")))
            if(mode=="pain") break
        }
        tail.add(OrdinarySetEvent(event("finish"),null,null))
        val result = replay()
        check(result is ScheduledManualResult.Ready && result.receiptsJson==expected) { "$type $mode $result vs $expected" }
        check(replay(approved=false)==ScheduledManualResult.Refused("EXPLICIT_MANUAL_AMPLIFIER_APPROVAL_REQUIRED"))
        check(replay(review.copy(stock=stock.drop(1)))==ScheduledManualResult.Refused("MANUAL_INVENTORY_MISMATCH"))
        check(replay(review.copy(workingSets=2))==ScheduledManualResult.Refused("MANUAL_AMPLIFIER_AUDIT_REQUIRED"))
        check(replay(grant=eligibility.copy(allowedTypes=emptySet()))==ScheduledManualResult.Refused("MANUAL_ELIGIBILITY_MISMATCH"))
    }
    check(cases.size==12)
    println("IRON_NATIVE_SCHEDULED_MANUAL_RECEIPTS 12/12")
}

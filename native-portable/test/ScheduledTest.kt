package iron.portable

import java.nio.file.Files
import java.nio.file.Path
import java.math.BigDecimal

private fun authority(phase: String, week: Int): ScheduledAuthority {
    val unit = if (week % 2 == 1) "lb" else "kg"
    val bench = SlotIdentity("barbell_bench", "upper:\"bench\"", "g", "bar", "none")
    val curl = SlotIdentity("db_curl", "curl-β", "g", "db", "none")
    val day = PlanDay("plan", "v2", "w$week", "d1")
    val block = StrengthBlock(phase, "block", week, 4)
    return ScheduledAuthority(ScheduledRequest(day, "session", 1000),
        listOf(ScheduledSlot(bench, unit, ScheduledWork.Primary(block, 3, "advanced", 90)),
            ScheduledSlot(curl, unit, ScheduledWork.Straight(listOf(WorkingTarget(1225, 12, 2, 90))))),
        listOf(ExactStock(bench, unit, listOf(10000,8250,9250,8750,6000)), ExactStock(curl, unit, listOf(1225))),
        listOf(InitialTopApproval(day, bench, unit, block, 10000, true)))
}

private val empty = ReplayEnvelope("session",1000,0,1000,"active",emptyList())

private fun workout(f: List<String>) {
    val a = authority(f[1],f[2].toInt())
    val mode = f[3]
    val start = replayScheduledWorkout(a, empty, emptyList()) as ScheduledResult.Ready
    check(start.receiptsJson == null)
    val rows = start.issue.slots.flatMap { it.rows }
    val encoded = rows.joinToString(",", "[", "]") {
        val load = BigDecimal.valueOf(it.loadHundredths,2).stripTrailingZeros().toPlainString()
        "[${jsonQuote(it.id)},$load,${it.reps},${it.rir},${it.restSeconds}]"
    }
    check(encoded == f[4]) { "Target mismatch $encoded" }
    val events = mutableListOf<OrdinarySetEvent>()
    var snapshot = empty
    fun apply(type: String, row: String? = null, actual: SetActual? = null, before: SetActual? = null, undo: String? = null) {
        val e = ReplayEventEnvelope("e${events.size}", type, "session", events.size.toLong(), snapshot.lastEventAt+1000)
        events.add(OrdinarySetEvent(e,row,actual,before,undo))
        snapshot = snapshot.copy(revision=events.size.toLong(),lastEventAt=e.at,
            status=if (type=="finish") "finished" else snapshot.status,events=snapshot.events+e)
    }
    rows.forEachIndexed { i, r ->
        val flag = mode=="adverse" && i==0
        if (mode=="skipped" && i==1) apply("skip",r.id)
        else apply("complete",r.id,SetActual(r.loadHundredths,r.reps,if(i==3) null else r.rir,r.unit,
            pain=flag,interrupted=flag,nonComparable=flag,techniqueBreakdown=flag))
        if (i==0) {
            val active = replayScheduledWorkout(a,snapshot,events,start.issue) as ScheduledResult.Ready
            check(active.receiptsJson == null)
            val anchor = ScheduledClock("session",1,2000,active.session.timer!!.identity(),ClockSample("boot-7",3000))
            fun alarm(clock: ScheduledClock) = scheduledAlarm(a,snapshot,events,start.issue,clock)
            val intent = checkNotNull(alarm(anchor))
            check(intent.generation == f[5])
            check(alarm(anchor.copy(revision=0)) == null && alarm(anchor.copy(timerIdentity="bad")) == null)
            check(reconcileAlarm(intent,null,null,ClockSample("boot-7",93000)).due == f[5])
            check(reconcileAlarm(intent,null,null,ClockSample("boot-8",93000)).due == null)
        }
    }
    apply("finish")
    if (mode=="corrected" || mode=="undo") {
        val original = events.first().actual!!
        val corrected = original.copy(reps=original.reps+1)
        apply("correct_finished_actual",rows.first().id,corrected,original)
        if(mode=="undo") apply("correct_finished_actual",rows.first().id,original,corrected,events.last().envelope.id)
    }
    val result = replayScheduledWorkout(a,snapshot,events,start.issue) as ScheduledResult.Ready
    check(result.receiptsJson == f[6]) { "Receipt mismatch $mode: ${result.receiptsJson} vs ${f[6]}" }
}

fun testScheduled(path: String) {
    val lines = Files.readAllLines(Path.of(path))
    check(lines.first()=="iron-scheduled-v1")
    val curves = mutableSetOf<List<String>>()
    val workouts = mutableSetOf<List<String>>()
    for (line in lines.drop(1)) {
        val f = line.split('\t')
        if (f[0]=="curve") {
            check(curves.add(f.take(6)))
            val c = compileStrengthCurve(StrengthBlock(f[1],"block",f[2].toInt(),f[3].toInt()),f[4],f[5].toInt())!!
            check(listOf(c.stage,c.topReps,c.backoffReps,c.topRir,c.backoffRir).map { it.toString() } == f.drop(6))
        } else {
            check(f[0]=="workout" && workouts.add(f.take(4)))
            workout(f)
        }
    }
    check(curves.size==1188 && workouts.size==60)
    println("IRON_NATIVE_STRENGTH_CURVES 1188/1188")
    println("IRON_NATIVE_SCHEDULED_WORKOUTS 60/60")
    val a = authority("peak",4)
    val start = (replayScheduledWorkout(a,empty,emptyList()) as ScheduledResult.Ready).issue
    val approval = a.initialApprovals.single()
    val stock = a.inventory.first()
    val first = start.slots.first()
    fun refused(reason: String, changed: ScheduledAuthority = a, retained: ScheduledIssue? = null) {
        val result = replayScheduledWorkout(changed,empty,emptyList(),retained)
        check(result == ScheduledResult.Refused(reason)) { "$reason vs $result" }
    }
    refused("SCHEDULED_WORKOUT_MISMATCH",a.copy(request=a.request.copy(workoutId="wrong")))
    refused("APPROVED_TOP_SET_BASIS_REQUIRED",a.copy(initialApprovals=listOf(approval.copy(approved=false))))
    refused("APPROVED_TOP_SET_BASIS_REQUIRED",a.copy(initialApprovals=listOf(approval.copy(day=approval.day.copy(planRevision="v1")))))
    refused("STRENGTH_HISTORY_REVIEW_REQUIRED",a.copy(historySlots=setOf(approval.identity)))
    refused("EXACT_SLOT_INVENTORY_REQUIRED",a.copy(inventory=a.inventory+stock))
    refused("EXACT_SLOT_INVENTORY_REQUIRED",a.copy(inventory=a.inventory.drop(1)))
    refused("BACKOFF_LOAD_UNAVAILABLE",a.copy(inventory=listOf(stock.copy(loads=listOf(10000)))))
    refused("ISSUED_LOAD_UNAVAILABLE",a.copy(inventory=listOf(stock,a.inventory.last().copy(loads=listOf(1250)))))
    refused("INVALID_ISSUED_EXERCISE",a.copy(slots=a.slots+a.slots.first()))
    refused("RETAINED_ISSUANCE_MISMATCH",retained=start.copy(restTimerPolicy="legacy"))
    refused("RETAINED_ISSUANCE_MISMATCH",retained=start.copy(slots=start.slots.reversed()))
    refused("RETAINED_ISSUANCE_MISMATCH",retained=start.copy(slots=listOf(first.copy(rows=first.rows.map { it.copy(loadHundredths=10000) }),start.slots.last())))
    println("IRON_NATIVE_SCHEDULED_REFUSALS 12/12")
}

fun testReceiptEvidence() {
    val actual = SetActual(1000,5,1,"kg")
    val flagged = listOf(actual.copy(pain=true),actual.copy(interrupted=true),
        actual.copy(nonComparable=true),actual.copy(techniqueBreakdown=true))
    for (a in flagged) {
        fun replay(first: SetActual, events: List<AmplifierEvent>) =
            replayPlannedAmplifier("myo_reps","kg",listOf(1000),
                listOf(AmplifierBase(1,"performed",first),AmplifierBase(2,"performed",actual)),
                1000,events) as AmplifierResult.Ready
        check(replay(a,emptyList()).reason == "BASE_EXPOSURE_NOT_ELIGIBLE")
        val stopped = replay(actual,listOf(AmplifierEvent(1,"complete",21000,a)))
        check(stopped.stages.size==3 && stopped.stages.drop(1).all { it.stopReason=="TECHNIQUE_STOP" })
    }
    println("IRON_NATIVE_RECEIPT_EVIDENCE 8/8")
}

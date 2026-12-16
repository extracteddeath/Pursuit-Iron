package iron.portable

fun testAlarmLifecycle() {
    val anchor = RestAnchor("boot-a", 1000, 60000)
    val alarm = AlarmIntent("generation-a", anchor)
    val early = ClockSample("boot-a", 16000)
    val due = ClockSample("boot-a", 61000)
    check(reconcileAlarm(alarm, null, null, early).schedule == alarm)
    check(reconcileAlarm(alarm, alarm, null, early) == AlarmDecision(null, null, null))
    check(reconcileAlarm(alarm, alarm.copy(anchor = anchor.copy(remainingMs = 1)), null, early) == AlarmDecision(alarm.generation, alarm, null))
    check(reconcileAlarm(alarm, alarm, null, ClockSample("boot-b", 1000)) == AlarmDecision(alarm.generation, null, null))
    val replacement = AlarmIntent("generation-b", RestAnchor("boot-b", 1000, 45000))
    check(reconcileAlarm(replacement, alarm, null, ClockSample("boot-b", 1000)) == AlarmDecision(alarm.generation, replacement, null))
    val store = object : AlarmAcknowledgements {
        var saved: String? = null
        override fun read() = saved
        override fun compareAndSwap(expected: String?, next: String): Boolean {
            if (saved != expected) return false
            saved = next
            return true
        }
    }
    check(!claimDueAlarm(alarm, alarm.generation, early, store))
    check(!claimDueAlarm(alarm, "stale", due, store))
    check(claimDueAlarm(alarm, alarm.generation, due, store))
    check(!claimDueAlarm(alarm, alarm.generation, due, store))
    val losingStore = object : AlarmAcknowledgements {
        override fun read(): String? = null
        override fun compareAndSwap(expected: String?, next: String) = false
    }
    check(!claimDueAlarm(alarm, alarm.generation, due, losingStore))
    println("IRON_NATIVE_ALARM_LIFECYCLE 10/10")
}

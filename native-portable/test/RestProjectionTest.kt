package iron.portable

fun main(args: Array<String>) {
    if (args.firstOrNull() == "--crash-delivery") return crashDelivery(args[1])
    val anchor = RestAnchor("boot-a", 1000, 60000)
    check(projectRest(anchor, ClockSample("boot-a", 16000)) == RestProjection.Ready(45000, false))
    check(projectRest(anchor, ClockSample("boot-a", 61000)) == RestProjection.Ready(0, true))
    check(projectRest(anchor, ClockSample("boot-a", 90000)) == RestProjection.Ready(0, true))
    check(projectRest(anchor, ClockSample("boot-b", 16000)) == RestProjection.ReviewRequired)
    check(projectRest(anchor, ClockSample("boot-a", 999)) == RestProjection.ReviewRequired)
    check(projectRest(anchor.copy(remainingMs = -1), ClockSample("boot-a", 1000)) == RestProjection.ReviewRequired)
    check(projectRest(anchor.copy(bootId = ""), ClockSample("", 1000)) == RestProjection.ReviewRequired)
    check(projectRest(anchor, ClockSample("boot-a", Long.MAX_VALUE)) == RestProjection.ReviewRequired)
    println("IRON_NATIVE_REST_PROJECTION 8/8")
    testAlarmLifecycle()
    testFileAlarmAcknowledgements()
    testAlarmDelivery()
    check(args.size == 9) { "Shared web replay fixture required" }
    testSharedRestReplay(args[0])
    testSharedDurationReplay(args[1])
    testSharedReplayEnvelope(args[2])
    testSharedSetReplay(args[3])
    testSharedPairReplay(args[4])
    testSharedAmplifierReplay(args[5])
    testSharedAmplifierWorkout(args[6])
    testSharedComposedAmplifier(args[7])
    testSharedManualAmplifier(args[8])
}

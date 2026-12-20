# Android rest timer adapter

This source set targets Android 13 and later. It has no launcher, exported receiver, signing configuration or distribution task. Run `bash native-portable/android/check.sh` with Android SDK platform 35 and Kotlin on PATH. An explicit platform android.jar path can be passed as the first argument. The check excludes desktop JDK classes.

## Host wiring

1. Include the portable production sources and this Android source set. Merge AndroidManifest.xml. Implement RestAlarmHost on the application with a valid small notification icon and the serial executor that owns workout edits. Read the frozen authority and retained issuance from committed storage. Never build either from intent extras.
2. Capture sample() at event commit. Atomically persist that sample, workout ID, revision, last event time and replayed timer identity alongside the event. Return null from readCommittedRest when there is no active timer. An unreadable record should surface as a storage error.
3. On the same executor call sync() after commit, on cold launch and on return from notification settings. Route the result to the host. Ask for notification permission only from a user-facing flow. Retry blocked delivery on permission change. Treat clock or replay review as a hold. Never mark a set completed from an alarm.
4. A single pending operation represents the active timer. The receiver checks its generation against fresh replay. Exact scheduling is used only when already available. This manifest requests no exact-alarm privilege. Inexact wakeups can be late. POSTED means the platform accepted a notification request. It does not prove the user saw it.

## Device acceptance still required

Test on Android 13 and a current device with notification permission granted and denied, channel blocked, exact scheduling available and unavailable, process death before and after posting, replacement timer, paused timer, finished session and reboot. Confirm no stale posts and verify recovery on cold launch. Reboot rescheduling requires a host launch or a separately integrated boot hook. No boot receiver is registered here.

## Android simulation

Include test/AlarmSmoke.kt only in a local JVM test source set with JUnit 4.13.2 and Robolectric 4.14.1. Run iron.portable.android.test.AlarmSmoke with the Android 13 and 15 SDKs. The tests use synthetic state and simulated system services. They exercise alarm scheduling and cancellation, stale callbacks, reboot, notification permissions, blocking and cold acknowledgement. They do not replace receiver and device testing.

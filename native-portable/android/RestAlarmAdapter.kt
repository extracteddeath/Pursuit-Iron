package iron.portable.android

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.SystemClock
import android.provider.Settings
import iron.portable.*
import java.util.concurrent.Executor

// API 33+. The app implements this on Application. The executor must be the
// same serial queue used for committed workout mutations and cold restoration.
interface RestAlarmHost {
    val workoutExecutor: Executor
    fun readCommittedRest(): CommittedRest?
    val restSmallIcon: Int
    fun onRestResult(result: RestResult)
}

data class CommittedRest(val authority: ScheduledAuthority, val snapshot: ReplayEnvelope,
    val events: List<OrdinarySetEvent>, val issue: ScheduledIssue, val anchor: ScheduledClock) {
    fun intent() = scheduledAlarm(authority, snapshot, events, issue, anchor)
}

enum class RestResult { IDLE, STALE, EXACT, INEXACT, POSTED, PERMISSION_REQUIRED, CHANNEL_BLOCKED,
    CLOCK_REVIEW, REPLAY_REVIEW, RETRY }

private const val ACTION = "iron.portable.REST_DUE"
private const val GENERATION = "generation"
private const val CHANNEL = "iron.rest.v1"

class RestAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION) return
        val generation = intent.getStringExtra(GENERATION)?.takeIf { it.isNotBlank() } ?: return
        val app = context.applicationContext
        val host = app as? RestAlarmHost ?: return
        val pending = goAsync()
        try {
            host.workoutExecutor.execute {
                try {
                    val outcome = runCatching { RestAlarmAdapter(app,host).sync(generation) }
                    host.onRestResult(outcome.getOrDefault(RestResult.RETRY))
                } finally { pending.finish() }
            }
        } catch (failure: java.util.concurrent.RejectedExecutionException) {
            pending.finish()
        }
    }
}

class RestAlarmAdapter(context: Context, private val host: RestAlarmHost) {
    private val app = context.applicationContext
    private val manager = requireNotNull(app.getSystemService(AlarmManager::class.java))
    private val notices = requireNotNull(app.getSystemService(NotificationManager::class.java))
    private val store = FileAlarmAcknowledgements(app.noBackupFilesDir.toPath().resolve("iron-rest"))

    // Capture on the event commit, never when the broadcast arrives.
    fun sample(): ClockSample? {
        val boot = Settings.Global.getInt(app.contentResolver, Settings.Global.BOOT_COUNT, -1)
        return if (boot < 0) null else ClockSample("boot-$boot", SystemClock.elapsedRealtime())
    }

    private fun pending(generation: String?, flags: Int): PendingIntent? {
        val intent = Intent(app, RestAlarmReceiver::class.java).setAction(ACTION)
        if (generation != null) intent.putExtra(GENERATION, generation)
        return PendingIntent.getBroadcast(app, 0, intent, flags or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun cancel() {
        pending(null,PendingIntent.FLAG_NO_CREATE)?.let { manager.cancel(it) }
    }

    // Invoke after a commit, on cold launch and after a permission change.
    // This method performs disk IO and must run on the host's serial queue.
    fun sync(callback: String? = null): RestResult {
        val state = host.readCommittedRest()
        val intent = state?.intent()
        if (callback != null && callback != intent?.generation) return RestResult.STALE
        if (intent == null) {
            cancel()
            if (state != null) {
                val replay = replayScheduledWorkout(state.authority,state.snapshot,state.events,state.issue)
                if (replay !is ScheduledResult.Ready) return RestResult.REPLAY_REVIEW
                val timer = replay.session.timer
                if (timer != null && timer.control?.pausedRemainingMs == null) return RestResult.CLOCK_REVIEW
            }
            return RestResult.IDLE
        }
        val now = sample()
        if (now == null || projectRest(intent.anchor,now) !is RestProjection.Ready) {
            cancel()
            return RestResult.CLOCK_REVIEW
        }
        val decision = reconcileAlarm(intent,null,store.read(),now)
        if (decision.schedule != null) {
            val operation = requireNotNull(pending(intent.generation,PendingIntent.FLAG_UPDATE_CURRENT))
            val deadline = intent.anchor.elapsedMs + intent.anchor.remainingMs
            if (manager.canScheduleExactAlarms()) {
                try {
                    manager.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP,deadline,operation)
                    return RestResult.EXACT
                } catch (_: SecurityException) {
                    // Permission may have been revoked between check and call.
                }
            }
            manager.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP,deadline,operation)
            return RestResult.INEXACT
        }
        cancel()
        if (decision.due == null) return RestResult.IDLE
        if (app.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            return RestResult.PERMISSION_REQUIRED
        notices.createNotificationChannel(NotificationChannel(CHANNEL,"Rest timer",NotificationManager.IMPORTANCE_DEFAULT))
        if (!notices.areNotificationsEnabled() || notices.getNotificationChannel(CHANNEL)?.importance == NotificationManager.IMPORTANCE_NONE)
            return RestResult.CHANNEL_BLOCKED
        val delivery = store.deliverDue(intent.generation, {
            host.readCommittedRest()?.intent() to (sample() ?: ClockSample("",-1))
        }) { key ->
            val notification = Notification.Builder(app,CHANNEL)
                .setSmallIcon(host.restSmallIcon).setContentTitle("Rest timer finished")
                .setCategory(Notification.CATEGORY_REMINDER).setOnlyAlertOnce(true)
                .setAutoCancel(true).build()
            try {
                notices.notify(key,1,notification)
                true
            } catch (_: SecurityException) { false }
        }
        return when (delivery) {
            AlarmDelivery.ACCEPTED -> RestResult.POSTED
            AlarmDelivery.RETRY -> RestResult.RETRY
            AlarmDelivery.NO_ACTION -> RestResult.STALE
        }
    }
}

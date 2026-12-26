// Pursuit Iron — platform/RestTimer.kt
//
// The rest between sets while the lifter is in another app or the phone is in a
// pocket: a countdown in the status bar (a Live Update on Android 16 and newer)
// with Pause, +30 s and Skip, and one alert when it is over.
//
// It is a foreground service of the "health" kind, Android's own for workout
// trackers: without one, Android stops the app a little after it leaves the
// screen and the end of the rest would go by unnoticed. It runs only while a
// rest does. The logger shows the same clock (RestClock).

package io.github.extracteddeath.pursuitiron.platform

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.RestClock
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

object RestTimer {
    private val _clock = MutableStateFlow<RestClock?>(null)
    val clock: StateFlow<RestClock?> = _clock.asStateFlow()

    /** The line under the countdown: the set that comes next. */
    internal val next = MutableStateFlow("")

    /** While the app is on screen the logger marks the end of a rest itself. */
    internal var appOpen = false
        private set

    fun set(context: Context, clock: RestClock?, notify: Boolean) {
        _clock.value = clock
        if (clock != null && notify) try {
            context.startForegroundService(Intent(context, RestTimerService::class.java))
        } catch (e: IllegalStateException) {
            // Android lets a service start only from the screen or its own notification. The logger's countdown is right either way.
            Log.w("RestTimer", "The rest shows in the app only", e)
        }
    }

    /** Notifications were just allowed: a countdown posted before that never showed, so it is posted again. */
    fun allowed(context: Context) { if (_clock.value != null) set(context, _clock.value, notify = true) }

    fun change(change: (RestClock, Long) -> RestClock?) = _clock.update { c -> c?.let { change(it, System.currentTimeMillis()) } }
    fun next(line: String) { next.value = line }

    fun appShown(context: Context) {
        appOpen = true
        context.getSystemService(NotificationManager::class.java)?.cancel(RestTimerService.OVER_ID)
    }
    fun appHidden() { appOpen = false }
}

class RestTimerService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val main = Handler(Looper.getMainLooper())
    private val over = AlarmManager.OnAlarmListener { show() }
    private val notifications get() = getSystemService(NotificationManager::class.java)
    private val alarms get() = getSystemService(AlarmManager::class.java)

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        notifications.createNotificationChannel(NotificationChannel(RUNNING, "Rest timer", NotificationManager.IMPORTANCE_LOW).apply { description = "The countdown between sets"; setShowBadge(false) })
        notifications.createNotificationChannel(NotificationChannel(OVER, "Rest over", NotificationManager.IMPORTANCE_HIGH).apply { description = "One alert when your rest is over and the app isn't open"; enableVibration(true); setShowBadge(false) })
        // Android wants a started service to show itself at once, even one that is about to stop.
        foreground(RestTimer.clock.value ?: RestClock(System.currentTimeMillis(), 1))
        scope.launch { combine(RestTimer.clock, RestTimer.next) { _, _ -> }.collect { show() } }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            PAUSE -> RestTimer.change { c, now -> if (c.paused) c.resume(now) else c.pause(now) }
            MORE -> RestTimer.change { c, now -> c.plus(30, now) }
            SKIP -> RestTimer.change { _, _ -> null }
        }
        show()
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        alarms.cancel(over)
        scope.cancel()
        super.onDestroy()
    }

    private fun show() {
        val clock = RestTimer.clock.value
        val now = System.currentTimeMillis()
        alarms.cancel(over)
        if (clock == null || clock.left(now) == 0) {
            stopForeground(STOP_FOREGROUND_REMOVE)
            if (clock != null && !RestTimer.appOpen) notifications.notify(OVER_ID, overNotification())
            stopSelf()
            return
        }
        notifications.cancel(OVER_ID)
        foreground(clock)
        // This service keeps the app alive, and the alarm wakes a phone that is asleep. An alarm with a listener needs no permission.
        if (!clock.paused) alarms.setExact(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + (clock.endsAt - now) + 20, "rest over", over, main)
    }

    private fun foreground(clock: RestClock) {
        val notification = countdown(clock)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) startForeground(RUNNING_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH)
        else startForeground(RUNNING_ID, notification)
    }

    private fun countdown(clock: RestClock): Notification {
        val left = clock.left(System.currentTimeMillis())
        return Notification.Builder(this, RUNNING)
            .setSmallIcon(R.drawable.ic_stat_workout)
            .setContentTitle(if (clock.paused) "Rest paused · %d:%02d left".format(left / 60, left % 60) else "Resting")
            .setContentText(RestTimer.next.value.ifEmpty { "Last set done" })
            .setContentIntent(TodayWidget.openApp(this))
            .setOngoing(true).setOnlyAlertOnce(true).setCategory(Notification.CATEGORY_STOPWATCH)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setWhen(clock.endsAt).setShowWhen(!clock.paused).setUsesChronometer(!clock.paused).setChronometerCountDown(true)
            .addAction(action(PAUSE, if (clock.paused) "Resume" else "Pause"))
            .addAction(action(MORE, "+30 s"))
            .addAction(action(SKIP, "Skip"))
            // Android 16's chip in the status bar; older versions ignore it.
            .apply { extras.putBoolean("android.requestPromotedOngoing", true) }
            .apply { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE) }
            .build()
    }

    private fun overNotification(): Notification = Notification.Builder(this, OVER)
        .setSmallIcon(R.drawable.ic_stat_workout).setContentTitle("Rest over").setContentText(RestTimer.next.value.ifEmpty { "Last set done" })
        .setContentIntent(TodayWidget.openApp(this)).setAutoCancel(true).setCategory(Notification.CATEGORY_ALARM)
        .setVisibility(Notification.VISIBILITY_PUBLIC).setTimeoutAfter(10 * 60_000L)
        .build()

    private fun action(name: String, label: String): Notification.Action = Notification.Action.Builder(
        Icon.createWithResource(this, R.drawable.ic_stat_workout), label,
        PendingIntent.getForegroundService(this, 0, Intent(name, null, this, RestTimerService::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT),
    ).build()

    companion object {
        private const val RUNNING = "rest_timer"
        private const val OVER = "rest_over"
        private const val RUNNING_ID = 2
        internal const val OVER_ID = 3
        private const val PAUSE = "io.github.extracteddeath.pursuitiron.REST_PAUSE"
        private const val MORE = "io.github.extracteddeath.pursuitiron.REST_MORE"
        private const val SKIP = "io.github.extracteddeath.pursuitiron.REST_SKIP"
    }
}

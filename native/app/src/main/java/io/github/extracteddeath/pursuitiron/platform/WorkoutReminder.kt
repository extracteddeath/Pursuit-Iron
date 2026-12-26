// Pursuit Iron — platform/WorkoutReminder.kt
//
// One notification on a workout day, at the time chosen in Settings, and none
// once the lifter has trained (TodaySnapshot.reminder decides). It is made on
// the phone: nothing is sent anywhere. The alarm is an ordinary inexact one, so
// it needs no alarm permission and can come a few minutes late.

package io.github.extracteddeath.pursuitiron.platform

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
import android.os.Build
import android.provider.Settings
import io.github.extracteddeath.pursuitiron.R
import io.github.extracteddeath.pursuitiron.model.TodaySnapshot
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

class WorkoutReminder : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val snapshot = TodaySnapshots.load(context)
        if (intent.action == REMIND) remind(context, snapshot)
        // Android forgets alarms on a restart, and a new clock or time zone moves them and the widget's day.
        schedule(context, snapshot)
        TodayWidget.refresh(context)
    }

    companion object {
        private const val REMIND = "io.github.extracteddeath.pursuitiron.REMIND"
        private const val CHANNEL = "workout_reminder"
        private const val ID = 1

        /** The next alarm, or none when reminders are off. A reminder still showing goes away once it no longer holds. */
        fun schedule(context: Context, snapshot: TodaySnapshot) {
            val alarms = context.getSystemService(AlarmManager::class.java) ?: return
            val call = PendingIntent.getBroadcast(context, 0, Intent(REMIND, null, context, WorkoutReminder::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val minute = snapshot.remindAt
            if (minute == null) alarms.cancel(call)
            else alarms.setAndAllowWhileIdle(
                AlarmManager.RTC_WAKEUP, TodaySnapshot.nextReminder(LocalDateTime.now(), minute).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli(), call,
            )
            if (minute == null || snapshot.reminder(LocalDate.now()) == null) context.getSystemService(NotificationManager::class.java)?.cancel(ID)
        }

        private fun remind(context: Context, snapshot: TodaySnapshot) {
            if (snapshot.remindAt == null || !allowed(context)) return
            val today = LocalDate.now()
            val (title, text) = snapshot.reminderText(snapshot.reminder(today) ?: return, today)
            val notification = Notification.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_workout).setContentTitle(title).setContentText(text)
                .setContentIntent(TodayWidget.openApp(context)).setAutoCancel(true).setCategory(Notification.CATEGORY_REMINDER)
                .setTimeoutAfter(12 * 3_600_000L)
                .build()
            context.getSystemService(NotificationManager::class.java)?.notify(ID, notification)
        }

        private fun channel(context: Context) = context.getSystemService(NotificationManager::class.java)
            ?.createNotificationChannel(NotificationChannel(CHANNEL, "Workout reminders", NotificationManager.IMPORTANCE_DEFAULT).apply { description = "One on days with a workout, and none once you've trained" })

        /** True when Android lets the reminder show: the permission, the app's switch and this kind's own. */
        fun allowed(context: Context): Boolean {
            channel(context)
            val manager = context.getSystemService(NotificationManager::class.java) ?: return false
            val granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
            return granted && manager.areNotificationsEnabled() && manager.getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE
        }

        /** Android's own page where the app's notifications are turned back on. */
        fun settings(context: Context): Intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
    }
}

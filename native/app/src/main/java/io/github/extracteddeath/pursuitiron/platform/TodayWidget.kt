// Pursuit Iron — platform/TodayWidget.kt
//
// The home screen widget: the next workout, or the one under way, from the
// saved snapshot. A tap opens the app.

package io.github.extracteddeath.pursuitiron.platform

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import io.github.extracteddeath.pursuitiron.MainActivity
import io.github.extracteddeath.pursuitiron.R
import java.time.LocalDate
import java.time.ZoneId

class TodayWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        draw(context, manager, ids)
        refreshAtMidnight(context)
    }

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) = draw(context, manager, intArrayOf(id))

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == NEW_DAY) refresh(context)
    }

    companion object {
        private const val NEW_DAY = "io.github.extracteddeath.pursuitiron.NEW_DAY"
        private const val WEEK_LINE_DP = 100

        private fun name(context: Context) = ComponentName(context, TodayWidget::class.java)
        private fun ids(context: Context): IntArray = AppWidgetManager.getInstance(context)?.getAppWidgetIds(name(context)) ?: IntArray(0)

        /** Draws every widget again from the saved snapshot. */
        fun refresh(context: Context) {
            val ids = ids(context)
            if (ids.isEmpty()) return
            draw(context, AppWidgetManager.getInstance(context), ids)
            refreshAtMidnight(context)
        }

        /** True when this home screen lets the app offer the widget. */
        fun canPin(context: Context): Boolean = AppWidgetManager.getInstance(context)?.isRequestPinAppWidgetSupported == true
        fun pin(context: Context): Boolean = canPin(context) && AppWidgetManager.getInstance(context).requestPinAppWidget(name(context), null, null)

        private fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val snapshot = TodaySnapshots.load(context)
            val text = snapshot.widget(LocalDate.now())
            val open = openApp(context)
            ids.forEach { id ->
                val tall = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0) >= WEEK_LINE_DP
                val views = RemoteViews(context.packageName, R.layout.widget_today).apply {
                    setTextViewText(R.id.widget_over, text.over)
                    setTextViewText(R.id.widget_title, text.title)
                    setTextViewText(R.id.widget_sub, text.sub)
                    setTextViewText(R.id.widget_week, text.week.orEmpty())
                    setViewVisibility(R.id.widget_week, if (tall && text.week != null) View.VISIBLE else View.GONE)
                    snapshot.colors?.let { c ->
                        setInt(R.id.widget_card, "setColorFilter", c.card)
                        setTextColor(R.id.widget_over, c.accent)
                        setTextColor(R.id.widget_title, c.title)
                        setTextColor(R.id.widget_sub, c.text)
                        setTextColor(R.id.widget_week, c.text)
                    }
                    setOnClickPendingIntent(R.id.widget_root, open)
                }
                manager.updateAppWidget(id, views)
            }
        }

        // "Today" turns into yesterday at midnight. The phone isn't woken for it.
        private fun refreshAtMidnight(context: Context) {
            val at = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).plusSeconds(5).toInstant().toEpochMilli()
            val call = PendingIntent.getBroadcast(context, 0, Intent(NEW_DAY, null, context, TodayWidget::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            context.getSystemService(AlarmManager::class.java)?.set(AlarmManager.RTC, at, call)
        }

        internal fun openApp(context: Context): PendingIntent = PendingIntent.getActivity(
            context, 0,
            Intent(context, MainActivity::class.java).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
    }
}

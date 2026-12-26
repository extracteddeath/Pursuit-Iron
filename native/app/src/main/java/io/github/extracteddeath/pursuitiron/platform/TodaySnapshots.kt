// Pursuit Iron — platform/TodaySnapshots.kt
//
// Where the app leaves the next workouts for the widget and the reminder
// (model/TodaySnapshot.kt). Only on this phone.

package io.github.extracteddeath.pursuitiron.platform

import android.content.Context
import io.github.extracteddeath.pursuitiron.data.stateJson
import io.github.extracteddeath.pursuitiron.model.TodaySnapshot

object TodaySnapshots {
    private const val KEY = "snapshot"
    private fun prefs(context: Context) = context.getSharedPreferences("today_snapshot", Context.MODE_PRIVATE)

    fun load(context: Context): TodaySnapshot = prefs(context).getString(KEY, null)
        ?.let { runCatching { stateJson.decodeFromString(TodaySnapshot.serializer(), it) }.getOrNull() } ?: TodaySnapshot()

    /** Saves it, and brings the widget and the reminder in line with it. */
    fun save(context: Context, snapshot: TodaySnapshot) {
        prefs(context).edit().putString(KEY, stateJson.encodeToString(TodaySnapshot.serializer(), snapshot)).apply()
        TodayWidget.refresh(context)
        WorkoutReminder.schedule(context, snapshot)
    }
}

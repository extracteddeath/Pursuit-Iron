package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.model.SnapshotSession
import io.github.extracteddeath.pursuitiron.model.SnapshotSource
import io.github.extracteddeath.pursuitiron.model.TodaySnapshot
import io.github.extracteddeath.pursuitiron.model.WidgetText
import io.github.extracteddeath.pursuitiron.model.clockText
import iron.shared.TodayView
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDate
import java.time.LocalDateTime

class TodaySnapshotTest {
    // A Monday.
    private val mon = LocalDate.of(2027, 1, 4)
    private fun day(n: Long) = mon.plusDays(n)
    private val fixed = TodaySnapshot(
        hasProgram = true, writtenOn = "$mon", daysPerWeek = 3, trainedOn = "${day(-3)}", weekDone = 12, weekPlanned = 60,
        upcoming = listOf(SnapshotSession("Full Body A", "$mon", 58, 6), SnapshotSession("Full Body B", "${day(2)}"), SnapshotSession("Full Body C", "${day(4)}")),
    )

    @Test
    fun theWidgetSaysWhatIsNext() {
        assertEquals(WidgetText("TODAY", "Full Body A", "~58 min · 6 lifts", "This week: 12 of 60 sets"), fixed.widget(mon))
        val after = fixed.copy(trainedOn = "$mon", upcoming = fixed.upcoming.drop(1))
        assertEquals("DONE FOR TODAY" to "Next: Full Body B", after.widget(mon).let { it.over to it.title })
        assertEquals("Wednesday", after.widget(mon).sub)
        assertEquals("REST DAY" to "Tomorrow", after.widget(day(1)).let { it.over to it.sub })
        assertEquals("STILL TO DO" to "From yesterday · ~58 min · 6 lifts", fixed.widget(day(1)).let { it.over to it.sub })
        assertEquals("IN PROGRESS" to "7 of 20 sets · Resume", fixed.copy(inProgress = "Full Body A", setsLogged = 7, setsTotal = 20).widget(mon).let { it.over to it.sub })
        assertEquals("No program yet", TodaySnapshot().widget(mon).title)
        assertEquals("PROGRAM FINISHED", fixed.copy(programDone = true, upcoming = emptyList()).widget(mon).over)
    }

    @Test
    fun remindsOnWorkoutDaysOnlyAndNeverAfterTraining() {
        assertEquals("Full Body A", fixed.reminder(mon)?.title)
        assertNull("trained today", fixed.copy(trainedOn = "$mon").reminder(mon))
        assertNull("training now", fixed.copy(inProgress = "Full Body A").reminder(mon))
        // Missed Monday: once more on Tuesday, then Wednesday's own workout, and nothing on Thursday two days on.
        assertEquals("Full Body A", fixed.reminder(day(1))?.title)
        assertEquals("Full Body B", fixed.reminder(day(2))?.title)
        assertEquals("Full Body C", fixed.reminder(day(4))?.title)
        val trained = fixed.copy(trainedOn = "$mon", upcoming = fixed.upcoming.drop(1))
        assertNull("rest day", trained.reminder(day(1)))
        // An app left closed stops by itself.
        assertNull(fixed.reminder(day(9)))
        assertNull(TodaySnapshot().reminder(mon))
    }

    @Test
    fun aProgramWithoutFixedDaysCountsFromTheLastWorkout() {
        val any = fixed.copy(trainedOn = "$mon", upcoming = fixed.upcoming.map { it.copy(date = null) })
        assertNull(any.reminder(day(1)))
        assertEquals("Full Body A", any.reminder(day(2))?.title)
        assertNull("quiet after two weeks away", any.reminder(day(15)))
        assertEquals("NEXT WORKOUT", any.widget(day(2)).over)
    }

    @Test
    fun theReminderSaysWhichWorkoutAndWhy() {
        assertEquals("Full Body A is today" to "~58 min · 6 lifts. Tap to start.", fixed.reminderText(fixed.upcoming[0], mon))
        assertEquals("Full Body A is still to do", fixed.reminderText(fixed.upcoming[0], day(1)).first)
        assertEquals("Full Body B is next" to "Tap to start.", fixed.reminderText(SnapshotSession("Full Body B"), mon))
    }

    @Test
    fun theNextAlarmIsLaterTodayOrTomorrow() {
        val noon = LocalDateTime.of(2027, 1, 4, 12, 0)
        assertEquals(LocalDateTime.of(2027, 1, 4, 18, 0), TodaySnapshot.nextReminder(noon, 18 * 60))
        assertEquals(LocalDateTime.of(2027, 1, 5, 12, 0), TodaySnapshot.nextReminder(noon, 12 * 60))
        assertEquals(listOf("6:00 AM", "12:00 PM", "8:00 PM"), listOf(6, 12, 20).map { clockText(it * 60, false) })
        assertEquals("06:00", clockText(360, true))
    }

    @Test
    fun keepsWhatWasSavedUntilTheEngineAnswers() {
        val source = SnapshotSource(mon, hasProgram = true, engineProgram = true, trainedOn = null, workoutTitle = "Full Body A", setsLogged = 0, setsTotal = 20, colors = null, remindAt = 720)
        val none: TodayView? = null
        assertNull(TodaySnapshot.of(source, none, null, null))
        assertEquals(TodaySnapshot(writtenOn = "$mon", setsTotal = 20, remindAt = 720), TodaySnapshot.of(source.copy(hasProgram = false), none, null, null))
    }
}

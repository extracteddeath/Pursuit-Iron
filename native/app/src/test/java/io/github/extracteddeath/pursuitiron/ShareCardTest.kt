package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.model.CompletedExercise
import io.github.extracteddeath.pursuitiron.model.CompletedSet
import io.github.extracteddeath.pursuitiron.model.CompletedWorkout
import io.github.extracteddeath.pursuitiron.platform.ShareCard
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class ShareCardTest {
  @Test
  fun weightsStayOffWhenTheyAreSwitchedOff() {
    val workout = ShareCard("Pursuit Iron · Dec 26", "Upper A", "58 min · 19 sets", "12,400 lb", rows = listOf(ShareCard.Row("Bench Press", "225 lb")))
    assertEquals("58 min · 19 sets · 12,400 lb", workout.subtitle(true))
    assertEquals("58 min · 19 sets", workout.subtitle(false))
    val record = ShareCard("Pursuit Iron · Dec 26", "Bench Press", "New personal record", "225 lb × 5", big = "225 lb")
    assertEquals("Bench Press\nNew personal record · 225 lb × 5\n225 lb", record.caption(true))
    assertFalse(record.caption(false).contains("225"))
    assertEquals(ShareCard.Row("Curl", "32.5 lb × 9", "3 sets"), ShareCard.lift("Curl", listOf(30.0 to 12, 32.5 to 8, 32.5 to 9)))
    assertEquals(ShareCard.Row("Pull Up", "9 reps", "1 set"), ShareCard.lift("Pull Up", listOf(0.0 to 9)))
    assertEquals(null, ShareCard.lift("Row", emptyList()))
  }

  @Test
  fun aWorkoutKeepsItsNoteAndOlderOnesOpenWithoutOne() {
    val w = CompletedWorkout("w1", 20000, "Upper A", "p", 60, exercises = listOf(CompletedExercise("e", null, "Curl", listOf(CompletedSet(1, 30, 10, 2, 2, true)))), note = "Slept badly", engineWorkoutId = "x")
    val json = Json { ignoreUnknownKeys = true }
    assertEquals(w, json.decodeFromString(CompletedWorkout.serializer(), json.encodeToString(CompletedWorkout.serializer(), w)))
    val old = json.decodeFromString(CompletedWorkout.serializer(), """{"id":"w1","epochDay":20000,"title":"A","programId":"p","durationSeconds":60,"exercises":[]}""")
    assertEquals("" to null, old.note to old.engineWorkoutId)
  }
}

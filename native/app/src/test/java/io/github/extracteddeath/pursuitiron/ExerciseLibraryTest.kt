// Pursuit Iron — the exercise library is the engine's catalog, and what an older
// save or outline called a lift still finds it.
package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.data.StateStore
import io.github.extracteddeath.pursuitiron.model.CompletedExercise
import io.github.extracteddeath.pursuitiron.model.CompletedWorkout
import io.github.extracteddeath.pursuitiron.model.ExerciseCatalog
import io.github.extracteddeath.pursuitiron.model.ExerciseCategory
import io.github.extracteddeath.pursuitiron.model.GymGear
import io.github.extracteddeath.pursuitiron.model.LegacyLifts
import io.github.extracteddeath.pursuitiron.model.ProgramCatalog
import io.github.extracteddeath.pursuitiron.model.StartingGyms
import io.github.extracteddeath.pursuitiron.viewmodel.PursuitUiState
import iron.shared.GraalRuntime
import iron.shared.MemoryStore
import iron.shared.SharedEngine
import iron.shared.catalog
import iron.shared.fitGymGear
import java.io.File
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ExerciseLibraryTest {
  @Test
  fun theLibraryIsTheEnginesCatalog() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-21").use { engine ->
      engine.start(File(System.getProperty("pursuit.engine.bundle")).readText())
      val catalog = engine.catalog()
      assertTrue("${catalog.size}", catalog.size > 300)
      assertEquals(catalog.map { it.id to it.name }, ExerciseCatalog.all.map { it.id to it.name })
      // What a gym can do is the engine's answer too.
      for (gym in StartingGyms.all) {
        val out = engine.fitGymGear(GymGear.of(gym)).excludedExerciseIds.toSet()
        val here = ExerciseCatalog.all.filter { ExerciseCatalog.isAvailableInGym(it, gym) }.map { it.id }.toSet()
        assertEquals("${gym.name}: ruled out by the engine, shown as available", emptySet<String>(), here intersect out)
        assertEquals(gym.name, here.size, ExerciseCatalog.availableCountInGym(gym))
      }
    }
  }

  @Test
  fun searchFindsWhatTheEngineFinds() {
    val expected = Json.decodeFromString<Map<String, List<String>>>(File(System.getProperty("pursuit.exercise.searches")).readText())
    assertTrue(expected.size > 10)
    for ((query, ids) in expected) assertEquals(query, ids, ExerciseCatalog.search(query).map { it.id })
  }

  @Test
  fun everyLiftCanBeShownAndFound() {
    for (x in ExerciseCatalog.all) {
      assertEquals(x.id, ExerciseCatalog.findByIdOrName(x.id)?.id)
      assertEquals(x.name, x.id, ExerciseCatalog.sameLift(x.name)?.id)
      assertTrue(x.name, x.category !in setOf(ExerciseCategory.All, ExerciseCategory.Today, ExerciseCategory.Favorites) && x.primaryMuscles.isNotEmpty() && x.defaultRepsLow in 1..x.defaultRepsHigh)
    }
    val ids = ExerciseCatalog.all.map { it.id }.toSet()
    assertEquals(emptyList<String>(), LegacyLifts.ids.values.filter { it !in ids })
    assertEquals("barbell_bench", ExerciseCatalog.sameLift("Bench Press")?.id)
    assertEquals("db-bench", ExerciseCatalog.findByIdOrName(null, "DB Bench Press")?.id)
    assertEquals(null, ExerciseCatalog.findByIdOrName(null, "Zzz"))
    // Every lift the phone's outlines name is in the library.
    val named = ProgramCatalog.templates.flatMap { t ->
      ProgramCatalog.generateProgram(io.github.extracteddeath.pursuitiron.model.BuilderDraft(split = t.split, goal = t.goal, constraints = t.constraints), "p").dayDrafts.flatMap { it.exercises }
    }
    assertEquals(emptyList<String>(), named.filter { it.catalogId !in ids }.map { it.name }.distinct())
  }

  @Test
  fun anOlderSaveKeepsItsFavouritesBansNotesAndHistory() {
    val row = SampleWorkout.exercises.first().let { x -> x.copy(id = "bench_press", catalogId = "bench_press", sets = x.sets.mapIndexed { i, set -> set.copy(id = "own$i") }) }
    val done = CompletedWorkout(id = "w", epochDay = 20_000, title = "Push", programId = "p", durationSeconds = 60, exercises = listOf(CompletedExercise(exerciseId = "bench_press", catalogId = "bench_press", name = "Bench Press", sets = emptyList())))
    val old = PursuitUiState(
      favoriteExerciseIds = setOf("bench_press", "rdl"), bannedExerciseIds = setOf("triceps_dip_bw", "my own"), pinnedSetupNotes = mapOf("leg_press" to "Seat 4", "hip_thrust" to "Pad"),
      workoutExercises = listOf(row), workoutHistory = listOf(done),
    )
    val text = String(StateStore.encode(old, 0L)).replaceFirst("\"schema\":2", "\"schema\":1")
    val now = StateStore.decodeBackup(text.encodeToByteArray(), 0L)
    assertEquals(setOf("barbell_bench", "rdl"), now.favoriteExerciseIds)
    assertEquals(setOf("dips-tri", "my own"), now.bannedExerciseIds)
    assertEquals(mapOf("leg_press" to "Seat 4", "hip-thrust" to "Pad"), now.pinnedSetupNotes)
    assertEquals("barbell_bench" to "barbell_bench", now.workoutExercises.single().let { it.id to it.catalogId })
    assertEquals("barbell_bench" to "barbell_bench", now.workoutHistory.single().exercises.single().let { it.exerciseId to it.catalogId })
    // A save from this version is read as it is.
    assertEquals(old.favoriteExerciseIds, StateStore.decodeBackup(StateStore.encode(old, 0L), 0L).favoriteExerciseIds)
  }
}

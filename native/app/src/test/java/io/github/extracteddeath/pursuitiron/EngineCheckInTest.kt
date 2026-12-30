// Pursuit Iron — EngineCheckInTest.kt
//
// How you feel, the block focus note, and the parts of the logger and Progress
// that Android works out itself but must show as the engine would.

package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.model.Consistency
import io.github.extracteddeath.pursuitiron.model.LoggerSetCard
import io.github.extracteddeath.pursuitiron.model.NextLift
import io.github.extracteddeath.pursuitiron.engine.EngineHistory
import io.github.extracteddeath.pursuitiron.model.PrType
import io.github.extracteddeath.pursuitiron.model.ReadinessMood
import io.github.extracteddeath.pursuitiron.model.WorkoutEffort
import io.github.extracteddeath.pursuitiron.model.WorkoutHistory
import io.github.extracteddeath.pursuitiron.engine.EngineSwap
import io.github.extracteddeath.pursuitiron.engine.EngineTargets
import iron.shared.catalog
import iron.shared.createCustomLift
import iron.shared.customLifts
import iron.shared.liftInfo
import iron.shared.logMeasurement
import iron.shared.measurements
import iron.shared.PlanPreview
import iron.shared.PlanWeeks
import iron.shared.planWeeks
import iron.shared.previewProgram
import iron.shared.BuilderRequest
import iron.shared.createProgram
import iron.shared.setRecords
import iron.shared.removeMeasurement
import iron.shared.previewWorkout
import iron.shared.LoggedExercise
import iron.shared.LoggedSet
import iron.shared.recordWorkout
import iron.shared.BuilderChoices
import iron.shared.GraalRuntime
import iron.shared.HostGym
import iron.shared.MemoryStore
import iron.shared.SharedEngine
import iron.shared.checkIn
import iron.shared.coach
import iron.shared.createPlan
import iron.shared.registerHostGym
import iron.shared.setBlockFocus
import iron.shared.today
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.time.LocalDate

class EngineCheckInTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()

  @Test
  fun feelingAndFocusAreTheEngines() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertEquals("transaction_committed", engine.createPlan(BuilderChoices("Feel", split = "upper_lower", count = 4, minutes = 60, phases = listOf("hypertrophy_accumulation" to 4))))
      val before = engine.today().feel!!
      assertNull("nothing is chosen before it is answered", before.chosen)
      assertEquals("the same answers in the same words", ReadinessMood.entries.map { Triple(it.engineId, it.label, it.subtitle) }, before.options.map { Triple(it.id, it.label, it.sub) })
      assertNull(engine.checkIn("beat_up"))
      val after = engine.today()
      assertEquals("beat_up", after.feel!!.chosen)
      assertEquals(listOf("beat_up"), after.feel!!.options.filter { it.on }.map { it.id })
      assertTrue(after.insight.toString(), after.insight!!.title.contains("hard day"))
      assertEquals("UNKNOWN_FEEL", engine.checkIn("great"))

      assertEquals("", engine.coach()!!.focusNote)
      assertNull(engine.setBlockFocus("Bring up upper chest"))
      assertEquals("Bring up upper chest", engine.coach()!!.focusNote)
    }
  }

  /** A lift added today is logged whether or not the day had room for it: past the plan it counts as extra work. */
  @Test
  fun aCustomLiftDoneTodayIsLogged() = runBlocking {
    for (minutes in listOf(120, 60)) SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      engine.registerHostGym(HostGym("home", "Home", listOf("barbell", "rack", "bench", "dumbbell"), 45.0, mapOf(45.0 to 3, 25.0 to 2, 10.0 to 2, 5.0 to 2), null, 5.0, 80.0, 5.0))
      assertEquals("transaction_committed", engine.createPlan(BuilderChoices("Custom", split = "upper_lower", count = 4, minutes = minutes, phases = listOf("hypertrophy_accumulation" to 4), equipment = listOf("barbell", "rack", "bench", "dumbbell"))))
      val base = engine.catalog().first { it.id == "db_calf_raise" }
      val lift = engine.createCustomLift("Paused calf raise", base.id).lift!!
      assertEquals("DUPLICATE_CUSTOM_EXERCISE_NAME", engine.createCustomLift("Paused calf raise", base.id).reason)
      assertEquals(listOf(lift), engine.customLifts())
      val mine = EngineSwap.custom(lift, base).let { ex -> ex.copy(sets = ex.sets.take(2).map { it.withLoad(25.0).copy(isLogged = true, reps = 12) }) }
      val logged = EngineTargets.logged(listOf(mine))
      assertEquals(listOf(lift.exerciseId to 2, 0), listOf(logged.exercises.single().let { it.added to it.sets.size }, logged.extra))
      // 65 lb is a load this gym makes on a barbell (bar and a pair of 10s) and on dumbbells.
      val planned = engine.previewWorkout()!!.entries.first().let { (slot, sets) -> LoggedExercise(slot, listOf(LoggedSet(65.0, sets.first().reps ?: 8, 2, 1))) }
      val r = engine.recordWorkout(listOf(planned) + logged.exercises)
      assertEquals(r.toString(), listOf(true, 3, emptyList<String>()), listOf(r.recorded, r.completed, r.refusedSwaps))
      assertEquals(1, engine.liftInfo(lift.exerciseId)?.sessionCount)
    }
  }

  /** The builder's last step shows the program Create then makes, and a badge names the record the recap will. */
  @Test
  fun thePreviewIsTheProgramAndABadgeIsTheRecap() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val gear = listOf("barbell", "rack", "bench", "dumbbell")
      engine.registerHostGym(HostGym("home", "Home", gear, 45.0, mapOf(45.0 to 3, 25.0 to 2, 10.0 to 2, 5.0 to 2), null, 5.0, 80.0, 5.0))
      val choices = BuilderRequest("Preview", BuilderRequest.Kind.Fixed, BuilderRequest.Goal.Hypertrophy, "full_body", days = 2, minutes = 60, blockWeeks = 3, equipment = gear)
      val preview = engine.previewProgram(choices)
      assertTrue(preview.toString(), preview is PlanPreview.Ready)
      assertTrue("a preview saves nothing", engine.planWeeks().weeks.isEmpty())
      assertNull(engine.createProgram(choices))
      fun PlanWeeks.days() = weeks.map { w -> w.days.map { listOf(it.title, it.sets, it.minutes, it.preview) } }
      assertEquals(engine.planWeeks().days(), (preview as PlanPreview.Ready).weeks.days())
      assertTrue((engine.previewProgram(choices.copy(minutes = 1)) as PlanPreview.Refused).message.isNotEmpty())

      val slot = engine.previewWorkout()!!.keys.first { "db_" in it }
      val id = slot.substringAfter(':')
      assertEquals("nothing to beat yet", emptyList<Any>(), engine.setRecords(id, emptyList(), LoggedSet(30.0, 8)))
      assertTrue(engine.recordWorkout(listOf(LoggedExercise(slot, listOf(LoggedSet(30.0, 8, 2, 1))))).recorded)
      val records = engine.setRecords(id, emptyList(), LoggedSet(35.0, 8))
      assertEquals(listOf(PrType.E1rm, PrType.Weight, PrType.SetVolume, PrType.RepCountBest), records.map { EngineHistory.recordTypes[it.metric] })
      assertEquals("+5", records[1].up)
      assertEquals(emptyList<Any>(), engine.setRecords(id, listOf(LoggedSet(35.0, 8)), LoggedSet(35.0, 8)))
    }
  }

  @Test
  fun measurementsAreKeptPerSite() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      assertEquals(emptyList<Any>(), engine.measurements())
      assertNull(engine.logMeasurement("waist", 33.5, "in"))
      assertNull(engine.logMeasurement("body_fat", 18.0, "percent"))
      assertTrue("a waist isn't a percentage", engine.logMeasurement("waist", 20.0, "percent") != null)
      val sites = engine.measurements()
      assertEquals(setOf("waist", "body_fat"), sites.map { it.site }.toSet())
      val waist = sites.first { it.site == "waist" }
      assertEquals(33.5, waist.rows.single().value.let { if (waist.unit == "cm") it / 2.54 else it }, 0.05)
      assertNull(engine.removeMeasurement(waist.rows.single().id))
      assertEquals(listOf("body_fat"), engine.measurements().map { it.site })
    }
  }

  @Test
  fun theSetCardSaysWhatTheEngineSays() = runBlocking {
    val owned = mapOf(45.0 to 3, 25.0 to 1, 10.0 to 2, 5.0 to 1, 2.5 to 1)
    for (plates in listOf(owned, null)) SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      if (plates != null) engine.registerHostGym(HostGym("home", "Home", listOf("barbell", "rack", "bench"), 45.0, plates, null, null, null, null))
      for (load in listOf(null, 45.0, 135.0, 145.0, 190.0, 227.5, 315.0)) for (reps in listOf(1, 5, 10, 12)) {
        val card = engine.call("setCard", buildJsonObject {
          put("exerciseId", "barbell_bench"); put("weight", load?.let { JsonPrimitive(if (it % 1.0 == 0.0) "${it.toInt()}" else "$it") } ?: JsonPrimitive("")); put("reps", "$reps")
        }).result as JsonObject
        val bar = card["bar"] as JsonObject
        val status = (bar["status"] as JsonPrimitive).content
        val mine = LoggerSetCard.barText(load ?: 0.0, 45, plates)
        if (status == "exact") assertEquals("$load", (bar["text"] as JsonPrimitive).content, mine) else assertNull("$load can't be made", mine)
        val e1rm = (card["e1rm"] as? JsonObject)?.get("text")?.takeUnless { it is JsonNull } as? JsonPrimitive
        assertEquals("$load x $reps", e1rm?.content ?: "e1RM —", LoggerSetCard.e1rmText(load ?: 0.0, reps))
      }
    }
  }

  @Test
  fun theNextLiftIsTheEnginesNextLift() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      val names = listOf("Barbell Bench Press", "Chest-Supported Row (Machine)", "Alternating  Dumbbell Curl", "Hyperextension")
      for (open in 0 until 16) for (current in 0..3) for (pair in listOf(false, true)) {
        val lifts = names.mapIndexed { i, name -> NextLift.Lift(name, open shr i and 1 == 1, if (pair && i in 1..2) "A" else null) }
        val said = engine.call("nextLiftBar", buildJsonObject {
          put("current", current)
          put("lifts", buildJsonArray { lifts.forEach { add(buildJsonObject { put("name", it.name); put("open", it.open); put("group", it.group) }) } })
        }).result as JsonObject
        val mine = NextLift.bar(lifts, current)
        assertEquals("$open $current $pair", listOf("${said["next"]}", "${said["done"]}", (said["text"] as JsonPrimitive).content, (said["spoken"] as JsonPrimitive).content, "${said["back"]}", (said["backSpoken"] as JsonPrimitive).content),
          listOf("${mine.next}", "${mine.done}", mine.text, mine.spoken, "${mine.back}", mine.backSpoken))
      }
    }
  }

  @Test
  fun consistencyCountsTheLastTenWeeks() {
    val today = LocalDate.of(2026, 12, 23) // a Wednesday
    val lift = SampleWorkout.exercises.first().let { ex -> ex.copy(sets = ex.sets.map { it.copy(isLogged = true) }) }
    fun w(id: String, day: LocalDate) = WorkoutHistory.capture(id, "Day", "p", 60, WorkoutEffort.Right, listOf(lift), epochDay = day.toEpochDay())
    val c = Consistency.of(listOf(w("a", today), w("b", today), w("c", today.minusDays(1)), w("old", today.minusWeeks(11))), today)
    assertEquals(listOf(0, 1, 2, null, null, null, null), c.weeks.last())
    assertEquals(listOf(10, 2), listOf(c.weeks.size, c.activeDays))
    assertEquals("Last 10 weeks · 2 active days" to "2d logged", c.sub to c.badge)
    assertEquals("Start today", Consistency.of(emptyList(), today).badge)
  }
}

package iron.shared

import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

// A lift's goal and machines, another app's file, and a workout's note, through the engine.
class SharedLiftExtrasTest {
  private val bundle = File(System.getProperty("pursuit.engine.bundle")).readText()
  private val gym = HostGym(
    id = "home", label = "Gym", equipment = listOf("dumbbell", "machine"), barbellLbs = null, platePairs = emptyMap(), smithLbs = null, dumbbellMinLbs = 5.0, dumbbellMaxLbs = 100.0, dumbbellStepLbs = 5.0,
    stations = listOf(HostStation(id = "leg_ext", label = "Leg extension", kind = "machine", minLbs = 10.0, maxLbs = 250.0, stepLbs = 10.0, exerciseIds = listOf("leg_extension"))),
  )

  private suspend fun SharedEngine.train(lbs: Double) {
    val w = startQuickLive(listOf(QuickLift("leg_extension", 1, 10, 2))).workout!!
    assertNull(logLive(w.lifts.single().sets.first(), LoggedSet(lbs, 10, 2)).reason)
    assertNull(finishLive())
  }

  @Test
  fun aGoalAndTwoMachines() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      engine.registerHostGym(gym)
      assertEquals(false, engine.liftGoal("leg_extension")!!.can)
      engine.train(100.0)
      assertNull(engine.liftGoal("leg_extension")!!.target)
      val goal = engine.saveLiftGoal("leg_extension", 200.0).view!!
      assertTrue(goal.toString(), goal.title == "Goal · 200 lb" && goal.percent!! in 1..99 && !goal.reached)
      assertTrue(engine.saveLiftGoal("leg_extension", 0.0).message!!.isNotBlank())

      val two = engine.saveLiftMachine("leg_extension", null, "Matrix", MachineWeights(5.0, 205.0, 5.0)).view!!
      assertEquals(listOf("Matrix" to true, "Leg extension" to false), two.machines.map { it.label to it.using })
      assertEquals("5–205 lb, 5 lb steps", two.machines[0].text)
      engine.train(65.0)
      assertEquals("MACHINE_NAME_TAKEN", engine.saveLiftMachine("leg_extension", null, "matrix", null).reason)
      assertEquals("Leg extension", engine.useLiftMachine("leg_extension", "leg_ext").view!!.machines[0].label)
      assertEquals(1, engine.removeLiftMachine("leg_extension", two.machines[0].id).view!!.machines.size)
      assertEquals(null, engine.saveLiftGoal("leg_extension", null).view!!.target)
      assertEquals(false, engine.liftMachines("db_curl")!!.can)
    }
  }

  @Test
  fun aFileFromAnotherAppAndANote() = runBlocking {
    SharedEngine(GraalRuntime(), MemoryStore(), today = "2026-12-14").use { engine ->
      engine.start(bundle)
      engine.registerHostGym(gym)
      val strong = "Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE\n" +
        "2023-04-02 09:15:00,\"Leg Day\",1h 5m,\"Squat (Barbell)\",1,100,5,0,0,\"\",\"\",9\n"
      assertEquals("UNIT_REQUIRED", engine.readHistoryFile(strong).reason)
      val file = engine.readHistoryFile(strong, "kg")
      assertTrue(file.toString(), file.ready && file.workouts == 1 && file.from == "2023-04-02")
      assertTrue(engine.importHistoryFile(strong, "kg", file.fingerprint!!).imported)
      assertEquals(0, engine.readHistoryFile(strong, "kg").workouts)
      val w = engine.importedWorkouts().single()
      assertEquals(listOf("Leg Day", "Imported from Strong", "100 kg × 5"), listOf(w.title, w.source, w.lifts.single().sets.single().text))
      assertEquals("NOT_A_WORKOUT_EXPORT", engine.readHistoryFile("hello").reason)

      assertNull(engine.latestWorkoutId())
      engine.train(100.0)
      val id = engine.latestWorkoutId()!!
      assertTrue(engine.saveWorkoutNote(id, "Slept badly") && engine.saveWorkoutNote(id, ""))
      assertEquals(false, engine.saveWorkoutNote("none", "x"))
    }
  }
}

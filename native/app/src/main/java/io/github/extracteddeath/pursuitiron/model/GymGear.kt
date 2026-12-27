// Pursuit Iron — model/GymGear.kt
//
// What a gym can have, item by item: bars, benches, free weights, each machine,
// cable stations and cable attachments. The list and starting points are the
// shared engine's (rewrite-engine/gym-gear.mjs); EngineGymTest checks they
// match. What each lift needs is decided only there (SharedEngine.fitGymGear).
package io.github.extracteddeath.pursuitiron.model

object GymGear {
  /** Group → items (the engine's name → label). */
  val GROUPS: List<Pair<String, List<Pair<String, String>>>> = listOf(
    "Bars" to listOf(
      "barbell" to "Barbell",
      "ezbar" to "EZ curl bar",
      "trapbar" to "Trap / hex bar",
      "landmine" to "Landmine",
    ),
    "Benches and racks" to listOf(
      "rack" to "Squat rack",
      "bench" to "Flat bench",
      "inclinebench" to "Adjustable / incline bench",
      "declinebench" to "Decline bench",
      "preacher" to "Preacher bench",
      "pullup_bar" to "Pull-up bar",
      "dip" to "Parallel dip bars",
      "reversehyper" to "Reverse hyper",
    ),
    "Free weights" to listOf(
      "dumbbell" to "Dumbbells",
      "kettlebell" to "Kettlebells",
      "bands" to "Resistance bands",
    ),
    "Small equipment" to listOf(
      "abwheel" to "Ab wheel",
      "wristroller" to "Wrist roller",
      "gripper" to "Hand gripper",
      "neckharness" to "Neck harness",
    ),
    "Leg machines" to listOf(
      "leg_press" to "Leg press",
      "hacksquat" to "Hack squat",
      "vsquat" to "V-squat",
      "pendulum" to "Pendulum squat",
      "beltsquat" to "Belt squat",
      "legext" to "Leg extension",
      "legcurl" to "Seated leg curl",
      "lyinglegcurl" to "Lying leg curl",
      "standinglegcurl" to "Standing leg curl",
      "hipthrustmachine" to "Hip thrust machine",
      "kickback" to "Glute kickback machine",
      "abduction" to "Hip abduction",
      "adduction" to "Hip adduction",
      "calfmachine" to "Standing calf raise",
      "seatedcalf" to "Seated calf raise",
      "donkeycalf" to "Donkey calf raise",
    ),
    "Upper body machines" to listOf(
      "smith" to "Smith machine",
      "machinepress" to "Chest press",
      "inclinepress" to "Incline chest press",
      "pecdeck" to "Pec deck / reverse fly",
      "dipmachine" to "Seated dip machine",
      "machineshoulder" to "Shoulder press",
      "machinelatraise" to "Lateral raise",
      "machinerow" to "Row / chest-supported row",
      "machinepullover" to "Pullover",
      "assisted" to "Assisted pull-up / dip",
      "machineshrug" to "Shrug machine",
      "machinecurl" to "Curl machine",
      "machineext" to "Triceps machine",
      "machinecrunch" to "Ab crunch machine",
    ),
    "Cable stations" to listOf(
      "cable" to "Adjustable cable / functional trainer",
      "dualcable" to "Two cables / crossover",
      "latpulldown" to "Lat pulldown",
      "cablerow" to "Seated cable row",
    ),
    "Cable attachments" to listOf(
      "attachment:handle" to "Single / D-handles",
      "attachment:rope" to "Rope",
      "attachment:dual_rope" to "Double Rope (two ropes)",
      "attachment:straight_bar" to "Straight bar",
      "attachment:ez_bar" to "EZ bar attachment",
      "attachment:v_bar" to "V-bar / close grip",
      "attachment:lat_bar" to "Lat bar",
      "attachment:neutral_grip" to "Neutral-grip bar",
      "attachment:ankle_strap" to "Ankle cuff / strap",
      "attachment:wrist_cuff" to "Wrist cuff",
    ),
  )

  /** Every item, in the engine's names. */
  val ALL: List<String> = GROUPS.flatMap { (_, items) -> items.map { it.first } }

  /** Starting points (engine name → items); the lifter switches items on or off from there. */
  val PRESETS: Map<String, List<String>> = mapOf(
    "full" to ALL,
    "standard" to listOf(
      "barbell", "ezbar", "rack", "bench", "inclinebench", "preacher", "pullup_bar", "dumbbell", "leg_press",
      "legext", "legcurl", "lyinglegcurl", "abduction", "adduction", "seatedcalf", "smith", "machinepress",
      "pecdeck", "machineshoulder", "machinerow", "assisted", "cable", "dualcable", "latpulldown", "cablerow",
      "attachment:handle", "attachment:rope", "attachment:straight_bar", "attachment:ez_bar",
      "attachment:v_bar", "attachment:lat_bar",
    ),
    "home" to listOf(
      "barbell", "rack", "bench", "pullup_bar", "dumbbell",
    ),
    "dumbbell" to listOf(
      "bench", "dumbbell",
    ),
  )

  /** The starting points as setup offers them, with the kind of gym each one is. */
  val PRESET_CHOICES: List<Triple<String, String, GymType>> = listOf(
    Triple("full", "Full gym", GymType.Commercial),
    Triple("standard", "Commercial basics", GymType.Commercial),
    Triple("home", "Home gym", GymType.Home),
    Triple("dumbbell", "Dumbbells only", GymType.Home),
  )

  // Items this app already saved under its own ids keep them, so their weight
  // stacks and the engine's record of those machines carry on.
  private val ITEM_ID = mapOf(
    "legcurl" to "leg_curl", "legext" to "leg_ext", "hacksquat" to "hack_a", "machinepress" to "chest_press", "cable" to "cables",
  )
  private val GEAR_ID = ITEM_ID.entries.associate { (gear, item) -> item to gear }
  private const val ATTACHMENTS = "Cable attachments"

  fun itemId(gear: String): String = ITEM_ID[gear] ?: gear
  private val ITEM_IDS: Set<String> = ALL.map(::itemId).toSet()

  /** True for a station the lifter added by name; false for the list's own items. */
  fun isCustom(m: MachineToggleItem): Boolean = m.id !in ITEM_IDS

  /** The whole list with [on] switched on. Stacks and added stations come from [from]. */
  fun items(on: Collection<String>, from: List<MachineToggleItem> = emptyList()): List<MachineToggleItem> {
    val old = from.associateBy { it.id }
    val own = GROUPS.flatMap { (group, items) ->
      items.map { (gear, label) ->
        val before = old[itemId(gear)]
        MachineToggleItem(itemId(gear), label, "", gear in on, group, before?.stack, before?.attachments ?: emptyList())
      }
    }
    return own + from.filter { isCustom(it) && it.id !in REPLACED }
  }

  // Switches from before the list that stood for several items at once.
  private val REPLACED = setOf("power_rack", "attachments", "hack_b")

  /**
   * A gym saved before the list, with the whole list. What it had stays on; the
   * old rack, cable and attachment switches turn on what they stood for. Items
   * it could never answer for are on in a commercial gym and off elsewhere.
   */
  fun complete(gym: GymProfile): GymProfile {
    val old = gym.machines.associateBy { it.id }
    if (ITEM_IDS.all { it in old }) return gym
    fun was(id: String) = old[id]?.enabled
    val full = gym.gymType == GymType.Commercial
    val on = ALL.filter { gear ->
      when {
        gear == "barbell" || gear == "dumbbell" -> was(gear) ?: true
        gear == "rack" || gear == "bench" || gear == "inclinebench" -> was(gear) ?: was("power_rack") ?: full
        gear == "hacksquat" -> was("hack_a") == true || was("hack_b") == true
        gear.startsWith("attachment:") -> was(gear) ?: (was("attachments") == true && (full || gear.substringAfter(':') in GymStations.LEGACY_ATTACHMENTS))
        else -> was(itemId(gear)) ?: full
      }
    }
    return gym.copy(machines = items(on, gym.machines))
  }

  /** The gym's items in the engine's names. A bar without plates, or dumbbells without weights, can't be used. */
  fun of(gym: GymProfile): List<String> = complete(gym).machines
    .filter { it.enabled && !isCustom(it) }
    .map { GEAR_ID[it.id] ?: it.id }
    .filterNot { it in LOADED_BARS && gym.platePairsOwned.values.none { pairs -> pairs > 0 } }
    .filterNot { it == "dumbbell" && gym.dumbbells.maxLbs <= 0 }

  private val LOADED_BARS = setOf("barbell", "ezbar", "trapbar", "landmine", "smith")

  /** Attachments are only worth asking about once there is a cable station. */
  fun shown(gym: GymProfile): Map<String, List<MachineToggleItem>> {
    val cables = gym.machines.any { it.enabled && GymStations.isStation(it) }
    return gym.machines.groupBy { it.category }.filterKeys { it != ATTACHMENTS || cables }
  }

  /** What still looks incomplete, in words, or null. */
  fun hint(gym: GymProfile): String? {
    val on = of(gym)
    return when {
      on.isEmpty() -> "Pick what this gym has, or programs can't be built for it."
      gym.machines.any { it.enabled && GymStations.isStation(it) } && on.none { it.startsWith("attachment:") } ->
        "Pick your cable attachments, or no cable exercises will be used."
      "barbell" in on && "rack" !in on -> "No squat rack: squats and heavy presses from the rack are left out."
      else -> null
    }
  }
}

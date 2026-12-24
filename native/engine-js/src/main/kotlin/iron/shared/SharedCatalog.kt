// Pursuit Iron — iron/shared/SharedCatalog.kt
//
// The engine's exercise catalog, as far as a host needs it to tell which lifts
// a gym can do. The engine's own rule (catalogExerciseEligible in
// rewrite-engine/catalog-contract.mjs): a lift is possible when the gym has
// everything in any one of its setups.
package iron.shared

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

/** One catalog lift. setups are its usual equipment and each alternative, in the builder's equipment names. */
data class CatalogLift(
  val id: String, val name: String, val setups: List<Set<String>>,
  val barbell: Boolean = false, val primaryMuscles: List<String> = emptyList(), val secondaryMuscles: List<String> = emptyList(),
) {
  /** Whether [equipment] covers a setup. Bodyweight is the program's own switch, so it counts as available here. */
  fun possibleWith(equipment: Set<String>): Boolean = setups.any { setup -> setup.all { it == "bodyweight" || it in equipment } }
}

suspend fun SharedEngine.catalog(): List<CatalogLift> {
  val answer = call("catalog")
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  fun JsonElement?.names() = (this as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull }.toSet()
  return (answer.result as? JsonArray).orEmpty().mapNotNull { e ->
    val o = e as? JsonObject ?: return@mapNotNull null
    val id = (o["id"] as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null
    val muscles = o["muscles"] as? JsonObject ?: JsonObject(emptyMap())
    fun role(name: String) = muscles.filterValues { ((it as? JsonObject)?.get("role") as? JsonPrimitive)?.contentOrNull == name }.keys.toList()
    CatalogLift(id, (o["name"] as? JsonPrimitive)?.contentOrNull ?: id,
      listOf(o["equipment"].names()) + (o["equipmentAlternatives"] as? JsonArray).orEmpty().map { it.names() },
      barbell = ((o["flags"] as? JsonObject)?.get("barbell") as? JsonPrimitive)?.contentOrNull == "true",
      primaryMuscles = role("primary"), secondaryMuscles = role("secondary"))
  }
}

// Pursuit Iron — the words the app uses, explained (rewrite-engine/training-terms.mjs).
package iron.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement

@Serializable
data class TermSource(val label: String, val url: String)

/** [short]: the letters it goes by, "RIR"; [app]: how this app uses it; [source] is null for the app's own words. */
@Serializable
data class TrainingTerm(
  val id: String, val name: String, val short: String? = null, val what: String, val example: String, val app: String, val source: TermSource? = null,
)

@Serializable
data class TermGroup(val name: String, val terms: List<TrainingTerm>)

@Serializable
data class TrainingTerms(val title: String, val note: String, val groups: List<TermGroup>) {
  fun find(id: String): TrainingTerm? = groups.firstNotNullOfOrNull { g -> g.terms.find { it.id == id } }
}

suspend fun SharedEngine.trainingTerms(): TrainingTerms {
  val answer = call("trainingTerms")
  if (!answer.ok) throw SharedEngineException(answer.error!!, answer.message)
  return viewJson.decodeFromJsonElement(answer.result as JsonObject)
}

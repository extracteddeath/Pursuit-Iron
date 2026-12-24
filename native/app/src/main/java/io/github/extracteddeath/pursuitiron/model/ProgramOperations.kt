// Pursuit Iron — model/ProgramOperations.kt
//
// Whole-program operations shown in the program switcher: Refresh (rebuild with
// the current program logic, previewed before it applies), Restart from week 1,
// and Duplicate. Workout history is never touched by any of them.
//
// STATUS: Refresh rebuilds with the screen-side generator (ProgramCatalog), so
// it does not yet keep user-owned exercises, ordered finishers or progression
// choices the way the engine's Optimize/Refresh does (F03). The preview says
// exactly what will change, so nothing is replaced without the lifter seeing it.
// Swap the generator for the engine's plan-operations once it is connected.

package io.github.extracteddeath.pursuitiron.model

/** One line of a refresh preview, grouped by day. */
data class ProgramChange(val day: String, val text: String)

object ProgramOperations {
    /** The program rebuilt from its own settings, keeping its identity and place in the cycle. */
    fun refreshed(program: TrainingProgram): TrainingProgram {
        if (program.handWritten) return program
        val customPreset = ProgramCatalog.cyclePresets.firstOrNull { it.isCustom }?.id
        val draft = BuilderDraft(
            name = program.name,
            mode = program.mode,
            split = program.split,
            goal = program.goal,
            cyclePresetId = if (program.phases.isNotEmpty() && customPreset != null) customPreset else BuilderDraft().cyclePresetId,
            customPhases = program.phases.ifEmpty { ProgramCatalog.defaultCustomPhases },
            constraints = program.constraints,
            sourceTemplateId = program.templateId,
        )
        val rebuilt = ProgramCatalog.generateProgram(draft, id = program.id)
        return rebuilt.copy(
            id = program.id,
            name = program.name,
            currentBlock = program.currentBlock,
            currentWeek = program.currentWeek.coerceAtMost(rebuilt.durationWeeks.coerceAtLeast(1)),
            templateId = program.templateId,
            isBuiltIn = program.isBuiltIn,
        )
    }

    /** What Refresh would change, day by day. Empty means nothing changes. */
    fun diff(before: TrainingProgram, after: TrainingProgram): List<ProgramChange> = buildList {
        val days = maxOf(before.dayDrafts.size, after.dayDrafts.size)
        if (before.dayDrafts.size != after.dayDrafts.size) {
            add(ProgramChange("Week", "${before.dayDrafts.size} → ${after.dayDrafts.size} training days"))
        }
        for (i in 0 until days) {
            val old = before.dayDrafts.getOrNull(i)
            val new = after.dayDrafts.getOrNull(i)
            val label = new?.name ?: old?.name ?: "Day ${i + 1}"
            when {
                old == null -> add(ProgramChange(label, "New day · ${new!!.exercises.size} exercises"))
                new == null -> add(ProgramChange(label, "Day removed"))
                else -> {
                    if (old.name != new.name) add(ProgramChange(label, "Renamed from ${old.name}"))
                    val oldByName = old.exercises.associateBy { it.name.lowercase() }
                    val newByName = new.exercises.associateBy { it.name.lowercase() }
                    old.exercises.filter { it.name.lowercase() !in newByName }.forEach { add(ProgramChange(label, "− ${it.name}")) }
                    new.exercises.filter { it.name.lowercase() !in oldByName }.forEach { add(ProgramChange(label, "+ ${it.name} · ${it.prescriptionLabel}")) }
                    new.exercises.forEach { n ->
                        val o = oldByName[n.name.lowercase()] ?: return@forEach
                        if (o.prescriptionLabel != n.prescriptionLabel) add(ProgramChange(label, "${n.name}: ${o.prescriptionLabel} → ${n.prescriptionLabel}"))
                    }
                }
            }
        }
    }

    fun duplicate(program: TrainingProgram, newId: String): TrainingProgram =
        program.copy(id = newId, name = "${program.name} copy", currentBlock = 1, currentWeek = 1, isBuiltIn = false)
}

// Pursuit Iron — model/ProgramOperations.kt
//
// Whole-program operations shown in the program switcher: Refresh (the engine
// rebuilds the weeks still to come with its current logic), Restart from week 1,
// and Duplicate. The engine does each one; the phone's record only keeps the
// program's name, settings and place. Workout history is never touched.

package io.github.extracteddeath.pursuitiron.model

object ProgramOperations {
    /** The program's record from its own settings, keeping its identity and place in the cycle. */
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
        val rebuilt = ProgramCatalog.record(draft, id = program.id)
        return rebuilt.copy(
            id = program.id,
            name = program.name,
            currentBlock = program.currentBlock,
            currentWeek = program.currentWeek.coerceAtMost(rebuilt.durationWeeks.coerceAtLeast(1)),
            templateId = program.templateId,
            isBuiltIn = program.isBuiltIn,
        )
    }

    fun duplicate(program: TrainingProgram, newId: String): TrainingProgram =
        program.copy(id = newId, name = "${program.name} copy", currentBlock = 1, currentWeek = 1, isBuiltIn = false)
}

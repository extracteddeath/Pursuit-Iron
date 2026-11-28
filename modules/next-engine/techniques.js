const LENGTHENED_IDS = new Set(['cable_fly', 'preacher_curl', 'overhead_cable_triceps', 'seated_leg_curl', 'calf_raise', 'cable_lateral_raise']);
function eligibleTypes(ex) {
    const out = [];
    if (!ex.flags.barbell && ex.stability >= 5 && !ex.flags.compound)
        out.push('myo_reps', 'drop_set');
    else if (!ex.flags.barbell && ex.stability >= 6 && ex.flags.compound)
        out.push('drop_set');
    if (LENGTHENED_IDS.has(ex.id))
        out.push('lengthened_partials');
    return [...new Set(out)];
}
export function chooseAdvancedTechnique(exercise, planned, experience, priority, alreadyUsed, weeklyBudget) {
    if (weeklyBudget <= alreadyUsed || experience === 'novice')
        return undefined;
    if (planned.role === 'primary_strength' || planned.role === 'secondary_strength')
        return undefined;
    if (priority !== 'high' && priority !== 'specialization' && priority !== 'primary')
        return undefined;
    if (planned.sets < 1 || planned.sets > 3)
        return undefined;
    const types = eligibleTypes(exercise);
    if (!types.length)
        return undefined;
    const type = types.includes('lengthened_partials') ? 'lengthened_partials' : types[0];
    const note = type === 'myo_reps'
        ? 'On the final set only, use a brief myo-rep extension after the prescribed hard set; stop when rep quality or target effort deteriorates.'
        : type === 'drop_set'
            ? 'On the final set only, drop the load to about 80% and continue with controlled reps, then to about 60% and continue once more; stop early if rep quality or target effort breaks down.'
            : 'On the final set only, after full-ROM reps are complete, add a small number of controlled partials in the lengthened portion while technique remains stable.';
    return { type, appliesTo: 'last_set', note };
}
export function techniqueExtraSeconds(technique) {
    if (!technique)
        return 0;
    if (technique.type === 'myo_reps')
        return 75;
    if (technique.type === 'drop_set')
        return 60;
    return 45;
}

export function generatedTechniqueEligible(exercises, index, defs, experience) {
    const ex = exercises[index], def = defs.get(ex?.exerciseId);
    if (!def || experience === 'novice' || ['primary_strength','secondary_strength','strength_support'].includes(ex.role)
        || !Number.isInteger(ex.sets) || ex.sets < 1 || ex.sets > 3
        || !Array.isArray(ex.prescription?.rir) || !Number.isFinite(ex.prescription.rir[0]) || ex.prescription.rir[0] > 2) return false;
    if (!eligibleTypes(def).length || (ex.advancedTechnique && !eligibleTypes(def).includes(ex.advancedTechnique.type))) return false;
    const affected = Object.keys(def.muscles ?? {}).filter(m => (def.muscles[m]?.credit ?? 0) >= .5);
    if (!affected.length) return false;
    // Provisional amplifier-only ceiling; never trim straight-set dose here.
    return affected.every(m => {
        let dose = 0;
        for (let i=0;i<exercises.length;i++) {
            const row = exercises[i], other = defs.get(row.exerciseId);
            if (!other || !Number.isInteger(row.sets) || row.sets < 1) return false;
            const credit = other.muscles?.[m]?.credit ?? 0;
            dose += row.sets * credit;
            if (i !== index && row.advancedTechnique && credit >= .5) return false;
        }
        return dose <= 4 + .001;
    });
}
export function pruneGeneratedTechniques(exercises, defs, experience, budget, isUserOwned = () => false) {
    const out = exercises.map((ex,i) => ex.advancedTechnique && !isUserOwned(ex,i) ? {...ex, advancedTechnique:undefined} : ex);
    let used = out.filter(ex => ex.advancedTechnique).length;
    for (let i=0;i<exercises.length;i++) {
        const ex=exercises[i];
        if (!ex.advancedTechnique || isUserOwned(ex,i) || used >= budget) continue;
        const trial=out.map((row,j)=>i===j?ex:row);
        if (!generatedTechniqueEligible(trial,i,defs,experience)) continue;
        out[i]=ex; used++;
    }
    return out;
}

// Athlete-authored isolation metadata, never an automatic ranking model.
// The family/primary pairing is explicit; no borrowed exercise ID, fatigue
// estimate, performance baseline or implied strength-lift specificity.
const families=Object.freeze({
    elbow_flexion:['biceps'],elbow_extension:['triceps'],lateral_raise:['side_delts'],rear_delt:['rear_delts'],
    chest_adduction:['chest'],knee_flexion:['hamstrings'],knee_extension:['quads'],calf:['calves'],
    wrist_flexion:['forearms'],wrist_extension:['forearms'],hip_abduction:['abductors'],hip_adduction:['adductors'],
    shoulder_elevation:['traps'],core:['core']
});
const muscles=new Set(['chest','biceps','triceps','side_delts','rear_delts','front_delts','forearms','traps','quads','hamstrings','glutes','calves','core','adductors','abductors']);
const fields=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const integer=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
export function validIndependentExerciseMetadata(m){
    if(!fields(m,['schemaVersion','equipment','movementFamily','muscles','practicalReps','loadingMode'])||
        m.schemaVersion!==1||m.loadingMode!=='external_load'||!Array.isArray(m.equipment)||m.equipment.length!==1||
        !['machine','cable','dumbbell'].includes(m.equipment[0])||!Object.hasOwn(families,m.movementFamily)||
        !m.muscles||typeof m.muscles!=='object'||Array.isArray(m.muscles)||!Array.isArray(m.practicalReps)||m.practicalReps.length!==2||
        !integer(m.practicalReps[0],1,100)||!integer(m.practicalReps[1],m.practicalReps[0],100))return false;
    const entries=Object.entries(m.muscles);
    if(!entries.length||entries.length>4||entries.some(([k,v])=>!muscles.has(k)||!fields(v,['role','credit'])||
        !(v.role==='primary'&&v.credit===1||v.role==='secondary'&&v.credit===.5||v.role==='minor'&&v.credit===.25)))return false;
    const primary=entries.filter(([,v])=>v.role==='primary');
    return primary.length===1&&families[m.movementFamily].includes(primary[0][0]);
}
export function independentExerciseEntry(d){
    if(!d||d.baseExerciseId!==null||!validIndependentExerciseMetadata(d.independentDefinition))return null;
    const m=d.independentDefinition;
    return {id:d.exerciseId,name:d.name,custom:true,equipment:structuredClone(m.equipment),movementFamily:m.movementFamily,
        flags:{barbell:false,bodyweight:false,compound:false},muscles:structuredClone(m.muscles),
        practicalReps:structuredClone(m.practicalReps),loadingMode:m.loadingMode,personalDefinition:'independent-isolation-v1'};
}
export function independentExerciseFitsGym(entry,gym){
    return entry?.personalDefinition!=='independent-isolation-v1'||!!gym&&entry.equipment.every(x=>gym.equipment.includes(x));
}

import {catalogExerciseEligible} from './catalog-contract.mjs';

// Source-audited new Garage Gym candidate. Deliberately not a general
// equipment-equivalence map: several legacy tags omit necessary apparatus.
// No rack, incline bench, landmine, sliders, cables or machines are assumed.
export const GARAGE_GYM_EQUIPMENT=Object.freeze(['barbell','bench','dumbbell','pullup_bar']);
const setups=Object.freeze({
    barbell_row:['barbell'],rdl:['barbell'],hip_thrust:['barbell','bench'],
    'bb-curl':['barbell'],'bb-shrug':['barbell'],'rev-grip-curl':['barbell'],'behind-wrist-curl':['barbell'],
    pullup:['pullup_bar','bodyweight'],pushup:['bodyweight'],'pike-pushup':['bodyweight'],'diamond-pushup':['bodyweight'],
    'bw-squat':['bodyweight'],'bw-lunge':['bodyweight'],'bw-calf':['bodyweight'],'serratus-pushup':['bodyweight'],
    bodyweight_crunch:['bodyweight'],'bodyweight-floor-glute-bridge':['bodyweight'],'reverse-crunch':['bodyweight'],
    'side-lying-abduction':['bodyweight'],'dead-bug':['bodyweight'],'prone-rear-delt-raise':['bodyweight'],
    one_arm_db_row:['dumbbell','bench'],'db-bench':['dumbbell','bench'],'db-fly':['dumbbell','bench'],
    'db-neutral-press':['dumbbell','bench'],'squeeze-press':['dumbbell','bench'],'lying-db-ext':['dumbbell','bench'],
    'db-hip-thrust':['dumbbell','bench'],'db-pullover':['dumbbell','bench'],
    'db-floor-press':['dumbbell'],'db-shoulder':['dumbbell'],db_lateral_raise:['dumbbell'],
    db_rear_delt_raise:['dumbbell'],db_curl:['dumbbell'],'hammer':['dumbbell'],'cross-hammer':['dumbbell'],
    db_overhead_triceps:['dumbbell'],'tricep-kickback':['dumbbell'],'tate-press':['dumbbell'],
    db_split_squat:['dumbbell'],'goblet':['dumbbell'],'walking-lunge':['dumbbell'],'reverse-lunge':['dumbbell'],
    db_rdl:['dumbbell'],db_calf_raise:['dumbbell'],dumbbell_crunch:['dumbbell'],
    'db-shrug':['dumbbell'],'wrist-curl':['dumbbell'],'reverse-wrist-curl':['dumbbell'],
    'cossack-squat':['dumbbell'],'adductor-sumo':['dumbbell'],'sumo-squat':['dumbbell']
});
export function garageGymMovementEligible(ex){
    const required=ex&&Object.hasOwn(setups,ex.id)?setups[ex.id]:null;
    if(!required||!Array.isArray(ex.equipment)||!ex.flags)return false;
    if(JSON.stringify([...ex.equipment].sort())!==JSON.stringify([...required].sort()))return false;
    if(ex.flags.bodyweight!==required.includes('bodyweight')||ex.flags.barbell!==required.includes('barbell'))return false;
    return true;
}
export function garageGymStarterAudit(catalog){
    if(!Array.isArray(catalog)||new Set(catalog.map(e=>e?.id)).size!==catalog.length)return null;
    const equipment=new Set(GARAGE_GYM_EQUIPMENT);
    const eligible=catalog.filter(garageGymMovementEligible);
    if(!['pullup','barbell_row','rdl'].every(id=>eligible.some(e=>e.id===id)))return null;
    const excludedExerciseIds=catalog.filter(ex=>catalogExerciseEligible(ex,equipment,true,new Set())&&!garageGymMovementEligible(ex)).map(e=>e.id).sort();
    return {excludedExerciseIds,eligibleIds:eligible.map(e=>e.id).sort(),
        setupDisclosure:'Requires a barbell with suitable plates and collars, dumbbells, a stable flat bench, and a securely installed load-rated pull-up bar. No rack or incline bench is assumed. Confirm the actual setup and available loads before training.'};
}

export const TWO_DAY_DUMBBELL_EQUIPMENT=Object.freeze(['dumbbell','bench']);
export function twoDayDumbbellMovementEligible(ex){
    return garageGymMovementEligible(ex)&&!ex.flags.bodyweight&&!ex.flags.barbell&&ex.equipment.every(e=>TWO_DAY_DUMBBELL_EQUIPMENT.includes(e));
}
export function twoDayDumbbellStarterAudit(catalog){
    if(!Array.isArray(catalog)||new Set(catalog.map(e=>e?.id)).size!==catalog.length)return null;
    const allowed=new Set(TWO_DAY_DUMBBELL_EQUIPMENT),eligible=catalog.filter(twoDayDumbbellMovementEligible);
    if(!['db-bench','one_arm_db_row','db_rdl','db_split_squat','db_calf_raise','dumbbell_crunch'].every(id=>eligible.some(e=>e.id===id)))return null;
    return {eligibleIds:eligible.map(e=>e.id).sort(),
        excludedExerciseIds:catalog.filter(ex=>catalogExerciseEligible(ex,allowed,false,new Set())&&!twoDayDumbbellMovementEligible(ex)).map(e=>e.id).sort(),
        setupDisclosure:'Requires dumbbells with suitable available weights and a stable flat bench. No barbell, rack, incline bench or pull-up bar is assumed. Two weekly sessions cover upper and lower body; allow recovery between them and confirm your actual weight stock.'};
}

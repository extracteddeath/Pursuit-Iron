import {reviewExerciseCredit} from './muscle-credit-review.mjs';
import {regionalCredit} from './catalog-contract.mjs';

// Only reclaim the standard automatic two-sided time budget. Retain
// setup, prescribed rest and every nonstandard allowance.
export function compoundReplacement(lift,from,to){
    const p=lift.prescription;
    if(!from?.flags.compound||!to?.flags.compound||from.id===to.id||
       p.role!=='hypertrophy_compound'||lift.userOwned||lift.protected||lift.reviewedPrescription||
       p.owner==='manual'||p.restAdjustment||p.advancedTechnique||p.strengthScheme||
       p.progressionSelection?.source==='manual'||Object.values(p.ownership??{}).includes('user')||
       from.movementFamily!==to.movementFamily||to.flags.bodyweight!==from.flags.bodyweight||
       to.flags.unilateral||to.setupCost>from.setupCost||to.stability<from.stability||
       !to.practicalReps||p.reps[0]<to.practicalReps[0]||p.reps[1]>to.practicalReps[1])return null;
    if(Object.entries(from.muscles).some(([m,v])=>!(to.muscles[m]?.credit>=v.credit))||
       Object.entries(to.muscles).some(([m,v])=>v.credit===1&&from.muscles[m]?.credit!==1)||
       ['lats','upper_back'].some(m=>regionalCredit(from,m)!==regionalCredit(to,m)))return null;
    const original=reviewExerciseCredit(from.id)?.proposed,replacement=reviewExerciseCredit(to.id)?.proposed;
    if(!original||!replacement||Object.entries(original).some(([m,v])=>(replacement[m]??0)<v))return null;
    const costs=Object.keys(from.fatigue??{});
    if(!costs.length||costs.some(k=>!(to.fatigue?.[k]<=from.fatigue[k])))return null;
    const saved=from.flags.unilateral&&lift.activeSeconds===70&&lift.setupSeconds===165?35:0;
    const lower=costs.filter(k=>to.fatigue[k]<from.fatigue[k]);
    if(!saved&&!lower.length)return null;
    return {activeSeconds:lift.activeSeconds-saved,setupSeconds:lift.setupSeconds,
        savedSeconds:saved*lift.sets,lowerFatigue:lower};
}

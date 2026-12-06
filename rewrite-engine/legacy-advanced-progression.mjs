// Exact legacy advanced intent is not an executable load prescription.
// This intermediate representation is explicit, source-bound and protected.
// The generic rewrite wave engine uses approved percentage exposures, not
// the incumbent's rolling rep wave. Do not infer either those exposures
// or an effort-adjusted strength baseline from a saved future plan.
const methods=new Set(['wave','e1rm']);
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const range=(r,a,b)=>Array.isArray(r)&&r.length===2&&int(r[0],a,b)&&int(r[1],r[0],b);
const fail=(reason,detail=null)=>({status:'advanced_progression_unresolved',reason,detail});
export function reviewLegacyAdvancedProgression(row,{mode,phase,exercise,loadingConvention,percentage=false}={}){
    if(!methods.has(row?.progressionStyle)||percentage)return {status:'advanced_progression_ready',context:null};
    if(mode!=='reviewed_preservation')return fail('EXACT_ADVANCED_PROGRESSION_PRESERVATION_REQUIRED');
    if(!exercise||exercise.id!==row.exerciseId||!exercise.flags?.compound||!['primary_strength','secondary_strength'].includes(row.role)||
        !['foundation','hypertrophy_accumulation','mixed_accumulation','strength_accumulation','intensification','peak','maintenance','recovery'].includes(phase)||
        !['barbell_total','dumbbell_per_hand','machine_stack','smith_total','cable_stack','external_load'].includes(loadingConvention)||
        !int(row.sets,1,20)||!range(row.reps,1,100)||!range(row.rirRange,0,10)||!int(row.restSeconds,0,900)||
        row.effortProfile||row.technique||row.sourceTechnique||row.supersetGroup)
        return fail('LEGACY_ADVANCED_PROGRESSION_CONTEXT_REQUIRES_REVIEW',{method:row.progressionStyle,role:row.role,phase});
    return {status:'advanced_progression_ready',context:{schemaVersion:1,method:row.progressionStyle,
        phase,role:row.role,exerciseId:row.exerciseId,slotId:row.slotId,sets:row.sets,reps:[...row.reps],rirRange:[...row.rirRange],
        restSeconds:row.restSeconds,loadingConvention,sourceOwnership:structuredClone(row.ownership??{}),
        requirement:row.progressionStyle==='wave'?'REVIEWED_LEGACY_WAVE_CONTEXT_REQUIRED':'VERIFIED_E1RM_OR_EXPLICIT_CALIBRATION_REQUIRED',
        issuanceBlocked:true,mayAuthorizeLoad:false}};
}

// Explicit prospective fatigue budgets, expressed in catalog stress points.
// Not a measured recovery model or physiological limit. A policy author
// must choose the dimensions, days and caps; no hidden guessed thresholds.
const DIMENSIONS=new Set(['systemic','axial','lowerBack','grip','shoulder','elbow','knee']);
const key=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,60}$/.test(v);
const fail=(reason,detail=null)=>({status:'recovery_unresolved',reason,detail});
export function compileRecoveryBudgets(budgets,days){
    if(budgets===undefined)return {status:'ready',targets:[],budgets:[]};
    if(!Array.isArray(budgets)||budgets.length>60||!Array.isArray(days))
        return fail('INVALID_RECOVERY_BUDGETS');
    const dayIds=new Set(days.map(d=>d?.id)),seen=new Set(),normalized=[];
    for(const b of budgets){
        if(!b||!key(b.id)||seen.has(b.id)||!DIMENSIONS.has(b.dimension)||
            !Array.isArray(b.dayIds)||!b.dayIds.length||
            new Set(b.dayIds).size!==b.dayIds.length||
            b.dayIds.some(id=>!dayIds.has(id))||
            !Number.isSafeInteger(b.maximumPoints)||b.maximumPoints<0||b.maximumPoints>6000)
            return fail('INVALID_RECOVERY_BUDGET',b?.id);
        seen.add(b.id);
        normalized.push({id:'fatigue.'+b.id,dimension:b.dimension,
            dayIds:new Set(b.dayIds),maximumPoints:b.maximumPoints});
    }
    return {status:'ready',budgets:normalized,targets:normalized.map(b=>({
        id:b.id,min:0,preferred:0,max:b.maximumPoints*100,weight:1
    }))};
}
export function recoveryCredits(exercise,dayId,budgets){
    const result={};
    for(const b of budgets){
        if(!b.dayIds.has(dayId))continue;
        const points=exercise.fatigue?.[b.dimension];
        if(typeof points!=='number'||!Number.isFinite(points)||points<0||points>10||
            Math.abs(points*100-Math.round(points*100))>1e-7)
            return fail('UNKNOWN_OR_INVALID_FATIGUE_METADATA',{exerciseId:exercise.id,dimension:b.dimension});
        if(points)result[b.id]=Math.round(points*100);
    }
    return {status:'ready',credits:result};
}

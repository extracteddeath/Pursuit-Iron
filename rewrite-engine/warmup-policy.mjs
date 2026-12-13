import {loadHundredths,loadAtOrBelow,resolveLoadInventory} from './load-inventory.mjs';

// Equipment-aware warm-up ramps. These are preparatory rows, not working
// sets. Use the first working target rather than the maximum of a later
// dynamic or percentage set. No invented bar/plate inventory.
const ramps={
    primary_strength:[[500,5,60],[700,3,90],[850,1,120]],
    secondary_strength:[[600,5,60],[800,3,90]]
};
const fail=reason=>({status:'warmup_unresolved',reason});

// First exposure: retain the warm-up structure and time budget, but let
// the athlete choose actual warm-up weights. No percentage of an unknown
// working load, guessed bar weight, or invented equipment is prescribed.
export function firstExposureWarmups({role,unit,enabled}={}){
    if(typeof enabled!=='boolean'||!['lb','kg'].includes(unit)||!Object.hasOwn(ramps,role))return null;
    return enabled?ramps[role].map(([,reps,restSeconds])=>({kind:'warmup',load:null,reps,rir:null,unit,owner:'prescription',restSeconds})):[];
}

export function reviewWarmups({role,workingTargets,inventory,enabled=true,loadingMode='external_load',paired=false}={}){
    if(typeof enabled!=='boolean'||!Array.isArray(workingTargets)||!workingTargets.length)
        return fail('INVALID_WARMUP_REQUEST');
    const stock=resolveLoadInventory(inventory);
    if(stock.status!=='inventory_ready')return fail(stock.reason);
    const first=loadHundredths(workingTargets[0]?.load);
    if(first===null||workingTargets[0].unit!==stock.unit||!stock.loads.includes(first))
        return fail('INVALID_WARMUP_WORKING_BASE');
    if(!enabled||!Object.hasOwn(ramps,role)||loadingMode==='bodyweight'||first===0)
        return {status:'warmup_ready',targets:[],reason:'NOT_REQUIRED'};
    // Paired execution currently supports working rows only. Do not
    // silently omit a strength warm-up to fit that runtime.
    if(paired)return fail('PAIRED_STRENGTH_WARMUP_REQUIRES_REVIEW');
    const targets=[];
    for(const [fraction,reps,restSeconds] of ramps[role]){
        const n=loadAtOrBelow(stock.loads,Math.floor(first*fraction/1000));
        if(n===null||n<=0||n>=first||n===loadHundredths(targets.at(-1)?.load))continue;
        targets.push({kind:'warmup',load:n/100,reps,rir:null,unit:stock.unit,owner:'prescription',restSeconds});
    }
    return {status:'warmup_ready',targets,reason:targets.length?'EQUIPMENT_ROUNDED_RAMP':'NO_LIGHTER_STOCK'};
}
// The planner's automatic strength setup includes a warm-up allowance.
// Reserve at least the base 45 seconds plus all issued warm-up active/rest
// time, rather than charging the whole built-in allowance twice.
// Explicit legacy setups below that reserve are increased at issuance.
export function warmupSetupSeconds(exercise,targets){
    if(!Array.isArray(targets)||!Number.isSafeInteger(exercise?.setupSeconds)||
        exercise.setupSeconds<0||!Number.isSafeInteger(exercise.activeSeconds)||exercise.activeSeconds<=0)
        return null;
    if(!targets.length)return exercise.setupSeconds;
    return Math.max(exercise.setupSeconds,45+targets.reduce((n,t)=>n+exercise.activeSeconds+t.restSeconds,0));
}

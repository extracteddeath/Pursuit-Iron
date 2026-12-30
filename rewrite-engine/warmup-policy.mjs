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

// Warm-up calculator presets (read-only; nothing is issued or changed).
// [permille of the working load, reps, rest seconds before the next set].
// standard is the issued primary-strength ramp. Loads round down to the
// athlete's own stock; a barbell may open with the empty bar.
export const WARMUP_PRESETS=Object.freeze({
    minimal:[[700,3,60]],
    express:[[500,5,45],[800,2,90]],
    standard:ramps.primary_strength,
    heavy_ramp:[[400,8,45],[550,5,60],[700,3,90],[800,2,120],[900,1,150]]
});
export function reviewWarmupPreset({preset,target,inventory,emptyBar=null}={}){
    if(!Object.hasOwn(WARMUP_PRESETS,preset))return fail('UNKNOWN_WARMUP_PRESET');
    const stock=resolveLoadInventory(inventory);
    if(stock.status!=='inventory_ready')return fail(stock.reason);
    const first=loadHundredths(target);
    if(first===null||first<=0||!stock.loads.includes(first))return fail('INVALID_WARMUP_WORKING_BASE');
    const bar=emptyBar===null?null:loadHundredths(emptyBar);
    if(emptyBar!==null&&(bar===null||bar<=0||!stock.loads.includes(bar)))return fail('INVALID_EMPTY_BAR');
    const targets=[];
    const push=(n,reps,restSeconds,step)=>targets.push({load:n/100,reps,restSeconds,unit:stock.unit,
        percent:Math.round(n*100/first),step});
    // The empty bar opens with 10 easy reps when it is light. Near the working
    // weight it stands in for the ramp step it matches, with that step's reps
    // and rest: 45 lb before 55 lb (82%) is 3 reps, not 10 (Haiden's engine audit, Dec 29).
    if(bar!==null&&preset!=='minimal'&&bar<first){
        const at=Math.floor(bar*1000/first),like=WARMUP_PRESETS[preset].filter(([f])=>f<=at).at(-1);
        if(at<=500||!like)push(bar,10,45,'empty_bar');else push(bar,like[1],like[2],'empty_bar');
    }
    for(const [fraction,reps,restSeconds] of WARMUP_PRESETS[preset]){
        const n=loadAtOrBelow(stock.loads,Math.floor(first*fraction/1000));
        if(n===null||n<=0||n>=first||(targets.length&&n<=Math.round(targets.at(-1).load*100)))continue;
        push(n,reps,restSeconds,'ramp');
    }
    // The heaviest ramp set primes the first working set.
    if(targets.at(-1)?.step==='ramp')targets.at(-1).step='primer';
    return {status:'warmup_preset_ready',preset,unit:stock.unit,working:first/100,targets,
        seconds:targets.reduce((n,t)=>n+t.restSeconds,0),reason:targets.length?'EQUIPMENT_ROUNDED_RAMP':'NO_LIGHTER_STOCK'};
}

// A conservative single using proven stock. Never estimate a max or load
// past today's top working target. The caller verifies the receipt by replay.
export function optionalStrengthSingle({history,planId,asOf,stock,ramp,first,verify}){
    const [r,next]=[...history].sort((a,b)=>b.completedAt-a.completedAt);
    if(!r?.verified||!r.completed||!r.receiptId||r.planId!==planId||next?.completedAt===r.completedAt||
       !Number.isSafeInteger(r.completedAt)||!Number.isSafeInteger(asOf)||
       asOf-r.completedAt<48*3600000||asOf-r.completedAt>10*86400000||
       r.temporaryLoad||r.timeLimitedSession||r.shortened||r.injuryReturn||r.interruptionReturn||r.partialLiveSubstitution||
       r.sessionSubstitution||r.temporarySession||!r.sets?.length||r.sets.length!==r.plannedWorkingSets||
       !r.sets.every(s=>s.status==='performed'&&!s.pain&&!s.interrupted&&!s.techniqueBreakdown&&!s.nonComparable&&
           !s.recordIneligible&&Number.isInteger(s.rir)&&s.rir>=2&&s.reps>=(s.issuedReps??1)))return null;
    const top=r.sets[0],load=loadHundredths(top.load);
    if(top.reps<3||top.reps>6||!load||!ramp.length||r.unit!==stock.unit||!stock.loads.includes(load)||
       load<=loadHundredths(ramp.at(-1).load)||load>loadHundredths(first.load)||!verify(r.receiptId))return null;
    return {kind:'warmup',load:top.load,reps:1,rir:3,unit:stock.unit,owner:'prescription',restSeconds:180,optionalSingle:true};
}

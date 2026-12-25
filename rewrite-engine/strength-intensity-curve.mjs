// Planned intensity is a rep/effort trajectory, not a forecast of future
// strength. No loads or extra sets are produced here. A final peak taper
// is intentionally easier than the heaviest preceding exposure.
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const ranges={
    // A strength block's top sets run RIR 3 down to 1 (Haiden's SekuFit plan).
    strength_accumulation:{top:[5,3],backoff:[6,4],rir:[3,1]},
    intensification:{top:[4,2],backoff:[5,3],rir:[3,2]},
    // A peak's main lifts run 3 then 2 reps at RIR 2 then 1 (Haiden's SekuFit plan).
    peak:{top:[3,2],backoff:[4,3],rir:[2,1]}
};
export const PRIMER_EFFORT=11,PRIMER_RIR=PRIMER_EFFORT-2;
const lerp=(a,b,i,n)=>n===1?b:Math.round((a*(n-1-i)+b*i)/(n-1));
export function compileStrengthCurve({phase,week,weeks,blockId,exposure='heavy',minimumReps=1,taperReps}={}){
    if(taperReps!==undefined&&(taperReps!==1||phase!=='peak'||exposure!=='heavy'))return null;
    if(!int(minimumReps,1,8)||(exposure==='heavy'&&minimumReps!==1)||!['heavy','moderate','light'].includes(exposure)||!Object.hasOwn(ranges,phase)||!int(weeks,2,104)||!int(week,1,weeks)||
        typeof blockId!=='string'||!blockId.length||blockId.length>160)return null;
    const taper=phase==='peak'&&week===weeks;
    const n=phase==='peak'?Math.max(1,weeks-1):weeks;
    const i=Math.min(week-1,n-1),r=ranges[phase];
    const offset=exposure==='heavy'?0:exposure==='moderate'?1:2;
    // A second exposure of a lift runs a rep or two more at about the same
    // effort: a moderate day at the heavy day's RIR, a light day one RIR
    // easier (Haiden's SekuFit plan keeps second exposures at RIR 3 to 1).
    const rirOffset=exposure==='heavy'?0:exposure==='moderate'?0:1;
    // A deadlift's primer is singles (Haiden's SekuFit plan: 2 x 1 at 70%).
    const topReps=taper&&taperReps===1?1:Math.max(minimumReps,lerp(...r.top,i,n)+offset),
        backoffReps=Math.max(minimumReps,lerp(...r.backoff,i,n)+offset);
    // The test week's primer is about 70-75% of max (Haiden's SekuFit plan:
    // 2 x 2 at 70-75%): reps plus reserve of eleven, so 2 reps with nine in
    // reserve (about 73%) or a single with ten.
    // A second exposure's primer runs more reps and is never closer to
    // failure than the heavy day's: ten in reserve.
    const topRir=taper?exposure==='heavy'?PRIMER_EFFORT-topReps:PRIMER_EFFORT-1:Math.min(4,lerp(...r.rir,i,n)+rirOffset);
    return {policyVersion:exposure==='heavy'?'strength-intensity-curve-v1':'strength-intensity-curve-v2',
        ...(exposure==='heavy'?{}:{exposure,minimumReps}),...(taperReps!==undefined?{taperReps}:{}),blockId,week,weeks,
        stage:taper?'taper':phase==='strength_accumulation'?'accumulation':'intensification',
        topReps,backoffReps,topRir,backoffRir:Math.min(10,topRir+1)};
}
export function validStrengthCurve(curve,phase){
    if(!curve)return false;
    const expected=compileStrengthCurve({...curve,phase});
    return !!expected&&Object.keys(expected).length===Object.keys(curve).length&&
        Object.keys(expected).every(k=>expected[k]===curve[k]);
}

// Absence is the original heavy curve, retained for compatibility.
export const curveExposure=c=>c?.exposure??'heavy';

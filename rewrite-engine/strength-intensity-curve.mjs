// Planned intensity is a rep/effort trajectory, not a forecast of future
// strength. No loads or extra sets are produced here. A final peak taper
// is intentionally easier than the heaviest preceding exposure.
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const ranges={
    strength_accumulation:{top:[5,3],backoff:[6,4],rir:[3,2]},
    intensification:{top:[4,2],backoff:[5,3],rir:[3,2]},
    peak:{top:[2,1],backoff:[3,2],rir:[2,2]}
};
const lerp=(a,b,i,n)=>n===1?b:Math.round((a*(n-1-i)+b*i)/(n-1));
export function compileStrengthCurve({phase,week,weeks,blockId,exposure='heavy',minimumReps=1}={}){
    if(!int(minimumReps,1,8)||(exposure==='heavy'&&minimumReps!==1)||!['heavy','moderate','light'].includes(exposure)||!Object.hasOwn(ranges,phase)||!int(weeks,2,104)||!int(week,1,weeks)||
        typeof blockId!=='string'||!blockId.length||blockId.length>160)return null;
    const taper=phase==='peak'&&week===weeks;
    const n=phase==='peak'?Math.max(1,weeks-1):weeks;
    const i=Math.min(week-1,n-1),r=ranges[phase];
    const offset=exposure==='heavy'?0:exposure==='moderate'?1:2;
    const topReps=Math.max(minimumReps,lerp(...r.top,i,n)+offset),
        backoffReps=Math.max(minimumReps,lerp(...r.backoff,i,n)+offset);
    const topRir=taper?4:Math.min(4,lerp(...r.rir,i,n)+offset);
    return {policyVersion:exposure==='heavy'?'strength-intensity-curve-v1':'strength-intensity-curve-v2',
        ...(exposure==='heavy'?{}:{exposure,minimumReps}),blockId,week,weeks,
        stage:taper?'taper':phase==='strength_accumulation'?'accumulation':'intensification',
        topReps,backoffReps,topRir,backoffRir:Math.min(5,topRir+1)};
}
export function validStrengthCurve(curve,phase){
    if(!curve)return false;
    const expected=compileStrengthCurve({...curve,phase});
    return !!expected&&Object.keys(expected).length===Object.keys(curve).length&&
        Object.keys(expected).every(k=>expected[k]===curve[k]);
}

// Absence is the original heavy curve, retained for compatibility.
export const curveExposure=c=>c?.exposure??'heavy';

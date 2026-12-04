import {loadHundredths,nextLoadAbove,loadAtOrBelow} from './load-inventory.mjs';

// A stock increment is not automatically a safe progression increment.
// Use explicit reserve, the weakest relevant set, and a bounded relative
// step. The capacity formula is a conservative heuristic, not a measured
// strength limit. Large inventory gaps require athlete review.
export function availableIncrease(loads,baseline,observed,minReps,targetRir){
    const next=nextLoadAbove(loads,baseline);
    if(next===null)return {load:null,reason:'EQUIPMENT_MAXIMUM_REACHED'};
    if(baseline<=0||next*100>baseline*110)
        return {load:null,reason:'AVAILABLE_INCREMENT_TOO_LARGE'};
    if(!observed.length||observed.some(r=>!Number.isInteger(r.rir)||r.rir<0||
        !Number.isInteger(r.reps)||r.reps<1||r.reps+r.rir>30||
        loadHundredths(r.load)!==baseline))
        return {load:null,reason:'INCREMENT_CAPACITY_UNVERIFIED'};
    const capacity=Math.min(...observed.map(r=>baseline*(30+r.reps+r.rir)));
    if(next*(30+minReps+targetRir)>capacity)
        return {load:null,reason:'INCREMENT_EXCEEDS_OBSERVED_CAPACITY'};
    return {load:next,reason:'AVAILABLE_INCREMENT_EARNED'};
}
export function availableDecrease(loads,baseline){
    const lower=loadAtOrBelow(loads,baseline-1);
    if(lower===null||lower<=0)return {load:null,reason:'HARD_MISS_AT_MINIMUM_LOAD'};
    if(lower*100<baseline*80)return {load:null,reason:'AVAILABLE_DECREASE_TOO_LARGE'};
    return {load:lower,reason:'AVAILABLE_DECREASE_SUPPORTED'};
}
export const nonComparable=r=>r?.pain===true||r?.interrupted===true||
    r?.nonComparable===true||r?.techniqueBreakdown===true;

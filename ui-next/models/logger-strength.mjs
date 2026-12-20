import {reviewWorkoutBestSets} from '../../rewrite-engine/performance-records.mjs';
// Match canonical record precision; a single is the actual load.
// Zero/extrapolated high-rep loads are not strength estimates.
export function loggerDraftEstimate(weight,reps){
    if(weight===''||weight===null||weight===undefined)return null;
    const w=Number(weight),r=Number(reps),c=Math.round(w*100);
    if(!Number.isFinite(w)||w<=0||w>100000||Math.abs(w*100-c)>1e-6||
        !Number.isSafeInteger(r)||r<1||r>10)return null;
    return (r===1?c:Math.round(c*(30+r)/30))/100;
}
export function loggerActualEstimate(row){
    return reviewWorkoutBestSets([row])[row?.id]?.value/100||null;
}
export function loggerDraftRir(best,weight,reps){
    const estimate=loggerDraftEstimate(weight,reps);
    if(estimate===null||!Number.isFinite(best)||best<=0)return null;
    if(estimate>best)return {possiblePR:true,estimate,rir:null};
    const w=Number(weight),r=Number(reps);
    const capacity=Math.max(1,Math.round(30*(best/w-1)));
    // Extrapolation beyond the estimator's supported rep range is not a
    // precise RIR observation; never imply that it was actually reported.
    if(capacity>10)return null;
    return {possiblePR:false,estimate,rir:Math.max(0,capacity-r)};
}

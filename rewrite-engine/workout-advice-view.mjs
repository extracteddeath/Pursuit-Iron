// Next-set coaching and longer rest during a workout, as both loggers show it:
// the engine's advice (reviewWorkoutAdvice) in plain values, with the reason.
// Applying it changes today only; the program is not changed.
export const ADVICE_WHY=Object.freeze({suggest_load_reduction:'The last two matching sets missed the rep range at the planned effort.',
    suggest_rep_cap:'Your previous matching set supports fewer reps at the planned effort.',
    LIGHTER_WEIGHTS_OFF:'Your last two sets missed the rep range. Lighter weights below double progression are off for this program.',
    suggest_load_increase:'Your last set beat its reps with more in reserve than planned.',
    suggest_rep_increase:'Your last set beat its reps with more in reserve than planned, and no heavier weight fits.',
    REPEATED_SAME_LOAD_HARD_MISSES:'The last two matching sets were harder than planned.'});
const why=(r,x)=>ADVICE_WHY[r?.reason]??ADVICE_WHY[x?.action]??'Based on your recorded sets · today only';
export function workoutAdviceView(r){
    if(r?.status!=='workout_advice_ready')return {status:'no_advice',reason:r?.reason??'ADVICE_UNAVAILABLE'};
    const live=r.live?.advice,rest=r.rest?.advice;
    if(!live&&!rest)return {status:'no_advice',reason:r.live?.reason??r.rest?.reason??null};
    return {status:'advice_ready',slotId:r.slotId,
        live:live?{id:live.id,rowId:live.rowId,from:{...live.from},to:{...live.to},unit:live.unit,why:why(r.live,live)}:null,
        rest:rest?{id:rest.id,rowId:rest.rowId,plannedSeconds:rest.plannedRestSeconds,proposedSeconds:rest.proposedRestSeconds,why:why(r.rest,rest)}:null};
}

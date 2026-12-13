// Synchronous projection over the current replay-verified screen. Never writes the draft.
export function reviewDraftSetEffort(evidence,request){
    const unavailable=reason=>({status:'unavailable',reason});
    if(!evidence)return unavailable('COMPARABLE_HISTORY_REQUIRED');
    if(['workspaceRevision','workoutId','workoutRevision','rowId'].some(k=>request?.[k]!==evidence[k]))
        return unavailable('DRAFT_VIEW_STALE');
    if(request.load!==evidence.load||request.reps!==evidence.reps)return unavailable('MATCHING_DRAFT_REQUIRED');
    return {status:'estimated',...evidence,differenceFromPlan:[evidence.low-evidence.plannedRir,evidence.high-evidence.plannedRir]};
}

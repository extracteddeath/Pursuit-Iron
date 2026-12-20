// Only explicitly reported numeric effort (including a confirmation of
// the planned value) or the existing conservative legacy differing-value
// heuristic qualifies. A known prefill is never reported evidence.
export function reportedEffortEvidence(row){
    const v=row?.actual?.rir;
    if(!Number.isInteger(v)||v<0||v>10)return null;
    const source=row.actual.rirSource;
    if(source==='reported')return 'reported';
    if(source!==undefined)return null;
    return Number.isInteger(row.issuedTarget?.rir)&&Number.isInteger(row.target?.rir)&&v!==row.issuedTarget.rir&&v!==row.target.rir?'legacy_different':'unavailable';
}

// Synchronous projection over the current replay-verified screen. Never writes the draft.
export function reviewDraftSetEffort(evidence,request){
    const unavailable=reason=>({status:'unavailable',reason});
    if(!evidence)return unavailable('COMPARABLE_HISTORY_REQUIRED');
    if(['workspaceRevision','workoutId','workoutRevision','rowId'].some(k=>request?.[k]!==evidence[k]))
        return unavailable('DRAFT_VIEW_STALE');
    if(request.load!==evidence.load||request.reps!==evidence.reps)return unavailable('MATCHING_DRAFT_REQUIRED');
    return {status:'estimated',...evidence,differenceFromPlan:[evidence.low-evidence.plannedRir,evidence.high-evidence.plannedRir]};
}

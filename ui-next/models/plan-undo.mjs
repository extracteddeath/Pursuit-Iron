// Undo the latest plan-settings change. In the same session the engine knows the
// commit; after a reopen it needs the exact durable receipt: readPlanUndo names it,
// then undoPlanSettings({operationId}) — the athlete's tap is the consent.
export const UNDO_LABEL={rename_program:'Program renamed',configure_workout_reviews:'Workload check changed',configure_coach_proposal_size:'Change size set',
    configure_coach_minor_auto:'Automatic reductions changed',configure_continuous:'Coaching settings changed',optimize:'Program optimized',refresh:'Program refreshed',
    restart:'Program restarted',duplicate:'Program duplicated',configure_calendar:'Schedule changed',reschedule_calendar:'Schedule changed',
    edit_program_prescription:'Sets or reps edited',edit_program_rest:'Rest edited',reorder_exercises:'Exercise order changed',configure_training_max:'Training max set',
    advance_continuous:'Next block approved',remove_planned_deload:'Recovery week removed'};
export async function undoLatestPlanChange(session,workspaceRevision,operationId){
    let r=await session.undoPlanSettings({workspaceRevision,accepted:true,...(operationId?{operationId}:{})});
    if(!operationId&&r?.reason==='EXACT_PLAN_SETTINGS_UNDO_REQUIRED'){
        const u=await session.readPlanUndo({workspaceRevision});
        if(u?.status==='plan_undo_available')r=await session.undoPlanSettings({workspaceRevision,accepted:true,operationId:u.operationId});
    }
    return r;
}

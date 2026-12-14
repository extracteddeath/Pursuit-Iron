import {validateWorkspace,fingerprint} from './plan-operations.mjs';
import {reviewFinishedReceiptRepair,reviewScheduledPerformance,readFreestyleRoutines} from './scheduled-workout.mjs';
import {validGymWorkspace} from './gym-registry.mjs';
import {reviewProgramIntegrity} from './program-integrity.mjs';

// Deliberately narrow proof of eligibility, not a removal authorization.
// Unknown metadata, program dependencies and specialized runtime scopes
// are NOT treated as absent merely because no direct ID matches.
const refuse=(reason,detail=null)=>({status:'finished_workout_removal_preflight_unresolved',reason,detail,mayRemove:false,mayAutoApply:false});
const recordFamilies=['coachingReceipts','extensionReceipts','warmupReceipts'];
const allowed=new Set(['revision','plans','activeWorkout','finishedWorkouts',...recordFamilies,
    'gymRegistry','gymRegistryJournal','history','trainingNotes','exerciseFeedbackEvents','profileEvents','injuryEvents',
    'freestyleRoutineEvents','operationJournal','csvHistoryImports']);
const emptyOnly=['history','trainingNotes','exerciseFeedbackEvents','profileEvents','injuryEvents','freestyleRoutineEvents','operationJournal','csvHistoryImports'];
const ordinary=w=>w.issuance?.freestyle?.kind==='authored_unscheduled'&&
    Object.keys(w.issuance.freestyle).every(k=>['schemaVersion','kind','inventory'].includes(k))&&
    !w.executionGroups?.length&&!w.liveAddedExercises?.length&&
    w.rows.length>0&&w.rows.every(r=>r.kind==='working'&&r.status==='performed'&&!!r.actual)&&
    w.events.every(e=>['complete','finish'].includes(e.type))&&
    w.issuance.exercises.every(e=>!e.customCatalog&&!e.technique&&!e.strengthScheme&&!e.percentageProtocol&&!e.deferredPercentage);
export async function reviewFinishedWorkoutRemovalPreflight(workspace,catalog,{workspaceRevision,workoutId,workoutRevision,asOf}={}){
    try{
        if(workspace?.revision!==workspaceRevision)return refuse('REMOVAL_VIEW_STALE');
        if(!validateWorkspace(workspace)||!Array.isArray(workspace.finishedWorkouts)||!Number.isSafeInteger(asOf)||asOf<1||
            typeof workoutId!=='string'||!workoutId||!Number.isSafeInteger(workoutRevision))
            return refuse('REMOVAL_INPUT_INVALID');
        if(workspace.activeWorkout)return refuse('ACTIVE_WORKOUT_LOCK');
        const matches=workspace.finishedWorkouts.filter(w=>w?.workoutId===workoutId);
        if(matches.length!==1||matches[0].revision!==workoutRevision)return refuse('EXACT_REMOVAL_WORKOUT_REQUIRED');
        const source=matches[0];
        if(!source.issuance?.freestyle||workspace.plans.length)
            return refuse('REMOVAL_PROGRAM_DEPENDENCY_REVIEW_REQUIRED');
        if(workspace.finishedWorkouts.some(w=>w.workoutId!==workoutId&&w.finishedAt>=source.finishedAt))
            return refuse('REMOVAL_LATER_WORKOUT_DEPENDENCY');
        if(Object.keys(workspace).some(k=>!allowed.has(k))||emptyOnly.some(k=>workspace[k]!==undefined&&
            (!Array.isArray(workspace[k])||workspace[k].length)))
            return refuse('REMOVAL_OTHER_EVIDENCE_REVIEW_REQUIRED');
        if(!validGymWorkspace(workspace)||readFreestyleRoutines(workspace).status!=='freestyle_routines_ready')
            return refuse('REMOVAL_REGISTRY_REVIEW_REQUIRED');
        const ids=new Set(workspace.finishedWorkouts.map(w=>w.workoutId));
        if(ids.size!==workspace.finishedWorkouts.length||recordFamilies.some(k=>!Array.isArray(workspace[k]??[])||
            (workspace[k]??[]).some(r=>!ids.has(r?.workoutId))))
            return refuse('REMOVAL_RECEIPT_COVERAGE_REQUIRED');
        for(const w of workspace.finishedWorkouts){
            if(reviewFinishedReceiptRepair(workspace,w.workoutId).status!=='receipt_repair_not_needed')
                return refuse('REMOVAL_REPLAY_AND_RECEIPTS_REQUIRED',{workoutId:w.workoutId});
            if(!ordinary(w))return refuse('REMOVAL_SPECIALIZED_WORKOUT_REVIEW_REQUIRED',{workoutId:w.workoutId});
        }
        const before=reviewScheduledPerformance(workspace);
        const hypothetical=structuredClone(workspace);
        hypothetical.finishedWorkouts=hypothetical.finishedWorkouts.filter(w=>w.workoutId!==workoutId);
        const counts={};
        for(const k of recordFamilies){
            const old=hypothetical[k]??[];
            if(Object.hasOwn(hypothetical,k))hypothetical[k]=old.filter(r=>r.workoutId!==workoutId);
            counts[k]=old.length-(hypothetical[k]??[]).length;
        }
        for(const w of hypothetical.finishedWorkouts){
            if(reviewFinishedReceiptRepair(hypothetical,w.workoutId).status!=='receipt_repair_not_needed')
                return refuse('REMOVAL_REMAINING_EVIDENCE_UNRESOLVED');
        }
        const after=reviewScheduledPerformance(hypothetical);
        const integrity=await reviewProgramIntegrity(hypothetical,catalog,{workspaceRevision,asOf});
        if(before.status!=='performance_review'||after.status!=='performance_review'||
            before.historyCoverage?.scope!=='available_replay_history'||after.historyCoverage?.scope!=='available_replay_history'||
            integrity.status!=='program_integrity_ready'||integrity.summary?.needsReview!==0||integrity.summary?.unavailable!==0)
            return refuse('REMOVAL_RECORD_COMPARISON_UNRESOLVED');
        const comparison={before:{workouts:workspace.finishedWorkouts.length,recordScopes:Object.keys(before.records).length,recordEvents:before.events.length},
            after:{workouts:hypothetical.finishedWorkouts.length,recordScopes:Object.keys(after.records).length,recordEvents:after.events.length}};
        const proof={policyVersion:'standalone-removal-preflight-v1',workspaceRevision,workoutId,workoutRevision,
            snapshotFingerprint:await fingerprint(source),workspaceFingerprint:await fingerprint(workspace),
            receiptsRemoved:counts,comparison};
        return {status:'finished_workout_removal_preflight_ready',proof,preflightFingerprint:await fingerprint(proof),
            scope:'latest_ordinary_standalone_no_program_or_other_evidence',mayRemove:false,mayAutoApply:false,
            priorIssuancePreserved:true,notifyNewPR:false};
    }catch{return refuse('REMOVAL_PREFLIGHT_UNRESOLVED');}
}

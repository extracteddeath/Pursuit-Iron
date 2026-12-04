import {restoreWorkout} from './session-runtime.mjs';

// Athlete-reported observations are separate from actual set data, timers,
// progression receipts and records. Missing answers stay missing.
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const scope=e=>JSON.stringify([e.workoutId,e.slotId]);
const fields={stimulus:['low','moderate','high'],fatigue:['low','moderate','high'],
    discomfort:['none','mild','limiting'],preference:['avoid','neutral','prefer']};
const validFeedback=f=>f===null||!!(f&&typeof f==='object'&&!Array.isArray(f)&&
    Object.keys(f).length>0&&Object.entries(f).every(([k,v])=>Object.hasOwn(fields,k)&&fields[k].includes(v)));
const fail=reason=>({status:'exercise_feedback_unresolved',reason});
export function exerciseFeedbackIndex(events=[]){
    if(!Array.isArray(events)||events.length>100000)return fail('INVALID_FEEDBACK_HISTORY');
    const latest=new Map(),ids=new Set();
    for(const e of events){
        const prior=latest.get(scope(e??{}));
        if(!key(e?.id)||ids.has(e.id)||!key(e.workoutId)||!key(e.slotId)||
            !int(e.at,1,Number.MAX_SAFE_INTEGER)||!validFeedback(e.feedback)||
            e.previousEventId!==(prior?.id??null)||prior&&e.at<prior.at)
            return fail('INVALID_FEEDBACK_LINEAGE');
        ids.add(e.id);latest.set(scope(e),e);
    }
    return {status:'feedback_index_ready',latest};
}
export function applyExerciseFeedback(workspace,request){
    if(!workspace||!Array.isArray(workspace.finishedWorkouts)||!request||
        !int(workspace.revision,0,Number.MAX_SAFE_INTEGER-1))return fail('INVALID_FEEDBACK_REQUEST');
    const events=workspace.exerciseFeedbackEvents??[],index=exerciseFeedbackIndex(events),e=request.event;
    if(index.status!=='feedback_index_ready')return index;
    if(!e||!key(e.id)||!key(e.workoutId)||!key(e.slotId)||!validFeedback(e.feedback)||
        !int(e.at,1,Number.MAX_SAFE_INTEGER))return fail('INVALID_FEEDBACK_EVENT');
    const retry=events.find(x=>x.id===e.id);
    if(retry)return JSON.stringify(retry)===JSON.stringify(e)?
        {status:'training_ready',reason:'ALREADY_APPLIED',workspace}:fail('FEEDBACK_EVENT_CONFLICT');
    if(request.expectedWorkspaceRevision!==workspace.revision)return fail('STALE_WORKSPACE');
    if(events.length>=100000)return fail('FEEDBACK_HISTORY_LIMIT');
    const previous=index.latest.get(scope(e));
    if(e.previousEventId!==(previous?.id??null)||previous&&e.at<previous.at)
        return fail('STALE_FEEDBACK_EVENT');
    const snapshots=workspace.finishedWorkouts.filter(w=>w.workoutId===e.workoutId);
    if(snapshots.length!==1)return fail('FINISHED_WORKOUT_REQUIRED');
    const replay=restoreWorkout(snapshots[0]);
    if(replay.status!=='session_ready'||replay.state.status!=='finished'||e.at<replay.state.finishedAt||
        !replay.state.rows.some(r=>r.kind==='working'&&r.status==='performed'&&r.identity.slotId===e.slotId))
        return fail('PERFORMED_EXERCISE_REQUIRED');
    if(e.feedback===null&&!previous?.feedback)return fail('NO_FEEDBACK_TO_CLEAR');
    if(JSON.stringify(e.feedback)===JSON.stringify(previous?.feedback))return fail('FEEDBACK_UNCHANGED');
    return {status:'training_ready',reason:'EXERCISE_FEEDBACK_RECORDED',
        workspace:{...structuredClone(workspace),revision:workspace.revision+1,
            exerciseFeedbackEvents:[...structuredClone(events),structuredClone(e)]}};
}
export function summarizeExerciseFeedback(index,receipts,asOf){
    const reports=receipts.map(r=>({receipt:r,event:index.latest.get(scope({workoutId:r.workoutId,slotId:r.identity.slotId}))}))
        .filter(x=>x.event?.feedback&&x.event.at<=asOf&&x.event.at>=x.receipt.completedAt)
        .map(x=>x.event.feedback);
    const count=(k,v)=>reports.filter(r=>r[k]===v).length;
    return {reportedExposures:reports.length,
        stimulus:{low:count('stimulus','low'),moderate:count('stimulus','moderate'),high:count('stimulus','high')},
        fatigue:{low:count('fatigue','low'),moderate:count('fatigue','moderate'),high:count('fatigue','high')},
        discomfort:{none:count('discomfort','none'),mild:count('discomfort','mild'),limiting:count('discomfort','limiting')},
        preference:{avoid:count('preference','avoid'),neutral:count('preference','neutral'),prefer:count('preference','prefer')},
        source:'athlete_reported',measuredHypertrophy:false};
}

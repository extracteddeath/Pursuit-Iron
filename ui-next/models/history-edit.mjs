// Pending set corrections handed from Session to HistoryEdit (in memory only;
// nothing is saved until HistoryEdit's reviewed confirmation).
export const pendingCorrections={generation:0,workoutId:null,workoutRevision:null,workspaceRevision:null,edits:{}};
export function setPendingCorrections(workoutId,edits,{workoutRevision,workspaceRevision}={}){
    if(typeof workoutId!=='string'||!workoutId||!Number.isSafeInteger(workoutRevision)||workoutRevision<0||
        !Number.isSafeInteger(workspaceRevision)||workspaceRevision<0||!edits||typeof edits!=='object'||Array.isArray(edits)){
        clearPendingCorrections();return false;
    }
    Object.assign(pendingCorrections,{generation:pendingCorrections.generation+1,workoutId,workoutRevision,workspaceRevision,edits:structuredClone(edits)});
    return true;
}
export function clearPendingCorrections(expectedGeneration){
    if(expectedGeneration!==undefined&&expectedGeneration!==pendingCorrections.generation)return false;
    Object.assign(pendingCorrections,{generation:pendingCorrections.generation+1,workoutId:null,workoutRevision:null,workspaceRevision:null,edits:{}});
    return true;
}
export function matchesPendingCorrections(workout,workspaceRevision){
    return !!workout&&typeof workout.workoutId==='string'&&pendingCorrections.workoutId===workout.workoutId&&
        pendingCorrections.workoutRevision===workout.revision&&pendingCorrections.workspaceRevision===workspaceRevision;
}

// Empty, malformed or partially entered fields are not zero. Only a
// deliberate numeric zero may become a corrected load. Domain rules and
// stock validation remain with the reviewed engine command.
export function historyCorrectionDraft(actual,edit){
    if(!actual||!edit||typeof edit!=='object')return {reason:'INVALID_HISTORY_CORRECTION_DRAFT'};
    const load=edit.w===undefined?actual.load:typeof edit.w==='string'&&/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(edit.w)?Number(edit.w):NaN;
    const reps=edit.r===undefined?actual.reps:typeof edit.r==='string'&&/^\d+$/.test(edit.r)?Number(edit.r):NaN;
    if(!Number.isFinite(load)||load<0||!Number.isSafeInteger(reps)||reps<1)
        return {reason:'ENTER_VALID_WEIGHT_AND_REPS'};
    return {actual:{...actual,load,reps}};
}

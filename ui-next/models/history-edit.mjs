// Pending set corrections handed from Session to HistoryEdit (in memory only;
// nothing is saved until HistoryEdit's reviewed confirmation).
export const pendingCorrections={workoutId:null,edits:{}};
export function setPendingCorrections(workoutId,edits){pendingCorrections.workoutId=workoutId;pendingCorrections.edits={...edits};}
export function clearPendingCorrections(){pendingCorrections.workoutId=null;pendingCorrections.edits={};}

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

// Pending set corrections handed from Session to HistoryEdit (in memory only;
// nothing is saved until HistoryEdit's reviewed confirmation).
export const pendingCorrections={workoutId:null,edits:{}};
export function setPendingCorrections(workoutId,edits){pendingCorrections.workoutId=workoutId;pendingCorrections.edits={...edits};}
export function clearPendingCorrections(){pendingCorrections.workoutId=null;pendingCorrections.edits={};}

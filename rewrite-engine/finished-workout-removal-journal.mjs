// Removal identity reservations are independent of training evidence.
import {fingerprint} from './plan-operations.mjs';
const key=v=>typeof v==='string'&&v.length>0&&v.length<=160;
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const events=w=>w.finishedWorkoutRemovalJournal??[];
export function reservedRemovedWorkoutIds(w){
    const ids=new Set();
    for(const r of events(w)){
        if(r.kind==='remove')ids.add(r.workoutId);
        else if(r.kind==='undo')ids.delete(r.workoutId);
    }
    return ids;
}
export async function verifyFinishedWorkoutRemovalJournal(w){
    try{
        const rows=events(w),active=new Map(),ids=new Set();
        if(!Array.isArray(rows)||rows.length>1000)return false;
        let revision=0;
        for(const r of rows){
            if(!r||!key(r.operationId)||ids.has(r.operationId)||!key(r.workoutId)||
                !Number.isSafeInteger(r.workspaceRevision)||r.workspaceRevision<=revision||r.workspaceRevision>w.revision||
                !hash(r.integrityFingerprint)||!hash(r.approvalFingerprint))return false;
            const {integrityFingerprint,...body}=r;
            if(await fingerprint(body)!==integrityFingerprint)return false;
            if(r.kind==='remove'){
                if(active.has(r.workoutId)||!hash(r.snapshotFingerprint)||!hash(r.retainedFingerprint))return false;
                active.set(r.workoutId,r);
            }else if(r.kind==='undo'){
                const source=active.get(r.workoutId);
                if(!source||source.operationId!==r.removalId)return false;
                active.delete(r.workoutId);
            }else return false;
            ids.add(r.operationId);revision=r.workspaceRevision;
        }
        for(const id of active.keys()){
            if(w.activeWorkout?.workoutId===id||['finishedWorkouts','coachingReceipts','extensionReceipts','warmupReceipts'].some(k=>(w[k]??[]).some(r=>r.workoutId===id))||
                (w.csvHistoryImports??[]).some(b=>b.rows?.some(r=>r.workout===id)))return false;
        }
        const undo=w.finishedWorkoutRemovalUndo;
        if(undo!==undefined){
            const source=active.get(undo.workoutId);
            if(!source||source.operationId!==undo.removalId||rows.at(-1)?.operationId!==source.operationId||
                undo.afterRevision!==source.workspaceRevision||!hash(undo.afterFingerprint)||
                await fingerprint(undo.retained)!==source.retainedFingerprint||
                await fingerprint(undo.retained?.snapshot?.value)!==source.snapshotFingerprint)return false;
        }
        return true;
    }catch{return false;}
}

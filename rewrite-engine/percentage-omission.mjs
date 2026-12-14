import {planWeekHistory} from './continuous-history.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {discoveryPolicy} from './same-workout-percentage.mjs';

// The sole exception to first-week discovery is a replay-proven, explicitly
// omitted initial slot. Require exact completed calendar linkage and all
// published receipts, not a saved omission flag or a missing history row.
export function verifiedPercentageLateEntry(workspace,plan,protocol,identity,inventory,asOf){
    if(!['rippler','jt'].includes(protocol?.scheme)||protocol.week<2||!plan)return null;
    const first=planWeekHistory(plan).find(w=>w.blockId===protocol.blockId&&w.weekInBlock===1);
    const days=first?.sessions.filter(d=>d.exercises.some(e=>e.slotId===identity.slotId&&e.exerciseId===identity.exerciseId))??[];
    if(first?.status!=='completed'||days.length!==1)return null;
    const prior=days[0].exercises.find(e=>e.slotId===identity.slotId)?.prescription?.percentageProtocol;
    if(!prior||prior.scheme!==protocol.scheme||prior.tier!==protocol.tier||prior.weeks!==protocol.weeks||prior.week!==1)return null;
    const entries=plan.calendar?.entries.filter(e=>e.weekId===first.id&&e.dayId===days[0].dayId)??[];
    if(entries.length!==1||entries[0].status!=='completed')return null;
    const snapshots=(workspace.finishedWorkouts??[]).filter(w=>w.workoutId===entries[0].workoutId);
    if(snapshots.length!==1)return null;
    const snap=snapshots[0],replay=restoreWorkout(snap);
    if(replay.status!=='session_ready'||replay.state.status!=='finished'||JSON.stringify(replay.state)!==JSON.stringify(snap)||
        snap.finishedAt>asOf||snap.issuance.planId!==plan.id||snap.issuance.weekId!==first.id||snap.issuance.dayId!==days[0].dayId||
        snap.partialPercentageCompletion?.slotId!==identity.slotId)return null;
    const issued=snap.issuance.exercises.find(e=>e.identity.slotId===identity.slotId);
    if(!issued||JSON.stringify(issued.identity)!==JSON.stringify(identity)||JSON.stringify(issued.percentageProtocol)!==JSON.stringify(prior)||
        JSON.stringify(issued.percentageInventory)!==JSON.stringify(inventory))return null;
    const receipts=workoutReceipts(replay.state);
    const expectedSlots=new Set(replay.state.rows.filter(r=>r.kind==='working'&&r.identity.slotId!==identity.slotId).map(r=>r.identity.slotId));
    if(receipts.status!=='receipts_ready'||!expectedSlots.size||receipts.receipts.length!==expectedSlots.size||
        new Set(receipts.receipts.map(r=>r.identity.slotId)).size!==expectedSlots.size||
        receipts.receipts.some(r=>!expectedSlots.has(r.identity.slotId))||
        !['receipts','extensionReceipts','warmupReceipts'].every(k=>JSON.stringify(receipts[k])===
            JSON.stringify((workspace[k==='receipts'?'coachingReceipts':k]??[]).filter(r=>r.workoutId===snap.workoutId))))return null;
    return {policyVersion:'percentage-late-entry-v1',fromWeek:2,omittedWorkoutId:snap.workoutId,
        omissionEventId:snap.partialPercentageCompletion.eventId};
}
// A registry record created by an in-workout event is not standalone
// authority. Later issuance must reconcile the precise original event,
// unchanged source actual, and all published receipts from that workout.
export function verifySameWorkoutPercentageBasis(workspace,basis,asOf){
    if(basis?.discovery?.policyVersion!==discoveryPolicy)return true;
    const d=basis.discovery,snapshots=(workspace.finishedWorkouts??[]).filter(w=>w.workoutId===d.workoutId);
    if(snapshots.length!==1)return false;
    const snapshot=snapshots[0],replay=restoreWorkout(snapshot);
    if(replay.status!=='session_ready'||replay.state.status!=='finished'||snapshot.finishedAt>asOf||
        JSON.stringify(replay.state)!==JSON.stringify(snapshot))return false;
    if(replay.state.abandonedPercentageDiscovery)return false;
    const state=replay.state,decision=state.percentageDiscoveries?.find(x=>x.slotId===basis.identity.slotId),
        source=state.rows.find(r=>r.id===d.rowId);
    if(!decision||JSON.stringify(decision.basis)!==JSON.stringify(basis)||source?.kind!=='warmup'||
        source.status!=='performed'||JSON.stringify(source.actual)!==JSON.stringify(d.actual)||
        source.completedAt!==d.completedAt)return false;
    if(d.lateEntry!==undefined){
        const issued=state.issuance.exercises.find(e=>e.identity.slotId===basis.identity.slotId);
        const plan=workspace.plans.find(p=>p.id===basis.planId);
        if(!issued||JSON.stringify(issued.deferredPercentage?.lateEntry)!==JSON.stringify(d.lateEntry)||
            JSON.stringify(verifiedPercentageLateEntry(workspace,plan,issued.percentageProtocol,basis.identity,issued.percentageInventory,asOf))!==JSON.stringify(d.lateEntry))return false;
    }
    const receipts=workoutReceipts(state);
    return receipts.status==='receipts_ready'&&
        ['receipts','extensionReceipts','warmupReceipts'].every(k=>JSON.stringify(receipts[k])===
            JSON.stringify((workspace[k==='receipts'?'coachingReceipts':k]??[]).filter(r=>r.workoutId===d.workoutId)));
}

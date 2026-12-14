import {validateWorkspace,restoreSavedConstruction,fingerprint} from './plan-operations.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {verifySameWorkoutPercentageBasis} from './percentage-omission.mjs';

// Read-only diagnostics, not a repair or a promise of complete parity.
// Use the existing authorities; distinguish unavailable old provenance
// from an actual mismatch. No live data is emitted beyond plan/workout IDs
// and reason codes, and no mutations or recommendations are produced.
const safe=fn=>{try{return fn()===true;}catch{return false;}};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const check=(kind,status,reason,extra={})=>({kind,status,reason,...extra});
export async function reviewProgramIntegrity(workspace,catalog,{workspaceRevision,asOf}={}){
    if(workspace?.revision!==workspaceRevision||!Array.isArray(workspace?.plans)||workspace.plans.length>1000||
        !Number.isSafeInteger(asOf)||asOf<1||!Array.isArray(catalog))
        return {status:'program_integrity_unresolved',reason:'PROGRAM_INTEGRITY_VIEW_STALE_OR_INVALID'};
    const global=check('workspace',safe(()=>validateWorkspace(workspace))?'pass':'review_required',
        safe(()=>validateWorkspace(workspace))?'WORKSPACE_STRUCTURE_VALID':'WORKSPACE_STRUCTURE_REVIEW_REQUIRED');
    const finished=Array.isArray(workspace.finishedWorkouts)?workspace.finishedWorkouts:[];
    const active=workspace.activeWorkout;
    const byId=new Map();
    for(const snapshot of finished){const rows=byId.get(snapshot?.workoutId)??[];rows.push(snapshot);byId.set(snapshot?.workoutId,rows);}
    const records=['coachingReceipts','extensionReceipts','warmupReceipts'];
    const receiptsByWorkout=new Map();
    for(const key of records){
        const receipts=workspace[key]??[];
        if(!Array.isArray(receipts))return {status:'program_integrity_unresolved',reason:'PROGRAM_INTEGRITY_RECEIPT_COLLECTION_INVALID'};
        for(const receipt of receipts){
            const rows=receiptsByWorkout.get(receipt?.workoutId)??{coachingReceipts:[],extensionReceipts:[],warmupReceipts:[]};
            rows[key].push(receipt);receiptsByWorkout.set(receipt?.workoutId,rows);
        }
    }
    const allChecks=[];
    for(const plan of workspace.plans){
        const checks=[];
        const structural=safe(()=>validateWorkspace({...workspace,plans:[plan]}));
        checks.push(check('plan_structure',structural?'pass':'review_required',structural?'PLAN_STRUCTURE_VALID':'PLAN_STRUCTURE_REVIEW_REQUIRED'));
        if(!structural){allChecks.push({planId:plan?.id??null,checks});continue;}
        const recipe=plan.constructionRecipe;
        if(!recipe)checks.push(check('construction_recipe','not_available','SAVED_CONSTRUCTION_NOT_RECORDED'));
        else{
            const saved=await restoreSavedConstruction(plan,catalog);
            checks.push(check('construction_recipe',saved.status==='saved_construction_ready'?'pass':'review_required',
                saved.status==='saved_construction_ready'?'SAVED_CONSTRUCTION_VERIFIED':saved.reason));
        }
        const entries=plan.calendar?.entries;
        if(!Array.isArray(entries))checks.push(check('calendar','not_available','CALENDAR_NOT_RECORDED'));
        else{
            const bad=[];
            for(const entry of entries.filter(e=>e.status==='completed'||e.status==='issued')){
                const isActive=entry.status==='issued';
                const snapshots=isActive?(active?.workoutId===entry.workoutId?[active]:[]):(byId.get(entry.workoutId)??[]);
                if(snapshots.length!==1||snapshots[0]?.issuance?.planId!==plan.id||
                    snapshots[0]?.issuance?.weekId!==entry.weekId||snapshots[0]?.issuance?.dayId!==entry.dayId)
                    bad.push(entry.id);
            }
            checks.push(check('calendar',bad.length?'review_required':'pass',bad.length?'CALENDAR_WORKOUT_LINK_REVIEW_REQUIRED':'CALENDAR_WORKOUT_LINKS_VERIFIED',
                {checkedOccurrences:entries.filter(e=>e.status==='completed'||e.status==='issued').length,affectedOccurrenceIds:bad}));
        }
        const snapshots=finished.filter(s=>s?.issuance?.planId===plan.id);
        const replayIssues=[];
        for(const snapshot of snapshots){
            const replay=restoreWorkout(snapshot);
            if(byId.get(snapshot.workoutId)?.length!==1||replay.status!=='session_ready'||replay.state.status!=='finished'||
                !same(replay.state,snapshot)){
                replayIssues.push({workoutId:snapshot.workoutId,reason:'WORKOUT_REPLAY_REVIEW_REQUIRED'});continue;
            }
            const derived=workoutReceipts(replay.state),stored=receiptsByWorkout.get(snapshot.workoutId)??{};
            if(derived.status!=='receipts_ready'||!records.every((key,i)=>same(derived[['receipts','extensionReceipts','warmupReceipts'][i]],stored[key]??[])))
                replayIssues.push({workoutId:snapshot.workoutId,reason:'WORKOUT_RECEIPT_REVIEW_REQUIRED'});
        }
        checks.push(check('finished_workouts',replayIssues.length?'review_required':'pass',
            replayIssues.length?'FINISHED_WORKOUT_REVIEW_REQUIRED':'FINISHED_WORKOUTS_REPLAYED',
            {checkedWorkouts:snapshots.length,issues:replayIssues}));
        if(active?.issuance?.planId===plan.id){
            const replay=restoreWorkout(active),ok=replay.status==='session_ready'&&replay.state.status==='active'&&same(replay.state,active);
            checks.push(check('active_workout',ok?'pass':'review_required',ok?'ACTIVE_WORKOUT_REPLAYED':'ACTIVE_WORKOUT_REPLAY_REVIEW_REQUIRED'));
        }
        const missing=(workspace.coachingReceipts??[]).filter(r=>r?.planId===plan.id&&!byId.has(r.workoutId)).length;
        if(missing)checks.push(check('unlinked_history','not_available','RECEIPTS_WITHOUT_NATIVE_REPLAY',{count:missing}));
        const discovered=(plan.trainingMaxBases??[]).filter(b=>b.discovery?.policyVersion==='same-workout-percentage-v1');
        const invalid=discovered.filter(b=>{
            // An active approval is not yet a finished-workout basis.
            if(active?.workoutId===b.discovery.workoutId&&active?.issuance?.planId===plan.id)
                return !same(active.percentageDiscoveries?.find(d=>d.slotId===b.identity.slotId)?.basis,b);
            return !safe(()=>verifySameWorkoutPercentageBasis(workspace,b,asOf));
        });
        checks.push(check('discovered_bases',invalid.length?'review_required':'pass',
            invalid.length?'PERCENTAGE_BASIS_REPLAY_REVIEW_REQUIRED':'DISCOVERED_BASES_RECONCILED',
            {checkedBases:discovered.length,affectedSlotIds:invalid.map(b=>b.identity.slotId)}));
        allChecks.push({planId:plan.id,checks});
    }
    const checks=[global,...allChecks.flatMap(p=>p.checks)];
    return {status:'program_integrity_ready',policyVersion:'program-integrity-read-only-v1',workspaceRevision,
        summary:{plans:allChecks.length,passed:checks.filter(c=>c.status==='pass').length,
            needsReview:checks.filter(c=>c.status==='review_required').length,unavailable:checks.filter(c=>c.status==='not_available').length},
        workspace:global,plans:allChecks,mayAutoRepair:false};
}

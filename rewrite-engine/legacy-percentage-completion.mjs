import {reviewLegacyMigrationCandidate} from './legacy-migration-candidate.mjs';
import {validateCalendar} from './training-calendar.mjs';
import {validatePlanHistory} from './continuous-history.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {fingerprint} from './plan-operations.mjs';

const fail=(reason,detail=null)=>({status:'legacy_percentage_completion_unresolved',reason,detail});
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const immutable=p=>({id:p.id,policyVersion:p.policyVersion,kind:p.kind,preferences:p.preferences,
    legacyPercentageMigration:p.legacyPercentageMigration,weeks:p.weeks.map(({status,...w})=>w)});

// Reconcile the detached suffix against original source, exact roster,
// calendar and replayed events. Evidence only: the migrated rows were
// manually reviewed and are not ordinary progression or TM receipts.
export async function reviewLegacyPercentageCompletion(capture,current,contract,candidate,workspace){
    try{
        if(candidate?.status!=='legacy_candidate_review'||candidate.proposal?.activationBlocked!==true||
            workspace?.legacyPercentageShadow!==true||workspace.activeWorkout||workspace.plans?.length!==1)
            return fail('INACTIVE_COMPLETED_SHADOW_REQUIRED');
        const rebuilt=await reviewLegacyMigrationCandidate(capture,current,contract);
        if(rebuilt.status!=='legacy_candidate_review'||rebuilt.approvalFingerprint!==candidate.approvalFingerprint||
            await fingerprint(candidate.proposal)!==rebuilt.approvalFingerprint)
            return fail('LEGACY_COMPLETION_SOURCE_STALE');
        const plan=workspace.plans[0];
        if(!equal(immutable(plan),immutable(rebuilt.proposal.plan))||!validatePlanHistory(plan)||!validateCalendar(plan)||
            plan.legacyPercentageMigration?.activationBlocked!==true)
            return fail('LEGACY_COMPLETION_PLAN_CHANGED');
        const entries=plan.calendar?.entries,finished=workspace.finishedWorkouts;
        if(!Array.isArray(entries)||!Array.isArray(finished)||entries.length!==finished.length||
            new Set(finished.map(w=>w.workoutId)).size!==finished.length||
            plan.weeks.some(w=>w.status!=='completed')||entries.some(e=>e.status!=='completed'))
            return fail('COMPLETE_SUFFIX_REPLAY_REQUIRED');
        const receipts=[],warmups=[],extensions=[],occurrences=[];
        const snapshots=new Map(finished.map(w=>[w.workoutId,w]));
        for(const entry of entries){
            const snapshot=snapshots.get(entry.workoutId),replayed=restoreWorkout(snapshot),state=replayed.state;
            const week=plan.weeks.find(w=>w.id===entry.weekId),session=week?.sessions.find(s=>s.dayId===entry.dayId);
            if(replayed.status!=='session_ready'||state.status!=='finished'||!session||
                state.issuance.legacyPercentageShadow!==true||state.issuance.planId!==plan.id||
                state.issuance.weekId!==week.id||state.issuance.dayId!==session.dayId||
                !equal(state,snapshot)||state.issuance.exercises.length!==session.exercises.length)
                return fail('EXACT_SHADOW_WORKOUT_REPLAY_REQUIRED',entry.id);
            const result=workoutReceipts(state);
            if(result.status!=='receipts_ready'||result.receipts.length!==session.exercises.length)
                return fail('SHADOW_RECEIPTS_UNRESOLVED',entry.id);
            for(const e of session.exercises){
                const r=result.receipts.find(x=>x.identity.slotId===e.slotId);
                if(!r||r.identity.exerciseId!==e.exerciseId||r.plannedWorkingSets!==e.sets||r.sets.length!==e.sets)
                    return fail('SHADOW_RECEIPT_DOSE_MISMATCH',e.slotId);
                const o=e.prescription.legacyPercentageReference;
                if(!o){if(r.legacyPercentage)return fail('UNEXPECTED_PERCENTAGE_RECEIPT',e.slotId);continue;}
                const issued=r.legacyPercentage;
                if(!issued||!equal(issued.reference,o.reference)||issued.referenceFingerprint!==o.referenceFingerprint||
                    issued.occurrence.shadowDestination.manifestFingerprint!==plan.legacyPercentageMigration.manifestFingerprint||
                    issued.occurrence.shadowDestination.includeWarmups!==plan.preferences.includeWarmups)
                    return fail('SHADOW_PERCENTAGE_REFERENCE_MISMATCH',e.slotId);
                const work=state.rows.filter(x=>x.kind==='working'&&x.identity.slotId===e.slotId);
                const successful=work.every(x=>x.status==='performed'&&x.actual.load===x.issuedTarget.load&&
                    x.actual.reps>=x.issuedTarget.reps&&Number.isInteger(x.actual.rir)&&x.actual.rir>=x.issuedTarget.rir&&
                    !x.actual.pain&&!x.actual.interrupted&&!x.actual.nonComparable&&!x.actual.techniqueBreakdown);
                occurrences.push({source:o.reference.source,scheme:o.reference.scheme,tier:o.reference.tier,
                    savedBasis:o.reference.savedBasis,workoutId:state.workoutId,workingSets:e.sets,
                    adapted:o.reference.adapted,successful});
            }
            receipts.push(...result.receipts);warmups.push(...result.warmupReceipts);extensions.push(...result.extensionReceipts);
        }
        // Compare by stable receipt identity, not the order of completion.
        const canon=(rows,key)=>[...rows].sort((a,b)=>key(a).localeCompare(key(b)));
        const sameRows=(a,b,key)=>Array.isArray(b)&&equal(canon(a,key),canon(b,key));
        if(!sameRows(receipts,workspace.coachingReceipts,r=>r.receiptId)||
            !sameRows(warmups,workspace.warmupReceipts??[],r=>JSON.stringify([r.workoutId,r.rowId]))||
            !sameRows(extensions,workspace.extensionReceipts??[],r=>JSON.stringify([r.workoutId,r.baseRowId,r.stage])))
            return fail('SHADOW_PERSISTED_RECEIPT_MISMATCH');
        const blockers=['SHADOW_NOT_PRODUCTION_EVIDENCE','EXPLICIT_PROTOCOL_RENEWAL_REQUIRED'];
        if(rebuilt.proposal.protectedThrough>0)blockers.push('PARTIAL_LEGACY_HISTORY_NOT_REPLAYED');
        if(occurrences.some(o=>o.adapted))blockers.push('ADAPTED_PERCENTAGE_BUDGET_REVIEW_REQUIRED');
        if(occurrences.some(o=>!o.successful))blockers.push('UNSUCCESSFUL_PERCENTAGE_EFFORT_REVIEW_REQUIRED');
        const proposal={schemaVersion:1,candidateFingerprint:rebuilt.approvalFingerprint,
            workspaceFingerprint:await fingerprint(workspace),workouts:finished.length,
            workingSets:receipts.reduce((n,r)=>n+r.plannedWorkingSets,0),warmupSets:warmups.length,
            occurrences,blockers,mayAdvanceBasis:false,mayAutoApply:false};
        return {status:'legacy_percentage_completion_review',proposal,reviewFingerprint:await fingerprint(proposal)};
    }catch(error){return fail('LEGACY_COMPLETION_REVIEW_FAILED',String(error?.message??error));}
}

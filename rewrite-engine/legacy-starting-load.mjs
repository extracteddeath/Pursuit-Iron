import {reviewLegacyLoadEvidence} from './legacy-load-evidence.mjs';
import {reviewLegacyMigrationScope} from './legacy-migration-scope.mjs';
import {resolveLoadInventory,loadHundredths} from './load-inventory.mjs';
import {fingerprint} from './plan-operations.mjs';
import {progressionExposureContext} from '../modules/next-engine/history-contract.js';
const fail=(reason,detail=null)=>({status:'legacy_starting_load_unresolved',reason,detail,proposal:null});
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const modes=new Set(['barbell_total','dumbbell_per_hand','machine_stack','smith_total','cable_stack','bodyweight']);
const physical=s=>key(s)&&!['__legacy_machine__','__unknown_gym__'].includes(s);

// A same-slot measured reference only. No manufactured rewrite receipt,
// estimated progression, automatic unit conversion, or changed-load target.
// The first rewrite workout must still explicitly accept/calibrate its load.
export async function reviewLegacyStartingLoad(capture,current,request={}){
    try{
        const scope=await reviewLegacyMigrationScope(capture,current,request);
        if(scope.status!=='legacy_migration_scope_review')return fail('LEGACY_SCOPE_NOT_READY',scope);
        const w=scope.proposal.eligible.find(w=>w.absoluteWeek===request.absoluteWeek);
        if(!w||!key(request.dayId)||!key(request.slotId))return fail('ELIGIBLE_FUTURE_SLOT_REQUIRED');
        const sourceWeek=capture.packet.weeks[request.absoluteWeek-1];
        const row=sourceWeek.sessions.find(s=>s.dayId===request.dayId)?.exercises.find(e=>e.slotId===request.slotId);
        if(!row)return fail('ELIGIBLE_FUTURE_SLOT_REQUIRED');
        const eq=request.equipment;
        if(!eq||!physical(eq.gymId)||!physical(eq.machineInstanceId)||!physical(eq.attachmentId)||!modes.has(eq.loadingMode))
            return fail('REVIEWED_EQUIPMENT_SCOPE_REQUIRED');
        const stock=resolveLoadInventory(request.inventory);
        if(stock.status!=='inventory_ready')return fail('CURRENT_INVENTORY_UNRESOLVED',stock.reason);
        const evidence=await reviewLegacyLoadEvidence(capture,current,{asOf:request.asOf});
        if(evidence.status!=='legacy_load_evidence_ready')return fail('LEGACY_HISTORY_NOT_READY',evidence);
        // Never skip the newest recorded occurrence on this day in order
        // to find a nicer baseline. Missing/malformed latest data is a
        // calibration requirement, not permission to reuse stale data.
        const records=capture.packet.source.history.filter(r=>r.programId===w.programId&&r.dayId===request.dayId);
        if(records.some(r=>!Number.isSafeInteger(r.date)||r.date<1||r.date>request.asOf))
            return fail('LEGACY_HISTORY_CHRONOLOGY_UNRESOLVED');
        records.sort((a,b)=>b.date-a.date);
        const latest=records[0];
        if(!latest||records[1]?.date===latest.date)return fail('LATEST_LEGACY_OCCURRENCE_REQUIRED');
        const matches=evidence.proposal.observations.filter(o=>o.recordId===latest.id&&
            o.programId===w.programId&&o.legacyExerciseId===row.legacyExerciseId&&o.exerciseId===row.exerciseId);
        if(matches.length!==1)return fail('LATEST_LEGACY_SLOT_EVIDENCE_REQUIRED');
        const o=matches[0],perf=latest.perf?.[row.legacyExerciseId];
        if(o.issuedStatus!=='matched'||o.issuedSlot?.slotId!==request.slotId||o.blockers.length)
            return fail('LEGACY_REFERENCE_NOT_COMPARABLE',{recordId:latest.id,blockers:o.blockers});
        const flags=progressionExposureContext(perf?.sets??[],{...latest,...perf});
        const outerFlags=[latest,perf].map(x=>progressionExposureContext([],x??{}));
        if([flags,...outerFlags].some(f=>f.nonComparable||f.interrupted||f.badDay)||
            latest.sessionLengthPlan||latest.temporaryLoad!==undefined||perf?.temporaryLoad!==undefined)
            return fail('LEGACY_REFERENCE_NOT_COMPARABLE','TEMPORARY_OR_INTERRUPTED_EXPOSURE');
        if(!o.equipmentScope||!o.equipmentScope.movementMatches||
            ['gymId','machineInstanceId','attachmentId','loadingMode'].some(k=>eq[k]!==o.equipmentScope[k]))
            return fail('LEGACY_EQUIPMENT_SCOPE_MISMATCH');
        if(stock.unit!==o.unit)return fail('LEGACY_LOAD_UNIT_REVIEW_REQUIRED');
        if(o.sets.some(s=>!stock.loads.includes(loadHundredths(s.load))||
            (eq.loadingMode==='bodyweight'?s.load!==0:s.load<=0)))
            return fail('LEGACY_LOAD_NOT_IN_CURRENT_INVENTORY');
        const proposal={schemaVersion:1,sourceFingerprint:capture.packet.sourceFingerprint,
            scopeFingerprint:scope.scopeFingerprint,evidenceFingerprint:evidence.evidenceFingerprint,
            sourceRecordId:latest.id,sourceWeekIndex:o.weekIndex,destination:{programId:w.programId,
                absoluteWeek:w.absoluteWeek,dayId:request.dayId,slotId:request.slotId,exerciseId:row.exerciseId},
            equipment:structuredClone(eq),inventory:structuredClone(request.inventory),unit:o.unit,
            observedSets:o.sets.map(({position,load,reps,rir})=>({position,load,reps,rir})),
            previousPrescription:structuredClone(o.originalPrescription),destinationPrescription:structuredClone(row.resolvedCell),
            referenceOnly:true,mayAuthorizeLoad:false,mayAutoApply:false};
        return {status:'legacy_starting_load_review',proposal,reviewFingerprint:await fingerprint(proposal),mayAutoApply:false};
    }catch(error){return fail('LEGACY_STARTING_LOAD_FAILED',String(error?.message??error));}
}

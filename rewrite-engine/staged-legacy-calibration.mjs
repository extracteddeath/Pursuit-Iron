import {captureLegacyAppSource} from './legacy-app-source.mjs';
import {verifyLibraryStageArchive,verifyLibraryMaterialization} from './legacy-library-stage.mjs';
import {calendarToday} from './training-calendar.mjs';
import {reviewLegacyCalibration} from './legacy-calibration.mjs';
import {reviewGymBinding} from './gym-registry.mjs';
import {fingerprint} from './plan-operations.mjs';
import {EXERCISES} from '../modules/engine-api.js';
const fail=(reason,detail=null)=>({status:'staged_calibration_unresolved',reason,detail});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// Reference the exact archived history of a reviewed migration candidate.
// The destination prescription and saved physical stock, not a caller's
// arbitrary load or RIR, determine whether an observed load is reusable.
// This prepares ordinary explicit calibration; it does not activate plans,
// fabricate past receipts, or authorize progression above the observed load.
export async function reviewStagedLegacyCalibration(workspace,request={}){
    try{
        if(workspace?.revision!==request.expectedWorkspaceRevision||workspace.activeWorkout||
            !workspace.legacyLibraryStage||!await verifyLibraryStageArchive(workspace))
            return fail('CURRENT_INACTIVE_VERIFIED_LIBRARY_STAGE_REQUIRED');
        const stage=workspace.legacyLibraryStage,result=stage.batch.results.find(r=>r.newPlanId===request.planId);
        const plan=result?.candidate?.plan,week=plan?.weeks.find(w=>w.id===request.weekId);
        const row=week?.sessions.find(s=>s.dayId===request.dayId)?.exercises.find(e=>e.slotId===request.slotId);
        const map=result?.candidate?.mapping.find(m=>m.weekId===week?.id);
        // Once materialized, only the current unissued destination can
        // use this archived reference. Never overwrite newer rewrite
        // performance or reuse a changed prescription under the old map.
        const materialized=workspace.legacyLibraryMaterialization!==undefined;
        if(materialized){
            if(!await verifyLibraryMaterialization(workspace))return fail('MATERIALIZED_LIBRARY_INTEGRITY_REQUIRED');
            const current=workspace.plans.find(p=>p.id===request.planId);
            const currentWeek=current?.weeks.find(w=>w.id===request.weekId);
            const currentRow=currentWeek?.sessions.find(s=>s.dayId===request.dayId)?.exercises.find(e=>e.slotId===request.slotId);
            const next=current?calendarToday(current,request.today):null;
            if(!row||!currentRow||!same(row,currentRow)||next?.status!=='calendar_ready'||
                next.next?.status!=='planned'||next.next.weekId!==request.weekId||next.next.dayId!==request.dayId||
                !next.issueEligible)return fail('CURRENT_MIGRATED_DESTINATION_REQUIRED');
        }
        if(!row||!map||row.prescription?.legacyPercentageReference||row.prescription?.advancedTechnique||
            row.prescription?.legacyEffortProfile||row.prescription?.manualRirRange)
            return fail('ORDINARY_STAGED_DESTINATION_REQUIRED');
        if(plan.calendar?.entries.some(e=>e.weekId===week.id&&e.dayId===request.dayId&&e.status!=='planned'))
            return fail('UNPERFORMED_DESTINATION_REQUIRED');
        const gym=reviewGymBinding(workspace,{slotId:row.slotId,exerciseId:row.exerciseId,gymId:request.gymId,
            equipmentInstanceId:request.equipmentInstanceId,attachmentId:request.attachmentId,
            ...(request.manualInventory!==undefined?{manualInventory:request.manualInventory,loadingConvention:row.prescription?.legacyLoadingConvention}:{})});
        if(gym.status!=='gym_binding_ready')return fail('STAGED_CALIBRATION_GYM_REQUIRED',gym);
        if(materialized&&(workspace.coachingReceipts??[]).some(r=>{
            const i=r.identity,b=gym.binding;
            return i&&(i.slotId===row.slotId&&r.planId===plan.id||
                i.exerciseId===row.exerciseId&&i.gymId===b.gymId&&i.equipmentInstanceId===b.equipmentInstanceId&&i.attachmentId===b.attachmentId);
        }))return fail('NEWER_REWRITE_PERFORMANCE_OWNS_LOAD');
        const archive=stage.archive,storage={getItem:k=>k==='wpb:v1'?archive.store:k==='wpb:live'?archive.live:null};
        const captured=await captureLegacyAppSource(storage,{sourceId:result.sourceId,kind:result.kind,baseCatalog:EXERCISES,archiveDraftIds:stage.batch.archivedDraftIds});
        if(captured.status!=='legacy_app_source_ready'||captured.packet.rawFingerprint!==stage.inventory.rawFingerprint)
            return fail('STAGED_LEGACY_SOURCE_UNRESOLVED',captured.reason);
        const {capture,source,cursor}=captured.packet;
        const current=capture.packet.weeks.findIndex(w=>w.weekIndex===cursor.weekIndex&&
            (result.kind==='program'||w.blockId===cursor.programId))+1;
        if(!current)return fail('STAGED_LEGACY_CURSOR_UNRESOLVED');
        const partial=plan.legacyCurrentWeekBoundary;
        const mode=partial?{currentWeekMode:'include_remaining',currentWeekTimeZone:partial.timeZone}:
            result.candidate.protectedThrough===current-1?{currentWeekMode:'include_unstarted'}:{};
        const b=gym.binding,p=row.prescription;
        const q={asOf:request.asOf,currentWeekIndex:cursor.weekIndex,...mode,absoluteWeek:map.legacyAbsoluteWeek,
            scopeAbsoluteWeeks:result.candidate.mapping.map(m=>m.legacyAbsoluteWeek),dayId:request.dayId,slotId:row.slotId,
            equipment:{gymId:b.gymId,machineInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId,
                loadingMode:p.legacyLoadingConvention},inventory:b.inventory,rir:p.rir};
        const review=await reviewLegacyCalibration(capture,source.input,q);
        if(review.status!=='legacy_calibration_review')return fail('STAGED_CALIBRATION_REFERENCE_REQUIRES_REVIEW',review);
        const v=review.proposal;
        if(v.identity.exerciseId!==row.exerciseId||v.context.phase!==week.phase||v.context.sets!==row.sets||
            v.context.method!==p.progressionMethod||v.context.rir!==p.rir||!same(v.context.reps,p.reps)||
            v.loadingMode!==p.loadingMode)return fail('STAGED_CALIBRATION_PRESCRIPTION_MISMATCH');
        const proposal={schemaVersion:1,workspaceRevision:workspace.revision,workspaceFingerprint:await fingerprint(workspace),
            stageFingerprint:stage.integrityFingerprint,candidateFingerprint:result.candidateFingerprint,
            ...(materialized?{materializationFingerprint:workspace.legacyLibraryMaterialization.integrityFingerprint}:{}),
            planId:plan.id,weekId:week.id,dayId:request.dayId,slotId:row.slotId,
            sourceRecordId:v.sourceRecordId,legacyReferenceFingerprint:review.approvalFingerprint,
            gymRegistryRevision:gym.registryRevision,identity:v.identity,targets:v.targets,
            binding:{...structuredClone(b),calibrationLoad:v.calibrationLoad},mayAutoApply:false};
        return {status:'staged_calibration_review',proposal,approvalFingerprint:await fingerprint(proposal)};
    }catch(error){return fail('STAGED_CALIBRATION_FAILED',String(error?.message??error));}
}
export async function acceptStagedLegacyCalibration(workspace,request,review,approval){
    try{
        if(review?.status!=='staged_calibration_review'||approval?.accepted!==true||
            approval.fingerprint!==review.approvalFingerprint||await fingerprint(review.proposal)!==review.approvalFingerprint)
            return fail('EXACT_STAGED_CALIBRATION_APPROVAL_REQUIRED');
        const fresh=await reviewStagedLegacyCalibration(workspace,request);
        if(fresh.status!=='staged_calibration_review'||fresh.approvalFingerprint!==review.approvalFingerprint)
            return fail('STAGED_CALIBRATION_REVIEW_STALE',fresh);
        return {status:'staged_calibration_binding_ready',binding:structuredClone(fresh.proposal.binding),
            sourceRecordId:fresh.proposal.sourceRecordId,approvalFingerprint:fresh.approvalFingerprint,
            mayAutoApply:false,activationBlocked:true};
    }catch{return fail('STAGED_CALIBRATION_APPROVAL_FAILED');}
}

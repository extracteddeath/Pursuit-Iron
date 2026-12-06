import {captureLegacyAppSource} from './legacy-app-source.mjs';
import {captureLegacyProgram,captureLegacyCycle} from './legacy-capture.mjs';
import {verifyLibraryMaterialization} from './legacy-library-stage.mjs';
import {deriveLegacyMigrationContract} from './legacy-migration-contract.mjs';
import {reviewLegacyMigrationCandidate} from './legacy-migration-candidate.mjs';
import {initializeCalendar} from './training-calendar.mjs';
import {EXERCISES} from '../modules/engine-api.js';

const fail=(reason,detail=null)=>({status:'archived_restart_unresolved',reason,detail});
// Start a NEW plan from the archived saved programming, not historical
// performance or the migrated suffix. Detached capture has no activity;
// the original archive and current plan remain entirely unchanged.
export async function compileArchivedRestart(workspace,source,request){
    try{
        if(workspace.activeWorkout||!source||source.continuous||source.legacyPercentageMigration||
            request.targetPolicyVersion!==source.policyVersion||request.calendar?.mode!=='flexible'||
            !workspace.legacyLibraryMaterialization||!await verifyLibraryMaterialization(workspace))
            return fail('ARCHIVED_RESTART_REVIEW_REQUIRED');
        const stage=workspace.legacyLibraryStage;
        const entry=stage.batch.results.find(r=>r.newPlanId===source.id&&r.status==='suffix_reviewed');
        if(!entry)return fail('ARCHIVED_SOURCE_REQUIRED');
        const archive=stage.archive,storage={getItem:k=>k==='wpb:v1'?archive.store:k==='wpb:live'?archive.live:null};
        const original=await captureLegacyAppSource(storage,{sourceId:entry.sourceId,kind:entry.kind,baseCatalog:EXERCISES,archiveDraftIds:stage.batch.archivedDraftIds});
        if(original.status!=='legacy_app_source_ready'||original.packet.rawFingerprint!==stage.inventory.rawFingerprint)
            return fail('ARCHIVED_SOURCE_CHANGED');
        const input=structuredClone(original.packet.source.input);
        const programs=entry.kind==='cycle'?input.programs:[input.program];
        if(programs.some(p=>p.config?.percentScheme||p.config?.endless||p.nextEngine?.request?.customExercises?.length))
            return fail('ARCHIVED_ADVANCED_RESTART_REQUIRES_REVIEW');
        // Detach scheduling/observed activity only. All executable
        // prescription cells, manual ownership and program topology survive.
        input.history=[];input.issuedSessions=[];
        for(const p of programs)p.skips=[];
        if(entry.kind==='cycle'){input.cycle.activeBlock=0;input.cycle.done=false;}
        const detached=await (entry.kind==='cycle'?captureLegacyCycle:captureLegacyProgram)(input);
        if(!['legacy_capture_ready','legacy_cycle_capture_ready'].includes(detached.status))
            return fail('ARCHIVED_DETACHED_CAPTURE_UNRESOLVED',detached);
        const originalWeeks=original.packet.capture.packet.weeks;
        const execution=w=>[w.blockId??null,w.weekIndex,w.phase,w.workingSets,w.sessions,w.muscleLedger];
        if(JSON.stringify(detached.packet.weeks.map(execution))!==JSON.stringify(originalWeeks.map(execution)))
            return fail('ARCHIVED_DETACH_CHANGED_PROGRAMMING');
        const options={currentWeekIndex:1,currentWeekMode:'include_unstarted',
            newPlanId:request.newPlanId,targetPolicyVersion:request.targetPolicyVersion,
            preferences:structuredClone(source.preferences),engineRirResolution:request.engineRirResolution,
            ...(request.reviewAdvanced===true?{manualRirMode:'preserve_range',effortProfileMode:'reviewed_profile',
                techniqueMigrationMode:'reviewed_replacement',...(source.preferences.allowSupersets===true?{pairTransitionSeconds:10}:{})}: {})};
        const derived=await deriveLegacyMigrationContract(detached,input,options);
        if(derived.status!=='legacy_contract_ready')return fail('ARCHIVED_RESTART_CONTRACT_UNRESOLVED',derived);
        const reviewed=await reviewLegacyMigrationCandidate(detached,input,derived.contract);
        if(reviewed.status!=='legacy_candidate_review')return fail('ARCHIVED_RESTART_PRESCRIPTION_UNRESOLVED',reviewed);
        const plan=reviewed.proposal.plan;
        if(plan.weeks.length!==originalWeeks.length||plan.weeks.some((w,i)=>
            w.status!=='planned'||w.audit.status!=='pass'||w.audit.workingSets!==originalWeeks[i].workingSets))
            return fail('ARCHIVED_RESTART_DOSE_MISMATCH');
        const calendar=initializeCalendar(plan,request.calendar);
        if(calendar.status!=='calendar_ready')return fail('ARCHIVED_RESTART_CALENDAR_UNRESOLVED',calendar);
        plan.calendar=calendar.calendar;
        plan.derivedFrom={planId:source.id,revision:source.revision,operation:'restart_archived'};
        plan.archivedRestartSource={schemaVersion:1,sourceId:entry.sourceId,kind:entry.kind,
            archiveFingerprint:stage.integrityFingerprint,sourceFingerprint:original.sourceFingerprint};
        return {status:'archived_restart_ready',plan,sourceFingerprint:original.sourceFingerprint,catalog:derived.contract.catalog,
            representationChanges:structuredClone(reviewed.proposal.representationChanges)};
    }catch(e){return fail(e?.message??'ARCHIVED_RESTART_FAILED');}
}

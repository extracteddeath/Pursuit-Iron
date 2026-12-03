import {reviewLegacyMigrationCandidate} from './legacy-migration-candidate.mjs';
import {reviewPercentageShadowStart,acceptPercentageShadowStart} from './legacy-percentage-shadow.mjs';
import {applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {initializeCalendar} from './training-calendar.mjs';
import {fingerprint} from './plan-operations.mjs';

const fail=(reason,detail=null)=>({status:'legacy_shadow_recovery_unresolved',reason,detail});
const hash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);

// Experimental, detached replay boundary. The original saved program
// remains the authority; a serialized workspace is a comparison target,
// never the source of an issued target or completed receipt. A checksum
// detects accidental corruption, not forged consent or authenticity.
// No write to either production or browser staging storage.
export async function recoverLegacyPercentageShadow(capture,current,contract,candidate,checkpoint){
    try{
        if(checkpoint?.schemaVersion!==1||!hash(checkpoint.candidateFingerprint)||
            !hash(checkpoint.workspaceFingerprint)||!Array.isArray(checkpoint.commands)||
            checkpoint.commands.length>100000||candidate?.status!=='legacy_candidate_review'||
            candidate.approvalFingerprint!==checkpoint.candidateFingerprint)
            return fail('INVALID_SHADOW_RECOVERY_CHECKPOINT');
        const rebuilt=await reviewLegacyMigrationCandidate(capture,current,contract);
        if(rebuilt.status!=='legacy_candidate_review'||rebuilt.approvalFingerprint!==checkpoint.candidateFingerprint||
            await fingerprint(candidate.proposal)!==checkpoint.candidateFingerprint||
            rebuilt.proposal.plan.legacyPercentageMigration?.activationBlocked!==true)
            return fail('SHADOW_RECOVERY_SOURCE_STALE');
        const plan=structuredClone(rebuilt.proposal.plan);
        const calendar=initializeCalendar(plan,checkpoint.calendarOptions);
        if(calendar.status!=='calendar_ready')return fail('SHADOW_RECOVERY_CALENDAR_UNRESOLVED',calendar);
        plan.calendar=calendar.calendar;
        let workspace={revision:0,legacyPercentageShadow:true,plans:[plan],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null};
        const replay=await replayLegacyShadowSuffix(capture,current,contract,candidate,workspace,checkpoint.commands);
        if(replay.status!=='legacy_shadow_suffix_replayed')return replay;
        workspace=replay.workspace;
        if(await fingerprint(workspace)!==checkpoint.workspaceFingerprint)
            return fail('SHADOW_RECOVERY_WORKSPACE_MISMATCH');
        return {status:'legacy_shadow_recovered',workspace,shadowOnly:true,mayActivate:false,mayAdvanceBasis:false};
    }catch(error){return fail('SHADOW_RECOVERY_FAILED',String(error?.message??error));}
}

// Only for a previously verified, isolated workspace owned by the
// checkpoint adapter (or the full replay above). This does not validate
// or authorize an arbitrary starting snapshot; never use in production.
export async function replayLegacyShadowSuffix(capture,current,contract,candidate,workspace,commands){
    try{
        if(workspace?.legacyPercentageShadow!==true||workspace.plans?.length!==1||
            workspace.plans[0].legacyPercentageMigration?.activationBlocked!==true||
            !Array.isArray(commands)||commands.length>100000)
            return fail('INVALID_SHADOW_RECOVERY_SUFFIX');
        for(const [index,command] of commands.entries()){
            let result;
            if(command?.kind==='start'&&hash(command.approvalFingerprint)){
                const reviewed=await reviewPercentageShadowStart(capture,current,contract,candidate,workspace,command.request);
                if(reviewed.status!=='legacy_percentage_shadow_review'||reviewed.approvalFingerprint!==command.approvalFingerprint)
                    return fail('SHADOW_RECOVERY_START_APPROVAL_MISMATCH',{index,reason:reviewed.reason});
                result=await acceptPercentageShadowStart(capture,current,contract,candidate,workspace,command.request,
                    reviewed,{accepted:true,fingerprint:command.approvalFingerprint});
            }else if(command?.kind==='event'){
                result=applyScheduledWorkoutEvent(workspace,command.request);
            }else return fail('INVALID_SHADOW_RECOVERY_COMMAND',index);
            if(result.status!=='training_ready'||result.reason==='ALREADY_APPLIED'||
                result.workspace.revision!==workspace.revision+1)
                return fail('SHADOW_RECOVERY_COMMAND_REFUSED',{index,reason:result.reason});
            workspace=result.workspace;
        }
        return {status:'legacy_shadow_suffix_replayed',workspace};
    }catch(error){return fail('SHADOW_RECOVERY_FAILED',String(error?.message??error));}
}
